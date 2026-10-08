package br.com.movia.documentos.internal;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

interface Faixas extends JpaRepository<FaixasDeSeveridade, UUID> {
}
