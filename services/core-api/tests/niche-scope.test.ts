import { describe, expect, it } from 'vitest';
import { NICHE_CATALOG } from '@licitecomigo/shared';
import { applyNicheScope } from '../src/niche-scope.js';

describe('radar livre não altera autorização', () => {
  const preferencias = [NICHE_CATALOG[0]!.code];
  it('apenas a plataforma pode consultar todos os nichos ao desligar o perfil', () => {
    expect(
      applyNicheScope({ sem_perfil: '1', q: 'cadeira' }, preferencias, 'plataforma'),
    ).not.toHaveProperty('nicho');
    expect(applyNicheScope({ sem_perfil: '1', q: 'cadeira' }, preferencias, 'admin')).toMatchObject(
      { nicho: preferencias },
    );
    expect(() => applyNicheScope({ sem_perfil: '1' }, [], 'colaborador')).toThrow(
      'niche_preferences_required',
    );
    expect(() =>
      applyNicheScope(
        { sem_perfil: '1', nicho: NICHE_CATALOG[1]!.code },
        preferencias,
        'colaborador',
      ),
    ).toThrow('niche_not_allowed');
  });

  it('respeita seleção explícita e mantém o comportamento padrão anterior', () => {
    expect(applyNicheScope({ q: 'cadeira' }, preferencias, 'plataforma')).toMatchObject({
      nicho: preferencias,
    });
    expect(
      applyNicheScope({ sem_perfil: '1', nicho: preferencias[0] }, preferencias, 'plataforma'),
    ).toMatchObject({ nicho: preferencias });
  });
});
