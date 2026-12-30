import React from 'react';
import {
  JANELA_HISTORICA_DIAS,
  MIN_AMOSTRAS_PROJECAO,
  type ProjecaoHistorica,
} from '@licitecomigo/shared';
import { moeda } from '../analise/analise-lib';

export type EstadoFaixaHistorica =
  | { estado: 'carregando' }
  | { estado: 'indisponivel' }
  | { estado: 'pronto'; projecao: ProjecaoHistorica };

export function FaixaHistorica({ faixa }: Readonly<{ faixa: EstadoFaixaHistorica }>) {
  if (faixa.estado === 'carregando')
    return (
      <p className="rc-dica" role="status">
        Consultando resultados públicos comparáveis…
      </p>
    );
  if (faixa.estado === 'indisponivel')
    return (
      <p className="rc-dica">
        Faixa histórica indisponível nesta consulta. A nota continua disponível.
      </p>
    );
  const { projecao } = faixa;
  if (projecao.estado === 'sem_dados_edital')
    return (
      <p className="rc-dica">
        Faixa histórica não calculada: dados do edital insuficientes ou situação impeditiva.
      </p>
    );
  if (projecao.estado === 'dados_invalidos')
    return <p className="rc-dica">Faixa histórica não calculada: dados inconsistentes.</p>;
  if (projecao.estado === 'amostra_insuficiente')
    return (
      <p className="rc-dica">
        Histórico comparável insuficiente: {projecao.amostras} de {MIN_AMOSTRAS_PROJECAO} resultados
        mínimos do mesmo órgão e modalidade nos últimos {JANELA_HISTORICA_DIAS} dias.
      </p>
    );
  return (
    <section className="rc-faixa" aria-label="Cenários de valor homologado">
      <h3>Cenários de valor homologado</h3>
      <dl className="rc-faixa-valores">
        <div>
          <dt>Quartil inferior</dt>
          <dd>{moeda(projecao.valores.q25)}</dd>
        </div>
        <div>
          <dt>Mediana</dt>
          <dd>{moeda(projecao.valores.mediana)}</dd>
        </div>
        <div>
          <dt>Quartil superior</dt>
          <dd>{moeda(projecao.valores.q75)}</dd>
        </div>
      </dl>
      <p className="rc-dica">
        {projecao.amostras} resultados públicos do PNCP do mesmo órgão e modalidade, com prazo de
        proposta encerrado nos últimos {JANELA_HISTORICA_DIAS} dias. Proporções históricas aplicadas
        ao estimado atual.
      </p>
      <p className="rc-dica">
        Cenários descritivos; não são probabilidade de vitória, faixa garantida, preço indicado de
        lance ou lucro.
      </p>
    </section>
  );
}
