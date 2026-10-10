package br.com.movia.rentabilidade.internal;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.contratos.ContratosDaEmpresa;
import br.com.movia.linhas.LinhasDaEmpresa;
import br.com.movia.medicoes.MedicoesDaEmpresa;

/**
 * A tabela da Rentabilidade (demanda 028), só leitura, na transação com a empresa do contexto: o RLS isola
 * as empresas. Os custos são os estimados gravados (RN-4); a receita é o valor da medição do contrato na
 * competência, lido na hora pela {@link MedicoesDaEmpresa} (RN-2); custo total, margem e margem % são
 * calculados aqui (RN-3). Número e cliente do contrato sem medição vêm da {@link ContratosDaEmpresa}.
 */
@Service
class ServicoDeRentabilidade {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	private static final BigDecimal CEM = BigDecimal.valueOf(100);

	/** Os custos gravados de um contrato, antes de saber a receita. */
	private record Custo(UUID contratoId, BigDecimal combustivel, BigDecimal motoristas, BigDecimal manutencao,
			BigDecimal veiculos, int motoristasAlocados, int kmEstimado) {
	}

	/**
	 * Uma linha da tabela.
	 * @param medicaoId a medição do contrato na competência, para o link da receita; nula sem medição
	 * @param receita o valor da medição; nula sem medição
	 * @param veiculos seguro e depreciação
	 * @param margem receita - custo total; nula sem receita
	 * @param margemPercentual margem / receita, em %, com uma casa; nula sem receita (ou com receita zero)
	 */
	record Linha(UUID contratoId, String contrato, String cliente, UUID medicaoId, BigDecimal receita,
			BigDecimal combustivel, BigDecimal motoristas, int motoristasAlocados, BigDecimal manutencao,
			BigDecimal veiculos, int kmEstimado, BigDecimal custoTotal, BigDecimal margem,
			BigDecimal margemPercentual) {
	}

	/**
	 * A linha de total. Os custos somam todos os contratos; a receita, a margem e a margem % somam só os
	 * contratos com medição [HIPÓTESE].
	 */
	record Total(BigDecimal receita, BigDecimal combustivel, BigDecimal motoristas, int motoristasAlocados,
			BigDecimal manutencao, BigDecimal veiculos, BigDecimal custoTotal, BigDecimal margem,
			BigDecimal margemPercentual) {
	}

	/**
	 * A tabela de uma competência e as competências que têm custo, da mais recente para a mais antiga.
	 * @param total nulo quando o mês não tem custo
	 */
	record Tabela(String competencia, List<String> competencias, List<Linha> contratos, Total total) {
	}

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final MedicoesDaEmpresa medicoes;
	private final ContratosDaEmpresa contratos;
	private final LinhasDaEmpresa linhasDaEmpresa;

	ServicoDeRentabilidade(JdbcClient jdbc, TransactionTemplate transacao, MedicoesDaEmpresa medicoes,
			ContratosDaEmpresa contratos, LinhasDaEmpresa linhasDaEmpresa) {
		this.jdbc = jdbc;
		this.transacao = transacao;
		this.medicoes = medicoes;
		this.contratos = contratos;
		this.linhasDaEmpresa = linhasDaEmpresa;
	}

	Tabela tabela(YearMonth competencia) {
		return transacao.execute(s -> {
			List<String> competencias = jdbc
				.sql("select distinct competencia from movia.rentabilidade_custo order by competencia desc")
				.query((rs, i) -> YearMonth.from(rs.getObject(1, LocalDate.class)).toString())
				.list();
			List<Custo> custos = jdbc.sql("""
					select contrato_id, combustivel, motoristas, manutencao, veiculos, motoristas_alocados, km_estimado
					  from movia.rentabilidade_custo where competencia = ?""")
				.param(competencia.atDay(1))
				.query((rs, i) -> new Custo(rs.getObject("contrato_id", UUID.class), rs.getBigDecimal("combustivel"),
						rs.getBigDecimal("motoristas"), rs.getBigDecimal("manutencao"), rs.getBigDecimal("veiculos"),
						rs.getInt("motoristas_alocados"), rs.getInt("km_estimado")))
				.list();
			if (custos.isEmpty()) {
				return new Tabela(competencia.toString(), competencias, List.of(), null);
			}
			Map<UUID, MedicoesDaEmpresa.Resumo> medicaoPorContrato = medicoes.daCompetencia(competencia)
				.stream()
				.collect(Collectors.toMap(MedicoesDaEmpresa.Resumo::contratoId, Function.identity(), (a, b) -> a));
			Map<UUID, ContratosDaEmpresa.Resumo> contratoPorId = contratos.listar()
				.stream()
				.collect(Collectors.toMap(ContratosDaEmpresa.Resumo::id, Function.identity()));
			List<Linha> linhas = custos.stream()
				.map(c -> linha(c, contratoPorId.get(c.contratoId()), medicaoPorContrato.get(c.contratoId())))
				.sorted(Comparator.comparing(Linha::contratoId, linhasDaEmpresa.contratosNaOrdemDasLinhas())
					.thenComparing(Linha::contrato, Comparator.nullsLast(Comparator.naturalOrder())))
				.toList();
			return new Tabela(competencia.toString(), competencias, linhas, total(linhas));
		});
	}

	private static Linha linha(Custo c, ContratosDaEmpresa.Resumo contrato, MedicoesDaEmpresa.Resumo medicao) {
		BigDecimal custoTotal = c.combustivel().add(c.motoristas()).add(c.manutencao()).add(c.veiculos());
		BigDecimal receita = medicao == null ? null : medicao.valor();
		BigDecimal margem = receita == null ? null : receita.subtract(custoTotal);
		return new Linha(c.contratoId(), contrato == null ? null : contrato.numero(),
				contrato == null ? null : contrato.cliente(), medicao == null ? null : medicao.id(), receita,
				c.combustivel(), c.motoristas(), c.motoristasAlocados(), c.manutencao(), c.veiculos(), c.kmEstimado(),
				custoTotal, margem, percentual(margem, receita));
	}

	private static Total total(List<Linha> linhas) {
		List<Linha> comReceita = linhas.stream().filter(l -> l.receita() != null).toList();
		BigDecimal receita = comReceita.isEmpty() ? null : soma(comReceita, Linha::receita);
		BigDecimal margem = comReceita.isEmpty() ? null : soma(comReceita, Linha::margem);
		return new Total(receita, soma(linhas, Linha::combustivel), soma(linhas, Linha::motoristas),
				linhas.stream().mapToInt(Linha::motoristasAlocados).sum(), soma(linhas, Linha::manutencao),
				soma(linhas, Linha::veiculos), soma(linhas, Linha::custoTotal), margem, percentual(margem, receita));
	}

	private static BigDecimal soma(List<Linha> linhas, Function<Linha, BigDecimal> campo) {
		return linhas.stream().map(campo).filter(Objects::nonNull).reduce(BigDecimal.ZERO, BigDecimal::add);
	}

	/** RN-3: margem / receita, em %, com uma casa e meia para cima (−18,47 vira −18,5). */
	static BigDecimal percentual(BigDecimal margem, BigDecimal receita) {
		if (margem == null || receita == null || receita.signum() == 0) {
			return null;
		}
		return margem.multiply(CEM).divide(receita, 1, RoundingMode.HALF_UP);
	}

}
