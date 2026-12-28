'use client';

import { useEffect, useState } from 'react';
import { api, send } from '../../lib/api';
import { Kpi } from '../components/ui';

type Painel = {
  desde: string;
  perfil_configurado: boolean;
  cards: {
    abertas: number;
    novas: number;
    encerram_hoje: number;
    encerram_3_dias: number;
    alteradas: number;
    favoritas: number;
    grande_vulto: number;
    compativeis: number | null;
  };
};

type CardDef = {
  key: keyof Painel['cards'];
  label: string;
  tone?: 'warn' | 'ok';
  filter: (since: string) => Record<string, string>;
};

const CARDS: CardDef[] = [
  {
    key: 'novas',
    label: 'Novas desde a última visita',
    tone: 'ok',
    filter: (since) => ({ periodo_tipo: 'publicacao', periodo_de: since }),
  },
  {
    key: 'encerram_hoje',
    label: 'Encerram hoje',
    tone: 'warn',
    filter: () => ({ situacao_prazo: 'vencendo_hoje', ordem: 'encerram' }),
  },
  {
    key: 'encerram_3_dias',
    label: 'Encerram em 3 dias',
    tone: 'warn',
    filter: () => ({ situacao_prazo: 'vencendo_3', ordem: 'encerram' }),
  },
  {
    key: 'alteradas',
    label: 'Alteradas',
    filter: (since) => ({ alterados_desde: since }),
  },
  {
    key: 'compativeis',
    label: 'Muito compatíveis',
    tone: 'ok',
    filter: () => ({ compat_min: '70', situacao_prazo: 'abertas', ordem: 'compat' }),
  },
  {
    key: 'grande_vulto',
    label: 'Grande vulto',
    filter: () => ({ grande_vulto: 'true', situacao_prazo: 'abertas' }),
  },
  {
    key: 'favoritas',
    label: 'Favoritas',
    filter: () => ({ estado: 'favoritas' }),
  },
  {
    key: 'abertas',
    label: 'Com propostas abertas',
    filter: () => ({ situacao_prazo: 'abertas' }),
  },
];

export function RadarPainel({
  onPick,
  refreshKey,
  onProfile,
}: Readonly<{
  onPick: (filters: Record<string, string>) => void;
  refreshKey: number;
  onProfile: (configured: boolean) => void;
}>) {
  const [data, setData] = useState<Painel | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    void api<Painel>('/radar/painel?resumo=1')
      .then((result) => {
        if (!alive) return;
        setData(result);
        onProfile(result.perfil_configurado);
        // Registra a visita depois de ler o painel; o servidor ignora visitas seguidas.
        void send('POST', '/radar/visita').catch(() => undefined);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
    // onProfile é estável o bastante; só recarrega quando o perfil muda.
  }, [refreshKey]);

  if (failed) return null;
  if (!data) return <p className="ui-loading">Carregando o resumo do Alerta de Licitações…</p>;
  return (
    <section aria-label="Resumo do Alerta de Licitações" className="rd-painel">
      <div className="ui-kpis">
        {CARDS.filter((card) => data.cards[card.key] !== null).map((card) => (
          <button
            type="button"
            key={card.key}
            className="rd-kpi-button"
            onClick={() => onPick(card.filter(data.desde))}
            aria-label={`${card.label}: ${data.cards[card.key]}. Ver editais.`}
          >
            <Kpi label={card.label} value={data.cards[card.key]} tone={card.tone} />
          </button>
        ))}
      </div>
    </section>
  );
}
