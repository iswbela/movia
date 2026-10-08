package br.com.movia.documentos.internal;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

interface Documentos extends JpaRepository<Documento, UUID> {

	List<Documento> findByDonoTipoAndDonoIdInAndAtualTrue(String donoTipo, Collection<UUID> donos);

	Optional<Documento> findByDonoTipoAndDonoIdAndTipoIdAndAtualTrue(String donoTipo, UUID donoId, UUID tipoId);

}
