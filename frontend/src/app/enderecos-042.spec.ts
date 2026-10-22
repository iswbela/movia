import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Route, Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { routes } from './app.routes';

@Component({ template: '<p>Tela</p>' })
class TelaFalsa {}

/** As rotas da casca de verdade (as do app.routes), para conferir os caminhos novos e o redirecionamento. */
function filhasDaCasca(): Route[] {
  return routes.find((r) => r.children?.some((c) => c.path === 'cadastros'))!.children!;
}

describe('Endereços sem "Cadastros" (demanda 042)', () => {
  it('RN-4: as telas moram nos endereços novos, e nenhuma rota de tela começa por "cadastros/"', () => {
    const caminhos = filhasDaCasca().map((r) => r.path);
    for (const novo of [
      'onibus',
      'onibus/:id',
      'motoristas',
      'motoristas/:id',
      'clientes',
      'clientes/:id',
      'linhas',
      'linhas/:id',
      'usuarios',
      'manutencao',
      'configuracoes',
    ]) {
      expect(caminhos).toContain(novo);
    }
    expect(caminhos.filter((c) => c?.startsWith('cadastros/'))).toEqual([]);
    const ficha = filhasDaCasca().find((r) => r.path === 'onibus/:id')!;
    expect(ficha.children!.map((c) => c.path)).toEqual(['os/:os']);
    // Os títulos das abas do navegador continuam os de antes (RN-5).
    expect(ficha.title).toBe('Ficha do ônibus · Movia');
    expect(filhasDaCasca().find((r) => r.path === 'usuarios')!.title).toBe('Usuários · Movia');
  });

  describe('CA-4/RN-5: o endereço antigo leva ao novo, com o mesmo resto e os mesmos parâmetros', () => {
    let harness: RouterTestingHarness;
    const url = () => TestBed.inject(Router).url;

    beforeEach(async () => {
      const cadastros = filhasDaCasca().find((r) => r.path === 'cadastros')!;
      TestBed.configureTestingModule({
        providers: [
          provideRouter([
            cadastros,
            { path: 'onibus', component: TelaFalsa },
            {
              path: 'onibus/:id',
              component: TelaFalsa,
              children: [{ path: 'os/:os', component: TelaFalsa }],
            },
            { path: 'motoristas/:id', component: TelaFalsa },
            { path: 'clientes/:id', component: TelaFalsa },
            { path: 'linhas/:id', component: TelaFalsa },
            { path: 'usuarios', component: TelaFalsa },
            { path: 'inicio', component: TelaFalsa },
            { path: '', pathMatch: 'full', redirectTo: 'inicio' },
          ]),
        ],
      });
      harness = await RouterTestingHarness.create();
    });

    for (const [antigo, novo] of [
      ['/cadastros/onibus?situacao=parado', '/onibus?situacao=parado'],
      ['/cadastros/onibus/o1011?aba=documentos', '/onibus/o1011?aba=documentos'],
      ['/cadastros/onibus/o1009/os/os-0241?aba=manutencao', '/onibus/o1009/os/os-0241?aba=manutencao'],
      ['/cadastros/motoristas/m-rogerio?aba=documentos', '/motoristas/m-rogerio?aba=documentos'],
      ['/cadastros/clientes/c1', '/clientes/c1'],
      ['/cadastros/linhas/l302', '/linhas/l302'],
      ['/cadastros/usuarios', '/usuarios'],
      ['/cadastros/onibus?busca=10&situacao=parado&ordem=prefixo', '/onibus?busca=10&situacao=parado&ordem=prefixo'],
      ['/cadastros/onibus/nao-existe', '/onibus/nao-existe'],
    ]) {
      it(`${antigo} → ${novo}`, async () => {
        await harness.navigateByUrl(antigo);
        expect(url()).toBe(novo);
      });
    }
  });
});
