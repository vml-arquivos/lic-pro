import { AccountSettings } from './AccountSettings';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Minha conta | Licita Pro',
  description: 'Dados, segurança e painéis autorizados da conta Licita Pro.',
};

export default function AccountPage() {
  return <AccountSettings />;
}
