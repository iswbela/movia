package br.com.movia.auditados;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

public interface AmostrasQueFalham extends JpaRepository<AmostraQueFalhaNoHistorico, UUID> {
}
