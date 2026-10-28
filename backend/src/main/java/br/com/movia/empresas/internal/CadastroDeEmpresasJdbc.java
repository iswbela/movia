package br.com.movia.empresas.internal;

import java.sql.Timestamp;
import java.util.UUID;

import org.springframework.dao.DataAccessException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.movia.empresas.CadastroDeEmpresas;
import br.com.movia.empresas.EmpresaContexto;

/**
 * Cria a empresa pela função {@code movia.criar_empresa} (V64) e muda a situação dela pela
 * {@code movia.definir_situacao_da_empresa} (V78), na transação de quem chama.
 */
@Component
class CadastroDeEmpresasJdbc implements CadastroDeEmpresas {

	private final JdbcClient jdbc;

	CadastroDeEmpresasJdbc(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	@Override
	public void criar(UUID id, String codigo, String nome, UUID autor) {
		exigirNoContexto(id);
		try {
			jdbc.sql("select movia.criar_empresa(?, ?, ?, ?)").params(id, codigo, nome, autor).query((rs, i) -> null).list();
		}
		catch (DuplicateKeyException emUso) {
			throw new SiglaEmUso(emUso);
		}
	}

	@Override
	public Situacao situacao() {
		return jdbc.sql("select ativa, inativa_desde, inativada_por, motivo_da_inativacao from movia.empresa")
			.query((rs, i) -> {
				Timestamp desde = rs.getTimestamp("inativa_desde");
				return new Situacao(rs.getBoolean("ativa"), desde == null ? null : desde.toInstant(),
						rs.getString("inativada_por"), rs.getString("motivo_da_inativacao"));
			})
			.single();
	}

	@Override
	public boolean inativar(UUID id, UUID autor, String motivo) {
		exigirNoContexto(id);
		try {
			return definir(id, false, autor, motivo);
		}
		catch (DataAccessException erro) {
			if (String.valueOf(erro.getMostSpecificCause().getMessage()).contains("ultimo_cliente_ativo")) {
				throw new UltimaAtiva(erro);
			}
			throw erro;
		}
	}

	@Override
	public boolean reativar(UUID id, UUID autor) {
		exigirNoContexto(id);
		return definir(id, true, autor, null);
	}

	private boolean definir(UUID id, boolean ativa, UUID autor, String motivo) {
		return Boolean.TRUE.equals(jdbc.sql("select movia.definir_situacao_da_empresa(?, ?, ?, ?)")
			.params(id, ativa, autor, motivo)
			.query(Boolean.class)
			.single());
	}

	private static void exigirNoContexto(UUID id) {
		if (!EmpresaContexto.atual().filter(id::equals).isPresent()) {
			throw new IllegalStateException("A empresa precisa estar no contexto da transação");
		}
	}

}
