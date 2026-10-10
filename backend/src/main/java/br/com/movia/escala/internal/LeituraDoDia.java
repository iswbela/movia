package br.com.movia.escala.internal;

import java.time.LocalDate;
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
import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * Lê tudo o que a escala de um dia precisa (015a e 015b), na transação de quem chama e na empresa do
 * contexto (o RLS isola as empresas): as viagens pela {@link ViagensDaEmpresa}, os veículos que não podem
 * rodar por cada {@link VeiculosIndisponiveis}, o "Pode dirigir" pela {@link DocumentosDosDonos}, as
 * exigências pela {@link ContratosDaEmpresa} e, por consulta de leitura, veículos, motoristas, ausências e
 * as alterações do dia.
 */
@Component
class LeituraDoDia {

	private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");

	/** Uma ausência em D (015a, RN-7). @param texto "Folga", "Férias até 20/10/2026" */
	record Ausencia(UUID motoristaId, String tipo, LocalDate fim, String texto) {
	}

	/**
	 * Uma alteração de D (015b, RN-9).
	 * @param tipo {@code veiculo}, {@code motorista} ou {@code afastamento}
	 * @param antesId no afastamento, o motorista afastado
	 */
	record Alteracao(UUID id, UUID acaoId, String tipo, UUID viagemId, UUID antesId, String antesRotulo,
			UUID depoisId, String depoisRotulo, boolean enviada) {
	}

	/**
	 * @param motivos veículo → por que não pode rodar no dia (o primeiro, na ordem das implementações)
	 * @param ausencias motorista → ausência em D
	 */
	record Lido(Quadro quadro, List<ViagensDaEmpresa.Resumo> resumos, Map<UUID, Motivo> motivos,
			Map<UUID, Ausencia> ausencias, List<Alteracao> alteracoes) {

		/** Motorista → viagens em que ele foi afastado após a chegada (RN-8). */
		Map<UUID, Set<UUID>> afastados() {
			return alteracoes.stream()
				.filter(a -> "afastamento".equals(a.tipo()))
				.collect(Collectors.groupingBy(Alteracao::antesId,
						Collectors.mapping(Alteracao::viagemId, Collectors.toSet())));
		}

	}

	private final JdbcClient jdbc;
	private final ViagensDaEmpresa viagens;
	private final ContratosDaEmpresa contratos;
	private final DocumentosDosDonos documentos;
	private final List<VeiculosIndisponiveis> indisponibilidades;

	LeituraDoDia(JdbcClient jdbc, ViagensDaEmpresa viagens, ContratosDaEmpresa contratos,
			DocumentosDosDonos documentos, List<VeiculosIndisponiveis> indisponibilidades) {
		this.jdbc = jdbc;
		this.viagens = viagens;
		this.contratos = contratos;
		this.documentos = documentos;
		this.indisponibilidades = indisponibilidades;
	}

	Lido ler(LocalDate dia) {
		List<ViagensDaEmpresa.Resumo> doDia = viagens.doDia(dia);
		List<VeiculoDaFrota> frota = jdbc
			.sql("select id, prefixo, tipo, lugares, ano, ar_condicionado, ativo from movia.veiculo order by prefixo")
			.query((rs, i) -> new VeiculoDaFrota(rs.getObject("id", UUID.class), rs.getString("prefixo"),
					rs.getString("tipo"), rs.getInt("lugares"), rs.getInt("ano"), rs.getBoolean("ar_condicionado"),
					rs.getBoolean("ativo")))
			.list();
		List<MotoristaDaEmpresa> motoristas = jdbc.sql("select id, nome, ativo from movia.motorista order by nome")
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

		Map<UUID, Ausencia> ausencias = new LinkedHashMap<>();
		jdbc.sql("""
				select motorista_id, tipo, fim from movia.ausencia_motorista
				 where inicio <= ? and fim >= ? order by inicio""")
			.param(dia)
			.param(dia)
			.query((rs, i) -> {
				String tipo = rs.getString("tipo");
				LocalDate fim = rs.getObject("fim", LocalDate.class);
				String nome = "ferias".equals(tipo) ? "Férias" : "Folga";
				return new Ausencia(rs.getObject("motorista_id", UUID.class), tipo, fim,
						fim.equals(dia) ? nome : nome + " até " + fim.format(DATA));
			})
			.list()
			.forEach(a -> ausencias.putIfAbsent(a.motoristaId(), a));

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

		List<Alteracao> alteracoes = jdbc.sql("""
				select id, acao_id, tipo, viagem_id, antes_id, antes_rotulo, depois_id, depois_rotulo, enviada_em
				  from movia.escala_alteracao where dia = ? order by criada_em, id""")
			.param(dia)
			.query((rs, i) -> new Alteracao(rs.getObject("id", UUID.class), rs.getObject("acao_id", UUID.class),
					rs.getString("tipo"), rs.getObject("viagem_id", UUID.class), rs.getObject("antes_id", UUID.class),
					rs.getString("antes_rotulo"), rs.getObject("depois_id", UUID.class), rs.getString("depois_rotulo"),
					rs.getObject("enviada_em") != null))
			.list();

		List<ViagemDoDia> doQuadro = doDia.stream()
			.map(v -> new ViagemDoDia(v.id(), v.numero(), v.saidaPrevista(), v.chegadaPrevista(), v.status(), v.tipo(),
					v.veiculoId(), v.veiculo(), v.motoristaId(), v.motorista(), v.contratoId(), v.passageirosPrevistos()))
			.toList();
		Map<UUID, String> rotulos = new HashMap<>();
		motivos.forEach((v, m) -> rotulos.put(v, m.rotulo()));
		Map<UUID, String> textos = new HashMap<>();
		ausencias.forEach((m, a) -> textos.put(m, a.texto()));
		Quadro quadro = new Quadro(dia, doQuadro, frota, rotulos, motoristas, naoPodem, textos, exigencias);
		return new Lido(quadro, doDia, motivos, ausencias, alteracoes);
	}

}
