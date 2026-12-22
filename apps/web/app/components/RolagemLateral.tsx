'use client';

import { useEffect } from 'react';
import { SELETOR_ROLAGEM_LATERAL, posicaoDaRolagem } from './rolagem-lateral';

/**
 * Em todas as telas: marca as faixas que rolam para o lado (data-rolagem) para o CSS mostrar o
 * esmaecido do lado em que ainda há conteúdo, e deixa a roda do mouse rolar a faixa para o lado.
 * Não muda o conteúdo nem a ordem dos elementos; só acrescenta um atributo.
 */
export function RolagemLateral() {
  useEffect(() => {
    const observadas = new WeakSet<Element>();
    const marcar = (faixa: HTMLElement) => {
      const posicao = posicaoDaRolagem(faixa);
      if (posicao) faixa.dataset.rolagem = posicao;
      else delete faixa.dataset.rolagem;
    };
    const tamanho = new ResizeObserver((entradas) => {
      for (const entrada of entradas) marcar(entrada.target as HTMLElement);
    });
    const aoRolar = (event: Event) => marcar(event.currentTarget as HTMLElement);
    const aoGirar = (event: WheelEvent) => {
      const faixa = event.currentTarget as HTMLElement;
      // Só converte o giro vertical quando a faixa rola e ainda há para onde ir.
      if (!faixa.dataset.rolagem || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      const posicao = faixa.dataset.rolagem;
      if ((event.deltaY < 0 && posicao === 'inicio') || (event.deltaY > 0 && posicao === 'fim')) {
        return;
      }
      faixa.scrollLeft += event.deltaY;
      event.preventDefault();
    };
    const procurar = () => {
      document.querySelectorAll<HTMLElement>(SELETOR_ROLAGEM_LATERAL).forEach((faixa) => {
        if (observadas.has(faixa)) {
          marcar(faixa);
          return;
        }
        observadas.add(faixa);
        faixa.addEventListener('scroll', aoRolar, { passive: true });
        faixa.addEventListener('wheel', aoGirar, { passive: false });
        tamanho.observe(faixa);
        marcar(faixa);
      });
    };
    procurar();
    let agendado = 0;
    const mudancas = new MutationObserver(() => {
      if (agendado) return;
      agendado = window.setTimeout(() => {
        agendado = 0;
        procurar();
      }, 150);
    });
    mudancas.observe(document.body, { childList: true, subtree: true });
    return () => {
      mudancas.disconnect();
      tamanho.disconnect();
      window.clearTimeout(agendado);
    };
  }, []);
  return null;
}
