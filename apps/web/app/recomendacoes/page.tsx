import { requireArea } from '../../lib/session';
import { PageHeader } from '../components/ui';
import { RecomendacoesApp } from './RecomendacoesApp';
import './recomendacoes.css';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Recomendadas pela IA | LicitAI Pro',
  description:
    'As melhores licitações abertas para o seu perfil, com valores, motivos e documentação conferida.',
};

export default async function RecomendacoesPage() {
  const session = await requireArea('administracao', 'empresa', 'aluno', 'colaborador');
  return (
    <main className="ui-page">
      <PageHeader eyebrow="Para você" title="Recomendadas pela IA" />
      <p className="rc-intro">
        A IA cruza o seu perfil com as licitações abertas, dá uma nota a cada uma e traz as melhores
        com valores, prazos, motivos e a documentação de habilitação já conferida.
      </p>
      <RecomendacoesApp comDocumentos={session.area !== 'aluno'} />
    </main>
  );
}
