package br.com.movia.notificacoes.internal;

import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.movia.empresas.EmpresaContexto;

/**
 * O registro dos envios do resumo (020, RN-8), na tabela {@code resumo_envio} (RLS): um por pessoa, empresa e dia,
 * pendente até sair. Não guarda o e-mail nem o conteúdo. Precisa de transação com empresa.
 */
@Component
class EnviosDoResumo {

	/** Um envio pendente pronto para a próxima tentativa. */
	record Pendente(UUID id, UUID usuario, UUID fotografia, int tentativas) {
	}

	/** Um envio que ficou "falhou" (para o log, RN-8). */
	record Falho(UUID id, UUID usuario, int tentativas) {
	}

	private final JdbcClient jdbc;

	EnviosDoResumo(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** Quem já tem envio no dia, em qualquer situação. */
	Set<UUID> pessoasDoDia(LocalDate dia) {
		return Set.copyOf(jdbc.sql("select usuario_id from movia.resumo_envio where dia = ?")
			.param(dia)
			.query(UUID.class)
			.list());
	}

	/** Cria o envio pendente; se já existe para a pessoa no dia, nada muda (uma vez só por dia). */
	void criar(UUID usuario, LocalDate dia, UUID fotografia, Instant agora, Instant tentarAte) {
		UUID empresa = EmpresaContexto.atual()
			.orElseThrow(() -> new IllegalStateException("Envio do resumo sem empresa no contexto"));
		jdbc.sql("""
				insert into movia.resumo_envio (id, empresa_id, usuario_id, dia, fotografia_id, proxima_tentativa_em,
				                                tentar_ate, criado_em)
				values (?, ?, ?, ?, ?, ?, ?, ?)
				on conflict (empresa_id, usuario_id, dia) do nothing""")
			.params(UUID.randomUUID(), empresa, usuario, dia, fotografia, utc(agora), utc(tentarAte), utc(agora))
			.update();
	}

	/** Pendentes cuja próxima tentativa já chegou e cuja janela ainda não acabou. */
	List<Pendente> prontos(Instant agora) {
		return jdbc.sql("""
				select id, usuario_id, fotografia_id, tentativas from movia.resumo_envio
				 where situacao = 'pendente' and proxima_tentativa_em <= ? and tentar_ate > ?
				 order by criado_em, id""")
			.params(utc(agora), utc(agora))
			.query((rs, i) -> new Pendente(rs.getObject("id", UUID.class), rs.getObject("usuario_id", UUID.class),
					rs.getObject("fotografia_id", UUID.class), rs.getInt("tentativas")))
			.list();
	}

	/**
	 * Reserva a tentativa: conta mais uma e marca a próxima. Só uma execução consegue reservar o mesmo envio.
	 * @return se reservou
	 */
	boolean reservar(UUID id, Instant agora, Instant proxima) {
		return jdbc.sql("""
				update movia.resumo_envio set tentativas = tentativas + 1, proxima_tentativa_em = ?
				 where id = ? and situacao = 'pendente' and proxima_tentativa_em <= ?""")
			.params(utc(proxima), id, utc(agora))
			.update() == 1;
	}

	void marcarEnviado(UUID id, Instant agora) {
		jdbc.sql("""
				update movia.resumo_envio set situacao = 'enviado', enviado_em = ?
				 where id = ? and situacao = 'pendente'""")
			.params(utc(agora), id)
			.update();
	}

	void marcarFalhou(UUID id) {
		jdbc.sql("update movia.resumo_envio set situacao = 'falhou' where id = ? and situacao = 'pendente'")
			.param(id)
			.update();
	}

	/** Os pendentes cuja janela acabou passam a "falhou" (RN-8). */
	List<Falho> encerrar(Instant agora) {
		return jdbc.sql("""
				update movia.resumo_envio set situacao = 'falhou'
				 where situacao = 'pendente' and tentar_ate <= ?
				returning id, usuario_id, tentativas""")
			.param(utc(agora))
			.query((rs, i) -> new Falho(rs.getObject("id", UUID.class), rs.getObject("usuario_id", UUID.class),
					rs.getInt("tentativas")))
			.list();
	}

	/** Quantos ainda estão pendentes, em qualquer dia. */
	long pendentes() {
		return jdbc.sql("select count(*) from movia.resumo_envio where situacao = 'pendente'")
			.query(Long.class)
			.single();
	}

	private static OffsetDateTime utc(Instant instante) {
		return OffsetDateTime.ofInstant(instante, ZoneOffset.UTC);
	}

}
