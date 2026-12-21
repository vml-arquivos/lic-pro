import { requireArea } from '../../../../lib/session';
import { loadPublicPlans } from '../../../../lib/public-plans';
import { PageHeader } from '../../../components/ui';
import { DestaquesAdmin } from './DestaquesAdmin';
import '../site-admin.css';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Licitações em destaque | LicitAI Pro',
  description: 'Escolha os editais reais mostrados na vitrine do site.',
};

export default async function Pagina() {
  await requireArea('administracao');
  const { siteUrl } = await loadPublicPlans();
  return (
    <main className="ui-page">
      <PageHeader eyebrow="Site e configurações" title="Licitações em destaque" />
      <DestaquesAdmin siteUrl={siteUrl} />
    </main>
  );
}
