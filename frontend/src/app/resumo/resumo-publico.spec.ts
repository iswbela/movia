import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { ResumoPublico as Resumo } from './resumo-api';
import { ResumoPublico } from './resumo-publico';

const RESUMO: Resumo = {
  empresa: 'Irmãos Lessa',
  dia: '2026-10-06',
  diaPorExtenso: 'terça, 06/10/2026',
  geradoAs: '05:00',
  precisaDeVoce: [
    {
      rotulo: 'Bloqueante · documento',
      texto: 'Ônibus 1011 está parado: licença de fretamento venceu em 30/09/2026.',
      severidade: 'BLOQUEANTE',
    },
    {
      rotulo: 'Bloqueante · documento',
      texto: 'Rogério Campos não pode dirigir: documento obrigatório venceu em 05/10/2026.',
      severidade: 'BLOQUEANTE',
    },
  ],
  hoje: [
    {
      chave: 'viagens-de-hoje',
      titulo: 'Viagens de hoje',
      texto: '0 de 53 feitas · 0 em andamento',
    },
    { chave: 'frota', titulo: 'Frota', texto: '15 de 18 prontos · 3 parados' },
  ],
};

const CODIGO = 'c'.repeat(96);

describe('Resumo pelo link público (020)', () => {
  let fixture: ComponentFixture<ResumoPublico>;
  let http: HttpTestingController;
  let tela: HTMLElement;

  async function montar() {
    await TestBed.configureTestingModule({
      imports: [ResumoPublico],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ResumoPublico);
    fixture.componentRef.setInput('codigo', CODIGO);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const pedido = () => http.expectOne(`/api/publico/resumos/${CODIGO}`);

  afterEach(() => http.verify());

  it('CA-7: mostra a empresa, a hora da fotografia, o aviso com "Entrar no Movia" e as partes do resumo, sem outra chamada', async () => {
    await montar();
    pedido().flush(RESUMO);
    await atualizar();

    expect(tela.querySelector('.empresa')!.textContent).toBe('Irmãos Lessa');
    expect(tela.querySelector('h1')!.textContent!.trim()).toBe(
      'Resumo de terça, 06/10/2026, gerado às 05:00',
    );
    expect(tela.querySelector('.aviso p')!.textContent).toBe(
      'Pode estar desatualizado. Para ver agora, entre no Movia.',
    );
    const entrar = tela.querySelector<HTMLAnchorElement>('.aviso a')!;
    expect(entrar.textContent).toBe('Entrar no Movia');
    expect(entrar.getAttribute('href')).toBe('/entrar');
    const itens = Array.from(tela.querySelectorAll('.item'));
    expect(itens.map((i) => i.querySelector('.texto')!.textContent)).toEqual(
      RESUMO.precisaDeVoce.map((i) => i.texto),
    );
    // Status com cor, ícone e texto.
    expect(itens[0].getAttribute('data-severidade')).toBe('BLOQUEANTE');
    expect(itens[0].querySelector('.rotulo svg')).not.toBeNull();
    expect(itens[0].querySelector('.rotulo')!.textContent!.trim()).toBe('Bloqueante · documento');
    expect(Array.from(tela.querySelectorAll('.hoje li')).map((l) => l.textContent!.trim())).toEqual(
      ['Viagens de hoje: 0 de 53 feitas · 0 em andamento', 'Frota: 15 de 18 prontos · 3 parados'],
    );
    expect(tela.textContent).not.toContain('toxicológico');
  });

  it('RN-4: sem itens, "Nada precisa de você agora."', async () => {
    await montar();
    pedido().flush({ ...RESUMO, precisaDeVoce: [] });
    await atualizar();

    expect(tela.querySelector('.vazio')!.textContent).toBe('Nada precisa de você agora.');
  });

  it('CA-11: enquanto carrega, o esqueleto', async () => {
    await montar();
    expect(tela.querySelector('.esqueleto[aria-busy="true"]')).not.toBeNull();
    pedido().flush(RESUMO);
    await atualizar();
    expect(tela.querySelector('.esqueleto')).toBeNull();
  });

  it('CA-7: expirado (410) e inválido (404)', async () => {
    await montar();
    pedido().flush({ detail: 'x' }, { status: 410, statusText: 'Gone' });
    await atualizar();
    expect(tela.querySelector('[role="alert"] p')!.textContent).toBe(
      'Este link expirou. Os resumos valem só até o fim do dia.',
    );
    expect(tela.querySelector('h1')).toBeNull();

    fixture.componentRef.setInput('codigo', 'outro');
    fixture.detectChanges();
    http
      .expectOne('/api/publico/resumos/outro')
      .flush({ detail: 'x' }, { status: 404, statusText: 'Not Found' });
    await atualizar();
    expect(tela.querySelector('[role="alert"] p')!.textContent).toBe('Link inválido.');
  });

  it('CA-11: falha ou sem conexão, a mensagem e "Tentar de novo", que pede outra vez', async () => {
    await montar();
    pedido().error(new ProgressEvent('error'));
    await atualizar();
    expect(tela.querySelector('[role="alert"] p')!.textContent).toBe(
      'Não foi possível abrir o resumo. Verifique sua conexão e tente de novo.',
    );
    const tentar = tela.querySelector<HTMLButtonElement>('[role="alert"] button')!;
    expect(tentar.textContent).toBe('Tentar de novo');

    tentar.click();
    fixture.detectChanges();
    expect(tela.querySelector('.esqueleto')).not.toBeNull();
    pedido().flush(RESUMO);
    await atualizar();
    expect(tela.querySelector('h1')).not.toBeNull();
  });

  it('CA-11: 500 também mostra a mensagem de conexão', async () => {
    await montar();
    pedido().flush({}, { status: 500, statusText: 'Erro' });
    await atualizar();
    expect(tela.querySelector('[role="alert"] button')!.textContent).toBe('Tentar de novo');
  });
});
