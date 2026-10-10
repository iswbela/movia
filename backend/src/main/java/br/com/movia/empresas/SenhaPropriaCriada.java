package br.com.movia.empresas;

import java.util.UUID;

/**
 * A pessoa trocou a senha provisória pela própria senha no primeiro acesso (demanda 009, RN-5).
 * Publicado dentro da transação da troca, com a sessão da pessoa ainda no contexto: quem ouve e
 * falha desfaz a troca. Não leva a senha.
 */
public record SenhaPropriaCriada(UUID usuarioId) {
}
