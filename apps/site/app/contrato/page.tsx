import { ContentPage } from '../../components/ContentPage';
import { dadosEmpresa, versoes } from '../../lib/empresa';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Contrato de prestação de serviços',
  description:
    'Contrato de prestação de serviços e licença de uso da plataforma LicitAI Pro, firmado entre a plataforma e os assinantes.',
};

export default function ContratoPage() {
  const { razao, cnpj, endereco, email, foro } = dadosEmpresa();
  const versao = versoes.contrato();

  return (
    <ContentPage
      pdf
      eyebrow="Contrato de prestação de serviços"
      title="Contrato de prestação de serviços e licença de uso do LicitAI Pro"
      intro={`Versão ${versao}. Este contrato regula toda contratação de plano do LicitAI Pro e é aceito eletronicamente no momento da assinatura.`}
    >
      <h2>1. Partes</h2>
      <p>
        <strong>Contratada:</strong> {razao}, inscrita no CNPJ sob o nº {cnpj}, com sede em{' '}
        {endereco}, e-mail {email}, titular da plataforma LicitAI Pro.
      </p>
      <p>
        <strong>Contratante (Assinante):</strong> a pessoa jurídica ou física identificada no
        cadastro e na contratação do plano, representada pela pessoa que aceitou este contrato no
        painel, que declara ter poderes para isso.
      </p>

      <h2>2. Definições</h2>
      <ul>
        <li>
          <strong>Plataforma:</strong> o software LicitAI Pro, acessado pela internet, com seus
          painéis, recursos de inteligência artificial e atualizações.
        </li>
        <li>
          <strong>Plano:</strong> o conjunto de recursos, limites e preço escolhido pelo
          Contratante, conforme a página de planos no momento da contratação.
        </li>
        <li>
          <strong>Usuários:</strong> as pessoas que o Contratante autoriza a acessar a sua conta.
        </li>
        <li>
          <strong>Dados do Contratante:</strong> as informações, documentos e arquivos que o
          Contratante e seus usuários inserem na Plataforma.
        </li>
      </ul>

      <h2>3. Objeto</h2>
      <p>
        A Contratada presta ao Contratante o serviço de acesso à Plataforma, com licença de uso não
        exclusiva, intransferível e temporária, enquanto o contrato estiver vigente, para os
        recursos do Plano contratado, que podem incluir: busca e alerta de licitações a partir de
        fontes públicas oficiais, leitura e análise de editais com inteligência artificial,
        histórico de preços e concorrência, organização de oportunidades, agenda de prazos, guarda
        de documentos, diagnóstico do perfil da empresa e o assistente Hexa.
      </p>

      <h2>4. Natureza do serviço e limites</h2>
      <p>A Plataforma é ferramenta de apoio à decisão. O Contratante reconhece que ela:</p>
      <ul>
        <li>não garante vitória, adjudicação, contratação, lucro ou qualquer outro resultado;</li>
        <li>
          não envia propostas, lances ou documentos aos portais de compras públicas, nem opera
          contas do Contratante nesses portais;
        </li>
        <li>não presta consultoria jurídica, contábil ou técnica, nem a substitui;</li>
        <li>
          usa dados de fontes públicas, que podem ter atraso, erro ou indisponibilidade da própria
          fonte;
        </li>
        <li>
          gera conteúdo por inteligência artificial que pode conter imprecisões e deve ser conferido
          no edital oficial antes de qualquer decisão.
        </li>
      </ul>
      <p>
        A conferência do edital, dos prazos, dos documentos, do preço e a decisão de participar são
        de responsabilidade exclusiva do Contratante.
      </p>

      <h2>5. Teste grátis</h2>
      <p>
        Quando oferecido, o teste grátis dá acesso aos recursos e limites indicados na contratação
        pelo prazo informado, sem cobrança e sem pedir cartão. Ao fim do prazo, o acesso aos
        recursos do Plano é suspenso até a contratação, sem perda dos dados já guardados, que ficam
        disponíveis pelo prazo da cláusula 13.
      </p>

      <h2>6. Preço, pagamento e reajuste</h2>
      <p>
        O Contratante paga o valor do Plano escolhido, no ciclo indicado (mensal ou anual), por meio
        do intermediador de pagamento parceiro (Mercado Pago). A cobrança é recorrente e automática
        até o cancelamento. O Plano é ativado após a confirmação do pagamento. Em caso de atraso, a
        Contratada pode suspender os recursos do Plano até a regularização, depois de aviso por
        e-mail, sem perda dos dados já guardados. Os preços podem ser reajustados uma vez a cada 12
        meses, com aviso por e-mail de pelo menos 30 dias antes da cobrança com o novo valor. Os
        tributos incidentes já estão incluídos no preço, salvo indicação diferente na página de
        planos.
      </p>

      <h2>7. Limites de uso</h2>
      <p>
        Cada Plano tem limites, como número de usuários, buscas salvas e análises com inteligência
        artificial por mês, descritos na página de planos. Ao atingir um limite, o recurso
        correspondente fica indisponível até o próximo ciclo ou até a troca de Plano. A Contratada
        pode aplicar limites técnicos razoáveis para proteger a estabilidade da Plataforma.
      </p>

      <h2>8. Vigência, cancelamento e arrependimento</h2>
      <p>
        O contrato vigora por prazo indeterminado, renovando-se a cada ciclo pago. Não há fidelidade
        nem multa: o Contratante pode cancelar a qualquer momento no painel, em Assinatura e uso. O
        cancelamento interrompe as próximas cobranças e o acesso continua até o fim do ciclo já
        pago, sem devolução proporcional, salvo nos casos previstos em lei. Quando o Contratante for
        consumidor pessoa física, poderá desistir da contratação em até 7 dias da assinatura, com
        devolução integral do valor pago, nos termos do art. 49 do Código de Defesa do Consumidor.
      </p>

      <h2>9. Obrigações do Contratante</h2>
      <ul>
        <li>Manter os dados de cadastro corretos e atualizados.</li>
        <li>
          Guardar suas senhas e garantir que cada usuário use o próprio acesso, sem compartilhar
          logins.
        </li>
        <li>
          Usar a Plataforma de acordo com a lei, com este contrato e com os Termos de uso, e
          responder pelos atos dos seus usuários.
        </li>
        <li>
          Não copiar, revender, sublicenciar, fazer engenharia reversa, extrair dados em massa ou
          usar robôs na Plataforma.
        </li>
        <li>
          Ter base legal para os dados pessoais de terceiros que inserir, como dados de funcionários
          e sócios presentes em documentos.
        </li>
      </ul>

      <h2>10. Obrigações da Contratada</h2>
      <ul>
        <li>
          Manter a Plataforma disponível com o melhor esforço técnico, buscando disponibilidade
          mensal de 99%, exceto manutenções programadas avisadas com antecedência e falhas de
          terceiros (provedores de internet e nuvem, fontes públicas de dados e meio de pagamento).
        </li>
        <li>Corrigir falhas em prazo razoável e manter cópias de segurança dos dados.</li>
        <li>Oferecer suporte pelos canais informados no painel e no site, em dias úteis.</li>
        <li>
          Proteger os Dados do Contratante com medidas técnicas e administrativas adequadas, nos
          termos da Lei Geral de Proteção de Dados (Lei 13.709/2018).
        </li>
        <li>Avisar por e-mail mudanças relevantes na Plataforma, nos preços e neste contrato.</li>
      </ul>

      <h2>11. Proteção de dados pessoais</h2>
      <p>
        Para os dados de cadastro e uso da conta, a Contratada atua como controladora, conforme a
        Política de privacidade. Para os dados pessoais de terceiros que o Contratante insere na
        Plataforma, a Contratada atua como operadora: trata esses dados apenas para prestar o
        serviço e segundo as instruções do Contratante, que é o controlador. A Contratada pode usar
        suboperadores necessários ao serviço (nuvem, e-mail, pagamento e inteligência artificial),
        listados na Política de privacidade, e comunicará ao Contratante, em prazo razoável,
        incidentes de segurança que possam lhe causar risco ou dano relevante.
      </p>

      <h2>12. Confidencialidade</h2>
      <p>
        Cada parte mantém em sigilo as informações não públicas da outra que conhecer por causa
        deste contrato, durante a vigência e por 5 anos após o seu fim, salvo ordem legal ou
        judicial. Os Dados do Contratante não são compartilhados com outros clientes nem usados para
        treinar modelos de inteligência artificial de terceiros.
      </p>

      <h2>13. Propriedade e dados após o fim do contrato</h2>
      <p>
        A Plataforma, sua marca, código, textos e bases organizadas pertencem à Contratada. Os Dados
        do Contratante pertencem a ele. Após o fim do contrato, os dados ficam disponíveis para
        exportação por 90 dias, mediante pedido pelo canal de contato; depois disso podem ser
        excluídos, ressalvados os registros que a lei obriga a guardar.
      </p>

      <h2>14. Responsabilidade</h2>
      <p>
        A Contratada não responde por decisões tomadas pelo Contratante com base nas informações da
        Plataforma, por perda de prazo, inabilitação, desclassificação ou resultado de licitação,
        por falhas das fontes públicas ou dos portais de compras, nem por lucros cessantes. Quando
        houver responsabilidade, ela fica limitada ao valor pago pelo Contratante nos 12 meses
        anteriores ao fato, salvo dolo, culpa grave ou casos em que a lei não permita essa
        limitação, como nas relações de consumo.
      </p>

      <h2>15. Suspensão e rescisão</h2>
      <p>
        A Contratada pode suspender o acesso ou rescindir o contrato, mediante aviso, em caso de uso
        ilegal, fraude, tentativa de invasão, extração em massa de dados ou violação grave deste
        contrato. Qualquer parte pode rescindir o contrato a qualquer momento, sem multa, nos termos
        da cláusula 8.
      </p>

      <h2>16. Conduta e anticorrupção</h2>
      <p>
        As partes se comprometem a cumprir a Lei 12.846/2013 e a não usar a Plataforma para fraudar
        licitações, combinar preços com concorrentes ou praticar qualquer ato contra a administração
        pública.
      </p>

      <h2>17. Alterações deste contrato</h2>
      <p>
        Mudanças neste contrato são avisadas por e-mail com antecedência mínima de 30 dias e valem a
        partir do ciclo seguinte. Se o Contratante não concordar, pode cancelar sem custo antes da
        data de vigência.
      </p>

      <h2>18. Comunicações e aceite eletrônico</h2>
      <p>
        As comunicações entre as partes são feitas por e-mail e pelo painel. O aceite eletrônico
        deste contrato no painel tem validade jurídica e é registrado com data, hora, versão,
        usuário e endereço de acesso, como prova da contratação, nos termos da Medida Provisória
        2.200-2/2001.
      </p>

      <h2>19. Disposições gerais</h2>
      <p>
        Este contrato, os Termos de uso, a Política de privacidade e as condições do Plano
        contratado formam um só acordo. Em caso de conflito, prevalece este contrato. A tolerância
        de uma parte não significa renúncia a direitos. Se uma cláusula for considerada inválida, as
        demais continuam válidas.
      </p>

      <h2>20. Foro</h2>
      <p>
        Fica eleito o foro da comarca de {foro} para resolver questões deste contrato, ressalvado o
        direito do consumidor pessoa física de usar o foro do seu domicílio.
      </p>
    </ContentPage>
  );
}
