import { ContentPage } from '../../components/ContentPage';
import { LeadForm } from '../../components/LeadForm';

export const metadata = {
  title: 'Contato',
  description:
    'Fale com o LicitAI Pro sobre a plataforma, planos e demonstração para a sua empresa.',
};
export default function ContactPage() {
  const whatsapp = process.env.WHATSAPP_NUMBER
    ? `https://wa.me/${process.env.WHATSAPP_NUMBER.replace(/\D/g, '')}`
    : '#lista-contato';
  return (
    <ContentPage
      eyebrow="Contato"
      title="Fale com a gente."
      intro="Quer ver a plataforma com as licitações do seu segmento ou tirar dúvidas sobre planos? Deixe seus dados e falamos com você."
    >
      <a className="button button-secondary" href={whatsapp}>
        Abrir WhatsApp
      </a>
      <LeadForm id="lista-contato" />
    </ContentPage>
  );
}
