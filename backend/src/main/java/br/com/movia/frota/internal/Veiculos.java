package br.com.movia.frota.internal;

import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

interface Veiculos extends JpaRepository<Veiculo, UUID> {

	/** Na empresa do contexto (RLS), contando os desativados. */
	Optional<Veiculo> findByPrefixo(String prefixo);

	/** Na empresa do contexto (RLS), contando os desativados. */
	Optional<Veiculo> findByPlaca(String placa);

	Optional<Veiculo> findByRenavam(String renavam);

	Optional<Veiculo> findByChassi(String chassi);

}
