'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { brl } from '../radar-lib';

export type ItemDoEdital = {
  id: string;
  numero: string;
  descricao: string;
  unidade?: string | null;
  quantidade?: number | string | null;
  valor_unitario_estimado?: number | string | null;
  catmat_catser?: string | null;
  beneficio?: string | null;
  situacao_item?: string | null;
};

/** Itens visíveis antes de abrir a lista toda. */
const PREVIA = 5;

const numero = (valor: unknown): number | null => {
  const n = Number(valor);
  return valor === null || valor === undefined || valor === '' || !Number.isFinite(n) ? null : n;
};

const quantidadeEmTexto = (valor: unknown): string => {
  const n = numero(valor);
  return n === null ? '—' : n.toLocaleString('pt-BR', { maximumFractionDigits: 3 });
};

/** Total estimado do item: quantidade × valor unitário, quando os dois existem. */
export function totalDoItem(item: ItemDoEdital): number | null {
  const quantidade = numero(item.quantidade);
  const unitario = numero(item.valor_unitario_estimado);
  return quantidade === null || unitario === null ? null : quantidade * unitario;
}

const exclusivo = (item: ItemDoEdital) => /me\b|epp|exclusiv|cota/i.test(item.beneficio ?? '');

type Filtro = 'todos' | 'exclusivos' | 'maiores';

/**
 * Itens do edital em pouco espaço: resumo em cima, busca e filtros, os primeiros itens à vista
 * e o restante numa área com rolagem própria. Todas as informações continuam acessíveis.
 */
export function ItensDoEdital({
  itens,
  verPrecos,
}: Readonly<{ itens: ItemDoEdital[]; verPrecos: boolean }>) {
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [aberta, setAberta] = useState(false);

  const resumo = useMemo(() => {
    const totais = itens.map(totalDoItem).filter((valor): valor is number => valor !== null);
    return {
      total: totais.length ? totais.reduce((soma, valor) => soma + valor, 0) : null,
      comValor: totais.length,
      exclusivos: itens.filter(exclusivo).length,
      comCodigo: itens.filter((item) => /^\d{4,9}$/.test(item.catmat_catser ?? '')).length,
    };
  }, [itens]);

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    let escolhidos = itens.filter(
      (item) =>
        !termo ||
        item.descricao.toLowerCase().includes(termo) ||
        item.numero.toLowerCase() === termo ||
        (item.catmat_catser ?? '').includes(termo),
    );
    if (filtro === 'exclusivos') escolhidos = escolhidos.filter(exclusivo);
    if (filtro === 'maiores') {
      escolhidos = [...escolhidos].sort((a, b) => (totalDoItem(b) ?? -1) - (totalDoItem(a) ?? -1));
    }
    return escolhidos;
  }, [itens, busca, filtro]);

  if (!itens.length) return <p>Nenhum item normalizado ainda.</p>;

  const filtrando = busca.trim() !== '' || filtro !== 'todos';
  const visiveis = aberta || filtrando ? lista : lista.slice(0, PREVIA);

  return (
    <div className="it-bloco">
      <dl className="it-resumo">
        <div>
          <dt>Itens</dt>
          <dd>{itens.length}</dd>
        </div>
        <div>
          <dt>Total estimado</dt>
          <dd>{resumo.total === null ? '—' : brl(resumo.total)}</dd>
        </div>
        <div>
          <dt>Exclusivos ME/EPP</dt>
          <dd>{resumo.exclusivos}</dd>
        </div>
        <div>
          <dt>Com código CATMAT/CATSER</dt>
          <dd>{resumo.comCodigo}</dd>
        </div>
      </dl>

      <div className="it-ferramentas">
        <input
          type="search"
          value={busca}
          onChange={(event) => setBusca(event.target.value)}
          placeholder="Buscar item, número ou código"
          aria-label="Buscar nos itens"
        />
        <div className="it-filtros" role="group" aria-label="Mostrar">
          {(
            [
              ['todos', 'Todos'],
              ['maiores', 'Maior valor'],
              ['exclusivos', 'ME/EPP'],
            ] as Array<[Filtro, string]>
          ).map(([valor, rotulo]) => (
            <button
              key={valor}
              type="button"
              aria-pressed={filtro === valor}
              onClick={() => setFiltro(valor)}
            >
              {rotulo}
            </button>
          ))}
        </div>
      </div>

      {lista.length === 0 ? (
        <p className="it-vazio">Nenhum item encontrado com esse filtro.</p>
      ) : (
        <div className={aberta || filtrando ? 'it-tabela it-rolagem' : 'it-tabela'}>
          <table>
            <thead>
              <tr>
                <th scope="col">Nº</th>
                <th scope="col">Descrição</th>
                <th scope="col" className="it-num">
                  Qtd.
                </th>
                <th scope="col" className="it-num">
                  Unitário
                </th>
                <th scope="col" className="it-num">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {visiveis.map((item) => {
                const total = totalDoItem(item);
                const codigo = /^\d{4,9}$/.test(item.catmat_catser ?? '')
                  ? item.catmat_catser
                  : null;
                return (
                  <tr key={item.id}>
                    <td className="it-n">{item.numero}</td>
                    <td>
                      <details className="it-desc">
                        <summary>{item.descricao}</summary>
                        <p>{item.descricao}</p>
                      </details>
                      <small>
                        {[
                          item.unidade,
                          codigo ? `Cód. ${codigo}` : null,
                          item.beneficio,
                          item.situacao_item,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                        {verPrecos && codigo ? (
                          <>
                            {' · '}
                            <Link href={`/precos?catmat=${codigo}`}>preços pagos</Link>
                          </>
                        ) : null}
                      </small>
                    </td>
                    <td className="it-num">{quantidadeEmTexto(item.quantidade)}</td>
                    <td className="it-num">
                      {numero(item.valor_unitario_estimado) === null
                        ? '—'
                        : brl(item.valor_unitario_estimado ?? null)}
                    </td>
                    <td className="it-num">{total === null ? '—' : brl(total)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!filtrando && lista.length > PREVIA ? (
        <button type="button" className="it-mais" onClick={() => setAberta((valor) => !valor)}>
          {aberta ? 'Mostrar menos' : `Ver todos os ${lista.length} itens`}
        </button>
      ) : filtrando ? (
        <p className="it-contagem">
          {lista.length} de {itens.length} itens
        </p>
      ) : null}
    </div>
  );
}
