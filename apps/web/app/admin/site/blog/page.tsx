import { requireArea } from '../../../../lib/session';
import { loadPublicPlans } from '../../../../lib/public-plans';
import { PageHeader } from '../../../components/ui';
import { BlogAdmin } from './BlogAdmin';
import '../site-admin.css';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Blog e notícias | LicitAI Pro',
  description: 'Crie, publique e tire do ar artigos e notícias do site.',
};

export default async function Pagina() {
  await requireArea('administracao');
  const { siteUrl } = await loadPublicPlans();
  return (
    <main className="ui-page">
      <PageHeader eyebrow="Site e configurações" title="Blog e notícias" />
      <BlogAdmin siteUrl={siteUrl} />
    </main>
  );
}
