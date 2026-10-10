package br.com.movia.medicoes.internal;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.contas.ContasAReceber;
import br.com.movia.contratos.ContratosDaEmpresa;
import br.com.movia.empresas.UsuarioLogado;
import br.com.movia.medicoes.internal.ServicoDeMedicoes.Medicao;
import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * Ações sobre a medição até "Enviada ao cliente" (demanda 026b): iniciar a conferência, abonar a glosa,
 * conferir a prévia da versão atual e marcar como enviada. Cada uma numa transação na empresa do contexto
 * (o RLS isola as empresas, RN-15), com a medição travada ({@code for update}): a ação parte do que está
 * gravado, e a versão e o status que a tela viu só servem para recusar a mudança simultânea (RN-13).
 *
 * <p>A medição continua gravada (RN-1): o abono muda só o item de glosa do tipo da falha e o total, que é
 * a soma dos itens (RN-6). Cada ação grava a linha do histórico da medição (o que a tela mostra, RN-12) e
 * a da auditoria pelo {@link RegistroDeHistorico} (ADR-019), na mesma transação: se uma falha, nada muda.
 *
 * <p>A 026c segue até "Faturada": registrar a aprovação ou a contestação do cliente (o portal é Fase 2),
 * retomar a conferência da contestada e registrar a nota fiscal, que lança a conta a receber pela API
 * pública {@link ContasAReceber}, na mesma transação.
 */
@Service
class AcoesNaMedicao {

	/** Entidades na auditoria (ADR-019). */
	static final String ENTIDADE = "medicao";
	static final String ENTIDADE_DA_FALHA = "medicao_falha";

	static final String RASCUNHO = "rascunho";
	static final String EM_CONFERENCIA = "em_conferencia";
	static final String ENVIADA = "enviada_ao_cliente";
	static final String APROVADA = "aprovada";
	static final String CONTESTADA = "contestada";
	static final String FATURADA = "faturada";

	private static final DateTimeFormatter DIA_E_MES = DateTimeFormatter.ofPattern("dd/MM");
	private static final Pattern CONTAGEM = Pattern.compile("^(Glosa — )(\\d+)( .*)$");
	private static final DateTimeFormatter DATA_BR = DateTimeFormatter.ofPattern("dd/MM/uuuu")
		.withResolverStyle(ResolverStyle.STRICT);
	private static final Pattern NUMERO_DA_NF = Pattern.compile("^\\d{1,9}$");
	private static final String[] MESES = { "jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out",
			"nov", "dez" };

	/**
	 * O que a tela manda em cada ação: a versão e o status que o usuário viu (RN-13) e, no abono, a
	 * justificativa (RN-5). Na 026c: o texto da aprovação ou da contestação e, na nota fiscal, o número
	 * ("1285" ou "1.285") e o vencimento ("2026-11-10" ou "10/11/2026").
	 */
	record Pedido(Integer versao, String status, String justificativa, String texto, String numero,
			String vencimento) {
	}

	/** A medição travada para a ação. */
	private record Travada(UUID id, UUID empresaId, UUID contratoId, String competencia, int versao, String status,
			BigDecimal valor, Integer previaVersao) {
	}

	private record FalhaTravada(UUID id, UUID viagemId, String tipo, BigDecimal glosa, boolean abonavel,
			boolean abonada) {
	}

	private record ItemTravado(UUID id, String descricao, BigDecimal valor, int abonados) {
	}

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final ServicoDeMedicoes leitura;
	private final RegistroDeHistorico registro;
	private final ContratosDaEmpresa contratos;
	private final ViagensDaEmpresa viagens;
	private final ContasAReceber contas;
	private final Clock relogio;

	AcoesNaMedicao(JdbcClient jdbc, TransactionTemplate transacao, ServicoDeMedicoes leitura,
			RegistroDeHistorico registro, ContratosDaEmpresa contratos, ViagensDaEmpresa viagens,
			ContasAReceber contas, Optional<Clock> relogio) {
		this.jdbc = jdbc;
		this.transacao = transacao;
		this.leitura = leitura;
		this.registro = registro;
		this.contratos = contratos;
		this.viagens = viagens;
		this.contas = contas;
		this.relogio = relogio.orElse(Clock.system(ServicoDeMedicoes.FUSO));
	}

	/** RN-3: Rascunho → Em conferência, sem mudar dinheiro nem versão. */
	Medicao iniciarConferencia(UUID id, Pedido pedido) {
		return transacao.execute(s -> {
			Travada m = travar(id, pedido);
			exigirStatus(m, RASCUNHO);
			jdbc.sql("update movia.medicao set status = ? where id = ?").param(EM_CONFERENCIA).param(id).update();
			evento(m, "iniciou a conferência (Rascunho → Em conferência)");
			registro.registrar(ENTIDADE, id, Operacao.ALTERACAO, List.of(alteracao("status", m.status(), EM_CONFERENCIA)),
					detalhe(m));
			return detalhe(id);
		});
	}

	/**
	 * RN-4 a RN-6: abona a glosa da falha com justificativa. O item do tipo da falha devolve a glosa e conta
	 * uma falha a menos, o total passa a ser a soma dos itens e a versão sobe 1.
	 */
	Medicao abonar(UUID id, UUID falhaId, Pedido pedido) {
		return transacao.execute(s -> {
			Travada m = travar(id, pedido);
			FalhaTravada falha = jdbc.sql("""
					select id, viagem_id, tipo, glosa, abonavel, abonada_em
					  from movia.medicao_falha where id = ? and medicao_id = ?
					   for update""")
				.param(falhaId)
				.param(id)
				.query((rs, i) -> new FalhaTravada(rs.getObject("id", UUID.class), rs.getObject("viagem_id", UUID.class),
						rs.getString("tipo"), rs.getBigDecimal("glosa"), rs.getBoolean("abonavel"),
						rs.getObject("abonada_em") != null))
				.optional()
				.orElseThrow(ProblemaDaMedicao::falhaNaoEncontrada);
			exigirStatus(m, EM_CONFERENCIA);
			if (falha.abonada()) {
				throw ProblemaDaMedicao.conflito("Esta glosa já foi abonada.");
			}
			if (!falha.abonavel() || falha.glosa().signum() <= 0) {
				throw ProblemaDaMedicao.conflito("Esta glosa não pode ser abonada.");
			}
			String justificativa = pedido.justificativa() == null ? "" : pedido.justificativa().strip();
			if (justificativa.isEmpty()) {
				throw ProblemaDaMedicao.invalido(ProblemaDaMedicao.INFORME_A_JUSTIFICATIVA);
			}
			ItemTravado item = jdbc.sql("""
					select id, descricao, valor, abonados from movia.medicao_item
					 where medicao_id = ? and tipo_glosa = ?
					 order by ordem limit 1
					   for update""")
				.param(id)
				.param(falha.tipo())
				.query((rs, i) -> new ItemTravado(rs.getObject("id", UUID.class), rs.getString("descricao"),
						rs.getBigDecimal("valor"), rs.getInt("abonados")))
				.optional()
				.orElseThrow(() -> ProblemaDaMedicao.conflito("Esta medição não tem o item de glosa desta falha."));

			Instant agora = relogio.instant();
			jdbc.sql("""
					update movia.medicao_falha
					   set abonada_em = ?, abonada_por = ?, abonada_por_id = ?, abono_justificativa = ?
					 where id = ?""")
				.param(OffsetDateTime.ofInstant(agora, ServicoDeMedicoes.FUSO))
				.param(quem())
				.param(UsuarioLogado.atual().map(UsuarioLogado::usuarioId).orElse(null))
				.param(justificativa)
				.param(falha.id())
				.update();
			jdbc.sql("update movia.medicao_item set valor = ?, descricao = ?, abonados = ? where id = ?")
				.param(item.valor().add(falha.glosa()))
				.param(contarUmaAMenos(item.descricao()))
				.param(item.abonados() + 1)
				.param(item.id())
				.update();
			BigDecimal total = jdbc.sql("select coalesce(sum(valor), 0) from movia.medicao_item where medicao_id = ?")
				.param(id)
				.query(BigDecimal.class)
				.single();
			int versao = m.versao() + 1;
			jdbc.sql("update movia.medicao set valor_total = ?, versao = ? where id = ?")
				.param(total)
				.param(versao)
				.param(id)
				.update();

			Optional<ViagensDaEmpresa.Resumo> viagem = viagens.buscar(falha.viagemId())
				.map(ViagensDaEmpresa.Viagem::resumo);
			String dia = viagem.map(ViagensDaEmpresa.Resumo::data).map(DIA_E_MES::format).orElse("—");
			String codigo = viagem.map(ViagensDaEmpresa.Resumo::codigo).orElse("viagem");
			evento(m, "abonou a glosa de " + dia + " (" + codigo + "): \"" + justificativa + "\" · total "
					+ MedicoesNoInicio.reais(m.valor()) + " → " + MedicoesNoInicio.reais(total) + " (versão " + versao + ")");
			registro.registrar(ENTIDADE, id, Operacao.ALTERACAO,
					List.of(alteracao("valorTotal", texto(m.valor()), texto(total)),
							alteracao("versao", String.valueOf(m.versao()), String.valueOf(versao))),
					detalhe(m), justificativa);
			registro.registrar(ENTIDADE_DA_FALHA, falha.id(), Operacao.ALTERACAO,
					List.of(alteracao("abonada", "false", "true")), Map.of("medicao", id.toString(), "viagem", codigo),
					justificativa);
			return detalhe(id);
		});
	}

	/**
	 * RN-9: registra que a prévia da versão atual foi conferida. Confirmar de novo a mesma versão não
	 * registra nada (clique duplo).
	 */
	Medicao confirmarPrevia(UUID id, Pedido pedido) {
		return transacao.execute(s -> {
			Travada m = travar(id, pedido);
			exigirStatus(m, EM_CONFERENCIA);
			if (m.previaVersao() == null || m.previaVersao() != m.versao()) {
				jdbc.sql("update movia.medicao set previa_versao = versao where id = ?").param(id).update();
				evento(m, "conferiu a prévia da medição (versão " + m.versao() + ")");
				registro.registrar(ENTIDADE, id, Operacao.ALTERACAO,
						List.of(alteracao("previaVersao", m.previaVersao() == null ? null : String.valueOf(m.previaVersao()),
								String.valueOf(m.versao()))),
						detalhe(m));
			}
			return detalhe(id);
		});
	}

	/**
	 * RN-10: Em conferência → Enviada ao cliente, só com a prévia da versão atual conferida. Guarda quando e
	 * para quem (o contato do cliente no cadastro). Nada é enviado: o usuário manda a mensagem pelo próprio
	 * e-mail ou WhatsApp.
	 */
	Medicao marcarComoEnviada(UUID id, Pedido pedido) {
		return transacao.execute(s -> {
			Travada m = travar(id, pedido);
			exigirStatus(m, EM_CONFERENCIA);
			if (m.previaVersao() == null || m.previaVersao() != m.versao()) {
				throw ProblemaDaMedicao.conflito(ProblemaDaMedicao.CONFIRA_A_PREVIA);
			}
			String para = contratos.buscar(m.contratoId())
				.map(c -> c.cliente().contatoNome())
				.filter(n -> !n.isBlank())
				.orElse(null);
			jdbc.sql("update movia.medicao set status = ?, enviada_em = ?, enviada_para = ? where id = ?")
				.param(ENVIADA)
				.param(OffsetDateTime.ofInstant(relogio.instant(), ServicoDeMedicoes.FUSO))
				.param(para)
				.param(id)
				.update();
			evento(m, "marcou como enviada ao cliente" + (para == null ? "" : " (" + para + ")")
					+ " · Em conferência → Enviada ao cliente (versão " + m.versao() + ")");
			registro.registrar(ENTIDADE, id, Operacao.ALTERACAO, List.of(alteracao("status", m.status(), ENVIADA)),
					detalhe(m));
			return detalhe(id);
		});
	}

	/**
	 * 026c, RN-2: Enviada ao cliente → Aprovada pelo cliente, com o texto de como o cliente aprovou (a única
	 * prova sem o portal), que vai como motivo na auditoria.
	 */
	Medicao registrarAprovacao(UUID id, Pedido pedido) {
		return transacao.execute(s -> {
			Travada m = travar(id, pedido);
			exigirStatus(m, ENVIADA);
			String texto = texto(pedido, ProblemaDaMedicao.CONTE_COMO_APROVOU);
			jdbc.sql("""
					update movia.medicao
					   set status = ?, aprovada_em = ?, aprovada_por = ?, aprovacao = ?
					 where id = ?""")
				.param(APROVADA)
				.param(agora())
				.param(quem())
				.param(texto)
				.param(id)
				.update();
			evento(m, "registrou a aprovação do cliente: \"" + texto + "\" · Enviada ao cliente → Aprovada pelo cliente");
			registro.registrar(ENTIDADE, id, Operacao.ALTERACAO, List.of(alteracao("status", m.status(), APROVADA)),
					detalhe(m), texto);
			return detalhe(id);
		});
	}

	/** 026c, RN-3: Enviada ao cliente → Contestada pelo cliente, com o que o cliente contestou. */
	Medicao registrarContestacao(UUID id, Pedido pedido) {
		return transacao.execute(s -> {
			Travada m = travar(id, pedido);
			exigirStatus(m, ENVIADA);
			String texto = texto(pedido, ProblemaDaMedicao.CONTE_O_QUE_CONTESTOU);
			jdbc.sql("""
					update movia.medicao
					   set status = ?, contestada_em = ?, contestada_por = ?, contestacao = ?
					 where id = ?""")
				.param(CONTESTADA)
				.param(agora())
				.param(quem())
				.param(texto)
				.param(id)
				.update();
			evento(m, "registrou a contestação do cliente: \"" + texto
					+ "\" · Enviada ao cliente → Contestada pelo cliente");
			registro.registrar(ENTIDADE, id, Operacao.ALTERACAO, List.of(alteracao("status", m.status(), CONTESTADA)),
					detalhe(m), texto);
			return detalhe(id);
		});
	}

	/**
	 * 026c, RN-3: Contestada pelo cliente → Em conferência, sem mudar a versão: a prévia conferida continua
	 * valendo, e o abono, a prévia e o envio da 026b valem de novo.
	 */
	Medicao retomarConferencia(UUID id, Pedido pedido) {
		return transacao.execute(s -> {
			Travada m = travar(id, pedido);
			exigirStatus(m, CONTESTADA);
			jdbc.sql("update movia.medicao set status = ? where id = ?").param(EM_CONFERENCIA).param(id).update();
			evento(m, "retomou a conferência · Contestada pelo cliente → Em conferência");
			registro.registrar(ENTIDADE, id, Operacao.ALTERACAO,
					List.of(alteracao("status", m.status(), EM_CONFERENCIA)), detalhe(m));
			return detalhe(id);
		});
	}

	/**
	 * 026c, RN-4 a RN-6: Aprovada pelo cliente → Faturada, com a NF (única na empresa) e o vencimento. Na
	 * mesma transação, lança a conta a receber "CR-" + número da NF, do cliente do contrato e com o total da
	 * medição: se o lançamento falha, nada muda.
	 */
	Medicao registrarNotaFiscal(UUID id, Pedido pedido) {
		return transacao.execute(s -> {
			Travada m = travar(id, pedido);
			exigirStatus(m, APROVADA);
			Integer numero = numeroDaNf(pedido == null ? null : pedido.numero());
			if (numero == null) {
				throw ProblemaDaMedicao.invalido(ProblemaDaMedicao.INFORME_O_NUMERO_DA_NF);
			}
			LocalDate vencimento = data(pedido.vencimento());
			if (vencimento == null) {
				throw ProblemaDaMedicao.invalido(ProblemaDaMedicao.INFORME_O_VENCIMENTO);
			}
			String notaFiscal = "NF " + milhar(numero);
			Optional<UUID> outra = jdbc.sql("select contrato_id from movia.medicao where nf_numero = ? and id <> ?")
				.param(numero)
				.param(id)
				.query(UUID.class)
				.optional();
			if (outra.isPresent()) {
				String contrato = contratos.buscar(outra.get())
					.map(ContratosDaEmpresa.Contrato::numero)
					.orElse("outro contrato");
				throw ProblemaDaMedicao.notaFiscalRepetida(
						"A " + notaFiscal + " já está registrada na medição do " + contrato + ".");
			}
			String conta = "CR-" + numero;
			if (contas.existe(conta)) {
				throw ProblemaDaMedicao.notaFiscalRepetida("Já existe a conta a receber " + conta + ".");
			}
			UUID cliente = contratos.buscar(m.contratoId())
				.map(c -> c.cliente().id())
				.orElseThrow(ProblemaDaMedicao::naoEncontrada);

			jdbc.sql("""
					update movia.medicao
					   set status = ?, nota_fiscal = ?, nf_numero = ?, nf_vencimento = ?
					 where id = ?""")
				.param(FATURADA)
				.param(notaFiscal)
				.param(numero)
				.param(vencimento)
				.param(id)
				.update();
			contas.lancarDaMedicao(new ContasAReceber.ContaDaMedicao(id, conta, cliente,
					notaFiscal + " — medição " + mesAbreviado(m.competencia()), m.valor(), vencimento));
			evento(m, "registrou a " + notaFiscal + " — " + MedicoesNoInicio.reais(m.valor()) + ", vencimento "
					+ DATA_BR.format(vencimento) + " · Aprovada pelo cliente → Faturada");
			registro.registrar(ENTIDADE, id, Operacao.ALTERACAO,
					List.of(alteracao("status", m.status(), FATURADA), alteracao("notaFiscal", null, notaFiscal),
							alteracao("vencimento", null, vencimento.toString())),
					detalhe(m));
			return detalhe(id);
		});
	}

	// --- apoio ---

	/** O texto da aprovação ou da contestação, sem espaços nas pontas; vazio responde 422. */
	private static String texto(Pedido pedido, String seVazio) {
		String texto = pedido == null || pedido.texto() == null ? "" : pedido.texto().strip();
		if (texto.isEmpty()) {
			throw ProblemaDaMedicao.invalido(seVazio);
		}
		return texto;
	}

	/** "1285" ou "1.285" viram 1285; vazio, zero ou fora do formato, nulo. */
	static Integer numeroDaNf(String texto) {
		if (texto == null) {
			return null;
		}
		String digitos = texto.strip().replace(".", "");
		if (!NUMERO_DA_NF.matcher(digitos).matches()) {
			return null;
		}
		int numero = Integer.parseInt(digitos);
		return numero > 0 ? numero : null;
	}

	/** "2026-11-10" ou "10/11/2026"; vazio ou data inexistente ("31/02/2026"), nulo. */
	static LocalDate data(String texto) {
		if (texto == null || texto.isBlank()) {
			return null;
		}
		String t = texto.strip();
		try {
			return t.contains("/") ? LocalDate.parse(t, DATA_BR) : LocalDate.parse(t);
		}
		catch (DateTimeParseException e) {
			return null;
		}
	}

	/** 1285 vira "1.285". */
	static String milhar(int numero) {
		return String.format(Locale.forLanguageTag("pt-BR"), "%,d", numero);
	}

	/** "2026-09-01" vira "set/2026", como na massa ("NF 1.284 — medição set/2026"). */
	static String mesAbreviado(String competencia) {
		LocalDate dia = LocalDate.parse(competencia);
		return MESES[dia.getMonthValue() - 1] + "/" + dia.getYear();
	}

	private OffsetDateTime agora() {
		return OffsetDateTime.ofInstant(relogio.instant(), ServicoDeMedicoes.FUSO);
	}

	/** Trava a medição; 404 se não existe na empresa do contexto (RN-15). */
	private Travada travar(UUID id, Pedido pedido) {
		Travada m = jdbc.sql("""
				select id, empresa_id, contrato_id, competencia, versao, status, valor_total, previa_versao
				  from movia.medicao where id = ?
				   for update""")
			.param(id)
			.query((rs, i) -> new Travada(rs.getObject("id", UUID.class), rs.getObject("empresa_id", UUID.class),
					rs.getObject("contrato_id", UUID.class), rs.getObject("competencia", LocalDate.class).toString(),
					rs.getInt("versao"), rs.getString("status"), rs.getBigDecimal("valor_total"),
					(Integer) rs.getObject("previa_versao")))
			.optional()
			.orElseThrow(ProblemaDaMedicao::naoEncontrada);
		conferirVersao(m, pedido);
		return m;
	}

	/** RN-13: a versão e o status que a tela viu precisam ser os gravados. */
	private static void conferirVersao(Travada m, Pedido pedido) {
		if (pedido == null) {
			return;
		}
		boolean versaoMudou = pedido.versao() != null && pedido.versao() != m.versao();
		boolean statusMudou = pedido.status() != null && !pedido.status().isBlank() && !pedido.status().equals(m.status());
		if (versaoMudou || statusMudou) {
			throw ProblemaDaMedicao.mudou();
		}
	}

	private static void exigirStatus(Travada m, String status) {
		if (!status.equals(m.status())) {
			throw ProblemaDaMedicao.foraDoStatus(m.status());
		}
	}

	/** A linha do histórico da medição (RN-12), com o relógio da aplicação e só o nome de quem fez. */
	private void evento(Travada m, String oQue) {
		jdbc.sql("""
				insert into movia.medicao_evento (id, empresa_id, medicao_id, quando, quem, o_que)
				values (?, ?, ?, ?, ?, ?)""")
			.param(UUID.randomUUID())
			.param(m.empresaId())
			.param(m.id())
			.param(OffsetDateTime.ofInstant(relogio.instant(), ServicoDeMedicoes.FUSO))
			.param(quem())
			.param(oQue)
			.update();
	}

	private static String quem() {
		return UsuarioLogado.atual().map(UsuarioLogado::nome).orElse("Sistema");
	}

	private Medicao detalhe(UUID id) {
		return leitura.buscar(id).orElseThrow(ProblemaDaMedicao::naoEncontrada);
	}

	private static Map<String, String> detalhe(Travada m) {
		return Map.of("competencia", m.competencia().substring(0, 7));
	}

	/**
	 * "Glosa — 7 atrasos acima da tolerância × R$ 150,00" vira "Glosa — 6 atrasos …"; "2 viagens não
	 * realizadas" vira "1 viagem não realizada". Descrição fora desse formato fica como está.
	 */
	static String contarUmaAMenos(String descricao) {
		Matcher m = CONTAGEM.matcher(descricao);
		if (!m.matches()) {
			return descricao;
		}
		int antes = Integer.parseInt(m.group(2));
		int depois = Math.max(0, antes - 1);
		String resto = m.group(3);
		if (depois == 1) {
			resto = resto.replaceFirst("^ viagens não realizadas", " viagem não realizada")
				.replaceFirst("^ atrasos", " atraso");
		} else if (antes == 1) {
			resto = resto.replaceFirst("^ viagem não realizada", " viagens não realizadas")
				.replaceFirst("^ atraso ", " atrasos ");
		}
		return m.group(1) + depois + resto;
	}

	private static Alteracao alteracao(String campo, String antes, String depois) {
		return new Alteracao(campo, antes, depois, false);
	}

	/** "233020.00", como os outros valores em reais do histórico. */
	private static String texto(BigDecimal valor) {
		return valor.setScale(2, RoundingMode.HALF_UP).toPlainString();
	}

}
