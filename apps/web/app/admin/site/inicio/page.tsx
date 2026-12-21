import { requireArea } from '../../../../lib/session';
import { loadPublicPlans } from '../../../../lib/public-plans';
import { PageHeader } from '../../../components/ui';
import { InicioAdmin } from './InicioAdmin';
import '../site-admin.css';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Página inicial do site | LicitAI Pro',
  description: 'Edite os textos, a foto, o aviso, a vitrine e as perguntas da página inicial.',
};

export default async function Pagina() {
  await requireArea('administracao');
  const { siteUrl } = await loadPublicPlans();
  return (
    <main className="ui-page">
      <PageHeader eyebrow="Site e configurações" title="Página inicial do site" />
      <InicioAdmin siteUrl={siteUrl} />
    </main>
  );
}
