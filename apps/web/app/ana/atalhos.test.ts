import { describe, expect, it } from 'vitest';
import { atalhosPara, documentoWord, nomeDoArquivo, respostaLonga } from './atalhos';

const EDITAL = '/radar/2f58e212-bf46-4d30-99ce-02097d4b94e1';

describe('ações rápidas do Hexa', () => {
  it('no edital mostra as ações do edital, para empresa e administração', () => {
    expect(atalhosPara(EDITAL, 'empresa')[0]?.rotulo).toBe('Vale a pena?');
    expect(atalhosPara(EDITAL, 'administracao')[0]?.rotulo).toBe('Vale a pena?');
    expect(atalhosPara(`${EDITAL}/`, undefined)[0]?.rotulo).toBe('Vale a pena?');
  });

  it('fora do edital segue o painel', () => {
    expect(atalhosPara('/admin', 'administracao')[0]?.rotulo).toBe('Relatório da operação');
    expect(atalhosPara('/agenda', 'empresa')[0]?.rotulo).toBe('Minha semana');
    expect(atalhosPara(null, null)[0]?.rotulo).toBe('Minha semana');
    expect(atalhosPara('/radar', 'empresa')[0]?.rotulo).toBe('Minha semana');
    expect(atalhosPara(EDITAL, 'aluno')[0]?.rotulo).toBe('Por onde começo');
  });

  it('cada ação tem rótulo curto e pedido completo', () => {
    for (const area of ['empresa', 'administracao', 'aluno']) {
      for (const atalho of [...atalhosPara(EDITAL, area), ...atalhosPara('/', area)]) {
        expect(atalho.rotulo.length).toBeLessThanOrEqual(26);
        expect(atalho.pedido.length).toBeGreaterThan(20);
      }
    }
  });
});

describe('respostas longas', () => {
  it('Copiar e Baixar só nas respostas longas', () => {
    expect(respostaLonga('Oi!')).toBe(false);
    expect(respostaLonga('x'.repeat(500))).toBe(true);
  });

  it('gera um documento do Word sem deixar HTML passar', () => {
    const doc = documentoWord('Título\n\n<script>alert(1)</script> & "aspas"', 'Hexa');
    expect(doc).toContain('<p>Título</p>');
    expect(doc).toContain('<p>&nbsp;</p>');
    expect(doc).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;aspas&quot;');
    expect(doc).not.toContain('<script>');
  });

  it('nome do arquivo só com letras, números e hífen', () => {
    expect(nomeDoArquivo(new Date(2026, 11, 20, 2, 5))).toBe('hexa-2026-12-20-0205.doc');
  });
});
