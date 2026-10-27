package br.com.movia.escala.internal;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.documentos.DocumentosDosDonos;
import br.com.movia.documentos.DonoTipo;
import br.com.movia.documentos.TextosDosDocumentos;
import br.com.movia.empresas.Perfil;
import br.com.movia.empresas.UsuarioLogado;
import br.com.movia.escala.TrocasNaEscala;
import br.com.movia.escala.TrocasNaEscala.Campo;
import br.com.movia.escala.internal.CalculoDosCandidatos.MotoristaDaEmpresa;
import br.com.movia.escala.internal.CalculoDosCandidatos.Quadro;
import br.com.movia.escala.internal.CalculoDosCandidatos.ViagemDoDia;
import br.com.movia.viagens.RecusaNaViagem;
import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * "Afastar" o motorista com documento vencido direto da tela de Alertas (demanda 044), sem regra nova: a situação
 * de hoje do motorista sai da leitura do dia da Escala (015a), o substituto da conta da solução sugerida (016c,
 * {@link SolucaoSugerida#substitutos}), a prévia da mensagem do cálculo do envio (015c, {@link CalculoDoEnvio}),
 * a confirmação junta as trocas ({@link TrocasNaEscala#trocar}) e o afastamento após a chegada
 * ({@link ServicoDeTrocas#afastar}) numa transação só, e o "Desfazer" é o da 015c
 * ({@link EnvioDasAlteracoes#desfazer(UUID, String)}) para cada ação, também numa transação só.
 *
 * <p>Fica no módulo {@code escala}, e não no {@code documentos} (dono de Alertas), para o {@code documentos}
 * continuar sem depender da Escala: a tela de Alertas pede a situação dos motoristas das linhas de documento
 * vencido numa segunda chamada, a esta API.
 *
 * <p>O afastamento não vira uma ausência da 034 (RN-11): quem tira o motorista da escala até a renovação é o
 * próprio documento vencido, calculado na leitura (ADR-025). Roda na empresa do contexto; o RLS isola as empresas
 * (motorista, viagem ou ação de outra empresa = 404).
 */
@Service
class AfastarPeloAlerta {

	/** RN-8: a escala mudou entre abrir o modal e confirmar. */
	static final String ESCALA_MUDOU = "A escala mudou enquanto você decidia. As trocas foram atualizadas.";
	/** RN-10: alguma parte já foi enviada ou trocada de novo. [HIPÓTESE] no texto */
	static final String NAO_DA_PARA_DESFAZER = "Não dá mais para desfazer: as alterações já foram enviadas ou mudaram. Ajuste na Escala.";
	/** RN-8: o motivo no histórico de cada viagem trocada, sem o tipo do documento. [HIPÓTESE] */
	static final String MOTIVO = "Alerta: documento vencido";
	/** RN-10: o motivo das entradas de desfazer. */
	static final String MOTIVO_DO_DESFAZER = "Desfeito em Alertas antes do envio";
	/** RN-2: até quantas saídas o contexto lista ("escalado de novo às 14:10 e 21:05"). */
	static final int SAIDAS_NO_CONTEXTO = 3;
	private static final int MAXIMO_DE_MOTORISTAS = 200;
	private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");
	/** Quem afasta e troca (015b, RN-13; RN-12). */
	private static final Set<Perfil> AFASTAM = Set.of(Perfil.ADMINISTRADOR, Perfil.DIRETOR, Perfil.TRAFEGO);

	/**
	 * A situação de hoje do motorista na linha de Alertas (RN-1, RN-2 e RN-9).
	 * @param contexto "Dirigindo agora na linha 103, chega às 06:50 · escalado de novo às 21:05"; nulo sem nada
	 * @param afastar a linha ganha "Afastar": está em viagem sem afastamento ou escalado depois de agora, e o perfil
	 *        afasta
	 * @param afastado o selo "Afastado após a chegada": há afastamento de hoje não desfeito
	 */
	record Situacao(UUID motoristaId, String contexto, boolean afastar, boolean afastado) {
	}

	/** A viagem em andamento (RN-5). @param linha o código ("103") */
	record EmViagem(UUID id, String numero, String linha, String chegada) {
	}

	/** O substituto sugerido (RN-6). */
	record Substituto(UUID id, String nome) {
	}

	/**
	 * Uma viagem de hoje do motorista, depois de agora (RN-6), com o que a confirmação manda de volta.
	 * @param substituto nulo sem nenhum ("Sem substituto")
	 */
	record ViagemDeHoje(UUID id, String numero, String saida, String linha, String sentido, String turno,
			UUID veiculoAtual, UUID motoristaAtual, Substituto substituto) {
	}

	/**
	 * O modal "Afastar Rogério Campos" (RN-4 a RN-8).
	 * @param documento "O exame toxicológico venceu em 05/10/2026. Volta para a escala quando o documento novo for
	 *        anexado."
	 * @param emViagem a faixa laranja; nula no caso (b)
	 * @param semSubstituto "Nenhum motorista livre atende estas viagens. Troque pela Escala."; nulo com substituto
	 * @param nenhuma "Nenhuma outra viagem hoje."; nulo com viagens
	 * @param mensagem o texto da 015c para o motorista, como ficaria depois da confirmação; nulo sem substituto
	 * @param substitutos os nomes, para a nota das mensagens
	 * @param botao "Afastar e trocar a viagem", "Trocar as 3 viagens", "Afastar após a chegada"
	 * @param podeConfirmar falso com alguma viagem sem substituto
	 */
	record Previa(UUID motoristaId, String motorista, String documento, EmViagem emViagem, List<ViagemDeHoje> viagens,
			String semSubstituto, String nenhuma, String mensagem, List<String> substitutos, String botao,
			boolean podeConfirmar) {
	}

	/** Uma viagem do pedido, com o que o modal mostrava (RN-8; 015b RN-11). */
	record ViagemEscolhida(UUID id, UUID veiculoAtual, UUID motoristaAtual, UUID substituto) {
	}

	/**
	 * A confirmação (RN-8), com o que o modal mostrava.
	 * @param emAndamento a viagem da faixa laranja; nula no caso (b)
	 */
	record Pedido(UUID emAndamento, List<ViagemEscolhida> viagens) {
	}

	/**
	 * O que a confirmação fez.
	 * @param acoes as ações da 015b gravadas, para o "Desfazer" (RN-10)
	 * @param aviso "Rogério Campos sai da escala às 06:50. 1 viagem foi trocada, e a mensagem está pronta para
	 *        enviar na Escala."
	 * @param situacao a linha depois (RN-9)
	 */
	record Feito(List<UUID> acoes, String aviso, Situacao situacao) {
	}

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final TransactionTemplate leitura;
	private final LeituraDoDia dados;
	private final ServicoDeTrocas trocas;
	private final EnvioDasAlteracoes envio;
	private final DocumentosDosDonos documentos;
	private final ViagensDaEmpresa viagens;
	private final Clock relogio;

	AfastarPeloAlerta(JdbcClient jdbc, PlatformTransactionManager transacoes, LeituraDoDia dados,
			ServicoDeTrocas trocas, EnvioDasAlteracoes envio, DocumentosDosDonos documentos, ViagensDaEmpresa viagens,
			Optional<Clock> relogio) {
		this.jdbc = jdbc;
		this.transacao = new TransactionTemplate(transacoes);
		this.leitura = new TransactionTemplate(transacoes);
		this.leitura.setReadOnly(true);
		this.dados = dados;
		this.trocas = trocas;
		this.envio = envio;
		this.documentos = documentos;
		this.viagens = viagens;
		this.relogio = relogio.orElse(Clock.system(ServicoDaEscala.FUSO));
	}

	// --- a linha (RN-1, RN-2 e RN-9) ---

	/**
	 * A situação de hoje dos motoristas pedidos que estão com documento obrigatório vencido. Os que não estão (ou
	 * não são da empresa) ficam de fora, e também os que não têm nada a mostrar.
	 */
	List<Situacao> situacoes(Collection<UUID> motoristas) {
		boolean afasta = AFASTAM.contains(perfil());
		Set<UUID> ids = motoristas == null ? Set.of()
				: motoristas.stream().filter(Objects::nonNull).collect(Collectors.toCollection(LinkedHashSet::new));
		if (ids.isEmpty()) {
			return List.of();
		}
		if (ids.size() > MAXIMO_DE_MOTORISTAS) {
			throw new RecusaNaViagem(422, "Peça no máximo " + MAXIMO_DE_MOTORISTAS + " motoristas.");
		}
		return leitura.execute(s -> {
			LeituraDoDia.Lido lido = dados.ler(hoje());
			Map<UUID, DocumentosDosDonos.SituacaoDocumental> docs = documentos.situacoes(DonoTipo.MOTORISTA, ids,
					lido.quadro().dia());
			List<Situacao> lista = new ArrayList<>();
			for (UUID id : ids) {
				situacao(lido, docs, id, afasta).ifPresent(lista::add);
			}
			return lista;
		});
	}

	private Optional<Situacao> situacao(LeituraDoDia.Lido lido, Map<UUID, DocumentosDosDonos.SituacaoDocumental> docs,
			UUID id, boolean afasta) {
		Quadro q = lido.quadro();
		MotoristaDaEmpresa m = q.motorista(id).orElse(null);
		if (m == null || !m.ativo() || !vencido(docs.get(id))) {
			return Optional.empty();
		}
		Hoje h = hojeDe(lido, id);
		Map<UUID, ViagensDaEmpresa.Resumo> resumos = resumos(lido);
		String contexto;
		if (h.emAndamento() != null) {
			contexto = "Dirigindo agora na linha " + linha(resumos, h.emAndamento())
					+ (h.emAndamento().chegada() == null ? "" : ", chega às " + h.emAndamento().chegada())
					+ escaladoDeNovo(h.programadas());
		}
		else if (h.afastadoNa() != null) {
			contexto = "Sai da escala " + saida(h.afastadoNa()) + passaram(h.passaram(), " · ", "");
		}
		else if (!h.programadas().isEmpty()) {
			contexto = escaladoHoje(h.programadas());
		}
		else if (!h.passaram().isEmpty()) {
			contexto = passaram(h.passaram(), "", " de hoje");
		}
		else {
			contexto = null;
		}
		boolean afastar = afasta && h.temOQueAfastar();
		if (contexto == null && !afastar && h.afastadoNa() == null) {
			return Optional.empty();
		}
		return Optional.of(new Situacao(id, contexto, afastar, h.afastadoNa() != null));
	}

	/**
	 * O que o motorista tem hoje.
	 * @param emAndamento a viagem em andamento da qual ainda não foi afastado; nula sem nenhuma
	 * @param programadas as programadas com saída depois de agora, pela saída
	 * @param afastadoNa a viagem do afastamento de hoje não desfeito; nula sem nenhum
	 * @param passaram viagem trocada hoje que saiu dele (e não foi desfeita) → quem está nela agora
	 */
	private record Hoje(ViagemDoDia emAndamento, List<ViagemDoDia> programadas, ViagemDoDia afastadoNa,
			Map<UUID, String> passaram) {

		boolean temOQueAfastar() {
			return emAndamento != null || !programadas.isEmpty();
		}

	}

	private Hoje hojeDe(LeituraDoDia.Lido lido, UUID id) {
		Quadro q = lido.quadro();
		int agora = minutosDeAgora();
		Set<UUID> afastadoEm = lido.afastados().getOrDefault(id, Set.of());
		List<ViagemDoDia> ativas = q.ativasDe(id, ViagemDoDia::motoristaId);
		ViagemDoDia emAndamento = ativas.stream()
			.filter(ViagemDoDia::emAndamento)
			.filter(v -> !afastadoEm.contains(v.id()))
			.findFirst()
			.orElse(null);
		List<ViagemDoDia> programadas = ativas.stream().filter(v -> v.programada() && v.inicio() > agora).toList();
		ViagemDoDia afastadoNa = lido.alteracoes()
			.stream()
			.filter(a -> CalculoDoEnvio.AFASTAMENTO.equals(a.tipo()) && !a.desfeita() && id.equals(a.antesId()))
			.map(a -> q.viagem(a.viagemId()).orElse(null))
			.filter(Objects::nonNull)
			.findFirst()
			.orElse(null);
		Map<UUID, String> passaram = new LinkedHashMap<>();
		lido.alteracoes()
			.stream()
			.filter(a -> "motorista".equals(a.tipo()) && !a.desfeita() && id.equals(a.antesId()))
			.map(a -> q.viagem(a.viagemId()).orElse(null))
			.filter(Objects::nonNull)
			.filter(v -> v.motoristaId() != null && !id.equals(v.motoristaId()))
			.sorted((a, b) -> Integer.compare(a.inicio(), b.inicio()))
			.forEach(v -> passaram.putIfAbsent(v.id(), v.motorista()));
		return new Hoje(emAndamento, programadas, afastadoNa, passaram);
	}

	/** " · escalado de novo às 14:10 e 21:05"; com mais de 3, " · escalado em mais 4 viagens hoje, a próxima às 14:10". */
	private static String escaladoDeNovo(List<ViagemDoDia> programadas) {
		if (programadas.isEmpty()) {
			return "";
		}
		if (programadas.size() > SAIDAS_NO_CONTEXTO) {
			return " · escalado em mais " + programadas.size() + " viagens hoje, a próxima às "
					+ programadas.getFirst().saida();
		}
		return " · escalado de novo às " + saidas(programadas);
	}

	/** "Escalado hoje às 21:05"; com mais de 3, "Escalado em 4 viagens hoje, a próxima às 14:10". [HIPÓTESE] */
	private static String escaladoHoje(List<ViagemDoDia> programadas) {
		if (programadas.size() > SAIDAS_NO_CONTEXTO) {
			return "Escalado em " + programadas.size() + " viagens hoje, a próxima às " + programadas.getFirst().saida();
		}
		return "Escalado hoje às " + saidas(programadas);
	}

	private static String saidas(List<ViagemDoDia> viagens) {
		return CalculoDoEnvio.emLista(viagens.stream().map(ViagemDoDia::saida).toList());
	}

	/** "1 viagem passou para Adriano Gomes", "3 viagens de hoje passaram para Adriano Gomes e Anderson Rodrigues". */
	private static String passaram(Map<UUID, String> passaram, String antes, String deHoje) {
		if (passaram.isEmpty()) {
			return "";
		}
		String para = CalculoDoEnvio.emLista(List.copyOf(new LinkedHashSet<>(passaram.values())));
		return antes + passaram.size() + (passaram.size() == 1 ? " viagem" + deHoje + " passou para "
				: " viagens" + deHoje + " passaram para ") + para;
	}

	/** "às 06:50" pela chegada prevista; sem ela, "após a chegada da viagem 012". [HIPÓTESE] */
	private static String saida(ViagemDoDia v) {
		return v.chegada() == null ? "após a chegada da viagem " + v.numero() : "às " + v.chegada();
	}

	// --- o modal (RN-4 a RN-7) ---

	Previa previa(UUID motorista) {
		exigirPerfil();
		return leitura.execute(s -> {
			LeituraDoDia.Lido lido = dados.ler(hoje());
			MotoristaDaEmpresa m = motorista(lido, motorista);
			DocumentosDosDonos.SituacaoDocumental doc = documentos.situacao(DonoTipo.MOTORISTA, motorista,
					lido.quadro().dia());
			if (!vencido(doc)) {
				throw new RecusaNaViagem(409, m.nome() + " pode dirigir: não há por que afastar.");
			}
			Hoje h = hojeDe(lido, motorista);
			if (!h.temOQueAfastar()) {
				throw nadaAAfastar(m);
			}
			return montar(lido, m, doc, h);
		});
	}

	private Previa montar(LeituraDoDia.Lido lido, MotoristaDaEmpresa m, DocumentosDosDonos.SituacaoDocumental doc,
			Hoje h) {
		Quadro q = lido.quadro();
		Map<UUID, ViagensDaEmpresa.Resumo> resumos = resumos(lido);
		Map<UUID, SolucaoSugerida.Substituto> porViagem = SolucaoSugerida.substitutos(q, Campo.MOTORISTA,
				h.programadas());
		boolean semSubstituto = !h.programadas().isEmpty() && porViagem.isEmpty();
		List<ViagemDeHoje> lista = h.programadas().stream().map(v -> {
			ViagensDaEmpresa.Resumo r = resumos.get(v.id());
			SolucaoSugerida.Substituto sub = porViagem.get(v.id());
			return new ViagemDeHoje(v.id(), v.numero(), v.saida(), r == null ? null : r.linha(),
					r == null ? null : r.sentido(), r == null ? null : r.turno(), v.veiculoId(), v.motoristaId(),
					sub == null ? null : new Substituto(sub.id(), sub.nome()));
		}).toList();
		EmViagem emViagem = h.emAndamento() == null ? null
				: new EmViagem(h.emAndamento().id(), h.emAndamento().numero(), linha(resumos, h.emAndamento()),
						h.emAndamento().chegada());
		List<String> nomes = List.copyOf(porViagem.values()
			.stream()
			.map(SolucaoSugerida.Substituto::nome)
			.collect(Collectors.toCollection(LinkedHashSet::new)));
		String mensagem = semSubstituto ? null : mensagemAoAfastado(lido, m, h, porViagem);
		return new Previa(m.id(), m.nome(), documento(doc), emViagem, lista,
				semSubstituto ? SolucaoSugerida.semSubstituto(Campo.MOTORISTA) : null,
				h.programadas().isEmpty() ? "Nenhuma outra viagem hoje." : null, mensagem, nomes,
				botao(h.emAndamento() != null, h.programadas().size()), !semSubstituto);
	}

	/**
	 * "O exame toxicológico venceu em 05/10/2026. Volta para a escala quando o documento novo for anexado."; com
	 * dois ou mais, "Os documentos exame toxicológico e CNH venceram. …" (RN-4). Sem "ele" nem "ela" (013b RN-9).
	 */
	static String documento(DocumentosDosDonos.SituacaoDocumental doc) {
		List<DocumentosDosDonos.Vencido> vencidos = doc.vencidos();
		if (vencidos.size() == 1) {
			String tipo = SolucaoSugerida.comArtigo(vencidos.getFirst().tipo());
			return Character.toUpperCase(tipo.charAt(0)) + tipo.substring(1) + " venceu em "
					+ DATA.format(vencidos.getFirst().validade())
					+ ". Volta para a escala quando o documento novo for anexado.";
		}
		// [HIPÓTESE] o plural do fim da frase.
		return "Os documentos "
				+ TextosDosDocumentos.emLista(vencidos.stream().map(v -> TextosDosDocumentos.naFrase(v.tipo())).toList())
				+ " venceram. Volta para a escala quando os documentos novos forem anexados.";
	}

	/** RN-8: o botão principal. */
	static String botao(boolean emViagem, int viagens) {
		if (emViagem) {
			return viagens == 0 ? "Afastar após a chegada"
					: viagens == 1 ? "Afastar e trocar a viagem" : "Afastar e trocar as " + viagens + " viagens";
		}
		return viagens == 1 ? "Trocar a viagem" : "Trocar as " + viagens + " viagens";
	}

	/**
	 * RN-7: o texto da 015c para o motorista afastado, como ficaria depois da confirmação: o afastamento e as trocas
	 * ainda não feitas entram como alterações pendentes, junto com as que já estão pendentes nas viagens dele. Sem o
	 * nome na frente (o modal mostra "Para Rogério Campos:").
	 */
	private String mensagemAoAfastado(LeituraDoDia.Lido lido, MotoristaDaEmpresa m, Hoje h,
			Map<UUID, SolucaoSugerida.Substituto> porViagem) {
		Set<UUID> ids = h.programadas().stream().map(ViagemDoDia::id).collect(Collectors.toSet());
		List<LeituraDoDia.Alteracao> alteracoes = new ArrayList<>(lido.alteracoes());
		Set<UUID> corte = new LinkedHashSet<>();
		lido.alteracoes()
			.stream()
			.filter(a -> a.pendente() && ids.contains(a.viagemId()) && !CalculoDoEnvio.AFASTAMENTO.equals(a.tipo()))
			.forEach(a -> corte.add(a.id()));
		long ordem = alteracoes.stream().mapToLong(LeituraDoDia.Alteracao::ordem).max().orElse(0);
		UUID acao = UUID.randomUUID();
		if (h.emAndamento() != null) {
			UUID id = UUID.randomUUID();
			alteracoes.add(new LeituraDoDia.Alteracao(id, acao, CalculoDoEnvio.AFASTAMENTO, h.emAndamento().id(), m.id(),
					m.nome(), null, null, false, false, ++ordem));
			corte.add(id);
		}
		for (ViagemDoDia v : h.programadas()) {
			SolucaoSugerida.Substituto sub = porViagem.get(v.id());
			UUID id = UUID.randomUUID();
			alteracoes.add(new LeituraDoDia.Alteracao(id, acao, "motorista", v.id(), v.motoristaId(), v.motorista(),
					sub.id(), sub.rotulo(), false, false, ++ordem));
			corte.add(id);
		}
		Map<UUID, String> tipos = new HashMap<>();
		lido.quadro().frota().forEach(v -> tipos.put(v.id(), v.tipo()));
		List<ViagensDaEmpresa.Resumo> depois = lido.resumos()
			.stream()
			.map(r -> porViagem.containsKey(r.id())
					? SolucaoSugerida.comSubstituto(r, Campo.MOTORISTA, porViagem.get(r.id())) : r)
			.toList();
		CalculoDoEnvio.Mensagem mensagem = envio.mensagem(CalculoDoEnvio.calcular(alteracoes, depois, tipos, corte),
				lido.quadro().dia());
		String prefixo = m.nome() + ": ";
		return mensagem.motoristas()
			.stream()
			.filter(a -> m.id().equals(a.id()))
			.map(CalculoDoEnvio.Afetado::linha)
			.map(l -> l.startsWith(prefixo) ? l.substring(prefixo.length()) : l)
			.findFirst()
			.orElse(null);
	}

	// --- confirmar (RN-8) ---

	Feito confirmar(UUID motorista, Pedido pedido) {
		exigirPerfil();
		List<ViagemEscolhida> escolhidas = pedido == null || pedido.viagens() == null ? List.of() : pedido.viagens();
		Set<UUID> repetidas = new HashSet<>();
		for (ViagemEscolhida v : escolhidas) {
			if (v == null || v.id() == null || v.substituto() == null || !repetidas.add(v.id())) {
				throw new RecusaNaViagem(422, "Escolha o substituto de cada viagem, uma vez.");
			}
		}
		UUID pedidaEmAndamento = pedido == null ? null : pedido.emAndamento();
		return transacao.execute(s -> {
			LocalDate hoje = hoje();
			LeituraDoDia.Lido lido = dados.ler(hoje);
			Quadro q = lido.quadro();
			MotoristaDaEmpresa m = motorista(lido, motorista);
			// Viagem de outra empresa (ou inexistente): 404, antes de comparar com o que o modal mostrava.
			for (UUID v : idsDoPedido(pedidaEmAndamento, escolhidas)) {
				if (q.viagem(v).isEmpty() && viagens.buscar(v).isEmpty()) {
					throw new RecusaNaViagem(404, "Viagem não encontrada.");
				}
			}
			if (!vencido(documentos.situacao(DonoTipo.MOTORISTA, motorista, hoje))) {
				throw new RecusaNaViagem(409, ESCALA_MUDOU);
			}
			Hoje h = hojeDe(lido, motorista);
			Set<UUID> agora = h.programadas().stream().map(ViagemDoDia::id).collect(Collectors.toSet());
			if (!Objects.equals(pedidaEmAndamento, h.emAndamento() == null ? null : h.emAndamento().id())
					|| !agora.equals(repetidas)) {
				throw new RecusaNaViagem(409, ESCALA_MUDOU);
			}
			if (!h.temOQueAfastar()) {
				throw nadaAAfastar(m);
			}

			// As trocas primeiro (uma ação por substituto, como na 016c) e o afastamento depois: tudo ou nada.
			List<UUID> acoes = new ArrayList<>();
			try {
				Map<UUID, List<ViagemEscolhida>> porSubstituto = new LinkedHashMap<>();
				escolhidas.forEach(v -> porSubstituto.computeIfAbsent(v.substituto(), k -> new ArrayList<>()).add(v));
				porSubstituto.forEach((sub, doSub) -> acoes.add(trocas.trocar(new TrocasNaEscala.Troca(
						doSub.stream()
							.map(v -> new TrocasNaEscala.ViagemDaTroca(v.id(), v.veiculoAtual(), v.motoristaAtual()))
							.toList(),
						null, sub, MOTIVO))));
				if (h.emAndamento() != null) {
					acoes.add(trocas.afastar(motorista, h.emAndamento().id()));
				}
			}
			catch (RecusaNaViagem r) {
				if (r.status() == 409 || r.status() == 422) {
					throw new RecusaNaViagem(409, ESCALA_MUDOU);
				}
				throw r;
			}

			LeituraDoDia.Lido depois = dados.ler(hoje);
			Situacao situacao = situacao(depois,
					documentos.situacoes(DonoTipo.MOTORISTA, List.of(motorista), hoje), motorista, true)
				.orElse(new Situacao(motorista, null, false, false));
			return new Feito(List.copyOf(acoes), aviso(m, h), situacao);
		});
	}

	private static Set<UUID> idsDoPedido(UUID emAndamento, List<ViagemEscolhida> escolhidas) {
		Set<UUID> ids = new LinkedHashSet<>();
		if (emAndamento != null) {
			ids.add(emAndamento);
		}
		escolhidas.forEach(v -> ids.add(v.id()));
		return ids;
	}

	/**
	 * RN-9: "Rogério Campos sai da escala às 06:50. 1 viagem foi trocada, e a mensagem está pronta para enviar na
	 * Escala."; no caso (b), "1 viagem de Rogério Campos foi trocada, …".
	 */
	static String aviso(MotoristaDaEmpresa m, Hoje h) {
		int n = h.programadas().size();
		String pronta = n > 1 ? ", e as mensagens estão prontas para enviar na Escala."
				: ", e a mensagem está pronta para enviar na Escala.";
		if (h.emAndamento() != null) {
			String sai = m.nome() + " sai da escala " + saida(h.emAndamento());
			if (n == 0) {
				// [HIPÓTESE] só o afastamento.
				return sai + pronta;
			}
			return sai + ". " + (n == 1 ? "1 viagem foi trocada" : n + " viagens foram trocadas") + pronta;
		}
		return (n == 1 ? "1 viagem de " + m.nome() + " foi trocada" : n + " viagens de " + m.nome() + " foram trocadas")
				+ pronta;
	}

	// --- desfazer (RN-10) ---

	/**
	 * Desfaz as ações da confirmação, numa transação só, pelo desfazer da 015c, da mais nova para a mais antiga. Se
	 * uma não pode voltar (já enviada, ou trocada de novo), nada volta.
	 */
	Situacao desfazer(UUID motorista, List<UUID> acoes) {
		exigirPerfil();
		if (acoes == null || acoes.isEmpty() || acoes.contains(null)) {
			throw new RecusaNaViagem(422, "Informe as ações.");
		}
		List<UUID> distintas = List.copyOf(new LinkedHashSet<>(acoes));
		return transacao.execute(s -> {
			LocalDate hoje = hoje();
			MotoristaDaEmpresa m = motorista(dados.ler(hoje), motorista);
			for (UUID acao : distintas) {
				// Só as ações do motorista: o afastamento dele e as trocas que tiraram as viagens dele.
				long deOutro = jdbc.sql("""
						select count(*) from movia.escala_alteracao
						 where acao_id = ? and not (tipo in ('afastamento', 'motorista') and antes_id = ?)""")
					.param(acao)
					.param(motorista)
					.query(Long.class)
					.single();
				if (deOutro > 0) {
					throw new RecusaNaViagem(422, "Esta alteração não é do afastamento de " + m.nome() + ".");
				}
			}
			try {
				for (int i = distintas.size() - 1; i >= 0; i--) {
					envio.desfazer(distintas.get(i), MOTIVO_DO_DESFAZER);
				}
			}
			catch (RecusaNaViagem r) {
				if (r.status() == 409) {
					throw new RecusaNaViagem(409, NAO_DA_PARA_DESFAZER);
				}
				throw r;
			}
			LeituraDoDia.Lido depois = dados.ler(hoje);
			return situacao(depois, documentos.situacoes(DonoTipo.MOTORISTA, List.of(motorista), hoje), motorista,
					true)
				.orElse(new Situacao(motorista, null, false, false));
		});
	}

	// --- apoio ---

	private static boolean vencido(DocumentosDosDonos.SituacaoDocumental doc) {
		return doc != null && doc.indisponivel() && !doc.vencidos().isEmpty();
	}

	private static MotoristaDaEmpresa motorista(LeituraDoDia.Lido lido, UUID id) {
		return lido.quadro()
			.motorista(id)
			.filter(MotoristaDaEmpresa::ativo)
			.orElseThrow(() -> new RecusaNaViagem(404, "Motorista não encontrado."));
	}

	private static RecusaNaViagem nadaAAfastar(MotoristaDaEmpresa m) {
		return new RecusaNaViagem(409, m.nome() + " não está dirigindo nem escalado hoje: não há o que afastar.");
	}

	private static Map<UUID, ViagensDaEmpresa.Resumo> resumos(LeituraDoDia.Lido lido) {
		Map<UUID, ViagensDaEmpresa.Resumo> resumos = new HashMap<>();
		lido.resumos().forEach(r -> resumos.put(r.id(), r));
		return resumos;
	}

	private static String linha(Map<UUID, ViagensDaEmpresa.Resumo> resumos, ViagemDoDia v) {
		ViagensDaEmpresa.Resumo r = resumos.get(v.id());
		return r == null || r.linha() == null ? "?" : r.linha();
	}

	/** RN-12: o administrativo vê a linha, sem "Afastar"; manutenção, motorista e cliente nem chegam (403). */
	private static void exigirPerfil() {
		if (!AFASTAM.contains(perfil())) {
			throw new RecusaNaViagem(403, "Seu perfil não troca a escala.");
		}
	}

	private static Perfil perfil() {
		return UsuarioLogado.atual().map(UsuarioLogado::perfil).orElseThrow(() -> new RecusaNaViagem(403, "Sem sessão."));
	}

	private LocalDate hoje() {
		return LocalDate.ofInstant(relogio.instant(), ServicoDaEscala.FUSO);
	}

	private int minutosDeAgora() {
		LocalDateTime agora = LocalDateTime.ofInstant(relogio.instant(), ServicoDaEscala.FUSO);
		return agora.getHour() * 60 + agora.getMinute();
	}

}
