package br.com.movia.mapa.internal;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * Consultas de leitura do Mapa da frota (040), na transação de quem chama e na empresa do contexto: o RLS
 * isola as empresas. Lê o que as APIs públicas dos outros módulos não trazem: a ficha dos ônibus ativos, o
 * local da garagem (tabela deste módulo), a chegada real e os trechos das viagens do dia, o telefone dos
 * motoristas e a descrição e a abertura da OS que deixa o ônibus na oficina.
 */
@Component
class LeituraDaFrota {

	/**
	 * Um ônibus ativo, com a ficha do cadastro (005).
	 * @param tipo {@code onibus}, {@code micro} ou {@code van}
	 * @param carroceria nula quando o cadastro não tem
	 */
	record Onibus(UUID id, String prefixo, String placa, String tipo, String modelo, String carroceria, int ano,
			int lugares, boolean arCondicionado, boolean acessivel) {
	}

	/** O local da garagem da empresa (040, RN-3). */
	record Garagem(String nome, String descricao, double latitude, double longitude) {
	}

	/**
	 * O que a lista das viagens não traz.
	 * @param chegadaReal no horário de Brasília; nula se ainda não chegou
	 * @param primeiro o veículo do primeiro trecho; nulo sem trechos (idem o último)
	 */
	record DetalheDaViagem(LocalDateTime chegadaReal, UUID primeiro, UUID ultimo) {
	}

	/** A OS que deixa o ônibus na oficina: a descrição e a abertura, no horário de Brasília. */
	record Os(String descricao, LocalDateTime abertura) {
	}

	private final JdbcClient jdbc;

	LeituraDaFrota(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** Os ônibus ativos, pelo prefixo. */
	List<Onibus> onibus() {
		return jdbc.sql("""
				select id, prefixo, placa, tipo, modelo, carroceria, ano, lugares, ar_condicionado, acessibilidade
				  from movia.veiculo
				 where ativo
				 order by length(prefixo), prefixo""")
			.query((rs, i) -> new Onibus(rs.getObject("id", UUID.class), rs.getString("prefixo"),
					rs.getString("placa"), rs.getString("tipo"), rs.getString("modelo"), rs.getString("carroceria"),
					rs.getInt("ano"), rs.getInt("lugares"), rs.getBoolean("ar_condicionado"),
					rs.getBoolean("acessibilidade")))
			.list();
	}

	Optional<Garagem> garagem() {
		return jdbc.sql("select nome, descricao, latitude, longitude from movia.garagem")
			.query((rs, i) -> new Garagem(rs.getString("nome"), rs.getString("descricao"),
					rs.getBigDecimal("latitude").doubleValue(), rs.getBigDecimal("longitude").doubleValue()))
			.optional();
	}

	/** Viagem do dia → chegada real e veículos do primeiro e do último trecho. */
	Map<UUID, DetalheDaViagem> detalhesDoDia(LocalDate dia) {
		Map<UUID, DetalheDaViagem> detalhes = new HashMap<>();
		jdbc.sql("""
				select v.id, v.chegada_real,
				       (select t.veiculo_id from movia.viagem_trecho t
				         where t.viagem_id = v.id order by t.ordem limit 1) as primeiro,
				       (select t.veiculo_id from movia.viagem_trecho t
				         where t.viagem_id = v.id order by t.ordem desc limit 1) as ultimo
				  from movia.viagem v
				 where v.data = ?""")
			.param(dia)
			.query((rs, i) -> Map.entry(rs.getObject("id", UUID.class),
					new DetalheDaViagem(local(rs.getObject("chegada_real", OffsetDateTime.class)),
							rs.getObject("primeiro", UUID.class), rs.getObject("ultimo", UUID.class))))
			.list()
			.forEach(e -> detalhes.put(e.getKey(), e.getValue()));
		return detalhes;
	}

	/** Motorista → telefone com DDD, só os números (013a). */
	Map<UUID, String> telefones(Collection<UUID> motoristas) {
		Map<UUID, String> telefones = new HashMap<>();
		if (motoristas.isEmpty()) {
			return telefones;
		}
		jdbc.sql("select id, telefone from movia.motorista where id in (:ids)")
			.param("ids", motoristas)
			.query((rs, i) -> Map.entry(rs.getObject("id", UUID.class), rs.getString("telefone")))
			.list()
			.forEach(e -> telefones.put(e.getKey(), e.getValue()));
		return telefones;
	}

	/** O prefixo dos veículos pedidos (o "no lugar do 1009" da viagem com trechos). */
	Map<UUID, String> prefixos(Collection<UUID> veiculos) {
		Map<UUID, String> prefixos = new HashMap<>();
		if (veiculos.isEmpty()) {
			return prefixos;
		}
		jdbc.sql("select id, prefixo from movia.veiculo where id in (:ids)")
			.param("ids", veiculos)
			.query((rs, i) -> Map.entry(rs.getObject("id", UUID.class), rs.getString("prefixo")))
			.list()
			.forEach(e -> prefixos.put(e.getKey(), e.getValue()));
		return prefixos;
	}

	Optional<Os> os(UUID id) {
		return jdbc.sql("select descricao, abertura from movia.ordem_servico where id = ?")
			.param(id)
			.query((rs, i) -> new Os(rs.getString("descricao"),
					local(rs.getObject("abertura", OffsetDateTime.class))))
			.optional();
	}

	private static LocalDateTime local(OffsetDateTime instante) {
		return instante == null ? null
				: instante.atZoneSameInstant(ServicoDoMapa.FUSO).toLocalDateTime();
	}

	static Double numero(BigDecimal valor) {
		return valor == null ? null : valor.doubleValue();
	}

}
