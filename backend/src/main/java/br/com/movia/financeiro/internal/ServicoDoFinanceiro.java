package br.com.movia.financeiro.internal;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.contas.ContasDaEmpresa;
import br.com.movia.contratos.ContratosDaEmpresa;
import br.com.movia.medicoes.MedicoesDaEmpresa;

/**
 * A leitura do Financeiro (demanda 030a), numa transação com a empresa do contexto: o RLS isola as empresas.
 * Resolve aqui o que depende de outros módulos (o contrato de cada conta a receber, RN-5, e o mês da medição
 * ligada); o resto (período, situação, filtros, atenção e posição) é contado na tela, sobre as contas.
 */
@Service
class ServicoDoFinanceiro {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	/** RN-3: toda conta a receber é Receita, com a categoria "Medição" [HIPÓTESE]. */
	static final String CATEGORIA_DA_RECEITA = "Medição";
	/** RN-11, item 3: as medições do mês anterior que ainda não foram enviadas. */
	static final Set<String> NAO_ENVIADAS = Set.of("rascunho", "em_conferencia", "contestada");
	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");

	/** Contato no cadastro; campos nulos quando faltam. O telefone ("(31) 90000-0404") é o da cobrança (030d). */
	record Cliente(UUID id, String nome, String contatoNome, String contatoCargo, String contatoTelefone) {
	}

	record Contrato(UUID id, String numero, UUID clienteId) {
	}

	/**
	 * Uma conta.
	 * @param tipo {@code receber} (Receita) ou {@code pagar} (Despesa)
	 * @param categoria "Medição" na conta a receber; a gravada na conta a pagar
	 * @param clienteId só na conta a receber
	 * @param contrato número do contrato (RN-5); nulo sem contrato (conta a pagar, ou cliente com mais de um)
	 * @param competenciaDaMedicao "2026-09" quando a conta tem medição ligada; nula sem ela
	 * @param quitadaEm data do recebimento ou do pagamento; nula se não quitada
	 * @param ultimaCobranca a última cobrança pelo WhatsApp (030d, RN-10); nula se nunca foi cobrada
	 */
	record Conta(UUID id, String tipo, String numero, String descricao, String categoria, UUID clienteId,
			String contrato, String competenciaDaMedicao, BigDecimal valor, LocalDate vencimento,
			LocalDate quitadaEm, CobrancasDasContas.Cobranca ultimaCobranca) {

		Conta comCobranca(CobrancasDasContas.Cobranca cobranca) {
			return new Conta(id, tipo, numero, descricao, categoria, clienteId, contrato, competenciaDaMedicao, valor,
					vencimento, quitadaEm, cobranca);
		}

	}

	/**
	 * Uma medição da competência anterior que ainda não foi enviada.
	 * @param status {@code rascunho}, {@code em_conferencia} ou {@code contestada}
	 */
	record MedicaoNaoEnviada(UUID id, String contrato, String cliente, String status, BigDecimal valor) {
	}

	/**
	 * A tela.
	 * @param hoje o dia de São Paulo (RN-3)
	 * @param hora a hora da leitura ("06:40"), para o cabeçalho (RN-6)
	 * @param competenciaAnterior "2026-09": a das medições não enviadas
	 */
	record Painel(LocalDate hoje, String hora, List<Cliente> clientes, List<Contrato> contratos,
			List<Conta> contas, String competenciaAnterior, List<MedicaoNaoEnviada> medicoesNaoEnviadas) {
	}

	private final TransactionTemplate transacao;
	private final ContasDaEmpresa contas;
	private final ContratosDaEmpresa contratos;
	private final MedicoesDaEmpresa medicoes;
	private final CobrancasDasContas cobrancas;

	ServicoDoFinanceiro(TransactionTemplate transacao, ContasDaEmpresa contas, ContratosDaEmpresa contratos,
			MedicoesDaEmpresa medicoes, CobrancasDasContas cobrancas) {
		this.transacao = transacao;
		this.contas = contas;
		this.contratos = contratos;
		this.medicoes = medicoes;
		this.cobrancas = cobrancas;
	}

	Painel consultar(ZonedDateTime agora) {
		LocalDate hoje = agora.toLocalDate();
		YearMonth anterior = YearMonth.from(hoje).minusMonths(1);
		return transacao.execute(s -> {
			List<Cliente> clientes = contratos.clientes()
				.stream()
				.map(c -> new Cliente(c.id(), c.nome(), c.contatoNome(), c.contatoCargo(), c.contatoTelefone()))
				.toList();
			List<Contrato> todosOsContratos = contratos.listar()
				.stream()
				.map(c -> new Contrato(c.id(), c.numero(), c.clienteId()))
				.toList();
			List<ContasDaEmpresa.Conta> lidas = contas.todas();
			Map<UUID, MedicoesDaEmpresa.Resumo> medicoesLigadas = medicoes
				.porIds(lidas.stream().map(ContasDaEmpresa.Conta::medicaoId).filter(Objects::nonNull).toList())
				.stream()
				.collect(Collectors.toMap(MedicoesDaEmpresa.Resumo::id, Function.identity()));
			Map<UUID, List<Contrato>> porCliente = todosOsContratos.stream()
				.filter(c -> c.clienteId() != null)
				.collect(Collectors.groupingBy(Contrato::clienteId));
			Map<UUID, CobrancasDasContas.Cobranca> cobradas = cobrancas.ultimas();
			List<Conta> doPainel = lidas.stream()
				.map(c -> conta(c, medicoesLigadas, porCliente).comCobranca(cobradas.get(c.id())))
				.toList();
			List<MedicaoNaoEnviada> naoEnviadas = medicoes.daCompetencia(anterior)
				.stream()
				.filter(m -> NAO_ENVIADAS.contains(m.status()))
				.map(m -> new MedicaoNaoEnviada(m.id(), m.contrato(), m.cliente(), m.status(), m.valor()))
				.toList();
			return new Painel(hoje, agora.format(HORA), clientes, todosOsContratos, doPainel, anterior.toString(),
					naoEnviadas);
		});
	}

	/** O caixa projetado de D a D + 30 (030b), numa transação com a empresa do contexto. */
	CaixaProjetado.Caixa caixa(LocalDate hoje) {
		return transacao.execute(s -> {
			Map<UUID, String> nomes = contratos.clientes()
				.stream()
				.collect(Collectors.toMap(c -> c.id(), c -> c.nome(), (a, b) -> a));
			return CaixaProjetado.projetar(hoje, contas.saldoAte(hoje), contas.todas(), nomes);
		});
	}

	/**
	 * RN-5: o contrato da medição ligada, se houver; senão o do cliente, se ele tiver um só. Conta a pagar não
	 * tem contrato.
	 */
	static Conta conta(ContasDaEmpresa.Conta c, Map<UUID, MedicoesDaEmpresa.Resumo> medicoesLigadas,
			Map<UUID, List<Contrato>> contratosDoCliente) {
		if (c.tipo() == ContasDaEmpresa.Tipo.PAGAR) {
			return new Conta(c.id(), "pagar", c.numero(), c.descricao(), c.categoria(), null, null, null, c.valor(),
					c.vencimento(), c.quitadaEm(), null);
		}
		MedicoesDaEmpresa.Resumo medicao = c.medicaoId() == null ? null : medicoesLigadas.get(c.medicaoId());
		String contrato;
		if (medicao != null && medicao.contrato() != null) {
			contrato = medicao.contrato();
		} else {
			List<Contrato> doCliente = contratosDoCliente.getOrDefault(c.clienteId(), List.of());
			contrato = doCliente.size() == 1 ? doCliente.getFirst().numero() : null;
		}
		return new Conta(c.id(), "receber", c.numero(), c.descricao(), CATEGORIA_DA_RECEITA, c.clienteId(), contrato,
				medicao == null ? null : medicao.competencia(), c.valor(), c.vencimento(), c.quitadaEm(), null);
	}

}
