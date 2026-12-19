import { ContentPage } from '../../components/ContentPage';

export const metadata = {
  title: 'Como funciona',
  description:
    'Veja como encontrar oportunidades, conferir editais e organizar próximos passos no LicitAI Pro.',
};
export default function HowPage() {
  return (
    <ContentPage
      eyebrow="Como funciona"
      title="Cinco passos, da busca à disputa."
      intro="Você mantém a decisão. A plataforma reduz o trabalho de encontrar, entender e organizar o que importa."
    >
      <ol className="numbered-list">
        <li>
          <h2>Encontre no Alerta de Licitações</h2>
          <p>Filtre pelo que a sua empresa vende e pela região. Salve a busca e receba as novas.</p>
        </li>
        <li>
          <h2>Entenda o edital com IA</h2>
          <p>
            Envie o edital e receba prazos, documentos e riscos, com página e trecho de cada um.
          </p>
        </li>
        <li>
          <h2>Decida com dados</h2>
          <p>Compare com preços já pagos e com o perfil da sua empresa antes de investir tempo.</p>
        </li>
        <li>
          <h2>Prepare os documentos</h2>
          <p>Confira certidões, validade e checklist do edital. Os prazos vão para a agenda.</p>
        </li>
        <li>
          <h2>Acompanhe até o resultado</h2>
          <p>Cada oportunidade anda por etapas. O lance você dá no portal oficial.</p>
        </li>
      </ol>
    </ContentPage>
  );
}
