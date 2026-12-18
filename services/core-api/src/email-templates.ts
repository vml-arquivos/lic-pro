/**
 * Modelo único dos e-mails do LicitAI Pro: texto simples (sempre) e HTML simples, sem imagens
 * externas, para cair menos em spam e abrir bem em qualquer leitor de e-mail.
 */

export type EmailLayoutInput = {
  titulo: string;
  paragrafos: string[];
  botao?: { texto: string; link: string };
  /** Linha pequena no rodapé, por exemplo validade do link. */
  observacao?: string;
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeLink(link: string): string | null {
  try {
    const url = new URL(link);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

export function emailLayout(input: EmailLayoutInput): { text: string; html: string } {
  const link = input.botao ? safeLink(input.botao.link) : null;
  const text = [
    ...input.paragrafos,
    ...(input.botao && link ? [`${input.botao.texto}: ${link}`] : []),
    ...(input.observacao ? [input.observacao] : []),
    '— Equipe LicitAI Pro',
  ].join('\n\n');

  const paragraphs = input.paragrafos
    .map(
      (p) =>
        `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#1f2433">${escapeHtml(p)}</p>`,
    )
    .join('');
  const button =
    input.botao && link
      ? `<p style="margin:24px 0"><a href="${escapeHtml(link)}" style="display:inline-block;background:#14161a;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:8px">${escapeHtml(input.botao.texto)}</a></p>
<p style="margin:0 0 16px;font-size:12px;line-height:1.5;color:#6b7180">Se o botão não abrir, copie este endereço: ${escapeHtml(link)}</p>`
      : '';
  const note = input.observacao
    ? `<p style="margin:16px 0 0;font-size:12px;line-height:1.5;color:#6b7180">${escapeHtml(input.observacao)}</p>`
    : '';
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapeHtml(input.titulo)}</title></head>
<body style="margin:0;padding:0;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f7;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;border:1px solid #e4e6eb">
<tr><td style="padding:22px 28px;border-bottom:1px solid #eef0f3;font-size:18px;font-weight:700;color:#14161a">LicitAI Pro</td></tr>
<tr><td style="padding:28px">${paragraphs}${button}${note}</td></tr>
<tr><td style="padding:16px 28px;border-top:1px solid #eef0f3;font-size:12px;color:#8a909c">Você recebeu este e-mail porque tem uma conta no LicitAI Pro.</td></tr>
</table></td></tr></table></body></html>`;
  return { text, html };
}
