import { Location } from '@angular/common';
import { SpyLocation, provideLocationMocks } from '@angular/common/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Route, Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { routes } from './app.routes';
import { MENU } from './casca/menu';

@Component({ template: '<p>Tela</p>' })
class TelaFalsa {}

/** As rotas da casca de verdade (as do app.routes). */
function filhasDaCasca(): Route[] {
  return routes.find((r) => r.children?.some((c) => c.path === 'cadastros'))!.children!;
}

describe('Operadores no lugar de Motoristas (demanda 051a, RN-1)', () => {
  it('CA-1: o menu mostra "Operadores" no lugar de "Motoristas", com o mesmo ícone e posição', () => {
    const rotulos = MENU.map((i) => i.rotulo);
    expect(rotulos).not.toContain('Motoristas');
    const indice = rotulos.indexOf('Operadores');
    expect(rotulos.slice(indice - 2, indice + 2)).toEqual([
      'Ônibus',
      'Manutenção',
      'Operadores',
      'Ponto',
    ]);
    const item = MENU[indice];
    expect(item.rota).toBe('/operadores');
    expect(item.icone).toBe('motoristas');
  });

  it('RN-1: a lista e a ficha moram em /operadores, com os títulos novos', () => {
    const lista = filhasDaCasca().find((r) => r.path === 'operadores')!;
    const ficha = filhasDaCasca().find((r) => r.path === 'operadores/:id')!;
    expect(lista.title).toBe('Operadores · Movia');
    expect(ficha.title).toBe('Ficha do operador · Movia');
  });

  describe('CA-1: o endereço antigo leva ao novo, com o mesmo resto e os mesmos parâmetros', () => {
    let harness: RouterTestingHarness;
    const url = () => TestBed.inject(Router).url;

    beforeEach(async () => {
      const antigas = filhasDaCasca().filter((r) => r.path === 'motoristas' || r.path === 'cadastros');
      TestBed.configureTestingModule({
        providers: [
          provideRouter([
            ...antigas,
            { path: 'operadores', component: TelaFalsa },
            { path: 'operadores/:id', component: TelaFalsa },
            { path: 'inicio', component: TelaFalsa },
            { path: '', pathMatch: 'full', redirectTo: 'inicio' },
          ]),
          provideLocationMocks(),
        ],
      });
      harness = await RouterTestingHarness.create();
    });

    for (const [antigo, novo] of [
      ['/motoristas', '/operadores'],
      ['/motoristas?situacao=nao-pode', '/operadores?situacao=nao-pode'],
      ['/motoristas/d7f9f5b4?aba=documentos', '/operadores/d7f9f5b4?aba=documentos'],
      ['/motoristas/d7f9f5b4', '/operadores/d7f9f5b4'],
      // 042: o endereço de "Cadastros" passa pelos dois redirecionamentos.
      ['/cadastros/motoristas/m-rogerio?aba=documentos', '/operadores/m-rogerio?aba=documentos'],
    ]) {
      it(`${antigo} → ${novo}`, async () => {
        await harness.navigateByUrl(antigo);
        expect(url()).toBe(novo);
      });
    }

    it('CA-1: o histórico do navegador não ganha /motoristas, e o "Voltar" volta para a tela anterior', async () => {
      await harness.navigateByUrl('/inicio');
      await harness.navigateByUrl('/motoristas/d7f9f5b4?aba=documentos');
      expect(url()).toBe('/operadores/d7f9f5b4?aba=documentos');
      const location = TestBed.inject(Location) as SpyLocation;
      expect(location.urlChanges.some((u) => u.includes('/motoristas'))).toBe(false);
      location.back();
      await harness.fixture.whenStable();
      expect(location.path()).toBe('/inicio');
    });
  });
});
