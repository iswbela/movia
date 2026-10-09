package br.com.movia.teste;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.UUID;

/**
 * Configuração de documentos para os testes (demanda 011a), com o papel dono e sempre no contexto
 * da empresa (RLS), como o seed: catálogo padrão, faixas e tipos próprios.
 */
public final class DocumentosDeTeste {

	private DocumentosDeTeste() {
	}

	/** Os 7 tipos e as faixas 15/30 do catálogo padrão (migração V16). */
	public static void criarCatalogo(UUID empresa) {
		executarNoContexto(empresa, "select movia.criar_catalogo_de_documentos(?)", empresa);
	}

	public static void definirFaixas(UUID empresa, int critico, int atencao) {
		executarNoContexto(empresa, """
				insert into movia.faixa_severidade (empresa_id, critico_dias, atencao_dias) values (?, ?, ?)
				on conflict (empresa_id) do update set critico_dias = excluded.critico_dias,
				                                       atencao_dias = excluded.atencao_dias""", empresa, critico,
				atencao);
	}

	public static UUID criarTipo(UUID empresa, String nome, String donoTipo, boolean obrigatorio,
			boolean aberturaRegistrada, int ordem) {
		UUID id = UUID.randomUUID();
		executarNoContexto(empresa, """
				insert into movia.tipo_documento (id, empresa_id, nome, dono_tipo, obrigatorio, abertura_registrada, ordem)
				values (?, ?, ?, ?, ?, ?, ?)""", id, empresa, nome, donoTipo, obrigatorio, aberturaRegistrada, ordem);
		return id;
	}

	public static void desativarTipo(UUID empresa, String nome) {
		executarNoContexto(empresa, "update movia.tipo_documento set ativo = false where nome = ?", nome);
	}

	public static UUID idDoTipo(UUID empresa, String donoTipo, String nome) {
		try (Connection c = BancoComoDono.conectar()) {
			c.setAutoCommit(false);
			try (PreparedStatement contexto = c.prepareStatement("select set_config('app.empresa_id', ?, true)");
					PreparedStatement st = c.prepareStatement(
							"select id from movia.tipo_documento where dono_tipo = ? and nome = ?")) {
				contexto.setString(1, empresa.toString());
				contexto.execute();
				st.setString(1, donoTipo);
				st.setString(2, nome);
				var rs = st.executeQuery();
				rs.next();
				UUID id = rs.getObject(1, UUID.class);
				c.commit();
				return id;
			}
		}
		catch (SQLException e) {
			throw new IllegalStateException(e);
		}
	}

	public static void executarNoContexto(UUID empresa, String sql, Object... valores) {
		try (Connection c = BancoComoDono.conectar()) {
			c.setAutoCommit(false);
			try (PreparedStatement contexto = c.prepareStatement("select set_config('app.empresa_id', ?, true)");
					PreparedStatement st = c.prepareStatement(sql)) {
				contexto.setString(1, empresa.toString());
				contexto.execute();
				for (int i = 0; i < valores.length; i++) {
					st.setObject(i + 1, valores[i]);
				}
				st.execute();
			}
			c.commit();
		}
		catch (SQLException e) {
			throw new IllegalStateException(e);
		}
	}

}
