import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Inicio } from './inicio';

describe('Inicio provisório', () => {
  it('RN-8 (004): mostra só "Início", sem dado inventado, e confere a sessão ao abrir', async () => {
    await TestBed.configureTestingModule({
      imports: [Inicio],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    const fixture = TestBed.createComponent(Inicio);
    fixture.detectChanges();
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).textContent?.trim()).toBe('Início');
    // Sem sessão carregada, o perfil é desconhecido e nenhuma chamada de gestão é feita.
    TestBed.inject(HttpTestingController).verify();
  });
});
