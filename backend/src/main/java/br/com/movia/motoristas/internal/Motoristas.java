package br.com.movia.motoristas.internal;

import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

interface Motoristas extends JpaRepository<Motorista, UUID> {

	Optional<Motorista> findByCpf(String cpf);

	Optional<Motorista> findByCnhNumero(String cnhNumero);

}
