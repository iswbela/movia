package br.com.movia.importacao.internal;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.movia.importacao.ImportadorDePlanilha.Cadastrado;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * O registro de cada importação concluída (RN-20), em {@code movia.importacao} (V46), na empresa do
 * contexto (RLS). A aplicação só insere e lê: o registro nunca é alterado nem apagado.
 */
@Component
class RegistroDasImportacoes {

	/** Uma linha que ficou de fora: o nº, a identificação como estava na planilha e as mensagens. */
	record LinhaComErro(int linha, List<String> identificacao, List<String> mensagens) {
	}

	record Novo(UUID empresaId, String oQue, Instant importadoEm, UUID autorId, String autorNome, String arquivo,
			String aba, int linhasLidas, int jaCadastrados, List<Cadastrado> cadastrados,
			List<LinhaComErro> linhasComErro) {
	}

	record Resumo(UUID id, Instant importadoEm, String autorNome, String arquivo, String aba, int linhasLidas,
			int cadastrados, int jaCadastrados, int comErro) {
	}

	record Detalhe(Resumo resumo, List<Cadastrado> cadastrados, List<LinhaComErro> linhasComErro) {
	}

	private static final TypeReference<List<Cadastrado>> CADASTRADOS = new TypeReference<>() {
	};

	private static final TypeReference<List<LinhaComErro>> LINHAS = new TypeReference<>() {
	};

	private static final String COLUNAS = """
			id, importado_em, autor_nome, arquivo, aba, linhas_lidas, cadastrados, ja_cadastrados, com_erro""";

	private final JdbcClient jdbc;
	private final JsonMapper json;

	RegistroDasImportacoes(JdbcClient jdbc, JsonMapper json) {
		this.jdbc = jdbc;
		this.json = json;
	}

	UUID registrar(Novo n) {
		UUID id = UUID.randomUUID();
		jdbc.sql("""
				insert into movia.importacao (id, empresa_id, o_que, importado_em, autor_id, autor_nome, arquivo, aba,
				                              linhas_lidas, cadastrados, ja_cadastrados, com_erro, lista_cadastrados,
				                              linhas_com_erro)
				values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?::jsonb)""")
			.param(id)
			.param(n.empresaId())
			.param(n.oQue())
			.param(OffsetDateTime.ofInstant(n.importadoEm(), ZoneOffset.UTC))
			.param(n.autorId())
			.param(n.autorNome())
			.param(n.arquivo())
			.param(n.aba())
			.param(n.linhasLidas())
			.param(n.cadastrados().size())
			.param(n.jaCadastrados())
			.param(n.linhasComErro().size())
			.param(json.writeValueAsString(n.cadastrados()))
			.param(json.writeValueAsString(n.linhasComErro()))
			.update();
		return id;
	}

	/** As mais recentes da empresa do contexto, da mais nova para a mais antiga. */
	List<Resumo> ultimas(String oQue, int quantas) {
		return jdbc.sql("select " + COLUNAS + " from movia.importacao where o_que = ? order by importado_em desc, id limit ?")
			.param(oQue)
			.param(quantas)
			.query((rs, n) -> resumo(rs))
			.list();
	}

	Optional<Detalhe> detalhe(String oQue, UUID id) {
		return jdbc.sql("select " + COLUNAS + ", lista_cadastrados, linhas_com_erro from movia.importacao "
				+ "where o_que = ? and id = ?")
			.param(oQue)
			.param(id)
			.query((rs, n) -> new Detalhe(resumo(rs), json.readValue(rs.getString("lista_cadastrados"), CADASTRADOS),
					json.readValue(rs.getString("linhas_com_erro"), LINHAS)))
			.optional();
	}

	private static Resumo resumo(ResultSet rs) throws SQLException {
		return new Resumo(rs.getObject("id", UUID.class), rs.getObject("importado_em", OffsetDateTime.class).toInstant(),
				rs.getString("autor_nome"), rs.getString("arquivo"), rs.getString("aba"), rs.getInt("linhas_lidas"),
				rs.getInt("cadastrados"), rs.getInt("ja_cadastrados"), rs.getInt("com_erro"));
	}

}
