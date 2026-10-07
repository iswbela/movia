import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { SessaoService } from './sessao';

/** Página Início: exige sessão com empresa escolhida; senão, volta ao login. */
export const exigeEmpresa: CanActivateFn = () => {
  const sessao = inject(SessaoService);
  const router = inject(Router);
  if (sessao.temEmpresa()) {
    return true;
  }
  return sessao.carregar().pipe(
    map((s) => {
      if (s?.empresa) {
        return true;
      }
      if (s === null && sessao.terminou()) {
        return router.createUrlTree(['/entrar'], { queryParams: { sessao: 'terminou' } });
      }
      return router.createUrlTree(['/entrar']);
    }),
    catchError(() => of(router.createUrlTree(['/entrar']))),
  );
};
