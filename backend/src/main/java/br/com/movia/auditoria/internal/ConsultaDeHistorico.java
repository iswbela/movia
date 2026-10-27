package br.com.movia.auditoria.internal;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.auditoria.Operacao;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

@Component
class ConsultaDeHistorico implements HistoricoDeRegistros {

	private static final TypeReference<List<Alteracao>> LISTA_DE_ALTERACOES = new TypeReference<>() {
	};

	private static final TypeReference<Map<String, String>> MAPA_DE_TEXTO = new TypeReference<>() {
	};

	private final JdbcClient jdbc;
	private final JsonMapper json;

	ConsultaDeHistorico(JdbcClient jdbc, JsonMapper json) {
		this.jdbc = jdbc;
		this.json = json;
	}

	@Override
	public Pagina consultar(String entidade, UUID registroId, int pagina, int tamanho) {
		return consultar(entidade, registroId, pagina, tamanho, "");
	}

	@Override
	public Pagina consultarAlteracoes(String entidade, UUID registroId, int pagina, int tamanho) {
		return consultar(entidade, registroId, pagina, tamanho,
				" and operacao <> '" + Operacao.LEITURA.codigo() + "'");
	}

	@Override
	public Pagina consultarAlteracoes(List<Alvo> alvos, int pagina, int tamanho) {
		if (pagina < 0 || tamanho < 1 || alvos.isEmpty()) {
			throw new IllegalArgumentException("Página a partir de 0, tamanho a partir de 1 e ao menos um registro");
		}
		String onde = " where operacao <> '" + Operacao.LEITURA.codigo() + "' and ("
				+ String.join(" or ", java.util.Collections.nCopies(alvos.size(), "(entidade = ? and registro_id = ?)"))
				+ ")";
		List<Object> parametros = new java.util.ArrayList<>();
		for (Alvo alvo : alvos) {
			parametros.add(alvo.entidade());
			parametros.add(alvo.registroId());
		}
		long total = jdbc.sql("select count(*) from movia.historico" + onde)
			.params(parametros)
			.query(Long.class)
			.single();
		List<Object> daPagina = new java.util.ArrayList<>(parametros);
		daPagina.add(tamanho);
		daPagina.add((long) pagina * tamanho);
		List<Entrada> itens = jdbc.sql("""
				select ocorrido_em, autor_tipo, autor_id, autor_nome, autor_admin_sistema, entidade, registro_id, operacao,
				       alteracoes::text as alteracoes, detalhe::text as detalhe, motivo
				  from movia.historico""" + onde + " order by sequencia desc limit ? offset ?")
			.params(daPagina)
			.query(this::entrada)
			.list();
		return new Pagina(itens, pagina, tamanho, total);
	}

	/** @param filtro trecho fixo do {@code where}, nunca vindo da requisição */
	private Pagina consultar(String entidade, UUID registroId, int pagina, int tamanho, String filtro) {
		if (pagina < 0 || tamanho < 1) {
			throw new IllegalArgumentException("Página a partir de 0 e tamanho a partir de 1");
		}
		long total = jdbc.sql("select count(*) from movia.historico where entidade = ? and registro_id = ?" + filtro)
			.param(entidade)
			.param(registroId)
			.query(Long.class)
			.single();
		List<Entrada> itens = jdbc.sql("""
				select ocorrido_em, autor_tipo, autor_id, autor_nome, autor_admin_sistema, entidade, registro_id, operacao,
				       alteracoes::text as alteracoes, detalhe::text as detalhe, motivo
				  from movia.historico
				 where entidade = ? and registro_id = ?""" + filtro + " order by sequencia desc limit ? offset ?")
			.param(entidade)
			.param(registroId)
			.param(tamanho)
			.param((long) pagina * tamanho)
			.query(this::entrada)
			.list();
		return new Pagina(itens, pagina, tamanho, total);
	}

	private Entrada entrada(ResultSet rs, int linha) throws SQLException {
		String detalhe = rs.getString("detalhe");
		return new Entrada(rs.getObject("ocorrido_em", OffsetDateTime.class).toInstant(), rs.getString("autor_tipo"),
				rs.getObject("autor_id", UUID.class), rs.getString("autor_nome"), rs.getBoolean("autor_admin_sistema"),
				rs.getString("entidade"),
				rs.getObject("registro_id", UUID.class), Operacao.doCodigo(rs.getString("operacao")),
				json.readValue(rs.getString("alteracoes"), LISTA_DE_ALTERACOES),
				detalhe == null ? Map.of() : json.readValue(detalhe, MAPA_DE_TEXTO), rs.getString("motivo"));
	}

}
