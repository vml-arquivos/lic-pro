import { describe, expect, it } from 'vitest';
import { DIAS_ESCONDIDO, aindaEscondido, passosPara, plataformaDe } from './instalar-app';

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
const IPHONE_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1';
const IPAD =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 15; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';

describe('convite para instalar o app', () => {
  it('reconhece iPhone em qualquer navegador, iPad e Android', () => {
    expect(plataformaDe(IPHONE_SAFARI)).toBe('ios');
    expect(plataformaDe(IPHONE_CHROME)).toBe('ios');
    expect(plataformaDe(IPAD, 5)).toBe('ios');
    expect(plataformaDe(IPAD, 0)).toBe('outro');
    expect(plataformaDe(ANDROID)).toBe('android');
  });

  it('"Agora não" esconde por alguns dias e depois o convite volta', () => {
    const agora = Date.UTC(2026, 11, 20);
    expect(aindaEscondido(null, agora)).toBe(false);
    expect(aindaEscondido(String(agora - 60_000), agora)).toBe(true);
    expect(aindaEscondido(String(agora - (DIAS_ESCONDIDO + 1) * 86_400_000), agora)).toBe(false);
    expect(aindaEscondido('1', agora)).toBe(false);
    expect(aindaEscondido('lixo', agora)).toBe(false);
  });

  it('passo a passo certo para cada celular', () => {
    expect(passosPara('ios').join(' ')).toContain('Adicionar à Tela de Início');
    expect(passosPara('android').join(' ')).toContain('Instalar app');
  });
});
