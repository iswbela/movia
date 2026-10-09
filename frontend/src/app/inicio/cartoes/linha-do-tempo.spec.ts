import { TestBed } from '@angular/core/testing';

import { Marca } from '../inicio-api';
import { LinhaDoTempo, horaEmBrasilia, posicaoNaFaixa } from './linha-do-tempo';

/** 8 verdes, 2 vermelhas, 4 azuis e 39 cinza, como a massa de 06/10/2026 (018a, CA-7). */
function marcasDaMassa(): Marca[] {
  const cores: Marca['severidade'][] = [
    ...Array<Marca['severidade']>(8).fill('POSITIVO'),
    ...Array<Marca['severidade']>(2).fill('BLOQUEANTE'),
    ...Array<Marca['severidade']>(4).fill('INFORMATIVO'),
    ...Array<Marca['severidade']>(39).fill('NEUTRO'),
  ];
  return cores.map((severidade, i) => {
    const minutos = 4 * 60 + 15 + i * 20;
    const hora = `${String(Math.floor(minutos / 60) % 24).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;
    return { hora, severidade, texto: `${i + 1}` };
  });
}

describe('Linha do tempo das viagens de hoje (018a, CA-7)', () => {
  it('posição de 04h a 01h; depois da meia-noite conta no dia seguinte; fora some', () => {
    expect(posicaoNaFaixa('04:00')).toBe(0);
    expect(posicaoNaFaixa('01:00')).toBe(1);
    expect(posicaoNaFaixa('14:30')).toBeCloseTo(0.5);
    expect(posicaoNaFaixa('00:30')).toBeCloseTo(20.5 / 21);
    expect(posicaoNaFaixa('02:00')).toBeNull();
    expect(horaEmBrasilia('2026-10-06T09:40:00Z')).toBe('06:40');
  });

  it('53 barras com as cores, a marca "agora · 06:40" e a legenda', () => {
    const fixture = TestBed.createComponent(LinhaDoTempo);
    fixture.componentRef.setInput('marcas', marcasDaMassa());
    fixture.componentRef.setInput('atualizadoEm', '2026-10-06T09:40:00Z');
    fixture.detectChanges();
    const tela = fixture.nativeElement as HTMLElement;

    expect(tela.querySelectorAll('.barra')).toHaveLength(53);
    expect(tela.querySelectorAll('.barra.sev-POSITIVO')).toHaveLength(8);
    expect(tela.querySelectorAll('.barra.sev-BLOQUEANTE')).toHaveLength(2);
    expect(tela.querySelectorAll('.barra.sev-INFORMATIVO')).toHaveLength(4);
    expect(tela.querySelectorAll('.barra.sev-NEUTRO')).toHaveLength(39);
    expect(tela.querySelector('.rotulo-agora')!.textContent!.trim()).toBe('agora · 06:40');
    expect(tela.querySelector('.legenda')!.textContent).toBe(
      'Barras vermelhas: viagens com atraso acima da tolerância.',
    );
  });

  it('sem viagens, nenhuma barra; às 02:00 a marca do agora some', () => {
    const fixture = TestBed.createComponent(LinhaDoTempo);
    fixture.componentRef.setInput('marcas', []);
    fixture.componentRef.setInput('atualizadoEm', '2026-10-06T05:00:00Z');
    fixture.detectChanges();
    const tela = fixture.nativeElement as HTMLElement;
    expect(tela.querySelectorAll('.barra')).toHaveLength(0);
    expect(tela.querySelector('.agora')).toBeNull();
  });
});
