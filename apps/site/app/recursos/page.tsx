import { ContentPage } from '../../components/ContentPage';

export const metadata = {
  title: 'Recursos',
  description:
    'Alerta de Licitações, leitura do edital com IA, preços pagos, documentos, agenda e etapas para empresas e licitantes.',
};
export default function ResourcesPage() {
  return (
    <ContentPage
      eyebrow="Recursos"
      title="Tudo o que a sua empresa usa para licitar."
      intro="Da busca da oportunidade ao dia da disputa. A decisão e o lance continuam sempre com você."
    >
      <div className="feature-list">
        <section>
          <h2>Alerta de Licitações</h2>
          <p>
            Busca diária no PNCP pelo que a sua empresa vende, com filtros por região e modalidade,
            buscas salvas e aviso por e-mail. Cada oportunidade traz o link de origem.
          </p>
        </section>
        <section>
          <h2>Leitura do edital com IA</h2>
          <p>
            Resumo do objeto, prazos, documentos de habilitação, exigências e pontos de atenção,
            sempre com a página e o trecho para você conferir.
          </p>
        </section>
        <section>
          <h2>Hexa, o assistente de IA</h2>
          <p>
            Pergunte em português sobre o edital, suas oportunidades e os dados da sua empresa. Ele
            consulta, explica, aponta a fonte e indica as melhores licitações para o seu perfil. Não
            faz nada nos portais por você.
          </p>
        </section>
        <section>
          <h2>Preços pagos e concorrência</h2>
          <p>
            Veja quanto os órgãos já pagaram por itens parecidos e quais fornecedores costumam
            vencer, para decidir com base em dados públicos.
          </p>
        </section>
        <section>
          <h2>Documentos da empresa</h2>
          <p>
            Certidões e documentos guardados com data de validade e aviso antes de vencer, prontos
            para a habilitação.
          </p>
        </section>
        <section>
          <h2>Oportunidades, agenda e equipe</h2>
          <p>
            Cada licitação anda por etapas, com checklist, prazos na agenda e acesso por papel para
            cada pessoa da equipe.
          </p>
        </section>
        <section>
          <h2>Perfil e diagnóstico</h2>
          <p>
            Um questionário curto sobre a sua empresa gera um diagnóstico com o que está pronto, o
            que falta e o plano que combina com o seu momento.
          </p>
        </section>
      </div>
    </ContentPage>
  );
}
