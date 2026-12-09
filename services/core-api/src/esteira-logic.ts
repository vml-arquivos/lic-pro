/**
 * Esteira guiada da oportunidade: regras fixas (sem IA, sem custo) que dizem em que passo o
 * processo está, qual é o próximo e como cada documento do checklist se compara com os
 * documentos cadastrados da empresa. Tudo aqui é função pura para ser testada sem banco.
 */

export type PassoCodigo =
  'salvar' | 'ler_edital' | 'decidir' | 'documentos' | 'proposta' | 'resultado';
export type PassoEstado = 'feito' | 'atual' | 'pendente' | 'encerrado';
export type AcaoCodigo =
  'abrir_edital' | 'decidir' | 'preparar' | 'proposta' | 'resultado' | 'nenhuma';

export type Passo = {
  codigo: PassoCodigo;
  titulo: string;
  estado: PassoEstado;
  dica: string;
};

export type EsteiraFatos = {
  status: string;
  decisao: string | null;
  checklist_total: number;
  checklist_obrigatorios_pendentes: number;
  docs_faltando: number;
  docs_vencidos: number;
};

export type Proximo = { codigo: AcaoCodigo; titulo: string; texto: string; pergunta_hexa: string };

const ETAPAS_FINAIS = ['ganha', 'perdida'];
const ETAPAS_PROPOSTA = ['proposta', 'ganha', 'perdida'];
const ETAPAS_LIDO = ['em_analise', 'em_habilitacao', 'decidida', 'proposta', 'ganha', 'perdida'];

export function montarPassos(f: EsteiraFatos): Passo[] {
  const encerrada = f.status === 'arquivada' || f.decisao === 'nao_participar';
  const final = ETAPAS_FINAIS.includes(f.status);
  const feito: Record<PassoCodigo, boolean> = {
    salvar: true,
    ler_edital: ETAPAS_LIDO.includes(f.status) || f.decisao !== null,
    decidir: f.decisao === 'participar' || ETAPAS_PROPOSTA.includes(f.status),
    documentos:
      f.checklist_total > 0 &&
      f.checklist_obrigatorios_pendentes === 0 &&
      f.docs_faltando === 0 &&
      f.docs_vencidos === 0,
    proposta: ETAPAS_PROPOSTA.includes(f.status),
    resultado: final,
  };
  const base: Array<[PassoCodigo, string, string]> = [
    ['salvar', 'Escolher o edital', 'Salvo no seu pipeline.'],
    ['ler_edital', 'Ler o edital', 'Confira objeto, prazos, exigências e riscos.'],
    ['decidir', 'Decidir se participa', 'Registre participar ou não, com o motivo.'],
    ['documentos', 'Preparar a documentação', 'Checklist, validade dos documentos e pendências.'],
    ['proposta', 'Montar a proposta', 'Defina o preço e envie dentro do prazo.'],
    ['resultado', 'Resultado', 'Registre se ganhou ou perdeu.'],
  ];
  let atualMarcado = false;
  return base.map(([codigo, titulo, dica]) => {
    let estado: PassoEstado;
    if (feito[codigo]) estado = 'feito';
    else if (encerrada) estado = 'encerrado';
    else if (!atualMarcado) {
      estado = 'atual';
      atualMarcado = true;
    } else estado = 'pendente';
    return { codigo, titulo, estado, dica };
  });
}

export function proximoPasso(passos: readonly Passo[], f: EsteiraFatos): Proximo {
  if (f.status === 'arquivada' || f.decisao === 'nao_participar')
    return {
      codigo: 'nenhuma',
      titulo: 'Oportunidade encerrada',
      texto: 'Você decidiu não seguir com esta licitação. Dá para reabrir mudando a decisão.',
      pergunta_hexa: 'O que devo registrar ao encerrar uma oportunidade que não vou disputar?',
    };
  const atual = passos.find((p) => p.estado === 'atual');
  switch (atual?.codigo) {
    case 'ler_edital':
      return {
        codigo: 'abrir_edital',
        titulo: 'Leia o edital',
        texto: 'Abra o edital e veja objeto, prazos, exigências de habilitação e riscos.',
        pergunta_hexa: 'Quais pontos eu devo conferir primeiro neste edital?',
      };
    case 'decidir':
      return {
        codigo: 'decidir',
        titulo: 'Decida se vale participar',
        texto: 'Com o edital lido, registre a decisão e o motivo. Isso fica no histórico.',
        pergunta_hexa: 'Vale a pena participar desta licitação? Quais os riscos?',
      };
    case 'documentos': {
      const pend: string[] = [];
      if (f.checklist_total === 0) pend.push('o checklist ainda não foi criado');
      if (f.docs_faltando > 0) pend.push(`${f.docs_faltando} documento(s) não cadastrado(s)`);
      if (f.docs_vencidos > 0) pend.push(`${f.docs_vencidos} documento(s) vencido(s)`);
      if (f.checklist_obrigatorios_pendentes > 0)
        pend.push(`${f.checklist_obrigatorios_pendentes} item(ns) obrigatório(s) sem conferir`);
      return {
        codigo: 'preparar',
        titulo: 'Prepare a documentação',
        texto: pend.length
          ? `Falta resolver: ${pend.join('; ')}.`
          : 'Confira os itens do checklist.',
        pergunta_hexa: 'Quais documentos de habilitação preciso reunir para esta licitação?',
      };
    }
    case 'proposta':
      return {
        codigo: 'proposta',
        titulo: 'Monte a proposta',
        texto: 'Calcule o preço no Simulador, envie dentro do prazo e mova para “Proposta”.',
        pergunta_hexa: 'Como devo montar a proposta de preço desta licitação?',
      };
    case 'resultado':
      return {
        codigo: 'resultado',
        titulo: 'Registre o resultado',
        texto: 'Quando sair o resultado, mova para “Ganha” ou “Perdida”.',
        pergunta_hexa: 'O que fazer depois que o resultado da licitação sair?',
      };
    default:
      return {
        codigo: 'nenhuma',
        titulo: 'Processo concluído',
        texto: 'Todos os passos estão feitos.',
        pergunta_hexa: 'O que fazer depois de concluir esta licitação?',
      };
  }
}

// ------------------------------------------------------------- Documentos

export type TipoDocumento =
  | 'contrato_social'
  | 'certidao_federal'
  | 'certidao_fgts'
  | 'certidao_trabalhista'
  | 'certidao_estadual'
  | 'certidao_municipal'
  | 'certidao_falencia'
  | 'balanco'
  | 'atestado_capacidade'
  | 'declaracao';

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Liga o título de um item do checklist ao tipo de documento cadastrado da empresa. */
export function tipoDoItem(titulo: string): TipoDocumento | null {
  const t = semAcento(titulo);
  if (/contrato social|ato constitutivo|estatuto/.test(t)) return 'contrato_social';
  if (/fgts/.test(t)) return 'certidao_fgts';
  if (/trabalhist|cndt/.test(t)) return 'certidao_trabalhista';
  if (/falencia|recuperacao judicial/.test(t)) return 'certidao_falencia';
  if (/federa|divida ativa da uniao|receita federal/.test(t)) return 'certidao_federal';
  if (/estadual/.test(t)) return 'certidao_estadual';
  if (/municipal/.test(t)) return 'certidao_municipal';
  if (/balanco|demonstra/.test(t)) return 'balanco';
  if (/atestado|capacidade tecnica/.test(t)) return 'atestado_capacidade';
  if (/^declara/.test(t)) return 'declaracao';
  return null;
}

export type SituacaoDoc = 'ok' | 'vencendo' | 'vencido' | 'faltando' | 'sem_validade' | 'conferir';

export type DocEmpresa = {
  id: string;
  tipo: string;
  nome: string;
  numero: string | null;
  valido_ate: string | null;
  situacao: string;
  dias_restantes: number | null;
  link_url: string | null;
};

export type ItemEntrada = {
  id: string;
  titulo: string;
  descricao: string | null;
  obrigatorio: boolean;
  concluido: boolean;
  evidencia_url: string | null;
};

export type DocumentoLinha = {
  item_id: string;
  titulo: string;
  obrigatorio: boolean;
  concluido: boolean;
  situacao: SituacaoDoc;
  tipo: TipoDocumento | null;
  documento: {
    id: string;
    nome: string;
    numero: string | null;
    valido_ate: string | null;
    dias_restantes: number | null;
    link_url: string | null;
  } | null;
  /** Texto curto do que fazer. */
  acao: string;
};

/** Entre vários documentos do mesmo tipo, vale o que tem validade mais longa (ou sem validade). */
function melhorDoc(docs: readonly DocEmpresa[]): DocEmpresa | null {
  let melhor: DocEmpresa | null = null;
  for (const doc of docs) {
    if (!melhor) melhor = doc;
    else if (doc.valido_ate === null && melhor.valido_ate !== null) melhor = doc;
    else if (
      doc.valido_ate !== null &&
      melhor.valido_ate !== null &&
      doc.valido_ate > melhor.valido_ate
    )
      melhor = doc;
  }
  return melhor;
}

export function cruzarDocumentos(
  itens: readonly ItemEntrada[],
  docs: readonly DocEmpresa[],
): DocumentoLinha[] {
  return itens.map((item) => {
    const tipo = tipoDoItem(item.titulo);
    const doc = tipo ? melhorDoc(docs.filter((d) => d.tipo === tipo)) : null;
    let situacao: SituacaoDoc;
    let acao: string;
    if (!tipo) {
      situacao = 'conferir';
      acao = 'Confira no edital e marque quando estiver pronto.';
    } else if (!doc && tipo === 'declaracao') {
      situacao = 'conferir';
      acao = 'Declaração feita para cada licitação: gere e anexe.';
    } else if (!doc) {
      situacao = 'faltando';
      acao = 'Emita e cadastre em Documentos.';
    } else if (doc.situacao === 'vencido') {
      situacao = 'vencido';
      acao = 'Renove e atualize a validade.';
    } else if (doc.situacao === 'vencendo') {
      situacao = 'vencendo';
      acao = `Vence em ${doc.dias_restantes ?? 0} dia(s). Confirme se cobre a data da disputa.`;
    } else if (doc.situacao === 'sem_validade') {
      situacao = 'sem_validade';
      acao = 'Sem validade informada. Confira a data na certidão.';
    } else {
      situacao = 'ok';
      acao = 'Pronto.';
    }
    return {
      item_id: item.id,
      titulo: item.titulo,
      obrigatorio: item.obrigatorio,
      concluido: item.concluido,
      situacao,
      tipo,
      documento: doc
        ? {
            id: doc.id,
            nome: doc.nome,
            numero: doc.numero,
            valido_ate: doc.valido_ate,
            dias_restantes: doc.dias_restantes,
            link_url: doc.link_url,
          }
        : null,
      acao,
    };
  });
}

export function resumoDocumentos(linhas: readonly DocumentoLinha[]) {
  const conta = (s: SituacaoDoc) => linhas.filter((l) => l.situacao === s).length;
  return {
    total: linhas.length,
    prontos: conta('ok') + conta('sem_validade'),
    vencendo: conta('vencendo'),
    vencidos: conta('vencido'),
    faltando: conta('faltando'),
    conferir: conta('conferir'),
  };
}

export const SITUACAO_ROTULO: Record<SituacaoDoc, string> = {
  ok: 'Em dia',
  vencendo: 'Vencendo',
  vencido: 'Vencido',
  faltando: 'Faltando',
  sem_validade: 'Sem validade informada',
  conferir: 'Conferir no edital',
};
