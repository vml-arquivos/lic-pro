import { getSession } from '../../../../lib/session';
import { escopoDaSessao } from '../../../../lib/sessao-analise';
import { RelatorioDoEdital } from './RelatorioDoEdital';
import './relatorio.css';

type Props = { params: { editalId: string } };

export const metadata = { title: 'Relatório do edital | LicitAI Pro' };

/** Relatório do edital pronto para imprimir ou salvar em PDF. */
export default async function RelatorioDoEditalPage({ params }: Props) {
  const escopo = escopoDaSessao(await getSession());
  if (!escopo) return <p role="alert">Não foi possível confirmar sua sessão. Entre novamente.</p>;
  return (
    <RelatorioDoEdital
      key={JSON.stringify([escopo, params.editalId])}
      editalId={params.editalId}
      escopo={escopo}
    />
  );
}
