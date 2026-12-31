import { ContratosApp } from './ContratosApp';
export const metadata = {
  title: 'Contratos e atas | LicitAI Pro',
  description: 'Gestão dos instrumentos registrados pela empresa.',
};
export default function ContratosPage({
  searchParams,
}: Readonly<{ searchParams: { instrumento?: string | string[] } }>) {
  const id = searchParams.instrumento;
  const instrumento =
    typeof id === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
      ? id
      : undefined;
  return <ContratosApp instrumento={instrumento} />;
}
