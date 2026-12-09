import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Pool } from 'pg';
import { z } from 'zod';
import { OPERATION_ROLES } from './auth.js';
import { suggestModel, modelByCode } from './checklist-models.js';
import { withTenant } from './db.js';
import { recordHistory } from './empresa.js';
import {
  cruzarDocumentos,
  montarPassos,
  proximoPasso,
  resumoDocumentos,
  SITUACAO_ROTULO,
  type DocEmpresa,
  type DocumentoLinha,
  type ItemEntrada,
} from './esteira-logic.js';
import {
  audit,
  authContext,
  requireRoles,
  sendDatabaseUnavailable,
  type DbClient,
} from './request-context.js';
import { buildWorkbook, type WorkbookSheet } from './xlsx.js';

type Deps = { pool: Pool | undefined };
const idParams = z.object({ id: z.string().uuid() });

type Oportunidade = {
  id: string;
  empresa_id: string;
  tenant_id: string;
  status: string;
  decisao: string | null;
  observacoes: string | null;
  titulo: string;
  orgao: string | null;
  uf: string | null;
  municipio_nome: string | null;
  modalidade: string | null;
  valor_estimado: string | null;
  uasg: string | null;
  numero_compra: string | null;
  processo: string | null;
  url_origem: string | null;
  data_abertura_proposta: string | null;
  data_encerramento_proposta: string | null;
};

type Prazo = { titulo: string; tipo: string; vence_em: string; status: string };
type Tarefa = { titulo: string; prioridade: string; status: string; vence_em: string | null };

type Carga = {
  op: Oportunidade;
  itens: ItemEntrada[];
  checklists: number;
  docs: DocEmpresa[];
  prazos: Prazo[];
  tarefas: Tarefa[];
  empresa: { razao_social: string | null; cnpj: string | null } | null;
};

/** Tudo que a esteira precisa, em poucas consultas (o painel abre com uma chamada só). */
async function carregar(
  client: DbClient,
  request: FastifyRequest,
  id: string,
): Promise<Carga | null> {
  const tenantId = request.user.tenantId;
  const opResult = await client.query<Oportunidade>(
    `SELECT o.id, o.empresa_id, o.tenant_id, o.status, o.decisao, o.observacoes,
            e.titulo, e.orgao, e.uf, e.municipio_nome, e.modalidade, e.valor_estimado::text,
            e.uasg, e.numero_compra, e.processo, e.url_origem,
            e.data_abertura_proposta::text, e.data_encerramento_proposta::text
       FROM oportunidades_salvas o JOIN editais e ON e.id = o.edital_id
      WHERE o.id = $1 AND o.tenant_id = $2`,
    [id, tenantId],
  );
  const op = opResult.rows[0];
  if (!op) return null;
  const itens = await client.query<ItemEntrada & { checklist_id: string }>(
    `SELECT ci.id, ci.titulo, ci.descricao, ci.obrigatorio, ci.concluido, ci.evidencia_url, ci.checklist_id
       FROM checklist_itens ci JOIN checklists c ON c.id = ci.checklist_id
      WHERE c.oportunidade_id = $1 AND c.tenant_id = $2 AND c.tipo = 'habilitacao'
      ORDER BY c.created_at, ci.ordem, ci.id`,
    [id, tenantId],
  );
  const checklists = new Set(itens.rows.map((row) => row.checklist_id));
  const existentes = await client.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM checklists WHERE oportunidade_id = $1 AND tenant_id = $2 AND tipo = 'habilitacao'`,
    [id, tenantId],
  );
  const docs = await client.query<DocEmpresa>(
    `SELECT id, tipo, nome, numero, valido_ate::text, link_url,
            CASE WHEN valido_ate IS NULL THEN 'sem_validade'
                 WHEN valido_ate < (now() AT TIME ZONE 'America/Sao_Paulo')::date THEN 'vencido'
                 WHEN valido_ate <= (now() AT TIME ZONE 'America/Sao_Paulo')::date + 30 THEN 'vencendo'
                 ELSE 'valido' END AS situacao,
            CASE WHEN valido_ate IS NULL THEN NULL
                 ELSE valido_ate - (now() AT TIME ZONE 'America/Sao_Paulo')::date END AS dias_restantes
       FROM empresa_documentos WHERE tenant_id = $1 AND empresa_id = $2`,
    [tenantId, op.empresa_id],
  );
  const prazos = await client.query<Prazo>(
    `SELECT titulo, tipo, vence_em::text, status FROM prazos_agenda
      WHERE oportunidade_id = $1 AND tenant_id = $2 ORDER BY vence_em`,
    [id, tenantId],
  );
  const tarefas = await client.query<Tarefa>(
    `SELECT titulo, prioridade, status, vence_em::text FROM tarefas
      WHERE oportunidade_id = $1 AND tenant_id = $2 ORDER BY status, vence_em NULLS LAST`,
    [id, tenantId],
  );
  const empresa = await client.query<{ razao_social: string | null; cnpj: string | null }>(
    `SELECT razao_social, cnpj FROM empresas WHERE id = $1 AND tenant_id = $2`,
    [op.empresa_id, tenantId],
  );
  return {
    op,
    itens: itens.rows.map((row) => ({
      id: row.id,
      titulo: row.titulo,
      descricao: row.descricao,
      obrigatorio: row.obrigatorio,
      concluido: row.concluido,
      evidencia_url: row.evidencia_url,
    })),
    checklists: Math.max(existentes.rows[0]?.n ?? 0, checklists.size),
    docs: docs.rows,
    prazos: prazos.rows,
    tarefas: tarefas.rows,
    empresa: empresa.rows[0] ?? null,
  };
}

function montarEsteira(carga: Carga) {
  const linhas = cruzarDocumentos(carga.itens, carga.docs);
  const resumo = resumoDocumentos(linhas);
  const obrigatorios = linhas.filter((l) => l.obrigatorio);
  const fatos = {
    status: carga.op.status,
    decisao: carga.op.decisao,
    checklist_total: carga.itens.length,
    checklist_obrigatorios_pendentes: obrigatorios.filter(
      (l) => !l.concluido && l.situacao !== 'ok' && l.situacao !== 'sem_validade',
    ).length,
    docs_faltando: obrigatorios.filter((l) => l.situacao === 'faltando').length,
    docs_vencidos: obrigatorios.filter((l) => l.situacao === 'vencido').length,
  };
  const passos = montarPassos(fatos);
  const proximo = proximoPasso(passos, fatos);
  const alertas: string[] = [];
  const fim = carga.op.data_encerramento_proposta;
  if (fim) {
    const dias = Math.ceil((new Date(fim).getTime() - Date.now()) / 86_400_000);
    if (dias < 0) alertas.push('O prazo das propostas já passou.');
    else if (dias <= 3) alertas.push(`Faltam ${dias} dia(s) para o fim das propostas.`);
    const vencem = linhas.filter(
      (l) =>
        l.documento?.valido_ate &&
        l.documento.dias_restantes !== null &&
        l.documento.dias_restantes <= dias &&
        l.situacao !== 'vencido',
    );
    if (dias >= 0 && vencem.length)
      alertas.push(`${vencem.length} documento(s) vencem antes do fim das propostas.`);
  }
  if (fatos.docs_vencidos > 0)
    alertas.push(`${fatos.docs_vencidos} documento(s) obrigatório(s) vencido(s).`);
  if (fatos.docs_faltando > 0)
    alertas.push(`${fatos.docs_faltando} documento(s) obrigatório(s) não cadastrado(s).`);
  return {
    passos,
    proximo,
    alertas,
    documentos: linhas,
    resumo,
    modelo_sugerido: suggestModel(carga.op.modalidade),
    tem_checklist: carga.itens.length > 0,
  };
}

function dataBr(valor: string | null | undefined, comHora = false): string {
  if (!valor) return '';
  const d = new Date(valor);
  if (Number.isNaN(d.getTime())) return valor;
  return d.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    ...(comHora ? { dateStyle: 'short', timeStyle: 'short' } : { dateStyle: 'short' }),
  } as Intl.DateTimeFormatOptions);
}

const PRAZO_ROTULO: Record<string, string> = {
  abertura_propostas: 'Abertura das propostas',
  encerramento_propostas: 'Encerramento das propostas',
  esclarecimento: 'Pedido de esclarecimento',
  impugnacao: 'Impugnação',
  entrega_documentos: 'Documentação pronta',
  outro: 'Outro',
};

export function montarPlanilha(carga: Carga, linhas: readonly DocumentoLinha[]): WorkbookSheet[] {
  const op = carga.op;
  const valor = op.valor_estimado === null ? null : Number(op.valor_estimado);
  const licitacao: WorkbookSheet = {
    nome: 'Licitação',
    cabecalho: [
      'EMPRESA',
      'CNPJ',
      'ÓRGÃO REQUISITANTE',
      'Nº DA COMPRA / PREGÃO',
      'CÓD. DA UASG',
      'OBJETO',
      'MODALIDADE',
      'INÍCIO DAS PROPOSTAS',
      'LIMITE PARA PROPOSTAS',
      'VALOR ESTIMADO (R$)',
      'ETAPA NO PIPELINE',
      'LINK DO EDITAL',
    ],
    linhas: [
      [
        carga.empresa?.razao_social ?? '',
        carga.empresa?.cnpj ?? '',
        op.orgao ?? '',
        op.numero_compra ?? op.processo ?? '',
        op.uasg ?? '',
        op.titulo,
        op.modalidade ?? '',
        dataBr(op.data_abertura_proposta, true),
        dataBr(op.data_encerramento_proposta, true),
        valor !== null && Number.isFinite(valor) ? valor : '',
        op.status,
        op.url_origem ?? '',
      ],
    ],
    larguras: [30, 18, 30, 18, 14, 50, 18, 20, 20, 18, 16, 40],
  };
  const documentos: WorkbookSheet = {
    nome: 'Documentos',
    cabecalho: [
      'ITEM',
      'DESCRIÇÃO',
      'EXIGIDO',
      'SITUAÇÃO NA EMPRESA',
      'DOCUMENTO CADASTRADO',
      'Nº',
      'VÁLIDO ATÉ',
      'DIAS RESTANTES',
      'LINK',
      'CHECKLIST DO FORNECEDOR',
      'O QUE FAZER',
    ],
    linhas: linhas.map((l, i) => [
      String(i + 1).padStart(2, '0'),
      l.titulo,
      l.obrigatorio ? 'Sim' : 'Se o edital pedir',
      SITUACAO_ROTULO[l.situacao],
      l.documento?.nome ?? '',
      l.documento?.numero ?? '',
      l.documento?.valido_ate ? dataBr(`${l.documento.valido_ate}T12:00:00-03:00`) : '',
      l.documento?.dias_restantes ?? '',
      l.documento?.link_url ?? '',
      l.concluido ? 'Conferido' : 'Pendente',
      l.acao,
    ]),
    larguras: [7, 52, 16, 20, 30, 16, 14, 12, 30, 18, 46],
  };
  const prazos: WorkbookSheet = {
    nome: 'Prazos',
    cabecalho: ['PRAZO', 'TIPO', 'DATA E HORA', 'SITUAÇÃO'],
    linhas: carga.prazos.map((p) => [
      p.titulo,
      PRAZO_ROTULO[p.tipo] ?? p.tipo,
      dataBr(p.vence_em, true),
      p.status,
    ]),
    larguras: [40, 26, 20, 14],
  };
  const tarefas: WorkbookSheet = {
    nome: 'Tarefas',
    cabecalho: ['TAREFA', 'PRIORIDADE', 'PRAZO', 'SITUAÇÃO', 'RESPONSÁVEL', 'FEITO?'],
    linhas: carga.tarefas.map((t) => [
      t.titulo,
      t.prioridade,
      dataBr(t.vence_em, true),
      t.status,
      '',
      t.status === 'concluida' ? 'Sim' : '',
    ]),
    larguras: [54, 14, 20, 16, 20, 10],
  };
  const precificacao: WorkbookSheet = {
    nome: 'Precificação',
    cabecalho: [
      'DESCRIÇÃO DO ITEM (PRODUTO OU SERVIÇO)',
      'CUSTO DO ITEM',
      'ICMS / SIMPLES',
      'PIS',
      'COFINS',
      'IPI',
      'INSS',
      'ISS',
      'TOTAL DE IMPOSTOS',
      'TRANSPORTE',
      'DESPESAS DO LICITANTE',
      'GARANTIA',
      'MARGEM DE LUCRO',
      'PREÇO FINAL',
    ],
    linhas: Array.from({ length: 15 }, (_, i) => {
      const r = i + 2;
      return [
        '',
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        { formula: `SUM(C${r}:H${r})`, valor: 0 },
        0,
        0,
        0,
        0,
        { formula: `B${r}+I${r}+J${r}+K${r}+L${r}+M${r}`, valor: 0 },
      ];
    }),
    larguras: [42, 14, 14, 10, 10, 10, 10, 10, 16, 14, 18, 12, 16, 16],
  };
  return [licitacao, documentos, prazos, tarefas, precificacao];
}

function tiraAcento(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export function registerEsteiraRoutes(app: FastifyInstance, { pool }: Deps): void {
  const guard = (request: FastifyRequest, reply: Parameters<typeof requireRoles>[0]) =>
    requireRoles(reply, request, OPERATION_ROLES);

  /** O painel "Passo a passo" da oportunidade: etapa, próximo passo e documentos, de uma vez. */
  app.get('/opportunities/:id/esteira', async (request, reply) => {
    if (!guard(request, reply)) return reply;
    const { id } = idParams.parse(request.params);
    if (!pool) return sendDatabaseUnavailable(reply);
    const carga = await withTenant(pool, authContext(request), (client) =>
      carregar(client, request, id),
    );
    if (!carga) return reply.code(404).send({ error: 'opportunity_not_found' });
    reply.header('Cache-Control', 'no-store');
    return reply.send(montarEsteira(carga));
  });

  /**
   * "Preparar documentação" em um clique. Pode repetir à vontade: só cria o que falta.
   * Cria o checklist (se não houver), marca o que já está em dia nos documentos da empresa,
   * cria as tarefas dos que faltam ou venceram e põe a data de “documentação pronta” na agenda.
   */
  app.post('/opportunities/:id/esteira/preparar', async (request, reply) => {
    if (!guard(request, reply)) return reply;
    const { id } = idParams.parse(request.params);
    const body = z.object({ modelo: z.string().max(40).optional() }).parse(request.body ?? {});
    if (!pool) return sendDatabaseUnavailable(reply);
    const tenantId = request.user.tenantId;
    const resultado = await withTenant(pool, authContext(request), async (client) => {
      let carga = await carregar(client, request, id);
      if (!carga) return null;
      const op = carga.op;
      const feito = { checklist: false, marcados: 0, tarefas: 0, prazo: false, etapa: false };

      if (carga.checklists === 0) {
        const model = modelByCode(body.modelo ?? suggestModel(op.modalidade));
        if (!model) return 'modelo' as const;
        const criado = await client.query<{ id: string }>(
          `INSERT INTO checklists (tenant_id, empresa_id, oportunidade_id, titulo, tipo)
           VALUES ($1, $2, $3, $4, 'habilitacao') RETURNING id`,
          [tenantId, op.empresa_id, id, `Habilitação — ${model.nome}`],
        );
        let ordem = 0;
        for (const item of model.itens) {
          ordem += 1;
          await client.query(
            `INSERT INTO checklist_itens (tenant_id, empresa_id, checklist_id, titulo, descricao, obrigatorio, ordem)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [
              tenantId,
              op.empresa_id,
              criado.rows[0]!.id,
              item.titulo,
              item.descricao ?? null,
              item.obrigatorio ?? true,
              ordem,
            ],
          );
        }
        await audit(client, request, 'checklist.created', 'checklist', criado.rows[0]!.id, {
          modelo: model.codigo,
          origem: 'esteira',
        });
        feito.checklist = true;
        carga = (await carregar(client, request, id)) ?? carga;
      }

      const linhas = cruzarDocumentos(carga.itens, carga.docs);

      // Marca o que já está em dia nos documentos cadastrados (não desmarca nada).
      for (const linha of linhas) {
        if (linha.situacao !== 'ok' || linha.concluido) continue;
        await client.query(
          `UPDATE checklist_itens SET concluido = true, updated_at = now(),
                  evidencia_url = coalesce(evidencia_url, $3), atualizado_por = $4
            WHERE id = $1 AND tenant_id = $2`,
          [linha.item_id, tenantId, linha.documento?.link_url ?? null, request.user.sub],
        );
        feito.marcados += 1;
      }

      // Tarefas do que falta, sem repetir o que já está aberto.
      const abertas = new Set(
        carga.tarefas
          .filter((t) => t.status === 'aberta' || t.status === 'em_andamento')
          .map((t) => t.titulo.toLowerCase()),
      );
      const fim = op.data_encerramento_proposta ? new Date(op.data_encerramento_proposta) : null;
      const limite =
        fim && fim.getTime() > Date.now() ? new Date(fim.getTime() - 2 * 86_400_000) : null;
      const venceTarefa = limite && limite.getTime() > Date.now() ? limite.toISOString() : null;
      for (const linha of linhas) {
        if (feito.tarefas >= 20) break;
        let titulo: string | null = null;
        let prioridade: 'alta' | 'urgente' | 'normal' = 'normal';
        if (linha.situacao === 'faltando') {
          titulo = `Emitir: ${linha.titulo}`;
          prioridade = linha.obrigatorio ? 'alta' : 'normal';
        } else if (linha.situacao === 'vencido') {
          titulo = `Renovar: ${linha.titulo}`;
          prioridade = 'urgente';
        } else if (linha.situacao === 'vencendo' && linha.obrigatorio) {
          titulo = `Conferir validade: ${linha.titulo}`;
        }
        if (!titulo || abertas.has(titulo.toLowerCase())) continue;
        await client.query(
          `INSERT INTO tarefas (tenant_id, empresa_id, oportunidade_id, titulo, prioridade, vence_em)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [tenantId, op.empresa_id, id, titulo.slice(0, 200), prioridade, venceTarefa],
        );
        abertas.add(titulo.toLowerCase());
        feito.tarefas += 1;
      }

      // Data de “documentação pronta”: um dia antes do fim das propostas.
      const temPrazo = carga.prazos.some((p) => p.tipo === 'entrega_documentos');
      if (!temPrazo && fim && fim.getTime() - 86_400_000 > Date.now()) {
        await client.query(
          `INSERT INTO prazos_agenda (tenant_id, empresa_id, oportunidade_id, titulo, tipo, vence_em, fonte)
           VALUES ($1, $2, $3, 'Documentação pronta', 'entrega_documentos', $4, 'esteira')`,
          [tenantId, op.empresa_id, id, new Date(fim.getTime() - 86_400_000).toISOString()],
        );
        feito.prazo = true;
      }

      // Quem decidiu participar entra na etapa de habilitação.
      if (
        op.decisao === 'participar' &&
        ['salva', 'triagem', 'em_analise', 'decidida'].includes(op.status)
      ) {
        await client.query(
          `UPDATE oportunidades_salvas SET status = 'em_habilitacao', updated_at = now()
            WHERE id = $1 AND tenant_id = $2`,
          [id, tenantId],
        );
        await recordHistory(
          client,
          request,
          { tenant_id: op.tenant_id, empresa_id: op.empresa_id, oportunidade_id: id },
          { tipo: 'etapa', de: op.status, para: 'em_habilitacao' },
        );
        feito.etapa = true;
      }

      await audit(client, request, 'esteira.preparada', 'oportunidade', id, { ...feito });
      const final = (await carregar(client, request, id)) ?? carga;
      return { feito, esteira: montarEsteira(final) };
    });
    if (resultado === null) return reply.code(404).send({ error: 'opportunity_not_found' });
    if (resultado === 'modelo') return reply.code(400).send({ error: 'unknown_model' });
    return reply.send(resultado);
  });

  /** Planilha da documentação (Licitação, Documentos, Prazos, Tarefas e Precificação). */
  app.get('/opportunities/:id/documentacao.xlsx', async (request, reply) => {
    if (!guard(request, reply)) return reply;
    const { id } = idParams.parse(request.params);
    if (!pool) return sendDatabaseUnavailable(reply);
    const carga = await withTenant(pool, authContext(request), (client) =>
      carregar(client, request, id),
    );
    if (!carga) return reply.code(404).send({ error: 'opportunity_not_found' });
    let linhas = cruzarDocumentos(carga.itens, carga.docs);
    if (linhas.length === 0) {
      // Sem checklist ainda: a planilha sai com o modelo sugerido, sem gravar nada.
      const model = modelByCode(suggestModel(carga.op.modalidade));
      linhas = cruzarDocumentos(
        (model?.itens ?? []).map((item, i) => ({
          id: `modelo-${i}`,
          titulo: item.titulo,
          descricao: item.descricao ?? null,
          obrigatorio: item.obrigatorio ?? true,
          concluido: false,
          evidencia_url: null,
        })),
        carga.docs,
      );
    }
    const arquivo = buildWorkbook(montarPlanilha(carga, linhas));
    const nome = tiraAcento(carga.op.numero_compra ?? carga.op.orgao ?? 'licitacao') || 'licitacao';
    reply.header(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    reply.header('Content-Disposition', `attachment; filename="documentacao-${nome}.xlsx"`);
    reply.header('Cache-Control', 'no-store');
    return reply.send(arquivo);
  });
}
