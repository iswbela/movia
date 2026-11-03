import { provideHttpClient, withInterceptors, withXsrfConfiguration } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';

import { routes } from './app.routes';
import { clienteDaTela } from './nucleo/cliente-da-tela';
import { servidorIniciando } from './nucleo/servidor-iniciando';
import { sessaoExpirada } from './nucleo/sessao-expirada';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    // O backend devolve o token CSRF no cookie XSRF-TOKEN; o Angular o reenvia em X-XSRF-TOKEN.
    provideHttpClient(
      withXsrfConfiguration({ cookieName: 'XSRF-TOKEN', headerName: 'X-XSRF-TOKEN' }),
      withInterceptors([servidorIniciando, sessaoExpirada, clienteDaTela]),
    ),
  ],
};
