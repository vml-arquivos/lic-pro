'use client';

import { useEffect, useMemo, useState } from 'react';
import { calcularMesaProposta, type PremissasProposta } from '@licitecomigo/shared';
import { reais, quantidade } from '../../../lib/money';
import type { ItemDoEdital } from './ItensDoEdital';
import {
  chaveMesa,
  fonteMesa,
  restaurarRascunho,
  PREMISSAS_INICIAIS,
  type LinhaMesa,
  type PremissasMesa,
  linhasCsv,
  numeroMesa,
  quantidadeInicial,
  referenciaInicial,
} from './mesa-proposta-lib';
import './mesa-proposta.css';

type Linha = LinhaMesa;
type Premissas = PremissasMesa;
const CAMPOS: { id: keyof Premissas; label: string; placeholder?: string }[] = [
  { id: 'impostos', label: 'Impostos (%)', placeholder: 'Informe, inclusive 0' },
  { id: 'comissao', label: 'Comissão (%)' },
  { id: 'taxa', label: 'Taxa sobre receita (%)' },
  { id: 'teto', label: 'Teto da taxa (R$)', placeholder: 'Sem teto' },
  { id: 'fixos', label: 'Custos fixos totais (R$)' },
  { id: 'margem', label: 'Margem-alvo (%)', placeholder: 'Informe a meta' },
];
const POR_PAGINA = 25;

export function MesaProposta({
  itens,
  editalId,
  titulo,
  usuario,
}: Readonly<{ itens: ItemDoEdital[]; editalId: string; titulo: string; usuario: string }>) {
  const [selecionados, setSelecionados] = useState<Record<string, Linha>>({});
  const [premissas, setPremissas] = useState<Premissas>(PREMISSAS_INICIAIS);
  const [busca, setBusca] = useState('');
  const [pagina, setPagina] = useState(0);
  const [somente, setSomente] = useState(false);
  const [aberta, setAberta] = useState(false);
  const [aviso, setAviso] = useState('');
  const [rascunho, setRascunho] = useState<'nenhum' | 'disponivel' | 'desatualizado'>('nenhum');
  const fonte = useMemo(() => fonteMesa(itens), [itens]);
  const chave = chaveMesa(usuario, editalId);
  useEffect(() => {
    try {
      const bruto = window.sessionStorage.getItem(chave);
      setRascunho(
        bruto
          ? restaurarRascunho(
              bruto,
              fonte,
              itens.map((i) => i.id),
            )
            ? 'disponivel'
            : 'desatualizado'
          : 'nenhum',
      );
    } catch {
      setRascunho('nenhum');
    }
  }, [chave, fonte, itens]);

  function salvarRascunho() {
    try {
      window.sessionStorage.setItem(
        chave,
        JSON.stringify({ fonte, linhas: selecionados, premissas }),
      );
      setRascunho('disponivel');
      setAviso('Rascunho salvo nesta aba do navegador. Não foi enviado ao servidor.');
    } catch {
      setAviso(
        'Não foi possível salvar o rascunho local. Exporte a simulação se estiver completa.',
      );
    }
  }

  function restaurar() {
    try {
      const bruto = window.sessionStorage.getItem(chave);
      const dados = bruto
        ? restaurarRascunho(
            bruto,
            fonte,
            itens.map((i) => i.id),
          )
        : null;
      if (!dados) {
        setRascunho('desatualizado');
        setAviso('Não foi possível restaurar: os itens mudaram ou o rascunho não é mais válido.');
        return;
      }
      setSelecionados(dados.linhas);
      setPremissas(dados.premissas);
      setPagina(0);
      setAviso('Rascunho restaurado. Confira as premissas antes de utilizá-lo.');
    } catch {
      setAviso('Não foi possível restaurar o rascunho.');
    }
  }

  function excluirRascunho() {
    try {
      window.sessionStorage.removeItem(chave);
      setRascunho('nenhum');
      setAviso('Rascunho local removido. A simulação aberta não foi alterada.');
    } catch {
      setAviso('Não foi possível remover o rascunho.');
    }
  }
  const selecionadosAtuais = useMemo(
    () => itens.filter((i) => Object.prototype.hasOwnProperty.call(selecionados, i.id)),
    [itens, selecionados],
  );
  const filtrados = useMemo(
    () =>
      itens.filter(
        (i) =>
          (!somente || Object.prototype.hasOwnProperty.call(selecionados, i.id)) &&
          (i.numero + ' ' + i.descricao)
            .toLocaleLowerCase('pt-BR')
            .includes(busca.toLocaleLowerCase('pt-BR').trim()),
      ),
    [itens, somente, selecionados, busca],
  );
  const paginaAtual = Math.min(pagina, Math.max(0, Math.ceil(filtrados.length / POR_PAGINA) - 1));
  const visiveis = filtrados.slice(paginaAtual * POR_PAGINA, (paginaAtual + 1) * POR_PAGINA);
  const p: PremissasProposta = {
    impostos_pct: numeroMesa(premissas.impostos),
    comissao_pct: numeroMesa(premissas.comissao),
    taxa_pct: numeroMesa(premissas.taxa),
    taxa_teto: premissas.teto.trim() === '' ? null : numeroMesa(premissas.teto),
    custos_fixos: numeroMesa(premissas.fixos),
    margem_alvo_pct: numeroMesa(premissas.margem),
  };
  const linhas = selecionadosAtuais.map((i) => ({
    id: i.id,
    quantidade: numeroMesa(selecionados[i.id]!.quantidade, 6),
    custo_unitario: numeroMesa(selecionados[i.id]!.custo),
    preco_unitario: numeroMesa(selecionados[i.id]!.preco),
  }));
  const resultado = calcularMesaProposta(linhas, p);
  const base = resultado.cenarios[0];

  function toggle(i: ItemDoEdital) {
    setAviso('');
    setSelecionados((anterior) => {
      const prox = { ...anterior };
      if (Object.prototype.hasOwnProperty.call(prox, i.id)) delete prox[i.id];
      else if (Object.keys(prox).length < 300)
        prox[i.id] = { quantidade: quantidadeInicial(i), custo: '', preco: '' };
      return prox;
    });
  }

  function mudar(id: string, campo: keyof Linha, valor: string) {
    setSelecionados((a) => (a[id] ? { ...a, [id]: { ...a[id], [campo]: valor } } : a));
  }

  function exportar() {
    if (resultado.erro) return;
    const rows: (string | number)[][] = [
      ['LicitAI Pro — simulação, não constitui proposta enviada'],
      ['Edital', titulo, editalId],
      ['Gerado em', new Date().toISOString()],
      ['Premissa', 'Valor'],
      ...CAMPOS.map((c) => [
        c.label,
        premissas[c.id] === '' ? 'Sem teto' : numeroMesa(premissas[c.id]),
      ]),
      [],
      [
        'Item',
        'Descrição',
        'Unidade',
        'Quantidade simulada',
        'Custo unitário (R$)',
        'Preço unitário simulado (R$)',
        'Referência oficial (R$)',
      ],
      ...selecionadosAtuais.map((i) => [
        i.numero,
        i.descricao,
        i.unidade ?? '',
        numeroMesa(selecionados[i.id]!.quantidade, 6),
        numeroMesa(selecionados[i.id]!.custo),
        numeroMesa(selecionados[i.id]!.preco),
        referenciaInicial(i) ? Number(referenciaInicial(i)) : 'Não informada',
      ]),
      [],
      [
        'Desconto (%)',
        'Receita (R$)',
        'Custo direto (R$)',
        'Fixos (R$)',
        'Encargos (R$)',
        'Resultado (R$)',
        'Margem (%)',
        'Meta atingida',
      ],
      ...resultado.cenarios.map((c) => [
        c.desconto_pct,
        c.receita,
        c.custo_direto,
        c.custos_fixos,
        c.encargos,
        c.resultado,
        c.margem_pct ?? 'Indefinida',
        c.atinge_meta ? 'Sim' : 'Não',
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob([linhasCsv(rows)], { type: 'text/csv;charset=utf-8' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'licitai-mesa-proposta.csv';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (!itens.length)
    return <p>Busque os itens do edital na Visão geral para começar a simulação.</p>;
  return (
    <div className="mesa">
      <p>
        Selecione os itens, informe seus custos e preços e compare descontos sobre a proposta. As
        premissas são da sua empresa, não são calculadas por IA.
      </p>
      <button type="button" className="ui-btn ui-btn-small" onClick={() => setAberta(!aberta)}>
        {aberta ? 'Recolher mesa (preserva os dados)' : 'Abrir mesa de precificação'}
      </button>
      {aberta && (
        <>
          <p className="mesa-muted">
            Use valores em reais, sem separador de milhar e com até quatro casas decimais
            (quantidades: até seis). A referência do edital não representa necessariamente um teto.
            Salve um rascunho local nesta aba ou exporte antes de sair. Uma atualização dos itens
            reinicia a mesa e impede restaurar um rascunho de fonte anterior.
          </p>
          <div className="mesa-toolbar">
            <button
              type="button"
              className="ui-btn ui-btn-ghost ui-btn-small"
              disabled={!selecionadosAtuais.length}
              onClick={salvarRascunho}
            >
              Salvar rascunho nesta aba
            </button>
            {rascunho === 'disponivel' && (
              <button
                type="button"
                className="ui-btn ui-btn-ghost ui-btn-small"
                onClick={restaurar}
              >
                Restaurar rascunho (substitui edição atual)
              </button>
            )}
            {rascunho !== 'nenhum' && (
              <button
                type="button"
                className="ui-btn ui-btn-ghost ui-btn-small"
                onClick={excluirRascunho}
              >
                Remover rascunho local
              </button>
            )}
          </div>
          {rascunho === 'desatualizado' && (
            <p role="status">
              O rascunho anterior não é compatível com os itens atuais. Monte uma nova seleção.
            </p>
          )}
          <div className="mesa-toolbar">
            <label>
              Buscar item
              <input
                className="input"
                value={busca}
                onChange={(e) => {
                  setBusca(e.target.value);
                  setPagina(0);
                }}
                placeholder="Número ou descrição"
              />
            </label>
            <label className="mesa-check">
              <input
                type="checkbox"
                checked={somente}
                onChange={(e) => {
                  setSomente(e.target.checked);
                  setPagina(0);
                }}
              />{' '}
              Apenas selecionados
            </label>
            <span>
              <strong>{selecionadosAtuais.length}</strong> selecionados (máx. 300)
            </span>
            <button
              type="button"
              className="ui-btn ui-btn-ghost ui-btn-small"
              disabled={
                !visiveis.some((i) => !selecionados[i.id]) ||
                selecionadosAtuais.length + visiveis.filter((i) => !selecionados[i.id]).length > 300
              }
              onClick={() => {
                setSelecionados((a) => {
                  const n = { ...a };
                  const novas = visiveis.filter((i) => !n[i.id]);
                  if (Object.keys(n).length + novas.length > 300) return a;
                  for (const i of novas)
                    n[i.id] = { quantidade: quantidadeInicial(i), custo: '', preco: '' };
                  return n;
                });
                setAviso('Itens desta página incluídos. Informe custos e preços.');
              }}
            >
              Selecionar página
            </button>
            <button
              type="button"
              className="ui-btn ui-btn-ghost ui-btn-small"
              disabled={selecionadosAtuais.length === 0}
              onClick={() => {
                setSelecionados((a) => {
                  const n = { ...a };
                  for (const i of selecionadosAtuais)
                    if (
                      n[i.id] &&
                      Number.isFinite(numeroMesa(referenciaInicial(i))) &&
                      !n[i.id]!.preco
                    )
                      n[i.id] = { ...n[i.id]!, preco: referenciaInicial(i) };
                  return n;
                });
                setAviso(
                  'Referências com até quatro casas copiadas apenas para preços em branco. Revise antes de usar.',
                );
              }}
            >
              Preencher preços em branco com referência
            </button>
          </div>
          {aviso && <p role="status">{aviso}</p>}
          <div className="mesa-scroll">
            <table>
              <thead>
                <tr>
                  <th>Incluir</th>
                  <th>Item</th>
                  <th>Referência unitária</th>
                  <th>Qtd. simulada</th>
                  <th>Custo unit. R$</th>
                  <th>Preço unit. R$</th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map((i) => {
                  const l = selecionados[i.id];
                  return (
                    <tr key={i.id}>
                      <td>
                        <input
                          type="checkbox"
                          checked={Boolean(l)}
                          disabled={!l && selecionadosAtuais.length >= 300}
                          aria-label={`Incluir item ${i.numero}`}
                          onChange={() => toggle(i)}
                        />
                      </td>
                      <td>
                        <strong>{i.numero}</strong> {i.descricao}
                        <small>
                          {quantidade(i.quantidade)} {i.unidade ?? ''}
                        </small>
                      </td>
                      <td>
                        {referenciaInicial(i)
                          ? Number(referenciaInicial(i)).toLocaleString('pt-BR', {
                              style: 'currency',
                              currency: 'BRL',
                              maximumFractionDigits: 6,
                            })
                          : '—'}
                      </td>
                      {(['quantidade', 'custo', 'preco'] as const).map((campo) => (
                        <td key={campo}>
                          {l ? (
                            <input
                              className="input"
                              inputMode="decimal"
                              maxLength={20}
                              value={l[campo]}
                              onChange={(e) => mudar(i.id, campo, e.target.value)}
                              aria-label={`${campo} do item ${i.numero}`}
                            />
                          ) : (
                            '—'
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!visiveis.length && <p>Nenhum item neste filtro.</p>}
          </div>
          <div className="mesa-toolbar">
            <button
              type="button"
              className="ui-btn ui-btn-ghost ui-btn-small"
              disabled={paginaAtual === 0}
              onClick={() => setPagina(paginaAtual - 1)}
            >
              Anterior
            </button>
            <span>
              {paginaAtual + 1} / {Math.max(1, Math.ceil(filtrados.length / POR_PAGINA))}
            </span>
            <button
              type="button"
              className="ui-btn ui-btn-ghost ui-btn-small"
              disabled={(paginaAtual + 1) * POR_PAGINA >= filtrados.length}
              onClick={() => setPagina(paginaAtual + 1)}
            >
              Próxima
            </button>
          </div>
          <h3>Premissas da operação</h3>
          <p className="mesa-muted">
            Impostos, comissão e taxa incidem sobre a receita bruta; o teto limita somente a taxa.
            Inclua fretes, despesas e demais custos na composição adequada, sem duplicar.
          </p>
          <div className="mesa-premissas">
            {CAMPOS.map((c) => (
              <label key={c.id}>
                {c.label}
                <input
                  className="input"
                  inputMode="decimal"
                  maxLength={20}
                  value={premissas[c.id]}
                  placeholder={c.placeholder}
                  onChange={(e) => setPremissas((a) => ({ ...a, [c.id]: e.target.value }))}
                />
              </label>
            ))}
          </div>
          {resultado.erro ? (
            <p role="status">{resultado.erro}</p>
          ) : (
            base && (
              <>
                <div className="mesa-kpis">
                  <div>
                    Receita base<strong>{reais(base.receita)}</strong>
                  </div>
                  <div>
                    Resultado estimado<strong>{reais(base.resultado)}</strong>
                  </div>
                  <div>
                    Margem base
                    <strong>
                      {base.margem_pct === null
                        ? '—'
                        : base.margem_pct.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) +
                          '%'}
                    </strong>
                  </div>
                </div>
                <h3>Cenários de desconto</h3>
                <div className="mesa-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Desconto</th>
                        <th>Receita</th>
                        <th>Encargos</th>
                        <th>Resultado</th>
                        <th>Margem</th>
                        <th>Meta</th>
                      </tr>
                    </thead>
                    <tbody>
                      {resultado.cenarios.map((c) => (
                        <tr key={c.desconto_pct}>
                          <td>{c.desconto_pct}%</td>
                          <td>{reais(c.receita)}</td>
                          <td>{reais(c.encargos)}</td>
                          <td>{reais(c.resultado)}</td>
                          <td>
                            {c.margem_pct === null
                              ? '—'
                              : c.margem_pct.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) +
                                '%'}
                          </td>
                          <td className={c.atinge_meta ? 'mesa-ok' : 'mesa-atencao'}>
                            {c.atinge_meta ? 'Atinge' : 'Não atinge'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mesa-muted">
                  Simulação, não é recomendação de lance. Verifique as exigências de lotes,
                  quantidades, exequibilidade e arredondamento no edital, além do regime tributário
                  aplicável. Não envia propostas nem lances.
                </p>
                <button type="button" className="ui-btn" onClick={exportar}>
                  Exportar simulação CSV
                </button>
              </>
            )
          )}
        </>
      )}
    </div>
  );
}
