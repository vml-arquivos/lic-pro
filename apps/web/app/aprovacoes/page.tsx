import { requireDemoMode } from '../workspace/demo';
export const dynamic = 'force-dynamic';
import { ModulePage } from '../workspace/ModulePage';

export const metadata = { title: 'Aprovações do Hexa | LicitAI Pro' };

export default function AprovacoesPage() {
  requireDemoMode();
  return <ModulePage module="aprovacoes" />;
}
