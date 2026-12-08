import { OportunidadeDetalhe } from './OportunidadeDetalhe';

export const metadata = {
  title: 'Oportunidade | Licita Pro',
  description: 'Decisão, checklist, prazos e histórico de uma oportunidade.',
};

export default function OportunidadePage({ params }: Readonly<{ params: { id: string } }>) {
  return <OportunidadeDetalhe id={params.id} />;
}
