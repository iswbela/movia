package br.com.movia.motoristas.internal;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

interface Cargos extends JpaRepository<Cargo, UUID> {

	/** Os cargos que valem (não excluídos), da empresa do contexto (RLS). */
	List<Cargo> findByExcluidoEmIsNull();

	/**
	 * O cargo para gravar num operador, com trava compartilhada até o fim da transação: a exclusão do
	 * mesmo cargo espera, e não exclui um cargo que acabou de ganhar um operador.
	 */
	@Lock(LockModeType.PESSIMISTIC_READ)
	@Query("select c from Cargo c where c.id = ?1")
	Optional<Cargo> travarParaUsar(UUID id);

	/** O cargo para renomear ou excluir, com trava exclusiva até o fim da transação. */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select c from Cargo c where c.id = ?1")
	Optional<Cargo> travarParaMudar(UUID id);

	@Query("select c from Cargo c where c.padrao = ?1")
	Optional<Cargo> padrao(String padrao);

}
