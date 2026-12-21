import Link from 'next/link';
import { LeadForm } from '../components/LeadForm';
import { carregarPosts } from '../lib/blog';
import { brl, carregarInicio, carregarPlanos, dataHoraBr, reais, urlDaFoto } from '../lib/conteudo';
import { companyPanelUrl } from '../lib/panels';
import './home.css';
import './blog/blog.css';

export const dynamic = 'force-dynamic';

const CICLO = { mensal: 'por mês', anual: 'por ano', unico: 'pagamento único' } as const;

/**
 * Página inicial. Os textos, a foto, o aviso, a vitrine e as perguntas vêm do Painel admin
 * (Página inicial do site); sem a API, o site mostra o texto padrão.
 */
export default async function HomePage() {
  const [{ conteudo: c, destaques }, posts] = await Promise.all([
    carregarInicio(),
    carregarPosts(),
  ]);
  const planos = c.planos.mostrar ? await carregarPlanos() : [];
  const faq = c.faq.perguntas.map((item) => ({ q: item.pergunta, a: item.resposta }));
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

  const rotuloInicio = signupEnabled ? c.hero.botao_principal : startLabel;
  const avisoExterno = /^https?:\/\//.test(c.aviso.link_url);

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

      {c.aviso.ativo ? (
        <div className="lp-aviso" role="note">
          <p>
            {c.aviso.texto}
            {c.aviso.link_url && c.aviso.link_rotulo ? (
              <a
                href={c.aviso.link_url}
                {...(avisoExterno ? { target: '_blank', rel: 'noreferrer' } : {})}
              >
                {c.aviso.link_rotulo} →
              </a>
            ) : null}
          </p>
        </div>
      ) : null}

      <section className="lp-hero" aria-labelledby="lp-title">
        <div className="lp-hero-copy">
          <p className="lp-kicker">{c.hero.selo}</p>
          <h1 id="lp-title">{c.hero.titulo}</h1>
          <p className="lp-lead">{c.hero.texto}</p>
          <div className="cta-row">
            <a className="button button-primary lp-cta" href={startUrl}>
              {rotuloInicio}
            </a>
            <a className="button button-quiet" href={appUrl}>
              {c.hero.botao_secundario}
            </a>
          </div>
          {signupEnabled ? <p className="lp-fine">Sem cartão. Cancele quando quiser.</p> : null}
        </div>

        {c.hero.foto_midia_id ? (
          <figure className="lp-foto">
            <img src={urlDaFoto(c.hero.foto_midia_id)} alt={c.hero.foto_alt} />
          </figure>
        ) : (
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
        )}
      </section>

      <section className="lp-band" aria-labelledby="lp-dores">
        <div className="lp-wrap lp-dores">
          <h2 id="lp-dores">{c.dores.titulo}</h2>
          <ul>
            {c.dores.itens.map((dor, index) => (
              <li key={index}>{dor}</li>
            ))}
          </ul>
          <p>{c.dores.fecho}</p>
        </div>
      </section>

      <section className="lp-wrap" id="como-funciona" aria-labelledby="lp-caminho">
        <h2 id="lp-caminho">{c.passos.titulo}</h2>
        <p className="lp-section-lead">{c.passos.texto}</p>
        <ol
          className="lp-caminho"
          style={{ ['--passos' as string]: String(Math.min(c.passos.itens.length, 5)) }}
        >
          {c.passos.itens.map((passo, index) => (
            <li key={index}>
              <span className="lp-step" aria-hidden="true">
                {index + 1}
              </span>
              <h3>{passo.titulo}</h3>
              <p>{passo.texto}</p>
            </li>
          ))}
        </ol>
      </section>

      {c.destaques.mostrar && destaques.length > 0 ? (
        <section className="lp-wrap lp-vitrine" aria-labelledby="lp-vitrine">
          <h2 id="lp-vitrine">{c.destaques.titulo}</h2>
          <p className="lp-section-lead">{c.destaques.texto}</p>
          <ul className="lp-vitrine-lista">
            {destaques.map((item) => {
              const local = [item.municipio_nome, item.uf].filter(Boolean).join('/');
              const valor = reais(item.valor_estimado);
              const prazo = dataHoraBr(item.data_encerramento);
              return (
                <li key={item.id}>
                  <p className="lp-vitrine-orgao">
                    {[item.orgao, local].filter(Boolean).join(' · ') || 'Órgão público'}
                  </p>
                  <h3>{item.titulo}</h3>
                  <dl>
                    {item.modalidade ? (
                      <div>
                        <dt>Modalidade</dt>
                        <dd>{item.modalidade}</dd>
                      </div>
                    ) : null}
                    {valor ? (
                      <div>
                        <dt>Valor estimado</dt>
                        <dd>{valor}</dd>
                      </div>
                    ) : null}
                    {prazo ? (
                      <div>
                        <dt>Propostas até</dt>
                        <dd>{prazo}</dd>
                      </div>
                    ) : null}
                  </dl>
                  {item.url_origem && /^https?:\/\//.test(item.url_origem) ? (
                    <a
                      className="text-link"
                      href={item.url_origem}
                      target="_blank"
                      rel="noreferrer nofollow"
                    >
                      Ver na fonte oficial ↗
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <a className="button button-primary lp-cta" href={startUrl}>
            {signupEnabled ? 'Ver as licitações do meu segmento' : startLabel}
          </a>
        </section>
      ) : null}

      <section className="lp-ia" aria-labelledby="lp-ia-title">
        <div className="lp-wrap lp-ia-grid">
          <div>
            <h2 id="lp-ia-title">{c.ia.titulo}</h2>
            <p>{c.ia.texto}</p>
            <p>{c.ia.texto_2}</p>
          </div>
          <div className="lp-chat" aria-label="Exemplo de conversa com a assistente">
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
        <h2 id="lp-quem">{c.publico.titulo}</h2>
        <div className="lp-quem">
          {c.publico.cartoes.map((cartao, index) => (
            <article key={index}>
              <h3>{cartao.titulo}</h3>
              <p>{cartao.texto}</p>
              {cartao.itens.length ? (
                <ul>
                  {cartao.itens.map((item, posicao) => (
                    <li key={posicao}>{item}</li>
                  ))}
                </ul>
              ) : null}
            </article>
          ))}
        </div>
      </section>

      {planos.length > 0 ? (
        <section className="lp-wrap lp-planos" id="planos" aria-labelledby="lp-planos">
          <h2 id="lp-planos">{c.planos.titulo}</h2>
          <p className="lp-section-lead">{c.planos.texto}</p>
          <ul className="lp-planos-lista">
            {planos.map((plano) => (
              <li key={plano.slug}>
                <h3>{plano.nome}</h3>
                <p className="lp-planos-preco">
                  <strong>{brl(plano.preco_centavos)}</strong> <span>{CICLO[plano.ciclo]}</span>
                </p>
                {plano.descricao ? <p>{plano.descricao}</p> : null}
                {plano.beneficios.length ? (
                  <ul>
                    {plano.beneficios.map((beneficio, posicao) => (
                      <li key={posicao}>{beneficio}</li>
                    ))}
                  </ul>
                ) : null}
                {plano.trial_dias > 0 ? (
                  <p className="lp-planos-trial">{plano.trial_dias} dias grátis para testar</p>
                ) : null}
              </li>
            ))}
          </ul>
          <Link className="text-link" href="/planos">
            Ver detalhes dos planos
          </Link>
        </section>
      ) : null}

      <section className="lp-wrap lp-limites" aria-labelledby="lp-limites">
        <h2 id="lp-limites">{c.limites.titulo}</h2>
        <dl style={{ ['--limites' as string]: String(Math.min(c.limites.itens.length, 3)) }}>
          {c.limites.itens.map((item, index) => (
            <div key={index}>
              <dt>{item.titulo}</dt>
              <dd>{item.texto}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="lp-final" id="fale-conosco" aria-labelledby="lp-final">
        <div className="lp-wrap lp-final-grid">
          <div>
            <h2 id="lp-final">{c.final.titulo}</h2>
            <p>{signupEnabled ? c.final.texto_com_cadastro : c.final.texto_sem_cadastro}</p>
            <div className="cta-row">
              {signupEnabled ? (
                <a className="button button-primary lp-cta" href={startUrl}>
                  {c.hero.botao_principal}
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
        <h2 id="lp-blog">{c.blog.titulo}</h2>
        <p className="lp-section-lead">{c.blog.texto}</p>
        <div className="lp-blog">
          {posts.slice(0, 3).map((post) => (
            <article key={post.slug}>
              {post.capa ? (
                <Link href={`/blog/${post.slug}`} className="lp-blog-capa" tabIndex={-1}>
                  <img src={urlDaFoto(post.capa)} alt="" loading="lazy" />
                </Link>
              ) : null}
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
        <h2 id="faq">{c.faq.titulo}</h2>
        <div className="faq-list">
          {faq.map((item, index) => (
            <details key={index}>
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
