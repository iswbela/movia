package br.com.movia.frota.internal;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

interface Veiculos extends JpaRepository<Veiculo, UUID> {
}
