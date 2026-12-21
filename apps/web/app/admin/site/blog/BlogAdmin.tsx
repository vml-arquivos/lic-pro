'use client';

import { useState } from 'react';
import {
  CATEGORIAS_SITE,
  TIPOS_POST,
  blocosParaTexto,
  slugDoTitulo,
  textoParaBlocos,
  type BlocoSite,
  type CategoriaSite,
  type TipoPost,
} from '@licitecomigo/shared';
import { api, errorText, send } from '../../../../lib/api';
import {
  Alert,
  Badge,
  Empty,
  Panel,
  Resource,
  formatDate,
  useResource,
} from '../../../components/ui';
import { SeletorDeFoto } from '../SeletorDeFoto';

type PostLista = {
  id: string;
  slug: string;
  tipo: TipoPost;
  titulo: string;
  resumo: string;
  categoria: string;
  capa_midia_id: string | null;
  status: 'rascunho' | 'publicado';
  publicado_em: string | null;
  leitura_min: number;
  updated_at: string;
};
type PostCompleto = PostLista & { corpo: BlocoSite[] };

type Rascunho = {
  id?: string;
  titulo: string;
  slug: string;
  slugManual: boolean;
  tipo: TipoPost;
  categoria: CategoriaSite;
  resumo: string;
  texto: string;
  capa: string | null;
  data: string;
  status: 'rascunho' | 'publicado';
};

const NOVO: Rascunho = {
  titulo: '',
  slug: '',
  slugManual: false,
  tipo: 'artigo',
  categoria: 'atualizacoes',
  resumo: '',
  texto: '',
  capa: null,
  data: '',
  status: 'rascunho',
};

function categoriaRotulo(categoria: string): string {
  return CATEGORIAS_SITE[categoria as CategoriaSite] ?? categoria;
}

/** Data AAAA-MM-DD no fuso de Brasília, para o campo de data. */
function dataDoCampo(iso: string | null): string {
  if (!iso) return '';
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return '';
  return data.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}

function Previa({ blocos }: Readonly<{ blocos: BlocoSite[] }>) {
  if (!blocos.length) {
    return <p className="sa-dica">A prévia aparece aqui enquanto você escreve.</p>;
  }
  return (
    <div className="sa-previa-texto">
      {blocos.map((bloco, i) =>
        'h' in bloco ? (
          <h3 key={i}>{bloco.h}</h3>
        ) : 'ul' in bloco ? (
          <ul key={i}>
            {bloco.ul.map((item, j) => (
              <li key={`${i}-${j}`}>{item}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{bloco.p}</p>
        ),
      )}
    </div>
  );
}

export function BlogAdmin({ siteUrl }: Readonly<{ siteUrl: string | null }>) {
  const [lista, recarregar] = useResource<{ posts: PostLista[] }>('/admin/site/posts');
  const [editando, setEditando] = useState<Rascunho | null>(null);
  const [mensagem, setMensagem] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [ocupado, setOcupado] = useState(false);
  const [filtro, setFiltro] = useState<'todos' | 'publicado' | 'rascunho'>('todos');

  async function abrir(id: string) {
    setMensagem(null);
    try {
      const { post } = await api<{ post: PostCompleto }>(`/admin/site/posts/${id}`);
      setEditando({
        id: post.id,
        titulo: post.titulo,
        slug: post.slug,
        slugManual: true,
        tipo: post.tipo,
        categoria: (post.categoria in CATEGORIAS_SITE
          ? post.categoria
          : 'atualizacoes') as CategoriaSite,
        resumo: post.resumo,
        texto: blocosParaTexto(post.corpo),
        capa: post.capa_midia_id,
        data: dataDoCampo(post.publicado_em),
        status: post.status,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (cause) {
      setMensagem({ kind: 'error', text: errorText(cause) });
    }
  }

  async function salvar(status: 'rascunho' | 'publicado') {
    if (!editando) return;
    setOcupado(true);
    setMensagem(null);
    const corpo = textoParaBlocos(editando.texto);
    const slug = editando.slug || slugDoTitulo(editando.titulo);
    const dados = {
      titulo: editando.titulo,
      slug,
      tipo: editando.tipo,
      categoria: editando.categoria,
      resumo: editando.resumo,
      corpo,
      capa_midia_id: editando.capa,
      status,
      publicado_em: editando.data || null,
    };
    try {
      const resposta = editando.id
        ? await send<{ post: PostLista }>('PUT', `/admin/site/posts/${editando.id}`, dados)
        : await send<{ post: PostLista }>('POST', '/admin/site/posts', dados);
      setEditando({
        ...editando,
        id: resposta.post.id,
        slug: resposta.post.slug,
        slugManual: true,
        status: resposta.post.status,
        data: dataDoCampo(resposta.post.publicado_em),
      });
      setMensagem({
        kind: 'success',
        text:
          status === 'publicado'
            ? 'Publicado. O post já aparece no blog do site.'
            : editando.status === 'publicado'
              ? 'O post saiu do ar e voltou a ser rascunho.'
              : 'Rascunho salvo. Ele não aparece no site até ser publicado.',
      });
      recarregar();
    } catch (cause) {
      setMensagem({ kind: 'error', text: errorText(cause) });
    } finally {
      setOcupado(false);
    }
  }

  async function apagar() {
    if (!editando?.id) return;
    if (!window.confirm(`Apagar “${editando.titulo}”? Não dá para desfazer.`)) return;
    setOcupado(true);
    try {
      await send('DELETE', `/admin/site/posts/${editando.id}`);
      setEditando(null);
      setMensagem({ kind: 'success', text: 'Post apagado.' });
      recarregar();
    } catch (cause) {
      setMensagem({ kind: 'error', text: errorText(cause) });
    } finally {
      setOcupado(false);
    }
  }

  const mudar = (parcial: Partial<Rascunho>) =>
    setEditando((atual) => (atual ? { ...atual, ...parcial } : atual));
  const blocos = editando ? textoParaBlocos(editando.texto) : [];
  const linkDoPost =
    editando?.id && editando.status === 'publicado' && siteUrl
      ? `${siteUrl.replace(/\/$/, '')}/blog/${editando.slug}`
      : null;

  return (
    <div className="sa-pagina">
      {mensagem ? <Alert kind={mensagem.kind}>{mensagem.text}</Alert> : null}

      {editando ? (
        <Panel
          title={editando.id ? 'Editar post' : 'Novo post'}
          actions={
            <div className="sa-acoes-topo">
              {editando.id ? (
                <Badge tone={editando.status === 'publicado' ? 'ok' : 'warn'}>
                  {editando.status === 'publicado' ? 'publicado' : 'rascunho'}
                </Badge>
              ) : null}
              {linkDoPost ? (
                <a
                  className="ui-btn ui-btn-ghost ui-btn-small"
                  href={linkDoPost}
                  target="_blank"
                  rel="noreferrer"
                >
                  Ver no site ↗
                </a>
              ) : null}
              <button
                type="button"
                className="ui-btn ui-btn-ghost ui-btn-small"
                onClick={() => setEditando(null)}
              >
                Fechar
              </button>
            </div>
          }
        >
          <form
            className="ui-form sa-form"
            onSubmit={(event) => {
              event.preventDefault();
              void salvar('publicado');
            }}
          >
            <div className="sa-grade-2">
              <label>
                Título
                <input
                  required
                  minLength={3}
                  maxLength={160}
                  value={editando.titulo}
                  onChange={(event) =>
                    mudar({
                      titulo: event.target.value,
                      ...(editando.slugManual ? {} : { slug: slugDoTitulo(event.target.value) }),
                    })
                  }
                />
              </label>
              <label>
                Endereço no site
                <input
                  maxLength={80}
                  value={editando.slug}
                  onChange={(event) =>
                    mudar({
                      slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
                      slugManual: true,
                    })
                  }
                />
                <small className="sa-dica">/blog/{editando.slug || '…'}</small>
              </label>
            </div>
            <div className="sa-grade-3">
              <label>
                Tipo
                <select
                  value={editando.tipo}
                  onChange={(event) => mudar({ tipo: event.target.value as TipoPost })}
                >
                  {Object.entries(TIPOS_POST).map(([valor, rotulo]) => (
                    <option key={valor} value={valor}>
                      {rotulo}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Categoria
                <select
                  value={editando.categoria}
                  onChange={(event) => mudar({ categoria: event.target.value as CategoriaSite })}
                >
                  {Object.entries(CATEGORIAS_SITE).map(([valor, rotulo]) => (
                    <option key={valor} value={valor}>
                      {rotulo}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Data de publicação
                <input
                  type="date"
                  value={editando.data}
                  onChange={(event) => mudar({ data: event.target.value })}
                />
                <small className="sa-dica">Vazio: a data de hoje. Data futura: agendado.</small>
              </label>
            </div>
            <label>
              Resumo
              <textarea
                rows={2}
                maxLength={320}
                value={editando.resumo}
                onChange={(event) => mudar({ resumo: event.target.value })}
              />
              <small className="sa-dica">Aparece na lista do blog e no Google.</small>
            </label>
            <SeletorDeFoto
              rotulo="Foto de capa"
              valor={editando.capa}
              onChange={(capa) => mudar({ capa })}
              dica="Opcional. Aparece no topo do post."
            />
            <div className="sa-editor">
              <label>
                Texto
                <textarea
                  rows={18}
                  value={editando.texto}
                  onChange={(event) => mudar({ texto: event.target.value })}
                />
                <small className="sa-dica">
                  Deixe uma linha em branco entre parágrafos. “## ” no começo da linha cria um
                  subtítulo; “- ” cria um item de lista.
                </small>
              </label>
              <div>
                <span className="sa-rotulo">Prévia</span>
                <Previa blocos={blocos} />
              </div>
            </div>
            <div className="ui-form-actions sa-form-acoes">
              <button className="ui-btn" type="submit" disabled={ocupado}>
                {ocupado
                  ? 'Salvando…'
                  : editando.status === 'publicado'
                    ? 'Salvar e manter no ar'
                    : 'Publicar'}
              </button>
              <button
                type="button"
                className="ui-btn ui-btn-ghost"
                disabled={ocupado}
                onClick={() => void salvar('rascunho')}
              >
                {editando.status === 'publicado' ? 'Tirar do ar' : 'Salvar rascunho'}
              </button>
              {editando.id ? (
                <button
                  type="button"
                  className="ui-btn ui-btn-danger"
                  disabled={ocupado}
                  onClick={() => void apagar()}
                >
                  Apagar
                </button>
              ) : null}
            </div>
          </form>
        </Panel>
      ) : null}

      <Panel
        title="Posts"
        actions={
          <div className="sa-acoes-topo">
            <div className="sa-filtro" role="group" aria-label="Filtrar posts">
              {(
                [
                  ['todos', 'Todos'],
                  ['publicado', 'Publicados'],
                  ['rascunho', 'Rascunhos'],
                ] as const
              ).map(([valor, rotulo]) => (
                <button
                  key={valor}
                  type="button"
                  aria-pressed={filtro === valor}
                  className={filtro === valor ? 'is-ativo' : ''}
                  onClick={() => setFiltro(valor)}
                >
                  {rotulo}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="ui-btn ui-btn-small"
              onClick={() => {
                setMensagem(null);
                setEditando({ ...NOVO });
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              Novo post
            </button>
          </div>
        }
      >
        <Resource value={lista}>
          {({ posts }) => {
            const visiveis = posts.filter((post) => filtro === 'todos' || post.status === filtro);
            if (!visiveis.length) {
              return (
                <Empty>
                  {posts.length
                    ? 'Nenhum post neste filtro.'
                    : 'Nenhum post criado aqui ainda. Os artigos que já estão no site continuam no ar; clique em “Novo post” para escrever o próximo.'}
                </Empty>
              );
            }
            return (
              <ul className="sa-lista">
                {visiveis.map((post) => (
                  <li key={post.id}>
                    <div>
                      <strong>{post.titulo}</strong>
                      <small>
                        {[
                          TIPOS_POST[post.tipo] ?? post.tipo,
                          categoriaRotulo(post.categoria),
                          post.status === 'publicado'
                            ? `publicado em ${formatDate(post.publicado_em)}`
                            : `editado em ${formatDate(post.updated_at)}`,
                          `${post.leitura_min} min`,
                        ].join(' · ')}
                      </small>
                    </div>
                    <Badge tone={post.status === 'publicado' ? 'ok' : 'warn'}>
                      {post.status === 'publicado' ? 'publicado' : 'rascunho'}
                    </Badge>
                    <button
                      type="button"
                      className="ui-btn ui-btn-ghost ui-btn-small"
                      onClick={() => void abrir(post.id)}
                    >
                      Editar
                    </button>
                  </li>
                ))}
              </ul>
            );
          }}
        </Resource>
      </Panel>
    </div>
  );
}
