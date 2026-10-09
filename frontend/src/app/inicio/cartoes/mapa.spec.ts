import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { MiniMapa, posicoesNaCaixa } from './mapa';

describe('Mini mapa do cartão Em viagem agora (025, CA-6)', () => {
  it('posiciona oeste à esquerda e norte em cima, com margem; um só fica no centro', () => {
    const [oeste, leste] = posicoesNaCaixa([
      { rotulo: 'A', latitude: -20.2, longitude: -44.1, percentual: 10 },
      { rotulo: 'B', latitude: -19.9, longitude: -43.8, percentual: 90 },
    ]);
    expect(oeste).toEqual({ rotulo: 'A', x: 12, y: 88 });
    expect(leste).toEqual({ rotulo: 'B', x: 88, y: 12 });
    expect(
      posicoesNaCaixa([{ rotulo: 'C', latitude: -20, longitude: -44, percentual: 0 }]),
    ).toEqual([{ rotulo: 'C', x: 50, y: 50 }]);
    expect(posicoesNaCaixa([])).toEqual([]);
  });

  it('sem link (manutenção), a caixa não leva ao Mapa', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(MiniMapa);
    fixture.componentRef.setInput('mapa', {
      legenda: 'posição estimada às 06:40',
      marcadores: [{ rotulo: '1001', latitude: -20.126, longitude: -43.9, percentual: 43 }],
    });
    fixture.detectChanges();
    const tela = fixture.nativeElement as HTMLElement;
    expect(tela.querySelector('a')).toBeNull();
    expect(tela.querySelector('.caixa')!.getAttribute('aria-label')).toBe(
      'Mapa com os veículos 1001',
    );
  });
});
