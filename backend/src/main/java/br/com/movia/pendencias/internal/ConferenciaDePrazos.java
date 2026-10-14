package br.com.movia.pendencias.internal;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.documentos.PrazosDosAlertas;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.EmpresaResumo;
import br.com.movia.empresas.ExecutorPorEmpresa;
import br.com.movia.empresas.ListagemPrivilegiadaDeEmpresas;
import br.com.movia.empresas.UsuarioLogado;

/**
 * A "Conferência de prazos" (017b): empresa por empresa, compara as linhas de Alertas fora de Planejamento
 * ({@link PrazosDosAlertas}, o mesmo cálculo da tela) com as pendências de prazo abertas. Abre a que falta,
 * encerra a que saiu da janela e mantém o resto (RN-6 a RN-9). Os alertas continuam calculados na leitura:
 * se a conferência falhar, nenhum alerta deixa de aparecer; falta só o responsável dos itens novos e o
 * encerramento dos resolvidos (P-1).
 *
 * <ul>
 * <li><b>Por empresa, tudo ou nada (RN-1 e RN-3):</b> cada empresa numa transação com o seu contexto (o RLS
 * isola) e a tarefa "Conferência de prazos" (o autor do histórico é "Sistema"). A falha desfaz a empresa
 * inteira e não impede as outras.</li>
 * <li><b>Idempotente (RN-4 e RN-8):</b> uma trava por empresa ({@code pg_advisory_xact_lock}) põe duas
 * conferências da mesma empresa em fila, e o banco recusa uma segunda pendência aberta da mesma fonte.</li>
 * <li><b>Registro (RN-14):</b> cada execução grava uma linha em {@code conferencia_de_prazos}; a falha é
 * gravada numa transação própria, depois de desfeita a da conferência, e vai para o log com o texto fixo
 * "Conferência de prazos falhou" (RN-18).</li>
 * <li><b>Sem mensagem (RN-5):</b> nada é enviado.</li>
 * </ul>
 */
@Service
class ConferenciaDePrazos implements DisposableBean {

	static final String TAREFA = "Conferência de prazos";
	/** O texto fixo do log de erro, fácil de procurar (RN-18). */
	static final String FALHOU = "Conferência de prazos falhou";
	private static final Logger log = LoggerFactory.getLogger(ConferenciaDePrazos.class);
	private static final int FALHA_MAXIMA = 200;

	/** Como a conferência começou (RN-14). */
	enum Inicio {

		AGENDADA("agendada"), REPETICAO("repeticao"), PEDIDA("pedida");

		final String codigo;

		Inicio(String codigo) {
			this.codigo = codigo;
		}

	}

	/** Quem pediu "Conferir agora" (RN-17). */
	record Pedido(UUID usuarioId, String nome) {
	}

	/** O que uma conferência fez numa empresa. */
	record Resultado(boolean concluida, int abertas, int encerradas, int mantidas) {

		static final Resultado FALHOU = new Resultado(false, 0, 0, 0);

	}

	/**
	 * A situação da conferência de hoje (RN-15).
	 * @param situacao {@code em_dia}, {@code falhou}, {@code atrasada} ou {@code aguardando}
	 * @param concluidaHoje o início da conferência concluída mais recente de hoje; nulo sem nenhuma
	 * @param ultimaConcluida o início da conferência concluída mais recente, de qualquer dia
	 * @param desde a última tentativa de hoje ou, sem nenhuma, o horário a partir do qual ela está atrasada
	 */
	record Situacao(String situacao, Instant concluidaHoje, Instant ultimaConcluida, Instant desde) {

		boolean precisaDeAviso() {
			return "falhou".equals(situacao) || "atrasada".equals(situacao);
		}

	}

	private final ExecutorPorEmpresa executor;
	private final ListagemPrivilegiadaDeEmpresas empresas;
	private final PrazosDosAlertas prazos;
	private final PrazosDasPendencias pendencias;
	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final Clock relogio;
	private final Papel responsavelDoDocumento;
	private final Papel responsavelDaPreventiva;
	private final LocalTime atrasadaApos;
	/** "Conferir agora" roda numa thread própria, sem a sessão: o autor do histórico é "Sistema" (RN-19). */
	private final ExecutorService pedidas = Executors.newVirtualThreadPerTaskExecutor();
	/** Dois pedidos da mesma empresa ao mesmo tempo fazem uma conferência só (RN-17). */
	private final Map<UUID, CompletableFuture<Resultado>> emAndamento = new ConcurrentHashMap<>();

	ConferenciaDePrazos(ExecutorPorEmpresa executor, ListagemPrivilegiadaDeEmpresas empresas, PrazosDosAlertas prazos,
			PrazosDasPendencias pendencias, JdbcClient jdbc, TransactionTemplate transacao, Optional<Clock> relogio,
			@Value("${movia.prazos.responsavel.documento:administrativo}") String responsavelDoDocumento,
			@Value("${movia.prazos.responsavel.preventiva:manutencao}") String responsavelDaPreventiva,
			@Value("${movia.prazos.conferencia.atrasada-apos:06:00}") String atrasadaApos) {
		this.executor = executor;
		this.empresas = empresas;
		this.prazos = prazos;
		this.pendencias = pendencias;
		this.jdbc = jdbc;
		this.transacao = transacao;
		this.relogio = relogio.orElse(Clock.system(ServicoDePendencias.FUSO));
		this.responsavelDoDocumento = papel(responsavelDoDocumento);
		this.responsavelDaPreventiva = papel(responsavelDaPreventiva);
		this.atrasadaApos = LocalTime.parse(atrasadaApos);
	}

	// --- Executar ---

	/**
	 * A conferência de todas as empresas ativas (RN-2): {@code AGENDADA} em todas; {@code REPETICAO} só nas
	 * que ainda não têm conferência concluída hoje. Uma empresa que falha não impede as outras.
	 */
	List<Resultado> conferirTodas(Inicio inicio) {
		List<Resultado> resultados = new ArrayList<>();
		for (EmpresaResumo empresa : empresas.listarAtivas()) {
			if (inicio == Inicio.REPETICAO && concluidaHoje(empresa.id())) {
				continue;
			}
			resultados.add(conferir(empresa, inicio, null));
		}
		return resultados;
	}

	/** "Conferir agora" (RN-17): só a empresa da sessão, registrada como pedida por quem está nela. */
	Resultado pedir(UsuarioLogado quem) {
		UsuarioLogado.EmpresaDaSessao e = quem.empresa();
		EmpresaResumo empresa = new EmpresaResumo(e.id(), e.codigo(), e.nome(), true);
		Pedido pedido = new Pedido(quem.usuarioId(), quem.nome());
		CompletableFuture<Resultado> futuro = emAndamento.computeIfAbsent(e.id(), id -> {
			CompletableFuture<Resultado> novo = CompletableFuture
				.supplyAsync(() -> conferir(empresa, Inicio.PEDIDA, pedido), pedidas);
			novo.whenComplete((r, erro) -> emAndamento.remove(id, novo));
			return novo;
		});
		try {
			return futuro.join();
		}
		catch (CompletionException erro) {
			log.error("{} na empresa {} ({})", FALHOU, empresa.id(), empresa.codigo(), erro);
			return Resultado.FALHOU;
		}
	}

	/** Uma empresa: tudo ou nada (RN-3), com o registro da execução (RN-14). */
	Resultado conferir(EmpresaResumo empresa, Inicio inicio, Pedido pedido) {
		Instant comeco = relogio.instant();
		LocalDate dia = LocalDate.ofInstant(comeco, ServicoDePendencias.FUSO);
		try {
			return executor.executarNaEmpresa(empresa.id(), TAREFA, () -> {
				Resultado r = comparar(dia, comeco);
				registrar(dia, comeco, inicio, pedido, r, null);
				return r;
			});
		}
		catch (RuntimeException erro) {
			log.error("{} na empresa {} ({})", FALHOU, empresa.id(), empresa.codigo(), erro);
			try {
				EmpresaContexto.executarComo(empresa.id(),
						() -> transacao.executeWithoutResult(s -> registrar(dia, comeco, inicio, pedido, Resultado.FALHOU,
								falha(erro))));
			}
			catch (RuntimeException naoRegistrou) {
				log.error("{}: não foi possível registrar a falha na empresa {} ({})", FALHOU, empresa.id(),
						empresa.codigo(), naoRegistrou);
			}
			return Resultado.FALHOU;
		}
	}

	/**
	 * Compara o que existe com o que deveria existir (RN-4): não "gera as pendências do dia". Sem mudança, não
	 * grava nada nem histórico.
	 */
	private Resultado comparar(LocalDate dia, Instant agora) {
		// Duas conferências da mesma empresa ficam em fila: a segunda vê o que a primeira gravou (RN-4).
		jdbc.sql("select pg_advisory_xact_lock(hashtext('conferencia_de_prazos'), hashtext(movia.empresa_atual()::text))")
			.query((rs, i) -> 1)
			.list();
		List<PrazosDosAlertas.Prazo> naJanela = prazos.prazos(dia);
		List<PrazosDasPendencias.Aberta> abertas = pendencias.abertas();
		Map<UUID, PrazosDasPendencias.Aberta> porFonte = new HashMap<>();
		abertas.forEach(a -> porFonte.put(a.fonte(), a));
		Set<UUID> fontesNaJanela = new HashSet<>();
		int novas = 0;
		for (PrazosDosAlertas.Prazo p : naJanela) {
			fontesNaJanela.add(p.fonte());
			if (!porFonte.containsKey(p.fonte())) {
				pendencias.abrir(p, PrazosDosAlertas.DOCUMENTO.equals(p.categoria()) ? responsavelDoDocumento
						: responsavelDaPreventiva, agora);
				novas++;
			}
		}
		int encerradas = 0;
		for (PrazosDasPendencias.Aberta a : abertas) {
			if (fontesNaJanela.contains(a.fonte())) {
				continue;
			}
			if (!a.alvoAtivo()) {
				pendencias.encerrar(a, "cancelada", textoDoDesativado(a), agora);
			}
			else {
				PrazosDosAlertas.Saida saida = prazos.saida(a.categoria(), a.fonte(), dia);
				pendencias.encerrar(a, saida.cancelada() ? "cancelada" : "resolvida", saida.texto(), agora);
			}
			encerradas++;
		}
		return new Resultado(true, novas, encerradas, abertas.size() - encerradas);
	}

	/** "Ônibus 1011 desativado." / "Motorista Rogério Campos desativado." (RN-9). */
	static String textoDoDesativado(PrazosDasPendencias.Aberta a) {
		if (a.motorista()) {
			return "Motorista " + a.alvoRotulo() + " desativado.";
		}
		return Character.toUpperCase(a.alvoRotulo().charAt(0)) + a.alvoRotulo().substring(1) + " desativado.";
	}

	private void registrar(LocalDate dia, Instant comeco, Inicio inicio, Pedido pedido, Resultado r, String falha) {
		Instant fim = relogio.instant();
		jdbc.sql("""
				insert into movia.conferencia_de_prazos (id, empresa_id, dia, iniciada_em, terminada_em, inicio,
				    pedida_por, pedida_por_nome, resultado, abertas, encerradas, mantidas, falha)
				values (?, movia.empresa_atual(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""")
			.param(UUID.randomUUID())
			.param(dia)
			.param(OffsetDateTime.ofInstant(comeco, ServicoDePendencias.FUSO))
			.param(OffsetDateTime.ofInstant(fim.isBefore(comeco) ? comeco : fim, ServicoDePendencias.FUSO))
			.param(inicio.codigo)
			.param(pedido == null ? null : pedido.usuarioId())
			.param(pedido == null ? null : pedido.nome())
			.param(r.concluida() ? "concluida" : "falhou")
			.param(r.abertas())
			.param(r.encerradas())
			.param(r.mantidas())
			.param(falha)
			.update();
	}

	/** Uma mensagem curta e técnica, sem dado pessoal nem conteúdo de documento (RN-14): só o tipo do erro. */
	static String falha(Throwable erro) {
		Throwable causa = erro;
		while (causa.getCause() != null && causa.getCause() != causa) {
			causa = causa.getCause();
		}
		String texto = "Erro ao conferir: " + causa.getClass().getSimpleName();
		return texto.length() > FALHA_MAXIMA ? texto.substring(0, FALHA_MAXIMA) : texto;
	}

	// --- Situação (RN-15) ---

	/** A situação de hoje na empresa do contexto. */
	Situacao situacao() {
		Instant agora = relogio.instant();
		LocalDate hoje = LocalDate.ofInstant(agora, ServicoDePendencias.FUSO);
		return transacao.execute(s -> {
			record Tentativa(String resultado, Instant iniciada) {
			}
			List<Tentativa> deHoje = jdbc.sql("""
					select resultado, iniciada_em from movia.conferencia_de_prazos
					 where dia = ? order by iniciada_em desc""")
				.param(hoje)
				.query((rs, i) -> new Tentativa(rs.getString("resultado"),
						rs.getObject("iniciada_em", OffsetDateTime.class).toInstant()))
				.list();
			Instant ultimaConcluida = jdbc.sql("""
					select max(iniciada_em) from movia.conferencia_de_prazos where resultado = 'concluida'""")
				.query((rs, i) -> {
					OffsetDateTime v = rs.getObject(1, OffsetDateTime.class);
					return v == null ? null : v.toInstant();
				})
				.optional()
				.orElse(null);
			Instant concluidaHoje = deHoje.stream()
				.filter(t -> "concluida".equals(t.resultado()))
				.map(Tentativa::iniciada)
				.findFirst()
				.orElse(null);
			Instant limite = hoje.atTime(atrasadaApos).atZone(ServicoDePendencias.FUSO).toInstant();
			if (concluidaHoje != null) {
				return new Situacao("em_dia", concluidaHoje, ultimaConcluida, concluidaHoje);
			}
			if (!deHoje.isEmpty()) {
				return new Situacao("falhou", null, ultimaConcluida, deHoje.getFirst().iniciada());
			}
			if (!agora.isBefore(limite)) {
				return new Situacao("atrasada", null, ultimaConcluida, limite);
			}
			return new Situacao("aguardando", null, ultimaConcluida, null);
		});
	}

	/** A empresa tem conferência concluída hoje (a repetição de hora em hora pula as que têm, RN-2). */
	private boolean concluidaHoje(UUID empresa) {
		LocalDate hoje = LocalDate.ofInstant(relogio.instant(), ServicoDePendencias.FUSO);
		return Boolean.TRUE.equals(EmpresaContexto.executarComo(empresa, () -> transacao.execute(s -> jdbc.sql("""
				select exists (select 1 from movia.conferencia_de_prazos where dia = ? and resultado = 'concluida')""")
			.param(hoje)
			.query(Boolean.class)
			.single())));
	}

	/**
	 * A situação de cada empresa ativa (RN-18), lida no contexto de cada uma: o código e a situação, sem nome
	 * nem dado de negócio.
	 */
	Map<String, String> situacaoDasEmpresas() {
		Map<String, String> situacoes = new LinkedHashMap<>();
		for (EmpresaResumo empresa : empresas.listarAtivas()) {
			situacoes.put(empresa.codigo(), EmpresaContexto.executarComo(empresa.id(), () -> situacao().situacao()));
		}
		return situacoes;
	}

	// --- Apoio ---

	private static Papel papel(String codigo) {
		return Papel.doCodigo(codigo)
			.orElseThrow(() -> new IllegalStateException("Papel padrão de prazo desconhecido: " + codigo));
	}

	@Override
	public void destroy() {
		pedidas.shutdown();
	}

}
