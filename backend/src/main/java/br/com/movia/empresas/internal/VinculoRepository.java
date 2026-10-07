package br.com.movia.empresas.internal;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

interface VinculoRepository extends JpaRepository<Vinculo, UUID> {
}
