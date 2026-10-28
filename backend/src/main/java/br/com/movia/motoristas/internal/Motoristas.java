package br.com.movia.motoristas.internal;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface Motoristas extends JpaRepository<Motorista, UUID> {

	Optional<Motorista> findByCpf(String cpf);

	Optional<Motorista> findByCnhNumero(String cnhNumero);

	/** Operadores com o cargo, ativos e desativados (051a, RN-4: só exclui o cargo sem nenhum). */
	long countByCargoId(UUID cargoId);

	/** Quantos operadores ativos tem cada cargo: [cargoId, quantidade]. */
	@Query("select m.cargoId, count(m) from Motorista m where m.ativo = true group by m.cargoId")
	List<Object[]> ativosPorCargo();

}
