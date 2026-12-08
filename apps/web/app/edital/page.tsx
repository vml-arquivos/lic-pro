import { requireDemoMode } from '../workspace/demo';
export const dynamic = 'force-dynamic';
import { ModulePage } from '../workspace/ModulePage';

export const metadata = { title: 'Analisar edital | Licita Pro' };

export default function EditalPage() {
  requireDemoMode();
  return <ModulePage module="edital" />;
}
