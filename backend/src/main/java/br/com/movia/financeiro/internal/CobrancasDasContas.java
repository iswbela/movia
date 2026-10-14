package br.com.movia.financeiro.internal;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.contas.ContasDaEmpresa;
import br.com.movia.contratos.ContratosDaEmpresa;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.UsuarioLogado;

/**
 * Cobrar a nota vencida pelo WhatsApp (demanda 030d). O Movia não envia nada: a tela mostra a mensagem
 * pronta e, depois de registrada a cobrança, abre a conversa pelo link {@code wa.me}. Cada cobrança fica
 * registrada na conta (RN-8), uma por dia, e gera uma linha no histórico da empresa sem o texto (RN-9). Roda
 * na empresa do contexto; o RLS isola as empresas. Quem pode cobrar é decidido no controlador (RN-12).
 */
@Service
class CobrancasDasContas {

	/** A entidade da cobrança no histórico da empresa (RN-9). */
	static final String ENTIDADE = "conta_cobranca";
	static final String ACAO = "cobranca_enviada";
	static final Set<String> TONS = Set.of("cordial", "direto");
	static final int TEXTO_MAXIMO = 2000;
	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");

	/** O que a tela pede: o tom escolhido e a mensagem da prévia (a mesma que vai no link do WhatsApp). */
	record Pedido(String tom, String texto) {
	}

	/**
	 * A última cobrança de uma conta (RN-10).
	 * @param dia o dia de São Paulo ("2026-10-06")
	 * @param hora "06:41"
	 * @param autor quem cobrou ("Sr. Lessa")
	 * @param contato o contato cobrado ("Diego Furtado")
	 */
	record Cobranca(LocalDate dia, String hora, String autor, String tom, String contato) {
	}

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final ContasDaEmpresa contas;
	private final ContratosDaEmpresa contratos;
	private final RegistroDeHistorico registro;
	private final Clock relogio;

	CobrancasDasContas(JdbcClient jdbc, PlatformTransactionManager transacoes, ContasDaEmpresa contas,
			ContratosDaEmpresa contratos, RegistroDeHistorico registro, Optional<Clock> relogio) {
		this.jdbc = jdbc;
		this.transacao = new TransactionTemplate(transacoes);
		this.contas = contas;
		this.contratos = contratos;
		this.registro = registro;
		this.relogio = relogio.orElse(Clock.system(ServicoDoFinanceiro.FUSO));
	}

	/** A última cobrança de cada conta a receber cobrada, pelo id da conta. */
	Map<UUID, Cobranca> ultimas() {
		return transacao.execute(s -> {
			Map<UUID, Cobranca> ultimas = new HashMap<>();
			jdbc.sql("""
					select distinct on (conta_receber_id) conta_receber_id, dia, cobrada_em, autor_nome, tom, contato_nome
					  from movia.conta_cobranca
					 order by conta_receber_id, cobrada_em desc""")
				.query((rs, i) -> ultimas.put(rs.getObject("conta_receber_id", UUID.class),
						new Cobranca(rs.getObject("dia", LocalDate.class),
								hora(rs.getObject("cobrada_em", OffsetDateTime.class)), rs.getString("autor_nome"),
								rs.getString("tom"), rs.getString("contato_nome"))))
				.list();
			return ultimas;
		});
	}

	/**
	 * Registra a cobrança da conta a receber vencida (RN-7 e RN-8): 404 se a conta não existe na empresa (ou
	 * é a pagar); 409 se não está mais vencida, se já foi cobrada hoje ou se o contato não tem telefone. Nada
	 * é gravado na recusa.
	 */
	Cobranca cobrar(UUID contaId, Pedido pedido) {
		String tom = pedido == null ? null : pedido.tom();
		if (tom == null || !TONS.contains(tom)) {
			throw ProblemaDoFinanceiro.invalido("Escolha o tom da mensagem.");
		}
		String texto = pedido.texto() == null ? "" : pedido.texto().strip();
		if (texto.isEmpty() || texto.length() > TEXTO_MAXIMO) {
			throw ProblemaDoFinanceiro.invalido("A mensagem da cobrança está vazia ou longa demais.");
		}
		return transacao.execute(s -> {
			OffsetDateTime agora = OffsetDateTime.now(relogio);
			LocalDate hoje = agora.atZoneSameInstant(ServicoDoFinanceiro.FUSO).toLocalDate();
			ContasDaEmpresa.Conta conta = contas.todas()
				.stream()
				.filter(c -> c.id().equals(contaId) && c.tipo() == ContasDaEmpresa.Tipo.RECEBER)
				.findFirst()
				.orElseThrow(ProblemaDoFinanceiro::contaNaoEncontrada);
			if (conta.quitadaEm() != null || !conta.vencimento().isBefore(hoje)) {
				throw ProblemaDoFinanceiro.conflito(ProblemaDoFinanceiro.NAO_ESTA_VENCIDA);
			}
			if (jaCobradaNoDia(contaId, hoje)) {
				throw ProblemaDoFinanceiro.conflito(ProblemaDoFinanceiro.JA_COBRADA_HOJE);
			}
			ContratosDaEmpresa.Cliente cliente = contratos.clientes()
				.stream()
				.filter(c -> c.id().equals(conta.clienteId()))
				.findFirst()
				.orElse(null);
			if (cliente == null || vazio(cliente.contatoNome()) || vazio(cliente.contatoTelefone())) {
				throw ProblemaDoFinanceiro.conflito(ProblemaDoFinanceiro.SEM_TELEFONE);
			}
			UsuarioLogado quem = UsuarioLogado.atual().orElse(null);
			String autor = quem == null ? "Sistema" : quem.nome();
			UUID id = UUID.randomUUID();
			try {
				jdbc.sql("""
						insert into movia.conta_cobranca (id, empresa_id, conta_receber_id, dia, cobrada_em, autor_id,
						    autor_nome, contato_nome, contato_telefone, tom, texto)
						values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""")
					.param(id)
					.param(EmpresaContexto.atual().orElseThrow())
					.param(contaId)
					.param(hoje)
					.param(agora)
					.param(quem == null ? null : quem.usuarioId())
					.param(autor)
					.param(cliente.contatoNome())
					.param(cliente.contatoTelefone())
					.param(tom)
					.param(texto)
					.update();
			}
			catch (DuplicateKeyException e) {
				// O clique duplo que chegou junto: o índice único guarda uma cobrança por dia.
				throw ProblemaDoFinanceiro.conflito(ProblemaDoFinanceiro.JA_COBRADA_HOJE);
			}
			// RN-9: no histórico da empresa, sem o texto da mensagem (ele fica no registro da cobrança).
			Map<String, String> detalhe = new LinkedHashMap<>();
			detalhe.put("acao", ACAO);
			detalhe.put("conta", conta.numero());
			detalhe.put("contato", cliente.contatoNome());
			detalhe.put("tom", tom);
			registro.registrar(ENTIDADE, id, Operacao.CRIACAO, List.of(), detalhe);
			return new Cobranca(hoje, hora(agora), autor, tom, cliente.contatoNome());
		});
	}

	private boolean jaCobradaNoDia(UUID contaId, LocalDate dia) {
		return jdbc.sql("select count(*) from movia.conta_cobranca where conta_receber_id = ? and dia = ?")
			.param(contaId)
			.param(dia)
			.query(Long.class)
			.single() > 0;
	}

	private static String hora(OffsetDateTime quando) {
		return quando.atZoneSameInstant(ServicoDoFinanceiro.FUSO).format(HORA);
	}

	private static boolean vazio(String texto) {
		return texto == null || texto.isBlank();
	}

}
