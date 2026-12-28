/** Cálculo determinístico de uma seleção de itens. Não usa preços inventados ou probabilidade de vitória. */
export type LinhaProposta = {
  id: string;
  quantidade: number;
  custo_unitario: number;
  preco_unitario: number;
};
export type PremissasProposta = {
  impostos_pct: number;
  comissao_pct: number;
  taxa_pct: number;
  taxa_teto: number | null;
  custos_fixos: number;
  margem_alvo_pct: number;
};
export type CenarioProposta = {
  desconto_pct: number;
  receita: number;
  custo_direto: number;
  custos_fixos: number;
  encargos: number;
  resultado: number;
  margem_pct: number | null;
  atinge_meta: boolean;
};
const LIMITE = 1_000_000_000;
const escala = (v: number, casas: number) => Math.round(v * 10 ** casas);
const preciso = (v: number, casas: number) => escala(v, casas) / 10 ** casas === v;
const inteiro = (v: number, casas: number) => BigInt(escala(v, casas));
const arredondar = (num: bigint, den: bigint) => (num + den / 2n) / den;
const subtotal = (q: number, preco: bigint) => arredondar(inteiro(q, 6) * preco, 100_000_000n);
const centavos = (v: number) => Number(arredondar(inteiro(v, 4), 100n));
const reais = (v: number) => v / 100;
const valido = (v: number, max = LIMITE) => Number.isFinite(v) && v >= 0 && v <= max;
const pct = (v: number) => valido(v, 100) && preciso(v, 4);

export function calcularMesaProposta(
  linhas: readonly LinhaProposta[],
  p: PremissasProposta,
  descontos: readonly number[] = [0, 5, 10, 15, 20, 25, 30],
): { cenarios: CenarioProposta[]; custo_direto: number; erro: string | null } {
  const invalido = (erro: string) => ({ cenarios: [], custo_direto: 0, erro });
  if (!linhas.length || linhas.length > 300) return invalido('Selecione de 1 a 300 itens.');
  if (new Set(linhas.map((l) => l.id)).size !== linhas.length)
    return invalido('Há itens duplicados.');
  if (
    linhas.some(
      (l) =>
        !valido(l.quantidade) ||
        l.quantidade <= 0 ||
        !valido(l.custo_unitario) ||
        !valido(l.preco_unitario) ||
        l.preco_unitario <= 0 ||
        !preciso(l.quantidade, 6) ||
        !preciso(l.custo_unitario, 4) ||
        !preciso(l.preco_unitario, 4),
    )
  ) {
    return invalido('Confira quantidade, custo e preço de todos os itens selecionados.');
  }
  if (
    ![p.impostos_pct, p.comissao_pct, p.taxa_pct, p.margem_alvo_pct].every(pct) ||
    !valido(p.custos_fixos) ||
    !preciso(p.custos_fixos, 4) ||
    (p.taxa_teto !== null && (!valido(p.taxa_teto) || !preciso(p.taxa_teto, 4)))
  ) {
    return invalido('Confira os custos e percentuais informados.');
  }
  if (descontos.length > 20 || descontos.some((d) => !pct(d)))
    return invalido('Descontos inválidos.');
  const custo = Number(
    linhas.reduce((s, l) => s + subtotal(l.quantidade, inteiro(l.custo_unitario, 4)), 0n),
  );
  const fixos = centavos(p.custos_fixos);
  const receitaBase = Number(
    linhas.reduce((s, l) => s + subtotal(l.quantidade, inteiro(l.preco_unitario, 4)), 0n),
  );
  // Valores excessivos podem ultrapassar a precisão segura de inteiros do JS.
  if (
    ![custo, fixos, receitaBase, custo + fixos].every(Number.isSafeInteger) ||
    Math.max(custo + fixos, receitaBase) > LIMITE * 100
  ) {
    return invalido('Valor consolidado acima do limite de R$ 1 bilhão para esta simulação.');
  }
  const cenarios = descontos.map((desconto_pct) => {
    // O desconto incide no preço unitário (4 casas); o total de cada linha é arredondado em centavos.
    const receita = Number(
      linhas.reduce((s, l) => {
        const preco = arredondar(
          inteiro(l.preco_unitario, 4) * (1_000_000n - inteiro(desconto_pct, 4)),
          1_000_000n,
        );
        return s + subtotal(l.quantidade, preco);
      }, 0n),
    );
    const base = Number(
      arredondar(
        BigInt(receita) * (inteiro(p.impostos_pct, 4) + inteiro(p.comissao_pct, 4)),
        1_000_000n,
      ),
    );
    const taxa = Number(arredondar(BigInt(receita) * inteiro(p.taxa_pct, 4), 1_000_000n));
    const encargos = base + (p.taxa_teto === null ? taxa : Math.min(taxa, centavos(p.taxa_teto)));
    const resultado = receita - encargos - custo - fixos;
    const margem = receita > 0 ? (resultado / receita) * 100 : null;
    return {
      desconto_pct,
      receita: reais(receita),
      custo_direto: reais(custo),
      custos_fixos: reais(fixos),
      encargos: reais(encargos),
      resultado: reais(resultado),
      margem_pct: margem,
      atinge_meta:
        margem !== null &&
        BigInt(resultado) * 1_000_000n >= BigInt(receita) * inteiro(p.margem_alvo_pct, 4),
    };
  });
  return { cenarios, custo_direto: reais(custo), erro: null };
}
