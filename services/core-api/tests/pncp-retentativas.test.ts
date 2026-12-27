import { describe, expect, it } from 'vitest';
import { getJson } from '../src/pncp-sync.js';

describe('coleta PNCP: HTTP 429', () => {
  it('espera mais em limitação, respeita Retry-After e recupera sem perder a consulta', async () => {
    const pausas: number[] = [];
    const limitacoes: number[] = [];
    let chamadas = 0;
    const resultado = await getJson(
      async () => {
        chamadas++;
        return chamadas === 1
          ? new Response(null, { status: 429, headers: { 'retry-after': '15' } })
          : Response.json({ data: [{ id: 1 }] });
      },
      'https://www.pncp.gov.br/api/consulta',
      async (ms) => {
        pausas.push(ms);
      },
      {
        aguardar: async () => undefined,
        limitar: (ms) => {
          limitacoes.push(ms);
        },
      },
    );
    expect(resultado).toEqual({ data: [{ id: 1 }] });
    expect(pausas).toEqual([15_000]);
    expect(limitacoes).toEqual([15_000]);
  });

  it('não insiste quando o Retry-After excede dois minutos', async () => {
    let chamadas = 0;
    await expect(
      getJson(
        async () => {
          chamadas++;
          return new Response(null, { status: 429, headers: { 'retry-after': '300' } });
        },
        'https://www.pncp.gov.br/api/consulta',
        async () => {
          throw new Error('não deve dormir');
        },
      ),
    ).rejects.toThrow('HTTP 429');
    expect(chamadas).toBe(1);
  });
});
