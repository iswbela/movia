package br.com.movia.empresas;

import java.util.List;

/**
 * Único caminho que enxerga todas as empresas, ignorando o contexto da transação.
 *
 * <p>Usado só pelo executor de jobs e pela seleção de empresa após o login. Devolve apenas
 * {@link EmpresaResumo}; qualquer outro dado de empresa continua isolado pelo banco.
 */
public interface ListagemPrivilegiadaDeEmpresas {

	List<EmpresaResumo> listarTodas();

	default List<EmpresaResumo> listarAtivas() {
		return listarTodas().stream().filter(EmpresaResumo::ativa).toList();
	}

}
