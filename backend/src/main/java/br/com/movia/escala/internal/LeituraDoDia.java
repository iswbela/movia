package br.com.movia.escala.internal;

import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.movia.contratos.ContratosDaEmpresa;
import br.com.movia.documentos.DocumentosDosDonos;
import br.com.movia.documentos.DonoTipo;
import br.com.movia.escala.VeiculosIndisponiveis;
import br.com.movia.escala.VeiculosIndisponiveis.Motivo;
import br.com.movia.escala.internal.CalculoDosCandidatos.Exigencia;
import br.com.movia.escala.internal.CalculoDosCandidatos.MotoristaDaEmpresa;
import br.com.movia.escala.internal.CalculoDosCandidatos.Quadro;
import br.com.movia.escala.internal.CalculoDosCandidatos.VeiculoDaFrota;
import br.com.movia.escala.internal.CalculoDosCandidatos.ViagemDoDia;
import br.com.movia.motoristas.AusenciasDosMotoristas;
import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * Lê tudo o que a escala de um dia precisa (015a e 015b), na transação de quem chama e na empresa do
 * contexto (o RLS isola as empresas): as viagens pela {@link ViagensDaEmpresa}, os veículos que não podem
 * rodar por cada {@link VeiculosIndisponiveis}, o "Pode dirigir" pela {@link DocumentosDosDonos} e pelo
 * problema avisado ({@link ProblemaAvisado}, 016b), as
 * exigências pela {@link ContratosDaEmpresa}, as ausências não canceladas pela {@link AusenciasDosMotoristas}
 * (034) e, por consulta de leitura, veículos, motoristas e as alterações do dia.
 */
@Component
class LeituraDoDia {

	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");

	/**
	 * Uma ausência em D (015a, RN-7; 034, RN-9).
	 * @param tipo {@code folga}, {@code ferias} ou {@code afastamento}
	 * @param texto "Folga", "Férias até 20/10/2026", "Afastamento até 08/10/2026"
	 */
	record Ausencia(UUID motoristaId, String tipo, LocalDate fim, String texto) {
	}

	/**
	 * Uma alteração de D (015b, RN-9), na ordem de gravação.
	 * @param tipo {@code veiculo}, {@code motorista} ou {@code afastamento}
	 * @param antesId no afastamento, o motorista afastado
	 * @param enviada marcada como enviada aos motoristas (015c, RN-6)
	 * @param desfeita desfeita antes do envio (015c, RN-7)
	 */
	record Alteracao(UUID id, UUID acaoId, String tipo, UUID viagemId, UUID antesId, String antesRotulo,
			UUID depoisId, String depoisRotulo, boolean enviada, boolean desfeita, long ordem) {

		/** Ainda vale e não foi enviada: entra no N do botão, na prévia e no "Desfazer". */
		boolean pendente() {
			return !enviada && !desfeita;
		}

	}

	/** O último "Marcar como enviadas" de D (015c, RN-2). @param hora "06:43" */
	record UltimoEnvio(int quantidade, String hora) {
	}

	/**
	 * @param motivos veículo → por que não pode rodar no dia (o primeiro, na ordem das implementações)
	 * @param ausencias motorista → ausência em D
	 * @param trechosDosMotoristas motorista que não vai dirigir por um problema avisado → o trecho do texto do
	 *        conflito ("não vai dirigir (faltou, avisado às 06:42)", 016b RN-12); o do documento vence
	 * @param resumosDosMotoristas os mesmos motoristas → o fim do resumo do conflito no Início ("faltou", 031)
	 */
	record Lido(Quadro quadro, List<ViagensDaEmpresa.Resumo> resumos, Map<UUID, Motivo> motivos,
			Map<UUID, Ausencia> ausencias, List<Alteracao> alteracoes, UltimoEnvio ultimoEnvio,
			Map<UUID, String> trechosDosMotoristas, Map<UUID, String> resumosDosMotoristas) {

		/** Motorista → viagens em que ele foi afastado após a chegada (RN-8); o desfeito não conta (015c). */
		Map<UUID, Set<UUID>> afastados() {
			return alteracoes.stream()
				.filter(a -> "afastamento".equals(a.tipo()) && !a.desfeita())
				.collect(Collectors.groupingBy(Alteracao::antesId,
						Collectors.mapping(Alteracao::viagemId, Collectors.toSet())));
		}

	}

	private final JdbcClient jdbc;
	private final ViagensDaEmpresa viagens;
	private final ContratosDaEmpresa contratos;
	private final DocumentosDosDonos documentos;
	private final List<VeiculosIndisponiveis> indisponibilidades;
	private final ProblemaAvisado problemas;
	private final AusenciasDosMotoristas ausenciasDosMotoristas;

	LeituraDoDia(JdbcClient jdbc, ViagensDaEmpresa viagens, ContratosDaEmpresa contratos,
			DocumentosDosDonos documentos, List<VeiculosIndisponiveis> indisponibilidades, ProblemaAvisado problemas,
			AusenciasDosMotoristas ausenciasDosMotoristas) {
		this.jdbc = jdbc;
		this.viagens = viagens;
		this.contratos = contratos;
		this.documentos = documentos;
		this.indisponibilidades = indisponibilidades;
		this.problemas = problemas;
		this.ausenciasDosMotoristas = ausenciasDosMotoristas;
	}

	Lido ler(LocalDate dia) {
		List<ViagensDaEmpresa.Resumo> doDia = viagens.doDia(dia);
		List<VeiculoDaFrota> frota = jdbc
			.sql("select id, prefixo, tipo, lugares, ano, ar_condicionado, ativo from movia.veiculo order by prefixo")
			.query((rs, i) -> new VeiculoDaFrota(rs.getObject("id", UUID.class), rs.getString("prefixo"),
					rs.getString("tipo"), rs.getInt("lugares"), rs.getInt("ano"), rs.getBoolean("ar_condicionado"),
					rs.getBoolean("ativo")))
			.list();
		// Só quem tem o cargo Motorista entra nos livres, nas sugestões e na troca (051b, RN-1).
		List<MotoristaDaEmpresa> motoristas = jdbc
			.sql("select id, nome, ativo from movia.motorista where movia.dirige(cargo_id) order by nome")
			.query((rs, i) -> new MotoristaDaEmpresa(rs.getObject("id", UUID.class), rs.getString("nome"),
					rs.getBoolean("ativo")))
			.list();

		Set<UUID> veiculos = Stream
			.concat(frota.stream().filter(VeiculoDaFrota::ativo).map(VeiculoDaFrota::id),
					doDia.stream().map(ViagensDaEmpresa.Resumo::veiculoId).filter(Objects::nonNull))
			.collect(Collectors.toSet());
		Map<UUID, Motivo> motivos = new HashMap<>();
		if (!veiculos.isEmpty()) {
			for (VeiculosIndisponiveis fonte : indisponibilidades) {
				fonte.naData(veiculos, dia).forEach(motivos::putIfAbsent);
			}
		}

		Set<UUID> doMotorista = Stream
			.concat(motoristas.stream().filter(MotoristaDaEmpresa::ativo).map(MotoristaDaEmpresa::id),
					doDia.stream().map(ViagensDaEmpresa.Resumo::motoristaId).filter(Objects::nonNull))
			.collect(Collectors.toSet());
		Set<UUID> naoPodem = new HashSet<>();
		if (!doMotorista.isEmpty()) {
			documentos.situacoes(DonoTipo.MOTORISTA, doMotorista, dia).forEach((m, situacao) -> {
				if (situacao.indisponivel()) {
					naoPodem.add(m);
				}
			});
		}
		// Problema avisado (016b, RN-12): só quem não está parado por documento; o texto do documento vence.
		Map<UUID, String> rotulosDosMotoristas = new HashMap<>();
		Map<UUID, String> trechosDosMotoristas = new HashMap<>();
		Map<UUID, String> resumosDosMotoristas = new HashMap<>();
		problemas.motoristas(doMotorista, dia).forEach((m, motivo) -> {
			if (naoPodem.add(m)) {
				rotulosDosMotoristas.put(m, motivo.rotulo());
				trechosDosMotoristas.put(m, motivo.trecho());
				resumosDosMotoristas.put(m, motivo.resumo());
			}
		});

		// As canceladas não contam (034, RN-9).
		Map<UUID, Ausencia> ausencias = new LinkedHashMap<>();
		ausenciasDosMotoristas.naData(dia)
			.forEach((m, a) -> ausencias.put(m, new Ausencia(m, a.tipo(), a.fim(), a.textoNoDia(dia))));

		Map<UUID, Exigencia> exigencias = new HashMap<>();
		doDia.stream()
			.map(ViagensDaEmpresa.Resumo::contratoId)
			.filter(Objects::nonNull)
			.distinct()
			.forEach(c -> contratos.buscar(c).ifPresent(contrato -> {
				var e = contrato.exigencias();
				if (e != null) {
					exigencias.put(c, new Exigencia(e.idadeMaximaVeiculoAnos(), e.tipoVeiculo(), e.arCondicionado()));
				}
			}));

		List<Alteracao> alteracoes = alteracoes(dia);
		UltimoEnvio ultimoEnvio = jdbc.sql("""
				select quantidade, enviado_em from movia.escala_envio where dia = ? order by ordem desc limit 1""")
			.param(dia)
			.query((rs, i) -> new UltimoEnvio(rs.getInt("quantidade"),
					rs.getObject("enviado_em", OffsetDateTime.class)
						.atZoneSameInstant(ServicoDaEscala.FUSO)
						.format(HORA)))
			.optional()
			.orElse(null);

		List<ViagemDoDia> doQuadro = doDia.stream()
			.map(v -> new ViagemDoDia(v.id(), v.numero(), v.saidaPrevista(), v.chegadaPrevista(), v.status(), v.tipo(),
					v.veiculoId(), v.veiculo(), v.motoristaId(), v.motorista(), v.contratoId(), v.passageirosPrevistos()))
			.toList();
		Map<UUID, String> rotulos = new HashMap<>();
		motivos.forEach((v, m) -> rotulos.put(v, m.rotulo()));
		Map<UUID, String> textos = new HashMap<>();
		ausencias.forEach((m, a) -> textos.put(m, a.texto()));
		Quadro quadro = new Quadro(dia, doQuadro, frota, rotulos, motoristas, naoPodem, textos, exigencias,
				rotulosDosMotoristas);
		return new Lido(quadro, doDia, motivos, ausencias, alteracoes, ultimoEnvio, trechosDosMotoristas,
				resumosDosMotoristas);
	}

	/** As alterações de D na ordem de gravação (015b e 015c). */
	List<Alteracao> alteracoes(LocalDate dia) {
		return jdbc.sql("""
				select id, acao_id, tipo, viagem_id, antes_id, antes_rotulo, depois_id, depois_rotulo, enviada_em,
				       desfeita_em, ordem
				  from movia.escala_alteracao where dia = ? order by ordem""")
			.param(dia)
			.query((rs, i) -> new Alteracao(rs.getObject("id", UUID.class), rs.getObject("acao_id", UUID.class),
					rs.getString("tipo"), rs.getObject("viagem_id", UUID.class), rs.getObject("antes_id", UUID.class),
					rs.getString("antes_rotulo"), rs.getObject("depois_id", UUID.class), rs.getString("depois_rotulo"),
					rs.getObject("enviada_em") != null, rs.getObject("desfeita_em") != null, rs.getLong("ordem")))
			.list();
	}

	/** A soma das alterações marcadas como enviadas em D, em todos os envios do dia (036, RN-4). */
	int enviadasNoDia(LocalDate dia) {
		return jdbc.sql("select coalesce(sum(quantidade), 0) from movia.escala_envio where dia = ?")
			.param(dia)
			.query(Integer.class)
			.single();
	}

	/**
	 * Uma viagem trocada na escala de D, para o "Diário de hoje" (031b).
	 * @param tipo {@code veiculo} ou {@code motorista}
	 * @param depois o prefixo ou o nome de quem entrou
	 * @param viagem o nº da viagem ("031")
	 * @param linha o código da linha ("302")
	 */
	record TrocaGravada(UUID acao, String tipo, UUID depoisId, String depois, Instant criadaEm,
			boolean enviada, String viagem, String linha) {
	}

	/** As trocas de veículo e de motorista de D que não foram desfeitas, na ordem de gravação (015b e 015c). */
	List<TrocaGravada> trocas(LocalDate dia) {
		return jdbc.sql("""
				select a.acao_id, a.tipo, a.depois_id, a.depois_rotulo, a.criada_em, a.enviada_em, v.numero, l.codigo
				  from movia.escala_alteracao a
				  join movia.viagem v on v.id = a.viagem_id
				  join movia.linha l on l.id = v.linha_id
				 where a.dia = ? and a.tipo in ('veiculo', 'motorista') and a.desfeita_em is null
				 order by a.ordem""")
			.param(dia)
			.query((rs, i) -> new TrocaGravada(rs.getObject("acao_id", UUID.class), rs.getString("tipo"),
					rs.getObject("depois_id", UUID.class), rs.getString("depois_rotulo"),
					rs.getObject("criada_em", OffsetDateTime.class).toInstant(),
					rs.getObject("enviada_em") != null, String.format("%03d", rs.getInt("numero")),
					rs.getString("codigo")))
			.list();
	}

	/**
	 * O id é de um operador do cadastro que não tem o cargo Motorista (051b, RN-8): escolhê-lo pela API é recusado
	 * com "Escolha um motorista.", e não com "não encontrado".
	 */
	boolean operadorQueNaoDirige(UUID id) {
		return jdbc.sql("select count(*) from movia.motorista where id = ? and not movia.dirige(cargo_id)")
			.param(id)
			.query(Integer.class)
			.single() > 0;
	}

	/** Motorista → telefone com DDD, só os números (013a), para o link do WhatsApp (015c, RN-5). */
	Map<UUID, String> telefones() {
		Map<UUID, String> telefones = new HashMap<>();
		jdbc.sql("select id, telefone from movia.motorista")
			.query((rs, i) -> Map.entry(rs.getObject("id", UUID.class), rs.getString("telefone")))
			.list()
			.forEach(e -> telefones.put(e.getKey(), e.getValue()));
		return telefones;
	}

}
