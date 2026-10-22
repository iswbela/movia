package br.com.movia.empresas.internal;

import java.util.UUID;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.movia.empresas.CadastroDeEmpresas;
import br.com.movia.empresas.EmpresaContexto;

/** Cria a empresa pela função {@code movia.criar_empresa} (V64), na transação de quem chama. */
@Component
class CadastroDeEmpresasJdbc implements CadastroDeEmpresas {

	private final JdbcClient jdbc;

	CadastroDeEmpresasJdbc(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	@Override
	public void criar(UUID id, String codigo, String nome, UUID autor) {
		if (!EmpresaContexto.atual().filter(id::equals).isPresent()) {
			throw new IllegalStateException("A empresa nova precisa estar no contexto da transação");
		}
		try {
			jdbc.sql("select movia.criar_empresa(?, ?, ?, ?)").params(id, codigo, nome, autor).query((rs, i) -> null).list();
		}
		catch (DuplicateKeyException emUso) {
			throw new SiglaEmUso(emUso);
		}
	}

}
