/** Um conjunto vazio só prova ausência na amostra que de fato foi consultada. */
export function vazioDoMercado(estado: string | undefined, objeto: string): string {
  switch (estado) {
    case 'carregando':
      return `Buscando ${objeto} na fonte oficial…`;
    case 'fonte_indisponivel':
      return 'Fonte oficial indisponível. Não é possível concluir que não existam registros.';
    case 'parcial':
      return 'Nenhum resultado na parte consultada. A cobertura ainda é parcial.';
    case 'nao_se_aplica':
      return 'Esta fonte não se aplica ao edital.';
    default:
      return `Nenhum registro de ${objeto} encontrado na consulta.`;
  }
}
