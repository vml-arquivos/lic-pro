'use client';

/** Baixa a página em PDF pela impressão do navegador ("Salvar como PDF"). */
export function BotaoPdf() {
  return (
    <button
      type="button"
      className="button button-quiet content-pdf"
      onClick={() => window.print()}
    >
      Baixar em PDF
    </button>
  );
}
