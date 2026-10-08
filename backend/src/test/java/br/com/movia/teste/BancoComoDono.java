package br.com.movia.teste;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;

/**
 * Cria empresas, usuários e vínculos de teste com o papel dono, sempre respeitando o RLS: cada
 * linha de empresa e de vínculo é inserida no contexto da própria empresa, como no seed (RN-10).
 * A aplicação não tem permissão de cadastrar empresas nem usuários.
 */
public final class BancoComoDono {

	private static final AtomicInteger SEQUENCIA = new AtomicInteger();
	private static final PasswordEncoder SENHAS = PasswordEncoderFactories.createDelegatingPasswordEncoder();

	private BancoComoDono() {
	}

	public static UUID criarEmpresa(boolean ativa) {
		return criarEmpresa(null, ativa);
	}

	/** Cria a empresa com o nome dado (ou um nome gerado) e um código único de 3 letras. */
	public static UUID criarEmpresa(String nome, boolean ativa) {
		UUID id = UUID.randomUUID();
		int n = SEQUENCIA.getAndIncrement();
		String codigo = "T" + (char) ('A' + n / 26 % 26) + (char) ('A' + n % 26);
		executarNoContexto(id, "insert into movia.empresa (id, codigo, nome, ativa) values (?, ?, ?, ?)", id, codigo,
				nome != null ? nome : "Empresa de teste " + codigo, ativa);
		return id;
	}

	public static String codigoDa(UUID empresa) {
		try (Connection c = conectar(); PreparedStatement st = c.prepareStatement(
				"select codigo from movia.listar_empresas() where id = ?")) {
			st.setObject(1, empresa);
			var rs = st.executeQuery();
			rs.next();
			return rs.getString(1);
		}
		catch (SQLException e) {
			throw new IllegalStateException(e);
		}
	}

	public static UUID criarUsuario(String nome, String email, String senha, boolean ativo) {
		UUID id = UUID.randomUUID();
		try (Connection c = conectar(); PreparedStatement st = c.prepareStatement(
				"insert into movia.usuario (id, nome, email, senha_hash, ativo) values (?, ?, ?, ?, ?)")) {
			st.setObject(1, id);
			st.setString(2, nome);
			st.setString(3, email);
			st.setString(4, SENHAS.encode(senha));
			st.setBoolean(5, ativo);
			st.executeUpdate();
			return id;
		}
		catch (SQLException e) {
			throw new IllegalStateException(e);
		}
	}

	/** Dá ou retira a marca de admin do sistema, como a equipe Movia faz direto no banco (ADR-020). */
	public static void marcarAdminDoSistema(UUID usuario, boolean marca) {
		try (Connection c = conectar();
				PreparedStatement st = c.prepareStatement("update movia.usuario set admin_sistema = ? where id = ?")) {
			st.setBoolean(1, marca);
			st.setObject(2, usuario);
			st.executeUpdate();
		}
		catch (SQLException e) {
			throw new IllegalStateException(e);
		}
	}

	public static boolean ehAdminDoSistema(UUID usuario) {
		try (Connection c = conectar();
				PreparedStatement st = c.prepareStatement("select admin_sistema from movia.usuario where id = ?")) {
			st.setObject(1, usuario);
			var rs = st.executeQuery();
			rs.next();
			return rs.getBoolean(1);
		}
		catch (SQLException e) {
			throw new IllegalStateException(e);
		}
	}

	public static void vincular(UUID empresa, UUID usuario, String perfil, boolean ativo) {
		executarNoContexto(empresa,
				"insert into movia.vinculo (id, empresa_id, usuario_id, perfil, ativo) values (?, ?, ?, ?, ?)",
				UUID.randomUUID(), empresa, usuario, perfil, ativo);
	}

	public static String hashDaSenha(UUID usuario) {
		try (Connection c = conectar();
				PreparedStatement st = c.prepareStatement("select senha_hash from movia.usuario where id = ?")) {
			st.setObject(1, usuario);
			var rs = st.executeQuery();
			rs.next();
			return rs.getString(1);
		}
		catch (SQLException e) {
			throw new IllegalStateException(e);
		}
	}

	public static Connection conectar() throws SQLException {
		return DriverManager.getConnection(PostgresDeTeste.container().getJdbcUrl(), PostgresDeTeste.PAPEL_DONO,
				PostgresDeTeste.SENHA_DONO);
	}

	private static void executarNoContexto(UUID empresa, String sql, Object... valores) {
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			try (PreparedStatement contexto = c.prepareStatement("select set_config('app.empresa_id', ?, true)");
					PreparedStatement st = c.prepareStatement(sql)) {
				contexto.setString(1, empresa.toString());
				contexto.execute();
				for (int i = 0; i < valores.length; i++) {
					st.setObject(i + 1, valores[i]);
				}
				st.executeUpdate();
			}
			c.commit();
		}
		catch (SQLException e) {
			throw new IllegalStateException(e);
		}
	}

}
