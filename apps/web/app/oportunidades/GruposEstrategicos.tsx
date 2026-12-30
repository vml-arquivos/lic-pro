import React from 'react';
import { MIN_RESULTADOS_GRUPO, taxaGrupo, type Estrategia } from './carteira-estrategia-lib';

const n = (valor: number) => valor.toLocaleString('pt-BR');

export function GruposEstrategicos({
  estrategia: e,
  onGrupo,
  onPagina,
}: Readonly<{
  estrategia: Estrategia;
  onGrupo: (grupo: string) => void;
  onPagina: (pagina: number) => void;
}>) {
  const rotulo =
    e.dimensao === 'uf' ? 'UF' : e.dimensao === 'modalidade' ? 'Modalidade' : 'Órgão contratante';
  return (
    <section className="ui-details" aria-labelledby="visao-estrategica-titulo">
      <h3 id="visao-estrategica-titulo">Resultados por {rotulo}</h3>
      <p className="ui-meta">
        Histórico da carteira da sua empresa, em todo o período salvo. Selecione um grupo para
        consultar os editais na tabela abaixo. A taxa é descritiva, calculada com pelo menos{' '}
        {MIN_RESULTADOS_GRUPO} resultados registrados (ganhas + perdidas); não é uma previsão.
        Grupos sem identificação não têm taxa comparável.
      </p>
      <div className="ui-table-actions">
        {e.grupo !== null ? (
          <>
            <strong role="status">
              Grupo selecionado: {e.rotulo_grupo ?? 'Sem registros'} ({n(e.total_grupo)})
            </strong>
            <a href="#carteira-registros">Ir aos editais filtrados</a>
            <button
              type="button"
              className="ui-btn ui-btn-ghost ui-btn-small"
              onClick={() => onGrupo('')}
            >
              Limpar grupo
            </button>
          </>
        ) : null}
        {e.sem_dados > 0 ? (
          <button
            type="button"
            className="ui-btn ui-btn-ghost ui-btn-small"
            aria-pressed={e.grupo === 'sem_dados'}
            onClick={() => onGrupo('sem_dados')}
          >
            Sem identificação ({n(e.sem_dados)})
          </button>
        ) : null}
      </div>
      {e.grupos.length === 0 ? (
        <p className="ui-empty">Nenhuma oportunidade registrada na carteira desta empresa.</p>
      ) : (
        <>
          <div className="ui-table-wrap">
            <table className="ui-table" aria-label={'Desempenho por ' + rotulo}>
              <thead>
                <tr>
                  <th scope="col">{rotulo}</th>
                  <th scope="col">Total</th>
                  <th scope="col">Não finais</th>
                  <th scope="col">Ganhas</th>
                  <th scope="col">Perdidas</th>
                  <th scope="col">Arquivadas</th>
                  <th scope="col">Taxa registrada</th>
                </tr>
              </thead>
              <tbody>
                {e.grupos.map((g) => (
                  <tr key={g.grupo}>
                    <td>
                      <button
                        type="button"
                        className="ui-btn ui-btn-ghost ui-btn-small"
                        style={{
                          whiteSpace: 'normal',
                          textAlign: 'left',
                          overflowWrap: 'anywhere',
                          maxWidth: '24rem',
                        }}
                        aria-label={`Consultar ${g.rotulo} (${g.grupo})`}
                        aria-pressed={e.grupo === g.grupo}
                        onClick={() => onGrupo(g.grupo)}
                      >
                        {g.rotulo}
                      </button>
                      {e.dimensao !== 'uf' && g.grupo !== 'sem_dados' ? (
                        <small>
                          {e.dimensao === 'orgao' ? 'CNPJ ' : 'Código '}
                          {g.grupo}
                        </small>
                      ) : null}
                    </td>
                    <td>
                      {n(g.total)}
                      {g.sem_decisao > 0 ? <small>{n(g.sem_decisao)} sem decisão</small> : null}
                    </td>
                    <td>
                      {n(g.etapas_nao_finais)}
                      {g.propostas > 0 ? <small>{n(g.propostas)} propostas</small> : null}
                    </td>
                    <td>{n(g.ganhas)}</td>
                    <td>{n(g.perdidas)}</td>
                    <td>{n(g.arquivadas)}</td>
                    <td>
                      {g.grupo === 'sem_dados' ? '—' : (taxaGrupo(g.ganhas, g.perdidas) ?? '—')}
                      <small>{n(g.ganhas + g.perdidas)} resultados</small>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="ui-table-actions">
            <span className="ui-meta" role="status">
              {n(e.total_grupos)} grupos · Página {n(e.pagina)} de {n(e.paginas)}
            </span>
            <button
              type="button"
              className="ui-btn ui-btn-ghost ui-btn-small"
              disabled={e.pagina <= 1}
              onClick={() => onPagina(e.pagina - 1)}
            >
              Grupos anteriores
            </button>
            <button
              type="button"
              className="ui-btn ui-btn-ghost ui-btn-small"
              disabled={e.pagina >= e.paginas}
              onClick={() => onPagina(e.pagina + 1)}
            >
              Próximos grupos
            </button>
          </div>
        </>
      )}
    </section>
  );
}
