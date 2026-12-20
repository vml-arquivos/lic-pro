import { RelatorioDoEdital } from './RelatorioDoEdital';
import './relatorio.css';

type Props = { params: { editalId: string } };

export const metadata = { title: 'Relatório do edital | LicitAI Pro' };

/** Relatório do edital pronto para imprimir ou salvar em PDF. */
export default function RelatorioDoEditalPage({ params }: Props) {
  return <RelatorioDoEdital editalId={params.editalId} />;
}
