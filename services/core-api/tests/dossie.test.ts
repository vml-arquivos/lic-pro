import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import {
  celula,
  montarDossie,
  nomeDoArquivo,
  planilhaDoDossie,
  registerDossieRoutes,
  rotulo,
  secoesDe,
} from '../src/dossie.js';
import { buildApp } from '../src/server.js';

const ID = '2f58e212-bf46-4d30-99ce-02097d4b94e1';

const EDITAL = {
  edital: {
    id: ID,
    tenant_id: 'x',
    titulo: 'Materiais de construção',
    orgao: 'Município de Britânia',
    data_abertura_proposta: '2027-01-04T11:30:00Z',
    data_encerramento_proposta: '2027-01-04T12:00:00Z',
    data_publicacao: '2026-12-18',
    valor_total_estimado: 5414711.4,
    orcamento_sigiloso: false,
    dados: { bruto: true },
  },
  itens: [
    {
      id: 'i1',
      numero: '1',
      descricao: 'Cimento CP II',
      quantidade: 500,
      valor_unitario_estimado: 38.5,
    },
    {
      id: 'i2',
      numero: '2',
      descricao: '=HYPERLINK("x")',
      quantidade: 10,
      valor_unitario_estimado: 2,
    },
  ],
  documentos: [{ titulo: 'Edital', tipo: 'Edital', url: 'https://pncp.gov.br/a' }],
};

describe('dossiê do edital: montagem', () => {
  it('rótulos legíveis e datas no padrão brasileiro (Brasília)', () => {
    expect(rotulo('valor_unitario_estimado')).toBe('Valor unitário estimado');
    expect(rotulo('forma_de_contratacao')).toBe('Forma de contratação');
    expect(rotulo('exigencias_e_condicoes')).toBe('Exigencias e condições');
    expect(celula('2027-01-04T11:30:00Z')).toBe('04/01/2027 08:30');
    expect(celula('2026-12-18')).toBe('18/12/2026');
    expect(celula('5414711.40')).toBe(5414711.4);
    expect(celula('30.000000')).toBe(30);
    expect(celula('39973354000158')).toBe('39973354000158');
    expect(celula('(9476) | 21-0')).toBe('(9476) | 21-0');
    expect(celula(true)).toBe('Sim');
    expect(celula(Number.NaN)).toBeNull();
    expect(celula({ a: 1 })).toBeNull();
    expect(celula('2027-01-04T08:30:00')).toBe('2027-01-04T08:30:00');
  });

  it('resumo, itens e documentos sem campos internos', () => {
    const dossie = montarDossie(
      ID,
      { edital: EDITAL, extras: [] },
      new Date('2026-12-20T12:00:00Z'),
    )!;
    expect(dossie.titulo).toBe('Materiais de construção');
    expect(dossie.secoes.map((s) => s.nome)).toEqual([
      'Análise da oportunidade',
      'Resumo',
      'Itens',
      'Documentos publicados',
    ]);
    const resumo = dossie.secoes[1]!;
    expect(resumo.linhas).toContainEqual([
      'Início do recebimento de propostas',
      '04/01/2027 08:30',
    ]);
    expect(resumo.linhas).toContainEqual(['Orçamento sigiloso', 'Não']);
    expect(resumo.linhas[0]).toEqual(['Objeto', 'Materiais de construção']);
    expect(JSON.stringify(resumo)).not.toMatch(/tenant|bruto|"x"/);
    const itens = dossie.secoes[2]!;
    expect(itens.cabecalho).toEqual([
      'Item',
      'Descrição',
      'Quantidade',
      'Valor unitário estimado',
      'Valor total estimado',
    ]);
    expect(itens.linhas[0]).toEqual(['1', 'Cimento CP II', 500, 38.5, 19250]);
    // Itens como o banco devolve (texto): quantidade e valor viram número.
    const doBanco = montarDossie(ID, {
      edital: {
        ...EDITAL,
        itens: [
          {
            numero: '1',
            descricao: 'Luva',
            quantidade: '30.000000',
            valor_unitario_estimado: '44.13',
          },
        ],
      },
      extras: [],
    })!;
    expect(doBanco.secoes.find((s) => s.nome === 'Itens')!.linhas[0]).toEqual([
      '1',
      'Luva',
      30,
      44.13,
      1323.9,
    ]);
    expect(dossie.secoes[3]!.cabecalho).toEqual(['Tipo', 'Documento', 'Link']);
    expect(nomeDoArquivo(dossie)).toBe('dossie-materiais-de-construcao-2026-12-20.xlsx');
  });

  it('fontes extras: várias listas viram seções; erro e vazio ficam de fora', () => {
    const secoes = secoesDe('Concorrentes', {
      do_orgao: [{ nome: 'Empresa A', vitorias: 4, cnpj: '1' }],
      parecidos: { lista: [{ nome: 'Empresa B', vitorias: 2 }] },
      vazio: [],
    });
    expect(secoes.map((s) => s.nome)).toEqual([
      'Concorrentes · Do órgão',
      'Concorrentes · Parecidos · Lista',
    ]);
    expect(secoesDe('Preços pagos', { itens: [{ preco: 10 }] }).map((s) => s.nome)).toEqual([
      'Preços pagos',
    ]);
    expect(secoesDe('x', 'texto')).toEqual([]);
  });

  it('seções escolhidas: exigências, pontos, alertas, concorrentes; vazio e técnico ficam de fora', () => {
    const dossie = montarDossie(ID, {
      edital: EDITAL,
      extras: [
        {
          nome: 'Documentação técnica',
          resposta: {
            documentacao: {
              grupos: [
                {
                  grupo: 'participacao',
                  titulo: 'Para participar',
                  exigencias: [
                    { id: 'a', titulo: 'Credenciamento', detalhe: 'Cadastre-se', base: 'Edital' },
                  ],
                },
              ],
              documentos: [{ papel: 'edital', url: 'https://x' }],
              pontos_de_atencao: ['Registro de preços: a ata não obriga a compra.'],
            },
          },
        },
        {
          nome: 'Leitura do edital',
          resposta: {
            documentos: [{ chave: 'k', nome: 'EDITAL' }],
            fatos: [
              { id: 'f', grupo: 'participacao', rotulo: 'Validade', valor: '60 dias', pagina: 2 },
            ],
            alertas: [{ id: 'al', texto: 'Entrega em 5 dias úteis.' }],
          },
        },
        {
          nome: 'Preços pagos',
          resposta: { itens: [], nao_comparados: [{ numero: '1', motivo: 'sem código' }] },
        },
        {
          nome: 'Concorrentes',
          resposta: {
            neste_edital: { vencedores: [] },
            do_orgao: [
              {
                chave: 'c',
                cnpj: '1',
                nome: 'Empresa A',
                vitorias: 4,
                valor_contratos: 10,
                origens: ['x'],
              },
            ],
            fontes: [{ nome: 'PNCP', url: 'https://x' }],
          },
        },
        {
          nome: 'Resultados',
          resposta: { itens: [{ numero: '1', resultado: null, estado_resultado: 'x' }] },
        },
      ],
    })!;
    const nomes = dossie.secoes.map((s) => s.nome);
    expect(nomes).toEqual([
      'Análise da oportunidade',
      'Resumo',
      'Itens',
      'Documentos publicados',
      'Documentação exigida',
      'Pontos do edital',
      'Alertas e pontos de atenção',
      'Quem mais vende para este órgão',
    ]);
    const por = (nome: string) => dossie.secoes.find((s) => s.nome === nome)!;
    expect(por('Documentação exigida').linhas[0]).toEqual([
      'Para participar',
      'Credenciamento',
      'Cadastre-se',
      'Edital',
    ]);
    expect(por('Pontos do edital').cabecalho).toEqual(['Assunto', 'O que diz', 'Página']);
    expect(por('Alertas e pontos de atenção').linhas).toEqual([
      ['Entrega em 5 dias úteis.'],
      ['Registro de preços: a ata não obriga a compra.'],
    ]);
    expect(por('Quem mais vende para este órgão').cabecalho).toEqual([
      'Empresa',
      'CNPJ',
      'Contratos',
      'Valor contratado',
    ]);
    expect(JSON.stringify(dossie)).not.toMatch(/sem código|PNCP|https:\/\/x/);
  });

  it('análise da oportunidade: ponto principal, fortes, atenção, necessário e como agir', () => {
    const fontes = {
      edital: {
        ...EDITAL,
        edital: {
          ...EDITAL.edital,
          modalidade: 'Pregão - Presencial',
          municipio_nome: 'Britânia',
          uf: 'GO',
          srp: true,
          criterio_julgamento: 'Menor preço',
        },
        itens: [
          {
            numero: '1',
            descricao: 'Cimento',
            quantidade: 1000,
            valor_unitario_estimado: 40,
            beneficio: 'Exclusiva ME/EPP',
          },
          {
            numero: '2',
            descricao: 'Areia',
            quantidade: 10,
            valor_unitario_estimado: 100,
            beneficio: 'Não se aplica',
          },
        ],
      },
      extras: [
        {
          nome: 'Leitura do edital',
          resposta: {
            fatos: [
              { rotulo: 'Validade da proposta', valor: '60 dias', pagina: 1 },
              { rotulo: 'Amostra', valor: 'Exigida, em até 3 dias úteis', pagina: 2 },
            ],
            alertas: [
              { texto: 'Entrega rápida: 5 dias úteis após o pedido.' },
              { texto: 'Pede amostra. Conte com tempo para preparar.' },
            ],
          },
        },
        {
          nome: 'Documentação técnica',
          resposta: {
            documentacao: {
              grupos: [
                {
                  titulo: 'Habilitação',
                  exigencias: [{ titulo: 'CNPJ' }, { titulo: 'Certidão FGTS' }],
                },
              ],
            },
          },
        },
        {
          nome: 'Concorrentes',
          resposta: { do_orgao: [{ nome: 'Empresa A', vitorias: 4, valor_contratos: 1000 }] },
        },
      ],
    };
    const dossie = montarDossie(ID, fontes, new Date('2026-12-20T12:00:00Z'))!;
    const analise = dossie.secoes[0]!;
    expect(analise.nome).toBe('Análise da oportunidade');
    const por = Object.fromEntries(analise.linhas.map((l) => [l[0], String(l[1])]));
    expect(por['Ponto mais importante']).toContain('sessão presencial em Britânia/GO');
    expect(por['Pontos fortes']).toContain('Registro de preços');
    expect(por['Pontos fortes']).toContain('1 item tem benefício para ME/EPP');
    expect(por['Pontos fortes']).toContain('15 dias até o encerramento informado');
    expect(por['O que chama atenção']).toContain('Amostra: Exigida, em até 3 dias úteis (pág. 2).');
    // A leitura já trouxe a amostra; o alerta de entrega rápida entra porque não há fato de entrega.
    expect(por['O que chama atenção']).toContain('Entrega rápida');
    expect(por['O que chama atenção'].match(/amostra/gi)?.length).toBe(1);
    expect(por['O que é necessário']).toContain('2 exigências de documentação');
    expect(por['O que é necessário']).toContain('validade de 60 dias');
    expect(por['Como agir']).toMatch(/^1\. /);
    expect(por['Onde está o valor']).toContain('Item 1: Cimento');
    expect(por['Onde está o valor']).toContain('(98%)');
    expect(por['Quem mais vende para o órgão']).toContain('Empresa A — 4 contratos');
  });

  it('avisa pelo encerramento e nunca pelo início de recebimento', () => {
    const base = { edital: EDITAL, extras: [] };
    const vencida = montarDossie(ID, base, new Date('2027-02-01T12:00:00Z'))!;
    expect(vencida.secoes[0]!.linhas[0]![1]).toContain(
      'prazo informado de envio de propostas já terminou',
    );
    const perto = montarDossie(ID, base, new Date('2027-01-02T12:00:00Z'))!;
    expect(perto.secoes[0]!.linhas[0]![1]).toContain(
      'encerramento informado das propostas ocorre em até 2 dias',
    );
  });

  it('exemplo DNIT: início anterior a hoje e encerramento futuro não sinalizam prazo vencido', () => {
    const fontes = {
      edital: {
        ...EDITAL,
        edital: {
          ...EDITAL.edital,
          data_abertura_proposta: '2026-12-24T11:00:00Z',
          data_encerramento_proposta: '2027-02-22T18:00:00Z',
          situacao: 'Divulgada no PNCP',
        },
      },
      extras: [],
    };
    const dossie = montarDossie(ID, fontes, new Date('2026-12-27T22:00:00Z'))!;
    const analise = Object.fromEntries(dossie.secoes[0]!.linhas.map((l) => [l[0], String(l[1])]));
    expect(analise['Pontos fortes']).toContain('até o encerramento informado das propostas');
    expect(analise['O que chama atenção']).not.toMatch(/prazo.*terminou|abertura já passou/i);
    expect(analise['Como agir']).toContain('Faça a cotação');
  });

  it('distingue prazo futuro de poucas horas, o instante final e o prazo encerrado há minutos', () => {
    const base = { edital: EDITAL, extras: [] };
    const principal = (data: string) =>
      montarDossie(ID, base, new Date(data))!.secoes[0]!.linhas[0]![1];
    expect(principal('2027-01-04T11:59:00Z')).toContain('em até 24 horas');
    expect(principal('2027-01-04T12:00:00Z')).toContain('já terminou');
    expect(principal('2027-01-04T12:01:00Z')).toContain('já terminou');
  });

  it('não afirma prazo quando faltam hora/fuso ou as datas são inconsistentes', () => {
    for (const fim of [null, '2027-01-04', '2027-01-04T12:00:00', 'inválido']) {
      const fontes = {
        edital: { ...EDITAL, edital: { ...EDITAL.edital, data_encerramento_proposta: fim } },
        extras: [],
      };
      const analise = montarDossie(ID, fontes, new Date('2026-12-27T22:00:00Z'))!.secoes[0]!;
      expect(analise.linhas[0]![1]).toContain('Prazo de encerramento das propostas não confirmado');
      expect(analise.linhas.find((l) => l[0] === 'Como agir')![1]).not.toContain('Faça a cotação');
    }
    const fontes = {
      edital: {
        ...EDITAL,
        edital: { ...EDITAL.edital, data_encerramento_proposta: '2027-01-03T12:00:00Z' },
      },
      extras: [],
    };
    expect(
      montarDossie(ID, fontes, new Date('2026-12-27T22:00:00Z'))!.secoes[0]!.linhas[0]![1],
    ).toContain('Datas de recebimento inconsistentes');
  });

  it('dá prioridade à situação impeditiva mesmo com encerramento futuro', () => {
    for (const situacao of ['Suspensa', 'Anulada', 'Revogada', 'Encerrada', 'Em julgamento']) {
      const fontes = { edital: { ...EDITAL, edital: { ...EDITAL.edital, situacao } }, extras: [] };
      const analise = montarDossie(ID, fontes, new Date('2026-12-27T22:00:00Z'))!.secoes[0]!;
      expect(analise.linhas[0]![1]).toContain(`Situação informada: ${situacao}`);
      expect(analise.linhas.find((l) => l[0] === 'Como agir')![1]).not.toContain('Faça a cotação');
    }
  });

  it('resultados só com item que já tem resultado', () => {
    const dossie = montarDossie(ID, {
      edital: EDITAL,
      extras: [
        {
          nome: 'Resultados',
          resposta: {
            itens: [
              {
                numero: '1',
                descricao: 'Cimento',
                resultado: { fornecedor: 'ACME', valor_unitario_homologado: 30 },
              },
              { numero: '2', descricao: 'Areia', resultado: null },
            ],
          },
        },
      ],
    })!;
    const r = dossie.secoes.find((s) => s.nome === 'Resultados por item')!;
    expect(r.linhas).toEqual([['1', 'Cimento', 'ACME', 30]]);
  });

  it('edital inexistente não monta dossiê', () => {
    expect(montarDossie(ID, { edital: null, extras: [] })).toBeNull();
    expect(montarDossie(ID, { edital: { erro: 1 }, extras: [] })).toBeNull();
  });

  it('planilha: primeira aba com título e data; uma aba por seção', () => {
    const dossie = montarDossie(
      ID,
      { edital: EDITAL, extras: [] },
      new Date('2026-12-20T12:00:00Z'),
    )!;
    const abas = planilhaDoDossie(dossie);
    expect(abas).toHaveLength(4);
    expect(abas[0]!.cabecalho).toEqual(['Tópico', 'Análise']);
    expect(abas[0]!.linhas[0]).toEqual(['Edital', 'Materiais de construção']);
    expect(abas[0]!.linhas[1]).toEqual(['Gerado em', '20/12/2026 09:00']);
  });
});

describe('dossiê do edital: rotas', () => {
  /** App mínimo com as rotas do edital simuladas, para conferir o repasse do login. */
  function appSimulado() {
    const app = Fastify({ logger: false });
    const vistos: { url: string; auth?: string; acting?: string }[] = [];
    const registrar = (url: string, corpo: unknown, status = 200) =>
      app.get(url, async (request, reply) => {
        vistos.push({
          url: request.url,
          auth: request.headers.authorization,
          acting: request.headers['x-acting-as'] as string | undefined,
        });
        if (request.headers.authorization !== 'Bearer ok') return reply.code(401).send({});
        return reply.code(status).send(corpo);
      });
    registrar('/editais/:editalId', EDITAL);
    registrar('/editais/:id/documentacao-tecnica', {
      grupos: [{ titulo: 'Atestado', exigencia: 'Sim' }],
    });
    registrar('/editais/:id/leitura', {
      fatos: [{ rotulo: 'Validade', valor: '60 dias', pagina: 2 }],
    });
    registrar('/editais/:id/historico-precos', { error: 'x' }, 502);
    registrar('/editais/:id/concorrentes', { do_orgao: [{ nome: 'Empresa A', vitorias: 4 }] });
    registrar('/editais/:id/resultados', { error: 'itens_nao_coletados' });
    registerDossieRoutes(app);
    return { app, vistos };
  }

  it('JSON e planilha com o mesmo login de quem pediu', async () => {
    const { app, vistos } = appSimulado();
    const headers = { authorization: 'Bearer ok', 'x-acting-as': 'empresa' };
    const json = await app.inject({ method: 'GET', url: `/editais/${ID}/dossie`, headers });
    expect(json.statusCode).toBe(200);
    const nomes = json.json().secoes.map((s: { nome: string }) => s.nome);
    expect(nomes).toEqual([
      'Análise da oportunidade',
      'Resumo',
      'Itens',
      'Documentos publicados',
      'Pontos do edital',
      'Quem mais vende para este órgão',
    ]);
    expect(vistos.every((v) => v.auth === 'Bearer ok' && v.acting === 'empresa')).toBe(true);
    const xlsx = await app.inject({ method: 'GET', url: `/editais/${ID}/dossie.xlsx`, headers });
    expect(xlsx.statusCode).toBe(200);
    expect(xlsx.headers['content-type']).toContain('spreadsheetml');
    expect(xlsx.headers['content-disposition']).toContain('dossie-materiais-de-construcao-');
    expect(xlsx.rawPayload.subarray(0, 2).toString()).toBe('PK');
    await app.close();
  });

  it('sem acesso ao edital: 404; identificador inválido: 400', async () => {
    const { app } = appSimulado();
    const negado = await app.inject({
      method: 'GET',
      url: `/editais/${ID}/dossie`,
      headers: { authorization: 'Bearer outro' },
    });
    expect(negado.statusCode).toBe(404);
    const invalido = await app.inject({ method: 'GET', url: '/editais/abc/dossie.xlsx' });
    expect(invalido.statusCode).toBe(400);
    await app.close();
  });

  it('no app real exige login', async () => {
    const app = buildApp({ jwtSecret: 'test-secret', logger: false });
    for (const url of [`/editais/${ID}/dossie`, `/editais/${ID}/dossie.xlsx`]) {
      const resposta = await app.inject({ method: 'GET', url });
      expect(resposta.statusCode).toBe(401);
    }
    await app.close();
  });
});
