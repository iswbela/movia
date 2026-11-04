import { ComponentFixture, TestBed } from '@angular/core/testing';

import { OpcaoDeEmpresa } from '../nucleo/sessao';
import { SelecaoDeEmpresa } from './selecao-de-empresa';

const EMPRESAS: OpcaoDeEmpresa[] = [
  { id: '1', codigo: 'CNV', nome: 'Caminhos do Norte Viagens' },
  { id: '2', codigo: 'EVS', nome: 'Expresso Vale Sereno' },
  { id: '3', codigo: 'FPC', nome: 'Fretamentos Pedra Clara' },
  { id: '4', codigo: 'IML', nome: 'Irmãos Lessa' },
  { id: '5', codigo: 'RQT', nome: 'Rota Quaresmeira' },
  { id: '6', codigo: 'TLG', nome: 'Translago Fretamento' },
  { id: '7', codigo: 'VIP', nome: 'Viação Ipê Dourado' },
];

describe('SelecaoDeEmpresa (modal 3a)', () => {
  let fixture: ComponentFixture<SelecaoDeEmpresa>;
  let tela: HTMLElement;
  let acessadas: OpcaoDeEmpresa[];
  let saidas: number;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [SelecaoDeEmpresa] }).compileComponents();
    fixture = TestBed.createComponent(SelecaoDeEmpresa);
    fixture.componentRef.setInput('empresas', EMPRESAS);
    acessadas = [];
    saidas = 0;
    fixture.componentInstance.acessar.subscribe((e) => acessadas.push(e));
    fixture.componentInstance.sair.subscribe(() => saidas++);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
  });

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const nomes = () => Array.from(tela.querySelectorAll('.item .nome')).map((n) => n.textContent!.trim());
  const acessar = () => tela.querySelector<HTMLButtonElement>('.acessar')!;

  async function buscar(termo: string) {
    const campo = tela.querySelector<HTMLInputElement>('input[type=search]')!;
    campo.value = termo;
    campo.dispatchEvent(new Event('input'));
    await atualizar();
  }

  it('CA-14: textos, 7 empresas com selo e "Acessar" desabilitado', () => {
    expect(tela.textContent).toContain('Selecione o cliente');
    expect(tela.textContent).toContain('Escolha o cliente que deseja acessar.');
    expect(tela.querySelector('input[type=search]')!.getAttribute('placeholder')).toBe(
      'Buscar cliente por nome ou sigla',
    );
    expect(tela.querySelectorAll('.item')).toHaveLength(7);
    expect(tela.querySelector('.item .selo')!.textContent).toBe('CNV');
    expect(acessar().disabled).toBe(true);
    expect(tela.querySelector('[role=dialog]')!.getAttribute('aria-modal')).toBe('true');
  });

  it('CA-15: busca por nome sem acento, por código e sem resultado', async () => {
    await buscar('ipe');
    expect(nomes()).toEqual(['VIP · Viação Ipê Dourado']);
    await buscar('cnv');
    expect(nomes()).toEqual(['CNV · Caminhos do Norte Viagens']);
    await buscar('xyz');
    expect(tela.textContent).toContain('Nenhum cliente encontrado.');
  });

  it('CA-16: marcar uma empresa habilita "Acessar" e confirma a escolhida', async () => {
    const radio = tela.querySelectorAll<HTMLInputElement>('input[type=radio]')[1];
    radio.click();
    await atualizar();
    expect(acessar().disabled).toBe(false);
    acessar().click();
    expect(acessadas.map((e) => e.codigo)).toEqual(['EVS']);
  });

  it('CA-17: duplo clique entra direto', () => {
    tela.querySelectorAll('.item')[3].dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(acessadas.map((e) => e.codigo)).toEqual(['IML']);
  });

  it('CA-18: Esc não fecha; "Sair" avisa a página', async () => {
    tela.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await atualizar();
    expect(saidas).toBe(0);
    expect(acessadas).toHaveLength(0);
    tela.querySelector<HTMLButtonElement>('.sair')!.click();
    expect(saidas).toBe(1);
  });

  it('CA-19: Enter num item escolhido pelo teclado acessa a empresa', async () => {
    const radio = tela.querySelectorAll<HTMLInputElement>('input[type=radio]')[6];
    radio.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await atualizar();
    expect(acessadas.map((e) => e.codigo)).toEqual(['VIP']);
  });

  describe('050f: na troca de cliente pelo menu do nome', () => {
    let cancelados: number;

    beforeEach(async () => {
      cancelados = 0;
      fixture.componentInstance.cancelar.subscribe(() => cancelados++);
      fixture.componentRef.setInput('atual', '4');
      await atualizar();
    });

    it('RN-4: o cliente atual vem marcado "Atual", sem ação, e o rodapé tem "Cancelar"', async () => {
      const atual = tela.querySelector('.item.atual')!;
      expect(atual.textContent).toContain('Irmãos Lessa');
      expect(atual.querySelector('.selo-atual')!.textContent).toBe('Atual');
      expect(atual.querySelector('input')).toBeNull();
      atual.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      await atualizar();
      expect(acessadas).toHaveLength(0);
      expect(tela.querySelector('.sair')!.textContent).toBe('Cancelar');
    });

    it('CA-6: Esc e "Cancelar" fecham sem escolher', async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      tela.querySelector<HTMLButtonElement>('.sair')!.click();
      expect(cancelados).toBe(2);
      expect(saidas).toBe(0);
      expect(acessadas).toHaveLength(0);
    });

    it('RN-6: a recusa aparece no modal', async () => {
      fixture.componentRef.setInput('erro', 'Você não tem acesso a esta empresa.');
      await atualizar();
      expect(tela.querySelector('[role="alert"]')!.textContent).toBe('Você não tem acesso a esta empresa.');
    });
  });
});
