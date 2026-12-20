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
    expect(dossie.secoes.map((s) => s.nome)).toEqual(['Resumo', 'Itens', 'Documentos publicados']);
    const resumo = dossie.secoes[0]!;
    expect(resumo.linhas).toContainEqual(['Abertura das propostas', '04/01/2027 08:30']);
    expect(resumo.linhas).toContainEqual(['Orçamento sigiloso', 'Não']);
    expect(JSON.stringify(resumo)).not.toMatch(/tenant|bruto|"x"/);
    const itens = dossie.secoes[1]!;
    expect(itens.cabecalho).toEqual([
      'Número',
      'Descrição',
      'Quantidade',
      'Valor unitário estimado',
    ]);
    expect(itens.linhas[0]).toEqual(['1', 'Cimento CP II', 500, 38.5]);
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
    const dossie = montarDossie(ID, {
      edital: EDITAL,
      extras: [
        { nome: 'Resultados', resposta: { error: 'itens_nao_coletados' } },
        { nome: 'Leitura', resposta: null },
        { nome: 'Preços pagos', resposta: { itens: [{ preco: 10, fornecedor: 'ACME' }] } },
      ],
    })!;
    expect(dossie.secoes.map((s) => s.nome)).toContain('Preços pagos');
    expect(dossie.secoes.map((s) => s.nome)).not.toContain('Resultados');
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
    expect(abas).toHaveLength(3);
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
      'Resumo',
      'Itens',
      'Documentos publicados',
      'Documentação técnica',
      'Leitura do edital',
      'Concorrentes',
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
