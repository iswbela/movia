import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';

import { acessoDeTeste } from '../nucleo/permissoes-de-teste';
import { SessaoService } from '../nucleo/sessao';
import { marcarPerfil, rotuloDosPerfis, temPerfil } from '../usuarios/usuarios';
import { PerfisDaPlataforma } from './perfis-da-plataforma';
import {
  FuncionalidadeDoCatalogo,
  PerfilDaPlataforma,
  marcarFuncionalidade,
  marcarPermissao,
  textoDasPermissoes,
} from './perfis-api';

const CATALOGO: FuncionalidadeDoCatalogo[] = [
  {
    codigo: 'onibus',
    rotulo: 'Ônibus',
    permissoes: [
      { codigo: 'acessar_onibus', rotulo: 'Acessar ônibus', descricao: 'Lista', acesso: true, exige: null },
      { codigo: 'editar_onibus', rotulo: 'Editar ônibus', descricao: 'Editar', acesso: false, exige: 'acessar_onibus' },
    ],
  },
  {
    codigo: 'manutencao',
    rotulo: 'Manutenção',
    permissoes: [
      { codigo: 'acessar_manutencao', rotulo: 'Acessar manutenção', descricao: 'Quadro', acesso: true, exige: null },
      { codigo: 'gerar_os', rotulo: 'Gerar OS', descricao: 'Abrir OS', acesso: false, exige: 'acessar_manutencao' },
    ],
  },
];

function perfil(p: Partial<PerfilDaPlataforma> & { codigo: string; nome: string }): PerfilDaPlataforma {
  return {
    descricao: null,
    administrador: false,
    padrao: true,
    permissoes: [],
    usuarios: 1,
    vinculos: 1,
    versao: 0,
    ...p,
  };
}

const LISTA: PerfilDaPlataforma[] = [
  perfil({ codigo: 'administrador', nome: 'Administrador', administrador: true, permissoes: ['acessar_onibus', 'editar_onibus', 'acessar_manutencao', 'gerar_os'] }),
  perfil({ codigo: 'diretor', nome: 'Diretor', permissoes: ['acessar_onibus', 'acessar_manutencao'] }),
  perfil({ codigo: 'encarregado', nome: 'Encarregado de garagem', padrao: false, usuarios: 0, vinculos: 0, permissoes: ['acessar_manutencao', 'gerar_os'] }),
];

describe('050b: perfis pela tela', () => {
  it('RN-5 e CA-4: marcar a ação marca o acesso; desmarcar o acesso desmarca as ações', () => {
    const com = marcarPermissao(CATALOGO, new Set(), 'gerar_os', true);
    expect([...com].sort()).toEqual(['acessar_manutencao', 'gerar_os']);
    const sem = marcarPermissao(CATALOGO, com, 'acessar_manutencao', false);
    expect([...sem]).toEqual([]);
    expect([...marcarFuncionalidade(CATALOGO[0], new Set())].sort()).toEqual(['acessar_onibus', 'editar_onibus']);
  });

  it('RN-3: "Todas" no Administrador, "N de T" nos outros', () => {
    expect(textoDasPermissoes(LISTA[0], 4)).toBe('Todas');
    expect(textoDasPermissoes(LISTA[1], 4)).toBe('2 de 4');
  });

  it('CA-9 e RN-10: marcar o Administrador deixa só ele; desmarcar deixa vazio', () => {
    expect(marcarPerfil('trafego', 'manutencao', true)).toBe('trafego,manutencao');
    expect(marcarPerfil('trafego,manutencao', 'administrador', true)).toBe('administrador');
    expect(marcarPerfil('administrador', 'administrador', false)).toBe('');
    expect(temPerfil('trafego,manutencao', 'manutencao')).toBe(true);
  });

  it('CA-8 e RN-12: os rótulos dos perfis separados por " · "', () => {
    expect(rotuloDosPerfis('trafego,manutencao')).toBe('Tráfego · Manutenção');
    expect(rotuloDosPerfis('administrador')).toBe('Administrador');
  });

  describe('a tela', () => {
    let fixture: ComponentFixture<PerfisDaPlataforma>;
    let http: HttpTestingController;
    let tela: HTMLElement;

    afterEach(() => http.verify());

    async function abrir(adminDoSistema: boolean) {
      await TestBed.configureTestingModule({
        imports: [PerfisDaPlataforma],
        providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
      }).compileComponents();
      http = TestBed.inject(HttpTestingController);
      TestBed.inject(SessaoService).carregar().subscribe();
      http.expectOne('/api/sessao').flush({
        usuario: { nome: 'Teste' },
        empresa: { id: 'e1', codigo: 'HML', nome: 'Homologação' },
        perfil: { codigo: 'administrador', rotulo: 'Administrador', acessaGestao: true },
        ...acessoDeTeste('administrador', adminDoSistema),
        adminDoSistema,
        empresas: [],
        contato: null,
      });
      fixture = TestBed.createComponent(PerfisDaPlataforma);
      tela = fixture.nativeElement as HTMLElement;
      fixture.detectChanges();
    }

    it('CA-1: quem não é admin Movia vê "sem permissão" e nada é pedido', async () => {
      await abrir(false);
      expect(tela.querySelector('table')).toBeNull();
      expect(tela.textContent).toContain('Seu perfil não tem permissão');
    });

    it('CA-2 e CA-5: a lista na ordem, com o tipo, e o Administrador sem campo editável nem "Excluir"', async () => {
      await abrir(true);
      http.expectOne('/api/plataforma/perfis/catalogo').flush(CATALOGO);
      http.expectOne('/api/plataforma/perfis').flush(LISTA);
      await fixture.whenStable();
      fixture.detectChanges();
      const linhas = Array.from(tela.querySelectorAll('tbody tr')).map((tr) =>
        Array.from(tr.querySelectorAll('td')).map((td) => td.textContent!.trim()),
      );
      expect(linhas).toEqual([
        ['Administrador', 'Todas', '1', 'Padrão'],
        ['Diretor', '2 de 4', '1', 'Padrão'],
        ['Encarregado de garagem', '2 de 4', '0', 'Criado pela equipe Movia'],
      ]);
      tela.querySelector<HTMLElement>('tbody tr')!.click();
      fixture.detectChanges();
      const painel = tela.querySelector('aside.painel')!;
      expect(painel.textContent).toContain('Tem todas as permissões do plano do cliente.');
      expect(painel.querySelector('input')).toBeNull();
      expect(Array.from(painel.querySelectorAll('button')).map((b) => b.textContent!.trim())).not.toContain('Excluir');
    });
  });
});
