package br.com.movia.escala.internal;

import java.text.Collator;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import br.com.movia.escala.TrocasNaEscala;
import br.com.movia.escala.TrocasNaEscala.Candidato;
import br.com.movia.escala.TrocasNaEscala.Grupo;
import br.com.movia.escala.internal.CalculoDosConflitos.Conflito;

/**
 * Quem pode substituir quem na escala de um dia (015b): a lista de candidatos (RN-2 a RN-5), a sugestão de
 * cada conflito (RN-6) e "Livres agora" (RN-12). Sem banco: recebe o quadro do dia pronto.
 */
final class CalculoDosCandidatos {

	private static final int DIA_INTEIRO = 24 * 60;
	private static final Collator NOMES = Collator.getInstance(Locale.forLanguageTag("pt-BR"));

	private CalculoDosCandidatos() {
	}

	/**
	 * Uma viagem do dia.
	 * @param saida "HH:mm" previsto; {@code chegada} pode passar da meia-noite ou ser nula
	 */
	record ViagemDoDia(UUID id, String numero, String saida, String chegada, String status, String tipo,
			UUID veiculoId, String veiculo, UUID motoristaId, String motorista, UUID contratoId,
			Integer passageirosPrevistos) {

		boolean ativa() {
			return programada() || emAndamento();
		}

		boolean programada() {
			return "programada".equals(status);
		}

		boolean emAndamento() {
			return "em_andamento".equals(status);
		}

		boolean extra() {
			return "extra".equals(tipo);
		}

		int inicio() {
			return saida == null ? 0 : CalculoDosConflitos.minutos(saida);
		}

		int fim() {
			if (chegada == null) {
				return inicio();
			}
			int fim = CalculoDosConflitos.minutos(chegada);
			return fim < inicio() ? fim + DIA_INTEIRO : fim;
		}

		boolean cruza(ViagemDoDia outra) {
			return saida != null && outra.saida != null && inicio() < outra.fim() && outra.inicio() < fim();
		}

		/** "037 (18:05–18:30)". */
		String intervalo() {
			return numero + " (" + saida + (chegada == null ? "" : "–" + chegada) + ")";
		}

	}

	/** Um veículo da empresa, ativo ou não. @param tipo {@code onibus}, {@code micro} ou {@code van} */
	record VeiculoDaFrota(UUID id, String prefixo, String tipo, int lugares, int ano, boolean ar, boolean ativo) {
	}

	record MotoristaDaEmpresa(UUID id, String nome, boolean ativo) {
	}

	/**
	 * As exigências do contrato (014a) que valem para o veículo (RN-4).
	 * @param tipo "onibus", "micro ou van"; nulo ou vazio = qualquer tipo
	 */
	record Exigencia(Integer idadeMaxima, String tipo, boolean ar) {
	}

	/**
	 * Tudo o que o cálculo precisa, já lido do banco na empresa do contexto.
	 * @param veiculosIndisponiveis veículo → rótulo ("Na oficina", "Parado (documento)")
	 * @param ausencias motorista → texto ("Folga", "Férias até 20/10/2026")
	 * @param exigencias contrato → exigências
	 * @param rotulosDosMotoristas motorista que não pode dirigir por outro motivo que o documento → o rótulo
	 *        ("Não vai dirigir (faltou)", 016b RN-12); sem rótulo, "Não pode dirigir"
	 */
	record Quadro(LocalDate dia, List<ViagemDoDia> viagens, List<VeiculoDaFrota> frota,
			Map<UUID, String> veiculosIndisponiveis, List<MotoristaDaEmpresa> motoristas, Set<UUID> naoPodemDirigir,
			Map<UUID, String> ausencias, Map<UUID, Exigencia> exigencias, Map<UUID, String> rotulosDosMotoristas) {

		/** Quadro sem motoristas indisponíveis por problema avisado (015a e 015b). */
		Quadro(LocalDate dia, List<ViagemDoDia> viagens, List<VeiculoDaFrota> frota,
				Map<UUID, String> veiculosIndisponiveis, List<MotoristaDaEmpresa> motoristas, Set<UUID> naoPodemDirigir,
				Map<UUID, String> ausencias, Map<UUID, Exigencia> exigencias) {
			this(dia, viagens, frota, veiculosIndisponiveis, motoristas, naoPodemDirigir, ausencias, exigencias, Map.of());
		}

		/** Por que o motorista não pode dirigir; nulo quando pode. */
		String naoPodeDirigir(UUID motorista) {
			return naoPodemDirigir.contains(motorista)
					? rotulosDosMotoristas.getOrDefault(motorista, "Não pode dirigir") : null;
		}

		Optional<ViagemDoDia> viagem(UUID id) {
			return viagens.stream().filter(v -> v.id().equals(id)).findFirst();
		}

		Optional<VeiculoDaFrota> veiculo(UUID id) {
			return frota.stream().filter(v -> v.id().equals(id)).findFirst();
		}

		Optional<MotoristaDaEmpresa> motorista(UUID id) {
			return motoristas.stream().filter(m -> m.id().equals(id)).findFirst();
		}

		/** As viagens programadas ou em andamento de quem ({@code de} dá o id do veículo ou do motorista). */
		List<ViagemDoDia> ativasDe(UUID quem, Function<ViagemDoDia, UUID> de) {
			return viagens.stream()
				.filter(ViagemDoDia::ativa)
				.filter(v -> quem.equals(de.apply(v)))
				.sorted(Comparator.comparingInt(ViagemDoDia::inicio))
				.toList();
		}

	}

	// --- candidatos (RN-2 a RN-5) ---

	/** Os veículos ativos, menos os que já estão nas viagens, em ordem (RN-5). */
	static List<Candidato> veiculos(Quadro q, List<ViagemDoDia> alvo) {
		Set<UUID> atuais = alvo.stream().map(ViagemDoDia::veiculoId).filter(Objects::nonNull).collect(Collectors.toSet());
		String tipoAtual = alvo.stream()
			.map(ViagemDoDia::veiculoId)
			.filter(Objects::nonNull)
			.findFirst()
			.flatMap(q::veiculo)
			.map(VeiculoDaFrota::tipo)
			.orElse(null);
		int previstos = alvo.stream()
			.map(ViagemDoDia::passageirosPrevistos)
			.filter(Objects::nonNull)
			.mapToInt(Integer::intValue)
			.max()
			.orElse(0);

		List<Avaliado<VeiculoDaFrota>> avaliados = new ArrayList<>();
		for (VeiculoDaFrota v : q.frota()) {
			if (!v.ativo() || atuais.contains(v.id())) {
				continue;
			}
			List<ViagemDoDia> doVeiculo = q.ativasDe(v.id(), ViagemDoDia::veiculoId);
			boolean reserva = doVeiculo.isEmpty();
			String naoPode = q.veiculosIndisponiveis().get(v.id());
			if (naoPode == null) {
				naoPode = ocupado(doVeiculo, alvo).orElse(null);
			}
			List<String> naoAtende = naoPode != null ? List.of() : exigencias(q, v, alvo, previstos);
			String descricao = v.lugares() + " lugares · " + v.ano()
					+ (naoPode != null ? "" : " · " + livre(doVeiculo, alvo));
			Grupo grupo = naoPode != null ? Grupo.NAO_PODE : naoAtende.isEmpty() ? Grupo.APTO : Grupo.NAO_ATENDE;
			String motivo = naoPode != null ? naoPode : naoAtende.isEmpty() ? null : String.join("; ", naoAtende);
			avaliados.add(new Avaliado<>(v, v.id(), v.prefixo(), v.tipo(), grupo, descricao, motivo, reserva));
		}
		Comparator<Avaliado<VeiculoDaFrota>> ordem = Comparator
			.comparing((Avaliado<VeiculoDaFrota> a) -> !a.reserva())
			.thenComparing(a -> !Objects.equals(a.item().tipo(), tipoAtual))
			.thenComparingInt(a -> a.item().lugares())
			.thenComparing(a -> a.item().prefixo());
		Comparator<Avaliado<VeiculoDaFrota>> naoPodem = Comparator.comparing(a -> a.item().prefixo());
		return ordenar(avaliados, ordem, naoPodem);
	}

	/** Os motoristas ativos, menos os que já estão nas viagens, em ordem (RN-5). */
	static List<Candidato> motoristas(Quadro q, List<ViagemDoDia> alvo) {
		Set<UUID> atuais = alvo.stream()
			.map(ViagemDoDia::motoristaId)
			.filter(Objects::nonNull)
			.collect(Collectors.toSet());
		List<Avaliado<MotoristaDaEmpresa>> avaliados = new ArrayList<>();
		for (MotoristaDaEmpresa m : q.motoristas()) {
			if (!m.ativo() || atuais.contains(m.id())) {
				continue;
			}
			List<ViagemDoDia> doMotorista = q.ativasDe(m.id(), ViagemDoDia::motoristaId);
			boolean reserva = doMotorista.isEmpty();
			String naoPode = q.naoPodeDirigir(m.id()) != null ? q.naoPodeDirigir(m.id()) : q.ausencias().get(m.id());
			if (naoPode == null) {
				naoPode = ocupado(doMotorista, alvo).orElse(null);
			}
			String descricao = naoPode != null ? "motorista" : "pode dirigir · " + livre(doMotorista, alvo);
			avaliados.add(new Avaliado<>(m, m.id(), m.nome(), null, naoPode != null ? Grupo.NAO_PODE : Grupo.APTO,
					descricao, naoPode, reserva));
		}
		Comparator<Avaliado<MotoristaDaEmpresa>> porNome = (a, b) -> NOMES.compare(a.item().nome(), b.item().nome());
		Comparator<Avaliado<MotoristaDaEmpresa>> ordem = Comparator
			.comparing((Avaliado<MotoristaDaEmpresa> a) -> !a.reserva())
			.thenComparing(porNome);
		return ordenar(avaliados, ordem, porNome);
	}

	private record Avaliado<T>(T item, UUID id, String rotulo, String tipo, Grupo grupo, String descricao,
			String motivo, boolean reserva) {
	}

	private static <T> List<Candidato> ordenar(List<Avaliado<T>> avaliados, Comparator<Avaliado<T>> ordem,
			Comparator<Avaliado<T>> ordemDosQueNaoPodem) {
		List<Avaliado<T>> emOrdem = Stream
			.of(avaliados.stream().filter(a -> a.grupo() == Grupo.APTO).sorted(ordem),
					avaliados.stream().filter(a -> a.grupo() == Grupo.NAO_ATENDE).sorted(ordem),
					avaliados.stream().filter(a -> a.grupo() == Grupo.NAO_PODE).sorted(ordemDosQueNaoPodem))
			.flatMap(Function.identity())
			.toList();
		List<Candidato> candidatos = new ArrayList<>();
		boolean sugerido = false;
		for (Avaliado<T> a : emOrdem) {
			boolean este = !sugerido && a.grupo() == Grupo.APTO;
			sugerido |= este;
			candidatos.add(new Candidato(a.id(), a.rotulo(), a.tipo(), a.grupo(), a.descricao(), a.motivo(), este,
					a.reserva()));
		}
		return List.copyOf(candidatos);
	}

	/** RN-3: "Ocupado: viagem 037 (18:05–18:30)", a primeira que cruza alguma das viagens. */
	private static Optional<String> ocupado(List<ViagemDoDia> doCandidato, List<ViagemDoDia> alvo) {
		Set<UUID> ids = alvo.stream().map(ViagemDoDia::id).collect(Collectors.toSet());
		return doCandidato.stream()
			.filter(v -> !ids.contains(v.id()))
			.filter(v -> alvo.stream().anyMatch(v::cruza))
			.findFirst()
			.map(v -> "Ocupado: viagem " + v.intervalo());
	}

	/** RN-4, na ordem tipo, ar-condicionado, lugares e idade [HIPÓTESE nos textos]. */
	private static List<String> exigencias(Quadro q, VeiculoDaFrota v, List<ViagemDoDia> alvo, int previstos) {
		Set<String> motivos = new java.util.LinkedHashSet<>();
		List<Exigencia> doContrato = alvo.stream()
			.map(ViagemDoDia::contratoId)
			.filter(Objects::nonNull)
			.distinct()
			.map(q.exigencias()::get)
			.filter(Objects::nonNull)
			.toList();
		for (Exigencia e : doContrato) {
			if (!tipoAtende(v.tipo(), e.tipo())) {
				motivos.add("tipo não atende (" + e.tipo().strip().replace("onibus", "ônibus") + ")");
			}
		}
		for (Exigencia e : doContrato) {
			if (e.ar() && !v.ar()) {
				motivos.add("sem ar-condicionado (exigido pelo contrato)");
			}
		}
		if (previstos > 0 && v.lugares() < previstos) {
			motivos.add(v.lugares() + " lugares para " + previstos + " previstos");
		}
		for (Exigencia e : doContrato) {
			int idade = q.dia().getYear() - v.ano();
			if (e.idadeMaxima() != null && idade > e.idadeMaxima()) {
				motivos.add(idade + " anos de uso (o contrato aceita até " + e.idadeMaxima() + ")");
			}
		}
		return List.copyOf(motivos);
	}

	/** "onibus" na exigência "micro ou van"? Sem exigência, qualquer tipo serve (RN-4). */
	static boolean tipoAtende(String tipo, String exigido) {
		if (exigido == null || exigido.isBlank()) {
			return true;
		}
		String normalizado = exigido.toLowerCase(Locale.ROOT).replace("ô", "o");
		return Stream.of(normalizado.split("\\s+ou\\s+|,|/"))
			.map(String::strip)
			.anyMatch(t -> t.equals(tipo));
	}

	/**
	 * "livre o dia todo" (sem viagem ativa no dia); com uma viagem pedida, a janela livre em volta dela
	 * ("livre das 14:50 às 17:40", "livre até as 14:10", "livre a partir das 22:00"); com várias, "livre
	 * nos 3 horários".
	 */
	private static String livre(List<ViagemDoDia> doCandidato, List<ViagemDoDia> alvo) {
		if (doCandidato.isEmpty()) {
			return "livre o dia todo";
		}
		if (alvo.size() != 1) {
			return "livre nos " + alvo.size() + " horários";
		}
		ViagemDoDia v = alvo.getFirst();
		Integer antes = doCandidato.stream()
			.map(ViagemDoDia::fim)
			.filter(f -> f <= v.inicio())
			.max(Integer::compare)
			.orElse(null);
		Integer depois = doCandidato.stream()
			.map(ViagemDoDia::inicio)
			.filter(i -> i >= v.fim())
			.min(Integer::compare)
			.orElse(null);
		if (antes != null && depois != null) {
			return "livre das " + hora(antes) + " às " + hora(depois);
		}
		if (depois != null) {
			return "livre até as " + hora(depois);
		}
		return antes != null ? "livre a partir das " + hora(antes) : "livre no horário";
	}

	static String hora(int minutos) {
		int m = Math.floorMod(minutos, DIA_INTEIRO);
		return String.format("%02d:%02d", m / 60, m % 60);
	}

	// --- sugestão por conflito (RN-6) ---

	/**
	 * A sugestão de um conflito.
	 * @param viagens as viagens que a sugestão troca (só as programadas)
	 * @param veiculo o veículo sugerido, ou nulo quando a troca não mexe no veículo
	 * @param texto "Trocar pelo ônibus 1007: …" ou, sem candidato, "Nenhum veículo atende a todas as regras.
	 *        Use 'Trocar' para escolher."
	 * @param botao "Aplicar sugestão nas 3 viagens"; nulo sem candidato
	 * @param motivo o rótulo do conflito no histórico ("Escala: veículo indisponível")
	 * @param selo o selo do sugerido em "Livres agora" ("Sugerido: substitui o 1009")
	 */
	record Sugestao(String conflito, String tipoDoConflito, List<ViagemDoDia> viagens, Candidato veiculo,
			Candidato motorista, String texto, String botao, String motivo, String selo) {

		boolean aplicavel() {
			return botao != null;
		}

	}

	/**
	 * Uma sugestão por conflito que tenha viagem programada para trocar, na ordem dos conflitos (a saída da
	 * primeira viagem); quem é sugerido num conflito não é sugerido em outro.
	 */
	static Map<String, Sugestao> sugestoes(Quadro q, List<Conflito> conflitos) {
		Map<String, Sugestao> sugestoes = new LinkedHashMap<>();
		Set<UUID> usados = new HashSet<>();
		for (Conflito c : conflitos) {
			List<ViagemDoDia> doConflito = c.viagens()
				.stream()
				.map(v -> q.viagem(v.id()).orElse(null))
				.filter(Objects::nonNull)
				.toList();
			Sugestao s = switch (c.tipo()) {
				case VEICULO_INDISPONIVEL -> doVeiculo(q, c, doConflito, usados);
				case MOTORISTA_NAO_PODE_DIRIGIR -> doMotorista(q, c, doConflito, usados);
				case MOTORISTA_AUSENTE -> doAusente(q, c, doConflito, usados);
				case SOBREPOSICAO -> daSobreposicao(q, c, doConflito, usados);
			};
			if (s != null) {
				sugestoes.put(c.id(), s);
				Stream.of(s.veiculo(), s.motorista()).filter(Objects::nonNull).forEach(e -> usados.add(e.id()));
			}
		}
		return sugestoes;
	}

	private static Sugestao doVeiculo(Quadro q, Conflito c, List<ViagemDoDia> doConflito, Set<UUID> usados) {
		List<ViagemDoDia> alvo = doConflito.stream().filter(ViagemDoDia::programada).toList();
		if (alvo.isEmpty()) {
			return null;
		}
		Candidato escolhido = primeiroApto(veiculos(q, alvo), usados);
		if (escolhido == null) {
			return semCandidato(c, alvo, "Nenhum veículo atende a todas as regras.");
		}
		VeiculoDaFrota v = q.veiculo(escolhido.id()).orElseThrow();
		String texto = "Trocar pelo " + nomeDoTipo(v.tipo()) + " " + v.prefixo() + ": " + v.lugares() + " lugares, "
				+ v.ano() + ". Atende ao contrato e está "
				+ (alvo.size() == 1 ? "livre no horário." : "livre nos " + alvo.size() + " horários.");
		String atual = alvo.getFirst().veiculo();
		return new Sugestao(c.id(), c.tipo().name(), alvo, escolhido, null, texto, botao(alvo),
				TrocasNaEscala.MOTIVO_VEICULO_INDISPONIVEL, "Sugerido: substitui o " + atual);
	}

	private static Sugestao doMotorista(Quadro q, Conflito c, List<ViagemDoDia> doConflito, Set<UUID> usados) {
		List<ViagemDoDia> alvo = doConflito.stream().filter(ViagemDoDia::programada).toList();
		if (alvo.isEmpty()) {
			return null;
		}
		Candidato escolhido = primeiroApto(motoristas(q, alvo), usados);
		if (escolhido == null) {
			return semCandidato(c, alvo, "Nenhum motorista atende a todas as regras.");
		}
		String quando = alvo.size() == 1 ? "Às " + alvo.getFirst().saida() : "Nas " + alvo.size() + " viagens";
		String livre = escolhido.reserva() ? "livre o dia todo"
				: alvo.size() == 1 ? "livre no horário" : "livre nos " + alvo.size() + " horários";
		String texto = quando + ", escalar " + escolhido.rotulo() + ": pode dirigir e está " + livre + ".";
		return new Sugestao(c.id(), c.tipo().name(), alvo, null, escolhido, texto, botao(alvo),
				TrocasNaEscala.MOTIVO_MOTORISTA_NAO_PODE_DIRIGIR,
				"Sugerido: substitui " + alvo.getFirst().motorista());
	}

	/**
	 * O motorista ausente escalado (034, RN-11): troca o motorista em todas as viagens programadas do
	 * conflito por um apto em todas elas. "Nas viagens 015 (07:05) e 036 (18:05), escalar Anderson Rodrigues:
	 * pode dirigir e está livre nos 2 horários."; com uma viagem, "Às 07:05, escalar …: pode dirigir e está
	 * livre o dia todo." (ou "livre no horário", quando ele tem outras viagens no dia).
	 */
	private static Sugestao doAusente(Quadro q, Conflito c, List<ViagemDoDia> doConflito, Set<UUID> usados) {
		List<ViagemDoDia> alvo = doConflito.stream().filter(ViagemDoDia::programada).toList();
		if (alvo.isEmpty()) {
			return null;
		}
		Candidato escolhido = primeiroApto(motoristas(q, alvo), usados);
		if (escolhido == null) {
			return semCandidato(c, alvo, "Nenhum motorista atende a todas as regras.");
		}
		String texto;
		if (alvo.size() == 1) {
			texto = "Às " + alvo.getFirst().saida() + ", escalar " + escolhido.rotulo() + ": pode dirigir e está "
					+ (escolhido.reserva() ? "livre o dia todo." : "livre no horário.");
		}
		else {
			List<String> viagens = alvo.stream().map(v -> v.numero() + " (" + v.saida() + ")").toList();
			texto = "Nas viagens " + String.join(", ", viagens.subList(0, viagens.size() - 1)) + " e "
					+ viagens.getLast() + ", escalar " + escolhido.rotulo() + ": pode dirigir e está livre nos "
					+ alvo.size() + " horários.";
		}
		return new Sugestao(c.id(), c.tipo().name(), alvo, null, escolhido, texto, botao(alvo),
				TrocasNaEscala.MOTIVO_MOTORISTA_AUSENTE, "Sugerido: substitui " + alvo.getFirst().motorista());
	}

	/** Troca na extra; com as duas regulares, na que sai depois. Troca o que as duas têm em comum. */
	private static Sugestao daSobreposicao(Quadro q, Conflito c, List<ViagemDoDia> doConflito, Set<UUID> usados) {
		if (doConflito.size() != 2) {
			return null;
		}
		ViagemDoDia a = doConflito.get(0);
		ViagemDoDia b = doConflito.get(1);
		ViagemDoDia escolhida = a.extra() && !b.extra() ? a : b;
		ViagemDoDia outra = escolhida == a ? b : a;
		if (!escolhida.programada()) {
			if (!outra.programada()) {
				return null;
			}
			ViagemDoDia troca = escolhida;
			escolhida = outra;
			outra = troca;
		}
		boolean mesmoVeiculo = escolhida.veiculoId() != null && escolhida.veiculoId().equals(outra.veiculoId());
		boolean mesmoMotorista = escolhida.motoristaId() != null
				&& escolhida.motoristaId().equals(outra.motoristaId());
		List<ViagemDoDia> alvo = List.of(escolhida);
		Candidato veiculo = mesmoVeiculo ? primeiroApto(veiculos(q, alvo), usados) : null;
		Candidato motorista = mesmoMotorista ? primeiroApto(motoristas(q, alvo), usados) : null;
		if (mesmoVeiculo && veiculo == null || mesmoMotorista && motorista == null) {
			String quem = mesmoVeiculo && veiculo == null && mesmoMotorista && motorista == null
					? "Nenhum veículo nem motorista atende" : mesmoVeiculo && veiculo == null ? "Nenhum veículo atende"
							: "Nenhum motorista atende";
			return semCandidato(c, alvo, quem + " a todas as regras.");
		}
		String viagem = (escolhida.extra() ? "a extra " : "a viagem ") + escolhida.numero();
		List<String> com = new ArrayList<>();
		if (veiculo != null) {
			VeiculoDaFrota v = q.veiculo(veiculo.id()).orElseThrow();
			com.add(("van".equals(v.tipo()) ? "a " : "o ") + nomeDoTipo(v.tipo()) + " " + v.prefixo());
		}
		if (motorista != null) {
			com.add((motorista.reserva() ? "o folguista " : "") + motorista.rotulo());
		}
		String texto = "Fazer " + viagem + " com " + String.join(" e ", com) + ".";
		return new Sugestao(c.id(), c.tipo().name(), alvo, veiculo, motorista, texto, botao(alvo),
				TrocasNaEscala.MOTIVO_SOBREPOSICAO, "Sugerido: faz " + viagem);
	}

	private static Sugestao semCandidato(Conflito c, List<ViagemDoDia> alvo, String frase) {
		return new Sugestao(c.id(), c.tipo().name(), alvo, null, null, frase + " Use 'Trocar' para escolher.", null,
				null, null);
	}

	private static Candidato primeiroApto(List<Candidato> candidatos, Set<UUID> usados) {
		return candidatos.stream()
			.filter(c -> c.grupo() == Grupo.APTO)
			.filter(c -> !usados.contains(c.id()))
			.findFirst()
			.orElse(null);
	}

	private static String botao(List<ViagemDoDia> alvo) {
		return alvo.size() == 1 ? "Aplicar sugestão" : "Aplicar sugestão nas " + alvo.size() + " viagens";
	}

	/** "ônibus", "micro", "van" no meio da frase. */
	static String nomeDoTipo(String tipo) {
		return CalculoDosConflitos.nomeDoTipo(tipo).toLowerCase(Locale.ROOT);
	}

	// --- Livres agora (RN-12) ---

	/** Onde o livre fica na lista: livre o dia todo, entre viagens (recolhido) ou não pode (por último). */
	enum Quando {
		DIA_TODO, ENTRE_VIAGENS, NAO_PODE
	}

	/**
	 * @param texto "livre o dia todo", "próxima viagem às 07:25", "sem mais viagens hoje"; no que não pode,
	 *        o motivo ("Na oficina", "Não pode dirigir")
	 * @param sugerido o selo "Sugerido: substitui o 1009", ou nulo
	 */
	record Livre(UUID id, String rotulo, Quando quando, String texto, String sugerido) {
	}

	/**
	 * Os veículos ativos sem viagem em andamento agora: primeiro os livres o dia todo, depois os entre
	 * viagens (pelo prefixo) e, por último, os que não podem (pelo motivo e pelo prefixo).
	 */
	static List<Livre> veiculosLivresAgora(Quadro q, int agora, Map<UUID, String> selos) {
		List<Livre> livres = new ArrayList<>();
		for (VeiculoDaFrota v : q.frota()) {
			if (!v.ativo()) {
				continue;
			}
			List<ViagemDoDia> doVeiculo = q.ativasDe(v.id(), ViagemDoDia::veiculoId);
			if (doVeiculo.stream().anyMatch(ViagemDoDia::emAndamento)) {
				continue;
			}
			String naoPode = q.veiculosIndisponiveis().get(v.id());
			livres.add(livre(v.id(), v.prefixo(), naoPode, doVeiculo, agora, selos));
		}
		return ordenarLivres(livres, Comparator.comparing(Livre::rotulo));
	}

	/** Os motoristas ativos sem viagem em andamento agora e sem ausência hoje (esses vão para "Fora hoje"). */
	static List<Livre> motoristasLivresAgora(Quadro q, int agora, Map<UUID, String> selos) {
		List<Livre> livres = new ArrayList<>();
		for (MotoristaDaEmpresa m : q.motoristas()) {
			if (!m.ativo() || q.ausencias().containsKey(m.id())) {
				continue;
			}
			List<ViagemDoDia> doMotorista = q.ativasDe(m.id(), ViagemDoDia::motoristaId);
			if (doMotorista.stream().anyMatch(ViagemDoDia::emAndamento)) {
				continue;
			}
			String naoPode = q.naoPodeDirigir(m.id());
			livres.add(livre(m.id(), m.nome(), naoPode, doMotorista, agora, selos));
		}
		return ordenarLivres(livres, (a, b) -> NOMES.compare(a.rotulo(), b.rotulo()));
	}

	private static Livre livre(UUID id, String rotulo, String naoPode, List<ViagemDoDia> doDia, int agora,
			Map<UUID, String> selos) {
		if (naoPode != null) {
			return new Livre(id, rotulo, Quando.NAO_PODE, naoPode, null);
		}
		if (doDia.isEmpty()) {
			return new Livre(id, rotulo, Quando.DIA_TODO, "livre o dia todo", selos.get(id));
		}
		String texto = doDia.stream()
			.filter(ViagemDoDia::programada)
			.filter(v -> v.inicio() >= agora)
			.findFirst()
			.map(v -> "próxima viagem às " + v.saida())
			.orElse("sem mais viagens hoje");
		return new Livre(id, rotulo, Quando.ENTRE_VIAGENS, texto, selos.get(id));
	}

	private static List<Livre> ordenarLivres(List<Livre> livres, Comparator<Livre> porRotulo) {
		Comparator<Livre> ordem = Comparator.comparing(Livre::quando)
			.thenComparing((a, b) -> a.quando() == Quando.NAO_PODE ? a.texto().compareTo(b.texto()) : 0)
			.thenComparing(porRotulo);
		return livres.stream().sorted(ordem).toList();
	}

}
