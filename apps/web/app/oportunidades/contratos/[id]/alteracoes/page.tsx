import { AlteracoesApp } from '../../AlteracoesApp';
export const metadata = {
  title: 'Aditivos e renovações | LicitAI Pro',
  description: 'Histórico de alterações contratuais informadas pela empresa.',
};
export default function AlteracoesPage({ params }: Readonly<{ params: { id: string } }>) {
  return <AlteracoesApp id={params.id} />;
}
