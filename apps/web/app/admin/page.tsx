import { requireArea } from '../../lib/session';
import { AreaHub } from '../components/AreaHub';
import { PageHeader } from '../components/ui';
import { HexaUsage } from './HexaUsage';
import { AdminOverview } from './AdminOverview';

export const metadata = {
  title: 'Painel admin | LicitAI Pro',
  description: 'Visão geral da operação: empresas, assinaturas e coleta de editais.',
};

export default async function AdminPage() {
  const session = await requireArea('administracao');
  return (
    <main className="ui-page">
      <PageHeader eyebrow="Painel admin" title="Visão geral" />
      <AreaHub area="administracao" />
      <AdminOverview modulo="profissional" />
      {session.superadmin ? <HexaUsage /> : null}
    </main>
  );
}
