import { requireArea } from '../../../../lib/session';
import { PageHeader } from '../../../components/ui';
import { FotosAdmin } from './FotosAdmin';
import '../site-admin.css';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Fotos do site | LicitAI Pro',
  description: 'Biblioteca de fotos usadas na página inicial e no blog.',
};

export default async function Pagina() {
  await requireArea('administracao');
  return (
    <main className="ui-page">
      <PageHeader eyebrow="Site e configurações" title="Fotos do site" />
      <FotosAdmin />
    </main>
  );
}
