import { ContentPage } from '../../components/ContentPage';
import { dadosEmpresa, versoes } from '../../lib/empresa';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Política de privacidade',
  description: 'Como o LicitAI Pro coleta, usa, guarda e protege dados pessoais, conforme a LGPD.',
};

export default function PrivacyPage() {
  const { razao, cnpj, endereco, email, encarregado } = dadosEmpresa();
  return (
    <ContentPage
      pdf
      eyebrow="Política de privacidade"
      title="Como tratamos seus dados"
      intro={`Versão ${versoes.privacidade()}. Esta política explica quais dados tratamos, para quê, com quem compartilhamos e como você exerce seus direitos, nos termos da Lei Geral de Proteção de Dados (Lei 13.709/2018).`}
    >
      <h2>1. Controlador e contato</h2>
      <p>
        O controlador dos dados é {razao}, CNPJ {cnpj}, com sede em {endereco}. Encarregado pelo
        tratamento de dados: {encarregado}. Para qualquer assunto de privacidade, escreva para{' '}
        {email}.
      </p>

      <h2>2. Dados que tratamos</h2>
      <ul>
        <li>
          <strong>Cadastro e conta:</strong> nome, e-mail, telefone, cargo, senha (guardada cifrada)
          e dados da empresa, como razão social, CNPJ, região e segmento.
        </li>
        <li>
          <strong>Perfil e diagnóstico:</strong> respostas ao questionário sobre a empresa e sua
          experiência em licitações.
        </li>
        <li>
          <strong>Conteúdo enviado:</strong> editais, documentos, certidões, anotações e mensagens
          ao assistente, que podem conter dados pessoais de sócios ou funcionários.
        </li>
        <li>
          <strong>Pagamento:</strong> plano, valores e situação das cobranças. O número do cartão é
          tratado só pelo Mercado Pago; guardamos apenas os quatro últimos dígitos do CPF ou CNPJ do
          pagador.
        </li>
        <li>
          <strong>Uso e segurança:</strong> endereço IP, data e hora de acesso, navegador e ações na
          plataforma.
        </li>
        <li>
          <strong>Contato pelo site:</strong> nome, e-mail, WhatsApp e origem da visita (como
          campanhas de anúncios), quando você preenche um formulário.
        </li>
      </ul>

      <h2>3. Para que usamos e com qual base legal</h2>
      <ul>
        <li>
          Criar e manter sua conta e prestar os recursos contratados: execução de contrato (art. 7º,
          V).
        </li>
        <li>
          Cobrar, emitir documentos fiscais e cumprir obrigações legais: cumprimento de obrigação
          legal (art. 7º, II).
        </li>
        <li>
          Guardar registros de acesso por 6 meses, como exige o Marco Civil da Internet (Lei
          12.965/2014, art. 15): obrigação legal.
        </li>
        <li>
          Prevenir fraudes, proteger a segurança e melhorar a plataforma: legítimo interesse (art.
          7º, IX).
        </li>
        <li>
          Enviar novidades, conteúdos e ofertas: consentimento (art. 7º, I), que você pode retirar a
          qualquer momento pelo link no e-mail ou pelo canal de contato.
        </li>
        <li>
          Exercer direitos em processos administrativos ou judiciais: exercício regular de direitos
          (art. 7º, VI).
        </li>
      </ul>
      <p>Não vendemos dados pessoais.</p>

      <h2>4. Inteligência artificial</h2>
      <p>
        Para gerar resumos e respostas, trechos dos documentos e perguntas enviados são processados
        por provedores de inteligência artificial contratados, apenas para devolver o resultado a
        você. Não usamos os seus documentos para treinar modelos. As decisões sobre licitações são
        sempre suas: a plataforma não toma decisões automatizadas que produzam efeitos jurídicos
        sobre você.
      </p>

      <h2>5. Com quem compartilhamos</h2>
      <p>Compartilhamos dados somente com fornecedores necessários ao serviço:</p>
      <ul>
        <li>hospedagem e nuvem, onde a plataforma e o banco de dados funcionam;</li>
        <li>proteção e entrega do site (rede de distribuição e firewall);</li>
        <li>envio de e-mails transacionais (Brevo);</li>
        <li>pagamentos (Mercado Pago);</li>
        <li>inteligência artificial (Google, modelos Gemini);</li>
        <li>autoridades públicas, quando houver ordem legal ou judicial.</li>
      </ul>

      <h2>6. Transferência internacional</h2>
      <p>
        Alguns desses fornecedores podem tratar dados em servidores fora do Brasil. Nesses casos,
        adotamos as garantias do art. 33 da LGPD, como cláusulas contratuais e fornecedores com
        padrões adequados de proteção.
      </p>

      <h2>7. Quanto tempo guardamos</h2>
      <ul>
        <li>Dados da conta: enquanto a conta existir e por até 90 dias após o encerramento.</li>
        <li>Registros de acesso: 6 meses.</li>
        <li>Dados de cobrança e fiscais: pelo prazo exigido pela legislação tributária.</li>
        <li>Contatos do site: até você pedir a exclusão ou retirar o consentimento.</li>
      </ul>

      <h2>8. Seus direitos</h2>
      <p>
        Você pode pedir, a qualquer momento: confirmação de que tratamos seus dados, acesso,
        correção, anonimização ou eliminação de dados desnecessários, portabilidade, informação
        sobre com quem compartilhamos, revogação do consentimento e revisão de decisões
        automatizadas (art. 18 da LGPD). Escreva para {email}. Respondemos em até 15 dias. Você
        também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).
      </p>

      <h2>9. Segurança</h2>
      <p>
        Usamos conexão cifrada, senhas guardadas com cifra forte, separação dos dados de cada
        empresa no banco de dados, controle de acesso por papel e cópias de segurança. Se houver
        incidente que possa causar risco ou dano relevante, avisaremos os afetados e a ANPD, como
        manda a lei.
      </p>

      <h2>10. Cookies</h2>
      <p>
        O site usa cookies necessários para funcionar e lembrar suas escolhas. Cookies de análise e
        de anúncios só são ativados se você aceitar no aviso de cookies, e você pode mudar de ideia
        limpando os dados do navegador.
      </p>

      <h2>11. Crianças e adolescentes</h2>
      <p>A plataforma é destinada a empresas e maiores de 18 anos.</p>

      <h2>12. Alterações</h2>
      <p>
        Esta política pode ser atualizada. Mudanças relevantes são avisadas por e-mail ou no painel,
        e a versão em vigor fica sempre nesta página.
      </p>
    </ContentPage>
  );
}
