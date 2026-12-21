/** Tema claro/escuro do painel: escolha salva no navegador, aplicada em <html data-theme>. */

export type Tema = 'claro' | 'escuro';

export const CHAVE_TEMA = 'lc-tema';

/** Aceita o valor salvo (inclusive nomes antigos/ingleses) e devolve o tema, ou null. */
export function lerTema(valor: string | null | undefined): Tema | null {
  if (valor === 'escuro' || valor === 'dark') return 'escuro';
  if (valor === 'claro' || valor === 'light') return 'claro';
  return null;
}

/** Tema inicial: o salvo; sem escolha salva, o claro (o visual de sempre). */
export function temaInicial(salvo: string | null | undefined): Tema {
  return lerTema(salvo) ?? 'claro';
}

export function proximoTema(atual: Tema): Tema {
  return atual === 'escuro' ? 'claro' : 'escuro';
}

/** Cor da barra do navegador no celular para cada tema. */
export const COR_DA_BARRA: Record<Tema, string> = { claro: '#ffffff', escuro: '#04070e' };

/**
 * Script curto que roda no <head> antes da página aparecer, para não piscar o tema claro
 * quando a escolha é o escuro. Não depende de nada além do localStorage.
 */
export const SCRIPT_TEMA = `(function(){try{var v=localStorage.getItem('${CHAVE_TEMA}');if(v==='escuro'||v==='dark'){document.documentElement.setAttribute('data-theme','dark');}}catch(e){}})();`;
