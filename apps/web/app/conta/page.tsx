import { AccountSettings } from './AccountSettings';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Minha conta | LicitAI Pro',
  description: 'Dados, segurança e painéis autorizados da conta LicitAI Pro.',
};

export default function AccountPage() {
  return <AccountSettings />;
}
