const BOM = String.fromCharCode(0xfeff);

/**
 * Uma célula do CSV para o Excel em português: vírgula é a casa decimal. "30.000000" (texto do
 * banco) e 44.13 viram "30,000000" e "44,13"; sem isso o Excel leria trinta milhões e 4.413.
 */
export function celulaCsv(valor: string | number | null | undefined): string {
  const texto =
    valor === null || valor === undefined
      ? ''
      : typeof valor === 'number'
        ? Number.isFinite(valor)
          ? String(valor).replace('.', ',')
          : ''
        : /^-?\d+\.\d+$/.test(valor.trim())
          ? valor.trim().replace('.', ',')
          : String(valor);
  return /[";\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/** Baixa uma tabela como CSV que o Excel em português abre direto (separador ";" e BOM). */
export function baixarCsv(nome: string, cabecalho: string[], linhas: (string | number | null)[][]) {
  const celula = celulaCsv;
  const corpo = [cabecalho, ...linhas].map((linha) => linha.map(celula).join(';')).join('\r\n');
  const blob = new Blob([`${BOM}${corpo}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nome;
  link.click();
  URL.revokeObjectURL(url);
}

export function estatisticaDeVariacao(valores: readonly number[]): {
  desvio: number;
  coeficiente: number;
} | null {
  const validos = valores.filter((valor) => Number.isFinite(valor));
  if (validos.length < 3) return null;
  const media = validos.reduce((soma, valor) => soma + valor, 0) / validos.length;
  if (media <= 0) return null;
  const variancia =
    validos.reduce((soma, valor) => soma + (valor - media) ** 2, 0) / (validos.length - 1);
  const desvio = Math.sqrt(variancia);
  return { desvio, coeficiente: (desvio / media) * 100 };
}
