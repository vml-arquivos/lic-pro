import { escopoDaSessao } from '../../../lib/sessao-analise';
import { pageAreas, type Area } from '@licitecomigo/shared';
import { getSession } from '../../../lib/session';
import { VoltarAoRadar } from '../VoltarAoRadar';
import { AbasDoEdital } from './AbasDoEdital';
import { EditalWorkspace } from './EditalWorkspace';

type DetailPageProps = { params: { editalId: string } };

export const metadata = { title: 'Detalhe do edital | LicitAI Pro' };

export default async function EditalDetailPage({ params }: DetailPageProps) {
  const session = await getSession();
  const escopo = escopoDaSessao(session);
  const canPipeline = session?.area === 'empresa' || session?.area === 'administracao';
  const canPractice = session?.area === 'aluno';
  const canAnalyze = Boolean(session && pageAreas('/analise')?.includes(session.area as Area));
  return (
    <div className="ui-page rd-page">
      <VoltarAoRadar usuario={escopo ?? session?.id ?? 'anonimo'} />
      <header className="ui-header">
        <div>
          <p className="eyebrow">Alerta de Licitações</p>
          <h1>Edital</h1>
        </div>
      </header>
      <AbasDoEdital signedIn={Boolean(session)} canAnalyze={canAnalyze}>
        <EditalWorkspace
          key={JSON.stringify([escopo, session?.id, params.editalId])}
          escopo={escopo}
          editalId={params.editalId}
          canPipeline={canPipeline}
          canPractice={canPractice}
          canAnalyze={canAnalyze}
          signedIn={Boolean(session)}
          usuario={session?.id ?? 'anonimo'}
        />
      </AbasDoEdital>
    </div>
  );
}
