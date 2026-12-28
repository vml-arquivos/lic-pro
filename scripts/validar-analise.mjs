// Node 22.18+ ou 24. Não chama serviços externos.
import assert from 'node:assert/strict';
import test from 'node:test';
import { escopoAnalise } from '../apps/web/lib/escopo-analise.ts';
import { tsImport } from 'tsx/esm/api';
const { chaveAnalise, lerGuardada, solicitarAnalise } = await tsImport(
  '../apps/web/app/radar/[editalId]/analise-sessao.ts',
  import.meta.url,
);
import { dadosPosteriores } from '../apps/web/app/radar/[editalId]/analise-vigencia.ts';

const conta = { id: 'u', tenant_id: 't', empresa_id: 'e', area: 'empresa', papel: 'admin' };
const a = escopoAnalise(conta, 'sessao-1');
const b = escopoAnalise({ ...conta, id: 'outro' }, 'sessao-1');
const itens = new Map();
globalThis.window = {
  sessionStorage: {
    getItem: (k) => itens.get(k) ?? null,
    removeItem: (k) => itens.delete(k),
    setItem: (k, v) => itens.set(k, v),
  },
};

test('separa usuário, tenant, empresa, papel, área, sessão e edital', () => {
  assert.ok(a);
  for (const campo of Object.keys(conta)) {
    assert.notEqual(a, escopoAnalise({ ...conta, [campo]: 'outro' }, 'sessao-1'));
  }
  assert.notEqual(a, escopoAnalise(conta, 'sessao-2'));
  assert.notEqual(chaveAnalise('a:b', 'c'), chaveAnalise('a', 'b:c'));
  assert.equal(escopoAnalise(null, 'sessao-1'), null);
  assert.equal(escopoAnalise(conta), null);
  assert.equal(escopoAnalise({ ...conta, tenant_id: '' }, 'sessao-1'), null);
  assert.equal(escopoAnalise({ ...conta, empresa_id: undefined }, 'sessao-1'), null);
  assert.ok(escopoAnalise({ ...conta, empresa_id: null }, 'sessao-1'));
});

test('ignora dados ambíguos e preserva os registros antigos', () => {
  const antigo = JSON.stringify({ texto: 'legado', gerada_em: new Date().toISOString() });
  itens.set('lc-analise-ia:x', antigo);
  itens.set('lc-analise-ia-v3:u:x', antigo);
  assert.equal(lerGuardada(a, 'x'), null);
  assert.equal(itens.size, 2);
});

test('uma chamada simultânea na aba e reutilização sem novo POST', async () => {
  let chamadas = 0;
  globalThis.fetch = async (url, init) => {
    if (url === '/api/ana/escopo') return Response.json({ escopo: a });
    chamadas++;
    assert.equal(url, '/api/ana/analise-edital');
    assert.equal(init.headers['x-escopo-analise'], a);
    assert.deepEqual(JSON.parse(init.body), { edital_id: 'x' });
    return Response.json({ texto: 'parecer' });
  };
  const primeiro = solicitarAnalise(a, 'x');
  assert.equal(primeiro, solicitarAnalise(a, 'x'));
  const resultado = await primeiro;
  assert.ok(resultado.ok);
  assert.deepEqual(lerGuardada(a, 'x'), resultado.analise);
  assert.equal(lerGuardada(b, 'x'), null);
  assert.equal(lerGuardada(a, 'y'), null);
  assert.equal(chamadas, 1);
  assert.ok(dadosPosteriores(resultado.analise.iniciada_em, ['2100-01-01']));
});

test('recusa cópia de outro escopo, JSON quebrado e datas inválidas', () => {
  const chave = chaveAnalise(b, 'x');
  itens.set(chave, itens.get(chaveAnalise(a, 'x')));
  assert.equal(lerGuardada(b, 'x'), null);
  itens.set(chave, '{');
  assert.equal(lerGuardada(b, 'x'), null);
  itens.set(chave, JSON.stringify({ chave, texto: 'x', iniciada_em: '?', gerada_em: '?' }));
  assert.equal(lerGuardada(b, 'x'), null);
});

test('erro não substitui parecer nem bloqueia uma nova tentativa explícita', async () => {
  globalThis.fetch = async () => new Response(null, { status: 409 });
  assert.equal((await solicitarAnalise(a, 'x')).status, 409);
  globalThis.fetch = async (url) =>
    url === '/api/ana/escopo' ? Response.json({ escopo: a }) : Response.json({ texto: ' ' });
  assert.equal((await solicitarAnalise(a, 'x')).ok, false);
  globalThis.fetch = async () => Promise.reject(new Error('offline'));
  await assert.rejects(solicitarAnalise(a, 'x'));
  assert.equal(lerGuardada(a, 'x').texto, 'parecer');
  globalThis.fetch = async (url) =>
    url === '/api/ana/escopo' ? Response.json({ escopo: a }) : Response.json({ texto: 'novo' });
  await solicitarAnalise(a, 'x');
  assert.equal(lerGuardada(a, 'x').texto, 'novo');
});

test('armazenamento indisponível mantém resposta só na tela', async () => {
  delete globalThis.window;
  globalThis.fetch = async (url) =>
    url === '/api/ana/escopo' ? Response.json({ escopo: a }) : Response.json({ texto: 'novo' });
  assert.equal(lerGuardada(a, 'x'), null);
  assert.equal((await solicitarAnalise(a, 'x')).analise.texto, 'novo');
});
