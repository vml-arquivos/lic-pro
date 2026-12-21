'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  INICIO_PADRAO,
  type CartaoPublico,
  type ConteudoInicio,
  type ItemTitulado,
  type PerguntaFrequente,
} from '@licitecomigo/shared';
import { errorText, send } from '../../../../lib/api';
import { Alert, Resource, formatDate, useResource } from '../../../components/ui';
import { SeletorDeFoto } from '../SeletorDeFoto';

type Payload = { conteudo: ConteudoInicio; atualizado_em: string | null };

const linhas = (texto: string) =>
  texto
    .split('\n')
    .map((linha) => linha.trim())
    .filter(Boolean);

function Secao({
  titulo,
  resumo,
  aberta = false,
  children,
}: Readonly<{ titulo: string; resumo: string; aberta?: boolean; children: React.ReactNode }>) {
  return (
    <details className="sa-secao" open={aberta}>
      <summary>
        <strong>{titulo}</strong>
        <span>{resumo}</span>
      </summary>
      <div className="sa-secao-corpo">{children}</div>
    </details>
  );
}

function Campo({
  rotulo,
  valor,
  onChange,
  max,
  linhasTexto,
  dica,
}: Readonly<{
  rotulo: string;
  valor: string;
  onChange: (v: string) => void;
  max: number;
  linhasTexto?: number;
  dica?: string;
}>) {
  return (
    <label>
      {rotulo}
      {linhasTexto ? (
        <textarea
          rows={linhasTexto}
          maxLength={max}
          value={valor}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input maxLength={max} value={valor} onChange={(e) => onChange(e.target.value)} />
      )}
      {dica ? <small className="sa-dica">{dica}</small> : null}
    </label>
  );
}

function Chave({
  rotulo,
  marcado,
  onChange,
}: Readonly<{ rotulo: string; marcado: boolean; onChange: (v: boolean) => void }>) {
  return (
    <label className="sa-chave">
      <input type="checkbox" checked={marcado} onChange={(e) => onChange(e.target.checked)} />
      <span>{rotulo}</span>
    </label>
  );
}

/** Lista de itens com título e texto (passos, limites), com incluir e tirar. */
function ListaTitulada({
  itens,
  onChange,
  nomeItem,
}: Readonly<{
  itens: ItemTitulado[];
  onChange: (itens: ItemTitulado[]) => void;
  nomeItem: string;
}>) {
  return (
    <div className="sa-repetidos">
      {itens.map((item, i) => (
        <fieldset key={i} className="sa-repetido">
          <legend>
            {nomeItem} {i + 1}
          </legend>
          <Campo
            rotulo="Título"
            max={80}
            valor={item.titulo}
            onChange={(titulo) => onChange(itens.map((x, j) => (j === i ? { ...x, titulo } : x)))}
          />
          <Campo
            rotulo="Texto"
            max={600}
            linhasTexto={3}
            valor={item.texto}
            onChange={(texto) => onChange(itens.map((x, j) => (j === i ? { ...x, texto } : x)))}
          />
          {itens.length > 1 ? (
            <button
              type="button"
              className="ui-btn ui-btn-danger ui-btn-small"
              onClick={() => onChange(itens.filter((_, j) => j !== i))}
            >
              Tirar {nomeItem.toLowerCase()}
            </button>
          ) : null}
        </fieldset>
      ))}
      {itens.length < 12 ? (
        <button
          type="button"
          className="ui-btn ui-btn-ghost ui-btn-small"
          onClick={() => onChange([...itens, { titulo: '', texto: '' }])}
        >
          Incluir {nomeItem.toLowerCase()}
        </button>
      ) : null}
    </div>
  );
}

function Cartoes({
  itens,
  onChange,
}: Readonly<{ itens: CartaoPublico[]; onChange: (itens: CartaoPublico[]) => void }>) {
  return (
    <div className="sa-repetidos">
      {itens.map((item, i) => (
        <fieldset key={i} className="sa-repetido">
          <legend>Cartão {i + 1}</legend>
          <Campo
            rotulo="Título"
            max={80}
            valor={item.titulo}
            onChange={(titulo) => onChange(itens.map((x, j) => (j === i ? { ...x, titulo } : x)))}
          />
          <Campo
            rotulo="Texto"
            max={600}
            linhasTexto={3}
            valor={item.texto}
            onChange={(texto) => onChange(itens.map((x, j) => (j === i ? { ...x, texto } : x)))}
          />
          <Campo
            rotulo="Itens da lista"
            max={2000}
            linhasTexto={4}
            dica="Um item por linha."
            valor={item.itens.join('\n')}
            onChange={(texto) =>
              onChange(itens.map((x, j) => (j === i ? { ...x, itens: linhas(texto) } : x)))
            }
          />
          {itens.length > 1 ? (
            <button
              type="button"
              className="ui-btn ui-btn-danger ui-btn-small"
              onClick={() => onChange(itens.filter((_, j) => j !== i))}
            >
              Tirar cartão
            </button>
          ) : null}
        </fieldset>
      ))}
      {itens.length < 4 ? (
        <button
          type="button"
          className="ui-btn ui-btn-ghost ui-btn-small"
          onClick={() => onChange([...itens, { titulo: '', texto: '', itens: [] }])}
        >
          Incluir cartão
        </button>
      ) : null}
    </div>
  );
}

function Perguntas({
  itens,
  onChange,
}: Readonly<{ itens: PerguntaFrequente[]; onChange: (itens: PerguntaFrequente[]) => void }>) {
  return (
    <div className="sa-repetidos">
      {itens.map((item, i) => (
        <fieldset key={i} className="sa-repetido">
          <legend>Pergunta {i + 1}</legend>
          <Campo
            rotulo="Pergunta"
            max={160}
            valor={item.pergunta}
            onChange={(pergunta) =>
              onChange(itens.map((x, j) => (j === i ? { ...x, pergunta } : x)))
            }
          />
          <Campo
            rotulo="Resposta"
            max={600}
            linhasTexto={3}
            valor={item.resposta}
            onChange={(resposta) =>
              onChange(itens.map((x, j) => (j === i ? { ...x, resposta } : x)))
            }
          />
          <div className="sa-repetido-acoes">
            {i > 0 ? (
              <button
                type="button"
                className="ui-btn ui-btn-ghost ui-btn-small"
                onClick={() => {
                  const nova = [...itens];
                  const [atual] = nova.splice(i, 1);
                  if (atual) nova.splice(i - 1, 0, atual);
                  onChange(nova);
                }}
              >
                Subir
              </button>
            ) : null}
            {itens.length > 1 ? (
              <button
                type="button"
                className="ui-btn ui-btn-danger ui-btn-small"
                onClick={() => onChange(itens.filter((_, j) => j !== i))}
              >
                Tirar pergunta
              </button>
            ) : null}
          </div>
        </fieldset>
      ))}
      {itens.length < 20 ? (
        <button
          type="button"
          className="ui-btn ui-btn-ghost ui-btn-small"
          onClick={() => onChange([...itens, { pergunta: '', resposta: '' }])}
        >
          Incluir pergunta
        </button>
      ) : null}
    </div>
  );
}

function Editor({
  inicial,
  atualizadoEm,
  siteUrl,
}: Readonly<{ inicial: ConteudoInicio; atualizadoEm: string | null; siteUrl: string | null }>) {
  const [c, setC] = useState<ConteudoInicio>(inicial);
  const [salvoEm, setSalvoEm] = useState(atualizadoEm);
  const [alterado, setAlterado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null,
  );

  // Aviso ao sair da página com alterações não salvas.
  useEffect(() => {
    if (!alterado) return;
    const aviso = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', aviso);
    return () => window.removeEventListener('beforeunload', aviso);
  }, [alterado]);

  function mudar<K extends keyof ConteudoInicio>(secao: K, parcial: Partial<ConteudoInicio[K]>) {
    setC((atual) => ({ ...atual, [secao]: { ...atual[secao], ...parcial } }));
    setAlterado(true);
  }

  async function salvar() {
    setOcupado(true);
    setMensagem(null);
    try {
      const resposta = await send<Payload>('PUT', '/admin/site/inicio', { conteudo: c });
      setC(resposta.conteudo);
      setSalvoEm(resposta.atualizado_em);
      setAlterado(false);
      setMensagem({
        kind: 'success',
        text: 'Página inicial salva. O site mostra as mudanças em até um minuto.',
      });
    } catch (cause) {
      setMensagem({ kind: 'error', text: errorText(cause) });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="sa-pagina">
      <div className="sa-barra">
        <span className="sa-dica">
          {alterado
            ? 'Há alterações não salvas.'
            : salvoEm
              ? `Salvo em ${formatDate(salvoEm, true)}.`
              : 'Mostrando o texto original do site. Edite e salve para mudar.'}
        </span>
        <div className="sa-acoes-topo">
          {siteUrl ? (
            <a
              className="ui-btn ui-btn-ghost ui-btn-small"
              href={siteUrl}
              target="_blank"
              rel="noreferrer"
            >
              Ver o site ↗
            </a>
          ) : null}
          <button
            type="button"
            className="ui-btn ui-btn-ghost ui-btn-small"
            disabled={ocupado}
            onClick={() => {
              if (
                window.confirm('Voltar todos os textos ao original? Isso só vale depois de salvar.')
              ) {
                setC({
                  ...INICIO_PADRAO,
                  hero: { ...INICIO_PADRAO.hero, foto_midia_id: c.hero.foto_midia_id },
                });
                setAlterado(true);
              }
            }}
          >
            Voltar ao texto original
          </button>
          <button
            type="button"
            className="ui-btn ui-btn-small"
            disabled={ocupado || !alterado}
            onClick={() => void salvar()}
          >
            {ocupado ? 'Salvando…' : 'Salvar alterações'}
          </button>
        </div>
      </div>
      {mensagem ? <Alert kind={mensagem.kind}>{mensagem.text}</Alert> : null}

      <div className="ui-form sa-form">
        <Secao
          titulo="Aviso no topo"
          resumo={c.aviso.ativo ? `Ligado: ${c.aviso.texto}` : 'Desligado'}
        >
          <Chave
            rotulo="Mostrar uma faixa de aviso no topo do site (promoção, novidade, evento)"
            marcado={c.aviso.ativo}
            onChange={(ativo) => mudar('aviso', { ativo })}
          />
          <Campo
            rotulo="Texto do aviso"
            max={600}
            valor={c.aviso.texto}
            onChange={(texto) => mudar('aviso', { texto })}
          />
          <div className="sa-grade-2">
            <Campo
              rotulo="Texto do link (opcional)"
              max={80}
              valor={c.aviso.link_rotulo}
              onChange={(link_rotulo) => mudar('aviso', { link_rotulo })}
            />
            <Campo
              rotulo="Endereço do link"
              max={300}
              valor={c.aviso.link_url}
              onChange={(link_url) => mudar('aviso', { link_url })}
              dica="Ex.: /planos ou https://…"
            />
          </div>
        </Secao>

        <Secao titulo="Topo da página" resumo={c.hero.titulo} aberta>
          <Campo
            rotulo="Chamada acima do título"
            max={80}
            valor={c.hero.selo}
            onChange={(selo) => mudar('hero', { selo })}
          />
          <Campo
            rotulo="Título principal"
            max={160}
            linhasTexto={2}
            valor={c.hero.titulo}
            onChange={(titulo) => mudar('hero', { titulo })}
          />
          <Campo
            rotulo="Texto"
            max={600}
            linhasTexto={4}
            valor={c.hero.texto}
            onChange={(texto) => mudar('hero', { texto })}
          />
          <div className="sa-grade-2">
            <Campo
              rotulo="Botão principal"
              max={40}
              valor={c.hero.botao_principal}
              onChange={(botao_principal) => mudar('hero', { botao_principal })}
              dica="Leva ao cadastro (ou ao contato, se o cadastro estiver fechado)."
            />
            <Campo
              rotulo="Botão secundário"
              max={40}
              valor={c.hero.botao_secundario}
              onChange={(botao_secundario) => mudar('hero', { botao_secundario })}
              dica="Leva ao painel de quem já é cliente."
            />
          </div>
          <SeletorDeFoto
            rotulo="Foto principal"
            valor={c.hero.foto_midia_id}
            onChange={(foto_midia_id) => mudar('hero', { foto_midia_id })}
            dica="Sem foto, o site mostra o exemplo de edital lido pela IA."
          />
          {c.hero.foto_midia_id ? (
            <Campo
              rotulo="Descrição da foto (acessibilidade)"
              max={240}
              valor={c.hero.foto_alt}
              onChange={(foto_alt) => mudar('hero', { foto_alt })}
            />
          ) : null}
        </Secao>

        <Secao titulo="Dores do cliente" resumo={c.dores.titulo}>
          <Campo
            rotulo="Título"
            max={160}
            valor={c.dores.titulo}
            onChange={(titulo) => mudar('dores', { titulo })}
          />
          <Campo
            rotulo="Itens"
            max={3000}
            linhasTexto={5}
            dica="Um item por linha."
            valor={c.dores.itens.join('\n')}
            onChange={(texto) => mudar('dores', { itens: linhas(texto) })}
          />
          <Campo
            rotulo="Fecho"
            max={600}
            linhasTexto={2}
            valor={c.dores.fecho}
            onChange={(fecho) => mudar('dores', { fecho })}
          />
        </Secao>

        <Secao titulo="Como funciona (passos)" resumo={`${c.passos.itens.length} passos`}>
          <Campo
            rotulo="Título"
            max={160}
            valor={c.passos.titulo}
            onChange={(titulo) => mudar('passos', { titulo })}
          />
          <Campo
            rotulo="Texto"
            max={600}
            valor={c.passos.texto}
            onChange={(texto) => mudar('passos', { texto })}
          />
          <ListaTitulada
            nomeItem="Passo"
            itens={c.passos.itens}
            onChange={(itens) => mudar('passos', { itens })}
          />
        </Secao>

        <Secao titulo="Inteligência artificial" resumo={c.ia.titulo}>
          <Campo
            rotulo="Título"
            max={160}
            valor={c.ia.titulo}
            onChange={(titulo) => mudar('ia', { titulo })}
          />
          <Campo
            rotulo="Primeiro parágrafo"
            max={600}
            linhasTexto={3}
            valor={c.ia.texto}
            onChange={(texto) => mudar('ia', { texto })}
          />
          <Campo
            rotulo="Segundo parágrafo"
            max={600}
            linhasTexto={3}
            valor={c.ia.texto_2}
            onChange={(texto_2) => mudar('ia', { texto_2 })}
          />
        </Secao>

        <Secao titulo="Para quem é" resumo={`${c.publico.cartoes.length} cartões`}>
          <Campo
            rotulo="Título"
            max={160}
            valor={c.publico.titulo}
            onChange={(titulo) => mudar('publico', { titulo })}
          />
          <Cartoes
            itens={c.publico.cartoes}
            onChange={(cartoes) => mudar('publico', { cartoes })}
          />
        </Secao>

        <Secao
          titulo="Vitrine de licitações"
          resumo={c.destaques.mostrar ? 'Aparece no site' : 'Escondida'}
        >
          <Chave
            rotulo="Mostrar as licitações em destaque na página inicial"
            marcado={c.destaques.mostrar}
            onChange={(mostrar) => mudar('destaques', { mostrar })}
          />
          <Campo
            rotulo="Título"
            max={160}
            valor={c.destaques.titulo}
            onChange={(titulo) => mudar('destaques', { titulo })}
          />
          <Campo
            rotulo="Texto"
            max={600}
            linhasTexto={2}
            valor={c.destaques.texto}
            onChange={(texto) => mudar('destaques', { texto })}
          />
          <p className="sa-dica">
            Os editais da vitrine são escolhidos em{' '}
            <Link href="/admin/site/destaques">Licitações em destaque</Link>. Sem editais abertos, a
            seção não aparece.
          </p>
        </Secao>

        <Secao
          titulo="Pacotes e preços"
          resumo={c.planos.mostrar ? 'Aparece no site' : 'Escondido'}
        >
          <Chave
            rotulo="Mostrar os planos ativos na página inicial"
            marcado={c.planos.mostrar}
            onChange={(mostrar) => mudar('planos', { mostrar })}
          />
          <Campo
            rotulo="Título"
            max={160}
            valor={c.planos.titulo}
            onChange={(titulo) => mudar('planos', { titulo })}
          />
          <Campo
            rotulo="Texto"
            max={600}
            linhasTexto={2}
            valor={c.planos.texto}
            onChange={(texto) => mudar('planos', { texto })}
          />
          <p className="sa-dica">
            Nome, preço e benefícios de cada pacote vêm de{' '}
            <Link href="/admin/planos">Planos e preços</Link>. Só planos ativos aparecem.
          </p>
        </Secao>

        <Secao titulo="O que não fazemos" resumo={`${c.limites.itens.length} itens`}>
          <Campo
            rotulo="Título"
            max={160}
            valor={c.limites.titulo}
            onChange={(titulo) => mudar('limites', { titulo })}
          />
          <ListaTitulada
            nomeItem="Item"
            itens={c.limites.itens}
            onChange={(itens) => mudar('limites', { itens })}
          />
        </Secao>

        <Secao titulo="Chamada final e contato" resumo={c.final.titulo}>
          <Campo
            rotulo="Título"
            max={160}
            valor={c.final.titulo}
            onChange={(titulo) => mudar('final', { titulo })}
          />
          <Campo
            rotulo="Texto com o cadastro aberto"
            max={600}
            linhasTexto={2}
            valor={c.final.texto_com_cadastro}
            onChange={(texto_com_cadastro) => mudar('final', { texto_com_cadastro })}
          />
          <Campo
            rotulo="Texto com o cadastro fechado"
            max={600}
            linhasTexto={2}
            valor={c.final.texto_sem_cadastro}
            onChange={(texto_sem_cadastro) => mudar('final', { texto_sem_cadastro })}
          />
        </Secao>

        <Secao titulo="Blog na página inicial" resumo={c.blog.titulo}>
          <Campo
            rotulo="Título"
            max={160}
            valor={c.blog.titulo}
            onChange={(titulo) => mudar('blog', { titulo })}
          />
          <Campo
            rotulo="Texto"
            max={600}
            valor={c.blog.texto}
            onChange={(texto) => mudar('blog', { texto })}
          />
          <p className="sa-dica">
            Os três posts mais recentes aparecem aqui. Escreva em{' '}
            <Link href="/admin/site/blog">Blog e notícias</Link>.
          </p>
        </Secao>

        <Secao titulo="Perguntas frequentes" resumo={`${c.faq.perguntas.length} perguntas`}>
          <Campo
            rotulo="Título"
            max={160}
            valor={c.faq.titulo}
            onChange={(titulo) => mudar('faq', { titulo })}
          />
          <Perguntas
            itens={c.faq.perguntas}
            onChange={(perguntas) => mudar('faq', { perguntas })}
          />
        </Secao>
      </div>

      <div className="sa-barra sa-barra-fim">
        <span className="sa-dica">
          Campo deixado vazio volta ao texto original ao salvar, para nenhuma seção ficar em branco.
        </span>
        <button
          type="button"
          className="ui-btn"
          disabled={ocupado || !alterado}
          onClick={() => void salvar()}
        >
          {ocupado ? 'Salvando…' : 'Salvar alterações'}
        </button>
      </div>
    </div>
  );
}

export function InicioAdmin({ siteUrl }: Readonly<{ siteUrl: string | null }>) {
  const [dados] = useResource<Payload>('/admin/site/inicio');
  return (
    <Resource value={dados}>
      {({ conteudo, atualizado_em }) => (
        <Editor inicial={conteudo} atualizadoEm={atualizado_em} siteUrl={siteUrl} />
      )}
    </Resource>
  );
}
