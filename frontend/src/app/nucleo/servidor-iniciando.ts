import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { retry, throwError, timer } from 'rxjs';

/** Intervalo entre as tentativas enquanto o backend sobe. */
export const INTERVALO_SERVIDOR_INICIANDO_MS = 5_000;

/** 60 tentativas de 5 s: cobrem os uns 4 minutos que o backend leva para acordar, com folga. */
export const TENTATIVAS_SERVIDOR_INICIANDO = 60;

/**
 * Na hospedagem gratuita, o backend dorme sem uso. Enquanto ele acorda, a hospedagem às vezes responde na hora
 * com a própria página "acordando" (502 ou 503 em HTML) em vez de segurar a requisição; o login caía em
 * "Não foi possível entrar agora". Uma resposta assim nunca chegou ao backend, então a requisição é repetida,
 * até POST. Erros do próprio backend vêm em JSON (problem+json) e seguem direto para a tela.
 */
export const servidorIniciando: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/')) {
    return next(req);
  }
  return next(req).pipe(
    retry({
      count: TENTATIVAS_SERVIDOR_INICIANDO,
      delay: (erro) =>
        paginaDaHospedagem(erro) ? timer(INTERVALO_SERVIDOR_INICIANDO_MS) : throwError(() => erro),
    }),
  );
};

function paginaDaHospedagem(erro: unknown): boolean {
  return (
    erro instanceof HttpErrorResponse &&
    (erro.status === 502 || erro.status === 503) &&
    !!erro.headers.get('Content-Type')?.includes('text/html')
  );
}
