package br.com.movia.documentos.internal;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

interface TiposDeDocumento extends JpaRepository<TipoDeDocumento, UUID> {

	List<TipoDeDocumento> findByDonoTipoAndAtivoTrueOrderByOrdemAscNomeAsc(String donoTipo);

}
