package br.com.movia.escala.internal;

import java.text.Collator;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.stereotype.Component;

import br.com.movia.documentos.DocumentosDosDonos;
import br.com.movia.documentos.DocumentosDosDonos.SituacaoDocumental;
import br.com.movia.documentos.DonoTipo;
import br.com.movia.documentos.TextosDosDocumentos;
import br.com.movia.escala.VeiculosIndisponiveis.Motivo;
import br.com.movia.escala.internal.CalculoDosCandidatos.MotoristaDaEmpresa;
import br.com.movia.escala.internal.CalculoDosCandidatos.Quadro;
import br.com.movia.escala.internal.CalculoDosCandidatos.VeiculoDaFrota;
import br.com.movia.escala.internal.CalculoDosCandidatos.ViagemDoDia;
import br.com.movia.linhas.LinhasDaEmpresa;
import br.com.movia.motoristas.AusenciasDosMotoristas;
import br.com.movia.viagens.DisponibilidadeParaViagens;
import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * Quem está livre para a viagem nova ou editada (018d, RN-3 e RN-4), com a mesma leitura do dia da escala
 * ({@link LeituraDoDia}): documento obrigatório vencido e oficina (015a, RN-2), "pode dirigir" e ausência
 * (015a, RN-7) e sobreposição com outra viagem programada ou em andamento do dia, no intervalo [saída,
 * chegada), sem contar quando encosta (015a, RN-4). Roda na transação de quem chama, na empresa do
 * contexto (RLS).
 */
@Component
class DisponibilidadeNaEscala implements DisponibilidadeParaViagens {

	private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");
	private static final Collator NOMES = Collator.getInstance(PT_BR);

	private final LeituraDoDia dados;
	private final DocumentosDosDonos documentos;
	private final LinhasDaEmpresa linhas;

	DisponibilidadeNaEscala(LeituraDoDia dados, DocumentosDosDonos documentos, LinhasDaEmpresa linhas) {
		this.dados = dados;
		this.documentos = documentos;
		this.linhas = linhas;
	}

	@Override
	public List<Opcao> veiculos(Horario h) {
		LeituraDoDia.Lido lido = dados.ler(h.data());
		Quadro q = lido.quadro();
		ViagemDoDia alvo = alvo(h);
		Map<UUID, String> sentidos = sentidos(lido);
		Set<UUID> parados = lido.motivos()
			.entrySet()
			.stream()
			.filter(e -> ParadoPorDocumento.PARADO.situacao().equals(e.getValue().situacao()))
			.map(Map.Entry::getKey)
			.collect(Collectors.toSet());
		Map<UUID, SituacaoDocumental> docs = parados.isEmpty() ? Map.of()
				: documentos.situacoes(DonoTipo.VEICULO, parados, h.data());
		UUID padrao = padrao(h);
		int passageiros = h.passageiros() == null ? 0 : h.passageiros();

		List<Opcao> sugeridos = new ArrayList<>();
		List<Opcao> outros = new ArrayList<>();
		List<Opcao> indisponiveis = new ArrayList<>();
		List<Opcao> desativados = new ArrayList<>();
		for (VeiculoDaFrota v : q.frota()) {
			String sujeito = "O ônibus " + v.prefixo();
			String descricao = CalculoDosConflitos.nomeDoTipo(v.tipo()) + " · " + v.lugares() + " lugares";
			if (!v.ativo()) {
				desativados.add(new Opcao(v.id(), v.prefixo(), Grupo.INDISPONIVEL, descricao, "desativado",
						sujeito + " está desativado — escolha outro.", false));
				continue;
			}
			Motivo motivo = lido.motivos().get(v.id());
			String[] impedimento = motivo == null ? null : impedimentoDoVeiculo(motivo, docs.get(v.id()));
			if (impedimento == null) {
				impedimento = ocupado(q.ativasDe(v.id(), ViagemDoDia::veiculoId), alvo, h, sentidos);
			}
			if (impedimento != null) {
				indisponiveis.add(new Opcao(v.id(), v.prefixo(), Grupo.INDISPONIVEL, descricao, impedimento[0],
						sujeito + " " + impedimento[1] + " — escolha outro.", true));
			}
			else if (passageiros > 0 && v.lugares() < passageiros) {
				outros.add(new Opcao(v.id(), v.prefixo(), Grupo.OUTRO, descricao, avisoDeLugares(v, passageiros),
						null, true));
			}
			else {
				Opcao o = new Opcao(v.id(), v.prefixo(), Grupo.SUGERIDO, descricao, null, null, true);
				if (v.id().equals(padrao)) {
					sugeridos.addFirst(o);
				}
				else {
					sugeridos.add(o);
				}
			}
		}
		List<Opcao> todas = new ArrayList<>(sugeridos);
		todas.addAll(outros);
		todas.addAll(indisponiveis);
		todas.addAll(desativados);
		return List.copyOf(todas);
	}

	@Override
	public List<Opcao> motoristas(Horario h) {
		LeituraDoDia.Lido lido = dados.ler(h.data());
		Quadro q = lido.quadro();
		ViagemDoDia alvo = alvo(h);
		Map<UUID, String> sentidos = sentidos(lido);
		Map<UUID, SituacaoDocumental> docs = q.naoPodemDirigir().isEmpty() ? Map.of()
				: documentos.situacoes(DonoTipo.MOTORISTA, q.naoPodemDirigir(), h.data());

		List<MotoristaDaEmpresa> porNome = q.motoristas()
			.stream()
			.sorted((a, b) -> NOMES.compare(a.nome(), b.nome()))
			.toList();
		List<Opcao> sugeridos = new ArrayList<>();
		List<Opcao> indisponiveis = new ArrayList<>();
		List<Opcao> desativados = new ArrayList<>();
		for (MotoristaDaEmpresa m : porNome) {
			if (!m.ativo()) {
				desativados.add(new Opcao(m.id(), m.nome(), Grupo.INDISPONIVEL, null, "desativado",
						m.nome() + " está desativado — escolha outro.", false));
				continue;
			}
			String[] impedimento = null;
			if (q.naoPodemDirigir().contains(m.id())) {
				impedimento = documentoVencido(docs.get(m.id()), "não pode dirigir");
			}
			else if (lido.ausencias().containsKey(m.id())) {
				String de = AusenciasDosMotoristas.Ausencia.naFrase(lido.ausencias().get(m.id()).tipo());
				impedimento = new String[] { de, "está " + de };
			}
			if (impedimento == null) {
				impedimento = ocupado(q.ativasDe(m.id(), ViagemDoDia::motoristaId), alvo, h, sentidos);
			}
			if (impedimento != null) {
				indisponiveis.add(new Opcao(m.id(), m.nome(), Grupo.INDISPONIVEL, null, impedimento[0],
						m.nome() + " " + impedimento[1] + " — escolha outro.", true));
			}
			else {
				sugeridos.add(new Opcao(m.id(), m.nome(), Grupo.SUGERIDO, null, null, null, true));
			}
		}
		List<Opcao> todas = new ArrayList<>(sugeridos);
		todas.addAll(indisponiveis);
		todas.addAll(desativados);
		return List.copyOf(todas);
	}

	// --- apoio ---

	/** A viagem pedida no quadro: a própria (na edição) ou uma nova, sem veículo nem motorista. */
	private static ViagemDoDia alvo(Horario h) {
		UUID id = h.viagem() != null ? h.viagem() : UUID.randomUUID();
		return new ViagemDoDia(id, "", h.saida(), h.chegada(), "programada", null, null, null, null, null, null,
				h.passageiros());
	}

	private static Map<UUID, String> sentidos(LeituraDoDia.Lido lido) {
		Map<UUID, String> sentidos = new HashMap<>();
		for (ViagensDaEmpresa.Resumo r : lido.resumos()) {
			sentidos.put(r.id(), r.sentido());
		}
		return sentidos;
	}

	/** {motivo na lista, trecho da frase}: "já está na volta das 18:05", pela primeira que cruza. */
	private static String[] ocupado(List<ViagemDoDia> doDia, ViagemDoDia alvo, Horario h,
			Map<UUID, String> sentidos) {
		Optional<ViagemDoDia> cruza = doDia.stream()
			.filter(v -> !v.id().equals(h.viagem()))
			.filter(alvo::cruza)
			.min(Comparator.comparingInt(ViagemDoDia::inicio));
		if (cruza.isEmpty()) {
			return null;
		}
		String texto = "já está na " + Objects.requireNonNullElse(sentidos.get(cruza.get().id()), "viagem") + " das "
				+ cruza.get().saida();
		return new String[] { texto, texto };
	}

	private static String[] impedimentoDoVeiculo(Motivo motivo, SituacaoDocumental docs) {
		if (NaOficina.NA_OFICINA.situacao().equals(motivo.situacao())) {
			return new String[] { "na oficina", "está na oficina" };
		}
		if (ParadoPorDocumento.PARADO.situacao().equals(motivo.situacao())) {
			return documentoVencido(docs, "documento vencido");
		}
		return new String[] { motivo.rotulo().toLowerCase(PT_BR), motivo.masculino() };
	}

	/**
	 * "exame toxicológico vencido" / "está com exame toxicológico vencido"; com mais de um, "documentos
	 * vencidos: CNH e exame toxicológico".
	 */
	private static String[] documentoVencido(SituacaoDocumental docs, String semNome) {
		if (docs == null || docs.vencidos().isEmpty()) {
			return new String[] { semNome, semNome.equals("não pode dirigir") ? semNome : "está com " + semNome };
		}
		List<String> nomes = docs.vencidos().stream().map(v -> TextosDosDocumentos.naFrase(v.tipo())).toList();
		String texto = nomes.size() == 1 ? nomes.getFirst() + (feminino(nomes.getFirst()) ? " vencida" : " vencido")
				: "documentos vencidos: " + String.join(", ", nomes.subList(0, nomes.size() - 1)) + " e "
						+ nomes.getLast();
		return new String[] { texto, "está com " + texto };
	}

	/**
	 * O nome do tipo de documento é configurável e não tem gênero gravado [HIPÓTESE]: feminino quando a
	 * primeira palavra é "CNH" ou termina em "a", "ção", "são" ou "dade" ("licença", "aferição").
	 */
	static boolean feminino(String tipo) {
		String primeira = tipo.strip().split("\\s+")[0].toLowerCase(PT_BR);
		return primeira.equals("cnh") || primeira.endsWith("a") || primeira.endsWith("ção")
				|| primeira.endsWith("são") || primeira.endsWith("dade");
	}

	/** "O 1016 tem 16 lugares para 20 passageiros previstos." (RN-4). */
	static String avisoDeLugares(VeiculoDaFrota v, int passageiros) {
		return "O " + v.prefixo() + " tem " + v.lugares() + " lugares para " + passageiros + " passageiros previstos.";
	}

	/** O veículo padrão da linha no turno (escala padrão, 014b), ou nulo. */
	private UUID padrao(Horario h) {
		if (h.linha() == null) {
			return null;
		}
		return linhas.buscar(h.linha())
			.flatMap(l -> l.escalaPadrao().stream().filter(e -> e.turnoId().equals(h.turno())).findFirst())
			.map(LinhasDaEmpresa.EscalaDoTurno::veiculoId)
			.orElse(null);
	}

}
