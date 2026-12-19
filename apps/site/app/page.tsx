import Link from 'next/link';
import { LeadForm } from '../components/LeadForm';
import { postsOrdenados } from '../lib/blog';
import { companyPanelUrl } from '../lib/panels';
import './home.css';
import './blog/blog.css';

export const dynamic = 'force-dynamic';

const faq = [
  {
    q: 'Para quem é o LicitAI Pro?',
    a: 'Para empresas que vendem ou querem vender ao governo e para profissionais e assessorias que cuidam das licitações de outras empresas.',
  },
  {
    q: 'De onde vêm as licitações?',
    a: 'Do Portal Nacional de Contratações Públicas (PNCP), a fonte oficial da Lei 14.133. Cada oportunidade mostra o link de origem para você conferir.',
  },
  {
    q: 'A IA lê o edital por mim?',
    a: 'Ela faz a primeira leitura: separa prazos, documentos exigidos, condições e riscos, sempre apontando a página e o trecho. A conferência final e a decisão são suas.',
  },
  {
    q: 'O LicitAI Pro envia propostas ou lances?',
    a: 'Não. A plataforma não entra nos portais de compras. Você prepara e envia sua proposta no portal oficial, com tudo organizado aqui.',
  },
  {
    q: 'Preciso de cartão para testar?',
    a: 'Não. O teste grátis começa sem cartão e termina sozinho no fim do prazo. Seus dados continuam guardados se você assinar depois.',
  },
  {
    q: 'Vocês garantem que eu vou ganhar?',
    a: 'Não. Ninguém pode garantir isso. O LicitAI Pro reduz erros e retrabalho para você disputar as licitações certas, mais bem preparado.',
  },
];

const caminho = [
  {
    titulo: 'Encontrar',
    texto:
      'O Alerta de Licitações busca no PNCP todos os dias pelo que a sua empresa vende, na sua região. Salve buscas e receba o que é novo por e-mail.',
  },
  {
    titulo: 'Entender',
    texto:
      'Envie o edital e a IA devolve o resumo: objeto, prazos, documentos de habilitação, exigências técnicas e pontos de atenção, cada um com a página de onde saiu.',
  },
  {
    titulo: 'Decidir',
    texto:
      'Veja quanto o governo já pagou por itens parecidos, quem costuma vencer e se a oportunidade combina com o perfil da sua empresa antes de investir tempo nela.',
  },
  {
    titulo: 'Preparar',
    texto:
      'Guarde certidões e documentos com data de validade, monte o checklist do edital e tenha a agenda de prazos da equipe em um só lugar.',
  },
  {
    titulo: 'Acompanhar',
    texto:
      'Cada oportunidade anda por etapas, do interesse ao resultado. Sua equipe sabe o que está em andamento e o que falta fazer.',
  },
];

const dores = [
  'Edital de 80 páginas lido às pressas na véspera.',
  'Certidão vencida descoberta na hora da habilitação.',
  'Oportunidade boa vista só depois do prazo.',
  'Preço montado sem saber quanto o órgão costuma pagar.',
];

export default function HomePage() {
  const appUrl = companyPanelUrl() || '/';
  const signupEnabled = process.env.SIGNUP_ENABLED === 'true';
  const startUrl = signupEnabled ? `${appUrl.replace(/\/$/, '')}/signup` : '#fale-conosco';
  const startLabel = signupEnabled ? 'Começar teste grátis' : 'Quero conhecer';
  const whatsapp = process.env.WHATSAPP_NUMBER
    ? `https://wa.me/${process.env.WHATSAPP_NUMBER.replace(/\D/g, '')}`
    : null;
  const siteUrl = process.env.SITE_URL;
  const organization = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'LicitAI Pro',
    url: siteUrl,
    description:
      'Plataforma para empresas e licitantes encontrarem licitações, entenderem editais com IA e organizarem documentos e prazos.',
  };
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  };

  return (
    <div className="lp">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organization) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />

      <section className="lp-hero" aria-labelledby="lp-title">
        <div className="lp-hero-copy">
          <p className="lp-kicker">Para empresas e licitantes</p>
          <h1 id="lp-title">Do edital publicado ao dia da disputa, com tudo conferido.</h1>
          <p className="lp-lead">
            O LicitAI Pro encontra as licitações que servem para a sua empresa, lê o edital com você
            e organiza documentos e prazos até a proposta. Menos tempo procurando, menos risco de
            ficar de fora por um detalhe.
          </p>
          <div className="cta-row">
            <a className="button button-primary lp-cta" href={startUrl}>
              {startLabel}
            </a>
            <a className="button button-quiet" href={appUrl}>
              Já sou cliente
            </a>
          </div>
          {signupEnabled ? <p className="lp-fine">Sem cartão. Cancele quando quiser.</p> : null}
        </div>

        <figure className="lp-edital" aria-label="Exemplo de edital analisado pela IA">
          <div className="lp-sheet">
            <p className="lp-sheet-head">
              Pregão eletrônico nº 41/2026
              <br />
              Prefeitura municipal · Aquisição de material de limpeza
            </p>
            <p>
              <span className="lp-mark">
                A sessão pública será realizada em 14/01/2027, às 9h, no portal indicado
              </span>
              , e as propostas poderão ser enviadas até o horário de abertura.
            </p>
            <p>
              9.2. Para a qualificação técnica, o licitante deverá apresentar{' '}
              <span className="lp-mark">
                atestado de capacidade técnica compatível com o objeto
              </span>
              , emitido por pessoa jurídica de direito público ou privado.
            </p>
            <p>
              11.4. A empresa vencedora terá{' '}
              <span className="lp-mark lp-mark-risk">prazo de 5 dias úteis para entrega</span> a
              partir do recebimento da nota de empenho.
            </p>
            <p className="lp-sheet-fade">
              12.1. Os pagamentos serão efetuados mediante apresentação da nota fiscal…
            </p>
          </div>
          <ul className="lp-notes">
            <li>
              <b>Prazo</b>
              Disputa em 14/01, 9h. Lembrete na agenda.
              <small>pág. 1</small>
            </li>
            <li>
              <b>Documento</b>
              Atestado técnico exigido. Você já tem um cadastrado.
              <small>item 9.2</small>
            </li>
            <li className="lp-note-risk">
              <b>Atenção</b>
              Entrega em 5 dias úteis. Confira seu estoque.
              <small>item 11.4</small>
            </li>
          </ul>
          <figcaption>Exemplo ilustrativo de leitura do edital pela IA.</figcaption>
        </figure>
      </section>

      <section className="lp-band" aria-labelledby="lp-dores">
        <div className="lp-wrap lp-dores">
          <h2 id="lp-dores">Licitação raramente se perde no preço. Se perde no detalhe.</h2>
          <ul>
            {dores.map((dor) => (
              <li key={dor}>{dor}</li>
            ))}
          </ul>
          <p>
            O LicitAI Pro foi feito para tirar esses detalhes da memória da equipe e colocá-los em
            um processo que avisa antes.
          </p>
        </div>
      </section>

      <section className="lp-wrap" id="como-funciona" aria-labelledby="lp-caminho">
        <h2 id="lp-caminho">O caminho de cada licitação, em cinco passos.</h2>
        <p className="lp-section-lead">
          Os mesmos passos que um bom licitante já faz, agora com a plataforma trabalhando junto.
        </p>
        <ol className="lp-caminho">
          {caminho.map((passo, index) => (
            <li key={passo.titulo}>
              <span className="lp-step" aria-hidden="true">
                {index + 1}
              </span>
              <h3>{passo.titulo}</h3>
              <p>{passo.texto}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="lp-ia" aria-labelledby="lp-ia-title">
        <div className="lp-wrap lp-ia-grid">
          <div>
            <h2 id="lp-ia-title">Uma IA que mostra de onde tirou a resposta.</h2>
            <p>
              A Hexa, assistente do LicitAI Pro, conhece os dados da sua empresa, suas oportunidades
              e os editais que você enviou. Pergunte em português, do jeito que você falaria com um
              colega.
            </p>
            <p>
              Toda resposta sobre um edital vem com a página e o trecho. Se a informação não está no
              documento, ela diz isso, em vez de inventar.
            </p>
          </div>
          <div className="lp-chat" aria-label="Exemplo de conversa com a Hexa">
            <p className="lp-chat-q">Quais documentos de habilitação esse pregão pede?</p>
            <div className="lp-chat-a">
              <p>São quatro grupos de documentos:</p>
              <ul>
                <li>
                  Jurídica: contrato social e alterações <small>pág. 6</small>
                </li>
                <li>
                  Fiscal: CND federal, FGTS e trabalhista <small>pág. 6</small>
                </li>
                <li>
                  Econômica: balanço do último exercício <small>pág. 7</small>
                </li>
                <li>
                  Técnica: atestado de capacidade técnica <small>item 9.2</small>
                </li>
              </ul>
              <p>Sua certidão do FGTS vence antes da disputa. Vale renovar.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="lp-wrap" id="para-quem" aria-labelledby="lp-quem">
        <h2 id="lp-quem">Feito para quem vive de licitação.</h2>
        <div className="lp-quem">
          <article>
            <h3>Empresas que vendem ao governo</h3>
            <p>
              Da pequena empresa que está começando a quem já disputa toda semana. Sua equipe
              trabalha no mesmo lugar, com papéis e acessos definidos.
            </p>
            <ul>
              <li>Alertas do que você vende, na sua região</li>
              <li>Documentos da empresa com aviso de vencimento</li>
              <li>Diagnóstico do perfil e das oportunidades que combinam com ele</li>
            </ul>
          </article>
          <article>
            <h3>Licitantes e assessorias</h3>
            <p>
              Para quem acompanha licitações de várias empresas e precisa de agilidade para ler,
              comparar e preparar mais editais no mesmo dia.
            </p>
            <ul>
              <li>Leitura de editais com IA em minutos</li>
              <li>Preços pagos e histórico de concorrentes</li>
              <li>Etapas e prazos de cada oportunidade à vista</li>
            </ul>
          </article>
        </div>
      </section>

      <section className="lp-wrap lp-limites" aria-labelledby="lp-limites">
        <h2 id="lp-limites">O que o LicitAI Pro não faz, e por quê.</h2>
        <dl>
          <div>
            <dt>Não envia lances nem propostas</dt>
            <dd>
              Você disputa no portal oficial. Assim a sua conta no portal e a responsabilidade pelo
              lance continuam só com você.
            </dd>
          </div>
          <div>
            <dt>Não promete vitória</dt>
            <dd>
              O resultado depende do seu preço, dos seus documentos e da disputa. Nosso trabalho é
              você chegar nela preparado.
            </dd>
          </div>
          <div>
            <dt>Não substitui um advogado</dt>
            <dd>
              A leitura do edital aponta o que conferir. Dúvidas jurídicas continuam com um
              profissional habilitado.
            </dd>
          </div>
        </dl>
      </section>

      <section className="lp-final" id="fale-conosco" aria-labelledby="lp-final">
        <div className="lp-wrap lp-final-grid">
          <div>
            <h2 id="lp-final">Comece pela próxima licitação da sua empresa.</h2>
            <p>
              {signupEnabled
                ? 'Crie sua conta, responda ao diagnóstico do perfil e veja as primeiras oportunidades ainda hoje.'
                : 'Deixe seu contato e mostramos a plataforma funcionando com as licitações do seu segmento.'}
            </p>
            <div className="cta-row">
              {signupEnabled ? (
                <a className="button button-primary lp-cta" href={startUrl}>
                  Começar teste grátis
                </a>
              ) : null}
              <Link className="button button-quiet lp-on-dark" href="/planos">
                Ver planos e preços
              </Link>
              {whatsapp ? (
                <a className="button button-quiet lp-on-dark" href={whatsapp}>
                  Falar pelo WhatsApp
                </a>
              ) : null}
            </div>
          </div>
          <LeadForm id="contato-empresa" />
        </div>
      </section>

      <section className="lp-wrap" aria-labelledby="lp-blog">
        <h2 id="lp-blog">Aprenda a licitar melhor.</h2>
        <p className="lp-section-lead">
          Guias práticos sobre PNCP, pregão, habilitação e prazos da Lei 14.133.
        </p>
        <div className="lp-blog">
          {postsOrdenados()
            .slice(0, 3)
            .map((post) => (
              <article key={post.slug}>
                <h3>
                  <Link href={`/blog/${post.slug}`}>{post.titulo}</Link>
                </h3>
                <p>{post.resumo}</p>
              </article>
            ))}
        </div>
        <Link className="text-link" href="/blog">
          Ver todos os artigos
        </Link>
      </section>

      <section className="lp-wrap faq-section" aria-labelledby="faq">
        <h2 id="faq">Perguntas frequentes</h2>
        <div className="faq-list">
          {faq.map((item) => (
            <details key={item.q}>
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </div>
        <Link className="text-link" href="/faq">
          Ver todas as perguntas
        </Link>
      </section>
    </div>
  );
}
