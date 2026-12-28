import { requireArea } from '../../lib/session';
import { escopoDaSessao } from '../../lib/sessao-analise';
import { PageHeader } from '../components/ui';
import { PerfilEmpresa } from './PerfilEmpresa';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Perfil e diagnóstico | LicitAI Pro',
  description: 'Questionário da empresa, maturidade em licitações e primeiros passos indicados.',
};

export default async function PerfilEmpresaPage() {
  const escopo = escopoDaSessao(await requireArea('empresa'));
  return (
    <main className="ui-page">
      <PageHeader eyebrow="Minha empresa" title="Perfil e diagnóstico" />
      <PerfilEmpresa key={escopo ?? 'sem-escopo'} escopo={escopo} />
    </main>
  );
}
