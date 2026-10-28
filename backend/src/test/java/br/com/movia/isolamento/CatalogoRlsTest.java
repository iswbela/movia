package br.com.movia.isolamento;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;

import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.TesteIntegrado;

/**
 * CA-5: toda tabela do schema com {@code empresa_id} cumpre a RN-3. Uma tabela nova que não
 * cumprir faz o teste falhar com o nome dela. Também vale para tabelas futuras.
 */
class CatalogoRlsTest extends TesteIntegrado {

	private static final String TABELAS_COM_EMPRESA = """
			select c.relname as tabela,
			       c.relrowsecurity as rls,
			       c.relforcerowsecurity as forcado,
			       exists (select 1 from pg_policies p
			                where p.schemaname = 'movia' and p.tablename = c.relname
			                  and p.cmd = 'ALL'
			                  and p.qual ~ 'empresa_id = (movia\\.)?empresa_atual\\(\\)'
			                  and p.with_check ~ 'empresa_id = (movia\\.)?empresa_atual\\(\\)') as politica,
			       exists (select 1 from pg_index i
			                 join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
			                where i.indrelid = c.oid and a.attname = 'empresa_id') as indice
			  from pg_class c
			  join pg_namespace n on n.oid = c.relnamespace
			 where n.nspname = 'movia' and c.relkind in ('r', 'p')
			   and exists (select 1 from pg_attribute a
			                where a.attrelid = c.oid and a.attname = 'empresa_id' and not a.attisdropped)
			 order by c.relname
			""";

	@Test
	void ca5_todaTabelaComEmpresaIdTemRlsForcadoPoliticaEIndice() throws SQLException {
		List<String> tabelas = new ArrayList<>();
		List<String> problemas = new ArrayList<>();

		try (Connection c = BancoComoDono.conectar(); Statement st = c.createStatement();
				ResultSet rs = st.executeQuery(TABELAS_COM_EMPRESA)) {
			while (rs.next()) {
				String tabela = rs.getString("tabela");
				tabelas.add(tabela);
				if (!rs.getBoolean("rls")) {
					problemas.add(tabela + ": RLS não habilitado");
				}
				if (!rs.getBoolean("forcado")) {
					problemas.add(tabela + ": RLS não forçado (FORCE)");
				}
				if (!rs.getBoolean("politica")) {
					problemas.add(tabela + ": sem política USING/WITH CHECK por movia.empresa_atual()");
				}
				if (!rs.getBoolean("indice")) {
					problemas.add(tabela + ": sem índice começando por empresa_id");
				}
			}
		}

		assertThat(tabelas).as("o teste precisa enxergar as tabelas de negócio").contains("amostra", "vinculo", "historico", "amostra_auditavel", "veiculo", "motorista",
				"tipo_documento", "faixa_severidade", "documento", "documento_arquivo_anterior", "cliente", "contrato", "linha", "ponto_embarque", "escala_padrao", "passageiro",
				"contrato_turno", "viagem", "viagem_trecho", "ocorrencia", "ocorrencia_evento", "ordem_servico",
				"plano_preventivo", "ordem_servico_plano", "ausencia_motorista", "medicao", "medicao_item", "medicao_falha",
				"medicao_evento", "conta_receber", "conta_pagar", "saldo_bancario", "rentabilidade_custo",
				"rentabilidade_frota", "rentabilidade_premissa", "conta_cobranca", "garagem",
				"escala_alteracao", "escala_envio", "pendencia", "importacao", "empresa_dados", "empresa_logo",
				"preventiva_limite", "conferencia_de_prazos", "resumo_escolha", "resumo_fotografia", "perfil", "perfil_permissao",
				"vinculo_perfil",
				"resumo_envio", "fadiga_evento", "fadiga_video", "fadiga_integracao", "fadiga_limite", "ponto_regra",
				"ponto_importacao", "ponto_batida", "ponto_ajuste", "ponto_fechamento", "contrato_veiculo",
				"linha_horario", "cargo");
		assertThat(problemas).as("tabelas que descumprem a RN-3").isEmpty();
	}

	@Test
	void ca5_contextoDaPoliticaVemDeAppEmpresaId() throws SQLException {
		try (Connection c = BancoComoDono.conectar(); Statement st = c.createStatement();
				ResultSet rs = st.executeQuery("select pg_get_functiondef('movia.empresa_atual()'::regprocedure)")) {
			rs.next();
			assertThat(rs.getString(1)).contains("current_setting('app.empresa_id', true)");
		}
	}

	@Test
	void ca5_tabelaDeEmpresasTambemTemRlsForcado() throws SQLException {
		try (Connection c = BancoComoDono.conectar(); Statement st = c.createStatement();
				ResultSet rs = st.executeQuery("""
						select relrowsecurity, relforcerowsecurity from pg_class
						 where oid = 'movia.empresa'::regclass""")) {
			rs.next();
			assertThat(rs.getBoolean(1)).isTrue();
			assertThat(rs.getBoolean(2)).isTrue();
		}
	}

}
