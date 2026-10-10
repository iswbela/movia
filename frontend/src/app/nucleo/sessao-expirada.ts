import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { SessaoService } from './sessao';

/**
 * Rotas cujo 401 é tratado pela própria tela (login, leitura inicial da sessão e "Crie sua senha", que
 * já estão na tela de login).
 */
const SEM_REDIRECIONAR = ['/api/sessao/entrar', '/api/sessao', '/api/sessao/senha'];

/**
 * 401 numa ação depois de entrar: a sessão terminou. Leva ao login com o aviso
 * "Sua sessão terminou. Entre novamente." (RN-15 da demanda 002).
 */
export const sessaoExpirada: HttpInterceptorFn = (req, next) => {
  const sessao = inject(SessaoService);
  const router = inject(Router);
  return next(req).pipe(
    catchError((erro: HttpErrorResponse) => {
      if (erro.status === 401 && !SEM_REDIRECIONAR.includes(req.url) && sessao.terminou()) {
        void router.navigate(['/entrar'], { queryParams: { sessao: 'terminou' } });
      }
      return throwError(() => erro);
    }),
  );
};
