/** Regras do convite "Instalar o app" (separadas da tela para poderem ser testadas). */

export type Plataforma = 'ios' | 'android' | 'outro';

/** Quanto tempo o convite fica escondido depois de "Agora não". */
export const DIAS_ESCONDIDO = 7;
const DIA_MS = 24 * 60 * 60 * 1000;

/**
 * iPhone, iPod e iPad (o iPad novo se apresenta como Mac, mas tem tela de toque).
 * Qualquer navegador do iOS instala pelo Compartilhar: Safari, Chrome (CriOS), Edge e Firefox.
 */
export function plataformaDe(userAgent: string, toquesMaximos = 0): Plataforma {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return 'ios';
  if (/Macintosh/i.test(userAgent) && toquesMaximos > 1) return 'ios';
  if (/Android/i.test(userAgent)) return 'android';
  return 'outro';
}

/** "Agora não" vale por alguns dias; depois o convite volta. O valor antigo "1" (escondia para sempre) volta a mostrar. */
export function aindaEscondido(guardado: string | null, agora: number): boolean {
  if (!guardado) return false;
  const quando = guardado === '1' ? Number.NaN : Number(guardado);
  if (!Number.isFinite(quando)) return false;
  return agora - quando < DIAS_ESCONDIDO * DIA_MS;
}

/** Passo a passo de instalação quando o navegador não tem o botão automático. */
export function passosPara(plataforma: Plataforma): string[] {
  if (plataforma === 'ios') {
    return [
      'Toque em Compartilhar (o quadrado com a seta para cima), na barra do navegador.',
      'Role e toque em "Adicionar à Tela de Início".',
      'Toque em "Adicionar". O ícone do LicitAI Pro aparece na tela do celular.',
    ];
  }
  return [
    'Toque no menu do navegador (os três pontinhos).',
    'Toque em "Instalar app" ou "Adicionar à tela inicial".',
    'Confirme. O ícone do LicitAI Pro aparece na tela do celular.',
  ];
}
