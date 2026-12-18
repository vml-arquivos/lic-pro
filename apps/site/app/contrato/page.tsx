import { ContentPage } from '../../components/ContentPage';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Contrato de assinatura',
  description: 'Contrato de licença de uso e assinatura da plataforma LicitAI Pro.',
};

const A_PREENCHER = '[a preencher]';

function valor(nome: string): string {
  return process.env[nome]?.trim() || A_PREENCHER;
}

export default function ContratoPage() {
  const razao = valor('EMPRESA_RAZAO_SOCIAL');
  const cnpj = valor('EMPRESA_CNPJ');
  const endereco = valor('EMPRESA_ENDERECO');
  const email = valor('EMPRESA_EMAIL');
  const foro = valor('EMPRESA_FORO');
  const versao = process.env.CONTRACT_VERSION?.trim() || '2026-12-18';

  return (
    <ContentPage
      eyebrow="Contrato de assinatura"
      title="Contrato de licença de uso e assinatura do LicitAI Pro"
      intro={`Versão ${versao}. Este contrato vale para toda contratação de plano do LicitAI Pro e é aceito no momento da assinatura.`}
    >
      <h2>1. Partes</h2>
      <p>
        <strong>Contratada:</strong> {razao}, CNPJ {cnpj}, com sede em {endereco}, contato {email},
        titular da plataforma LicitAI Pro.
      </p>
      <p>
        <strong>Contratante:</strong> a pessoa física ou jurídica identificada no cadastro e na
        contratação do plano, representada por quem aceitou este contrato no painel.
      </p>

      <h2>2. Objeto</h2>
      <p>
        Licença de uso, não exclusiva e intransferível, da plataforma LicitAI Pro, oferecida como
        serviço pela internet, com os recursos do plano escolhido: busca e alerta de editais,
        análise, organização das oportunidades, prazos, documentos, planilhas e o assistente de IA
        Hexa, nos limites descritos na página de planos no momento da contratação.
      </p>

      <h2>3. O que a plataforma não faz</h2>
      <p>
        A plataforma é ferramenta de apoio à decisão. Ela não garante vitória, contratação, lucro ou
        qualquer resultado; não envia propostas ou lances a portais públicos; e não substitui
        consultoria jurídica, contábil ou técnica. Os dados vêm de fontes públicas e podem ter
        atraso ou erro da própria fonte. A conferência do edital oficial, dos prazos e dos
        documentos é responsabilidade do Contratante. As respostas do assistente de IA são
        orientação e devem ser confirmadas no edital.
      </p>

      <h2>4. Preço, pagamento e reajuste</h2>
      <p>
        O Contratante paga o valor do plano escolhido, no ciclo indicado (mensal ou anual), pelo
        meio de pagamento parceiro (Mercado Pago). A cobrança é recorrente e automática até o
        cancelamento. Sem pagamento confirmado, o plano não é ativado; com pagamento em atraso, o
        acesso aos recursos do plano pode ser suspenso até a regularização, sem perda dos dados já
        guardados. Os preços podem ser reajustados uma vez a cada 12 meses, com aviso por e-mail de
        pelo menos 30 dias antes da cobrança com o valor novo.
      </p>

      <h2>5. Vigência e cancelamento</h2>
      <p>
        O contrato vale por prazo indeterminado, renovando-se a cada ciclo pago. Não há fidelidade
        nem multa: o Contratante pode cancelar a qualquer momento no próprio painel, em Assinatura.
        O cancelamento interrompe as próximas cobranças e o acesso segue até o fim do ciclo já pago.
        Quando a contratação for feita por pessoa física, como consumidora, vale o direito de
        arrependimento de 7 dias do art. 49 do Código de Defesa do Consumidor.
      </p>

      <h2>6. Obrigações do Contratante</h2>
      <p>
        Manter os dados de cadastro corretos; guardar as senhas e não compartilhar acessos (cada
        pessoa da equipe usa o seu próprio login); usar a plataforma de acordo com a lei; e não
        copiar, revender ou extrair em massa os dados e o conteúdo da plataforma.
      </p>

      <h2>7. Obrigações da Contratada</h2>
      <p>
        Manter a plataforma disponível com o melhor esforço, exceto em manutenções e falhas de
        terceiros (provedores de internet, fontes públicas de dados e meio de pagamento); corrigir
        falhas em prazo razoável; proteger os dados conforme a Lei Geral de Proteção de Dados (Lei
        13.709/2018) e a Política de Privacidade; e avisar mudanças relevantes por e-mail.
      </p>

      <h2>8. Dados e privacidade</h2>
      <p>
        Os dados inseridos pelo Contratante (empresa, documentos, oportunidades e anotações)
        pertencem a ele. A Contratada os trata apenas para prestar o serviço, conforme a Política de
        Privacidade publicada neste site. O CPF ou CNPJ informado no pagamento vai ao meio de
        pagamento; a plataforma guarda apenas os quatro últimos dígitos. Após o cancelamento, o
        Contratante pode pedir a exportação ou a exclusão dos seus dados pelo canal de contato.
      </p>

      <h2>9. Responsabilidade</h2>
      <p>
        A Contratada não responde por decisões tomadas pelo Contratante com base nas informações da
        plataforma, por perda de prazo, inabilitação ou resultado de licitação, nem por lucros
        cessantes. Quando houver responsabilidade, ela fica limitada ao valor pago pelo Contratante
        nos 12 meses anteriores ao fato, salvo nos casos em que a lei não permite essa limitação.
      </p>

      <h2>10. Alterações deste contrato</h2>
      <p>
        Mudanças neste contrato são avisadas por e-mail com antecedência mínima de 30 dias e valem a
        partir do ciclo seguinte. Se o Contratante não concordar, pode cancelar sem custo.
      </p>

      <h2>11. Foro</h2>
      <p>
        Fica eleito o foro da comarca de {foro} para resolver questões deste contrato, ressalvado o
        direito do consumidor pessoa física de usar o foro do seu domicílio.
      </p>

      <p>
        <small>
          O aceite deste contrato é registrado no painel com data, hora, versão e usuário, no
          momento da contratação do plano.
        </small>
      </p>
    </ContentPage>
  );
}
