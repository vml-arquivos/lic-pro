import { beforeEach, describe, expect, it, vi } from 'vitest';
import { escopoAnalise } from './escopo-analise';
import { POST } from '../app/api/ana/analise-edital/route';
import { GET } from '../app/api/core/[...path]/route';

const mocks = vi.hoisted(() => ({
  conta: vi.fn(),
  ia: vi.fn(async () => Response.json({ texto: 'ok' })),
  core: vi.fn(async () => Response.json({ titulo: 'ok' })),
}));
vi.mock('next/headers', () => ({ cookies: () => ({ get: () => ({ value: 'teste' }) }) }));
vi.mock('./session', () => ({ getSession: mocks.conta }));
vi.mock('../app/api/_lib/ai-proxy', () => ({ proxyAi: mocks.ia }));
vi.mock('../app/api/_lib/core-proxy', () => ({ proxyCore: mocks.core }));

const conta = { id: 'u1', tenant_id: 't1', empresa_id: 'e1', area: 'empresa', papel: 'admin' };
const chave = escopoAnalise(conta, 'teste') ?? '';
const contexto = { params: { path: ['editais', 'x', 'dossie'] } };

describe('escopo da sessão do relatório', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.conta.mockResolvedValue(conta);
  });

  it.each([
    null,
    { ...conta, id: 'u2' },
    { ...conta, tenant_id: 't2' },
    { ...conta, empresa_id: 'e2' },
  ])('não encaminha o pedido de uma aba desatualizada (%#)', async (outra) => {
    mocks.conta.mockResolvedValue(outra);
    const req = new Request('http://localhost/', { headers: { 'x-escopo-analise': chave } });
    expect((await POST(req)).status).toBe(409);
    expect((await GET(req, contexto)).status).toBe(409);
    expect(mocks.ia).not.toHaveBeenCalled();
    expect(mocks.core).not.toHaveBeenCalled();
  });

  it('encaminha requisições da sessão atual e mantém o contrato anterior', async () => {
    const atual = new Request('http://localhost/', { headers: { 'x-escopo-analise': chave } });
    expect(chave).toHaveLength(64);
    expect((await POST(atual)).status).toBe(200);
    expect((await GET(atual, contexto)).status).toBe(200);
    expect((await POST(new Request('http://localhost/'))).status).toBe(200);
    expect(mocks.ia).toHaveBeenCalledTimes(2);
    expect(mocks.core).toHaveBeenCalledTimes(1);
  });
});
