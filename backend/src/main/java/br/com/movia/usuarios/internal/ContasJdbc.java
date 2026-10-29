package br.com.movia.usuarios.internal;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * Contas pelas funções privilegiadas das migrações V34, V37 e V40 (ADR-029). A tabela de usuários continua
 * fechada para a aplicação (ADR-016): nada aqui lê a senha nem a marca de admin do sistema.
 */
@Component
class ContasJdbc {

	record Conta(UUID id, String nome, boolean ativo) {
	}

	/**
	 * @param senhaProvisoria ainda não fez o primeiro acesso (009, RN-6)
	 * @param soPeloSuporte tem acesso a outra empresa ou é admin do sistema, sem dizer qual (009, RN-8)
	 * @param vinculoAtivo o acesso à empresa do contexto está ativo (010, RN-1)
	 * @param desativadoEm desde quando o acesso está desativado (010, RN-2)
	 * @param contaAtiva a conta inteira está ativa (010, RN-15)
	 * @param versaoDaConta para a edição simultânea do nome (010, RN-11)
	 */
	record Pessoa(UUID id, String nome, String email, List<String> perfis, boolean senhaProvisoria,
			boolean soPeloSuporte, boolean vinculoAtivo, Instant desativadoEm, boolean contaAtiva,
			int versaoDaConta) {

		/** O primeiro perfil do vínculo: o da lista e do seletor de um perfil (050a, RN-12); nulo sem perfil. */
		String perfil() {
			return perfis.isEmpty() ? null : perfis.getFirst();
		}

		/** Aparece na lista e pode ser editada: acesso ativo e conta ativa. */
		boolean ativa() {
			return vinculoAtivo && contaAtiva;
		}

	}

	/**
	 * Um admin do sistema (demanda 046).
	 *
	 * @param desde quando recebeu a marca pela tela; nulo se recebeu direto no banco
	 */
	record Admin(UUID id, String nome, String email, boolean ativo, boolean senhaProvisoria, Instant desde) {
	}

	private final JdbcClient jdbc;

	ContasJdbc(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	Optional<Conta> porEmail(String email) {
		return jdbc.sql("select id, nome, ativo from movia.conta_por_email(?)").param(email).query(Conta.class).optional();
	}

	void criar(UUID id, String nome, String email, String senhaHash) {
		jdbc.sql("select movia.criar_conta(?, ?, ?, ?)")
			.param(id)
			.param(nome)
			.param(email)
			.param(senhaHash)
			.query((rs, linha) -> null)
			.list();
	}

	/**
	 * Pessoas com vínculo, ativo ou não, na empresa do contexto. Precisa de transação com empresa.
	 */
	List<Pessoa> daEmpresa() {
		return jdbc.sql("""
				select id, nome, email, perfis, senha_provisoria, so_pelo_suporte, vinculo_ativo, desativado_em,
				       conta_ativa, versao_da_conta
				  from movia.pessoas_da_empresa()""").query((rs, linha) -> new Pessoa(rs.getObject("id", UUID.class),
				rs.getString("nome"), rs.getString("email"), codigos(rs.getString("perfis")), rs.getBoolean("senha_provisoria"),
				rs.getBoolean("so_pelo_suporte"), rs.getBoolean("vinculo_ativo"), instante(rs.getObject("desativado_em",
						OffsetDateTime.class)), rs.getBoolean("conta_ativa"), rs.getInt("versao_da_conta"))).list();
	}

	/** A pessoa com vínculo, ativo ou não, na empresa do contexto. */
	Optional<Pessoa> daEmpresa(UUID id) {
		return daEmpresa().stream().filter(p -> p.id().equals(id)).findFirst();
	}

	/**
	 * Troca o nome (010, RN-8), só para quem tem vínculo ativo na empresa do contexto e só se a versão
	 * ainda é a lida.
	 *
	 * @return se o nome foi trocado
	 */
	boolean renomear(UUID id, int versao, String nome) {
		return jdbc.sql("select movia.renomear_conta(?, ?, ?)").params(id, versao, nome).query(Boolean.class).single();
	}

	/** Empresas em que a conta tem vínculo, ativo ou não (010, RN-17). */
	List<UUID> empresasComVinculo(UUID id) {
		return jdbc.sql("select movia.empresas_com_vinculo(?)").param(id).query(UUID.class).list();
	}

	/** Admins do sistema, em ordem de nome (demanda 046, V64). */
	List<Admin> admins() {
		return jdbc.sql("select id, nome, email, ativo, senha_provisoria, desde from movia.admins_do_sistema()")
			.query((rs, linha) -> new Admin(rs.getObject("id", UUID.class), rs.getString("nome"), rs.getString("email"),
					rs.getBoolean("ativo"), rs.getBoolean("senha_provisoria"),
					instante(rs.getObject("desde", OffsetDateTime.class))))
			.list();
	}

	/**
	 * Dá ou retira a marca de admin do sistema (demanda 046, V64). O banco confere de novo que o autor é admin
	 * do sistema e que não mexe na própria marca.
	 *
	 * @return se a marca mudou
	 */
	boolean definirAdmin(UUID id, boolean marca, UUID autor) {
		return jdbc.sql("select movia.definir_admin_do_sistema(?, ?, ?)")
			.params(id, marca, autor)
			.query(Boolean.class)
			.single();
	}

	/** Serializa alterações de vínculos com a promoção da conta (SCRUM-6). */
	void exigirContaSemMarca(UUID id) {
		boolean permite = jdbc.sql("select movia.conta_aceita_vinculos(?)").param(id).query(Boolean.class).single();
		if (!permite) {
			throw ProblemaDeUsuarios.invalido("Esta conta não aceita vínculos com clientes. Fale com o suporte Movia.");
		}
	}

	/** "trafego,manutencao" (V74) vira a lista dos códigos. */
	private static List<String> codigos(String perfis) {
		return perfis == null || perfis.isBlank() ? List.of() : List.of(perfis.split(","));
	}

	private static Instant instante(OffsetDateTime quando) {
		return quando == null ? null : quando.toInstant();
	}

	/**
	 * Nova senha provisória (009, RN-10), só para quem tem vínculo ativo na empresa do contexto.
	 *
	 * @return se a senha foi trocada
	 */
	boolean definirSenhaProvisoria(UUID id, String senhaHash) {
		return jdbc.sql("select movia.definir_senha_provisoria(?, ?)")
			.params(id, senhaHash)
			.query(Boolean.class)
			.single();
	}

	/** Empresas em que a conta tem vínculo ativo (009, RN-12). */
	List<UUID> empresasComVinculoAtivo(UUID id) {
		return jdbc.sql("select movia.empresas_com_vinculo_ativo(?)").param(id).query(UUID.class).list();
	}

}
