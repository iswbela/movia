import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  NavigationSkipped,
  Router,
  RouterOutlet,
} from '@angular/router';
import { filter, map, take, timer } from 'rxjs';

/** Passado este tempo sem a primeira tela, a espera avisa que o servidor está iniciando. */
export const ABERTURA_DEMORADA_MS = 8_000;

/**
 * Casca da aplicação. Até a primeira tela abrir, o guard espera a leitura da sessão; na hospedagem
 * gratuita, o backend dorme sem uso e leva alguns minutos para voltar, e a página ficava em branco.
 */
@Component({
  imports: [RouterOutlet],
  selector: 'mv-root',
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly abrindo = toSignal(
    inject(Router).events.pipe(
      filter(
        (e) =>
          e instanceof NavigationEnd ||
          e instanceof NavigationCancel ||
          e instanceof NavigationError ||
          e instanceof NavigationSkipped,
      ),
      take(1),
      map(() => false),
    ),
    { initialValue: true },
  );
  protected readonly demorando = toSignal(timer(ABERTURA_DEMORADA_MS).pipe(map(() => true)), {
    initialValue: false,
  });
}
