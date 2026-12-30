import React from 'react';

export type ResultadoEmpresa = {
  edital_id: string;
  comparavel: boolean;
  ganhas: number;
  perdidas: number;
};
export type RespostaDesempenho = {
  estado: 'pronto' | 'sem_empresa';
  data: ResultadoEmpresa[];
};
export type EstadoExperiencia =
  | { estado: 'carregando' | 'indisponivel' | 'sem_empresa' }
  | { estado: 'pronto'; resultado: ResultadoEmpresa };

export function ExperienciaEmpresa({ experiencia }: Readonly<{ experiencia: EstadoExperiencia }>) {
  if (experiencia.estado === 'carregando')
    return (
      <p className="rc-dica" role="status">
        Consultando histórico da sua empresa…
      </p>
    );
  if (experiencia.estado !== 'pronto')
    return (
      <p className="rc-dica">
        {experiencia.estado === 'sem_empresa'
          ? 'Histórico empresarial: vincule uma empresa à sua conta para consultar.'
          : 'Histórico empresarial indisponível nesta consulta. A nota continua disponível.'}
      </p>
    );
  const { resultado } = experiencia;
  if (!resultado.comparavel)
    return (
      <p className="rc-dica">
        Histórico empresarial não comparado: UF ou código da modalidade ausente no edital.
      </p>
    );
  const total = resultado.ganhas + resultado.perdidas;
  return (
    <section className="rc-faixa" aria-label="Experiência da sua empresa">
      <h3>Experiência da sua empresa</h3>
      {total === 0 ? (
        <p className="rc-dica">
          Nenhum resultado final registrado na carteira para a mesma UF e modalidade.
        </p>
      ) : (
        <>
          <dl className="rc-faixa-valores">
            <div>
              <dt>Ganhas</dt>
              <dd>{resultado.ganhas}</dd>
            </div>
            <div>
              <dt>Perdidas</dt>
              <dd>{resultado.perdidas}</dd>
            </div>
            <div>
              <dt>Resultados registrados</dt>
              <dd>{total}</dd>
            </div>
          </dl>
          <p className="rc-dica">
            Mesma UF e código de modalidade, em todo o histórico salvo da empresa. O edital atual
            não entra na contagem.
          </p>
        </>
      )}
      <p className="rc-dica">
        Somente resultados marcados na carteira; não confirma adjudicação nem estima chance de
        vitória.
      </p>
    </section>
  );
}
