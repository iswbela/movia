package br.com.movia.ponto.internal;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.YearMonth;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * A situação do mês do ponto na empresa do contexto (demanda 047d): aberto ou fechado, pelo último registro de
 * {@code ponto_fechamento} do mês (sem registro, aberto). Em mês fechado ninguém importa nem ajusta (RN-2; RN-4 da
 * 047b). Precisa de transação com empresa no contexto.
 * <p>
 * A trava da empresa serializa o fechamento com a importação e os ajustes: importar e ajustar pegam a trava
 * compartilhada (rodam juntos), fechar e reabrir pegam a exclusiva (esperam quem está gravando, e quem chega depois
 * já vê o mês fechado). Valem até o fim da transação.
 */
@Component
class TravaDoMes {

	/**
	 * @param fechado o último registro do mês é um fechamento
	 * @param fechadoEm quando fechou; nulo no mês aberto
	 * @param fechadoPor quem fechou ("Patrícia Moura"); nulo no mês aberto
	 */
	record Situacao(boolean fechado, Instant fechadoEm, String fechadoPor) {

		static final Situacao ABERTO = new Situacao(false, null, null);

	}

	private static final String CHAVE = "select %s(hashtextextended('ponto_mes:' || movia.empresa_atual()::text, 0))";

	private final JdbcClient jdbc;

	TravaDoMes(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	boolean aberto(YearMonth mes) {
		return !situacao(mes).fechado();
	}

	Situacao situacao(YearMonth mes) {
		return jdbc.sql("""
				select acao, feito_em, feito_por_nome from movia.ponto_fechamento
				 where mes = ? order by sequencia desc limit 1""")
			.param(mes.atDay(1))
			.query((rs, i) -> "fechamento".equals(rs.getString("acao"))
					? new Situacao(true, rs.getObject("feito_em", OffsetDateTime.class).toInstant(),
							rs.getString("feito_por_nome"))
					: Situacao.ABERTO)
			.optional()
			.orElse(Situacao.ABERTO);
	}

	/** Importar e ajustar: esperam um fechamento em curso, sem esperar uns aos outros. */
	void compartilhar() {
		travar("pg_advisory_xact_lock_shared");
	}

	/** Fechar e reabrir: um por vez na empresa, depois de quem está importando ou ajustando. */
	void travar() {
		travar("pg_advisory_xact_lock");
	}

	private void travar(String funcao) {
		jdbc.sql(CHAVE.formatted(funcao)).query((rs, i) -> 1).list();
	}

}
