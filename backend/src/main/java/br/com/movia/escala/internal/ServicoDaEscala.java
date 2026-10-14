package br.com.movia.escala.internal;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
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
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.contratos.ContratosDaEmpresa;
import br.com.movia.escala.TrocasNaEscala;
import br.com.movia.escala.VeiculosIndisponiveis.Motivo;
import br.com.movia.escala.internal.CalculoDosConflitos.Conflito;
import br.com.movia.linhas.LinhasDaEmpresa;
import br.com.movia.motoristas.AusenciasDosMotoristas;
import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * Monta a escala de um dia (015a e 015b), numa transação somente leitura com a empresa do contexto: o RLS
 * isola as empresas. Tudo o que o dia precisa vem da {@link LeituraDoDia}; as fileiras de
 * {@link LinhasDaEmpresa} e os turnos de {@link ContratosDaEmpresa}. Os conflitos (015a), as sugestões e
 * "Livres agora" (015b) são calculados na leitura, sem banco ({@link CalculoDosConflitos},
 * {@link CalculoDosCandidatos}).
 */
@Service
class ServicoDaEscala {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	/**
	 * @param naoEnviadas viagens com veículo ou motorista diferente do último envio mais afastamentos de D
	 *        ainda não enviados aos motoristas (RN-9 da 015b; RN-1 e RN-3 da 015c)
	 * @param acoes as ações ainda não enviadas, para "✓ Resolvido — … Desfazer" (RN-7 da 015c)
	 * @param ultimoEnvio o último "Marcar como enviadas" de D, ou nulo (RN-2 da 015c)
	 * @param enviadasHoje a soma das alterações marcadas como enviadas em D: "3 alterações enviadas hoje · tudo
	 *        enviado" (RN-4 da 036)
	 */
	record EscalaDoDia(LocalDate dia, String agora, Resumo resumo, List<Grupo> grupos, List<ConflitoDoDia> conflitos,
			Livres livres, int naoEnviadas, List<CalculoDoEnvio.AcaoPendente> acoes,
			LeituraDoDia.UltimoEnvio ultimoEnvio, int enviadasHoje) {
	}

	/** @param viagens as do dia sem as canceladas; a não realizada conta, mas em nenhum status (RN-5 da 036) */
	record Resumo(int viagens, int concluidas, int emAndamento, int programadas, int bloqueantes) {
	}

	/** @param turnos "A 06:00–14:00 · B 14:00–22:00 · C 22:00–06:00" */
	record Grupo(String cliente, String turnos, List<Fileira> linhas) {
	}

	/** @param veiculo o veículo padrão da linha (escala padrão, 014b); nulo se não definido */
	record Fileira(UUID id, String codigo, String nome, String veiculo, List<Bloco> viagens) {
	}

	/**
	 * @param conflitos ids dos conflitos bloqueantes em que a viagem está
	 * @param veiculoId e {@code motoristaId}: o que a tela mostrava, para a troca (RN-11 da 015b)
	 * @param alterada trocada hoje e ainda não enviada aos motoristas (RN-9 da 015b)
	 */
	record Bloco(UUID id, String numero, String saida, String chegada, String turno, String sentido, String tipo,
			String status, int atrasoMin, String veiculo, String motorista, List<String> conflitos, UUID veiculoId,
			UUID motoristaId, boolean alterada) {
	}

	record ViagemCitada(UUID id, String numero) {
	}

	/**
	 * @param tipo {@code VEICULO_INDISPONIVEL}, {@code MOTORISTA_NAO_PODE_DIRIGIR}, {@code MOTORISTA_AUSENTE}
	 *        (034) ou {@code SOBREPOSICAO}
	 * @param sugestao a sugestão do sistema (RN-6); nula quando não há viagem programada para trocar
	 * @param afastar "Afastar após a chegada" (RN-8), quando o motorista que não pode dirigir está numa
	 *        viagem em andamento; nulo nos outros casos
	 * @param rotulo "Alerta · veículo indisponível", "Vencido · documento"… ({@link RotuloNaEscala}, RN-11 da 036)
	 * @param nivel {@code vencido} (vermelho) ou {@code alerta} (laranja)
	 * @param destaques os trechos do texto em negrito (o prefixo, o nome, "3 viagens"), os mesmos do Início
	 */
	record ConflitoDoDia(String id, String tipo, String rotulo, String texto, List<ViagemCitada> viagens,
			Sugestao sugestao, Afastar afastar, String nivel, List<String> destaques) {
	}

	/**
	 * @param texto o motivo da sugestão, ou "Nenhum veículo atende a todas as regras. Use 'Trocar' para
	 *        escolher."
	 * @param botao "Aplicar sugestão nas 3 viagens"; nulo quando não há candidato
	 * @param viagens as viagens que a sugestão troca
	 * @param veiculo e {@code motorista}: quem entra; nulo quando aquele campo não muda
	 */
	record Sugestao(String texto, String botao, List<UUID> viagens, Escolhido veiculo, Escolhido motorista) {
	}

	/** @param tipo do veículo; nulo no motorista */
	record Escolhido(UUID id, String rotulo, String tipo) {
	}

	/** @param chegada "06:50", a chegada prevista da viagem em andamento */
	record Afastar(UUID motoristaId, String motorista, UUID viagemId, String numero, String chegada) {
	}

	/**
	 * "Livres agora" (RN-12 da 015b).
	 * @param veiculosLivres e {@code motoristasLivres}: a contagem do cabeçalho, sem os que não podem
	 */
	record Livres(List<VeiculoLivre> veiculos, List<MotoristaLivre> motoristas, List<Ausente> foraHoje,
			int veiculosLivres, int motoristasLivres) {
	}

	/**
	 * @param situacao {@code apto} ou a do motivo ({@code parado_documento}, {@code na_oficina})
	 * @param disponivel falso quando não pode rodar: vai por último, esmaecido
	 * @param quando {@code DIA_TODO}, {@code ENTRE_VIAGENS} (recolhidos) ou {@code NAO_PODE}
	 * @param texto "livre o dia todo", "próxima viagem às 07:25", "sem mais viagens hoje" ou o motivo
	 * @param sugerido "Sugerido: substitui o 1009", ou nulo
	 */
	record VeiculoLivre(UUID id, String prefixo, String tipo, int lugares, int ano, String situacao, String rotulo,
			boolean disponivel, String quando, String texto, String sugerido) {
	}

	record MotoristaLivre(UUID id, String nome, boolean podeDirigir, String quando, String texto, String sugerido) {
	}

	/**
	 * @param tipo {@code folga}, {@code ferias} ou {@code afastamento}
	 * @param texto "Folga", "Férias até 20/10/2026", "Afastamento até 08/10/2026"
	 */
	record Ausente(UUID id, String nome, String tipo, LocalDate fim, String texto) {
	}

	private final TransactionTemplate leitura;
	private final LeituraDoDia dados;
	private final LinhasDaEmpresa linhas;
	private final ContratosDaEmpresa contratos;

	ServicoDaEscala(PlatformTransactionManager transacoes, LeituraDoDia dados, LinhasDaEmpresa linhas,
			ContratosDaEmpresa contratos) {
		this.leitura = new TransactionTemplate(transacoes);
		this.leitura.setReadOnly(true);
		this.dados = dados;
		this.linhas = linhas;
		this.contratos = contratos;
	}

	/**
	 * O que o Início mostra da escala (031): os conflitos do dia e quantos motoristas de reserva estão livres.
	 * @param reservaLivres motoristas ativos, sem viagem programada ou em andamento no dia, sem ausência e que
	 *        podem dirigir: a lista "Livres" da Escala sem os esmaecidos (015a, RN-5)
	 */
	/** @param trocas as trocas de D, para o "Diário de hoje" (031b) */
	record NoInicio(List<Conflito> conflitos, int reservaLivres, List<TrocaDoDia> trocas) {
	}

	/**
	 * Uma troca da escala de D, juntando as viagens que a mesma ação passou para o mesmo veículo ou motorista
	 * (031b, "uma linha por troca").
	 * @param tipo {@code veiculo} ou {@code motorista}
	 * @param quem o prefixo ou o nome de quem assumiu
	 * @param quando a gravação da primeira viagem da troca
	 * @param enviada todas as viagens da troca foram marcadas como enviadas aos motoristas (015c)
	 * @param viagens os números, em ordem ("031", "034", "051")
	 * @param linhas os códigos das linhas das viagens, sem repetir
	 */
	record TrocaDoDia(String tipo, String quem, Instant quando, boolean enviada, List<String> viagens,
			List<String> linhas) {
	}

	NoInicio noInicio(LocalDate dia) {
		return leitura.execute(s -> {
			LeituraDoDia.Lido lido = dados.ler(dia);
			return new NoInicio(conflitos(lido), reservaLivres(lido.quadro()), trocas(dados.trocas(dia)));
		});
	}

	static List<TrocaDoDia> trocas(List<LeituraDoDia.TrocaGravada> gravadas) {
		Map<String, List<LeituraDoDia.TrocaGravada>> porTroca = new LinkedHashMap<>();
		for (LeituraDoDia.TrocaGravada t : gravadas) {
			porTroca.computeIfAbsent(t.acao() + "/" + t.tipo() + "/" + t.depoisId(), k -> new ArrayList<>()).add(t);
		}
		List<TrocaDoDia> trocas = new ArrayList<>();
		for (List<LeituraDoDia.TrocaGravada> grupo : porTroca.values()) {
			LeituraDoDia.TrocaGravada primeira = grupo.getFirst();
			trocas.add(new TrocaDoDia(primeira.tipo(), primeira.depois(), primeira.criadaEm(),
					grupo.stream().allMatch(LeituraDoDia.TrocaGravada::enviada),
					grupo.stream().map(LeituraDoDia.TrocaGravada::viagem).sorted().toList(),
					grupo.stream().map(LeituraDoDia.TrocaGravada::linha).distinct().toList()));
		}
		return trocas;
	}

	static int reservaLivres(CalculoDosCandidatos.Quadro q) {
		return (int) q.motoristas()
			.stream()
			.filter(CalculoDosCandidatos.MotoristaDaEmpresa::ativo)
			.filter(m -> !q.ausencias().containsKey(m.id()))
			.filter(m -> q.naoPodeDirigir(m.id()) == null)
			.filter(m -> q.ativasDe(m.id(), CalculoDosCandidatos.ViagemDoDia::motoristaId).isEmpty())
			.count();
	}

	/** Os conflitos do dia já lido, com os afastamentos (RN-8 da 015b). */
	static List<Conflito> conflitos(LeituraDoDia.Lido lido) {
		Map<UUID, String> tipos = new HashMap<>();
		lido.quadro().frota().forEach(v -> tipos.put(v.id(), v.tipo()));
		List<CalculoDosConflitos.Viagem> paraOCalculo = lido.resumos()
			.stream()
			.map(v -> new CalculoDosConflitos.Viagem(v.id(), v.numero(), v.saidaPrevista(), v.chegadaPrevista(),
					v.status(), v.tipo(), v.veiculoId(), v.veiculo(),
					v.veiculoId() == null ? null : tipos.get(v.veiculoId()), v.motoristaId(), v.motorista()))
			.toList();
		Map<UUID, String> ausentes = new HashMap<>();
		lido.ausencias().forEach((m, a) -> ausentes.put(m, AusenciasDosMotoristas.Ausencia.naFrase(a.tipo())));
		return CalculoDosConflitos.calcular(paraOCalculo, lido.motivos(), lido.quadro().naoPodemDirigir(),
				lido.afastados(), lido.trechosDosMotoristas(), ausentes, lido.resumosDosMotoristas());
	}

	EscalaDoDia montar(LocalDate dia, String agora) {
		return leitura.execute(s -> {
			LeituraDoDia.Lido lido = dados.ler(dia);
			List<ViagensDaEmpresa.Resumo> doDia = lido.resumos();
			List<Conflito> calculados = conflitos(lido);
			Map<String, CalculoDosCandidatos.Sugestao> sugestoes = CalculoDosCandidatos.sugestoes(lido.quadro(),
					calculados);

			Map<UUID, List<String>> conflitosDaViagem = new HashMap<>();
			for (Conflito c : calculados) {
				c.viagens().forEach(v -> conflitosDaViagem.computeIfAbsent(v.id(), k -> new ArrayList<>()).add(c.id()));
			}
			List<ConflitoDoDia> conflitos = calculados.stream().map(c -> {
				RotuloNaEscala.Rotulo rotulo = RotuloNaEscala.de(c, lido.trechosDosMotoristas());
				return new ConflitoDoDia(c.id(), c.tipo().name(), rotulo.texto(), c.texto(),
						c.viagens().stream().map(v -> new ViagemCitada(v.id(), v.numero())).toList(),
						sugestao(sugestoes.get(c.id())), afastar(c, lido), rotulo.nivel(), c.destaques());
			}).toList();

			CalculoDoEnvio.Mudancas mudancas = mudancas(lido, null);

			Resumo resumo = new Resumo(doDia.size() - contar(doDia, "cancelada"), contar(doDia, "concluida"),
					contar(doDia, "em_andamento"), contar(doDia, "programada"), conflitos.size());
			return new EscalaDoDia(dia, agora, resumo, grupos(doDia, conflitosDaViagem, mudancas.alteradas()),
					conflitos, livres(lido, agora, sugestoes), mudancas.quantidade(),
					CalculoDoEnvio.acoesPendentes(lido.alteracoes(), doDia), lido.ultimoEnvio(),
					dados.enviadasNoDia(dia));
		});
	}

	/** O que mudou desde o último envio (015c, RN-3); {@code corte} nulo = todas as pendentes. */
	static CalculoDoEnvio.Mudancas mudancas(LeituraDoDia.Lido lido, Set<UUID> corte) {
		Map<UUID, String> tipos = new HashMap<>();
		lido.quadro().frota().forEach(v -> tipos.put(v.id(), v.tipo()));
		return CalculoDoEnvio.calcular(lido.alteracoes(), lido.resumos(), tipos, corte);
	}

	private static Sugestao sugestao(CalculoDosCandidatos.Sugestao s) {
		if (s == null) {
			return null;
		}
		return new Sugestao(s.texto(), s.botao(),
				s.viagens().stream().map(CalculoDosCandidatos.ViagemDoDia::id).toList(), escolhido(s.veiculo()),
				escolhido(s.motorista()));
	}

	private static Escolhido escolhido(TrocasNaEscala.Candidato c) {
		return c == null ? null : new Escolhido(c.id(), c.rotulo(), c.tipo());
	}

	/** RN-8: só no conflito do motorista, com a viagem em andamento que ainda está nele. */
	private static Afastar afastar(Conflito c, LeituraDoDia.Lido lido) {
		if (c.tipo() != CalculoDosConflitos.Tipo.MOTORISTA_NAO_PODE_DIRIGIR) {
			return null;
		}
		return c.viagens()
			.stream()
			.map(v -> lido.quadro().viagem(v.id()).orElse(null))
			.filter(Objects::nonNull)
			.filter(CalculoDosCandidatos.ViagemDoDia::emAndamento)
			.findFirst()
			.map(v -> new Afastar(v.motoristaId(), v.motorista(), v.id(), v.numero(), v.chegada()))
			.orElse(null);
	}

	/** Um grupo por cliente, na ordem do código das linhas; uma fileira por linha, com as viagens dela. */
	private List<Grupo> grupos(List<ViagensDaEmpresa.Resumo> doDia, Map<UUID, List<String>> conflitosDaViagem,
			Set<UUID> alteradas) {
		Map<UUID, List<ViagensDaEmpresa.Resumo>> porLinha = doDia.stream()
			.collect(Collectors.groupingBy(ViagensDaEmpresa.Resumo::linhaId, LinkedHashMap::new, Collectors.toList()));
		Map<String, List<LinhasDaEmpresa.Resumo>> porCliente = new LinkedHashMap<>();
		linhas.listar(null)
			.stream()
			.sorted(Comparator.comparing(LinhasDaEmpresa.Resumo::codigo))
			.forEach(l -> porCliente.computeIfAbsent(l.cliente(), k -> new ArrayList<>()).add(l));
		Map<UUID, String> turnosDoContrato = new HashMap<>();

		List<Grupo> grupos = new ArrayList<>();
		porCliente.forEach((cliente, linhasDoCliente) -> {
			Set<String> turnos = new LinkedHashSet<>();
			linhasDoCliente.forEach(l -> turnos.add(turnosDoContrato.computeIfAbsent(l.contratoId(), this::turnos)));
			List<Fileira> fileiras = linhasDoCliente.stream()
				.map(l -> new Fileira(l.id(), l.codigo(), l.nome(), veiculoPadrao(l.id()),
						porLinha.getOrDefault(l.id(), List.of())
							.stream()
							.map(v -> bloco(v, conflitosDaViagem.getOrDefault(v.id(), List.of()),
									alteradas.contains(v.id())))
							.toList()))
				.toList();
			grupos.add(new Grupo(cliente,
					turnos.stream().filter(t -> !t.isEmpty()).collect(Collectors.joining(" · ")), fileiras));
		});
		return grupos;
	}

	private String turnos(UUID contrato) {
		return contratos.buscar(contrato)
			.map(c -> c.turnos()
				.stream()
				.map(t -> t.codigo() + " " + t.inicio() + "–" + t.fim())
				.collect(Collectors.joining(" · ")))
			.orElse("");
	}

	private String veiculoPadrao(UUID linha) {
		return linhas.buscar(linha)
			.flatMap(l -> l.escalaPadrao()
				.stream()
				.map(LinhasDaEmpresa.EscalaDoTurno::veiculo)
				.filter(Objects::nonNull)
				.findFirst())
			.orElse(null);
	}

	private static Bloco bloco(ViagensDaEmpresa.Resumo v, List<String> conflitos, boolean alterada) {
		return new Bloco(v.id(), v.numero(), v.saidaPrevista(), v.chegadaPrevista(), v.turno(), v.sentido(), v.tipo(),
				v.status(), v.atrasoMin(), v.veiculo(), v.motorista(), conflitos, v.veiculoId(), v.motoristaId(),
				alterada);
	}

	/**
	 * RN-12 da 015b: veículos e motoristas ativos sem viagem em andamento agora, com o selo de quem é
	 * sugerido num conflito. O motorista com ausência em D vai para "Fora hoje", como na 015a.
	 */
	private static Livres livres(LeituraDoDia.Lido lido, String agora,
			Map<String, CalculoDosCandidatos.Sugestao> sugestoes) {
		Map<UUID, String> selos = new HashMap<>();
		sugestoes.values().stream().filter(CalculoDosCandidatos.Sugestao::aplicavel).forEach(s -> {
			if (s.veiculo() != null) {
				selos.putIfAbsent(s.veiculo().id(), s.selo());
			}
			if (s.motorista() != null) {
				selos.putIfAbsent(s.motorista().id(), s.selo());
			}
		});
		int minutos = CalculoDosConflitos.minutos(agora);
		var q = lido.quadro();
		Map<UUID, CalculoDosCandidatos.VeiculoDaFrota> frota = new HashMap<>();
		q.frota().forEach(v -> frota.put(v.id(), v));

		List<VeiculoLivre> veiculos = CalculoDosCandidatos.veiculosLivresAgora(q, minutos, selos).stream().map(l -> {
			var v = frota.get(l.id());
			Motivo m = lido.motivos().get(l.id());
			boolean disponivel = l.quando() != CalculoDosCandidatos.Quando.NAO_PODE;
			return new VeiculoLivre(v.id(), v.prefixo(), v.tipo(), v.lugares(), v.ano(),
					m == null ? "apto" : m.situacao(), m == null ? "Apto" : m.rotulo(), disponivel, l.quando().name(),
					l.texto(), l.sugerido());
		}).toList();
		List<MotoristaLivre> motoristas = CalculoDosCandidatos.motoristasLivresAgora(q, minutos, selos)
			.stream()
			.map(l -> new MotoristaLivre(l.id(), l.rotulo(), l.quando() != CalculoDosCandidatos.Quando.NAO_PODE,
					l.quando().name(), l.texto(), l.sugerido()))
			.toList();

		List<Ausente> foraHoje = q.motoristas()
			.stream()
			.filter(CalculoDosCandidatos.MotoristaDaEmpresa::ativo)
			.filter(m -> lido.ausencias().containsKey(m.id()))
			.map(m -> {
				LeituraDoDia.Ausencia a = lido.ausencias().get(m.id());
				return new Ausente(m.id(), m.nome(), a.tipo(), a.fim(), a.texto());
			})
			.sorted(Comparator.comparingInt((Ausente a) -> List.of("folga", "afastamento", "ferias").indexOf(a.tipo())))
			.toList();
		return new Livres(veiculos, motoristas, foraHoje,
				(int) veiculos.stream().filter(VeiculoLivre::disponivel).count(),
				(int) motoristas.stream().filter(MotoristaLivre::podeDirigir).count());
	}

	private static int contar(List<ViagensDaEmpresa.Resumo> viagens, String status) {
		return (int) viagens.stream().filter(v -> status.equals(v.status())).count();
	}

}
