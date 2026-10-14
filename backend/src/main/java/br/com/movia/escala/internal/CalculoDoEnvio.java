package br.com.movia.escala.internal;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.stream.Collectors;

import br.com.movia.escala.internal.LeituraDoDia.Alteracao;
import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * O que mudou na escala de hoje desde o último envio aos motoristas e a mensagem pronta (demanda 015c),
 * sem banco.
 *
 * <p>RN-3: para cada viagem e campo (veículo, motorista), o valor do último envio (o "depois" da última
 * alteração enviada) ou, se nunca houve envio, o da escala (o "antes" da primeira alteração) é comparado
 * com o valor no corte (o atual da viagem, ou o "antes" da primeira alteração pendente que ficou fora do
 * corte). Trocar e voltar ao que era não gera aviso. O afastamento pendente entra sempre.
 *
 * <p>O corte é o conjunto das alterações que a prévia mostrou: o "Marcar como enviadas" refaz a conta só
 * com elas, e as feitas depois continuam pendentes (RN-6). Sem corte, valem todas as pendentes de agora.
 */
final class CalculoDoEnvio {

	static final String AFASTAMENTO = "afastamento";
	private static final DateTimeFormatter DIA_E_MES = DateTimeFormatter.ofPattern("dd/MM");

	private CalculoDoEnvio() {
	}

	/** Um veículo (prefixo) ou um motorista (nome), ou nenhum (id nulo). */
	record Ref(UUID id, String rotulo) {

		static final Ref NENHUM = new Ref(null, null);

	}

	enum Tipo {
		/** O veículo mudou, o motorista ficou. */
		VEICULO,
		/** O motorista entrou na viagem. */
		ENTROU,
		/** O motorista saiu da viagem. */
		SAIU,
		/** O motorista fica afastado após a chegada da viagem (015b, RN-8). */
		AFASTADO
	}

	/** Uma coisa a dizer a um motorista sobre uma viagem. */
	record Item(Ref motorista, Tipo tipo, ViagensDaEmpresa.Resumo viagem, Ref antes, Ref depois, String tipoDoVeiculo) {

		int minutos() {
			return CalculoDosConflitos.minutos(viagem.saidaPrevista());
		}

	}

	/**
	 * @param alteradas as viagens com veículo ou motorista diferente do último envio (tracejado, RN-2 da
	 *        015b)
	 * @param quantidade viagens alteradas mais afastamentos (o N do botão, RN-1)
	 * @param alteracoes as alterações pendentes do corte (o que "Marcar como enviadas" marca)
	 * @param itens o que dizer a cada motorista
	 */
	record Mudancas(Set<UUID> alteradas, int quantidade, List<UUID> alteracoes, List<Item> itens) {
	}

	/**
	 * @param corte as alterações que a prévia mostrou; nulo = todas as pendentes de agora
	 * @param tiposDosVeiculos veículo → {@code onibus}, {@code micro} ou {@code van}
	 */
	static Mudancas calcular(List<Alteracao> alteracoes, List<ViagensDaEmpresa.Resumo> viagens,
			Map<UUID, String> tiposDosVeiculos, Set<UUID> corte) {
		Predicate<Alteracao> noCorte = a -> a.pendente() && (corte == null || corte.contains(a.id()));
		Map<UUID, ViagensDaEmpresa.Resumo> porId = new HashMap<>();
		viagens.forEach(v -> porId.put(v.id(), v));

		Map<UUID, Map<String, List<Alteracao>>> trocas = new LinkedHashMap<>();
		List<Item> itens = new ArrayList<>();
		int afastamentos = 0;
		for (Alteracao a : alteracoes) {
			if (AFASTAMENTO.equals(a.tipo())) {
				ViagensDaEmpresa.Resumo v = porId.get(a.viagemId());
				if (noCorte.test(a) && v != null) {
					afastamentos++;
					itens.add(new Item(new Ref(a.antesId(), a.antesRotulo()), Tipo.AFASTADO, v, null, null, null));
				}
				continue;
			}
			trocas.computeIfAbsent(a.viagemId(), k -> new LinkedHashMap<>())
				.computeIfAbsent(a.tipo(), k -> new ArrayList<>())
				.add(a);
		}

		Set<UUID> alteradas = new LinkedHashSet<>();
		trocas.forEach((viagemId, porCampo) -> {
			ViagensDaEmpresa.Resumo v = porId.get(viagemId);
			if (v == null) {
				return;
			}
			List<Alteracao> doVeiculo = porCampo.getOrDefault("veiculo", List.of());
			List<Alteracao> doMotorista = porCampo.getOrDefault("motorista", List.of());
			Ref veiculoAgora = noCorte(doVeiculo, noCorte, new Ref(v.veiculoId(), v.veiculo()));
			Ref motoristaAgora = noCorte(doMotorista, noCorte, new Ref(v.motoristaId(), v.motorista()));
			Ref veiculoAntes = mudou(doVeiculo, noCorte, veiculoAgora);
			Ref motoristaAntes = mudou(doMotorista, noCorte, motoristaAgora);
			if (veiculoAntes == null && motoristaAntes == null) {
				return;
			}
			alteradas.add(viagemId);
			String tipo = veiculoAgora.id() == null ? null : tiposDosVeiculos.get(veiculoAgora.id());
			if (motoristaAntes != null) {
				if (motoristaAntes.id() != null) {
					itens.add(new Item(motoristaAntes, Tipo.SAIU, v, null, null, null));
				}
				if (motoristaAgora.id() != null) {
					itens.add(new Item(motoristaAgora, Tipo.ENTROU, v, null, veiculoAgora, tipo));
				}
			}
			else if (motoristaAgora.id() != null) {
				itens.add(new Item(motoristaAgora, Tipo.VEICULO, v, veiculoAntes, veiculoAgora, tipo));
			}
		});

		List<UUID> ids = alteracoes.stream().filter(noCorte).map(Alteracao::id).toList();
		return new Mudancas(alteradas, alteradas.size() + afastamentos, ids, itens);
	}

	/**
	 * O valor no corte: o "antes" da primeira alteração pendente que ficou fora dele (feita depois da
	 * prévia) ou, sem nenhuma, o atual da viagem.
	 */
	private static Ref noCorte(List<Alteracao> doCampo, Predicate<Alteracao> noCorte, Ref atual) {
		return doCampo.stream()
			.filter(a -> a.pendente() && !noCorte.test(a))
			.findFirst()
			.map(a -> new Ref(a.antesId(), a.antesRotulo()))
			.orElse(atual);
	}

	/**
	 * O valor do último envio (ou o da escala), quando o campo tem alteração pendente no corte e o valor
	 * mudou; nulo quando não há o que avisar.
	 */
	private static Ref mudou(List<Alteracao> doCampo, Predicate<Alteracao> noCorte, Ref agora) {
		if (doCampo.stream().noneMatch(noCorte)) {
			return null;
		}
		Ref antes = doCampo.stream()
			.filter(Alteracao::enviada)
			.reduce((primeira, segunda) -> segunda)
			.map(a -> new Ref(a.depoisId(), a.depoisRotulo()))
			.orElseGet(() -> new Ref(doCampo.getFirst().antesId(), doCampo.getFirst().antesRotulo()));
		return Objects.equals(antes.id(), agora.id()) ? null : (antes.id() == null ? Ref.NENHUM : antes);
	}

	// --- a mensagem (RN-4 e RN-5) ---

	/**
	 * Um motorista afetado.
	 * @param linha "Bruno Carvalho: viagens 031 (14:10) e 051 (23:53), linha 302 — …"
	 * @param telefone "(31) 99999-9999", ou nulo sem telefone no cadastro
	 * @param whatsapp {@code https://wa.me/55…?text=…} com o cabeçalho e a linha dele, ou nulo sem telefone
	 */
	record Afetado(UUID id, String nome, String linha, String telefone, String whatsapp) {
	}

	/**
	 * @param texto o cabeçalho, uma linha por motorista e, com o telefone da empresa, o rodapé; para colar num
	 *        grupo
	 * @param rodape "Dúvidas: (31) 3333-4444." (demanda 035, RN-5), ou nulo sem telefone da empresa
	 */
	record Mensagem(String texto, List<Afetado> motoristas, String rodape) {
	}

	static Mensagem mensagem(Mudancas mudancas, String empresa, LocalDate dia, Map<UUID, String> telefones) {
		return mensagem(mudancas, empresa, dia, telefones, null);
	}

	/** @param contato telefone da empresa (só dígitos), ou nulo: vira o rodapé "Dúvidas: …" (demanda 035, RN-5) */
	static Mensagem mensagem(Mudancas mudancas, String empresa, LocalDate dia, Map<UUID, String> telefones,
			String contato) {
		String cabecalho = "*" + empresa + " — escala de hoje (" + dia.format(DIA_E_MES) + ") alterada*";
		String rodape = rodape(contato);
		String fim = rodape == null ? "" : "\n" + rodape;
		Map<UUID, List<Item>> porMotorista = new LinkedHashMap<>();
		mudancas.itens()
			.stream()
			.sorted(Comparator.comparingInt(Item::minutos)
				.thenComparing(i -> i.viagem().numero())
				.thenComparing(i -> i.tipo().ordinal()))
			.forEach(i -> porMotorista.computeIfAbsent(i.motorista().id(), k -> new ArrayList<>()).add(i));

		List<Afetado> afetados = new ArrayList<>();
		porMotorista.forEach((id, itens) -> {
			String nome = itens.getFirst().motorista().rotulo();
			List<String> frases = frases(itens);
			StringBuilder linha = new StringBuilder(nome).append(": ").append(frases.getFirst());
			frases.stream().skip(1).forEach(f -> linha.append(' ').append(maiuscula(f)));
			String telefone = telefones.get(id);
			afetados.add(new Afetado(id, nome, linha.toString(), formatarTelefone(telefone),
					whatsapp(telefone, cabecalho + "\n" + linha + fim)));
		});
		String texto = cabecalho + afetados.stream().map(a -> "\n" + a.linha()).collect(Collectors.joining()) + fim;
		return new Mensagem(texto, afetados, rodape);
	}

	/** "Dúvidas: (31) 3333-4444." com o telefone da empresa; nulo sem ele (demanda 035, RN-5). */
	static String rodape(String contato) {
		String formatado = formatarTelefone(contato);
		return formatado == null ? null : "Dúvidas: " + formatado + ".";
	}

	/** As frases de um motorista em ordem de saída; as trocas de veículo iguais na mesma linha juntas. */
	private static List<String> frases(List<Item> itens) {
		List<String> frases = new ArrayList<>();
		Set<String> juntas = new LinkedHashSet<>();
		for (Item i : itens) {
			switch (i.tipo()) {
				case VEICULO -> {
					String chave = i.viagem().linha() + "|" + i.antes().rotulo() + "|" + i.depois().rotulo();
					if (juntas.add(chave)) {
						List<Item> iguais = itens.stream()
							.filter(o -> o.tipo() == Tipo.VEICULO && Objects.equals(o.viagem().linha(), i.viagem().linha())
									&& Objects.equals(o.antes().rotulo(), i.antes().rotulo())
									&& Objects.equals(o.depois().rotulo(), i.depois().rotulo()))
							.toList();
						frases.add(veiculoMudou(iguais));
					}
				}
				case ENTROU -> frases.add(entrou(i));
				case SAIU -> frases.add("você não faz mais a viagem " + i.viagem().numero() + " ("
						+ i.viagem().saidaPrevista() + "), linha " + i.viagem().linha() + ".");
				case AFASTADO -> frases.add("após a chegada da viagem " + i.viagem().numero()
						+ (i.viagem().chegadaPrevista() == null ? "" : " (" + i.viagem().chegadaPrevista() + ")")
						+ ", você fica afastado até regularizar a documentação e falar com o escritório.");
			}
		}
		return frases;
	}

	/** "viagens 031 (14:10) e 051 (23:53), linha 302 — veículo agora é o *1007* (antes 1009)." */
	private static String veiculoMudou(List<Item> iguais) {
		Item primeiro = iguais.getFirst();
		String viagens = emLista(
				iguais.stream().map(i -> i.viagem().numero() + " (" + i.viagem().saidaPrevista() + ")").toList());
		String agora = primeiro.depois().id() == null ? "veículo agora: nenhum"
				: "veículo agora é o *" + primeiro.depois().rotulo() + "*";
		String antes = primeiro.antes().id() == null ? "" : " (antes " + primeiro.antes().rotulo() + ")";
		return (iguais.size() > 1 ? "viagens " : "viagem ") + viagens + ", linha " + primeiro.viagem().linha() + " — "
				+ agora + antes + ".";
	}

	/** "você assume a viagem 042 — linha 103, ida do turno C, *21:05*, ônibus 1003." */
	private static String entrou(Item i) {
		ViagensDaEmpresa.Resumo v = i.viagem();
		StringBuilder f = new StringBuilder("você assume a viagem ").append(v.numero())
			.append(" — linha ")
			.append(v.linha())
			.append(", ")
			.append(v.sentido());
		if (v.turno() != null) {
			f.append(" do turno ").append(v.turno());
		}
		if ("extra".equals(v.tipo())) {
			f.append(", extra");
		}
		f.append(", *").append(v.saidaPrevista()).append('*');
		if (i.depois() != null && i.depois().id() != null) {
			f.append(", ").append(nomeDoTipo(i.tipoDoVeiculo())).append(' ').append(i.depois().rotulo());
		}
		return f.append('.').toString();
	}

	static String nomeDoTipo(String tipo) {
		return switch (tipo == null ? "" : tipo) {
			case "micro" -> "micro";
			case "van" -> "van";
			default -> "ônibus";
		};
	}

	/** "a", "a e b", "a, b e c". */
	static String emLista(List<String> itens) {
		if (itens.size() <= 1) {
			return String.join("", itens);
		}
		return String.join(", ", itens.subList(0, itens.size() - 1)) + " e " + itens.getLast();
	}

	private static String maiuscula(String frase) {
		return frase.isEmpty() ? frase : Character.toUpperCase(frase.charAt(0)) + frase.substring(1);
	}

	/** "31999990001" vira "(31) 99999-0001"; com 10 dígitos, "(31) 9999-0001". */
	static String formatarTelefone(String telefone) {
		if (telefone == null || !telefone.matches("\\d{10,11}")) {
			return null;
		}
		String ddd = telefone.substring(0, 2);
		String numero = telefone.substring(2);
		int corte = numero.length() - 4;
		return "(" + ddd + ") " + numero.substring(0, corte) + "-" + numero.substring(corte);
	}

	/** {@code https://wa.me/5531999990001?text=…}, com o texto codificado para endereço (espaço = %20). */
	static String whatsapp(String telefone, String texto) {
		if (telefone == null || !telefone.matches("\\d{10,11}")) {
			return null;
		}
		return "https://wa.me/55" + telefone + "?text="
				+ URLEncoder.encode(texto, StandardCharsets.UTF_8).replace("+", "%20");
	}

	// --- os cartões "✓ Resolvido" (RN-7) ---

	/** Uma ação da 015b ainda não enviada. @param texto "1009 → 1007 nas viagens 031, 034 e 051" */
	record AcaoPendente(UUID id, String texto) {
	}

	/** As ações pendentes, na ordem em que foram feitas (todas as linhas de uma ação vão juntas). */
	static List<AcaoPendente> acoesPendentes(List<Alteracao> alteracoes, List<ViagensDaEmpresa.Resumo> viagens) {
		Map<UUID, String> numeros = new HashMap<>();
		viagens.forEach(v -> numeros.put(v.id(), v.numero()));
		Map<UUID, List<Alteracao>> porAcao = new LinkedHashMap<>();
		alteracoes.stream()
			.filter(Alteracao::pendente)
			.forEach(a -> porAcao.computeIfAbsent(a.acaoId(), k -> new ArrayList<>()).add(a));
		List<AcaoPendente> acoes = new ArrayList<>();
		porAcao.forEach((acao, linhas) -> {
			Alteracao primeira = linhas.getFirst();
			if (AFASTAMENTO.equals(primeira.tipo())) {
				acoes.add(new AcaoPendente(acao, primeira.antesRotulo() + " afastado após a chegada da viagem "
						+ numeros.getOrDefault(primeira.viagemId(), "?")));
				return;
			}
			List<String> partes = new ArrayList<>();
			for (String campo : List.of("veiculo", "motorista")) {
				List<Alteracao> doCampo = linhas.stream().filter(a -> campo.equals(a.tipo())).toList();
				if (!doCampo.isEmpty()) {
					String antes = doCampo.stream()
						.map(a -> a.antesRotulo() == null ? "—" : a.antesRotulo())
						.distinct()
						.collect(Collectors.joining(", "));
					partes.add(antes + " → " + doCampo.getFirst().depoisRotulo());
				}
			}
			List<String> deViagens = linhas.stream()
				.map(Alteracao::viagemId)
				.distinct()
				.map(v -> numeros.getOrDefault(v, "?"))
				.toList();
			acoes.add(new AcaoPendente(acao, String.join(" e ", partes)
					+ (deViagens.size() > 1 ? " nas viagens " : " na viagem ") + emLista(deViagens)));
		});
		return acoes;
	}

}
