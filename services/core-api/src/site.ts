import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { z } from 'zod';
import {
  CATEGORIAS_SITE,
  LIMITES_SITE,
  blocosValidos,
  leituraEstimada,
  normalizarInicio,
  slugValido,
  type BlocoSite,
} from '@licitecomigo/shared';
import type { RuntimeConfig } from './config.js';
import { ULTIMA_MIGRATION_ESPERADA } from './migrations-esperadas.js';
import { sendDatabaseUnavailable, withPlatform } from './request-context.js';

/**
 * Gestor do site: página inicial, blog e notícias, licitações em destaque, fotos e a Central de
 * Configurações do Painel admin. As rotas `/public/site/...` são lidas pelo site sem sessão e só
 * devolvem o que é público (posts publicados, destaques ainda abertos).
 */

type Deps = { pool: Pool | undefined; config: RuntimeConfig };

/** Até 3 MB por foto (o painel reduz fotos grandes antes de enviar). */
export const LIMITE_FOTO_BYTES = 3 * 1024 * 1024;
/** Destaques na vitrine da página inicial. */
export const LIMITE_DESTAQUES = 12;

const uuid = z.string().uuid();
const idParams = z.object({ id: uuid });

/** Confere o tipo pela assinatura do arquivo (não confia no nome nem no que o navegador diz). */
export function tipoDaImagem(dados: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (dados.length >= 3 && dados[0] === 0xff && dados[1] === 0xd8 && dados[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    dados.length >= 8 &&
    dados[0] === 0x89 &&
    dados[1] === 0x50 &&
    dados[2] === 0x4e &&
    dados[3] === 0x47 &&
    dados[4] === 0x0d &&
    dados[5] === 0x0a &&
    dados[6] === 0x1a &&
    dados[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    dados.length >= 12 &&
    dados.toString('ascii', 0, 4) === 'RIFF' &&
    dados.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

const fotoBody = z.object({
  nome: z.string().trim().min(1).max(160),
  texto_alternativo: z.string().trim().max(240).default(''),
  largura: z.number().int().positive().max(20000).nullable().optional(),
  altura: z.number().int().positive().max(20000).nullable().optional(),
  // base64 de até ~3 MB (4/3 do tamanho, com folga para quebras de linha)
  dados: z
    .string()
    .min(8)
    .max(Math.ceil((LIMITE_FOTO_BYTES * 4) / 3) + 1024),
});

const inicioBody = z.object({ conteudo: z.unknown() });

const postBody = z.object({
  titulo: z.string().trim().min(3).max(LIMITES_SITE.post_titulo),
  slug: z.string().trim().min(1).max(80),
  tipo: z.enum(['artigo', 'noticia']).default('artigo'),
  categoria: z
    .string()
    .refine((valor) => valor in CATEGORIAS_SITE, 'Categoria inválida.')
    .default('atualizacoes'),
  resumo: z.string().trim().max(LIMITES_SITE.post_resumo).default(''),
  corpo: z.array(z.unknown()).max(400).default([]),
  capa_midia_id: uuid.nullable().optional(),
  status: z.enum(['rascunho', 'publicado']).default('rascunho'),
  /** Data de publicação (AAAA-MM-DD). Vazio: mantém a data já gravada ou usa hoje. */
  publicado_em: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
});

const destaqueBody = z.object({ edital_id: uuid });
const ordemBody = z.object({ ids: z.array(uuid).max(LIMITE_DESTAQUES * 2) });

const POST_COLUNAS = `id, slug, tipo, titulo, resumo, categoria, capa_midia_id, status, publicado_em,
  leitura_min, created_at, updated_at`;
const MIDIA_COLUNAS = `id, nome, tipo, tamanho, largura, altura, texto_alternativo, created_at`;
const DESTAQUE_COLUNAS = `id, edital_id, titulo, orgao, uf, municipio_nome, modalidade,
  valor_estimado, data_encerramento, url_origem, ordem`;

/** Leitura pública, sem sessão: as tabelas do site têm leitura aberta (RLS). */
async function lerPublico<T>(pool: Pool, callback: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    return await callback(client);
  } finally {
    client.release();
  }
}

/** Tabela ainda não criada (migration 0047 pendente): o site segue com o conteúdo padrão. */
function semTabela(error: unknown): boolean {
  return (error as { code?: string }).code === '42P01';
}

function migrationPendente(reply: FastifyReply): FastifyReply {
  return reply.code(503).send({
    error: 'migration_pendente',
    message: 'O banco ainda não tem as tabelas do site. Rode as migrations (0047) e tente de novo.',
  });
}

function dataDePublicacao(valor: string | null | undefined, atual: Date | null): Date {
  if (valor) {
    const data = new Date(`${valor}T12:00:00-03:00`);
    if (!Number.isNaN(data.getTime())) return data;
  }
  return atual ?? new Date();
}

export function registerSiteRoutes(app: FastifyInstance, { pool, config }: Deps): void {
  // -------------------------------------------------------------------------------------------
  // Público (lido pelo site, sem sessão)
  // -------------------------------------------------------------------------------------------
  app.get('/public/site/inicio', async (_request, reply) => {
    if (!pool) return sendDatabaseUnavailable(reply);
    try {
      const dados = await lerPublico(pool, async (client) => {
        const linha = (
          await client.query<{ conteudo: unknown; updated_at: Date }>(
            "SELECT conteudo, updated_at FROM site_conteudo WHERE chave = 'inicio'",
          )
        ).rows[0];
        const destaques = (
          await client.query(
            `SELECT ${DESTAQUE_COLUNAS} FROM site_destaques
              WHERE data_encerramento IS NULL OR data_encerramento > now()
              ORDER BY ordem, created_at LIMIT 6`,
          )
        ).rows;
        return { linha, destaques };
      });
      return reply.header('cache-control', 'public, max-age=60').send({
        conteudo: normalizarInicio(dados.linha?.conteudo),
        atualizado_em: dados.linha?.updated_at ?? null,
        destaques: dados.destaques,
      });
    } catch (error) {
      if (!semTabela(error)) throw error;
      return reply.send({ conteudo: normalizarInicio(null), atualizado_em: null, destaques: [] });
    }
  });

  app.get('/public/site/posts', async (_request, reply) => {
    if (!pool) return sendDatabaseUnavailable(reply);
    try {
      const posts = await lerPublico(
        pool,
        async (client) =>
          (
            await client.query(
              `SELECT ${POST_COLUNAS} FROM site_posts
                WHERE status = 'publicado' AND publicado_em <= now()
                ORDER BY publicado_em DESC LIMIT 200`,
            )
          ).rows,
      );
      return reply.header('cache-control', 'public, max-age=60').send({ posts });
    } catch (error) {
      if (!semTabela(error)) throw error;
      return reply.send({ posts: [] });
    }
  });

  app.get('/public/site/posts/:slug', async (request, reply) => {
    if (!pool) return sendDatabaseUnavailable(reply);
    const { slug } = z.object({ slug: z.string().max(80) }).parse(request.params);
    if (!slugValido(slug)) return reply.code(404).send({ error: 'not_found' });
    try {
      const post = await lerPublico(
        pool,
        async (client) =>
          (
            await client.query(
              `SELECT ${POST_COLUNAS}, corpo FROM site_posts
                WHERE slug = $1 AND status = 'publicado' AND publicado_em <= now()`,
              [slug],
            )
          ).rows[0],
      );
      if (!post) return reply.code(404).send({ error: 'not_found' });
      return reply
        .header('cache-control', 'public, max-age=60')
        .send({ post: { ...post, corpo: blocosValidos(post.corpo) } });
    } catch (error) {
      if (!semTabela(error)) throw error;
      return reply.code(404).send({ error: 'not_found' });
    }
  });

  app.get('/public/site/midia/:id', async (request, reply) => {
    if (!pool) return sendDatabaseUnavailable(reply);
    const parsed = idParams.safeParse(request.params);
    if (!parsed.success) return reply.code(404).send({ error: 'not_found' });
    try {
      const foto = await lerPublico(
        pool,
        async (client) =>
          (
            await client.query<{ tipo: string; dados: Buffer }>(
              'SELECT tipo, dados FROM site_midia WHERE id = $1',
              [parsed.data.id],
            )
          ).rows[0],
      );
      if (!foto) return reply.code(404).send({ error: 'not_found' });
      // A foto nunca muda (trocar = enviar outra, com outro endereço): cache longo.
      return reply
        .header('content-type', foto.tipo)
        .header('cache-control', 'public, max-age=31536000, immutable')
        .header('x-content-type-options', 'nosniff')
        .send(foto.dados);
    } catch (error) {
      if (!semTabela(error)) throw error;
      return reply.code(404).send({ error: 'not_found' });
    }
  });

  // -------------------------------------------------------------------------------------------
  // Painel admin (equipe da plataforma)
  // -------------------------------------------------------------------------------------------
  app.register(async (admin) => {
    admin.addHook('preHandler', async (request, reply) => {
      if (request.user.role !== 'plataforma') return reply.code(403).send({ error: 'forbidden' });
      if (!pool) return sendDatabaseUnavailable(reply);
    });
    admin.setErrorHandler((error, _request, reply) => {
      if (semTabela(error)) return migrationPendente(reply);
      if (error instanceof Error && error.message === 'corpo_grande') {
        return reply.code(400).send({
          error: 'corpo_grande',
          message: 'O texto do post está grande demais. Divida em dois posts.',
        });
      }
      if ((error as { code?: string }).code === '23505') {
        return reply.code(409).send({
          error: 'slug_em_uso',
          message: 'Já existe um post com esse endereço. Troque o endereço (slug).',
        });
      }
      throw error;
    });

    // ---- Central de Configurações ----------------------------------------------------------
    admin.get('/admin/configuracoes/situacao', async (request) =>
      withPlatform(pool!, request, 'site.configuracoes.read', async (client) => {
        const contar = async (sql: string): Promise<number | null> => {
          await client.query('SAVEPOINT contagem');
          try {
            const valor = (await client.query<{ n: number }>(sql)).rows[0]?.n ?? 0;
            await client.query('RELEASE SAVEPOINT contagem');
            return valor;
          } catch {
            await client.query('ROLLBACK TO SAVEPOINT contagem');
            return null;
          }
        };
        let aplicada: string | null = null;
        await client.query('SAVEPOINT migracao');
        try {
          aplicada =
            (
              await client.query<{ ultima: string | null }>(
                'SELECT max(filename) AS ultima FROM schema_migrations',
              )
            ).rows[0]?.ultima ?? null;
          await client.query('RELEASE SAVEPOINT migracao');
        } catch {
          await client.query('ROLLBACK TO SAVEPOINT migracao');
        }
        const emailLigado = config.emailProvider === 'smtp' && Boolean(config.smtpHost);
        return {
          enderecos: {
            site: config.siteUrl ?? null,
            painel: config.appUrl ?? null,
            api: config.apiUrl ?? null,
            paineis: Object.fromEntries(
              Object.entries(config.panelUrls).filter(([, url]) => Boolean(url)),
            ),
          },
          email: {
            ligado: emailLigado,
            provedor: config.emailProvider,
            servidor: config.smtpHost ?? null,
            remetente: config.emailFrom ?? null,
          },
          pagamentos: { ligado: config.billingEnabled, provedor: config.paymentProvider },
          cadastro_aberto: config.signupEnabled,
          alertas_automaticos: config.alertEngineEnabled,
          coleta_pncp: {
            ligada: config.pncpSyncEnabled,
            intervalo_minutos: config.pncpSyncIntervalMinutes,
          },
          superadmins: config.superadminEmails.length,
          banco: {
            migration_esperada: ULTIMA_MIGRATION_ESPERADA,
            migration_aplicada: aplicada,
            em_dia: aplicada !== null && aplicada >= ULTIMA_MIGRATION_ESPERADA,
          },
          contagens: {
            planos_ativos: await contar(
              "SELECT count(*)::int AS n FROM planos WHERE ativo AND tipo = 'assinatura'",
            ),
            cupons_ativos: await contar(
              'SELECT count(*)::int AS n FROM cupons WHERE ativo AND (valido_ate IS NULL OR valido_ate > now())',
            ),
            posts_publicados: await contar(
              "SELECT count(*)::int AS n FROM site_posts WHERE status = 'publicado'",
            ),
            rascunhos: await contar(
              "SELECT count(*)::int AS n FROM site_posts WHERE status = 'rascunho'",
            ),
            destaques: await contar(
              'SELECT count(*)::int AS n FROM site_destaques WHERE data_encerramento IS NULL OR data_encerramento > now()',
            ),
            fotos: await contar('SELECT count(*)::int AS n FROM site_midia'),
          },
        };
      }),
    );

    // ---- Página inicial ---------------------------------------------------------------------
    admin.get('/admin/site/inicio', async (request) =>
      withPlatform(pool!, request, 'site.inicio.read', async (client) => {
        const linha = (
          await client.query<{ conteudo: unknown; updated_at: Date }>(
            "SELECT conteudo, updated_at FROM site_conteudo WHERE chave = 'inicio'",
          )
        ).rows[0];
        return {
          conteudo: normalizarInicio(linha?.conteudo),
          atualizado_em: linha?.updated_at ?? null,
        };
      }),
    );

    admin.put('/admin/site/inicio', async (request) => {
      const { conteudo } = inicioBody.parse(request.body);
      const normalizado = normalizarInicio(conteudo);
      return withPlatform(
        pool!,
        request,
        'site.inicio.saved',
        async (client) => {
          const linha = (
            await client.query<{ updated_at: Date }>(
              `INSERT INTO site_conteudo (chave, conteudo, atualizado_por, updated_at)
               VALUES ('inicio', $1::jsonb, $2, now())
               ON CONFLICT (chave) DO UPDATE SET conteudo = EXCLUDED.conteudo,
                 atualizado_por = EXCLUDED.atualizado_por, updated_at = now()
               RETURNING updated_at`,
              [JSON.stringify(normalizado), request.user.sub],
            )
          ).rows[0];
          return { conteudo: normalizado, atualizado_em: linha?.updated_at ?? null };
        },
        { secoes: Object.keys(normalizado) },
      );
    });

    // ---- Blog e notícias --------------------------------------------------------------------
    admin.get('/admin/site/posts', async (request) =>
      withPlatform(pool!, request, 'site.posts.read', async (client) => ({
        posts: (
          await client.query(
            `SELECT ${POST_COLUNAS} FROM site_posts
              ORDER BY (status = 'rascunho') DESC, COALESCE(publicado_em, updated_at) DESC`,
          )
        ).rows,
      })),
    );

    admin.get('/admin/site/posts/:id', async (request, reply) => {
      const { id } = idParams.parse(request.params);
      const post = await withPlatform(
        pool!,
        request,
        'site.post.read',
        async (client) =>
          (await client.query(`SELECT ${POST_COLUNAS}, corpo FROM site_posts WHERE id = $1`, [id]))
            .rows[0],
      );
      if (!post) return reply.code(404).send({ error: 'not_found' });
      return { post: { ...post, corpo: blocosValidos(post.corpo) } };
    });

    const salvarPost = async (
      client: PoolClient,
      body: z.infer<typeof postBody>,
      autor: string,
      id: string | null,
    ) => {
      const corpo: BlocoSite[] = blocosValidos(body.corpo);
      if (JSON.stringify(corpo).length > LIMITES_SITE.post_corpo) {
        throw new Error('corpo_grande');
      }
      const atual = id
        ? (
            await client.query<{ publicado_em: Date | null }>(
              'SELECT publicado_em FROM site_posts WHERE id = $1',
              [id],
            )
          ).rows[0]
        : undefined;
      if (id && !atual) return null;
      const publicadoEm =
        body.status === 'publicado'
          ? dataDePublicacao(body.publicado_em, atual?.publicado_em ?? null)
          : body.publicado_em
            ? dataDePublicacao(body.publicado_em, null)
            : (atual?.publicado_em ?? null);
      const valores = [
        body.slug,
        body.tipo,
        body.titulo,
        body.resumo,
        body.categoria,
        JSON.stringify(corpo),
        body.capa_midia_id ?? null,
        body.status,
        publicadoEm,
        leituraEstimada(corpo),
      ];
      const linha = id
        ? await client.query(
            `UPDATE site_posts SET slug = $1, tipo = $2, titulo = $3, resumo = $4, categoria = $5,
               corpo = $6::jsonb, capa_midia_id = $7, status = $8, publicado_em = $9,
               leitura_min = $10, updated_at = now()
             WHERE id = $11 RETURNING ${POST_COLUNAS}`,
            [...valores, id],
          )
        : await client.query(
            `INSERT INTO site_posts (slug, tipo, titulo, resumo, categoria, corpo, capa_midia_id,
               status, publicado_em, leitura_min, criado_por)
             VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11)
             RETURNING ${POST_COLUNAS}`,
            [...valores, autor],
          );
      return linha.rows[0] ?? null;
    };

    const validarPost = (body: z.infer<typeof postBody>, reply: FastifyReply): boolean => {
      if (!slugValido(body.slug)) {
        reply.code(400).send({
          error: 'slug_invalido',
          message: 'Endereço inválido: use só letras minúsculas, números e hífens.',
        });
        return false;
      }
      if (body.status === 'publicado' && blocosValidos(body.corpo).length === 0) {
        reply.code(400).send({
          error: 'corpo_vazio',
          message: 'Escreva o texto do post antes de publicar.',
        });
        return false;
      }
      return true;
    };

    admin.post('/admin/site/posts', async (request, reply) => {
      const body = postBody.parse(request.body);
      if (!validarPost(body, reply)) return reply;
      const post = await withPlatform(
        pool!,
        request,
        'site.post.created',
        (client) => salvarPost(client, body, request.user.sub, null),
        { slug: body.slug, status: body.status },
      );
      return reply.code(201).send({ post });
    });

    admin.put('/admin/site/posts/:id', async (request, reply) => {
      const { id } = idParams.parse(request.params);
      const body = postBody.parse(request.body);
      if (!validarPost(body, reply)) return reply;
      const post = await withPlatform(
        pool!,
        request,
        'site.post.saved',
        (client) => salvarPost(client, body, request.user.sub, id),
        { id, slug: body.slug, status: body.status },
      );
      if (!post) return reply.code(404).send({ error: 'not_found' });
      return { post };
    });

    admin.delete('/admin/site/posts/:id', async (request, reply) => {
      const { id } = idParams.parse(request.params);
      const apagado = await withPlatform(
        pool!,
        request,
        'site.post.deleted',
        async (client) =>
          (await client.query('DELETE FROM site_posts WHERE id = $1', [id])).rowCount ?? 0,
        { id },
      );
      if (!apagado) return reply.code(404).send({ error: 'not_found' });
      return { ok: true };
    });

    // ---- Licitações em destaque -------------------------------------------------------------
    admin.get('/admin/site/destaques', async (request) =>
      withPlatform(pool!, request, 'site.destaques.read', async (client) => ({
        destaques: (
          await client.query(
            `SELECT ${DESTAQUE_COLUNAS},
                    (data_encerramento IS NOT NULL AND data_encerramento <= now()) AS encerrado
               FROM site_destaques ORDER BY ordem, created_at`,
          )
        ).rows,
      })),
    );

    admin.post('/admin/site/destaques', async (request, reply) => {
      const { edital_id } = destaqueBody.parse(request.body);
      const resultado = await withPlatform(
        pool!,
        request,
        'site.destaque.added',
        async (client) => {
          const total =
            (
              await client.query<{ n: number }>(
                'SELECT count(*)::int AS n FROM site_destaques WHERE edital_id <> $1',
                [edital_id],
              )
            ).rows[0]?.n ?? 0;
          if (total >= LIMITE_DESTAQUES) return 'cheio' as const;
          // Mesmo alcance da busca: editais da conta mais o catálogo coletado pela plataforma.
          const edital = (
            await client.query<{
              titulo: string | null;
              orgao: string | null;
              uf: string | null;
              municipio_nome: string | null;
              modalidade: string | null;
              valor_estimado: string | null;
              encerramento: Date | null;
              url_origem: string | null;
            }>(
              `SELECT titulo, orgao, uf, municipio_nome, modalidade, valor_estimado,
                      COALESCE(data_encerramento_proposta, data_encerramento_propostas) AS encerramento,
                      url_origem
                 FROM editais
                WHERE id = $1
                  AND tenant_id IN (SELECT current_setting('app.tenant_id')::uuid
                                    UNION SELECT id FROM plataforma_tenants)`,
              [edital_id],
            )
          ).rows[0];
          if (!edital) return 'sem_edital' as const;
          const ordem =
            (
              await client.query<{ n: number }>(
                'SELECT COALESCE(max(ordem), 0)::int + 10 AS n FROM site_destaques',
              )
            ).rows[0]?.n ?? 10;
          await client.query(
            `INSERT INTO site_destaques (edital_id, ordem, titulo, orgao, uf, municipio_nome,
               modalidade, valor_estimado, data_encerramento, url_origem, criado_por)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
             ON CONFLICT (edital_id) DO UPDATE SET titulo = EXCLUDED.titulo,
               orgao = EXCLUDED.orgao, uf = EXCLUDED.uf, municipio_nome = EXCLUDED.municipio_nome,
               modalidade = EXCLUDED.modalidade, valor_estimado = EXCLUDED.valor_estimado,
               data_encerramento = EXCLUDED.data_encerramento, url_origem = EXCLUDED.url_origem`,
            [
              edital_id,
              ordem,
              (edital.titulo ?? 'Edital sem título').slice(0, 400),
              edital.orgao,
              edital.uf,
              edital.municipio_nome,
              edital.modalidade,
              edital.valor_estimado,
              edital.encerramento,
              edital.url_origem,
              request.user.sub,
            ],
          );
          return 'ok' as const;
        },
        { edital_id },
      );
      if (resultado === 'cheio') {
        return reply.code(409).send({
          error: 'vitrine_cheia',
          message: `A vitrine aceita até ${LIMITE_DESTAQUES} editais. Tire um antes de incluir outro.`,
        });
      }
      if (resultado === 'sem_edital') return reply.code(404).send({ error: 'not_found' });
      return reply.code(201).send({ ok: true });
    });

    admin.put('/admin/site/destaques/ordem', async (request) => {
      const { ids } = ordemBody.parse(request.body);
      await withPlatform(
        pool!,
        request,
        'site.destaques.ordered',
        async (client) => {
          for (const [indice, id] of ids.entries()) {
            await client.query('UPDATE site_destaques SET ordem = $1 WHERE id = $2', [
              (indice + 1) * 10,
              id,
            ]);
          }
        },
        { total: ids.length },
      );
      return { ok: true };
    });

    admin.delete('/admin/site/destaques/:id', async (request, reply) => {
      const { id } = idParams.parse(request.params);
      const apagado = await withPlatform(
        pool!,
        request,
        'site.destaque.removed',
        async (client) =>
          (await client.query('DELETE FROM site_destaques WHERE id = $1', [id])).rowCount ?? 0,
        { id },
      );
      if (!apagado) return reply.code(404).send({ error: 'not_found' });
      return { ok: true };
    });

    // ---- Fotos ------------------------------------------------------------------------------
    admin.get('/admin/site/midia', async (request) =>
      withPlatform(pool!, request, 'site.midia.read', async (client) => ({
        fotos: (
          await client.query(
            `SELECT ${MIDIA_COLUNAS} FROM site_midia ORDER BY created_at DESC LIMIT 500`,
          )
        ).rows,
      })),
    );

    admin.post(
      '/admin/site/midia',
      // A foto chega em base64 dentro do JSON: até 3 MB de foto, ~4 MB de texto.
      { bodyLimit: 6 * 1024 * 1024 },
      async (request, reply) => {
        const body = fotoBody.parse(request.body);
        const limpo = body.dados.replace(/\s+/g, '');
        if (!/^[A-Za-z0-9+/]+={0,2}$/.test(limpo)) {
          return reply
            .code(400)
            .send({ error: 'foto_invalida', message: 'O arquivo não é uma foto válida.' });
        }
        const dados = Buffer.from(limpo, 'base64');
        if (dados.length === 0 || dados.length > LIMITE_FOTO_BYTES) {
          return reply.code(400).send({
            error: 'foto_grande',
            message: 'A foto passa de 3 MB. Use uma foto menor.',
          });
        }
        const tipo = tipoDaImagem(dados);
        if (!tipo) {
          return reply.code(400).send({
            error: 'foto_invalida',
            message: 'Envie uma foto em JPG, PNG ou WebP.',
          });
        }
        const foto = await withPlatform(
          pool!,
          request,
          'site.midia.uploaded',
          async (client) =>
            (
              await client.query(
                `INSERT INTO site_midia (nome, tipo, tamanho, largura, altura, texto_alternativo,
                   dados, criado_por)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING ${MIDIA_COLUNAS}`,
                [
                  body.nome,
                  tipo,
                  dados.length,
                  body.largura ?? null,
                  body.altura ?? null,
                  body.texto_alternativo,
                  dados,
                  request.user.sub,
                ],
              )
            ).rows[0],
          { nome: body.nome, tamanho: dados.length },
        );
        return reply.code(201).send({ foto });
      },
    );

    admin.delete('/admin/site/midia/:id', async (request, reply) => {
      const { id } = idParams.parse(request.params);
      const apagado = await withPlatform(
        pool!,
        request,
        'site.midia.deleted',
        async (client) =>
          (await client.query('DELETE FROM site_midia WHERE id = $1', [id])).rowCount ?? 0,
        { id },
      );
      if (!apagado) return reply.code(404).send({ error: 'not_found' });
      return { ok: true };
    });
  });
}
