import { ContentPage } from '../../components/ContentPage';

export const metadata = {
  title: 'Sobre',
  description:
    'Conheça o propósito do LicitAI Pro e os limites da tecnologia para compras públicas.',
};
export default function AboutPage() {
  return (
    <ContentPage
      eyebrow="Sobre"
      title="Tecnologia para tornar o próximo passo verificável."
      intro="O LicitAI Pro reúne busca de licitações, leitura de editais com IA e organização de documentos e prazos para empresas e licitantes que participam de compras públicas brasileiras."
    >
      <p>
        O produto está sendo construído com isolamento multi-tenant, fontes oficiais, evidências e
        controles de segurança. A plataforma não substitui a análise humana, orientação jurídica ou
        decisão empresarial.
      </p>
      <p>
        Não publicamos depoimentos, logos, prêmios ou números sem fonte e autorização. Esta é uma
        escolha de produto, não uma falta de promessa.
      </p>
    </ContentPage>
  );
}
