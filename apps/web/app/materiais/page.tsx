import { requireArea } from '../../lib/session';
import { PageHeader } from '../components/ui';
import { MateriaisBiblioteca } from './MateriaisBiblioteca';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Materiais | LicitAI Pro' };

export default async function MateriaisPage() {
  await requireArea('administracao', 'curso', 'aluno', 'mentor');
  return (
    <div className="ui-page">
      <PageHeader eyebrow="Meu curso" title="Materiais" />
      <MateriaisBiblioteca />
    </div>
  );
}
