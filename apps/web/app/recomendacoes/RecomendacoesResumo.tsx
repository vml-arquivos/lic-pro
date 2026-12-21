'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { Panel } from '../components/ui';
import { moeda, prazoCurto, tomDaNota, type RankingResposta } from '../analise/analise-lib';
import './recomendacoes.css';

/** As três melhores licitações para o perfil, no Início (lista completa em /recomendacoes). */
export function RecomendacoesResumo() {
  const [dados, setDados] = useState<RankingResposta | null>(null);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    const consulta = new URLSearchParams({
      foco: 'interessantes',
      usar_perfil: 'true',
      limite: '3',
      situacao_prazo: 'abertas',
    });
    api<RankingResposta>(`/analise/ranking?${consulta.toString()}`)
      .then(setDados)
      .catch(() => setFalhou(true));
  }, []);

  // Sem acesso à Análise ou sem resposta: o Início segue sem este bloco.
  if (falhou) return null;

  return (
    <Panel
      title="Recomendadas pela IA"
      actions={<Link href="/recomendacoes">Ver todas com documentação</Link>}
    >
      {!dados ? (
        <p className="rc-lendo">Separando as melhores licitações para o seu perfil…</p>
      ) : dados.itens.length ? (
        <ol className="rc-resumo">
          {dados.itens.map((item) => (
            <li key={item.id}>
              <div className="rc-titulo">
                <Link href={`/radar/${item.id}`}>{item.titulo ?? 'Edital sem título'}</Link>
                <small>
                  {[
                    moeda(item.valor_estimado),
                    prazoCurto(item.data_encerramento_proposta),
                    [item.municipio_nome, item.uf].filter(Boolean).join('/'),
                  ]
                    .filter((parte) => parte && parte !== '—')
                    .join(' · ')}
                </small>
              </div>
              <div
                className={`rc-nota rc-nota-${tomDaNota(item.analise.nota)}`}
                title="Nota de 0 a 100"
              >
                <strong>{item.analise.nota}</strong>
                <span>nota</span>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="rc-dica">
          Nenhuma licitação aberta combina com o seu perfil agora.{' '}
          <Link href="/radar">Ajustar o perfil</Link>
        </p>
      )}
    </Panel>
  );
}
