package br.com.movia.contas.internal;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.contratos.ContratosDaEmpresa;

/**
 * Consultas das contas (demanda 027), só leitura, na transação com a empresa do contexto: o RLS isola as
 * empresas. A situação é calculada aqui, não gravada (RN-2), e a janela é de 30 dias (RN-3). O nome do
 * cliente vem da {@link ContratosDaEmpresa}.
 */
@Service
class ServicoDeContas {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	/** A janela da tela e do cartão (RN-3). */
	static final int JANELA_DIAS = 30;

	static final String QUITADA = "quitada";
	static final String EM_ATRASO = "em_atraso";
	static final String A_VENCER = "a_vencer";

	/**
	 * Uma conta da lista.
	 * @param numero "CR-1279", "CP-0901"
	 * @param cliente nome do cliente, só na conta a receber
	 * @param descricao "NF 1.279 — medição ago/2026"; na conta a pagar, o fornecedor
	 * @param categoria só na conta a pagar ("Frota")
	 * @param quitadaEm data do recebimento ou do pagamento; nula se não quitada
	 * @param situacao {@code em_atraso}, {@code a_vencer} ou {@code quitada} (RN-2)
	 */
	record Conta(UUID id, String numero, LocalDate vencimento, String cliente, String descricao, String categoria,
			BigDecimal valor, LocalDate quitadaEm, String situacao) {
	}

	/** O último saldo informado até hoje. */
	record Saldo(LocalDate data, BigDecimal valor, String observacao) {
	}

	/**
	 * Os números do alto da tela e do cartão do Início.
	 * @param aReceber a receber a vencer em até 30 dias, sem o em atraso
	 * @param emAtraso a receber vencido e não recebido, de qualquer idade
	 * @param aPagar a pagar a vencer em até 30 dias, sem o em atraso
	 * @param saldo nulo se a empresa não informou saldo
	 * @param saldoPrevisto saldo + a receber - a pagar (RN-3); nulo sem saldo
	 */
	record Resumo(BigDecimal aReceber, BigDecimal emAtraso, BigDecimal aPagar, Saldo saldo, BigDecimal saldoPrevisto) {
	}

	/**
	 * A tela.
	 * @param hoje o dia das contas, para a tela escrever "vence em N dias"
	 * @param receber em atraso, a vencer em até 30 dias e recebidas nos últimos 30 dias
	 * @param pagar o mesmo, para as contas a pagar
	 */
	record Painel(LocalDate hoje, Resumo resumo, List<Conta> receber, List<Conta> pagar) {
	}

	/** Em atraso e a vencer pelo vencimento; quitadas da mais recente para a mais antiga. */
	private static final Comparator<Conta> ORDEM = (a, b) -> {
		boolean qa = a.quitadaEm() != null;
		boolean qb = b.quitadaEm() != null;
		if (qa != qb) {
			return qa ? 1 : -1;
		}
		int c = qa ? b.quitadaEm().compareTo(a.quitadaEm()) : a.vencimento().compareTo(b.vencimento());
		return c != 0 ? c : a.numero().compareTo(b.numero());
	};

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final ContratosDaEmpresa contratos;

	ServicoDeContas(JdbcClient jdbc, TransactionTemplate transacao, ContratosDaEmpresa contratos) {
		this.jdbc = jdbc;
		this.transacao = transacao;
		this.contratos = contratos;
	}

	/** As contas da janela de {@code hoje}, com o resumo e o nome do cliente de cada conta a receber. */
	Painel consultar(LocalDate hoje) {
		return consultar(hoje, true);
	}

	/**
	 * Só o resumo, para o cartão do Início: sem o nome dos clientes, que o cartão não mostra (evita consultar
	 * os contratos a cada Início).
	 */
	Resumo resumo(LocalDate hoje) {
		return consultar(hoje, false).resumo();
	}

	private Painel consultar(LocalDate hoje, boolean comClientes) {
		return transacao.execute(s -> {
			LocalDate fim = hoje.plusDays(JANELA_DIAS);
			LocalDate inicio = hoje.minusDays(JANELA_DIAS);
			// O campo cliente leva o id do cliente até a troca pelo nome (comNomeDoCliente).
			List<Conta> receber = jdbc.sql("""
					select id, numero, vencimento, cliente_id, descricao, valor, recebido_em
					  from movia.conta_receber
					 where (recebido_em is null and vencimento <= ?) or recebido_em >= ?""")
				.params(fim, inicio)
				.query((rs, i) -> new Conta(rs.getObject("id", UUID.class), rs.getString("numero"),
						rs.getObject("vencimento", LocalDate.class), rs.getObject("cliente_id", UUID.class).toString(),
						rs.getString("descricao"), null, rs.getBigDecimal("valor"),
						rs.getObject("recebido_em", LocalDate.class),
						situacao(rs, "recebido_em", hoje)))
				.list()
				.stream()
				.sorted(ORDEM)
				.toList();
			if (comClientes && !receber.isEmpty()) {
				receber = comNomeDoCliente(receber);
			}
			List<Conta> pagar = jdbc.sql("""
					select id, numero, vencimento, descricao, categoria, valor, pago_em
					  from movia.conta_pagar
					 where (pago_em is null and vencimento <= ?) or pago_em >= ?""")
				.params(fim, inicio)
				.query((rs, i) -> new Conta(rs.getObject("id", UUID.class), rs.getString("numero"),
						rs.getObject("vencimento", LocalDate.class), null, rs.getString("descricao"),
						rs.getString("categoria"), rs.getBigDecimal("valor"), rs.getObject("pago_em", LocalDate.class),
						situacao(rs, "pago_em", hoje)))
				.list()
				.stream()
				.sorted(ORDEM)
				.toList();
			Saldo saldo = jdbc.sql("""
					select data, valor, observacao from movia.saldo_bancario
					 where data <= ? order by data desc limit 1""")
				.param(hoje)
				.query((rs, i) -> new Saldo(rs.getObject("data", LocalDate.class), rs.getBigDecimal("valor"),
						rs.getString("observacao")))
				.optional()
				.orElse(null);
			return new Painel(hoje, resumo(receber, pagar, saldo), receber, pagar);
		});
	}

	/** Troca o id do cliente pelo nome, da {@link ContratosDaEmpresa}; cliente sem contrato fica nulo. */
	private List<Conta> comNomeDoCliente(List<Conta> receber) {
		Map<String, String> nomes = contratos.listar()
			.stream()
			.filter(c -> c.clienteId() != null)
			.collect(Collectors.toMap(c -> c.clienteId().toString(), ContratosDaEmpresa.Resumo::cliente, (a, b) -> a));
		return receber.stream()
			.map(c -> new Conta(c.id(), c.numero(), c.vencimento(), nomes.get(c.cliente()), c.descricao(), c.categoria(),
					c.valor(), c.quitadaEm(), c.situacao()))
			.toList();
	}

	/** RN-3: saldo previsto = saldo + a receber a vencer - a pagar a vencer; o em atraso não entra. */
	static Resumo resumo(List<Conta> receber, List<Conta> pagar, Saldo saldo) {
		BigDecimal aReceber = soma(receber, A_VENCER);
		BigDecimal aPagar = soma(pagar, A_VENCER);
		BigDecimal previsto = saldo == null ? null : saldo.valor().add(aReceber).subtract(aPagar);
		return new Resumo(aReceber, soma(receber, EM_ATRASO), aPagar, saldo, previsto);
	}

	private static BigDecimal soma(List<Conta> contas, String situacao) {
		return contas.stream()
			.filter(c -> situacao.equals(c.situacao()))
			.map(Conta::valor)
			.reduce(BigDecimal.ZERO, BigDecimal::add);
	}

	/** RN-2: quitada se tem a data; em atraso se venceu antes de hoje; a vencer, o resto. */
	static String situacao(LocalDate vencimento, LocalDate quitadaEm, LocalDate hoje) {
		if (quitadaEm != null) {
			return QUITADA;
		}
		return vencimento.isBefore(hoje) ? EM_ATRASO : A_VENCER;
	}

	private static String situacao(ResultSet rs, String colunaDaQuitacao, LocalDate hoje) throws SQLException {
		return situacao(rs.getObject("vencimento", LocalDate.class), rs.getObject(colunaDaQuitacao, LocalDate.class),
				hoje);
	}

}
