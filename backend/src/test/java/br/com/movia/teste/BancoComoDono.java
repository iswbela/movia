package br.com.movia.teste;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Cria empresas de teste com o papel dono, sempre respeitando o RLS: cada empresa é inserida no
 * próprio contexto, como no seed (RN-10). A aplicação não tem permissão de cadastrar empresas.
 */
public final class BancoComoDono {

	private static final AtomicInteger SEQUENCIA = new AtomicInteger();

	private BancoComoDono() {
	}

	public static UUID criarEmpresa(boolean ativa) {
		UUID id = UUID.randomUUID();
		int n = SEQUENCIA.getAndIncrement();
		String codigo = "T" + (char) ('A' + n / 26 % 26) + (char) ('A' + n % 26);
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			try (PreparedStatement contexto = c.prepareStatement("select set_config('app.empresa_id', ?, true)");
					PreparedStatement insert = c.prepareStatement(
							"insert into movia.empresa (id, codigo, nome, ativa) values (?, ?, ?, ?)")) {
				contexto.setString(1, id.toString());
				contexto.execute();
				insert.setObject(1, id);
				insert.setString(2, codigo);
				insert.setString(3, "Empresa de teste " + codigo);
				insert.setBoolean(4, ativa);
				insert.executeUpdate();
			}
			c.commit();
			return id;
		}
		catch (SQLException e) {
			throw new IllegalStateException(e);
		}
	}

	public static Connection conectar() throws SQLException {
		return DriverManager.getConnection(PostgresDeTeste.container().getJdbcUrl(), PostgresDeTeste.PAPEL_DONO,
				PostgresDeTeste.SENHA_DONO);
	}

}
