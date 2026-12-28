"""Cota mensal serializada por tenant, sem transação aberta durante chamadas externas."""

from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime
from typing import Any
from uuid import uuid4

from psycopg import Connection, connect

from .limits import LimitExceeded, ServiceLimits, UsageStore
from .operations import LEASE, REPLAY, Conflict, Operation
from .telemetry import ProviderUsage


class PostgresUsageStore(UsageStore):
    def __init__(self, database_url: str, limits: ServiceLimits) -> None:
        self.database_url = database_url
        self.limits = limits

    def check_schema(self) -> None:
        """Não aceitar tráfego de uma imagem que ainda não pode contabilizar."""
        with connect(self.database_url, connect_timeout=5) as db:
            row = db.execute(
                """SELECT relrowsecurity AND relforcerowsecurity
                       AND has_table_privilege(oid, 'SELECT')
                       AND has_table_privilege(oid, 'INSERT')
                       AND has_table_privilege(oid, 'UPDATE')
                     FROM pg_class WHERE oid = to_regclass('operacoes_ia')"""
            ).fetchone()
            telemetry = db.execute(
                """SELECT relrowsecurity AND relforcerowsecurity
                       AND has_table_privilege(oid, 'INSERT')
                     FROM pg_class WHERE oid = to_regclass('hexa_execucoes')"""
            ).fetchone()
            function = db.execute(
                """SELECT has_function_privilege(to_regprocedure('hexa_limite_plano()'), 'EXECUTE')
                     AND has_function_privilege(to_regprocedure('hexa_limpar_respostas_expiradas()'), 'EXECUTE')"""
            ).fetchone()
            if not row or not row[0] or not telemetry or not telemetry[0] or not function or not function[0]:
                raise RuntimeError("Verifique as migrations 0048/0049 e as permissões do serviço de IA.")

    def cleanup_expired(self) -> None:
        with connect(self.database_url, connect_timeout=5) as db:
            db.execute("SET LOCAL statement_timeout = '15s'")
            db.execute("SELECT hexa_limpar_respostas_expiradas()")

    @contextmanager
    def _locked(self, op: Operation) -> Iterator[tuple[Connection[Any], int, int]]:
        with connect(self.database_url, connect_timeout=5) as db:
            db.execute("SET TRANSACTION ISOLATION LEVEL READ COMMITTED")
            db.execute("SET LOCAL lock_timeout = '5s'")
            db.execute("SET LOCAL statement_timeout = '15s'")
            db.execute("SELECT set_config('app.tenant_id', %s, true)", (op.tenant,))
            db.execute("SELECT set_config('app.user_id', %s, true)", (op.user,))
            db.execute(
                """
                INSERT INTO cotas_ia (tenant_id, limite_chamadas_mes, limite_tokens_mes)
                VALUES (%s, %s, %s) ON CONFLICT (tenant_id) DO NOTHING
                """,
                (op.tenant, self.limits.default_monthly_calls, self.limits.default_monthly_tokens),
            )
            quota = db.execute(
                """SELECT limite_chamadas_mes, limite_tokens_mes FROM cotas_ia
                   WHERE tenant_id = %s FOR UPDATE""",
                (op.tenant,),
            ).fetchone()
            if not quota:
                raise LimitExceeded("monthly_quota_unavailable")
            yield db, quota[0], quota[1]

    def consume(self, tenant_id: str, user_id: str, input_tokens: int, output_tokens: int) -> None:
        op = Operation(
            tenant_id, user_id, uuid4(), "direct", "", uuid4(),
            datetime.now(UTC).date().replace(day=1), input_tokens, output_tokens
        )
        self.reserve(op)
        self.finish(op, b"")

    def reserve(self, op: Operation) -> bytes | None:
        with self._locked(op) as (db, max_calls, max_tokens):
            previous = db.execute(
                """SELECT assinatura, estado, validade > clock_timestamp(), resposta
                   FROM operacoes_ia WHERE tenant_id=%s AND usuario_id=%s AND chave=%s""",
                op.identity,
            ).fetchone()
            if previous:
                signature, state, valid, data = previous
                if signature != op.signature:
                    raise Conflict("idempotency_mismatch")
                if state == "confirmada":
                    if not valid or not data:
                        raise Conflict("replay_expired")
                    return bytes(data)
                if state == "reservada" and valid:
                    raise Conflict("operation_in_progress")

            # O limite comercial explícito substitui o de chamadas (não o limite técnico de tokens).
            # Replays confirmados acima continuam acessíveis sem consumo adicional.
            plan = db.execute("SELECT hexa_limite_plano()").fetchone()
            if plan and plan[0] is not None:
                max_calls = int(plan[0])
                if max_calls == 0:
                    raise LimitExceeded("plan_ai_unavailable")

            # Reservas vencidas deixam de contar mesmo após queda do processo.
            totals = db.execute(
                """SELECT COALESCE(sum(n),0), COALESCE(sum(tokens),0) FROM (
                     SELECT chamadas AS n, tokens_entrada + tokens_saida AS tokens
                     FROM uso_ia WHERE tenant_id=%s AND mes=%s
                     UNION ALL
                     SELECT 1, entrada + saida FROM operacoes_ia
                     WHERE tenant_id=%s AND mes=%s AND estado='reservada' AND validade > statement_timestamp()
                   ) AS uso""",
                (op.tenant, op.month, op.tenant, op.month),
            ).fetchone()
            if not totals or totals[0] + 1 > max_calls:
                raise LimitExceeded("monthly_call_quota_exceeded")
            if totals[1] + op.inputs + op.outputs > max_tokens:
                raise LimitExceeded("monthly_token_quota_exceeded")
            # Limpeza limitada por transação. O comprovante permanece para impedir nova cobrança.
            db.execute(
                """UPDATE operacoes_ia SET resposta=NULL WHERE tenant_id=%s AND (usuario_id,chave) IN (
                     SELECT usuario_id,chave FROM operacoes_ia
                     WHERE tenant_id=%s AND resposta IS NOT NULL AND validade <= statement_timestamp()
                     ORDER BY validade LIMIT 50)""",
                (op.tenant, op.tenant),
            )
            db.execute(
                """INSERT INTO operacoes_ia
                     (tenant_id,usuario_id,chave,recurso,assinatura,tentativa,mes,entrada,saida,estado,validade)
                   VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,'reservada',clock_timestamp()+%s*interval '1 second')
                   ON CONFLICT (tenant_id,usuario_id,chave) DO UPDATE SET
                     tentativa=excluded.tentativa, mes=excluded.mes, entrada=excluded.entrada, saida=excluded.saida,
                     estado='reservada', validade=excluded.validade, atualizado_em=clock_timestamp()""",
                (*op.identity, op.route, op.signature, op.attempt, op.month, op.inputs, op.outputs, LEASE),
            )
            return None

    def finish(
        self, op: Operation, result: bytes | None, *, charge: bool = True, metrics: ProviderUsage | None = None
    ) -> None:
        with self._locked(op) as (db, _, _):
            # Somente o dono da tentativa vigente pode liquidar a reserva.
            row = db.execute(
                """UPDATE operacoes_ia SET estado=%s, resposta=%s, atualizado_em=clock_timestamp(),
                     validade=clock_timestamp()+%s*interval '1 second'
                   WHERE tenant_id=%s AND usuario_id=%s AND chave=%s AND tentativa=%s
                     AND estado='reservada' AND validade > clock_timestamp()
                   RETURNING mes, entrada, saida""",
                ("liberada" if result is None else "confirmada", result or None, REPLAY, *op.identity, op.attempt),
            ).fetchone()
            if not row:
                raise Conflict("reservation_expired")
            meter = metrics or ProviderUsage()
            db.execute(
                """INSERT INTO hexa_execucoes
                     (tenant_id,usuario_id,operacao,tentativa,mes,recurso,confirmada,cobrada,
                      provedor_chamadas,provedor_respostas,respostas_medidas,tokens_entrada,tokens_saida)
                   VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                (*op.identity, op.attempt, op.month, op.route, result is not None, result is not None and charge,
                 meter.calls, meter.responses, meter.measured, meter.inputs, meter.outputs),
            )
            if result is None or not charge:
                return
            db.execute(
                """INSERT INTO uso_ia (tenant_id,usuario_id,mes,chamadas,tokens_entrada,tokens_saida)
                   VALUES (%s,%s,%s,1,%s,%s)
                   ON CONFLICT (tenant_id,usuario_id,mes) DO UPDATE SET
                     chamadas=uso_ia.chamadas+1,
                     tokens_entrada=uso_ia.tokens_entrada+excluded.tokens_entrada,
                     tokens_saida=uso_ia.tokens_saida+excluded.tokens_saida,
                     updated_at=clock_timestamp()""",
                (op.tenant, op.user, *row),
            )
