package br.com.movia.escala.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.TesteIntegrado;

/**
 * Demanda 051b, CA-9: quando a escala de B monta os livres, só lê operadores de B, e só os do cargo Motorista. A
 * função {@code movia.dirige} roda com o RLS de quem chama: o cargo de A, no contexto de B, não é Motorista.
 */
class SoMotoristasNaEscalaIsolamentoTest extends TesteIntegrado {

	@Autowired
	LeituraDoDia leitura;

	@Autowired
	TransactionTemplate transacao;

	@Autowired
	JdbcClient jdbc;

	/** Um operador gravado direto no banco, no contexto da empresa, com o cargo padrão dado. */
	static UUID operador(UUID empresa, String nome, String cpf, String padrao) throws Exception {
		UUID id = UUID.randomUUID();
		try (Connection c = BancoComoDono.conectar()) {
			c.setAutoCommit(false);
			try (PreparedStatement ctx = c.prepareStatement("select set_config('app.empresa_id', ?, true)");
					PreparedStatement st = c.prepareStatement("""
							insert into movia.motorista (id, empresa_id, nome, cpf, telefone, cnh_numero, cnh_categoria,
							    cargo_id)
							values (?, ?, ?, ?, '31987654321', null, null,
							        (select id from movia.cargo where padrao = ?))""")) {
				ctx.setString(1, empresa.toString());
				ctx.execute();
				st.setObject(1, id);
				st.setObject(2, empresa);
				st.setString(3, nome);
				st.setString(4, cpf);
				st.setString(5, padrao);
				st.executeUpdate();
			}
			c.commit();
		}
		return id;
	}

	@Test
	void ca9_osLivresDeBSoTemOsMotoristasDeB() throws Exception {
		UUID a = BancoComoDono.criarEmpresa(true);
		UUID b = BancoComoDono.criarEmpresa(true);
		UUID motoristaDeA = operador(a, "Motorista de A", "52998224725", "motorista");
		UUID motoristaDeB = operador(b, "Motorista de B", "11144477735", "motorista");
		UUID mecanicoDeB = operador(b, "Mecânico de B", "52998224725", "mecanico");

		List<UUID> naEscalaDeB = EmpresaContexto.executarComo(b, () -> transacao.execute(s -> leitura
			.ler(LocalDate.now())
			.quadro()
			.motoristas()
			.stream()
			.map(CalculoDosCandidatos.MotoristaDaEmpresa::id)
			.toList()));
		assertThat(naEscalaDeB).containsExactly(motoristaDeB);

		// Pela consulta nativa no contexto de B: só os operadores de B, e o cargo de A não é Motorista ali.
		List<UUID> queDirigemEmB = EmpresaContexto.executarComo(b, () -> transacao.execute(s -> jdbc
			.sql("select id from movia.motorista where movia.dirige(cargo_id)")
			.query(UUID.class)
			.list()));
		assertThat(queDirigemEmB).containsExactly(motoristaDeB).doesNotContain(motoristaDeA, mecanicoDeB);
		UUID cargoDeA = EmpresaContexto.executarComo(a, () -> transacao.execute(s -> jdbc
			.sql("select cargo_id from movia.motorista where id = ?")
			.param(motoristaDeA)
			.query(UUID.class)
			.single()));
		Boolean dirigeEmB = EmpresaContexto.executarComo(b, () -> transacao.execute(s -> jdbc
			.sql("select movia.dirige(?)")
			.param(cargoDeA)
			.query(Boolean.class)
			.single()));
		assertThat(dirigeEmB).isFalse();
		// No contexto de A, o mesmo cargo é o Motorista.
		Boolean dirigeEmA = EmpresaContexto.executarComo(a, () -> transacao.execute(s -> jdbc
			.sql("select movia.dirige(?)")
			.param(cargoDeA)
			.query(Boolean.class)
			.single()));
		assertThat(dirigeEmA).isTrue();
		// O operador de outro cargo de B também não é "um motorista" para a troca.
		Boolean naoDirige = EmpresaContexto.executarComo(b,
				() -> transacao.execute(s -> leitura.operadorQueNaoDirige(mecanicoDeB)));
		assertThat(naoDirige).isTrue();
		Boolean deA = EmpresaContexto.executarComo(b,
				() -> transacao.execute(s -> leitura.operadorQueNaoDirige(motoristaDeA)));
		assertThat(deA).as("o operador de A não existe no contexto de B").isFalse();
	}

}
