import { HttpTestingController } from '@angular/common/http/testing';

import { ProblemaDoOnibus } from './problemas-do-onibus';

/** A aba Problemas (037c) carrega junto com a ficha; nos testes de outras demandas ela responde vazia. */
export function responderProblemas(http: HttpTestingController, itens: ProblemaDoOnibus[] = []): void {
  http.match((r) => /\/api\/onibus\/[^/]+\/problemas$/.test(r.url)).forEach((r) => r.flush(itens));
}

/** A OC-0405 do 1009, em andamento (seed da IML). */
export const OC_0405: ProblemaDoOnibus = {
  origem: 'ocorrencia',
  id: 'oc-0405',
  data: '2026-10-06',
  hora: '05:28',
  tipo: 'quebra',
  numero: 'OC-0405',
  categoria: null,
  descricao:
    'Pane elétrica: ônibus 1009 não ligou após a parada no ponto 2 (Av. Babita Camargos, 800). 21 passageiros já embarcados esperaram o reserva 1007; os demais foram buscados nos pontos 3 e 4. Guincho acionado.',
  situacao: 'andamento',
};
