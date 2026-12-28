'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { abaDaSecao, ABAS_DO_EDITAL, type AbaDoEdital } from './abas';

/**
 * Abas de verdade na página do edital: cada uma mostra só as suas seções (o resto fica
 * escondido por CSS, sem desmontar nada). Endereços antigos com #secao continuam abrindo a aba
 * certa, e a aba escolhida fica no endereço para compartilhar.
 */
export function AbasDoEdital({
  signedIn,
  canAnalyze = false,
  children,
}: Readonly<{ signedIn: boolean; canAnalyze?: boolean; children: ReactNode }>) {
  const abas = ABAS_DO_EDITAL.filter(
    (aba) => (signedIn || !aba.soComLogin) && (canAnalyze || !aba.soComAnalise),
  );
  const [ativa, setAtiva] = useState<AbaDoEdital>('geral');

  useEffect(() => {
    const doEndereco = () => {
      const secao = window.location.hash.replace('#', '');
      const aba = secao ? abaDaSecao(secao) : null;
      if (
        aba &&
        ABAS_DO_EDITAL.some(
          (item) =>
            item.id === aba && (signedIn || !item.soComLogin) && (canAnalyze || !item.soComAnalise),
        )
      ) {
        setAtiva(aba);
        // Abre a aba e leva até a seção pedida (ex.: #precos).
        window.requestAnimationFrame(() => document.getElementById(secao)?.scrollIntoView());
      }
    };
    doEndereco();
    window.addEventListener('hashchange', doEndereco);
    return () => window.removeEventListener('hashchange', doEndereco);
  }, [signedIn, canAnalyze]);

  const escolher = (aba: AbaDoEdital) => {
    setAtiva(aba);
    const primeira = ABAS_DO_EDITAL.find((item) => item.id === aba)?.secoes[0];
    if (primeira) window.history.replaceState(null, '', `#${primeira}`);
  };

  return (
    <>
      <div className="rd-abas-barra" role="tablist" aria-label="Seções do edital">
        {abas.map((aba) => (
          <button
            key={aba.id}
            type="button"
            role="tab"
            aria-selected={ativa === aba.id}
            className={`rd-aba${ativa === aba.id ? ' ativa' : ''}`}
            onClick={() => escolher(aba.id)}
          >
            {aba.rotulo}
          </button>
        ))}
      </div>
      <div className="rd-abas" data-aba={ativa}>
        {children}
      </div>
    </>
  );
}
