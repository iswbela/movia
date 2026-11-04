import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';

import { AvisosService } from '../compartilhado/avisos';
import { Problema, SessaoService } from './sessao';

/** Cabeçalho com o cliente que a tela está mostrando (050f, RN-7). */
export const CABECALHO_DO_CLIENTE = 'X-Movia-Cliente';

export const TROCOU_EM_OUTRA_ABA = 'Você trocou de cliente em outra aba.';

/** O aviso fica até a pessoa recarregar ou fechar: sem ele, a aba continua recusando. */
const UM_DIA_MS = 24 * 60 * 60 * 1000;

/** As chamadas da própria sessão (ler, trocar de cliente, sair) e as públicas não levam o cliente. */
function semCliente(url: string): boolean {
  return (
    !url.startsWith('/api/') ||
    url === '/api/sessao' ||
    url.startsWith('/api/sessao/') ||
    url.startsWith('/api/publico/')
  );
}

/**
 * Toda requisição da tela informa o cliente que ela mostra (050f, RN-7). Se outra aba trocou de cliente, o
 * servidor responde 409 sem gravar, e a tela mostra "Você trocou de cliente em outra aba." com "Recarregar". Um 409
 * de uma requisição que saiu antes da troca feita nesta mesma aba não avisa nada: a tela já está de saída.
 */
export const clienteDaTela: HttpInterceptorFn = (req, next) => {
  const sessao = inject(SessaoService);
  const cliente = sessao.sessao()?.empresa?.id;
  if (!cliente || semCliente(req.url)) {
    return next(req);
  }
  const avisos = inject(AvisosService);
  const documento = inject(DOCUMENT);
  return next(req.clone({ setHeaders: { [CABECALHO_DO_CLIENTE]: cliente } })).pipe(
    catchError((erro: HttpErrorResponse) => {
      const problema = erro.error as Problema | null;
      if (erro.status === 409 && problema?.outraAba && sessao.sessao()?.empresa?.id === cliente) {
        avisos.mostrar({
          texto: TROCOU_EM_OUTRA_ABA,
          acao: { rotulo: 'Recarregar', forte: true, executar: () => documento.location.reload() },
          duracaoMs: UM_DIA_MS,
        });
      }
      return throwError(() => erro);
    }),
  );
};
