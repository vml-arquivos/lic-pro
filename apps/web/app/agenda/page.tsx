import { AgendaApp } from './AgendaApp';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Agenda | LicitAI Pro',
  description: 'Prazos de editais, tarefas e lembretes da sua empresa.',
};

export default function AgendaPage() {
  return <AgendaApp />;
}
