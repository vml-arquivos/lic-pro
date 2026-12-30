import { requireArea } from '../../lib/session';
import { PageHeader } from '../components/ui';
import { RecomendacoesApp } from './RecomendacoesApp';
import './recomendacoes.css';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Indicações do Hexa | LicitAI Pro',
  description:
    'As melhores licitações abertas para o seu perfil, com valores, motivos e documentação conferida.',
};

export default async function RecomendacoesPage() {
  const session = await requireArea('administracao', 'empresa', 'aluno', 'colaborador');
  return (
    <main className="ui-page">
      <PageHeader eyebrow="Para você" title="Indicações do Hexa" />
      <p className="rc-intro">
        O Hexa cruza o seu perfil com as licitações abertas, dá uma nota a cada uma e indica as
        melhores com valores, prazos, motivos e a documentação de habilitação já conferida.
      </p>
      {/* Só empresa e colaborador têm documentos da empresa para conferir. */}
      <RecomendacoesApp
        comDocumentos={session.area === 'empresa' || session.area === 'colaborador'}
        comExperiencia={
          (session.area === 'empresa' || session.area === 'colaborador') &&
          ['admin', 'operador', 'colaborador'].includes(session.papel)
        }
      />
    </main>
  );
}
