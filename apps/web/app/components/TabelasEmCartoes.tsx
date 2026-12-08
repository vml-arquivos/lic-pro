'use client';

import { useEffect } from 'react';

const SELETOR = 'table.ui-table, table.module-table, table.lead-table';

/** Copia o título de cada coluna para o `data-label` das células. */
function rotular(tabela: HTMLTableElement) {
  const titulos = [...tabela.querySelectorAll<HTMLTableCellElement>('thead th')].map((th) =>
    (th.textContent ?? '').trim(),
  );
  if (!titulos.length) return;
  tabela.querySelectorAll<HTMLTableRowElement>('tbody tr').forEach((linha) => {
    [...linha.cells].forEach((celula, indice) => {
      const titulo = titulos[indice];
      if (titulo && celula.dataset.label !== titulo) celula.dataset.label = titulo;
    });
  });
}

/** Marca o cabeçalho da página que repete o título que já está no topo (some no celular). */
function marcarTituloRepetido() {
  const topo = document.querySelector('.topbar-title strong')?.textContent?.trim();
  document.querySelectorAll<HTMLElement>('.app-shell-content .ui-header').forEach((cabecalho) => {
    const titulo = cabecalho.querySelector('h1')?.textContent?.trim();
    if (topo && titulo === topo) cabecalho.dataset.igualAoTopo = '';
    else delete cabecalho.dataset.igualAoTopo;
  });
}

/**
 * No celular, cada linha de tabela vira um cartão (ver mobile.css) e o título da coluna aparece
 * ao lado do valor. Aqui só se rotulam as células; nenhuma coluna some e nada muda no computador.
 */
export function TabelasEmCartoes() {
  useEffect(() => {
    let agendado = 0;
    const rotularTodas = () => {
      agendado = 0;
      document.querySelectorAll<HTMLTableElement>(SELETOR).forEach(rotular);
      marcarTituloRepetido();
    };
    const agendar = () => {
      if (!agendado) agendado = window.requestAnimationFrame(rotularTodas);
    };
    rotularTodas();
    const observador = new MutationObserver(agendar);
    observador.observe(document.body, { childList: true, subtree: true });
    return () => {
      observador.disconnect();
      if (agendado) window.cancelAnimationFrame(agendado);
    };
  }, []);
  return null;
}
