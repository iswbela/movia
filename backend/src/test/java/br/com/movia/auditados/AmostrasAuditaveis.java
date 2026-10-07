package br.com.movia.auditados;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

public interface AmostrasAuditaveis extends JpaRepository<AmostraAuditavel, UUID> {
}
