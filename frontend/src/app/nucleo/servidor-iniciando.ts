import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { retry, throwError, timer } from 'rxjs';

/** Intervalo entre as tentativas enquanto o backend sobe. */
export const INTERVALO_SERVIDOR_INICIANDO_MS = 5_000;

/** 60 tentativas de 5 s: cobrem os uns 4 minutos que o backend leva para acordar, com folga. */
export const TENTATIVAS_SERVIDOR_INICIANDO = 60;

/**
 * Na hospedagem gratuita, o backend dorme sem uso. Enquanto ele acorda, a hospedagem às vezes responde por conta
 * própria em vez de segurar a requisição: o Render com a página "acordando" (502 ou 503 em HTML) ou com 429
 * ("hibernate-rate-limited", em texto), e a Vercel com erro quando o backend passa dos 30 s que ela espera (059b).
 * O login caía em "Não foi possível entrar agora" ou em "Muitas tentativas de entrada". Erros do próprio backend
 * vêm em JSON (problem+json) e seguem direto para a tela.
 */
export const servidorIniciando: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/')) {
    return next(req);
  }
  return next(req).pipe(
    retry({
      count: TENTATIVAS_SERVIDOR_INICIANDO,
      delay: (erro) =>
        respostaDaHospedagem(req, erro)
          ? timer(INTERVALO_SERVIDOR_INICIANDO_MS)
          : throwError(() => erro),
    }),
  );
};

function respostaDaHospedagem(req: HttpRequest<unknown>, erro: unknown): boolean {
  if (!(erro instanceof HttpErrorResponse) || erro.headers.get('Content-Type')?.includes('json')) {
    return false;
  }
  // O tempo da Vercel (ou do nginx) acabou: a requisição pode ter chegado ao backend, então só a leitura se repete.
  if (erro.status === 504 || erro.headers.has('x-vercel-error')) {
    return req.method === 'GET';
  }
  // A página do Render nunca chegou ao backend: repete até POST.
  return erro.status === 429 || erro.status === 502 || erro.status === 503;
}
