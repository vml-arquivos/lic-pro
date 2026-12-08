import { CompraStatus } from './CompraStatus';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Sua compra | Licita Pro',
  robots: { index: false, follow: false },
};

export default function CompraPage() {
  return (
    <main className="shop">
      <CompraStatus />
    </main>
  );
}
