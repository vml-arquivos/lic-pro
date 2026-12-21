'use client';

import Link from 'next/link';
import { Icon } from '../../components/Icon';
import { Panel, Resource, useResource } from '../../components/ui';

type Situacao = {
  enderecos: {
    site: string | null;
    painel: string | null;
    api: string | null;
    paineis: Record<string, string>;
  };
  email: { ligado: boolean; provedor: string; servidor: string | null; remetente: string | null };
  pagamentos: { ligado: boolean; provedor: string };
  cadastro_aberto: boolean;
  alertas_automaticos: boolean;
  coleta_pncp: { ligada: boolean; intervalo_minutos: number };
  superadmins: number;
  banco: { migration_esperada: string; migration_aplicada: string | null; em_dia: boolean };
  contagens: Record<
    'planos_ativos' | 'cupons_ativos' | 'posts_publicados' | 'rascunhos' | 'destaques' | 'fotos',
    number | null
  >;
};

type Atalho = {
  href: string;
  titulo: string;
  texto: string;
  icone: Parameters<typeof Icon>[0]['name'];
  numero?: (s: Situacao) => string | null;
};

const n = (valor: number | null | undefined, um: string, varios: string): string | null =>
  valor === null || valor === undefined ? null : `${valor} ${valor === 1 ? um : varios}`;

const GRUPOS: { titulo: string; texto: string; atalhos: Atalho[] }[] = [
  {
    titulo: 'Site e conteúdo',
    texto: 'O que os visitantes veem no site: textos, fotos, blog, notícias e editais em destaque.',
    atalhos: [
      {
        href: '/admin/site/inicio',
        titulo: 'Página inicial do site',
        texto: 'Títulos, textos, foto principal, aviso no topo, vitrine, pacotes e perguntas.',
        icone: 'globe',
      },
      {
        href: '/admin/site/blog',
        titulo: 'Blog e notícias',
        texto: 'Criar, editar, publicar e tirar do ar artigos e notícias.',
        icone: 'pen',
        numero: (s) =>
          [
            n(s.contagens.posts_publicados, 'publicado', 'publicados'),
            n(s.contagens.rascunhos, 'rascunho', 'rascunhos'),
          ]
            .filter(Boolean)
            .join(' · ') || null,
      },
      {
        href: '/admin/site/destaques',
        titulo: 'Licitações em destaque',
        texto: 'Editais reais mostrados na página inicial como vitrine.',
        icone: 'target',
        numero: (s) => n(s.contagens.destaques, 'no ar', 'no ar'),
      },
      {
        href: '/admin/site/fotos',
        titulo: 'Fotos do site',
        texto: 'Biblioteca de fotos para a página inicial e o blog.',
        icone: 'file',
        numero: (s) => n(s.contagens.fotos, 'foto', 'fotos'),
      },
    ],
  },
  {
    titulo: 'Vendas e preços',
    texto: 'Pacotes, preços, descontos e o dinheiro que entra.',
    atalhos: [
      {
        href: '/admin/planos',
        titulo: 'Planos e preços',
        texto:
          'Pacotes, valores, benefícios e teste grátis. A vitrine de preços do site vem daqui.',
        icone: 'clipboard',
        numero: (s) => n(s.contagens.planos_ativos, 'plano ativo', 'planos ativos'),
      },
      {
        href: '/admin/cupons',
        titulo: 'Cupons',
        texto: 'Descontos para campanhas e parceiros.',
        icone: 'award',
        numero: (s) => n(s.contagens.cupons_ativos, 'cupom ativo', 'cupons ativos'),
      },
      {
        href: '/admin/financeiro',
        titulo: 'Financeiro',
        texto: 'Receita, cobranças e pagamentos.',
        icone: 'chart',
      },
    ],
  },
  {
    titulo: 'Equipe e dados',
    texto: 'Quem acessa o sistema e de onde vêm os editais.',
    atalhos: [
      {
        href: '/admin/equipe',
        titulo: 'Equipe administrativa',
        texto: 'Pessoas da equipe e o que cada uma pode abrir.',
        icone: 'shield',
      },
      {
        href: '/admin/fontes',
        titulo: 'Fontes de dados',
        texto: 'Coleta de editais do PNCP e integrações.',
        icone: 'sync',
      },
      {
        href: '/admin/auditoria',
        titulo: 'Auditoria',
        texto: 'Registro do que foi feito e por quem.',
        icone: 'list',
      },
    ],
  },
];

function Estado({ ligado, sim, nao }: Readonly<{ ligado: boolean; sim: string; nao: string }>) {
  return (
    <span className={`cf-estado ${ligado ? 'cf-estado-ok' : 'cf-estado-off'}`}>
      <span aria-hidden="true" />
      {ligado ? sim : nao}
    </span>
  );
}

function Linha({ titulo, children }: Readonly<{ titulo: string; children: React.ReactNode }>) {
  return (
    <div>
      <dt>{titulo}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function CentralConfiguracoes() {
  const [situacao] = useResource<Situacao>('/admin/configuracoes/situacao');

  return (
    <div className="cf-central">
      <Resource value={situacao}>
        {(s) => (
          <>
            <Panel title="Situação do sistema">
              <dl className="cf-linhas">
                <Linha titulo="Site">
                  {s.enderecos.site ? (
                    <a href={s.enderecos.site} target="_blank" rel="noreferrer">
                      {s.enderecos.site.replace(/^https?:\/\//, '')} ↗
                    </a>
                  ) : (
                    <Estado ligado={false} sim="" nao="Endereço não configurado (SITE_URL)" />
                  )}
                </Linha>
                <Linha titulo="Venda pelo site">
                  <Estado
                    ligado={s.pagamentos.ligado}
                    sim={`Ligada (${s.pagamentos.provedor === 'mercadopago' ? 'Mercado Pago' : 'Asaas'})`}
                    nao="Desligada: faltam as chaves do meio de pagamento"
                  />
                </Linha>
                <Linha titulo="E-mails do sistema">
                  <Estado
                    ligado={s.email.ligado}
                    sim="Ligados"
                    nao="Desligados: faltam as variáveis SMTP"
                  />
                  {s.email.remetente ? <small>Remetente: {s.email.remetente}</small> : null}
                </Linha>
                <Linha titulo="Cadastro de empresas">
                  <Estado
                    ligado={s.cadastro_aberto}
                    sim="Aberto (teste grátis no site)"
                    nao="Fechado: o site mostra o formulário de contato"
                  />
                </Linha>
                <Linha titulo="Coleta do PNCP">
                  <Estado
                    ligado={s.coleta_pncp.ligada}
                    sim={`Automática, a cada ${s.coleta_pncp.intervalo_minutos} min`}
                    nao="Desligada"
                  />
                </Linha>
                <Linha titulo="Alertas por e-mail">
                  <Estado ligado={s.alertas_automaticos} sim="Automáticos" nao="Desligados" />
                </Linha>
                <Linha titulo="Banco de dados">
                  <Estado
                    ligado={s.banco.em_dia}
                    sim="Em dia"
                    nao={`Atrasado: falta rodar as migrations até ${s.banco.migration_esperada}`}
                  />
                  {s.banco.migration_aplicada ? (
                    <small>Última aplicada: {s.banco.migration_aplicada}</small>
                  ) : null}
                </Linha>
              </dl>
              <p className="sa-dica">
                Chaves, senhas e endereços ficam nas variáveis do servidor (Coolify), por segurança.
                Aqui você confere se estão ligados.
              </p>
            </Panel>

            {GRUPOS.map((grupo) => (
              <section key={grupo.titulo} className="cf-grupo">
                <header>
                  <h2>{grupo.titulo}</h2>
                  <p>{grupo.texto}</p>
                </header>
                <div className="cf-atalhos">
                  {grupo.atalhos.map((atalho) => {
                    const numero = atalho.numero?.(s) ?? null;
                    return (
                      <Link key={atalho.href} href={atalho.href} className="cf-atalho">
                        <span className="cf-atalho-icone" aria-hidden="true">
                          <Icon name={atalho.icone} size={18} />
                        </span>
                        <span className="cf-atalho-texto">
                          <strong>{atalho.titulo}</strong>
                          <small>{atalho.texto}</small>
                          {numero ? <em>{numero}</em> : null}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </section>
            ))}
          </>
        )}
      </Resource>
    </div>
  );
}
