/**
 * Dados da empresa dona da plataforma, usados nos documentos jurídicos do site. Vêm das
 * variáveis EMPRESA_* do licite-site; vazias aparecem como "[a preencher]".
 */
const A_PREENCHER = '[a preencher]';

function valor(nome: string): string {
  return process.env[nome]?.trim() || A_PREENCHER;
}

export type DadosEmpresa = {
  razao: string;
  cnpj: string;
  endereco: string;
  email: string;
  foro: string;
  encarregado: string;
};

export function dadosEmpresa(): DadosEmpresa {
  const email = valor('EMPRESA_EMAIL');
  return {
    razao: valor('EMPRESA_RAZAO_SOCIAL'),
    cnpj: valor('EMPRESA_CNPJ'),
    endereco: valor('EMPRESA_ENDERECO'),
    email,
    foro: valor('EMPRESA_FORO'),
    encarregado: process.env.EMPRESA_ENCARREGADO?.trim() || `Canal de privacidade: ${email}`,
  };
}

export const versoes = {
  termos: () => process.env.TERMS_VERSION?.trim() || '2026-12-19',
  privacidade: () => process.env.PRIVACY_VERSION?.trim() || '2026-12-19',
  contrato: () => process.env.CONTRACT_VERSION?.trim() || '2026-12-19',
};
