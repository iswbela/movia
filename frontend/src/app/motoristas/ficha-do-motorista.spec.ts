import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';

import { Sessao, SessaoService } from '../nucleo/sessao';
import { FichaDoMotorista } from './ficha-do-motorista';
import { DadosDaFicha as Ficha } from './motorista';

const ID = '9607d0b6-0e22-5623-97a7-b44a42f3c448';

/** Rogério Campos como a API da ficha devolve (013a, "Dados de teste"). */
const ROGERIO: Ficha = {
  id: ID,
  nome: 'Rogério Campos',
  cpfMascarado: '***.339.907-**',
  telefone: '31900001009',
  cnhNumeroMascarado: '*******4535',
  cnhCategoria: 'D',
  admissao: '2012-09-24',
};

function sessao(codigo: string): Sessao {
  return {
    usuario: { nome: 'Usuário' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: true },
    empresas: [],
    contato: null,
  };
}

describe('Ficha do motorista (demanda 013a)', () => {
  let fixture: ComponentFixture<FichaDoMotorista>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let pedido: TestRequest;
  let router: Router;

  async function montar(perfil = 'diretor', resposta: Ficha | 404 | 'erro' | 'pendente' = ROGERIO) {
    await TestBed.configureTestingModule({
      imports: [FichaDoMotorista],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: ID }) } } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao(perfil));
    fixture = TestBed.createComponent(FichaDoMotorista);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    if (perfil === 'manutencao') {
      await atualizar();
      return;
    }
    pedido = http.expectOne(`/api/motoristas/${ID}`);
    if (resposta === 404) {
      pedido.flush({ title: 'Motorista não encontrado.' }, { status: 404, statusText: 'Not Found' });
    } else if (resposta === 'erro') {
      pedido.error(new ProgressEvent('error'), { status: 0 });
    } else if (resposta !== 'pendente') {
      pedido.flush(resposta);
    }
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const texto = () => tela.textContent!.replace(/\s+/g, ' ');
  const botao = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent!.trim() === rotulo,
    )!;
  const porNome = (nome: string) => tela.querySelector<HTMLButtonElement>(`button[aria-label="${nome}"]`);
  const dado = (rotulo: string) =>
    Array.from(tela.querySelectorAll('.dados > div'))
      .find((d) => d.querySelector('dt')!.textContent!.trim() === rotulo)!
      .querySelector('dd')!
      .textContent!.replace(/\s+/g, ' ')
      .trim();

  afterEach(() => http.verify());

  it('CA-13: caminho, bloco principal, quadro neutro e dados com CPF e CNH mascarados', async () => {
    await montar();
    const caminho = Array.from(tela.querySelector('.caminho')!.children).map((e) => e.textContent!.trim());
    expect(caminho.join(' ')).toBe('Cadastros › Motoristas › Rogério Campos');
    expect(tela.querySelector('.caminho b')!.getAttribute('aria-current')).toBe('page');
    expect(tela.querySelector('.identidade .rotulo')!.textContent).toBe('Motorista');
    expect(tela.querySelector('h1')!.textContent).toBe('Rogério Campos');
    expect(tela.querySelector('.linha')!.textContent).toBe('CNH categoria D · admissão em 24/09/2012');
    expect(tela.querySelector('.quadro')!.textContent!.replace(/\s+/g, ' ').trim()).toBe(
      '● Se o motorista pode dirigir ou não pode ser escalado vai aparecer aqui quando a CNH, o curso de transporte coletivo e o exame toxicológico estiverem no sistema, com as validades.',
    );
    expect(Array.from(tela.querySelectorAll('.dados dt')).map((d) => d.textContent!.trim())).toEqual([
      'Nome',
      'CPF',
      'Telefone',
      'Número da CNH',
      'Categoria da CNH',
      'Admissão',
    ]);
    expect(dado('Nome')).toBe('Rogério Campos');
    expect(dado('CPF')).toBe('***.339.907-** Mostrar');
    expect(dado('Telefone')).toBe('(31) 90000-1009');
    expect(dado('Número da CNH')).toBe('*******4535 Mostrar');
    expect(dado('Categoria da CNH')).toBe('D');
    expect(dado('Admissão')).toBe('24/09/2012');
    for (const proibido of ['Pode dirigir', 'Não pode ser escalado', 'toxicológico vencido', 'férias', 'Editar']) {
      expect(texto()).not.toContain(proibido);
    }
    expect(tela.querySelector('[role=tablist]')).toBeNull();
  });

  it('RN-22: sem admissão, a linha não fala de admissão e o dado mostra "—"', async () => {
    await montar('diretor', { ...ROGERIO, admissao: null });
    expect(tela.querySelector('.linha')!.textContent).toBe('CNH categoria D');
    expect(dado('Admissão')).toBe('—');
  });

  it('CA-14: id inexistente mostra "Motorista não encontrado." com "Voltar para motoristas"', async () => {
    await montar('diretor', 404);
    expect(texto()).toContain('Motorista não encontrado.');
    botao('Voltar para motoristas').click();
    expect(router.navigate).toHaveBeenCalledWith(['/cadastros/motoristas']);
  });

  it('CA-15: esqueleto enquanto carrega; erro com "Tentar de novo", que repete a carga', async () => {
    await montar('diretor', 'pendente');
    expect(tela.querySelector('[aria-busy="true"]')).not.toBeNull();
    pedido.error(new ProgressEvent('error'), { status: 0 });
    await atualizar();
    expect(texto()).toContain(
      'Não foi possível carregar o motorista. Verifique sua conexão e tente de novo.',
    );
    botao('Tentar de novo').click();
    await atualizar();
    http.expectOne(`/api/motoristas/${ID}`).flush(ROGERIO);
    await atualizar();
    expect(tela.querySelector('h1')!.textContent).toBe('Rogério Campos');
  });

  it('CA-16: "Mostrar" pede o CPF ao servidor, "Ocultar" só esconde, e mostrar de novo é outra leitura', async () => {
    await montar('diretor');
    porNome('Mostrar CPF')!.click();
    await atualizar();
    const leitura = http.expectOne(`/api/motoristas/${ID}/mostrar/cpf`);
    expect(leitura.request.method).toBe('POST');
    leitura.flush({ valor: '00933990731' });
    await atualizar();
    expect(dado('CPF')).toBe('009.339.907-31 Ocultar');
    expect(porNome('Ocultar CPF')).not.toBeNull();

    porNome('Ocultar CPF')!.click();
    await atualizar();
    http.expectNone(`/api/motoristas/${ID}/mostrar/cpf`);
    expect(dado('CPF')).toBe('***.339.907-** Mostrar');

    porNome('Mostrar CPF')!.click();
    await atualizar();
    http.expectOne(`/api/motoristas/${ID}/mostrar/cpf`).flush({ valor: '00933990731' });
    await atualizar();
    expect(dado('CPF')).toBe('009.339.907-31 Ocultar');
  });

  it('CA-17: administrativo mostra o número da CNH', async () => {
    await montar('administrativo');
    porNome('Mostrar número da CNH')!.click();
    await atualizar();
    http.expectOne(`/api/motoristas/${ID}/mostrar/cnh`).flush({ valor: '00000094535' });
    await atualizar();
    expect(dado('Número da CNH')).toBe('00000094535 Ocultar');
    expect(dado('CPF')).toBe('***.339.907-** Mostrar');
  });

  it('CA-18: tráfego vê os dados mascarados e o telefone, e também pode mostrar', async () => {
    await montar('trafego');
    expect(dado('CPF')).toBe('***.339.907-** Mostrar');
    expect(dado('Número da CNH')).toBe('*******4535 Mostrar');
    expect(dado('Telefone')).toBe('(31) 90000-1009');
    porNome('Mostrar CPF')!.click();
    await atualizar();
    http.expectOne(`/api/motoristas/${ID}/mostrar/cpf`).flush({ valor: '00933990731' });
    await atualizar();
    expect(dado('CPF')).toBe('009.339.907-31 Ocultar');
  });

  it('CA-19: se o "Mostrar" falha, o campo continua mascarado e aparece o aviso', async () => {
    await montar('administrador');
    porNome('Mostrar CPF')!.click();
    await atualizar();
    http
      .expectOne(`/api/motoristas/${ID}/mostrar/cpf`)
      .flush({ title: 'Erro' }, { status: 500, statusText: 'Server Error' });
    await atualizar();
    expect(dado('CPF')).toBe('***.339.907-** Mostrar');
    expect(texto()).toContain('Não foi possível mostrar agora. Tente de novo.');
  });

  it('CA-2: manutenção que chega por link direto vê "sem permissão" e a ficha não é pedida', async () => {
    await montar('manutencao');
    http.expectNone(`/api/motoristas/${ID}`);
    expect(texto()).toContain('Seu perfil não tem permissão para acessar esta área.');
  });

  it('RN-19: "Voltar" e o caminho voltam para a lista', async () => {
    await montar();
    botao('Voltar').click();
    expect(router.navigate).toHaveBeenCalledWith(['/cadastros/motoristas']);
  });
});
