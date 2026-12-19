import { ContentPage } from '../../components/ContentPage';

export const metadata = {
  title: 'Para quem é',
  description:
    'O LicitAI Pro é feito para empresas que vendem ao governo e para licitantes e assessorias que cuidam de licitações.',
};
export default function AudiencePage() {
  return (
    <ContentPage
      eyebrow="Para quem é"
      title="Para quem vive de licitação."
      intro="Duas rotinas diferentes, o mesmo objetivo: disputar as licitações certas, sem perder prazo nem documento."
    >
      <section id="empresario">
        <h2>Empresas que vendem ao governo</h2>
        <p>
          Da pequena empresa que está começando a quem já disputa toda semana. O LicitAI Pro avisa
          das licitações do que você vende, lê o edital com você, guarda os documentos da empresa
          com data de validade e mostra a agenda de prazos para toda a equipe.
        </p>
      </section>
      <section id="licitante">
        <h2>Licitantes e assessorias</h2>
        <p>
          Para quem acompanha licitações de várias empresas e precisa ler, comparar e preparar mais
          editais no mesmo dia. A leitura com IA, o histórico de preços pagos e as etapas de cada
          oportunidade deixam o trabalho mais rápido e mais seguro.
        </p>
      </section>
      <section id="comecando">
        <h2>Quem está começando</h2>
        <p>
          Se a sua empresa nunca participou, o diagnóstico do perfil mostra o que já está pronto, o
          que falta e quais licitações fazem sentido para começar.
        </p>
      </section>
    </ContentPage>
  );
}
