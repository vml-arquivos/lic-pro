import { DocumentosApp } from './DocumentosApp';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Documentos da empresa | LicitAI Pro',
  description: 'Validade dos documentos de habilitação da sua empresa.',
};

export default function DocumentosPage() {
  return <DocumentosApp />;
}
