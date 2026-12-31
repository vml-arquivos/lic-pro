'use client';

import Link from 'next/link';
import { McpIntegracao } from './McpIntegracao';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  AREA_LABELS,
  NICHE_CATALOG,
  PASSWORD_HINT,
  PASSWORD_MIN_LENGTH,
  PASSWORD_WEAK_MESSAGE,
  flatMenu,
  type Area,
} from '@licitecomigo/shared';

type Account = {
  id: string;
  email: string;
  nome: string;
  papel: string;
  area?: Area;
  nivel_diagnostico: 'sem_diagnostico' | 'iniciante' | 'em_evolucao' | 'pronto_para_operar';
  perfil_jornada: 'iniciante' | 'mentorado' | 'profissional';
  onboarding_concluido: boolean;
  nicho_preferencias: string[] | null;
  email_verificado_em?: string | null;
  empresa_id?: string | null;
  created_at?: string;
};

type ProfileForm = {
  nome: string;
  nivel_diagnostico: Account['nivel_diagnostico'];
  perfil_jornada: Account['perfil_jornada'];
};

const journeyOptions = [
  { value: 'iniciante', label: 'Iniciante — explicações simples' },
  { value: 'mentorado', label: 'Mentorado — estudo com acompanhamento' },
  { value: 'profissional', label: 'Avançado — visão direta e densa' },
] as const;

/** Mesma regra do servidor: cada área só pode escolher modos coerentes com ela. */
const journeyByArea: Record<Area, readonly string[]> = {
  administracao: ['iniciante', 'mentorado', 'profissional'],
  curso: ['iniciante', 'mentorado', 'profissional'],
  empresa: ['iniciante', 'profissional'],
  aluno: ['iniciante', 'mentorado'],
  mentor: ['iniciante', 'mentorado', 'profissional'],
  colaborador: ['iniciante', 'profissional'],
};

const panelDescriptions: Record<string, string> = {
  '/admin': 'Indicadores da operação, clientes e coleta.',
  '/leads': 'Empresas interessadas, captadas pelo site.',
  '/admin/empresas': 'Convidar e acompanhar empresas clientes.',
  '/gestao': 'Indicadores do curso: alunos, mentores, vendas e leads.',
  '/gestao/leads': 'Interessados no curso, captados pelo site.',
  '/gestao/financeiro': 'Receita e vendas do curso.',
  '/gestao/cupons': 'Descontos do curso.',
  '/gestao/planos': 'Preço e conteúdo do curso.',
  '/gestao/alunos': 'Matrículas, turmas e convites do curso.',
  '/gestao/mentores': 'Mentores e seus alunos.',
  '/gestao/materiais': 'Biblioteca de materiais do aluno.',
  '/mentor/encontros': 'Encontros ao vivo do curso.',
  '/admin/colaboradores': 'Equipe da operação e nichos liberados.',
  '/admin/equipe': 'Administradores do sistema.',
  '/admin/fontes': 'Situação da coleta de editais.',
  '/admin/auditoria': 'Registro das ações administrativas.',
  '/painel': 'Resumo da sua área.',
  '/radar': 'Busque e filtre licitações.',
  '/buscas-salvas': 'Consultas salvas e regras de alerta.',
  '/alertas': 'Avisos dentro do seu escopo.',
  '/oportunidades': 'Editais que você colocou no pipeline.',
  '/pregoes': 'Publicações capturadas com fonte oficial.',
  '/empresas': 'CNPJs e dados da empresa.',
  '/academia': 'Trilhas e aulas.',
  '/mentor': 'Alunos acompanhados e progresso.',
  '/ana': 'Tire dúvidas com o Hexa.',
};

const diagnosisOptions = [
  { value: 'sem_diagnostico', label: 'Ainda não informado' },
  { value: 'iniciante', label: 'Iniciante' },
  { value: 'em_evolucao', label: 'Em evolução' },
  { value: 'pronto_para_operar', label: 'Pronto para operar' },
] as const;

function roleLabel(role: string) {
  return (
    {
      plataforma: 'Equipe LicitAI Pro',
      admin: 'Empresa',
      operador: 'Empresa',
      colaborador: 'Colaborador',
      mentor: 'Mentor',
      aluno: 'Aluno',
    }[role] ?? role
  );
}

function errorMessage(code: string) {
  return (
    {
      current_password_invalid: 'A senha atual não confere.',
      password_must_change: 'A nova senha precisa ser diferente da senha atual.',
      weak_password: PASSWORD_WEAK_MESSAGE,
      validation_error: 'Confira os campos informados.',
    }[code] ?? 'Não foi possível concluir esta ação agora.'
  );
}

async function responseCode(response: Response) {
  const payload = (await response.json().catch(() => ({}))) as { error?: string };
  return payload.error ?? `http_${response.status}`;
}

export function AccountSettings() {
  const router = useRouter();
  const [account, setAccount] = useState<Account | null>(null);
  const [sessionStatus, setSessionStatus] = useState<'loading' | 'ready' | 'denied' | 'error'>(
    'loading',
  );
  const [profileForm, setProfileForm] = useState<ProfileForm | null>(null);
  const [niches, setNiches] = useState<string[]>(['', '', '']);
  const [profileMessage, setProfileMessage] = useState('');
  const [profileError, setProfileError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/core/me', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (response.status === 401 || response.status === 403) {
          setSessionStatus('denied');
          return null;
        }
        if (!response.ok) throw new Error('account_unavailable');
        return (await response.json()) as Account;
      })
      .then((current) => {
        if (!current || controller.signal.aborted) return;
        setAccount(current);
        setProfileForm({
          nome: current.nome,
          nivel_diagnostico: current.nivel_diagnostico,
          perfil_jornada: current.perfil_jornada,
        });
        const preferred = current.nicho_preferencias ?? [];
        setNiches([preferred[0] ?? '', preferred[1] ?? '', preferred[2] ?? '']);
        setSessionStatus('ready');
      })
      .catch(() => {
        if (!controller.signal.aborted) setSessionStatus('error');
      });
    return () => controller.abort();
  }, []);

  const panels = useMemo(() => {
    if (!account?.area) return [];
    return flatMenu(account.area)
      .filter((item) => item.href !== '/conta')
      .map((item) => ({
        label: item.label,
        description: panelDescriptions[item.href] ?? '',
        href: item.href,
      }));
  }, [account]);

  function updateNiche(index: number, value: string) {
    setNiches((current) => current.map((item, itemIndex) => (itemIndex === index ? value : item)));
  }

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profileForm) return;
    const selected = niches.filter(Boolean);
    setProfileMessage('');
    setProfileError('');
    const nichosTravados = account?.papel === 'colaborador';
    if (
      !nichosTravados &&
      (selected.length < 1 || selected.length > 3 || new Set(selected).size !== selected.length)
    ) {
      setProfileError(
        'Escolha de um a três nichos diferentes para o escopo do Alerta de Licitações.',
      );
      return;
    }
    setSavingProfile(true);
    try {
      const response = await fetch('/api/core/me', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(nichosTravados ? profileForm : { ...profileForm, nichos: selected }),
      });
      if (!response.ok) {
        setProfileError(errorMessage(await responseCode(response)));
        return;
      }
      const updated = (await response.json()) as Partial<Account>;
      setAccount((current) =>
        current
          ? { ...current, ...updated, ...(nichosTravados ? {} : { nicho_preferencias: selected }) }
          : current,
      );
      if (!nichosTravados) setNiches([selected[0] ?? '', selected[1] ?? '', selected[2] ?? '']);
      setProfileMessage('Dados do perfil atualizados.');
    } catch {
      setProfileError('Não foi possível salvar os dados agora.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function changePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordMessage('');
    setPasswordError('');
    setSavingPassword(true);
    try {
      const response = await fetch('/api/core/auth/password-change', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
      });
      if (!response.ok) {
        setPasswordError(errorMessage(await responseCode(response)));
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setPasswordMessage('Senha alterada com sucesso.');
    } catch {
      setPasswordError('Não foi possível alterar a senha agora.');
    } finally {
      setSavingPassword(false);
    }
  }

  async function logout() {
    setLoggingOut(true);
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    router.push('/login');
    router.refresh();
  }

  if (sessionStatus === 'loading') {
    return (
      <main className="account-page">
        <p className="notice">Validando sua conta…</p>
      </main>
    );
  }

  if (sessionStatus === 'denied') {
    return (
      <main className="account-page">
        <section className="access-denied" role="alert">
          <p className="eyebrow">Minha conta</p>
          <h1>Entre na sua conta</h1>
          <p>
            Perfil, empresas, segurança e painéis ficam disponíveis somente para a conta
            autenticada.
          </p>
          <Link className="button-primary" href="/login">
            Entrar
          </Link>
        </section>
      </main>
    );
  }

  if (sessionStatus === 'error' || !account || !profileForm) {
    return (
      <main className="account-page">
        <section className="account-card" role="alert">
          <p className="eyebrow">Minha conta</p>
          <h1>Não foi possível carregar seus dados.</h1>
          <p>Tente atualizar a página. Nenhum dado local foi usado para preencher este espaço.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="account-page">
      <div className="account-heading">
        <div>
          <p className="eyebrow">Minha conta</p>
          <h1>Seus dados e acessos</h1>
          <p>Atualize seu perfil, proteja sua conta e encontre cada painel autorizado.</p>
        </div>
        <button
          className="button-secondary"
          type="button"
          onClick={() => void logout()}
          disabled={loggingOut}
        >
          {loggingOut ? 'Saindo…' : 'Sair da conta'}
        </button>
      </div>

      <section className="account-status-bar" aria-label="Status da conta">
        <span>
          <strong>{account.area ? AREA_LABELS[account.area] : roleLabel(account.papel)}</strong> ·{' '}
          {account.email}
        </span>
        <span
          className={account.email_verificado_em ? 'account-status-ok' : 'account-status-warning'}
        >
          {account.email_verificado_em ? 'E-mail verificado' : 'E-mail ainda não verificado'}
        </span>
      </section>

      <div className="account-grid">
        <section className="account-card">
          <div className="account-card-heading">
            <div>
              <p className="eyebrow">Perfil</p>
              <h2>Dados da conta</h2>
            </div>
            <span className="account-readonly">E-mail não editável</span>
          </div>
          <form className="account-form" onSubmit={(event) => void saveProfile(event)}>
            <label>
              Nome completo
              <input
                value={profileForm.nome}
                onChange={(event) => setProfileForm({ ...profileForm, nome: event.target.value })}
                autoComplete="name"
                required
              />
            </label>
            <label>
              E-mail de acesso
              <input value={account.email} readOnly disabled autoComplete="email" />
            </label>
            <div className="account-form-grid">
              <label>
                Modo de uso
                <select
                  value={profileForm.perfil_jornada}
                  onChange={(event) =>
                    setProfileForm({
                      ...profileForm,
                      perfil_jornada: event.target.value as ProfileForm['perfil_jornada'],
                    })
                  }
                >
                  {journeyOptions
                    .filter((option) =>
                      journeyByArea[account.area ?? 'empresa'].includes(option.value),
                    )
                    .map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Nível atual
                <select
                  value={profileForm.nivel_diagnostico}
                  onChange={(event) =>
                    setProfileForm({
                      ...profileForm,
                      nivel_diagnostico: event.target.value as ProfileForm['nivel_diagnostico'],
                    })
                  }
                >
                  {diagnosisOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {account?.papel === 'colaborador' ? (
              <fieldset className="account-fieldset">
                <legend>Nichos do Alerta de Licitações</legend>
                <p className="form-hint">Os nichos da sua conta são definidos pelo Painel admin.</p>
                <p>
                  {(account.nicho_preferencias ?? []).length
                    ? (account.nicho_preferencias ?? [])
                        .map((code) => NICHE_CATALOG.find((n) => n.code === code)?.label ?? code)
                        .join(' · ')
                    : 'Nenhum nicho liberado ainda.'}
                </p>
              </fieldset>
            ) : (
              <fieldset className="account-fieldset">
                <legend>Nichos do Alerta de Licitações</legend>
                <div className="account-form-grid account-niche-grid">
                  {niches.map((value, index) => (
                    <label key={index}>
                      {`Nicho ${index + 1}`}
                      <select
                        value={value}
                        onChange={(event) => updateNiche(index, event.target.value)}
                        required={index === 0}
                      >
                        <option value="">
                          {index === 0 ? 'Selecione um nicho' : 'Não usar este campo'}
                        </option>
                        {NICHE_CATALOG.map((niche) => (
                          <option key={niche.code} value={niche.code}>
                            {niche.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <div className="account-form-actions">
              <button className="button-primary" type="submit" disabled={savingProfile}>
                {savingProfile ? 'Salvando…' : 'Salvar dados do perfil'}
              </button>
              {profileMessage ? (
                <p className="success-message" role="status">
                  {profileMessage}
                </p>
              ) : null}
              {profileError ? (
                <p className="error-message" role="alert">
                  {profileError}
                </p>
              ) : null}
            </div>
          </form>
        </section>

        <section className="account-card account-security-card">
          <div className="account-card-heading">
            <div>
              <p className="eyebrow">Segurança</p>
              <h2>Alterar senha</h2>
            </div>
          </div>
          <p className="form-hint">A senha atual é necessária. {PASSWORD_HINT}</p>
          <form className="account-form" onSubmit={(event) => void changePassword(event)}>
            <label>
              Senha atual
              <input
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                type="password"
                autoComplete="current-password"
                required
              />
            </label>
            <label>
              Nova senha
              <input
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                type="password"
                autoComplete="new-password"
                minLength={PASSWORD_MIN_LENGTH}
                required
              />
            </label>
            <button className="button-primary" type="submit" disabled={savingPassword}>
              {savingPassword ? 'Atualizando…' : 'Alterar senha'}
            </button>
            {passwordMessage ? (
              <p className="success-message" role="status">
                {passwordMessage}
              </p>
            ) : null}
            {passwordError ? (
              <p className="error-message" role="alert">
                {passwordError}
              </p>
            ) : null}
          </form>
          <Link className="account-inline-link" href="/password-recovery">
            Não lembra a senha? Recuperar acesso
          </Link>
        </section>
      </div>

      {account.papel === 'admin' && account.empresa_id ? (
        <McpIntegracao key={account.empresa_id} />
      ) : null}

      <section className="account-card account-panels-card">
        <div className="account-card-heading">
          <div>
            <p className="eyebrow">Acessos</p>
            <h2>Painéis e funcionalidades da sua conta</h2>
          </div>
          <span className="account-readonly">Permissões validadas pelo backend</span>
        </div>
        <div className="account-panel-grid">
          {panels.map((panel) => (
            <Link className="account-panel-link" href={panel.href} key={panel.href}>
              <strong>{panel.label}</strong>
              <span>{panel.description}</span>
              <small>Abrir →</small>
            </Link>
          ))}
        </div>
      </section>

      <section className="account-links-row">
        <Link href="/onboarding">Revisar onboarding e nichos</Link>
        <Link href="/radar">Explorar licitações</Link>
        <Link href="/empresas">Gerenciar empresas</Link>
      </section>
    </main>
  );
}
