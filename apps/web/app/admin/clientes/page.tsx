import { requireArea } from '../../../lib/session';
import { PageHeader } from '../../components/ui';
import { ClientesCrm } from './ClientesCrm';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Esteira de clientes | LicitAI Pro',
  description:
    'Acompanhamento das empresas clientes por etapa: cadastro, teste grátis, negociação, ativos e em risco.',
};

export default async function ClientesPage() {
  await requireArea('administracao');
  return (
    <main className="ui-page">
      <PageHeader eyebrow="Painel admin" title="Esteira de clientes" />
      <ClientesCrm />
    </main>
  );
}
