import { EnvioMarcado } from './escala-api';
import { emLista } from './troca';

/** A frase fixa da prévia: o Movia não tem API de WhatsApp (015c, RN-5) [HIPÓTESE no texto]. */
export const NOTA_DO_ENVIO = 'O Movia não envia sozinho: copie ou abra o WhatsApp e envie.';

/** A dica do botão desabilitado (015c, RN-1). */
export const NADA_A_ENVIAR = 'Nenhuma alteração para enviar';

/** "Enviar alterações (3)"; sem nenhuma, sem número (RN-1). */
export function rotuloDoEnvio(naoEnviadas: number): string {
  return naoEnviadas > 0
    ? `Enviar alterações (${naoEnviadas.toLocaleString('pt-BR')})`
    : 'Enviar alterações';
}

/**
 * A situação à direita dos chips (015c, RN-2; 036, RN-4): "3 alterações ainda não enviadas aos
 * motoristas", "3 alterações enviadas hoje · tudo enviado" (a soma do dia) ou nada.
 */
export function situacaoDoEnvio(
  naoEnviadas: number,
  enviadasHoje: number,
): { pendente: boolean; texto: string } | null {
  if (naoEnviadas > 0) {
    return {
      pendente: true,
      texto:
        naoEnviadas === 1
          ? '1 alteração ainda não enviada aos motoristas'
          : `${naoEnviadas.toLocaleString('pt-BR')} alterações ainda não enviadas aos motoristas`,
    };
  }
  if (enviadasHoje > 0) {
    return {
      pendente: false,
      texto: `${enviadasHoje === 1 ? '1 alteração enviada' : `${enviadasHoje.toLocaleString('pt-BR')} alterações enviadas`} hoje · tudo enviado`,
    };
  }
  return null;
}

/** "2 motoristas afetados." */
export function afetados(n: number): string {
  return n === 1 ? '1 motorista afetado.' : `${n.toLocaleString('pt-BR')} motoristas afetados.`;
}

/**
 * O rodapé do diálogo de envio, como no design (036, RN-14): "Os outros 2 alertas continuam pendentes —
 * não impedem este envio.", "O outro alerta continua pendente — não impede este envio." ou "Não há outros
 * alertas pendentes.".
 */
export function alertasPendentes(n: number): string {
  if (n <= 0) {
    return 'Não há outros alertas pendentes.';
  }
  return n === 1
    ? 'O outro alerta continua pendente — não impede este envio.'
    : `Os outros ${n.toLocaleString('pt-BR')} alertas continuam pendentes — não impedem este envio.`;
}

/**
 * O aviso depois de marcar (RN-6): "✓ 3 alterações marcadas como enviadas a Bruno Carvalho e Vinícius
 * Lima. Ficam 2 alertas." ou "… Nenhum alerta pendente.".
 */
export function avisoDoEnvio(e: EnvioMarcado): string {
  const marcadas =
    e.quantidade === 1
      ? '1 alteração marcada como enviada'
      : `${e.quantidade.toLocaleString('pt-BR')} alterações marcadas como enviadas`;
  const ficam =
    e.alertas === 0
      ? 'Nenhum alerta pendente.'
      : e.alertas === 1
        ? 'Fica 1 alerta.'
        : `Ficam ${e.alertas.toLocaleString('pt-BR')} alertas.`;
  return `✓ ${marcadas} a ${emLista(e.motoristas)}. ${ficam}`;
}
