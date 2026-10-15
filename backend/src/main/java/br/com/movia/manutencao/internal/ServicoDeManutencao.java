package br.com.movia.manutencao.internal;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.manutencao.LimitesDaPreventiva;
import br.com.movia.manutencao.ManutencaoDaFrota;
import br.com.movia.manutencao.OnibusNaOficina;
import br.com.movia.manutencao.ProximaPreventiva;

/**
 * Consultas da manutenção (demanda 024), só leitura, na transação com a empresa do contexto: o RLS
 * isola as empresas. Prefixo, km atual e ativo do ônibus vêm por junção no banco. "Na oficina",
 * "parado há" e o plano são calculados com o relógio do sistema (RN-2, RN-3 e RN-4).
 */
@Service
class ServicoDeManutencao implements OnibusNaOficina, ProximaPreventiva, ManutencaoDaFrota {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	/** A coluna Concluída mostra as concluídas nos últimos 30 dias (RN-4). */
	static final Duration JANELA_DAS_CONCLUIDAS = Duration.ofDays(30);

	/** RN-3: a OS deixa o ônibus (ativo) na oficina. Precisa dos apelidos {@code os} e {@code ve}. */
	static final String NA_OFICINA = """
			(ve.ativo and (os.status = 'em_execucao'
			  or (os.impede_rodar and os.status in ('aberta', 'em_diagnostico', 'aguardando_peca', 'em_execucao'))))""";

	private static final String CONSULTA_OS = """
			select os.id, os.numero, os.veiculo_id, ve.prefixo, os.tipo, os.status, os.origem, os.descricao,
			       os.oficina_tipo, os.oficina_nome, os.responsavel, os.abertura, os.previsao, os.conclusao,
			       os.impede_rodar, os.retrabalho, os.observacao, os.motivo_cancelamento, os.custo_pecas,
			       os.custo_mao_obra, os.km_conclusao, os.reaberta_em, os.parado_desde, os.versao, ve.km_atual,
			""" + NA_OFICINA + """
			        as na_oficina
			  from movia.ordem_servico os
			  join movia.veiculo ve on ve.id = os.veiculo_id
			""";

	/**
	 * Uma OS.
	 * @param numero "OS-0241"
	 * @param oficina "Própria" ou "Terceirizada — Oficina Diesel Forte (fictícia)" (RN-5)
	 * @param deixaNaOficina a OS deixa o ônibus na oficina agora (RN-3)
	 * @param paradoHoras horas inteiras desde que a OS prende o ônibus (a abertura, a reabertura ou a
	 *        entrada em execução), só quando {@code deixaNaOficina} (024 RN-4; 024b RN-13 e CA-3)
	 * @param custoPecas nulo quando não informado (024b RN-14)
	 * @param kmAtual km atual do ônibus, para a dica do modal de conclusão (024b RN-7)
	 * @param versao muda a cada ação na OS (024b; a edição da 024c a usa)
	 * @param itensDoPlano itens do plano ligados à OS (024b RN-10); só no detalhe, nulo nas listas
	 * @param oficinaTipo {@code propria} ou {@code terceirizada}, para preencher a edição (024c RN-6)
	 * @param oficinaNome nome da oficina terceirizada; nulo na própria
	 * @param origemLigada a ocorrência ou o aviso que aponta para a OS, com o link (016c, RN-14); só no
	 *        detalhe, nulo nas listas e sem ligação
	 */
	record OrdemDeServico(UUID id, String numero, UUID veiculoId, String veiculo, String tipo, String status,
			String origem, String descricao, String oficina, String responsavel, Instant abertura, Instant previsao,
			Instant conclusao, boolean impedeRodar, boolean retrabalho, String observacao, String motivoCancelamento,
			boolean deixaNaOficina, Long paradoHoras, BigDecimal custoPecas, BigDecimal custoMaoObra,
			Integer kmConclusao, Instant reabertaEm, Integer kmAtual, int versao, List<ItemDoPlano> itensDoPlano,
			String oficinaTipo, String oficinaNome, OrigemLigada origemLigada) {

		OrdemDeServico comItens(List<ItemDoPlano> itens, OrigemLigada ligada) {
			return new OrdemDeServico(id, numero, veiculoId, veiculo, tipo, status, origem, descricao, oficina,
					responsavel, abertura, previsao, conclusao, impedeRodar, retrabalho, observacao, motivoCancelamento,
					deixaNaOficina, paradoHoras, custoPecas, custoMaoObra, kmConclusao, reabertaEm, kmAtual, versao,
					itens, oficinaTipo, oficinaNome, ligada);
		}

	}

	/**
	 * Um item do plano com o calculado na leitura (RN-2).
	 * @param situacao {@code vencida}, {@code proxima} ou {@code em_dia}; nula sem como calcular
	 * @param medida {@code km} ou {@code dias}: a que decide a situação e a barra
	 * @param osAberta a OS não concluída nem cancelada ligada ao item, que tira o "Gerar OS" (024c RN-4);
	 *        nula sem nenhuma
	 */
	record ItemDoPlano(UUID id, UUID veiculoId, String veiculo, String item, Integer intervaloKm, Integer intervaloDias,
			Integer ultimoKm, LocalDate ultimaData, Integer proximoKm, LocalDate proximaData, Integer faltamKm,
			Integer faltamDias, String situacao, String medida, int progresso, OsDoItem osAberta) {
	}

	/** @param numero "OS-0240" */
	record OsDoItem(UUID id, String numero) {
	}

	/**
	 * Quem aponta para a OS (016c, RN-14).
	 * @param tipo {@code ocorrencia} ({@code /ocorrencias/<id>}) ou {@code aviso} ({@code /pendencias/<id>})
	 * @param texto "Ocorrência OC-0405 (quebra em viagem)" ou "Aviso: quebrou / não liga"
	 */
	record OrigemLigada(String tipo, UUID id, String texto) {
	}

	/** A aba Manutenção da ficha do ônibus: as OS, da mais recente para a mais antiga, e o plano. */
	record DoOnibus(List<OrdemDeServico> os, List<ItemDoPlano> plano) {
	}

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final Clock relogio;

	ServicoDeManutencao(JdbcClient jdbc, TransactionTemplate transacao, Optional<Clock> relogio) {
		this.jdbc = jdbc;
		this.transacao = transacao;
		this.relogio = relogio.orElse(Clock.system(FUSO));
	}

	/** O kanban: todas, menos as concluídas há mais de 30 dias; abertura mais recente primeiro (RN-4). */
	List<OrdemDeServico> doKanban() {
		Instant agora = relogio.instant();
		return transacao.execute(s -> jdbc.sql(CONSULTA_OS + """
				where os.status <> 'concluida' or os.conclusao >= ?
				order by os.abertura desc, os.numero desc""")
			.param(OffsetDateTime.ofInstant(agora.minus(JANELA_DAS_CONCLUIDAS), FUSO))
			.query((rs, i) -> ordem(rs, agora))
			.list());
	}

	/** As OS abertas no dia (horário de Brasília), pela abertura, para o "Diário de hoje" (031b). */
	List<OrdemDeServico> abertasNoDia(LocalDate dia) {
		Instant agora = relogio.instant();
		return transacao.execute(s -> jdbc.sql(CONSULTA_OS + """
				where (os.abertura at time zone 'America/Sao_Paulo')::date = ?
				order by os.abertura, os.numero""")
			.param(dia)
			.query((rs, i) -> ordem(rs, agora))
			.list());
	}

	/** O detalhe, com os itens do plano ligados à OS (024b RN-14). */
	Optional<OrdemDeServico> buscar(UUID id) {
		Instant agora = relogio.instant();
		return transacao.execute(s -> jdbc.sql(CONSULTA_OS + "where os.id = ?").param(id)
			.query((rs, i) -> ordem(rs, agora))
			.optional()
			.map(os -> os.comItens(itensDaOs(os), origemLigada(os))));
	}

	/**
	 * RN-14 da 016c: a ocorrência que aponta para a OS ou, sem ela, o aviso. O texto é a origem gravada
	 * quando ela já fala da ocorrência ("ocorrência OC-0405 (quebra em viagem)") ou do aviso ("aviso: quebrou
	 * / não liga", a origem da OS aberta pelo "Resolver agora"); senão, "Ocorrência OC-0405" ou "Aviso".
	 */
	private OrigemLigada origemLigada(OrdemDeServico os) {
		String origem = os.origem() == null ? "" : os.origem();
		Optional<OrigemLigada> ocorrencia = jdbc.sql("""
				select id, numero from movia.ocorrencia where os_id = ? order by data_hora, numero limit 1""")
			.param(os.id())
			.query((rs, i) -> {
				String numero = rs.getString("numero");
				String texto = origem.startsWith("ocorrência " + numero) ? maiuscula(origem) : "Ocorrência " + numero;
				return new OrigemLigada("ocorrencia", rs.getObject("id", UUID.class), texto);
			})
			.optional();
		if (ocorrencia.isPresent()) {
			return ocorrencia.get();
		}
		return jdbc.sql("select id from movia.pendencia where os_id = ? order by avisada_em limit 1")
			.param(os.id())
			.query((rs, i) -> new OrigemLigada("aviso", rs.getObject("id", UUID.class),
					origem.startsWith("aviso") ? maiuscula(origem) : "Aviso"))
			.optional()
			.orElse(null);
	}

	private static String maiuscula(String texto) {
		return texto.isEmpty() ? texto : Character.toUpperCase(texto.charAt(0)) + texto.substring(1);
	}

	/** Os itens do plano ligados à OS, com o calculado na leitura, na ordem do plano. */
	private List<ItemDoPlano> itensDaOs(OrdemDeServico os) {
		List<UUID> ligados = jdbc.sql("""
				select plano_preventivo_id from movia.ordem_servico_plano where ordem_servico_id = ?""")
			.param(os.id())
			.query(UUID.class)
			.list();
		if (ligados.isEmpty()) {
			return List.of();
		}
		return plano(os.veiculoId()).stream().filter(p -> ligados.contains(p.id())).toList();
	}

	/** Pela situação (vencida → próxima → em dia), depois pelo prefixo e pelo item (RN-2, CA-3). */
	List<ItemDoPlano> plano() {
		return transacao.execute(s -> plano(null));
	}

	/** Vazio se o ônibus não existe na empresa do contexto (o RLS esconde os das outras). */
	Optional<DoOnibus> abaDoOnibus(UUID veiculo) {
		Instant agora = relogio.instant();
		return transacao.execute(s -> {
			boolean existe = jdbc.sql("select count(*) from movia.veiculo where id = ?").param(veiculo)
				.query(Long.class)
				.single() > 0;
			if (!existe) {
				return Optional.<DoOnibus>empty();
			}
			List<OrdemDeServico> ordens = jdbc.sql(CONSULTA_OS + """
					where os.veiculo_id = ?
					order by os.abertura desc, os.numero desc""")
				.param(veiculo)
				.query((rs, i) -> ordem(rs, agora))
				.list();
			return Optional.of(new DoOnibus(ordens, plano(veiculo)));
		});
	}

	@Override
	public Map<UUID, Passagem> agora() {
		return transacao.execute(s -> {
			Map<UUID, Passagem> naOficina = new LinkedHashMap<>();
			jdbc.sql("""
					select os.veiculo_id, os.id, os.numero, os.status, os.previsao, os.tipo, os.abertura
					  from movia.ordem_servico os
					  join movia.veiculo ve on ve.id = os.veiculo_id
					 where """ + NA_OFICINA + """

					 order by os.abertura desc, os.numero desc""")
				.query((rs, i) -> Map.entry(rs.getObject("veiculo_id", UUID.class),
						new Passagem(rs.getObject("id", UUID.class), numero(rs.getInt("numero")), rs.getString("status"),
								instante(rs, "previsao"), rs.getString("tipo"), instante(rs, "abertura"))))
				.list()
				.forEach(e -> naOficina.putIfAbsent(e.getKey(), e.getValue()));
			return naOficina;
		});
	}

	@Override
	public Optional<Passagem> doOnibus(UUID onibus) {
		return Optional.ofNullable(agora().get(onibus));
	}

	@Override
	public Map<UUID, Item> daFrota() {
		Map<UUID, Item> proximas = new LinkedHashMap<>();
		transacao.execute(s -> plano(null))
			.stream()
			.filter(p -> p.situacao() != null)
			.sorted(Comparator.comparingInt(ServicoDeManutencao::ordemDaSituacao)
				.thenComparing(Comparator.comparingInt(ItemDoPlano::progresso).reversed())
				.thenComparing(ItemDoPlano::item))
			.forEach(p -> proximas.putIfAbsent(p.veiculoId(), new Item(p.item(), p.situacao(), p.medida(),
					p.faltamKm(), p.faltamDias(), p.progresso())));
		return proximas;
	}

	@Override
	public Map<UUID, Resumo> resumo() {
		return transacao.execute(s -> {
			Map<UUID, int[]> preventivas = new LinkedHashMap<>();
			for (ItemDoPlano p : plano(null)) {
				int[] marcas = preventivas.computeIfAbsent(p.veiculoId(), k -> new int[2]);
				marcas[0] += RegrasDoPlano.Situacao.VENCIDA.codigo.equals(p.situacao()) ? 1 : 0;
				marcas[1] += RegrasDoPlano.Situacao.PROXIMA.codigo.equals(p.situacao()) ? 1 : 0;
			}
			Map<UUID, Integer> consertos = new LinkedHashMap<>();
			jdbc.sql("""
					select veiculo_id, count(*) as abertas from movia.ordem_servico
					 where status not in ('concluida', 'cancelada')
					 group by veiculo_id""")
				.query(rs -> {
					consertos.put(rs.getObject("veiculo_id", UUID.class), rs.getInt("abertas"));
				});
			Map<UUID, Resumo> resumo = new LinkedHashMap<>();
			preventivas.forEach((v, m) -> resumo.put(v,
					new Resumo(m[0] > 0, m[1] > 0, consertos.getOrDefault(v, 0), m[0] + m[1])));
			consertos.forEach((v, n) -> resumo.putIfAbsent(v, new Resumo(false, false, n, 0)));
			return resumo;
		});
	}

	List<ItemDoPlano> plano(UUID veiculo) {
		return linhasDoPlano(veiculo, LocalDate.ofInstant(relogio.instant(), FUSO)).stream()
			.map(ItemComOnibus::item)
			.sorted(Comparator.comparingInt(ServicoDeManutencao::ordemDaSituacao)
				.thenComparing(ItemDoPlano::veiculo)
				.thenComparing(ItemDoPlano::item))
			.toList();
	}

	/**
	 * Um item do plano com o tipo ("onibus", "micro", "van") e o ativo do ônibus, para os alertas
	 * (017a).
	 */
	record ItemComOnibus(ItemDoPlano item, String tipo, boolean ativo) {
	}

	/**
	 * Os itens do plano dos ônibus ativos, calculados no dia dado (017a, RN-1), na transação com a
	 * empresa do contexto (o RLS isola). Nada é gravado.
	 */
	List<ItemComOnibus> planoDosAtivos(LocalDate hoje) {
		return transacao.execute(s -> linhasDoPlano(null, hoje).stream().filter(ItemComOnibus::ativo).toList());
	}

	/**
	 * Um item do plano, de ônibus ativo ou não, calculado no dia dado, na empresa do contexto (017b: por que a
	 * pendência de prazo da preventiva saiu da janela). Vazio para o de outra empresa (RLS) ou inexistente.
	 */
	Optional<ItemComOnibus> itemDoPlano(UUID id, LocalDate hoje) {
		return transacao.execute(s -> linhasDoPlano("p.id", id, hoje).stream().findFirst());
	}

	private List<ItemComOnibus> linhasDoPlano(UUID veiculo, LocalDate hoje) {
		return linhasDoPlano(veiculo == null ? null : "p.veiculo_id", veiculo, hoje);
	}

	private List<ItemComOnibus> linhasDoPlano(String coluna, UUID valor, LocalDate hoje) {
		String sql = """
				select p.id, p.veiculo_id, ve.prefixo, ve.tipo, ve.ativo, ve.km_atual, p.item, p.intervalo_km, p.intervalo_dias, p.ultimo_km,
				       p.ultima_data, aberta.id as os_id, aberta.numero as os_numero
				  from movia.plano_preventivo p
				  join movia.veiculo ve on ve.id = p.veiculo_id
				  left join lateral (
				       select os.id, os.numero
				         from movia.ordem_servico_plano l
				         join movia.ordem_servico os on os.id = l.ordem_servico_id
				        where l.plano_preventivo_id = p.id and os.status not in ('concluida', 'cancelada')
				        order by os.abertura desc, os.numero desc
				        limit 1) aberta on true
				""" + (coluna == null ? "" : "where " + coluna + " = ?\n");
		JdbcClient.StatementSpec consulta = jdbc.sql(sql);
		if (coluna != null) {
			consulta = consulta.param(valor);
		}
		LimitesDaPreventiva.Limites limites = LimitesDaPreventivaJdbc.ler(jdbc);
		return consulta.query((rs, i) -> {
			Integer intervaloKm = inteiro(rs, "intervalo_km");
			Integer intervaloDias = inteiro(rs, "intervalo_dias");
			Integer ultimoKm = inteiro(rs, "ultimo_km");
			LocalDate ultimaData = rs.getObject("ultima_data", LocalDate.class);
			RegrasDoPlano.Calculo c = RegrasDoPlano.calcular(intervaloKm, intervaloDias, ultimoKm, ultimaData,
					inteiro(rs, "km_atual"), hoje, limites.km(), limites.dias());
			ItemDoPlano item = new ItemDoPlano(rs.getObject("id", UUID.class), rs.getObject("veiculo_id", UUID.class),
					rs.getString("prefixo"), rs.getString("item"), intervaloKm, intervaloDias, ultimoKm, ultimaData,
					c.proximoKm(), c.proximaData(), c.faltamKm(), c.faltamDias(),
					c.situacao() == null ? null : c.situacao().codigo, c.medida(), c.progresso(),
					rs.getObject("os_id") == null ? null
							: new OsDoItem(rs.getObject("os_id", UUID.class), numero(rs.getInt("os_numero"))));
			return new ItemComOnibus(item, rs.getString("tipo"), rs.getBoolean("ativo"));
		}).list();
	}

	private static int ordemDaSituacao(ItemDoPlano p) {
		for (RegrasDoPlano.Situacao s : RegrasDoPlano.Situacao.values()) {
			if (s.codigo.equals(p.situacao())) {
				return s.ordinal();
			}
		}
		return RegrasDoPlano.Situacao.values().length;
	}

	private static OrdemDeServico ordem(ResultSet rs, Instant agora) throws SQLException {
		boolean naOficina = rs.getBoolean("na_oficina");
		Instant abertura = instante(rs, "abertura");
		Instant paradoDesde = instante(rs, "parado_desde");
		String oficina = "propria".equals(rs.getString("oficina_tipo")) ? "Própria"
				: "Terceirizada — " + rs.getString("oficina_nome");
		return new OrdemDeServico(rs.getObject("id", UUID.class), numero(rs.getInt("numero")),
				rs.getObject("veiculo_id", UUID.class), rs.getString("prefixo"), rs.getString("tipo"),
				rs.getString("status"), rs.getString("origem"), rs.getString("descricao"), oficina,
				rs.getString("responsavel"), abertura, instante(rs, "previsao"), instante(rs, "conclusao"),
				rs.getBoolean("impede_rodar"), rs.getBoolean("retrabalho"), rs.getString("observacao"),
				rs.getString("motivo_cancelamento"), naOficina,
				naOficina ? Math.max(0, Duration.between(paradoDesde != null ? paradoDesde : abertura, agora).toHours())
						: null,
				rs.getBigDecimal("custo_pecas"), rs.getBigDecimal("custo_mao_obra"), inteiro(rs, "km_conclusao"),
				instante(rs, "reaberta_em"), inteiro(rs, "km_atual"), rs.getInt("versao"), null,
				rs.getString("oficina_tipo"), rs.getString("oficina_nome"), null);
	}

	/** 241 vira "OS-0241". */
	static String numero(int numero) {
		return String.format("OS-%04d", numero);
	}

	static Instant instante(ResultSet rs, String coluna) throws SQLException {
		OffsetDateTime valor = rs.getObject(coluna, OffsetDateTime.class);
		return valor == null ? null : valor.toInstant();
	}

	static Integer inteiro(ResultSet rs, String coluna) throws SQLException {
		int valor = rs.getInt(coluna);
		return rs.wasNull() ? null : valor;
	}

}
