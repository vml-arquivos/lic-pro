import { Suspense } from 'react';
import { escopoDaSessao } from '../../lib/sessao-analise';
import { requireArea } from '../../lib/session';
import { PageHeader } from '../components/ui';
import { AnaliseApp } from './AnaliseApp';
import { DadosAtualizados } from '../components/DadosAtualizados';
import { LicitacoesNav } from '../components/LicitacoesNav';
import './analise.css';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Análise | LicitAI Pro',
  description:
    'Compare editais, veja quais valem mais a pena e simule o preço da sua proposta antes de disputar.',
};

export default async function AnalisePage() {
  const session = await requireArea('empresa', 'administracao', 'colaborador', 'aluno', 'mentor');
  const escopo = escopoDaSessao(session);
  return (
    <main className="ui-page an-page">
      <LicitacoesNav atual="/analise" area={session.area} />
      <DadosAtualizados />
      <PageHeader eyebrow="Ferramentas" title="Análise" />
      <Suspense fallback={<p className="ui-loading">Carregando…</p>}>
        <AnaliseApp key={escopo ?? session.id} escopo={escopo} />
      </Suspense>
    </main>
  );
}
