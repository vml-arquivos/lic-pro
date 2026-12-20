'use client';

import { useState } from 'react';
import { NICHE_CATALOG } from '@licitecomigo/shared';
import { Alert, Badge, Empty, Panel, Resource, formatDate, useResource } from '../../components/ui';
import { InvitationsPanel } from '../_components/InvitationsPanel';
import './empresas.css';
import { InviteForm } from '../_components/InviteForm';
import {
  ResetLinkBox,
  UserRowActions,
  lastAccessText,
  type ResetLink,
} from '../_components/UserActions';

type Company = {
  tenant_id: string;
  nome: string;
  created_at: string;
  usuario_id: string | null;
  responsavel: string | null;
  email: string | null;
  ativo: boolean | null;
  onboarding_concluido: boolean | null;
  nicho_preferencias: string[] | null;
  razao_social: string | null;
  cnpj: string | null;
  buscas_ativas: number;
  oportunidades: number;
  ultimo_acesso: string | null;
  plano: string | null;
  plano_status: string | null;
};

const nicheLabel = (code: string) => NICHE_CATALOG.find((n) => n.code === code)?.label ?? code;

export function CompaniesAdmin() {
  const [companies, reload] = useResource<{ data: Company[] }>('/platform/companies');
  const [error, setError] = useState('');
  const [link, setLink] = useState<ResetLink | null>(null);
  const [invitesKey, setInvitesKey] = useState(0);
  return (
    <>
      <Panel title="Convidar empresa">
        <InviteForm
          kind="empresa"
          onCreated={() => {
            reload();
            setInvitesKey((key) => key + 1);
          }}
        />
      </Panel>
      <Panel title="Empresas cadastradas">
        {error ? <Alert kind="error">{error}</Alert> : null}
        {link ? <ResetLinkBox link={link} onClose={() => setLink(null)} /> : null}
        <Resource value={companies}>
          {({ data }) =>
            data.length ? (
              <ul className="ce-lista" aria-label="Empresas clientes">
                {data.map((company) => (
                  <li key={company.tenant_id} className="ce-card">
                    <div className="ce-topo">
                      <div className="ce-nome">
                        <strong>{company.razao_social ?? company.nome}</strong>
                        <small>
                          {company.cnpj ?? 'CNPJ não informado'} · Cliente desde{' '}
                          {formatDate(company.created_at)}
                        </small>
                      </div>
                      <div className="ce-selos">
                        <Badge>{company.ativo === false ? 'Inativo' : 'Ativo'}</Badge>
                        <span className="ce-plano">
                          {company.plano ?? 'Sem plano'}
                          {company.plano_status ? ` · ${company.plano_status}` : ''}
                        </span>
                      </div>
                    </div>
                    <dl className="ce-dados">
                      <div>
                        <dt>Responsável</dt>
                        <dd>
                          {company.responsavel ?? '—'}
                          {company.email ? <small>{company.email}</small> : null}
                        </dd>
                      </div>
                      <div>
                        <dt>O que procura</dt>
                        <dd>
                          {company.nicho_preferencias?.length
                            ? company.nicho_preferencias.map(nicheLabel).join(', ')
                            : company.onboarding_concluido === false
                              ? 'Ainda não definiu'
                              : '—'}
                        </dd>
                      </div>
                      <div>
                        <dt>Último acesso</dt>
                        <dd>
                          {lastAccessText(company.ultimo_acesso)}
                          <small>
                            {company.buscas_ativas} busca(s) salva(s) · {company.oportunidades}{' '}
                            oportunidade(s)
                          </small>
                        </dd>
                      </div>
                    </dl>
                    {company.usuario_id ? (
                      <div className="ce-acoes">
                        <UserRowActions
                          emLinha
                          userId={company.usuario_id}
                          ativo={company.ativo !== false}
                          onGenerated={setLink}
                          onChanged={reload}
                          onError={setError}
                        />
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Nenhuma empresa cadastrada ainda. Gere o primeiro convite acima.</Empty>
            )
          }
        </Resource>
      </Panel>
      <InvitationsPanel tipos={['empresa']} refreshKey={invitesKey} />
    </>
  );
}
