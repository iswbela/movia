package br.com.movia.isolamento;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface AmostraRepository extends JpaRepository<Amostra, UUID> {

	@Modifying
	@Query("update Amostra a set a.descricao = :descricao where a.id = :id")
	int alterarDescricao(UUID id, String descricao);

	@Modifying
	@Query("delete from Amostra a where a.id = :id")
	int excluir(UUID id);

}
