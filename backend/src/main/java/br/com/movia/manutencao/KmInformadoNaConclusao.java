package br.com.movia.manutencao;

import java.util.UUID;

/**
 * Km do ônibus informado ao concluir uma OS, maior que o km atual dele (demanda 024b, RN-9, item 2).
 * Publicado dentro da transação da conclusão: quem guarda o km do ônibus (a frota) o grava na mesma
 * transação, com o motivo no histórico, e uma falha desfaz a conclusão inteira. Assim a manutenção não
 * depende da frota.
 * @param motivo "Conclusão da OS-0238"
 */
public record KmInformadoNaConclusao(UUID onibus, int km, String motivo) {
}
