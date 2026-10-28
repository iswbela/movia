package br.com.movia.notificacoes.internal;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.ExecutorPorEmpresa;
import br.com.movia.empresas.Permissao;
import br.com.movia.inicio.FotografiaDoInicio;
import br.com.movia.usuarios.PessoasDaEmpresa;
import br.com.movia.usuarios.PessoasDaEmpresa.Pessoa;

/**
 * O job do resumo diário (020, RN-1, RN-4 e RN-8), em duas passadas pelas empresas ativas, cada empresa no seu
 * contexto ({@link ExecutorPorEmpresa}; a falha numa não impede as outras):
 * <ol>
 * <li><b>preparar</b> (só da hora do resumo até o fim da janela): quem recebe hoje e ainda não tem envio ganha um
 * envio pendente, com a fotografia do Início do perfil dele (uma por perfil e dia, gerada na primeira vez);</li>
 * <li><b>enviar</b>: cada pendente cuja tentativa chegou é reservado, enviado e marcado, cada passo na sua própria
 * transação (o e-mail que saiu não volta a sair se algo falhar depois); falha no SMTP deixa pendente para daqui a
 * 15 minutos. Depois da janela, o que sobrou fica "falhou", com o e-mail mascarado no log, sem conteúdo.</li>
 * </ol>
 * Uma vez só por pessoa, empresa e dia: a unicidade está no banco.
 */
@Service
class ResumoDiario {

	static final String TAREFA = "resumo-diario";
	static final ZoneId FUSO = MensagemDoResumo.FUSO;

	private static final Logger log = LoggerFactory.getLogger(ResumoDiario.class);

	/**
	 * @param ligado o servidor de e-mail está configurado
	 * @param falhas empresas em que alguma passada falhou
	 * @param enviados e-mails que saíram nesta execução
	 * @param pendentes envios que continuam pendentes depois desta execução
	 */
	record Resultado(boolean ligado, int falhas, long enviados, long pendentes) {

		static final Resultado DESLIGADO = new Resultado(false, 0, 0, 0);

	}

	private final CarteiroDoResumo carteiro;
	private final ExecutorPorEmpresa executor;
	private final PessoasDaEmpresa pessoas;
	private final FotografiaDoInicio inicio;
	private final EscolhasDoResumo escolhas;
	private final FotografiasDoResumo fotografias;
	private final EnviosDoResumo envios;
	private final CodigoDoLink codigos;
	private final ConfiguracaoDoResumo config;
	private final TransactionTemplate transacaoPropria;

	ResumoDiario(CarteiroDoResumo carteiro, ExecutorPorEmpresa executor, PessoasDaEmpresa pessoas,
			FotografiaDoInicio inicio, EscolhasDoResumo escolhas, FotografiasDoResumo fotografias, EnviosDoResumo envios,
			CodigoDoLink codigos, ConfiguracaoDoResumo config, PlatformTransactionManager transacoes) {
		this.carteiro = carteiro;
		this.executor = executor;
		this.pessoas = pessoas;
		this.inicio = inicio;
		this.escolhas = escolhas;
		this.fotografias = fotografias;
		this.envios = envios;
		this.codigos = codigos;
		this.config = config;
		this.transacaoPropria = new TransactionTemplate(transacoes);
		this.transacaoPropria.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
	}

	/** Na hora configurada (05:00). */
	Resultado executar(Instant agora) {
		return executar(agora, config.horaDoDia());
	}

	/**
	 * @param hora a hora do resumo de hoje; o disparo do perfil local passa a hora de agora
	 */
	synchronized Resultado executar(Instant agora, LocalTime hora) {
		if (!carteiro.ligado()) {
			return Resultado.DESLIGADO;
		}
		LocalDate dia = LocalDate.ofInstant(agora, FUSO);
		Instant inicioDaJanela = dia.atTime(hora).atZone(FUSO).toInstant();
		Instant fimDaJanela = inicioDaJanela.plus(config.janela());
		boolean naJanela = !agora.isBefore(inicioDaJanela) && agora.isBefore(fimDaJanela);

		int falhas = 0;
		if (naJanela) {
			falhas += executor
				.executarEmCadaEmpresaAtiva(TAREFA, empresa -> preparar(dia, agora, fimDaJanela))
				.falhas()
				.size();
		}
		AtomicLong enviados = new AtomicLong();
		AtomicLong pendentes = new AtomicLong();
		falhas += executor.executarEmCadaEmpresaAtiva(TAREFA, empresa -> {
			enviados.addAndGet(enviar(agora));
			encerrar(agora);
			pendentes.addAndGet(envios.pendentes());
		}).falhas().size();
		return new Resultado(true, falhas, enviados.get(), pendentes.get());
	}

	// --- preparar ---

	private void preparar(LocalDate dia, Instant agora, Instant tentarAte) {
		Set<UUID> jaTem = envios.pessoasDoDia(dia);
		Map<UUID, Boolean> escolhidas = escolhas.todas();
		List<Pessoa> recebem = pessoas.ativas()
			.stream()
			.filter(p -> p.acesso().gestao() && p.acesso().pode(Permissao.RECEBER_RESUMO_DIARIO))
			.filter(p -> escolhidas.getOrDefault(p.id(), EscolhasDoResumo.padrao(p.acesso())))
			.filter(p -> !jaTem.contains(p.id()))
			.toList();
		if (recebem.isEmpty()) {
			return;
		}
		Instant expiraEm = dia.plusDays(1).atStartOfDay(FUSO).toInstant();
		// Quem tem as mesmas permissões vê o mesmo Início e divide a fotografia (050a, RN-10).
		Map<String, FotografiasDoResumo.Gravada> porChave = new HashMap<>();
		for (Pessoa p : recebem) {
			FotografiasDoResumo.Gravada f = porChave.computeIfAbsent(p.acesso().chave(),
					chave -> fotografias.doDia(dia, chave)
						.orElseGet(() -> fotografias.gravar(dia, chave, agora, expiraEm,
								inicio.fotografar(p.acesso(), agora))));
			envios.criar(p.id(), dia, f.id(), agora, tentarAte);
		}
	}

	// --- enviar ---

	private long enviar(Instant agora) {
		List<EnviosDoResumo.Pendente> prontos = envios.prontos(agora);
		if (prontos.isEmpty()) {
			return 0;
		}
		UUID empresa = EmpresaContexto.atual().orElseThrow();
		Map<UUID, Pessoa> porId = pessoas.ativas()
			.stream()
			.collect(Collectors.toMap(Pessoa::id, Function.identity(), (a, b) -> a, LinkedHashMap::new));
		Map<UUID, FotografiasDoResumo.Gravada> lidas = new HashMap<>();
		long enviados = 0;
		for (EnviosDoResumo.Pendente envio : prontos) {
			Pessoa pessoa = porId.get(envio.usuario());
			if (pessoa == null || !pessoa.acesso().gestao() || !pessoa.acesso().pode(Permissao.RECEBER_RESUMO_DIARIO)) {
				// Perdeu o acesso depois da preparação: não recebe.
				emTransacaoPropria(() -> envios.marcarFalhou(envio.id()));
				log.warn("Resumo diário não enviado: a pessoa do envio {} não tem mais acesso à empresa {}.", envio.id(),
						empresa);
				continue;
			}
			boolean reservado = Boolean.TRUE.equals(transacaoPropria
				.execute(s -> envios.reservar(envio.id(), agora, agora.plus(config.intervalo()))));
			if (!reservado) {
				continue;
			}
			FotografiasDoResumo.Gravada f = lidas.computeIfAbsent(envio.fotografia(),
					id -> fotografias.porId(id).orElseThrow());
			try {
				carteiro.enviar(pessoa.email(), mensagem(pessoa.nome(), f));
			}
			catch (RuntimeException erro) {
				// Só o tipo do erro: a mensagem do servidor pode repetir o endereço.
				log.warn("Resumo diário: o servidor de e-mail falhou ao enviar a {} na empresa {} (tentativa {}, {}); "
						+ "nova tentativa em {}.", MensagemDoResumo.mascarar(pessoa.email()), empresa,
						envio.tentativas() + 1, erro.getClass().getSimpleName(), config.intervalo());
				continue;
			}
			emTransacaoPropria(() -> envios.marcarEnviado(envio.id(), agora));
			enviados++;
		}
		return enviados;
	}

	/** A janela acabou: o que sobrou fica "falhou", com o e-mail mascarado no log e nenhum conteúdo (RN-8). */
	private void encerrar(Instant agora) {
		List<EnviosDoResumo.Falho> falhos = envios.encerrar(agora);
		if (falhos.isEmpty()) {
			return;
		}
		UUID empresa = EmpresaContexto.atual().orElseThrow();
		Map<UUID, String> emails = new HashMap<>();
		pessoas.ativas().forEach(p -> emails.put(p.id(), p.email()));
		List<String> mascarados = new ArrayList<>();
		for (EnviosDoResumo.Falho f : falhos) {
			mascarados.add(MensagemDoResumo.mascarar(emails.get(f.usuario())));
		}
		log.error("Resumo diário falhou na empresa {} depois de todas as tentativas: {}.", empresa,
				String.join(", ", mascarados));
	}

	MensagemDoResumo.Mensagem mensagem(String nome, FotografiasDoResumo.Gravada f) {
		String codigo = codigos.gerar(f.empresa(), f.id(), f.expiraEm());
		String linkPublico = config.enderecoDoFront() + "/resumo/" + codigo;
		String linkDoInicio = config.enderecoDoFront() + "/inicio";
		return MensagemDoResumo.montar(nome, cabecalho(f), f.conteudo(), linkPublico, linkDoInicio);
	}

	static MensagemDoResumo.Cabecalho cabecalho(FotografiasDoResumo.Gravada f) {
		return new MensagemDoResumo.Cabecalho(f.conteudo().empresa(), f.dia(),
				LocalTime.ofInstant(f.geradoEm(), FUSO));
	}

	private void emTransacaoPropria(Runnable acao) {
		transacaoPropria.executeWithoutResult(s -> acao.run());
	}

}
