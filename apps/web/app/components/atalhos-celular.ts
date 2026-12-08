import type { MenuGroup, MenuItem } from '@licitecomigo/shared';

/** Ordem de preferência dos atalhos da barra inferior; só entra o que o menu da conta tem. */
const PREFERIDOS = [
  '/painel',
  '/admin',
  '/gestao',
  '/radar',
  '/oportunidades',
  '/academia',
  '/praticar',
  '/admin/assinantes',
  '/gestao/alunos',
  '/agenda',
  '/mentoria',
  '/alertas',
] as const;

const MAX_ATALHOS = 4;

/** Nomes curtos para caber na barra; o menu completo usa o nome inteiro. */
export const NOME_CURTO: Record<string, string> = {
  '/radar': 'Licitações',
  '/oportunidades': 'Pipeline',
  '/admin': 'Início',
  '/gestao': 'Início',
  '/admin/assinantes': 'Assinantes',
  '/gestao/alunos': 'Alunos',
  '/praticar': 'Praticar',
};

export function atual(pathname: string, href: string) {
  return href === '/painel' || href === '/admin' || href === '/gestao'
    ? pathname === href
    : pathname === href || pathname.startsWith(`${href}/`);
}

/** Os quatro destinos da barra inferior (o resto fica no "Menu"). */
export function atalhosDoCelular(groups: readonly MenuGroup[]): MenuItem[] {
  const todos = groups.flatMap((group) => group.items);
  const escolhidos: MenuItem[] = [];
  for (const href of PREFERIDOS) {
    const item = todos.find((candidato) => candidato.href === href);
    if (item && !escolhidos.includes(item)) escolhidos.push(item);
    if (escolhidos.length === MAX_ATALHOS) return escolhidos;
  }
  for (const item of todos) {
    if (escolhidos.length === MAX_ATALHOS) break;
    if (!escolhidos.includes(item)) escolhidos.push(item);
  }
  return escolhidos;
}
