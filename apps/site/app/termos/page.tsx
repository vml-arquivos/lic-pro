import Link from 'next/link';
import { ContentPage } from '../../components/ContentPage';
import { dadosEmpresa, versoes } from '../../lib/empresa';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Termos de uso',
  description: 'Regras de uso do site e da plataforma LicitAI Pro.',
};

export default function TermsPage() {
  const { razao, cnpj, endereco, email, foro } = dadosEmpresa();
  return (
    <ContentPage
      pdf
      eyebrow="Termos de uso"
      title="Termos de uso do LicitAI Pro"
      intro={`Versão ${versoes.termos()}. Ao criar uma conta ou usar o site e a plataforma, você concorda com estes termos.`}
    >
      <h2>1. Quem somos</h2>
      <p>
        O LicitAI Pro é operado por {razao}, CNPJ {cnpj}, com sede em {endereco}. Contato: {email}.
      </p>

      <h2>2. O que é o LicitAI Pro</h2>
      <p>
        Uma plataforma pela internet que ajuda empresas e licitantes a encontrar licitações em
        fontes públicas oficiais, entender editais com apoio de inteligência artificial e organizar
        documentos, prazos e oportunidades. A contratação de planos é regida também pelo{' '}
        <Link href="/contrato">Contrato de prestação de serviços</Link>.
      </p>

      <h2>3. Cadastro e conta</h2>
      <ul>
        <li>
          Para usar a plataforma é preciso criar uma conta com dados verdadeiros e ter pelo menos 18
          anos ou agir em nome de uma empresa com poderes para isso.
        </li>
        <li>
          Você é responsável pela guarda da sua senha e por tudo o que for feito com o seu acesso.
          Cada pessoa deve usar o próprio login.
        </li>
        <li>
          Avise-nos imediatamente pelo canal de contato se suspeitar de uso indevido da sua conta.
        </li>
      </ul>

      <h2>4. Uso permitido</h2>
      <p>Você se compromete a não:</p>
      <ul>
        <li>usar a plataforma para fins ilegais ou para fraudar licitações;</li>
        <li>copiar, revender ou redistribuir o conteúdo e os dados organizados da plataforma;</li>
        <li>usar robôs, raspagem ou extração automatizada de dados;</li>
        <li>tentar acessar contas, dados ou áreas sem autorização, ou prejudicar a segurança;</li>
        <li>enviar arquivos com vírus, conteúdo ilícito ou dados pessoais sem base legal.</li>
      </ul>

      <h2>5. Inteligência artificial</h2>
      <p>
        Resumos, análises, diagnósticos e respostas do assistente Hexa são gerados por inteligência
        artificial a partir dos documentos e dados disponíveis. Eles podem conter imprecisões e
        servem como apoio: confira sempre a informação no edital oficial, na página e no trecho
        indicados, antes de decidir.
      </p>

      <h2>6. Limites da plataforma</h2>
      <p>
        A plataforma não garante vitória, contratação, economia, lucro ou qualquer resultado. Não
        envia propostas, lances ou documentos a portais públicos e não substitui consultoria
        jurídica, contábil ou técnica. Os dados vêm de fontes públicas e podem ter atraso ou erro da
        própria fonte.
      </p>

      <h2>7. Planos, teste grátis e cancelamento</h2>
      <p>
        Preços, limites e condições de cada plano estão na{' '}
        <Link href="/planos">página de planos</Link>. O teste grátis, quando oferecido, não pede
        cartão e termina sozinho. As assinaturas são cobradas de forma recorrente pelo Mercado Pago
        e podem ser canceladas a qualquer momento no painel, sem multa. Consumidores pessoa física
        têm direito de arrependimento em 7 dias, nos termos do art. 49 do Código de Defesa do
        Consumidor.
      </p>

      <h2>8. Conteúdo do site e do blog</h2>
      <p>
        Os artigos do blog têm caráter informativo e refletem a legislação na data de publicação.
        Normas, valores e entendimentos mudam: confirme sempre na fonte oficial antes de agir.
      </p>

      <h2>9. Propriedade intelectual</h2>
      <p>
        A marca LicitAI Pro, o software, os textos, o layout e as bases organizadas pertencem ao
        titular da plataforma. Seus dados e documentos continuam sendo seus.
      </p>

      <h2>10. Disponibilidade</h2>
      <p>
        Buscamos manter a plataforma sempre disponível, mas ela pode passar por manutenções e por
        falhas de terceiros, como provedores de internet, fontes públicas e meios de pagamento.
      </p>

      <h2>11. Suspensão</h2>
      <p>
        Podemos suspender ou encerrar contas que violem estes termos, a lei ou a segurança da
        plataforma, com aviso sempre que possível.
      </p>

      <h2>12. Privacidade</h2>
      <p>
        O tratamento de dados pessoais segue a{' '}
        <Link href="/privacidade">Política de privacidade</Link>.
      </p>

      <h2>13. Alterações</h2>
      <p>
        Podemos atualizar estes termos. Mudanças relevantes são avisadas por e-mail ou no painel com
        antecedência razoável. A versão em vigor fica sempre nesta página.
      </p>

      <h2>14. Lei e foro</h2>
      <p>
        Estes termos seguem a lei brasileira. Fica eleito o foro da comarca de {foro}, ressalvado o
        direito do consumidor de usar o foro do seu domicílio.
      </p>
    </ContentPage>
  );
}
