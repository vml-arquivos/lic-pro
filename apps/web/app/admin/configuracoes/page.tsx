import { requireArea } from '../../../lib/session';
import { PageHeader } from '../../components/ui';
import { CentralConfiguracoes } from './CentralConfiguracoes';
import '../site/site-admin.css';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Configurações | LicitAI Pro',
  description: 'Situação do sistema e atalhos para configurar o site, as vendas e a equipe.',
};

export default async function ConfiguracoesPage() {
  await requireArea('administracao');
  return (
    <main className="ui-page">
      <PageHeader eyebrow="Site e configurações" title="Configurações" />
      <CentralConfiguracoes />
    </main>
  );
}
