'use client';

import { Kpi, Panel, Resource, formatNumber, useResource } from '../components/ui';

type Usage = {
  execucoes: number;
  creditos: number;
  falhas: number;
  chamadas: string;
  respostas: string;
  medidas: string;
  tokens: string;
};

export function HexaUsage() {
  const [uso] = useResource<Usage>('/platform/hexa/uso');
  return (
    <Panel title="Hexa: operação e consumo no mês (UTC)" meta="Todos os módulos">
      <Resource value={uso}>
        {(dados) => (
          <div className="ui-kpis">
            <Kpi label="Créditos consumidos" value={formatNumber(dados.creditos)} />
            <Kpi
              label="Execuções finalizadas"
              value={formatNumber(dados.execucoes)}
              hint={`${formatNumber(dados.falhas)} sem confirmação`}
            />
            <Kpi label="Chamadas ao provedor" value={formatNumber(Number(dados.chamadas))} />
            <Kpi
              label="Tokens (medidos ou estimados)"
              value={formatNumber(Number(dados.tokens))}
              hint={`${dados.medidas} de ${dados.respostas} respostas com contagem do provedor`}
            />
          </div>
        )}
      </Resource>
    </Panel>
  );
}
