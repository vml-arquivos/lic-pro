# Conciliação de pagamento — preparação comercial

Base: main `3ff1541` (reforço de isolamento; CI #135 aprovada).
O objetivo desta etapa é impedir liberação indevida de curso ou assinatura por aviso
de pagamento inválido, sem alterar planos, preços, créditos, checkout ou banco.

## Alterações

- Asaas: o evento de confirmação consulta o pagamento pelo ID no gateway. O aviso
  sozinho não é suficiente para escolher a cobrança. Confere ID, status, referências
  e vínculo com a cobrança local. Valor positivo confirmado não pode ser inferior ao
  contratado (em centavos, incluindo eventual cupom); valores maiores podem ser
  legítimos, por exemplo juros. Divergências precisam de conciliação operacional.
- Mercado Pago: conserva o vínculo confirmado na consulta da autorização recorrente
  quando o pagamento não traz a referência; rejeita contradições. Evita nova consulta
  desnecessária durante o processamento do evento aprovado.
- Eventos prematuros, sem vínculo ou com valor insuficiente revertem o SAVEPOINT, sem
  consumir a chave de idempotência. Não amplia a permissão de DELETE da tabela de
  auditoria. Não se pressupõe que o provedor reenviará um evento que recebeu HTTP 200;
  conciliação periódica e reenvio controlado continuam necessários.
- Uma transação de pagamento não pode registrar a mesma identidade do gateway em
  cobranças diferentes. Repetição do mesmo evento não duplica a receita.
- Recebimento confirmado após cancelamento/reembolso fica no financeiro, mas não
  reativa a adesão automaticamente. Avisos tardios de vencimento/cancelamento não
  reativam adesão terminal, e reembolso de cobrança terminal não altera a assinatura
  atual. Recebimento tardio exige conciliação manual e não dispara e-mail de reativação.

## Limites e próximos passos de homologação

- Nenhum pagamento, reembolso, mudança de preço ou ativação comercial real.
- Gateway simulado em teste automatizado; não é homologação externa. Confirmar
  credenciais sandbox, moeda, identificadores e eventos reais de assinatura/curso,
  primeiro pagamento, renovação, inadimplência, restituição e cancelamento.
- O tratamento de eventos não-pagos ainda precisa de conciliação canônica completa
  com o gateway, incluindo reordenamento de eventos, reembolsos antigos e expiração.
  Também é necessário homologar concorrência do checkout, falhas de criação remota,
  recuperação automática e os limites/snapshots da assinatura. Não abrir vendas
  antes dessa homologação.
- Não há alterações às 49 migrations, dependências, interfaces, serviços de IA ou
  configurações. Usar instalação congelada na CI oficial. Após aprovação, reimplantar
  somente Core (desde que a versão anterior do Web esteja implantada e homologada).

## Evidências de teste local

- Core completo: 1.077 testes aprovados em 66 arquivos, incluindo integração dos
  dois gateways com PostgreSQL real e credenciais simuladas. Build, TypeScript e lint.
- Asaas: recusa valor insuficiente, referência divergente, pagamento sem vínculo;
  mesmo evento pode ser confirmado após correção do valor. Recebimento e atraso
  posteriores ao cancelamento não reativam a assinatura.
- Mercado Pago: valor insuficiente não libera; evento de pagamento sem vínculo pode
  chegar antes da autorização da assinatura e não impede a confirmação posterior.
- Instalação local pré-existente de dependências; não repetida instalação congelada.
  PostgreSQL local com 49 migrations em cópia descartável (apenas a instrução de
  instalação pgcrypto foi omitida por indisponibilidade no ambiente local; migrations
  da entrega intactas). CI oficial é a barreira para implantação.
