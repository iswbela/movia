package br.com.movia.escala.internal;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.contratos.ContratosDaEmpresa;
import br.com.movia.documentos.DocumentosDosDonos;
import br.com.movia.documentos.DonoTipo;
import br.com.movia.documentos.TextosDosDocumentos;
import br.com.movia.empresas.Perfil;
import br.com.movia.empresas.UsuarioLogado;
import br.com.movia.escala.TrocasNaEscala;
import br.com.movia.escala.TrocasNaEscala.Campo;
import br.com.movia.escala.TrocasNaEscala.Candidato;
import br.com.movia.escala.TrocasNaEscala.Grupo;
import br.com.movia.escala.internal.CalculoDosCandidatos.Quadro;
import br.com.movia.escala.internal.CalculoDosCandidatos.VeiculoDaFrota;
import br.com.movia.escala.internal.CalculoDosCandidatos.ViagemDoDia;
import br.com.movia.linhas.LinhasDaEmpresa;
import br.com.movia.manutencao.AberturaDeOs;
import br.com.movia.pendencias.AvisosDeProblema;
import br.com.movia.viagens.RecusaNaViagem;
import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * A "Solução sugerida" de um aviso de problema e o "Resolver agora" (demanda 016c, RN-1 a RN-7).
 *
 * <p>Fica no módulo {@code escala} porque ele já conhece as pendências e a manutenção (o contrário criaria um
 * ciclo). Não há regra nova de sugestão: as viagens afetadas saem da leitura do dia da Escala, o substituto
 * da lista de candidatos da 015b ({@link CalculoDosCandidatos}), as prévias das mensagens aos motoristas do
 * cálculo do envio da 015c ({@link CalculoDoEnvio}) e o conserto da abertura de OS da 024c
 * ({@link AberturaDeOs}).
 *
 * <p>O "Resolver agora" faz tudo numa transação só: grava o aviso (ou troca quem cuida), troca nas viagens
 * ({@link TrocasNaEscala#trocar}), abre a OS, marca como enviadas as alterações das viagens trocadas e
 * registra a solução no histórico do aviso. Se uma parte recusa ou falha, nada fica gravado.
 */
@Service
class SolucaoSugerida {

	/** RN-3: com mais que isso até a primeira viagem afetada, dá para consertar sem mexer na escala. [HIPÓTESE] P-1 */
	static final Duration FOLGA_DO_CONSERTO_RAPIDO = Duration.ofHours(2);
	/** RN-3: o conserto rápido precisa terminar este tempo antes da saída. [HIPÓTESE] P-1 */
	static final Duration ANTECEDENCIA_DO_CONSERTO = Duration.ofMinutes(30);
	/** 041, RN-6: quantos aptos o "Ou usar" percorre. */
	static final int APTOS_NO_OU_USAR = 3;
	/** RN-3: as categorias que se resolvem rápido. [HIPÓTESE] P-1 */
	static final Set<String> CONSERTO_RAPIDO = Set.of("pneu_furado", "abastecer");

	static final String ESCALA_MUDOU = "A escala mudou. A solução foi atualizada.";
	static final String NENHUMA_AFETADA = "Nenhuma viagem de hoje é afetada.";
	private static final Set<Perfil> TROCAM = Set.of(Perfil.ADMINISTRADOR, Perfil.DIRETOR, Perfil.TRAFEGO);
	/** Quem abre OS (024c, RN-11). */
	private static final Set<Perfil> ABREM_OS = Set.of(Perfil.ADMINISTRADOR, Perfil.DIRETOR, Perfil.MANUTENCAO);

	/**
	 * O aviso ainda não gravado (o fechamento do "Avisar um problema") ou o gravado (o painel).
	 * @param alvo "ônibus 1009" ou "Thiago Santos"
	 * @param conserto a OS já ligada ao aviso; nula sem nenhuma
	 */
	record Alvo(String categoria, UUID veiculoId, UUID motoristaId, boolean impedeRodar, String alvo,
			AvisosDeProblema.Conserto conserto) {

		boolean veiculo() {
			return veiculoId != null;
		}

	}

	/**
	 * O substituto de uma viagem, com o motivo da 015b.
	 * @param rotulo o prefixo ("1007") ou o nome ("Adriano Gomes"), como na Escala
	 * @param nome "ônibus 1007" ou "Adriano Gomes", para as frases
	 */
	record Substituto(UUID id, String rotulo, String nome, String motivo) {
	}

	/**
	 * Uma viagem afetada (RN-2), com o que a troca precisa mandar de volta (RN-7).
	 * @param saida "14:10"
	 * @param substituto o sugerido para esta viagem; nulo sem nenhum
	 * @param sentido {@code ida} ou {@code volta} (041, RN-6)
	 * @param nomeDaLinha "Contagem (C. Industrial) → Ferrovale" (041, RN-6)
	 * @param nomeDoVeiculo "ônibus 1009", "micro 1012" (041, RN-6); nulo sem veículo
	 */
	record ViagemAfetada(UUID id, String numero, String saida, String chegada, String linha, String contrato,
			String cliente, UUID veiculoId, String veiculo, UUID motoristaId, String motorista, Substituto substituto,
			String sentido, String nomeDaLinha, String nomeDoVeiculo) {
	}

	/**
	 * A linha e o cliente do topo da solução (041, RN-5): os da primeira viagem afetada, da próxima viagem do alvo
	 * ou, sem nenhuma, da primeira de hoje. Nula sem viagem hoje.
	 */
	record Referencia(String linha, String cliente) {
	}

	/**
	 * Um apto da 015b para todas as viagens afetadas, na ordem da 015b (041, RN-6: "Ou usar"), com o texto da troca
	 * e as prévias das mensagens como ficariam com ele.
	 * @param texto "Usar o ônibus 1007 nas 3 viagens"
	 */
	record Apto(Substituto substituto, String texto, List<Mensagem> mensagensAosMotoristas,
			List<Mensagem> mensagensAoCliente) {
	}

	/**
	 * Uma prévia de mensagem (RN-5), pelo mesmo canal da 015c: o texto e o link do WhatsApp.
	 * @param para "Bruno Carvalho" ou "Sílvia Rangel, Metalúrgica Ferrovale"
	 * @param telefone "(31) 90000-0303"; nulo sem telefone no cadastro
	 * @param whatsapp {@code https://wa.me/55…?text=…}; nulo sem telefone
	 */
	record Mensagem(String para, String telefone, String texto, String whatsapp) {
	}

	/**
	 * Uma opção da RN-5.
	 * @param mostrar o perfil pode e ela se aplica (RN-17)
	 * @param disponivel dá para marcar (sem substituto, "Trocar" fica indisponível)
	 * @param marcada como vem
	 */
	record Opcao(boolean mostrar, boolean disponivel, boolean marcada) {

		static final Opcao ESCONDIDA = new Opcao(false, false, false);

	}

	/** "Conserto já aberto: OS-0241 (em diagnóstico)." (RN-5, item 4). */
	record ConsertoAberto(UUID id, String numero, String status, String texto) {
	}

	/**
	 * A solução sugerida (RN-1 a RN-5).
	 * @param campo {@code veiculo} ou {@code motorista}: o que a troca muda
	 * @param emAndamento "Em andamento: 012 (chega às 06:50). Não dá para trocar no meio do trajeto."
	 * @param avisos "O contrato CT-2024-007 (Mineração Pedra Alta) exige ar-condicionado."
	 * @param nenhuma "Nenhuma viagem de hoje é afetada."; nulo com viagens afetadas
	 * @param consertoRapido "Nenhuma viagem afetada se resolvido até 12:05"; nulo fora da RN-3
	 * @param prazoSugerido o prazo da RN-3 ({@code 2026-10-06T12:05}); nulo fora dela
	 * @param substituto "Usar o ônibus 1007 nas 3 viagens"; nulo com um por viagem ou sem nenhum
	 * @param motivo o motivo do substituto único, como na 015b
	 * @param semSubstituto "Nenhum ônibus livre atende estas viagens. Troque pela Escala."
	 * @param calculadaAs a hora do cálculo, "06:40" (041, RN-5)
	 * @param referencia a linha e o cliente do topo (041, RN-5); nula sem viagem hoje
	 * @param alertas "A viagem 042 (21:05) também tem um alerta: Rogério Campos está com o exame toxicológico
	 *        vencido." (041, RN-6)
	 * @param aptos até 3 aptos da 015b para todas as viagens, o sugerido primeiro (041, RN-6); vazia com um
	 *        substituto por viagem ou sem nenhum
	 */
	record Solucao(String campo, List<ViagemAfetada> afetadas, List<String> emAndamento, List<String> avisos,
			String nenhuma, String consertoRapido, String prazoSugerido, String substituto, String motivo,
			String semSubstituto, Opcao trocar, Opcao avisarMotoristas, Opcao avisarCliente, Opcao abrirConserto,
			List<Mensagem> mensagensAosMotoristas, List<Mensagem> mensagensAoCliente, ConsertoAberto consertoAberto,
			String calculadaAs, Referencia referencia, List<String> alertas, List<Apto> aptos) {
	}

	/**
	 * Uma viagem do pedido, com o que a tela mostrava (RN-7).
	 * @param substituto o veículo ou o motorista que entra
	 */
	record ViagemEscolhida(UUID id, UUID veiculoAtual, UUID motoristaAtual, UUID substituto) {
	}

	/**
	 * "Resolver agora" (RN-6).
	 * @param pendenciaId o aviso gravado (painel); nulo com {@code aviso}
	 * @param aviso o aviso a gravar (fechamento do modal); nulo com {@code pendenciaId}
	 * @param quemCuida quem cuida e o prazo do aviso gravado, com a versão; nulo para não mudar
	 * @param oficina {@code propria} (padrão) ou {@code terceirizada}
	 */
	record Pedido(UUID pendenciaId, AvisosDeProblema.NovoAviso aviso, AvisosDeProblema.QuemCuida quemCuida,
			Boolean trocar, Boolean avisarMotoristas, Boolean avisarCliente, Boolean abrirConserto,
			List<ViagemEscolhida> viagens, String oficina, String oficinaNome) {

		boolean querTrocar() {
			return Boolean.TRUE.equals(trocar);
		}

		boolean querAvisarMotoristas() {
			return Boolean.TRUE.equals(avisarMotoristas);
		}

		boolean querAvisarCliente() {
			return Boolean.TRUE.equals(avisarCliente);
		}

		boolean querConserto() {
			return Boolean.TRUE.equals(abrirConserto);
		}

	}

	/** A OS aberta pelo "Resolver agora". @param numero "OS-0242" */
	record OsAberta(UUID id, String numero) {
	}

	/**
	 * O que o "Resolver agora" fez.
	 * @param mensagem "Feito: 3 viagens passaram para o 1007, motoristas e cliente avisados, conserto aberto
	 *        (OS-0242)."
	 */
	record Aplicada(UUID pendencia, String mensagem, OsAberta os, List<Mensagem> motoristas, List<Mensagem> clientes) {
	}

	private final TransactionTemplate transacao;
	private final TransactionTemplate leitura;
	private final LeituraDoDia dados;
	private final TrocasNaEscala trocas;
	private final EnvioDasAlteracoes envio;
	private final AvisosDeProblema avisos;
	private final AberturaDeOs aberturaDeOs;
	private final ContratosDaEmpresa contratos;
	private final LinhasDaEmpresa linhas;
	private final DocumentosDosDonos documentos;
	private final Clock relogio;

	SolucaoSugerida(PlatformTransactionManager transacoes, LeituraDoDia dados, TrocasNaEscala trocas,
			EnvioDasAlteracoes envio, AvisosDeProblema avisos, AberturaDeOs aberturaDeOs, ContratosDaEmpresa contratos,
			LinhasDaEmpresa linhas, DocumentosDosDonos documentos, Optional<Clock> relogio) {
		this.transacao = new TransactionTemplate(transacoes);
		this.leitura = new TransactionTemplate(transacoes);
		this.leitura.setReadOnly(true);
		this.dados = dados;
		this.trocas = trocas;
		this.envio = envio;
		this.avisos = avisos;
		this.aberturaDeOs = aberturaDeOs;
		this.contratos = contratos;
		this.linhas = linhas;
		this.documentos = documentos;
		this.relogio = relogio.orElse(Clock.system(ServicoDaEscala.FUSO));
	}

	// --- a solução (RN-1 a RN-5) ---

	/** A solução do aviso ainda não gravado (fechamento do "Avisar um problema"). */
	Solucao doRascunho(String categoria, UUID veiculoId, UUID motoristaId, Boolean impedeRodar) {
		Perfil perfil = perfil();
		if ((veiculoId == null) == (motoristaId == null)) {
			throw new RecusaNaViagem(422, "Escolha só um ônibus ou um motorista.");
		}
		if (motoristaId != null && perfil == Perfil.MANUTENCAO) {
			throw new RecusaNaViagem(404, "Ônibus ou motorista não encontrado.");
		}
		boolean impede = "motorista_faltou".equals(categoria) || !Boolean.FALSE.equals(impedeRodar);
		return leitura.execute(s -> {
			LeituraDoDia.Lido lido = dados.ler(hoje());
			Quadro q = lido.quadro();
			String rotulo;
			if (veiculoId != null) {
				VeiculoDaFrota v = q.veiculo(veiculoId)
					.orElseThrow(() -> new RecusaNaViagem(404, "Ônibus ou motorista não encontrado."));
				rotulo = CalculoDosCandidatos.nomeDoTipo(v.tipo()) + " " + v.prefixo();
			}
			else {
				rotulo = q.motorista(motoristaId)
					.orElseThrow(() -> new RecusaNaViagem(404, "Ônibus ou motorista não encontrado."))
					.nome();
			}
			return calcular(lido, new Alvo(categoria, veiculoId, motoristaId, impede, rotulo, null), perfil);
		});
	}

	/** A solução do aviso gravado ("Ver solução sugerida" no painel). 409 no aviso encerrado. */
	Solucao doAviso(UUID pendencia) {
		Perfil perfil = perfil();
		return leitura.execute(s -> {
			AvisosDeProblema.Aviso aviso = avisos.aviso(pendencia);
			recusarEncerrado(aviso);
			return calcular(dados.ler(hoje()), alvo(aviso), perfil);
		});
	}

	private Solucao calcular(LeituraDoDia.Lido lido, Alvo alvo, Perfil perfil) {
		Quadro q = lido.quadro();
		LocalDate hoje = q.dia();
		int agora = minutosDeAgora();
		Map<UUID, ViagensDaEmpresa.Resumo> resumos = new HashMap<>();
		lido.resumos().forEach(r -> resumos.put(r.id(), r));
		Campo campo = alvo.veiculo() ? Campo.VEICULO : Campo.MOTORISTA;
		UUID quem = alvo.veiculo() ? alvo.veiculoId() : alvo.motoristaId();

		// RN-2: as viagens programadas do alvo, depois de agora; a em andamento à parte, sem troca.
		boolean soComAr = !alvo.impedeRodar() && "ar_condicionado".equals(alvo.categoria());
		boolean afeta = alvo.impedeRodar() || soComAr;
		List<ViagemDoDia> doAlvo = q.ativasDe(quem, alvo.veiculo() ? ViagemDoDia::veiculoId : ViagemDoDia::motoristaId)
			.stream()
			.filter(v -> afeta && (!soComAr || exigeAr(q, v)))
			.toList();
		List<ViagemDoDia> afetadas = doAlvo.stream().filter(v -> v.programada() && v.inicio() > agora).toList();
		List<String> emAndamento = doAlvo.stream()
			.filter(ViagemDoDia::emAndamento)
			.map(v -> "Em andamento: " + v.numero() + (v.chegada() == null ? "" : " (chega às " + v.chegada() + ")")
					+ ". Não dá para trocar no meio do trajeto.")
			.toList();
		List<String> avisosDoContrato = new ArrayList<>();
		if (soComAr) {
			afetadas.stream().map(ViagemDoDia::contratoId).filter(Objects::nonNull).distinct().forEach(c -> {
				ViagensDaEmpresa.Resumo r = afetadas.stream()
					.filter(v -> c.equals(v.contratoId()))
					.map(v -> resumos.get(v.id()))
					.filter(Objects::nonNull)
					.findFirst()
					.orElse(null);
				if (r != null) {
					avisosDoContrato.add("O contrato " + r.contrato() + " (" + r.cliente() + ") exige ar-condicionado.");
				}
			});
		}

		// RN-3: conserto rápido.
		String consertoRapido = null;
		String prazoSugerido = null;
		if (!afetadas.isEmpty() && CONSERTO_RAPIDO.contains(alvo.categoria())
				&& afetadas.getFirst().inicio() - agora > FOLGA_DO_CONSERTO_RAPIDO.toMinutes()) {
			String ate = CalculoDosCandidatos.hora(afetadas.getFirst().inicio() - (int) ANTECEDENCIA_DO_CONSERTO.toMinutes());
			consertoRapido = "Nenhuma viagem afetada se resolvido até " + ate;
			prazoSugerido = hoje + "T" + ate;
		}

		// RN-4: o substituto da 015b, um para todas quando um só atende.
		Map<UUID, Substituto> porViagem = new LinkedHashMap<>();
		String substituto = null;
		String motivo = null;
		String semSubstituto = null;
		List<Candidato> aptosDaLista = List.of();
		if (!afetadas.isEmpty()) {
			List<Candidato> todos = candidatos(q, campo, afetadas);
			aptosDaLista = todos.stream().filter(c -> c.grupo() == Grupo.APTO).limit(APTOS_NO_OU_USAR).toList();
			Candidato um = aptosDaLista.isEmpty() ? null : aptosDaLista.getFirst();
			if (um != null) {
				motivo = motivo(q, campo, um, afetadas);
				Substituto s = new Substituto(um.id(), um.rotulo(), rotulo(q, campo, um.id()), motivo);
				afetadas.forEach(v -> porViagem.put(v.id(), s));
				substituto = textoDoSubstituto(q, campo, um, afetadas);
			}
			else {
				porViagem.putAll(umPorViagem(q, campo, afetadas));
				if (porViagem.isEmpty()) {
					semSubstituto = semSubstituto(campo);
				}
			}
		}

		Map<UUID, String> nomesDasLinhas = nomesDasLinhas();
		List<ViagemAfetada> lista = afetadas.stream()
			.map(v -> afetada(q, v, resumos.get(v.id()), porViagem.get(v.id()), nomesDasLinhas))
			.toList();

		// RN-5: as opções, cada uma só para quem pode (RN-17).
		boolean trocam = TROCAM.contains(perfil);
		boolean temSubstituto = !afetadas.isEmpty() && semSubstituto == null;
		Opcao trocar = !trocam || afetadas.isEmpty() ? Opcao.ESCONDIDA
				: new Opcao(true, temSubstituto, temSubstituto && consertoRapido == null);
		List<Mensagem> aosMotoristas = temSubstituto ? previaAosMotoristas(lido, campo, afetadas, porViagem) : List.of();
		List<Mensagem> aoCliente = temSubstituto ? previaAoCliente(campo, lista) : List.of();
		Opcao avisarMotoristas = !trocar.mostrar() ? Opcao.ESCONDIDA
				: new Opcao(true, temSubstituto && !aosMotoristas.isEmpty(), trocar.marcada() && !aosMotoristas.isEmpty());
		Opcao avisarCliente = !trocar.mostrar() || aoCliente.isEmpty() ? Opcao.ESCONDIDA
				: new Opcao(true, temSubstituto, trocar.marcada());
		ConsertoAberto aberto = null;
		Opcao abrirConserto = Opcao.ESCONDIDA;
		if (alvo.veiculo() && alvo.conserto() != null && alvo.conserto().emAndamento()) {
			aberto = new ConsertoAberto(alvo.conserto().id(), alvo.conserto().numero(), alvo.conserto().status(),
					"Conserto já aberto: " + alvo.conserto().numero() + " ("
							+ nomeDoStatusDaOs(alvo.conserto().status()) + ").");
		}
		else if (alvo.veiculo() && ABREM_OS.contains(perfil) && !afetadas.isEmpty()) {
			abrirConserto = new Opcao(true, true, "quebrou".equals(alvo.categoria()));
		}
		// 041: o topo, as notas dos documentos e os aptos do "Ou usar", cada um com as suas prévias.
		List<Apto> aptos = new ArrayList<>();
		if (substituto != null) {
			for (Candidato c : aptosDaLista) {
				Substituto sub = new Substituto(c.id(), c.rotulo(), rotulo(q, campo, c.id()), motivo(q, campo, c, afetadas));
				Map<UUID, Substituto> comEle = new LinkedHashMap<>();
				afetadas.forEach(v -> comEle.put(v.id(), sub));
				List<ViagemAfetada> listaComEle = afetadas.stream()
					.map(v -> afetada(q, v, resumos.get(v.id()), sub, nomesDasLinhas))
					.toList();
				aptos.add(new Apto(sub, textoDoSubstituto(q, campo, c, afetadas),
						previaAosMotoristas(lido, campo, afetadas, comEle), previaAoCliente(campo, listaComEle)));
			}
		}
		return new Solucao(campo == Campo.VEICULO ? "veiculo" : "motorista", lista, emAndamento,
				List.copyOf(avisosDoContrato), afetadas.isEmpty() ? NENHUMA_AFETADA : null, consertoRapido,
				prazoSugerido, substituto, motivo, semSubstituto, trocar, avisarMotoristas, avisarCliente,
				abrirConserto, aosMotoristas, aoCliente, aberto, CalculoDosCandidatos.hora(agora),
				referencia(lido, alvo, quem, afetadas, agora), alertasDosDocumentos(campo, afetadas, hoje),
				List.copyOf(aptos));
	}

	/**
	 * RN-4: o substituto da 015b de cada viagem afetada, um só para todas quando um apto atende a todas; senão, um
	 * por viagem. Vazio quando alguma viagem fica sem substituto (ou sem viagem). A 044 usa a mesma conta para as
	 * viagens do motorista afastado pelo alerta.
	 */
	static Map<UUID, Substituto> substitutos(Quadro q, Campo campo, List<ViagemDoDia> afetadas) {
		if (afetadas.isEmpty()) {
			return Map.of();
		}
		Candidato um = candidatos(q, campo, afetadas).stream()
			.filter(c -> c.grupo() == Grupo.APTO)
			.findFirst()
			.orElse(null);
		if (um == null) {
			return umPorViagem(q, campo, afetadas);
		}
		Substituto s = new Substituto(um.id(), um.rotulo(), rotulo(q, campo, um.id()), motivo(q, campo, um, afetadas));
		Map<UUID, Substituto> porViagem = new LinkedHashMap<>();
		afetadas.forEach(v -> porViagem.put(v.id(), s));
		return porViagem;
	}

	/** "Nenhum motorista livre atende estas viagens. Troque pela Escala." (RN-4). */
	static String semSubstituto(Campo campo) {
		return (campo == Campo.VEICULO ? "Nenhum ônibus livre" : "Nenhum motorista livre")
				+ " atende estas viagens. Troque pela Escala.";
	}

	/**
	 * Sem um apto para todas: o primeiro apto de cada viagem que não esteja escolhido para outra no mesmo horário.
	 * Vazio quando alguma fica sem substituto.
	 */
	private static Map<UUID, Substituto> umPorViagem(Quadro q, Campo campo, List<ViagemDoDia> afetadas) {
		Map<UUID, Substituto> porViagem = new LinkedHashMap<>();
		Map<UUID, UUID> escolhidos = new HashMap<>();
		for (ViagemDoDia v : afetadas) {
			Candidato c = candidatos(q, campo, List.of(v)).stream()
				.filter(x -> x.grupo() == Grupo.APTO)
				.filter(x -> afetadas.stream()
					.noneMatch(o -> o != v && x.id().equals(escolhidos.get(o.id())) && o.cruza(v)))
				.findFirst()
				.orElse(null);
			if (c == null) {
				return Map.of();
			}
			escolhidos.put(v.id(), c.id());
			porViagem.put(v.id(), new Substituto(c.id(), c.rotulo(), rotulo(q, campo, c.id()), c.descricao()));
		}
		return porViagem;
	}

	/** "Usar o ônibus 1007 nas 3 viagens" ou "Usar o motorista Adriano Gomes na viagem 015". */
	private static String textoDoSubstituto(Quadro q, Campo campo, Candidato c, List<ViagemDoDia> afetadas) {
		return "Usar " + nome(q, campo, c) + (afetadas.size() == 1 ? " na viagem " + afetadas.getFirst().numero()
				: " nas " + afetadas.size() + " viagens");
	}

	private static ViagemAfetada afetada(Quadro q, ViagemDoDia v, ViagensDaEmpresa.Resumo r, Substituto substituto,
			Map<UUID, String> nomesDasLinhas) {
		return new ViagemAfetada(v.id(), v.numero(), v.saida(), v.chegada(), r == null ? null : r.linha(),
				r == null ? null : r.contrato(), r == null ? null : r.cliente(), v.veiculoId(), v.veiculo(),
				v.motoristaId(), v.motorista(), substituto, r == null ? null : r.sentido(),
				r == null || r.linhaId() == null ? null : nomesDasLinhas.get(r.linhaId()),
				v.veiculoId() == null ? null : rotulo(q, Campo.VEICULO, v.veiculoId()));
	}

	private Map<UUID, String> nomesDasLinhas() {
		Map<UUID, String> nomes = new HashMap<>();
		linhas.listar(null).forEach(l -> nomes.put(l.id(), l.nome()));
		return nomes;
	}

	/** 041, RN-5: a primeira afetada, a próxima viagem do alvo ou a primeira de hoje (sem as canceladas). */
	private static Referencia referencia(LeituraDoDia.Lido lido, Alvo alvo, UUID quem, List<ViagemDoDia> afetadas,
			int agora) {
		Quadro q = lido.quadro();
		UUID viagem = afetadas.isEmpty() ? null : afetadas.getFirst().id();
		if (viagem == null) {
			viagem = q.ativasDe(quem, alvo.veiculo() ? ViagemDoDia::veiculoId : ViagemDoDia::motoristaId)
				.stream()
				.filter(v -> v.emAndamento() || v.inicio() > agora)
				.map(ViagemDoDia::id)
				.findFirst()
				.orElse(null);
		}
		UUID procurada = viagem;
		return lido.resumos()
			.stream()
			.filter(r -> procurada != null ? procurada.equals(r.id())
					: quem.equals(alvo.veiculo() ? r.veiculoId() : r.motoristaId()) && !"cancelada".equals(r.status())
							&& !"nao_realizada".equals(r.status()))
			.findFirst()
			.map(r -> new Referencia(r.linha(), r.cliente()))
			.orElse(null);
	}

	/**
	 * 041, RN-6: na troca de veículo, cada viagem afetada cujo motorista não pode dirigir pelos documentos (011b)
	 * ganha a nota "A viagem 042 (21:05) também tem um alerta: Rogério Campos está com o exame toxicológico
	 * vencido.". Na troca de motorista, ele já sai das viagens.
	 */
	private List<String> alertasDosDocumentos(Campo campo, List<ViagemDoDia> afetadas, LocalDate hoje) {
		if (campo != Campo.VEICULO || afetadas.isEmpty()) {
			return List.of();
		}
		Set<UUID> motoristas = afetadas.stream()
			.map(ViagemDoDia::motoristaId)
			.filter(Objects::nonNull)
			.collect(Collectors.toSet());
		Map<UUID, DocumentosDosDonos.SituacaoDocumental> situacoes = motoristas.isEmpty() ? Map.of()
				: documentos.situacoes(DonoTipo.MOTORISTA, motoristas, hoje);
		List<String> alertas = new ArrayList<>();
		for (ViagemDoDia v : afetadas) {
			DocumentosDosDonos.SituacaoDocumental s = v.motoristaId() == null ? null : situacoes.get(v.motoristaId());
			if (s != null && s.indisponivel() && !s.vencidos().isEmpty()) {
				List<String> tipos = s.vencidos().stream().map(d -> comArtigo(d.tipo())).toList();
				String fim = tipos.size() > 1 ? " vencidos." : tipos.getFirst().startsWith("a ") ? " vencida." : " vencido.";
				alertas.add("A viagem " + v.numero() + " (" + v.saida() + ") também tem um alerta: " + v.motorista()
						+ " está com " + TextosDosDocumentos.emLista(tipos) + fim);
			}
		}
		return alertas;
	}

	/**
	 * "o exame toxicológico", "a CNH", "a licença de fretamento". O nome do tipo é configurável: termina em "a" ou
	 * "ão", ou é a CNH, é feminino. [HIPÓTESE] 041
	 */
	static String comArtigo(String tipo) {
		String naFrase = TextosDosDocumentos.naFrase(tipo);
		String primeira = naFrase.split(" ")[0].toLowerCase();
		boolean feminino = "cnh".equals(primeira) || primeira.endsWith("a") || primeira.endsWith("ão");
		return (feminino ? "a " : "o ") + naFrase;
	}

	// --- Resolver agora (RN-6 e RN-7) ---

	Aplicada aplicar(Pedido pedido) {
		Perfil perfil = perfil();
		boolean trocar = pedido.querTrocar();
		boolean avisarMotoristas = trocar && pedido.querAvisarMotoristas();
		boolean avisarCliente = trocar && pedido.querAvisarCliente();
		// RN-17: pedir uma opção sem permissão recusa o pedido inteiro, antes de gravar qualquer coisa.
		if ((pedido.querTrocar() || pedido.querAvisarMotoristas() || pedido.querAvisarCliente()) && !TROCAM.contains(perfil)) {
			throw new RecusaNaViagem(403, "Seu perfil não troca a escala.");
		}
		if (pedido.querConserto() && !ABREM_OS.contains(perfil)) {
			throw new RecusaNaViagem(403, "Seu perfil não abre OS.");
		}
		if ((pedido.pendenciaId() == null) == (pedido.aviso() == null)) {
			throw new RecusaNaViagem(422, "Informe o aviso.");
		}
		List<ViagemEscolhida> viagens = pedido.viagens() == null ? List.of() : pedido.viagens();
		if (trocar && (viagens.isEmpty() || viagens.stream().anyMatch(v -> v == null || v.substituto() == null))) {
			throw new RecusaNaViagem(422, "Escolha o substituto de cada viagem.");
		}

		return transacao.execute(s -> {
			UUID id;
			if (pedido.pendenciaId() != null) {
				id = pedido.pendenciaId();
				recusarEncerrado(avisos.aviso(id));
				if (pedido.quemCuida() != null) {
					avisos.trocarQuemCuida(id, pedido.quemCuida());
				}
			}
			else {
				id = avisos.avisar(pedido.aviso());
			}
			AvisosDeProblema.Aviso aviso = avisos.aviso(id);
			if (pedido.querConserto() && aviso.veiculoId() == null) {
				throw new RecusaNaViagem(422, "O conserto é só para aviso de ônibus.");
			}
			if (pedido.querConserto() && aviso.conserto() != null && aviso.conserto().emAndamento()) {
				throw new RecusaNaViagem(409, "Conserto já aberto: " + aviso.conserto().numero() + ".");
			}
			LeituraDoDia.Lido lido = dados.ler(hoje());
			Quadro q = lido.quadro();
			Campo campo = aviso.veiculoId() != null ? Campo.VEICULO : Campo.MOTORISTA;

			// As trocas da 015b, uma ação por substituto. Escala mudada: nada é gravado (RN-7).
			List<String> numeros = new ArrayList<>();
			// "o ônibus 1007" ou "Adriano Gomes" no histórico; "o 1007" ou "Adriano Gomes" na mensagem final.
			Set<String> paraOHistorico = new LinkedHashSet<>();
			Set<String> paraAMensagem = new LinkedHashSet<>();
			List<ViagemAfetada> trocadas = new ArrayList<>();
			if (trocar) {
				Map<UUID, List<ViagemEscolhida>> porSubstituto = new LinkedHashMap<>();
				viagens.forEach(v -> porSubstituto.computeIfAbsent(v.substituto(), k -> new ArrayList<>()).add(v));
				String motivo = "Aviso: " + aviso.minusculo();
				try {
					porSubstituto.forEach((sub, doSub) -> trocas.trocar(new TrocasNaEscala.Troca(
							doSub.stream()
								.map(v -> new TrocasNaEscala.ViagemDaTroca(v.id(), v.veiculoAtual(), v.motoristaAtual()))
								.toList(),
							campo == Campo.VEICULO ? sub : null, campo == Campo.MOTORISTA ? sub : null, motivo)));
				}
				catch (RecusaNaViagem r) {
					if (r.status() == 409 || r.status() == 422) {
						throw new RecusaNaViagem(409, ESCALA_MUDOU);
					}
					throw r;
				}
				Map<UUID, ViagensDaEmpresa.Resumo> resumos = new HashMap<>();
				lido.resumos().forEach(r -> resumos.put(r.id(), r));
				viagens.stream()
					.map(v -> q.viagem(v.id()).orElse(null))
					.filter(Objects::nonNull)
					.sorted((a, b) -> Integer.compare(a.inicio(), b.inicio()))
					.forEach(v -> {
						UUID sub = viagens.stream().filter(e -> e.id().equals(v.id())).findFirst().orElseThrow().substituto();
						String rotulo = rotulo(q, campo, sub);
						numeros.add(v.numero());
						paraOHistorico.add(campo == Campo.VEICULO ? (rotulo.startsWith("van ") ? "a " : "o ") + rotulo : rotulo);
						paraAMensagem.add(campo == Campo.VEICULO
								? (rotulo.startsWith("van ") ? "a " : "o ") + q.veiculo(sub).map(VeiculoDaFrota::prefixo).orElse("?")
								: rotulo);
						ViagensDaEmpresa.Resumo r = resumos.get(v.id());
						trocadas.add(afetada(q, v, r, new Substituto(sub, campo == Campo.VEICULO
								? q.veiculo(sub).map(VeiculoDaFrota::prefixo).orElse("?") : rotulo, rotulo, null), Map.of()));
					});
			}

			// O conserto da 024c, ligado ao aviso.
			OsAberta os = null;
			if (pedido.querConserto()) {
				String descricao = aviso.nomeDaCategoria()
						+ (aviso.observacao() == null ? "" : ": " + aviso.observacao());
				AberturaDeOs.OsAberta aberta = aberturaDeOs.abrir(new AberturaDeOs.NovaOs(aviso.veiculoId(), "corretiva",
						null, descricao, "outra", null, "aviso: " + aviso.minusculo(), aviso.impedeRodar(),
						pedido.oficina() == null || pedido.oficina().isBlank() ? "propria" : pedido.oficina(),
						pedido.oficinaNome(), null, null));
				os = new OsAberta(aberta.id(), aberta.numero());
			}

			// As mensagens aos motoristas: o envio da 015c, só das viagens trocadas.
			List<Mensagem> aosMotoristas = List.of();
			if (avisarMotoristas) {
				aosMotoristas = envio.marcarDasViagens(trocadas.stream().map(ViagemAfetada::id).collect(Collectors.toSet()))
					.map(e -> e.mensagem()
						.motoristas()
						.stream()
						.map(a -> new Mensagem(a.nome(), a.telefone(), cabecalho(e.mensagem().texto()) + "\n" + a.linha() + fim(e.mensagem()),
								a.whatsapp()))
						.toList())
					.orElse(List.of());
			}
			List<Mensagem> aoCliente = avisarCliente ? previaAoCliente(campo, trocadas) : List.of();

			// O histórico do aviso (RN-18), só com o que foi feito.
			List<String> partes = new ArrayList<>();
			if (trocar) {
				partes.add((numeros.size() == 1 ? "viagem " + numeros.getFirst() + " passou" : "viagens "
						+ CalculoDoEnvio.emLista(numeros) + " passaram") + " para "
						+ CalculoDoEnvio.emLista(List.copyOf(paraOHistorico)));
			}
			if (avisarMotoristas) {
				partes.add("motoristas avisados");
			}
			if (avisarCliente && !aoCliente.isEmpty()) {
				partes.add("cliente avisado");
			}
			if (os != null) {
				partes.add("conserto aberto: " + os.numero());
			}
			String mensagem = "Aviso registrado.";
			if (!partes.isEmpty()) {
				avisos.registrarSolucao(id, os == null ? null : os.id(), "Solução aplicada: " + String.join(" · ", partes));
				mensagem = mensagemFinal(numeros, paraAMensagem, avisarMotoristas, avisarCliente && !aoCliente.isEmpty(), os);
			}
			return new Aplicada(id, mensagem, os, aosMotoristas, aoCliente);
		});
	}

	/** "Feito: 3 viagens passaram para o 1007, motoristas e cliente avisados, conserto aberto (OS-0242)." */
	private static String mensagemFinal(List<String> numeros, Set<String> rotulos, boolean motoristas,
			boolean cliente, OsAberta os) {
		List<String> feito = new ArrayList<>();
		if (!numeros.isEmpty()) {
			feito.add(numeros.size() == 1 ? "1 viagem passou para " + CalculoDoEnvio.emLista(List.copyOf(rotulos))
					: numeros.size() + " viagens passaram para " + CalculoDoEnvio.emLista(List.copyOf(rotulos)));
		}
		if (motoristas && cliente) {
			feito.add("motoristas e cliente avisados");
		}
		else if (motoristas) {
			feito.add("motoristas avisados");
		}
		else if (cliente) {
			feito.add("cliente avisado");
		}
		if (os != null) {
			feito.add("conserto aberto (" + os.numero() + ")");
		}
		return "Feito: " + String.join(", ", feito) + ".";
	}

	// --- as prévias (RN-5) ---

	/**
	 * A prévia de cada motorista pela conta da 015c: as trocas ainda não feitas entram como alterações
	 * pendentes das viagens afetadas, junto com as que já estão pendentes nelas.
	 */
	private List<Mensagem> previaAosMotoristas(LeituraDoDia.Lido lido, Campo campo, List<ViagemDoDia> afetadas,
			Map<UUID, Substituto> porViagem) {
		Set<UUID> ids = afetadas.stream().map(ViagemDoDia::id).collect(Collectors.toSet());
		List<LeituraDoDia.Alteracao> alteracoes = new ArrayList<>(lido.alteracoes());
		Set<UUID> corte = new LinkedHashSet<>();
		lido.alteracoes()
			.stream()
			.filter(a -> a.pendente() && ids.contains(a.viagemId()) && !CalculoDoEnvio.AFASTAMENTO.equals(a.tipo()))
			.forEach(a -> corte.add(a.id()));
		long ordem = alteracoes.stream().mapToLong(LeituraDoDia.Alteracao::ordem).max().orElse(0);
		UUID acao = UUID.randomUUID();
		for (ViagemDoDia v : afetadas) {
			Substituto s = porViagem.get(v.id());
			UUID id = UUID.randomUUID();
			boolean doVeiculo = campo == Campo.VEICULO;
			alteracoes.add(new LeituraDoDia.Alteracao(id, acao, doVeiculo ? "veiculo" : "motorista", v.id(),
					doVeiculo ? v.veiculoId() : v.motoristaId(), doVeiculo ? v.veiculo() : v.motorista(), s.id(),
					s.rotulo(), false, false, ++ordem));
			corte.add(id);
		}
		Map<UUID, String> tipos = new HashMap<>();
		lido.quadro().frota().forEach(v -> tipos.put(v.id(), v.tipo()));
		// A conta da 015c compara com o valor atual da viagem: aqui, o que ela terá depois da troca.
		List<ViagensDaEmpresa.Resumo> depois = lido.resumos()
			.stream()
			.map(r -> porViagem.containsKey(r.id()) ? comSubstituto(r, campo, porViagem.get(r.id())) : r)
			.toList();
		CalculoDoEnvio.Mudancas mudancas = CalculoDoEnvio.calcular(alteracoes, depois, tipos, corte);
		CalculoDoEnvio.Mensagem m = envio.mensagem(mudancas, lido.quadro().dia());
		String cabecalho = cabecalho(m.texto());
		return m.motoristas()
			.stream()
			.map(a -> new Mensagem(a.nome(), a.telefone(), cabecalho + "\n" + a.linha() + fim(m), a.whatsapp()))
			.toList();
	}

	/**
	 * A prévia para o contato do cliente de cada contrato afetado (RN-5, item 3; texto [HIPÓTESE], do cenário
	 * A do design): "Olá, Sílvia. As viagens de hoje da linha 302 (14:10, 15:05 e 23:53) vão com o ônibus
	 * 1007." ou "Olá, Diego. A viagem das 07:05 da linha 401 sai no horário, com o motorista Adriano Gomes."
	 */
	private List<Mensagem> previaAoCliente(Campo campo, List<ViagemAfetada> viagens) {
		Map<String, List<ViagemAfetada>> porContrato = new LinkedHashMap<>();
		viagens.stream()
			.filter(v -> v.contrato() != null && v.substituto() != null)
			.forEach(v -> porContrato.computeIfAbsent(v.contrato(), k -> new ArrayList<>()).add(v));
		Map<String, ContratosDaEmpresa.Resumo> contratosPorNumero = contratos.listar()
			.stream()
			.collect(Collectors.toMap(ContratosDaEmpresa.Resumo::numero, c -> c, (a, b) -> a));
		List<Mensagem> mensagens = new ArrayList<>();
		porContrato.forEach((numero, doContrato) -> {
			ContratosDaEmpresa.Resumo resumo = contratosPorNumero.get(numero);
			if (resumo == null) {
				return;
			}
			ContratosDaEmpresa.Cliente cliente = contratos.buscar(resumo.id())
				.map(ContratosDaEmpresa.Contrato::cliente)
				.orElse(null);
			if (cliente == null || cliente.contatoNome() == null || cliente.contatoNome().isBlank()) {
				return;
			}
			String primeiroNome = cliente.contatoNome().strip().split("\\s+")[0];
			Map<String, List<ViagemAfetada>> grupos = new LinkedHashMap<>();
			doContrato.forEach(v -> grupos.computeIfAbsent(v.linha() + "|" + v.substituto().nome(), k -> new ArrayList<>())
				.add(v));
			StringBuilder texto = new StringBuilder("Olá, ").append(primeiroNome).append('.');
			grupos.values().forEach(g -> texto.append(' ').append(fraseDoCliente(campo, g)));
			String telefone = cliente.contatoTelefone() == null ? null : cliente.contatoTelefone().replaceAll("\\D", "");
			mensagens.add(new Mensagem(cliente.contatoNome() + ", " + cliente.nome(),
					CalculoDoEnvio.formatarTelefone(telefone), texto.toString(),
					CalculoDoEnvio.whatsapp(telefone, texto.toString())));
		});
		return mensagens;
	}

	private static String fraseDoCliente(Campo campo, List<ViagemAfetada> g) {
		ViagemAfetada primeira = g.getFirst();
		String com = campo == Campo.VEICULO ? nomeDoVeiculo(primeira) : "o motorista " + primeira.substituto().nome();
		if (g.size() == 1) {
			return "A viagem das " + primeira.saida() + " da linha " + primeira.linha()
					+ (campo == Campo.VEICULO ? " vai com " + com + "." : " sai no horário, com " + com + ".");
		}
		String horarios = CalculoDoEnvio.emLista(g.stream().map(ViagemAfetada::saida).toList());
		return "As viagens de hoje da linha " + primeira.linha() + " (" + horarios + ")"
				+ (campo == Campo.VEICULO ? " vão com " + com + "." : " saem no horário, com " + com + ".");
	}

	/** "o ônibus 1007" pelo rótulo guardado no substituto ("ônibus 1007"). */
	private static String nomeDoVeiculo(ViagemAfetada v) {
		String nome = v.substituto().nome();
		return (nome.startsWith("van ") ? "a " : "o ") + nome;
	}

	// --- apoio ---

	private static List<Candidato> candidatos(Quadro q, Campo campo, List<ViagemDoDia> viagens) {
		return campo == Campo.VEICULO ? CalculoDosCandidatos.veiculos(q, viagens)
				: CalculoDosCandidatos.motoristas(q, viagens);
	}

	/** O motivo da 015b: "46 lugares, 2023. Atende ao contrato e está livre nos 3 horários." */
	private static String motivo(Quadro q, Campo campo, Candidato c, List<ViagemDoDia> viagens) {
		String livre = viagens.size() == 1 ? "livre no horário" : "livre nos " + viagens.size() + " horários";
		if (campo == Campo.VEICULO) {
			VeiculoDaFrota v = q.veiculo(c.id()).orElseThrow();
			return v.lugares() + " lugares, " + v.ano() + ". Atende ao contrato e está " + livre + ".";
		}
		return (c.reserva() ? "Folguista: pode dirigir e está livre o dia todo."
				: "Pode dirigir e está " + livre + ".");
	}

	/** A viagem como fica depois da troca, para a prévia da 015c. */
	static ViagensDaEmpresa.Resumo comSubstituto(ViagensDaEmpresa.Resumo r, Campo campo, Substituto s) {
		boolean doVeiculo = campo == Campo.VEICULO;
		return new ViagensDaEmpresa.Resumo(r.id(), r.numero(), r.codigo(), r.data(), r.saidaPrevista(),
				r.chegadaPrevista(), r.saidaReal(), r.contratoId(), r.contrato(), r.clienteId(), r.cliente(), r.linhaId(),
				r.linha(), r.turno(), r.sentido(), r.tipo(), doVeiculo ? s.id() : r.veiculoId(),
				doVeiculo ? s.rotulo() : r.veiculo(), doVeiculo ? r.motoristaId() : s.id(),
				doVeiculo ? r.motorista() : s.rotulo(), r.passageirosEmbarcados(), r.passageirosPrevistos(), r.status(),
				r.atrasoMin(), r.acimaDaTolerancia(), r.motivo(), r.nova());
	}

	/** "o ônibus 1007" ou "o motorista Adriano Gomes". */
	private static String nome(Quadro q, Campo campo, Candidato c) {
		if (campo == Campo.MOTORISTA) {
			return "o motorista " + c.rotulo();
		}
		VeiculoDaFrota v = q.veiculo(c.id()).orElseThrow();
		return ("van".equals(v.tipo()) ? "a " : "o ") + CalculoDosCandidatos.nomeDoTipo(v.tipo()) + " " + v.prefixo();
	}

	/** O rótulo do substituto como nas prévias: "ônibus 1007" ou o nome do motorista. */
	private static String rotulo(Quadro q, Campo campo, UUID id) {
		if (campo == Campo.VEICULO) {
			return q.veiculo(id).map(v -> CalculoDosCandidatos.nomeDoTipo(v.tipo()) + " " + v.prefixo()).orElse("?");
		}
		return q.motorista(id).map(CalculoDosCandidatos.MotoristaDaEmpresa::nome).orElse("?");
	}

	/** "em diagnóstico", "aguardando peça" (024), no meio da frase. */
	static String nomeDoStatusDaOs(String status) {
		return switch (status == null ? "" : status) {
			case "aberta" -> "aberta";
			case "em_diagnostico" -> "em diagnóstico";
			case "aguardando_peca" -> "aguardando peça";
			case "em_execucao" -> "em execução";
			case "concluida" -> "concluída";
			case "cancelada" -> "cancelada";
			default -> status;
		};
	}

	private static boolean exigeAr(Quadro q, ViagemDoDia v) {
		CalculoDosCandidatos.Exigencia e = v.contratoId() == null ? null : q.exigencias().get(v.contratoId());
		return e != null && e.ar();
	}

	/** O rodapé "Dúvidas: …" da 015c numa linha própria, ou nada sem telefone da empresa (035, RN-5). */
	private static String fim(CalculoDoEnvio.Mensagem m) {
		return m.rodape() == null ? "" : "\n" + m.rodape();
	}

	/** A primeira linha da mensagem da 015c (o cabeçalho com a empresa e o dia). */
	private static String cabecalho(String texto) {
		int fim = texto.indexOf('\n');
		return fim < 0 ? texto : texto.substring(0, fim);
	}

	private static Alvo alvo(AvisosDeProblema.Aviso a) {
		return new Alvo(a.categoria(), a.veiculoId(), a.motoristaId(), a.impedeRodar(), a.alvo(), a.conserto());
	}

	private static void recusarEncerrado(AvisosDeProblema.Aviso a) {
		if ("resolvida".equals(a.status())) {
			throw new RecusaNaViagem(409, "Este aviso já foi resolvido.");
		}
		if ("cancelada".equals(a.status())) {
			throw new RecusaNaViagem(409, "Este aviso já foi cancelado.");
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
