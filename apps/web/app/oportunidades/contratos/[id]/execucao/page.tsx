import { ExecucaoApp } from '../../ExecucaoApp';
export const metadata = {
  title: 'Execução contratual | LicitAI Pro',
  description: 'Entregas, medições e recebimentos registrados pela empresa.',
};
export default function ExecucaoPage({ params }: Readonly<{ params: { id: string } }>) {
  return <ExecucaoApp id={params.id} />;
}
