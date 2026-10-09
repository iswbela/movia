package br.com.movia.documentos.internal;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

interface ArquivosAnteriores extends JpaRepository<ArquivoAnterior, UUID> {

	List<ArquivoAnterior> findByDocumentoId(UUID documentoId);

}
