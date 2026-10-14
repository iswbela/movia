package br.com.movia.rentabilidade.internal;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.contratos.ContratosDaEmpresa;
import br.com.movia.medicoes.MedicoesDaEmpresa;

/**
 * A Rentabilidade com premissas (demanda 030c; os custos vêm da 028), só leitura, na transação com a empresa
 * do contexto: o RLS isola as empresas. Entrega a última competência com custos, as premissas de referência
 * dela e, por contrato, a receita (o valor da medição, lido na hora pela {@link MedicoesDaEmpresa}), os custos
 * estimados gravados e a frota por tipo de veículo. A conta da estimativa com as premissas da tela (RN-3) é
 * feita na tela, sem gravar nada (RN-7): com as premissas de referência, o custo é o gravado.
 */
@Service
class ServicoDeRentabilidade {

	/** Os 4 custos estimados gravados (028). @param veiculos seguro e desgaste (depreciação) */
	record Custos(BigDecimal combustivel, BigDecimal motoristas, BigDecimal manutencao, BigDecimal veiculos) {
	}

	/** RN-1: quantos veículos do tipo e quantos km eles rodaram. @param tipo {@code onibus}, {@code micro} ou {@code van} */
	record Frota(String tipo, int quantidade, int km) {
	}

	/**
	 * RN-1: as premissas de referência da competência.
	 * @param diesel preço do litro, R$/L
	 * @param consumoOnibus km/L (e os outros consumos)
	 * @param motorista custo mensal de cada motorista alocado, R$/mês
	 * @param manutencaoOnibus R$/km (e as outras manutenções)
	 * @param seguroOnibus seguro e desgaste, R$ por veículo e mês (e os outros seguros)
	 */
	record Premissas(BigDecimal diesel, BigDecimal consumoOnibus, BigDecimal consumoMicro, BigDecimal consumoVan,
			BigDecimal motorista, BigDecimal manutencaoOnibus, BigDecimal manutencaoMicro, BigDecimal manutencaoVan,
			BigDecimal seguroOnibus, BigDecimal seguroMicro, BigDecimal seguroVan) {
	}

	/**
	 * Uma linha da tabela.
	 * @param cliente o nome do cadastro
	 * @param modelo {@code fixo_mensal_por_veiculo}, {@code por_viagem} ou {@code por_km}
	 * @param medicaoId a medição do contrato na competência; nula sem medição
	 * @param receita o valor da medição; nula sem medição
	 * @param frota por tipo, na ordem ônibus, micro, van
	 */
	record Contrato(UUID contratoId, String numero, String cliente, String modelo, UUID medicaoId, BigDecimal receita,
			Custos custos, int motoristasAlocados, List<Frota> frota) {
	}

	/**
	 * A seção.
	 * @param competencia "2026-09", a última com custos (RN-2); nula sem custo
	 * @param mesesComCusto quantas competências têm custo
	 * @param premissas as de referência da competência; nulas se não foram gravadas
	 * @param contratos da maior receita para a menor (RN-5), sem receita no fim
	 */
	record Rentabilidade(String competencia, int mesesComCusto, Premissas premissas, List<Contrato> contratos) {
	}

	/**
	 * A medição do contrato na competência, para a gaveta (RN-9).
	 * @param status {@code rascunho}, {@code em_conferencia}, {@code enviada_ao_cliente}, {@code aprovada},
	 *        {@code faturada} ou {@code contestada}
	 * @param pontualidade em %, com uma casa; nula sem viagem realizada
	 */
	record Medicao(UUID id, String status, String notaFiscal, int previstas, int realizadas, int naoRealizadas,
			int extras, BigDecimal pontualidade, int kmEmLinha) {
	}

	/**
	 * A gaveta do contrato (RN-9 e RN-10).
	 * @param competencia a da seção; nula sem custo
	 * @param medicao nula sem medição na competência
	 * @param falhas da mais antiga para a mais recente
	 */
	record Gaveta(UUID contratoId, String numero, String objeto, UUID clienteId, String cliente, String contatoNome,
			String contatoCargo, LocalDate vigenciaInicio, LocalDate vigenciaFim, int toleranciaAtrasoMin,
			ContratosDaEmpresa.Cobranca cobranca, ContratosDaEmpresa.Reajuste reajuste, String competencia,
			Medicao medicao, List<MedicoesDaEmpresa.Falha> falhas) {
	}

	private static final List<String> TIPOS = List.of("onibus", "micro", "van");

	/** Os custos gravados de um contrato, antes de saber a receita. */
	private record Custo(UUID contratoId, Custos custos, int motoristasAlocados) {
	}

	/** Uma linha da frota, antes de agrupar por contrato. */
	private record FrotaDoContrato(UUID contratoId, Frota frota) {
	}

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final MedicoesDaEmpresa medicoes;
	private final ContratosDaEmpresa contratos;

	ServicoDeRentabilidade(JdbcClient jdbc, TransactionTemplate transacao, MedicoesDaEmpresa medicoes,
			ContratosDaEmpresa contratos) {
		this.jdbc = jdbc;
		this.transacao = transacao;
		this.medicoes = medicoes;
		this.contratos = contratos;
	}

	Rentabilidade consultar() {
		return consultar(null);
	}

	/**
	 * A competência pedida (039, RN-2); nula, a última com custos. Sem custo na competência, a resposta vem
	 * como a de quem não tem custo: competência nula e nenhum contrato.
	 */
	Rentabilidade consultar(YearMonth pedida) {
		return transacao.execute(s -> {
			List<LocalDate> competencias = competencias();
			if (competencias.isEmpty() || (pedida != null && !competencias.contains(pedida.atDay(1)))) {
				return new Rentabilidade(null, competencias.size(), null, List.of());
			}
			YearMonth competencia = pedida != null ? pedida : YearMonth.from(competencias.getFirst());
			LocalDate dia1 = competencia.atDay(1);
			List<Custo> custos = jdbc.sql("""
					select contrato_id, combustivel, motoristas, manutencao, veiculos, motoristas_alocados
					  from movia.rentabilidade_custo where competencia = ?""")
				.param(dia1)
				.query((rs, i) -> new Custo(rs.getObject("contrato_id", UUID.class),
						new Custos(rs.getBigDecimal("combustivel"), rs.getBigDecimal("motoristas"),
								rs.getBigDecimal("manutencao"), rs.getBigDecimal("veiculos")),
						rs.getInt("motoristas_alocados")))
				.list();
			Map<UUID, List<Frota>> frota = frota(dia1);
			Map<UUID, MedicoesDaEmpresa.Resumo> medicaoPorContrato = medicoes.daCompetencia(competencia)
				.stream()
				.collect(Collectors.toMap(MedicoesDaEmpresa.Resumo::contratoId, Function.identity(), (a, b) -> a));
			Map<UUID, ContratosDaEmpresa.Resumo> contratoPorId = contratos.listar()
				.stream()
				.collect(Collectors.toMap(ContratosDaEmpresa.Resumo::id, Function.identity()));
			List<Contrato> linhas = custos.stream()
				.map(c -> linha(c, contratoPorId.get(c.contratoId()), medicaoPorContrato.get(c.contratoId()),
						frota.getOrDefault(c.contratoId(), List.of())))
				.sorted(Comparator.comparing(Contrato::receita, Comparator.nullsLast(Comparator.reverseOrder()))
					.thenComparing(Contrato::numero, Comparator.nullsLast(Comparator.naturalOrder())))
				.toList();
			return new Rentabilidade(competencia.toString(), competencias.size(), premissas(dia1), linhas);
		});
	}

	/** A gaveta do contrato; vazia se o contrato não existe na empresa (RN-13). */
	Optional<Gaveta> gaveta(UUID contratoId) {
		return transacao.execute(s -> contratos.buscar(contratoId).map(c -> {
			List<LocalDate> competencias = competencias();
			YearMonth competencia = competencias.isEmpty() ? null : YearMonth.from(competencias.getFirst());
			Optional<MedicoesDaEmpresa.Operacao> operacao = competencia == null ? Optional.empty()
					: medicoes.doContrato(contratoId, competencia);
			Medicao medicao = operacao.map(ServicoDeRentabilidade::medicao).orElse(null);
			return new Gaveta(c.id(), c.numero(), c.objeto(), c.cliente().id(), c.cliente().nome(),
					c.cliente().contatoNome(), c.cliente().contatoCargo(), c.vigenciaInicio(), c.vigenciaFim(),
					c.toleranciaAtrasoMin(), c.cobranca(), c.reajuste(),
					competencia == null ? null : competencia.toString(), medicao,
					operacao.map(MedicoesDaEmpresa.Operacao::falhas).orElse(List.of()));
		}));
	}

	private static Contrato linha(Custo c, ContratosDaEmpresa.Resumo contrato, MedicoesDaEmpresa.Resumo medicao,
			List<Frota> frota) {
		return new Contrato(c.contratoId(), contrato == null ? null : contrato.numero(),
				contrato == null ? null : contrato.cliente(), contrato == null ? null : contrato.cobrancaModelo(),
				medicao == null ? null : medicao.id(), medicao == null ? null : medicao.valor(), c.custos(),
				c.motoristasAlocados(), frota);
	}

	private static Medicao medicao(MedicoesDaEmpresa.Operacao o) {
		MedicoesDaEmpresa.Resumo r = o.resumo();
		return new Medicao(r.id(), r.status(), r.notaFiscal(), r.previstas(), r.realizadas(), r.naoRealizadas(),
				r.extras(), r.pontualidade(), o.kmEmLinha());
	}

	/** As competências com custo, da mais recente para a mais antiga. */
	private List<LocalDate> competencias() {
		return jdbc.sql("select distinct competencia from movia.rentabilidade_custo order by competencia desc")
			.query((rs, i) -> rs.getObject(1, LocalDate.class))
			.list();
	}

	private Map<UUID, List<Frota>> frota(LocalDate competencia) {
		return jdbc.sql("""
				select contrato_id, tipo_veiculo, quantidade, km
				  from movia.rentabilidade_frota where competencia = ?""")
			.param(competencia)
			.query((rs, i) -> new FrotaDoContrato(rs.getObject("contrato_id", UUID.class),
					new Frota(rs.getString("tipo_veiculo"), rs.getInt("quantidade"), rs.getInt("km"))))
			.list()
			.stream()
			.sorted(Comparator.comparing(l -> TIPOS.indexOf(l.frota().tipo())))
			.collect(Collectors.groupingBy(FrotaDoContrato::contratoId,
					Collectors.mapping(FrotaDoContrato::frota, Collectors.toList())));
	}

	private Premissas premissas(LocalDate competencia) {
		return jdbc.sql("""
				select diesel_litro, consumo_onibus, consumo_micro, consumo_van, custo_motorista, manutencao_onibus,
				       manutencao_micro, manutencao_van, seguro_onibus, seguro_micro, seguro_van
				  from movia.rentabilidade_premissa where competencia = ?""")
			.param(competencia)
			.query((rs, i) -> new Premissas(rs.getBigDecimal("diesel_litro"), rs.getBigDecimal("consumo_onibus"),
					rs.getBigDecimal("consumo_micro"), rs.getBigDecimal("consumo_van"),
					rs.getBigDecimal("custo_motorista"), rs.getBigDecimal("manutencao_onibus"),
					rs.getBigDecimal("manutencao_micro"), rs.getBigDecimal("manutencao_van"),
					rs.getBigDecimal("seguro_onibus"), rs.getBigDecimal("seguro_micro"),
					rs.getBigDecimal("seguro_van")))
			.optional()
			.orElse(null);
	}

}
