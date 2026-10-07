package br.com.movia.isolamento;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import jakarta.persistence.EntityManager;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.EmpresaResumo;
import br.com.movia.empresas.ListagemPrivilegiadaDeEmpresas;
import br.com.movia.teste.TesteIntegrado;

/**
 * Prova, contra o Postgres real, que a empresa B não lê nem altera dados da empresa A.
 * Este teste nunca é desligado nem marcado como ignorado (RN-10, CA-14).
 */
class IsolamentoEntreEmpresasTest extends TesteIntegrado {

	@Autowired
	AmostraRepository amostras;

	@Autowired
	TransactionTemplate transacao;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	EntityManager em;

	@Autowired
	ListagemPrivilegiadaDeEmpresas listagem;

	CenarioDeIsolamento cenario;

	@BeforeEach
	void criarEmpresasAeB() {
		cenario = CenarioDeIsolamento.criar(amostras, transacao);
	}

	@Test
	void ca6_semContextoNenhumaLinhaEhLidaENenhumaInsercaoEhAceita() {
		List<Amostra> lidas = transacao.execute(s -> amostras.findAll());
		Long amostrasVisiveis = transacao
			.execute(s -> jdbc.sql("select count(*) from movia.amostra").query(Long.class).single());
		Long empresasVisiveis = transacao
			.execute(s -> jdbc.sql("select count(*) from movia.empresa").query(Long.class).single());
		assertThat(lidas).isEmpty();
		assertThat(amostrasVisiveis).isZero();
		assertThat(empresasVisiveis).isZero();

		assertThatThrownBy(() -> transacao.executeWithoutResult(
				s -> amostras.saveAndFlush(new Amostra(cenario.empresaA(), "sem contexto"))))
			.isInstanceOf(DataAccessException.class)
			.hasStackTraceContaining("row-level security");
	}

	@Test
	void ca7_noContextoDeBAListaTemSoBEABuscaPorIdDeANaoEncontra() {
		EmpresaContexto.executarComo(cenario.empresaB(), () -> transacao.executeWithoutResult(s -> {
			List<Amostra> todos = amostras.findAll();
			assertThat(todos).extracting(Amostra::getEmpresaId).containsOnly(cenario.empresaB());
			assertThat(todos).extracting(Amostra::getId).contains(cenario.registroB());
			assertThat(amostras.findById(cenario.registroA())).isEmpty();
		}));
	}

	@Test
	void ca8_noContextoDeBAlterarEExcluirOQueEhDeANaoAfetaNadaEInserirParaAEhRejeitado() {
		EmpresaContexto.executarComo(cenario.empresaB(), () -> transacao.executeWithoutResult(s -> {
			assertThat(amostras.alterarDescricao(cenario.registroA(), "alterado por B")).isZero();
			assertThat(amostras.excluir(cenario.registroA())).isZero();
		}));

		assertThatThrownBy(() -> EmpresaContexto.executarComo(cenario.empresaB(), () -> transacao
			.executeWithoutResult(s -> amostras.saveAndFlush(new Amostra(cenario.empresaA(), "B gravando para A")))))
			.isInstanceOf(DataAccessException.class)
			.hasStackTraceContaining("row-level security");

		EmpresaContexto.executarComo(cenario.empresaA(), () -> transacao.executeWithoutResult(s -> {
			assertThat(amostras.findById(cenario.registroA())).get()
				.extracting(Amostra::getDescricao)
				.isEqualTo("registro da empresa A");
			assertThat(amostras.findAll()).extracting(Amostra::getEmpresaId).containsOnly(cenario.empresaA());
		}));
	}

	@Test
	void ca9_queryNativaSemFiltroNoContextoDeBSoVeEAlteraLinhasDeB() {
		EmpresaContexto.executarComo(cenario.empresaB(), () -> transacao.executeWithoutResult(s -> {
			List<Map<String, Object>> linhas = jdbc.sql("select * from movia.amostra").query().listOfRows();
			assertThat(linhas).extracting(l -> l.get("empresa_id")).containsOnly(cenario.empresaB());

			@SuppressWarnings("unchecked")
			List<Object[]> viaJpa = em.createNativeQuery("select id, empresa_id from movia.amostra").getResultList();
			assertThat(viaJpa).extracting(l -> l[1]).containsOnly(cenario.empresaB());

			int alteradas = jdbc.sql("update movia.amostra set descricao = 'update nativo de B'").update();
			assertThat(alteradas).isEqualTo(linhas.size());
		}));

		EmpresaContexto.executarComo(cenario.empresaA(), () -> transacao.executeWithoutResult(s -> {
			String descricaoA = jdbc.sql("select descricao from movia.amostra where id = ?")
				.param(cenario.registroA())
				.query(String.class)
				.single();
			assertThat(descricaoA).isEqualTo("registro da empresa A");
		}));
	}

	@Test
	void ca13_tabelaDeEmpresasSoMostraAPropriaEAListagemPrivilegiadaMostraTodasComOMinimo() {
		EmpresaContexto.executarComo(cenario.empresaB(), () -> transacao.executeWithoutResult(s -> {
			List<UUID> visiveis = jdbc.sql("select id from movia.empresa").query(UUID.class).list();
			assertThat(visiveis).containsExactly(cenario.empresaB());

			List<EmpresaResumo> todas = listagem.listarTodas();
			assertThat(todas).extracting(EmpresaResumo::id).contains(cenario.empresaA(), cenario.empresaB());
		}));

		assertThat(EmpresaResumo.class.getRecordComponents())
			.extracting(c -> c.getName())
			.containsExactly("id", "codigo", "nome", "ativa");
	}

	@Test
	void ca13_aAplicacaoNaoConsegueCadastrarEmpresas() {
		UUID nova = UUID.randomUUID();
		assertThatThrownBy(() -> EmpresaContexto.executarComo(nova, () -> transacao.executeWithoutResult(
				s -> jdbc.sql("insert into movia.empresa (id, codigo, nome) values (?, 'ZZZ', 'Intrusa')")
					.param(nova)
					.update())))
			.isInstanceOf(DataAccessException.class)
			.hasStackTraceContaining("permission denied");
	}

}
