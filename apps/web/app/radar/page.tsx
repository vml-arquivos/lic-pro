import { Suspense } from 'react';
import { escopoDaSessao } from '../../lib/sessao-analise';
import { getSession } from '../../lib/session';
import { RadarApp } from './RadarApp';
import './radar.css';

export const metadata = {
  title: 'Alerta de Licitações | LicitAI Pro',
  description: 'Busque oportunidades públicas com filtros de apoio à decisão.',
};

export default async function RadarPage() {
  const session = await getSession();
  const area = session?.area;
  const escopo = escopoDaSessao(session);
  const canWork = area === 'empresa' || area === 'administracao' || area === 'colaborador';
  return (
    <Suspense fallback={<p className="ui-loading">Carregando a busca…</p>}>
      <RadarApp
        key={escopo ?? session?.id ?? 'anonimo'}
        escopoComparacao={escopo}
        signedIn={Boolean(session)}
        canExport={canWork}
        canSave={canWork}
        nichosTravados={area === 'colaborador'}
        area={area ?? null}
        usuario={escopo ?? session?.id ?? 'anonimo'}
      />
    </Suspense>
  );
}
