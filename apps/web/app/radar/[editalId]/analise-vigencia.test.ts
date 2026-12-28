import { describe, expect, it } from 'vitest';
import { dadosPosteriores } from './analise-vigencia';
describe('vigência da análise IA', () => {
  it('identifica data posterior e não presume alterações sem data', () => {
    expect(dadosPosteriores('2026-12-27T10:00:00Z', ['2026-12-27T10:01:00Z'])).toBe(true);
    expect(
      dadosPosteriores('2026-12-27T10:00:00Z', ['2026-12-27T09:59:00Z', null, 'indefinido']),
    ).toBe(false);
    expect(dadosPosteriores('inválida', ['2026-12-27T10:01:00Z'])).toBe(false);
  });
});
