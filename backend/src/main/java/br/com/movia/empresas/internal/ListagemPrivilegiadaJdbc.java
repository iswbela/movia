package br.com.movia.empresas.internal;

import java.util.List;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.movia.empresas.EmpresaResumo;
import br.com.movia.empresas.ListagemPrivilegiadaDeEmpresas;

/**
 * Lê as empresas pela função {@code movia.listar_empresas()}, que roda com os direitos do dono do
 * schema e devolve só id, código, nome e situação (migração V1).
 */
@Component
class ListagemPrivilegiadaJdbc implements ListagemPrivilegiadaDeEmpresas {

	private final JdbcClient jdbc;

	ListagemPrivilegiadaJdbc(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	@Override
	public List<EmpresaResumo> listarTodas() {
		return jdbc.sql("select id, codigo, nome, ativa from movia.listar_empresas()")
			.query(EmpresaResumo.class)
			.list();
	}

}
