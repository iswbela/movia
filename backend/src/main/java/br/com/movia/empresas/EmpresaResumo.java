package br.com.movia.empresas;

import java.util.UUID;

/**
 * O mínimo de uma empresa que o caminho privilegiado de listagem pode devolver.
 */
public record EmpresaResumo(UUID id, String codigo, String nome, boolean ativa) {
}
