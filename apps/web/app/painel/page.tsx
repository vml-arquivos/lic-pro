import { redirect } from 'next/navigation';
import { requireArea } from '../../lib/session';
import { AreaHub } from '../components/AreaHub';
import { EmpresaInicio } from './EmpresaInicio';
import { MentorDashboard } from './MentorDashboard';
import { StudentDashboard } from './StudentDashboard';

export const metadata = {
  title: 'Painel | LicitAI Pro',
  description: 'Resumo da sua área no LicitAI Pro.',
};

export default async function PainelPage() {
  const session = await requireArea(
    'administracao',
    'curso',
    'empresa',
    'aluno',
    'mentor',
    'colaborador',
  );
  if (session.area === 'administracao') redirect('/admin');
  if (session.area === 'curso') redirect('/gestao');
  switch (session.area) {
    case 'aluno':
      return (
        <StudentDashboard
          nome={session.nome}
          nichos={session.nicho_preferencias ?? []}
          onboardingConcluido={session.onboarding_concluido}
          hub={<AreaHub area="aluno" />}
        />
      );
    case 'mentor':
      return <MentorDashboard nome={session.nome} hub={<AreaHub area="mentor" />} />;
    case 'colaborador':
      return (
        <EmpresaInicio
          nome={session.nome}
          nichos={session.nicho_preferencias ?? []}
          hub={<AreaHub area="colaborador" />}
          comEstrategia={['admin', 'operador', 'colaborador'].includes(session.papel)}
          empresaId={session.empresa_id}
          operacao
        />
      );
    default:
      // Primeiro acesso da empresa: abre direto a criação do perfil do Alerta de Licitações.
      if (!session.nicho_preferencias?.length) redirect('/radar');
      return (
        <EmpresaInicio
          nome={session.nome}
          nichos={session.nicho_preferencias ?? []}
          hub={<AreaHub area="empresa" />}
          comEstrategia={['admin', 'operador', 'colaborador'].includes(session.papel)}
          empresaId={session.empresa_id}
        />
      );
  }
}
