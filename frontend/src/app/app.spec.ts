import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ReplaySubject, firstValueFrom } from 'rxjs';

import { ABERTURA_DEMORADA_MS, App } from './app';

@Component({ template: '<p>tela</p>' })
class Tela {}

describe('App', () => {
  // O guard da primeira tela só libera quando o teste manda, como a leitura da sessão com o backend acordando.
  let liberar: ReplaySubject<boolean>;

  beforeEach(async () => {
    liberar = new ReplaySubject<boolean>(1);
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter([{ path: '', component: Tela, canActivate: [() => firstValueFrom(liberar)] }]),
      ],
    }).compileComponents();
  });

  afterEach(() => vi.useRealTimers());

  it('cria a casca da aplicação com o ponto de entrada das rotas', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance).toBeTruthy();
    expect(elemento.querySelector('router-outlet')).not.toBeNull();
  });

  it('com a primeira tela demorando, avisa que o servidor está iniciando', () => {
    // O timer do rxjs agenda com setInterval.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const fixture = TestBed.createComponent(App);
    const elemento = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    expect(elemento.querySelector('.abrindo')).not.toBeNull();
    expect(elemento.textContent).not.toContain('O Movia está iniciando.');

    vi.advanceTimersByTime(ABERTURA_DEMORADA_MS);
    fixture.detectChanges();
    expect(elemento.querySelector('[role=status]')!.textContent).toContain('O Movia está iniciando.');
  });

  it('a espera some quando a primeira tela abre', async () => {
    const fixture = TestBed.createComponent(App);
    const elemento = fixture.nativeElement as HTMLElement;
    const navegacao = TestBed.inject(Router).navigateByUrl('/');
    fixture.detectChanges();
    expect(elemento.querySelector('.abrindo')).not.toBeNull();

    liberar.next(true);
    await navegacao;
    await fixture.whenStable();
    fixture.detectChanges();
    expect(elemento.querySelector('.abrindo')).toBeNull();
    expect(elemento.textContent).toContain('tela');
  });
});
