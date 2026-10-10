package br.com.movia.usuarios.internal;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

/** Vínculos da empresa do contexto: o RLS esconde os das outras empresas. */
interface Vinculos extends JpaRepository<Vinculo, UUID> {

	/** Se a conta já tem vínculo, ativo ou não, com a empresa do contexto. */
	boolean existsByUsuarioId(UUID usuarioId);

}
