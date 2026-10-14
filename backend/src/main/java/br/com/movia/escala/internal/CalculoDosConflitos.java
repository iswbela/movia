package br.com.movia.escala.internal;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

import br.com.movia.escala.VeiculosIndisponiveis.Motivo;

/**
 * Os conflitos bloqueantes da escala de um dia (015a, RN-1 a RN-4), calculados na leitura e nunca
 * gravados. Só entram as viagens programadas ou em andamento. Um conflito por veículo indisponível,
 * por motorista que não pode dirigir, por motorista ausente escalado em viagem programada (034, RN-10) e
 * por par de viagens sobrepostas do mesmo veículo ou do mesmo motorista. Sem banco: recebe tudo pronto.
 */
final class CalculoDosConflitos {

	/** Começo da faixa do dia (04h): horário antes disso é do dia seguinte, como na linha do tempo (018a). */
	private static final int INICIO_DO_DIA = 4 * 60;
	private static final int DIA_INTEIRO = 24 * 60;

	enum Tipo {
		VEICULO_INDISPONIVEL, MOTORISTA_NAO_PODE_DIRIGIR, MOTORISTA_AUSENTE, SOBREPOSICAO
	}

	/**
	 * Uma viagem de D como a escala a vê.
	 * @param saida "HH:mm" previsto
	 * @param chegada "HH:mm" previsto; nulo se não há
	 * @param tipoDoVeiculo {@code onibus}, {@code micro} ou {@code van}
	 */
	record Viagem(UUID id, String numero, String saida, String chegada, String status, String tipo, UUID veiculoId,
			String veiculo, String tipoDoVeiculo, UUID motoristaId, String motorista) {

		boolean ativa() {
			return "programada".equals(status) || "em_andamento".equals(status);
		}

		boolean extra() {
			return "extra".equals(tipo);
		}

		boolean emAndamento() {
			return "em_andamento".equals(status);
		}

		int inicio() {
			return minutos(saida);
		}

		/** Fim do intervalo [saída, chegada); sem chegada, o intervalo é vazio. Pode passar da meia-noite. */
		int fim() {
			if (chegada == null) {
				return inicio();
			}
			int fim = minutos(chegada);
			return fim < inicio() ? fim + DIA_INTEIRO : fim;
		}

	}

	/** Uma viagem citada no conflito. */
	record Citada(UUID id, String numero) {
	}

	/**
	 * @param id estável na leitura ("veiculo-…", "motorista-…", "sobreposicao-…-…"), para a tela ligar
	 *        os blocos aos cartões
	 * @param inicio minutos desde 0h da saída da primeira viagem (ordem dos cartões)
	 * @param destaques trechos do texto em negrito no Início (o prefixo, o nome, "3 viagens")
	 * @param continuacao a frase sem o sujeito, para o Início juntar ao item do documento do mesmo veículo ou
	 *        motorista ("Está escalado em 2 viagens: …"); nula na sobreposição
	 * @param resumo a frase curta do Início (031, RN-6): "1009 escalado e na oficina", "Thiago Santos escalado e
	 *        faltou", "viagem extra em conflito"
	 */
	record Conflito(String id, Tipo tipo, String rotulo, String texto, List<Citada> viagens, int inicio,
			List<String> destaques, String continuacao, String resumo) {
	}

	private CalculoDosConflitos() {
	}

	/**
	 * @param indisponiveis veículos que não podem rodar no dia, com o motivo
	 * @param naoPodemDirigir motoristas com documento obrigatório vencido no dia
	 */
	static List<Conflito> calcular(List<Viagem> viagens, Map<UUID, Motivo> indisponiveis, Set<UUID> naoPodemDirigir) {
		return calcular(viagens, indisponiveis, naoPodemDirigir, Map.of());
	}

	/**
	 * Como {@link #calcular(List, Map, Set)}, com os afastamentos após a chegada (015b, RN-8): a viagem em
	 * andamento de quem foi afastado sai do conflito dele, que passa a citar só as outras (sem outras, o
	 * conflito some). O conflito continua na ordem da primeira viagem dele, inclusive a do afastamento, para
	 * a sugestão (RN-6) não mudar de dono depois de afastar.
	 * @param afastados motorista → viagens em que ele foi afastado após a chegada
	 */
	static List<Conflito> calcular(List<Viagem> viagens, Map<UUID, Motivo> indisponiveis, Set<UUID> naoPodemDirigir,
			Map<UUID, Set<UUID>> afastados) {
		return calcular(viagens, indisponiveis, naoPodemDirigir, afastados, Map.of());
	}

	/**
	 * Como {@link #calcular(List, Map, Set, Map)}, com o porquê de cada motorista que não pode dirigir por
	 * outro motivo que o documento (016b, RN-12): "Thiago Santos não vai dirigir (faltou, avisado às 06:42) e
	 * está escalado em 2 viagens: …". Sem trecho, "não pode dirigir" (o documento, 015a).
	 * @param trechos motorista → o trecho no lugar de "não pode dirigir"
	 */
	static List<Conflito> calcular(List<Viagem> viagens, Map<UUID, Motivo> indisponiveis, Set<UUID> naoPodemDirigir,
			Map<UUID, Set<UUID>> afastados, Map<UUID, String> trechos) {
		return calcular(viagens, indisponiveis, naoPodemDirigir, afastados, trechos, Map.of());
	}

	/**
	 * Como {@link #calcular(List, Map, Set, Map, Map)}, com os motoristas ausentes no dia (034, RN-10): o
	 * ausente escalado em viagem programada gera um conflito com as viagens programadas dele, na ordem da
	 * saída ("Thiago Santos está de folga e está escalado em 2 viagens: 015 (07:05) e 036 (18:05)."). A
	 * viagem em andamento não entra: se ele está dirigindo, veio trabalhar. Quem também não pode dirigir já
	 * tem o conflito da 015a/016b, que cita as mesmas viagens: um conflito só por motorista.
	 * @param ausentes motorista → o trecho da ausência ("de folga", "de férias", "em afastamento")
	 */
	static List<Conflito> calcular(List<Viagem> viagens, Map<UUID, Motivo> indisponiveis, Set<UUID> naoPodemDirigir,
			Map<UUID, Set<UUID>> afastados, Map<UUID, String> trechos, Map<UUID, String> ausentes) {
		return calcular(viagens, indisponiveis, naoPodemDirigir, afastados, trechos, ausentes, Map.of());
	}

	/**
	 * Como {@link #calcular(List, Map, Set, Map, Map, Map)}, com o fim do resumo de cada motorista que não vai
	 * dirigir por um problema avisado (031, RN-6): "Thiago Santos escalado e faltou". Sem trecho, "não pode
	 * dirigir" (o documento).
	 * @param resumos motorista → o fim do resumo ("faltou", "não vai dirigir")
	 */
	static List<Conflito> calcular(List<Viagem> viagens, Map<UUID, Motivo> indisponiveis, Set<UUID> naoPodemDirigir,
			Map<UUID, Set<UUID>> afastados, Map<UUID, String> trechos, Map<UUID, String> ausentes,
			Map<UUID, String> resumos) {
		List<Viagem> ativas = viagens.stream()
			.filter(Viagem::ativa)
			.filter(v -> v.saida() != null)
			.sorted(Comparator.comparingInt(Viagem::inicio).thenComparing(Viagem::numero))
			.toList();
		List<Conflito> conflitos = new ArrayList<>();

		Map<UUID, List<Viagem>> porVeiculo = agrupar(ativas, true);
		porVeiculo.forEach((veiculo, doVeiculo) -> {
			Motivo motivo = indisponiveis.get(veiculo);
			if (motivo != null) {
				Viagem primeira = doVeiculo.getFirst();
				boolean feminino = "van".equals(primeira.tipoDoVeiculo());
				String escalado = (feminino ? "escalada" : "escalado") + " em " + quantas(doVeiculo) + ": "
						+ lista(doVeiculo) + ".";
				String texto = nomeDoTipo(primeira.tipoDoVeiculo()) + " " + primeira.veiculo() + " "
						+ (feminino ? motivo.feminino() : motivo.masculino()) + " e continua " + escalado;
				String resumo = primeira.veiculo() + (feminino ? " escalada e " + motivo.resumoFeminino()
						: " escalado e " + motivo.resumo());
				conflitos.add(new Conflito("veiculo-" + veiculo, Tipo.VEICULO_INDISPONIVEL,
						"Bloqueante · veículo indisponível", texto, citadas(doVeiculo), primeira.inicio(),
						destaques(primeira.veiculo(), quantas(doVeiculo)), "Continua " + escalado, resumo));
			}
		});

		Map<UUID, List<Viagem>> porMotorista = agrupar(ativas, false);
		porMotorista.forEach((motorista, doMotorista) -> {
			Set<UUID> semAfastadas = afastados.getOrDefault(motorista, Set.of());
			List<Viagem> citadas = doMotorista.stream().filter(v -> !semAfastadas.contains(v.id())).toList();
			if (naoPodemDirigir.contains(motorista) && !citadas.isEmpty()) {
				Viagem primeira = citadas.getFirst();
				String escalado = "escalado em " + quantas(citadas) + ": " + lista(citadas) + ".";
				String texto = primeira.motorista() + " " + trechos.getOrDefault(motorista, "não pode dirigir")
						+ " e está " + escalado;
				conflitos.add(new Conflito("motorista-" + motorista, Tipo.MOTORISTA_NAO_PODE_DIRIGIR,
						"Bloqueante · motorista não pode dirigir", texto, citadas(citadas),
						doMotorista.getFirst().inicio(), destaques(primeira.motorista(), quantas(citadas)),
						"Está " + escalado,
						primeira.motorista() + " escalado e " + resumos.getOrDefault(motorista, "não pode dirigir")));
			}
		});

		porMotorista.forEach((motorista, doMotorista) -> {
			String ausente = ausentes.get(motorista);
			List<Viagem> programadas = doMotorista.stream().filter(v -> "programada".equals(v.status())).toList();
			if (ausente != null && !naoPodemDirigir.contains(motorista) && !programadas.isEmpty()) {
				Viagem primeira = programadas.getFirst();
				String escalado = "escalado em " + quantas(programadas) + ": " + lista(programadas) + ".";
				conflitos.add(new Conflito("motorista-" + motorista, Tipo.MOTORISTA_AUSENTE,
						"Bloqueante · motorista ausente", primeira.motorista() + " está " + ausente + " e está " + escalado,
						citadas(programadas), primeira.inicio(), destaques(primeira.motorista(), quantas(programadas)),
						"Está " + escalado, primeira.motorista() + " escalado e " + ausente));
			}
		});

		for (int i = 0; i < ativas.size(); i++) {
			for (int j = i + 1; j < ativas.size(); j++) {
				Viagem a = ativas.get(i);
				Viagem b = ativas.get(j);
				boolean mesmoVeiculo = a.veiculoId() != null && a.veiculoId().equals(b.veiculoId());
				boolean mesmoMotorista = a.motoristaId() != null && a.motoristaId().equals(b.motoristaId());
				if ((mesmoVeiculo || mesmoMotorista) && a.inicio() < b.fim() && b.inicio() < a.fim()) {
					conflitos.add(new Conflito("sobreposicao-" + a.id() + "-" + b.id(), Tipo.SOBREPOSICAO,
							"Bloqueante · sobreposição de horário", sobreposicao(a, b, mesmoVeiculo, mesmoMotorista),
							List.of(new Citada(a.id(), a.numero()), new Citada(b.id(), b.numero())), a.inicio(),
							destaquesDaSobreposicao(a, mesmoVeiculo, mesmoMotorista), null,
							a.extra() || b.extra() ? "viagem extra em conflito" : "viagens em conflito de horário"));
				}
			}
		}

		conflitos.sort(Comparator.comparingInt(Conflito::inicio).thenComparing(Conflito::tipo));
		return conflitos;
	}

	/**
	 * "Paulo Barbosa e a van 1016 estão em duas viagens ao mesmo tempo: 053 (extra, 17:40–18:20) e 037
	 * (18:05–18:30)." Com só um em comum, cita só ele.
	 */
	private static String sobreposicao(Viagem a, Viagem b, boolean mesmoVeiculo, boolean mesmoMotorista) {
		String veiculo = artigo(a.tipoDoVeiculo()) + " " + nomeDoTipo(a.tipoDoVeiculo()).toLowerCase() + " "
				+ a.veiculo();
		String quem;
		if (mesmoVeiculo && mesmoMotorista) {
			quem = a.motorista() + " e " + veiculo + " estão";
		}
		else if (mesmoMotorista) {
			quem = a.motorista() + " está";
		}
		else {
			quem = Character.toUpperCase(veiculo.charAt(0)) + veiculo.substring(1) + " está";
		}
		return quem + " em duas viagens ao mesmo tempo: " + intervalo(a) + " e " + intervalo(b) + ".";
	}

	private static List<String> destaques(String... trechos) {
		return Arrays.stream(trechos).filter(Objects::nonNull).toList();
	}

	/** O motorista e o prefixo citados na sobreposição. */
	private static List<String> destaquesDaSobreposicao(Viagem a, boolean mesmoVeiculo, boolean mesmoMotorista) {
		List<String> destaques = new ArrayList<>();
		if (mesmoMotorista && a.motorista() != null) {
			destaques.add(a.motorista());
		}
		if (mesmoVeiculo && a.veiculo() != null) {
			destaques.add(a.veiculo());
		}
		return List.copyOf(destaques);
	}

	private static String intervalo(Viagem v) {
		StringBuilder t = new StringBuilder(v.numero()).append(" (");
		if (v.extra()) {
			t.append("extra, ");
		}
		t.append(v.saida());
		if (v.chegada() != null) {
			t.append('–').append(v.chegada());
		}
		if (v.emAndamento()) {
			t.append(", em andamento");
		}
		return t.append(')').toString();
	}

	/** "031 (14:10), 034 (15:05) e 051 (23:53)"; a em andamento leva a marca ("012 (06:05, em andamento)"). */
	private static String lista(List<Viagem> viagens) {
		List<String> itens = viagens.stream()
			.map(v -> v.numero() + " (" + v.saida() + (v.emAndamento() ? ", em andamento" : "") + ")")
			.toList();
		if (itens.size() == 1) {
			return itens.getFirst();
		}
		return String.join(", ", itens.subList(0, itens.size() - 1)) + " e " + itens.getLast();
	}

	private static String quantas(List<Viagem> viagens) {
		return viagens.size() + (viagens.size() == 1 ? " viagem" : " viagens");
	}

	private static List<Citada> citadas(List<Viagem> viagens) {
		return viagens.stream().map(v -> new Citada(v.id(), v.numero())).toList();
	}

	private static Map<UUID, List<Viagem>> agrupar(List<Viagem> viagens, boolean porVeiculo) {
		Map<UUID, List<Viagem>> grupos = new LinkedHashMap<>();
		for (Viagem v : viagens) {
			UUID chave = porVeiculo ? v.veiculoId() : v.motoristaId();
			if (chave != null) {
				grupos.computeIfAbsent(chave, k -> new ArrayList<>()).add(v);
			}
		}
		return grupos;
	}

	/** "Ônibus", "Micro", "Van" no começo da frase. */
	static String nomeDoTipo(String tipo) {
		return switch (tipo == null ? "" : tipo) {
			case "micro" -> "Micro";
			case "van" -> "Van";
			default -> "Ônibus";
		};
	}

	private static String artigo(String tipo) {
		return "van".equals(tipo) ? "a" : "o";
	}

	/** "06:05" em minutos desde 0h; antes das 04h conta no dia seguinte. */
	static int minutos(String hora) {
		int m = Integer.parseInt(hora.substring(0, 2)) * 60 + Integer.parseInt(hora.substring(3, 5));
		return m < INICIO_DO_DIA ? m + DIA_INTEIRO : m;
	}

}
