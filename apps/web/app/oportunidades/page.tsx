import { OportunidadesApp } from './OportunidadesApp';

export const metadata = {
  title: 'Oportunidades | LicitAI Pro',
  description: 'Seu pipeline de licitações, da busca à decisão.',
};

export default function OportunidadesPage({
  searchParams,
}: Readonly<{ searchParams?: { visao?: string | string[] } }>) {
  return <OportunidadesApp iniciarEstrategia={searchParams?.visao === 'estrategica'} />;
}
