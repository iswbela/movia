package br.com.movia.notificacoes.internal;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.Perfil;
import br.com.movia.inicio.FotografiaDoInicio.Fotografia;
import tools.jackson.databind.json.JsonMapper;

/**
 * A fotografia do Início de um perfil num dia (020, RN-4), na tabela {@code resumo_fotografia} (RLS). O conteúdo
 * fica em JSON, já sem dado sensível, e não muda depois de gravado. Precisa de transação com empresa.
 */
@Component
class FotografiasDoResumo {

	/**
	 * @param expiraEm fim do dia do resumo em São Paulo: o link vale até aqui (RN-10)
	 */
	record Gravada(UUID id, UUID empresa, LocalDate dia, Perfil perfil, Instant geradoEm, Instant expiraEm,
			Fotografia conteudo) {
	}

	private static final String SELECT = """
			select id, empresa_id, dia, perfil, gerado_em, expira_em, conteudo::text as conteudo
			  from movia.resumo_fotografia""";

	private final JdbcClient jdbc;
	private final JsonMapper json;

	FotografiasDoResumo(JdbcClient jdbc, JsonMapper json) {
		this.jdbc = jdbc;
		this.json = json;
	}

	Optional<Gravada> doDia(LocalDate dia, Perfil perfil) {
		return jdbc.sql(SELECT + " where dia = ? and perfil = ?")
			.params(dia, perfil.codigo())
			.query((rs, i) -> ler(rs))
			.optional();
	}

	Optional<Gravada> porId(UUID id) {
		return jdbc.sql(SELECT + " where id = ?").param(id).query((rs, i) -> ler(rs)).optional();
	}

	/** Grava a fotografia do dia do perfil; se outra execução gravou antes, fica a dela. */
	Gravada gravar(LocalDate dia, Perfil perfil, Instant geradoEm, Instant expiraEm, Fotografia conteudo) {
		UUID empresa = EmpresaContexto.atual()
			.orElseThrow(() -> new IllegalStateException("Fotografia do resumo sem empresa no contexto"));
		jdbc.sql("""
				insert into movia.resumo_fotografia (id, empresa_id, dia, perfil, gerado_em, expira_em, conteudo)
				values (?, ?, ?, ?, ?, ?, ?::jsonb)
				on conflict (empresa_id, dia, perfil) do nothing""")
			.params(UUID.randomUUID(), empresa, dia, perfil.codigo(), OffsetDateTime.ofInstant(geradoEm, ZoneOffset.UTC),
					OffsetDateTime.ofInstant(expiraEm, ZoneOffset.UTC), json.writeValueAsString(conteudo))
			.update();
		return doDia(dia, perfil).orElseThrow();
	}

	private Gravada ler(ResultSet rs) throws SQLException {
		return new Gravada(rs.getObject("id", UUID.class), rs.getObject("empresa_id", UUID.class),
				rs.getObject("dia", LocalDate.class), Perfil.doCodigo(rs.getString("perfil")),
				rs.getObject("gerado_em", OffsetDateTime.class).toInstant(),
				rs.getObject("expira_em", OffsetDateTime.class).toInstant(),
				json.readValue(rs.getString("conteudo"), Fotografia.class));
	}

}
