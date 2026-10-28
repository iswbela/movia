package br.com.movia.ponto.internal;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.UsuarioLogado;
import br.com.movia.fadiga.LimitesDaFadiga;
import br.com.movia.ponto.RegrasDaJornada;
import br.com.movia.ponto.RegrasDaJornada.Regras;
import br.com.movia.ponto.internal.AjustesDoPonto.Ajuste;
import br.com.movia.ponto.internal.AjustesDoPonto.Batida;
import br.com.movia.ponto.internal.AjustesDoPonto.Importada;
import br.com.movia.ponto.internal.CalculoDoPonto.Dia;
import br.com.movia.ponto.internal.CalculoDoPonto.Viagem;
import br.com.movia.ponto.internal.LeitorDeAfd.Marcacao;

/**
 * O ponto dos motoristas (demanda 047a): a lista do mês, o espelho de um motorista e a importação do AFD (prévia e
 * gravação). Cada operação roda numa transação com a empresa do contexto; o RLS isola as empresas (RN-1), então o CPF
 * de um motorista de outra empresa não é reconhecido (CA-7). Os cálculos são feitos na leitura (RN-6).
 */
@Service
class ServicoDoPonto {

	static final ZoneId FUSO = CalculoDoPonto.FUSO;
	/** Entidade das entradas no histórico (CA-10); o registro é o id da importação. */
	static final String ENTIDADE = "ponto_importacao";
	static final int LIMITE_DO_ARQUIVO = 10 * 1024 * 1024;
	/** Dias antes e depois do mês lidos para achar as jornadas que passam da meia-noite. */
	private static final int MARGEM = 2;

	/**
	 * @param outroCargo o CPF é de um operador do cadastro com outro cargo, e não de um motorista (051b, RN-5)
	 */
	record NaoReconhecido(String cpf, int batidas, boolean outroCargo) {
	}

	/**
	 * O resultado da leitura de um AFD (prévia) ou da importação.
	 * @param naoReconhecidas batidas de CPFs fora do cadastro, que não são gravadas
	 * @param emMesFechado batidas novas de um mês fechado, recusadas (047d, RN-2)
	 */
	record Resultado(String arquivo, int lidas, int novas, int repetidas, int naoReconhecidas,
			List<NaoReconhecido> naoReconhecidos, int emMesFechado) {
	}

	record UltimaImportacao(Instant quando, String autor, String arquivo, int lidas, int novas, int repetidas,
			List<NaoReconhecido> naoReconhecidos) {
	}

	/** As regras na tela (cartões e cabeçalhos): "Extra 50%", "Das 22:00 às 05:00, em hora reduzida de 52:30". */
	record RegrasNaTela(int jornadaDiaria, int extraUtil, int extraDomingo, String noturnoInicio, String noturnoFim,
			String horaNoturna) {
	}

	/**
	 * Uma linha da lista do mês, ou os totais do espelho. Minutos.
	 * @param infracoes quantas infrações da jornada no mês (047c), somando as de cada dia
	 */
	record Totais(UUID id, String nome, String cpf, int dias, int trabalhado, int extraUtil, int extraDomingo,
			int noturno, int incompletos, int foraDoPonto, int infracoes) {
	}

	/** Uma infração do dia na tela (047c): o selo e a frase com os números (RN-7). */
	record InfracaoNaTela(String tipo, String selo, String frase) {
	}

	/** Uma infração de um motorista num dia, para os Alertas (047c, RN-6). */
	record InfracaoRecente(UUID motorista, String nome, LocalDate dia, String tipo, String selo, String frase) {
	}

	/** @param situacao aberto ou fechado, com quem e quando fechou (047d) */
	record Mes(String mes, boolean temBatidas, UltimaImportacao ultimaImportacao, RegrasNaTela regras,
			List<Totais> motoristas, TravaDoMes.Situacao situacao) {
	}

	/**
	 * @param minuto minutos desde a meia-noite do dia do espelho (passa de 1440 depois da meia-noite)
	 * @param ajuste a batida veio de um ajuste (047b), não do relógio
	 */
	record BatidaNaTela(String hora, int minuto, boolean ajuste) {
	}

	/**
	 * Uma batida na gaveta do dia (047b, RN-3), válida ou riscada.
	 * @param chave "B:id" (do relógio) ou "A:id" (de um ajuste): o alvo de "Corrigir" e "Desconsiderar"
	 * @param origem "relogio" ou "ajuste"
	 * @param situacao "valida", "corrigida", "desconsiderada" ou "desfeita"
	 * @param autor quem fez o ajuste que gerou a batida (origem "ajuste")
	 * @param riscadaPor quem corrigiu, desconsiderou ou desfez, com o motivo
	 * @param desfazer o ajuste que "Desfazer" anula a partir desta linha (CA-9); nulo se não há
	 */
	record LancamentoNaTela(String chave, String hora, int minuto, String origem, Long nsr, String autor,
			String motivo, Instant feitoEm, String situacao, String corrigidaPara, String riscadaPor,
			String motivoDoRisco, UUID desfazer) {
	}

	record EntradaDoHistorico(Instant quando, String autor, String texto) {
	}

	/** A gaveta do dia (047b). {@code podeAjustar} é falso em mês fechado (047d). */
	record DiaDetalhado(UUID motorista, String nome, DiaNaTela dia, List<LancamentoNaTela> lancamentos,
			List<EntradaDoHistorico> historico, boolean podeAjustar) {
	}

	/**
	 * O pedido de ajuste (047b).
	 * @param tipo "inclusao", "correcao", "desconsideracao" ou "desfazer"
	 * @param dia o dia do espelho (dispensável em "desfazer": vale o do ajuste desfeito)
	 * @param hora "HH:MM" (inclusão e correção)
	 * @param diaSeguinte a hora é da madrugada seguinte (jornada que passa da meia-noite, RN-5)
	 * @param alvo a chave da batida (correção e desconsideração)
	 * @param ajuste o ajuste a desfazer
	 */
	record PedidoDeAjuste(String tipo, LocalDate dia, String hora, Boolean diaSeguinte, String alvo, UUID ajuste,
			String motivo, String texto) {
	}

	/**
	 * O painel "Lançar ponto" (052, RN-2): as batidas de um motorista num dia, de uma vez.
	 * @param batidas de 1 a 8 horários HH:MM; os vazios são ignorados
	 */
	record PedidoDeLancamento(UUID motoristaId, LocalDate dia, List<HorarioLancado> batidas, String motivo,
			String texto) {
	}

	/** @param diaSeguinte "Na madrugada do dia seguinte" (047b, RN-5) */
	record HorarioLancado(String hora, Boolean diaSeguinte) {
	}

	/** Uma opção do campo Motorista do painel "Lançar ponto": o CPF só mascarado. */
	record MotoristaParaLancar(UUID id, String nome, String cpf) {
	}

	/** O que foi lançado, para o aviso "Ponto lançado: 4 batidas de Caio Barros em 05/09." (RN-5). */
	record Lancado(UUID motoristaId, String nome, LocalDate dia, int batidas) {
	}

	record ParNaTela(int entrada, int saida) {
	}

	/** @param motivo por que a viagem está fora do ponto, com as horas da viagem e da batida (047c); nulo se não está */
	record ViagemNaTela(UUID id, String numero, String linha, String saida, String chegada, int inicio, int fim,
			boolean fora, String motivo) {
	}

	/**
	 * @param riscadas as horas das batidas corrigidas, desconsideradas ou desfeitas neste dia (047b)
	 * @param infracoes as infrações da jornada do dia (047c)
	 */
	record DiaNaTela(LocalDate data, List<BatidaNaTela> batidas, List<ParNaTela> pares, boolean incompleto,
			Integer trabalhado, int extraUtil, int extraDomingo, int noturno, List<ViagemNaTela> viagens,
			boolean foraDoPonto, List<String> riscadas, List<InfracaoNaTela> infracoes) {
	}

	record Espelho(String mes, RegrasNaTela regras, Totais totais, List<DiaNaTela> dias,
			TravaDoMes.Situacao situacao) {
	}

	/** Um motorista no mês calculado: os totais da lista e, quando pedidos, os dias do espelho (047d, planilha). */
	record MotoristaNoMes(Totais totais, List<DiaNaTela> dias) {
	}

	/** O mês calculado, o mesmo da lista: a planilha da 047d bate com a tela (CA-5). */
	record MesCalculado(Regras regras, RegrasNaTela regrasNaTela, boolean temBatidas,
			List<MotoristaNoMes> motoristas) {

		int incompletos() {
			return motoristas.stream().mapToInt(m -> m.totais().incompletos()).sum();
		}

		int infracoes() {
			return motoristas.stream().mapToInt(m -> m.totais().infracoes()).sum();
		}

	}

	private record Motorista(UUID id, String nome, String cpf) {
	}

	private record BatidaGravada(UUID motorista, Importada batida) {
	}

	private record ViagemDoMotorista(UUID motorista, Viagem viagem) {
	}

	private final JdbcClient jdbc;
	private final RegrasDaJornada regras;
	private final LimitesDaFadiga fadiga;
	private final RegistroDeHistorico registro;
	private final TransactionTemplate transacao;
	private final TravaDoMes trava;
	private final Clock relogio;

	ServicoDoPonto(JdbcClient jdbc, RegrasDaJornada regras, LimitesDaFadiga fadiga,
			RegistroDeHistorico registro, TransactionTemplate transacao, TravaDoMes trava, Optional<Clock> relogio) {
		this.jdbc = jdbc;
		this.regras = regras;
		this.fadiga = fadiga;
		this.registro = registro;
		this.transacao = transacao;
		this.trava = trava;
		this.relogio = relogio.orElse(Clock.system(FUSO));
	}

	// --- Lista do mês (CA-3) ---

	Mes mes(YearMonth mes) {
		return transacao.execute(s -> {
			MesCalculado c = calcular(mes, false);
			return new Mes(mes.toString(), c.temBatidas(), ultimaImportacao(mes.atDay(1), mes.atEndOfMonth()),
					c.regrasNaTela(), c.motoristas().stream().map(MotoristaNoMes::totais).toList(),
					trava.situacao(mes));
		});
	}

	/**
	 * A lista do mês: entram os motoristas com batida ou viagem realizada no mês, e só se o mês tem alguma batida.
	 * Roda na transação de quem chama (a lista, o fechamento e a planilha da 047d).
	 * @param comDias também os dias do espelho de cada motorista (a segunda aba da planilha)
	 */
	MesCalculado calcular(YearMonth mes, boolean comDias) {
		Regras r = regras.ler();
		int descanso = fadiga.ler().descanso();
		LocalDate inicio = mes.atDay(1);
		LocalDate fim = mes.atEndOfMonth();
		Map<UUID, List<Batida>> todas = batidas(null, inicio, fim);
		Map<UUID, List<Instant>> batidas = new HashMap<>();
		todas.forEach((m, doMotorista) -> batidas.put(m, AjustesDoPonto.validas(doMotorista)));
		Map<UUID, List<Viagem>> viagens = viagens(null, inicio, fim);
		boolean temBatidas = batidas.values()
			.stream()
			.flatMap(List::stream)
			.anyMatch(b -> !CalculoDoPonto.dia(b).isBefore(inicio) && !CalculoDoPonto.dia(b).isAfter(fim));
		List<MotoristaNoMes> linhas = new ArrayList<>();
		if (temBatidas) {
			for (Motorista m : motoristas(null)) {
				List<Dia> dias = CalculoDoPonto.espelho(inicio, fim, batidas.getOrDefault(m.id(), List.of()),
						viagens.getOrDefault(m.id(), List.of()), r, descanso);
				if (dias.stream().anyMatch(d -> d.comBatida() || !d.viagens().isEmpty())) {
					List<Batida> suas = todas.getOrDefault(m.id(), List.of());
					linhas.add(new MotoristaNoMes(totais(m, dias),
							comDias ? dias.stream().map(d -> naTela(d, suas)).toList() : List.of()));
				}
			}
		}
		return new MesCalculado(r, naTela(r), temBatidas, linhas);
	}

	// --- Espelho (CA-4, CA-5 e CA-6) ---

	Espelho espelho(UUID motoristaId, YearMonth mes) {
		return transacao.execute(s -> {
			Motorista m = motoristas(motoristaId).stream().findFirst().orElseThrow(ProblemaDoPonto::naoEncontrado);
			Regras r = regras.ler();
			LocalDate inicio = mes.atDay(1);
			LocalDate fim = mes.atEndOfMonth();
			List<Batida> todas = batidas(motoristaId, inicio, fim).getOrDefault(motoristaId, List.of());
			List<Dia> dias = CalculoDoPonto.espelho(inicio, fim, AjustesDoPonto.validas(todas),
					viagens(motoristaId, inicio, fim).getOrDefault(motoristaId, List.of()), r, fadiga.ler().descanso());
			return new Espelho(mes.toString(), naTela(r), totais(m, dias),
					dias.stream().map(d -> naTela(d, todas)).toList(), trava.situacao(mes));
		});
	}

	// --- Infrações recentes, para os Alertas (047c, RN-6) ---

	/**
	 * As infrações da jornada de todos os motoristas de {@code de} a {@code ate}, inclusive, calculadas na leitura com
	 * as batidas válidas (depois dos ajustes da 047b): o ajuste que desfaz a infração a tira daqui. Do dia mais recente
	 * para o mais antigo, por nome e na ordem das regras.
	 */
	List<InfracaoRecente> infracoes(LocalDate de, LocalDate ate) {
		return transacao.execute(s -> {
			Regras r = regras.ler();
			int descanso = fadiga.ler().descanso();
			Map<UUID, List<Batida>> batidas = batidas(null, de, ate);
			Map<UUID, List<Viagem>> viagens = viagens(null, de, ate);
			List<InfracaoRecente> todas = new ArrayList<>();
			for (Motorista m : motoristas(null)) {
				List<Batida> doMotorista = batidas.getOrDefault(m.id(), List.of());
				List<Viagem> suas = viagens.getOrDefault(m.id(), List.of());
				if (doMotorista.isEmpty() && suas.isEmpty()) {
					continue;
				}
				for (Dia d : CalculoDoPonto.espelho(de, ate, AjustesDoPonto.validas(doMotorista), suas, r, descanso)) {
					d.infracoes()
						.forEach(i -> todas.add(new InfracaoRecente(m.id(), m.nome(), d.data(), i.tipo(), i.selo(),
								i.frase())));
				}
			}
			todas.sort(java.util.Comparator.comparing(InfracaoRecente::dia).reversed()
				.thenComparing(InfracaoRecente::nome));
			return todas;
		});
	}

	// --- Gaveta do dia e ajustes (047b) ---

	DiaDetalhado dia(UUID motoristaId, LocalDate data) {
		return transacao.execute(s -> detalhar(motoristaId, data));
	}

	private DiaDetalhado detalhar(UUID motoristaId, LocalDate data) {
		Motorista m = motoristas(motoristaId).stream().findFirst().orElseThrow(ProblemaDoPonto::naoEncontrado);
		Regras r = regras.ler();
		Carga carga = cargas(motoristaId, data, data).getOrDefault(motoristaId, new Carga(List.of(), List.of()));
		List<Batida> todas = AjustesDoPonto.aplicar(carga.importadas(), carga.ajustes());
		Dia d = CalculoDoPonto.espelho(data, data, AjustesDoPonto.validas(todas),
				viagens(motoristaId, data, data).getOrDefault(motoristaId, List.of()), r, fadiga.ler().descanso())
			.getFirst();
		Instant zero = inicioDoDia(data).toInstant();
		List<Batida> doDia = new ArrayList<>(validasDoDia(d, todas));
		doDia.addAll(riscadasDoDia(d, todas));
		doDia.sort(java.util.Comparator.comparing(Batida::quando).thenComparing(Batida::valida));
		Map<String, Batida> porChave = new HashMap<>();
		todas.forEach(b -> porChave.put(b.chave(), b));
		List<LancamentoNaTela> lancamentos = doDia.stream().map(b -> lancamento(b, zero, porChave)).toList();
		Set<UUID> manuais = new HashSet<>(jdbc
			.sql("select id from movia.ponto_ajuste where motorista_id = ? and dia = ? and lancamento_manual")
			.params(motoristaId, data)
			.query(UUID.class)
			.list());
		return new DiaDetalhado(m.id(), m.nome(), naTela(d, todas), lancamentos,
				historico(data, doDia, todas, carga.ajustes(), manuais), trava.aberto(YearMonth.from(data)));
	}

	/** Entidade dos ajustes no histórico (CA-8); o registro é o id do ajuste. */
	static final String ENTIDADE_DO_AJUSTE = "ponto_ajuste";
	private static final java.time.format.DateTimeFormatter DIA_E_HORA = java.time.format.DateTimeFormatter
		.ofPattern("dd/MM HH:mm")
		.withZone(FUSO);

	/**
	 * Grava um ajuste (047b): inclusão, correção, desconsideração ou desfazer. A batida original não muda (RN-1); o
	 * histórico guarda o antes e o depois (CA-8). Devolve a gaveta do dia, já recalculada.
	 */
	DiaDetalhado ajustar(UUID motoristaId, PedidoDeAjuste p) {
		UsuarioLogado usuario = UsuarioLogado.atual()
			.orElseThrow(() -> new IllegalStateException("Ajuste do ponto sem usuário"));
		UUID empresa = EmpresaContexto.atual()
			.orElseThrow(() -> new IllegalStateException("Ajuste do ponto sem empresa"));
		String tipo = p.tipo() == null ? "" : p.tipo();
		if (!List.of(AjustesDoPonto.INCLUSAO, AjustesDoPonto.CORRECAO, AjustesDoPonto.DESCONSIDERACAO,
				AjustesDoPonto.DESFAZER).contains(tipo)) {
			throw ProblemaDoPonto.recusado("Tipo de ajuste inválido.");
		}
		String motivo = p.motivo() == null ? "" : p.motivo().strip();
		if (!AjustesDoPonto.MOTIVOS.contains(motivo)) {
			throw ProblemaDoPonto.recusado("Escolha o motivo.");
		}
		String texto = p.texto() == null || p.texto().isBlank() ? null : p.texto().strip();
		if (AjustesDoPonto.OUTRO.equals(motivo) && texto == null) {
			throw ProblemaDoPonto.recusado("Descreva o motivo.");
		}
		if (texto != null && texto.length() > AjustesDoPonto.LIMITE_DO_TEXTO) {
			throw ProblemaDoPonto.recusado("Descreva o motivo em até 200 caracteres.");
		}
		if (!AjustesDoPonto.OUTRO.equals(motivo)) {
			texto = null;
		}
		String textoFinal = texto;
		String autor = usuario.adminDoSistema() ? "Equipe Movia" : usuario.nome();
		return transacao.execute(s -> {
			// Espera um fechamento do mês em curso (047d); depois, a conferência abaixo já vê o mês fechado.
			trava.compartilhar();
			// Um ajuste por vez em cada motorista: a conferência do alvo e a gravação não se cruzam.
			jdbc.sql("select pg_advisory_xact_lock(hashtextextended(?, 0))")
				.param("ponto_ajuste:" + motoristaId)
				.query((rs, i) -> 1)
				.list();
			Motorista m = motoristas(motoristaId).stream().findFirst().orElseThrow(ProblemaDoPonto::naoEncontrado);
			Ajuste desfeito = null;
			LocalDate dia = p.dia();
			if (AjustesDoPonto.DESFAZER.equals(tipo)) {
				if (p.ajuste() == null) {
					throw ProblemaDoPonto.ajusteNaoEncontrado();
				}
				desfeito = jdbc.sql(SELECT_AJUSTE + " where id = ? and motorista_id = ?")
					.params(p.ajuste(), motoristaId)
					.query(ServicoDoPonto::ajuste)
					.optional()
					.orElseThrow(ProblemaDoPonto::ajusteNaoEncontrado);
				dia = desfeito.dia();
			}
			if (dia == null) {
				throw ProblemaDoPonto.recusado("Informe o dia do ajuste.");
			}
			// Ponto de extensão da 047d: em mês fechado ninguém ajusta (RN-4).
			if (!trava.aberto(YearMonth.from(dia))) {
				throw ProblemaDoPonto.conflito("O mês está fechado. Para ajustar, o administrador precisa reabrir.");
			}
			Carga carga = cargas(motoristaId, dia, dia).getOrDefault(motoristaId, new Carga(List.of(), List.of()));
			List<Batida> todas = AjustesDoPonto.aplicar(carga.importadas(), carga.ajustes());
			Map<String, Batida> porChave = new HashMap<>();
			todas.forEach(b -> porChave.put(b.chave(), b));
			Instant quando = null;
			Batida alvo = null;
			String antes;
			String depois;
			switch (tipo) {
				case AjustesDoPonto.INCLUSAO, AjustesDoPonto.CORRECAO -> {
					quando = horario(dia, p.hora(), Boolean.TRUE.equals(p.diaSeguinte()));
					if (AjustesDoPonto.CORRECAO.equals(tipo)) {
						alvo = alvo(p.alvo(), porChave);
						antes = DIA_E_HORA.format(alvo.quando());
					}
					else {
						antes = null;
					}
					depois = DIA_E_HORA.format(quando);
				}
				case AjustesDoPonto.DESCONSIDERACAO -> {
					alvo = alvo(p.alvo(), porChave);
					antes = DIA_E_HORA.format(alvo.quando());
					depois = "desconsiderada";
				}
				default -> {
					if (AjustesDoPonto.DESFAZER.equals(desfeito.tipo())) {
						throw ProblemaDoPonto.conflito("Este ajuste já é um desfazer: lance um ajuste novo.");
					}
					UUID id = desfeito.id();
					if (carga.ajustes().stream().anyMatch(a -> AjustesDoPonto.DESFAZER.equals(a.tipo())
							&& id.equals(a.alvo()))) {
						throw ProblemaDoPonto.conflito("Este ajuste já foi desfeito.");
					}
					Batida gerada = porChave.get(AjustesDoPonto.chave(id, true));
					if (gerada != null && gerada.riscadaPor() != null) {
						throw ProblemaDoPonto.conflito("Desfaça antes o ajuste feito sobre a batida das "
								+ hora(gerada.quando()) + ".");
					}
					Batida original = desfeito.geraBatida() && !AjustesDoPonto.CORRECAO.equals(desfeito.tipo()) ? null
							: porChave.get(desfeito.chaveDoAlvo());
					String hNova = desfeito.quando() == null ? null : DIA_E_HORA.format(desfeito.quando());
					String hOriginal = original == null ? null : DIA_E_HORA.format(original.quando());
					switch (desfeito.tipo()) {
						case AjustesDoPonto.INCLUSAO -> {
							antes = hNova;
							depois = "desfeita";
						}
						case AjustesDoPonto.CORRECAO -> {
							antes = hNova;
							depois = hOriginal;
						}
						default -> {
							antes = "desconsiderada";
							depois = hOriginal;
						}
					}
				}
			}
			UUID id = UUID.randomUUID();
			UUID batidaId = alvo != null && alvo.origem() == null ? UUID.fromString(alvo.chave().substring(2)) : null;
			UUID alvoAjuste = desfeito != null ? desfeito.id()
					: alvo != null && alvo.origem() != null ? alvo.origem().id() : null;
			jdbc.sql("""
					insert into movia.ponto_ajuste (id, empresa_id, motorista_id, dia, tipo, batida_id, alvo_ajuste_id,
					    marcada_em, motivo, motivo_texto, feito_por, feito_por_nome)
					values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""")
				.params(id, empresa, motoristaId, dia, tipo, batidaId, alvoAjuste,
						quando == null ? null : quando.atOffset(ZoneOffset.UTC), motivo, textoFinal, usuario.usuarioId(),
						autor)
				.update();
			Map<String, String> detalhe = new LinkedHashMap<>();
			detalhe.put("tipo", tipo);
			detalhe.put("motorista", m.nome());
			detalhe.put("dia", dia.toString());
			registro.registrar(ENTIDADE_DO_AJUSTE, id, Operacao.CRIACAO,
					List.of(new Alteracao("batida", antes, depois, false)), detalhe,
					textoFinal == null ? motivo : motivo + ": " + textoFinal);
			return detalhar(motoristaId, dia);
		});
	}

	/**
	 * Lança as batidas de um motorista num dia, à mão (052): cada horário vira uma inclusão da 047b, com o motivo,
	 * quem e quando, marcada como lançamento manual, tudo numa transação só: se um horário for recusado, nenhum fica
	 * (RN-4, CA-5). Só para quem tem o cargo Motorista (051b); dia que não chegou, mês fechado e horário repetido
	 * são recusados.
	 */
	Lancado lancar(PedidoDeLancamento pedido) {
		UsuarioLogado usuario = UsuarioLogado.atual()
			.orElseThrow(() -> new IllegalStateException("Lançamento do ponto sem usuário"));
		UUID empresa = EmpresaContexto.atual()
			.orElseThrow(() -> new IllegalStateException("Lançamento do ponto sem empresa"));
		PedidoDeLancamento p = pedido == null ? new PedidoDeLancamento(null, null, null, null, null) : pedido;
		Map<String, String> erros = new LinkedHashMap<>();
		if (p.motoristaId() == null) {
			erros.put("motorista", "Escolha o motorista.");
		}
		LocalDate hoje = LocalDate.now(relogio.withZone(FUSO));
		if (p.dia() == null) {
			erros.put("dia", "Informe o dia.");
		}
		else if (p.dia().isAfter(hoje)) {
			erros.put("dia", "Não dá para lançar ponto de um dia que ainda não chegou.");
		}
		List<HorarioLancado> lidos = p.batidas() == null ? List.of() : p.batidas();
		Map<Integer, Instant> horarios = new LinkedHashMap<>();
		for (int i = 0; i < lidos.size(); i++) {
			HorarioLancado h = lidos.get(i);
			if (h == null || h.hora() == null || h.hora().isBlank()) {
				continue;
			}
			if (p.dia() == null) {
				continue;
			}
			try {
				Instant quando = horario(p.dia(), h.hora().strip(), Boolean.TRUE.equals(h.diaSeguinte()));
				if (horarios.containsValue(quando)) {
					erros.put("batidas." + i, "Este horário já está no lançamento.");
				}
				else {
					horarios.put(i, quando);
				}
			}
			catch (ProblemaDoPonto invalido) {
				erros.put("batidas." + i, invalido.getMessage());
			}
		}
		long preenchidos = lidos.stream().filter(h -> h != null && h.hora() != null && !h.hora().isBlank()).count();
		if (preenchidos == 0) {
			erros.put("batidas", "Informe pelo menos um horário.");
		}
		else if (preenchidos > LIMITE_DE_BATIDAS) {
			erros.put("batidas", "Lance no máximo " + LIMITE_DE_BATIDAS + " horários de uma vez.");
		}
		String motivo = p.motivo() == null ? "" : p.motivo().strip();
		String texto = p.texto() == null || p.texto().isBlank() ? null : p.texto().strip();
		if (!AjustesDoPonto.MOTIVOS.contains(motivo)) {
			erros.put("motivo", "Escolha o motivo.");
		}
		else if (AjustesDoPonto.OUTRO.equals(motivo) && texto == null) {
			erros.put("texto", "Descreva o motivo.");
		}
		else if (AjustesDoPonto.OUTRO.equals(motivo) && texto.length() > AjustesDoPonto.LIMITE_DO_TEXTO) {
			erros.put("texto", "Descreva o motivo em até 200 caracteres.");
		}
		if (!erros.isEmpty()) {
			throw ProblemaDoPonto.camposInvalidos(erros);
		}
		String textoFinal = AjustesDoPonto.OUTRO.equals(motivo) ? texto : null;
		String autor = usuario.adminDoSistema() ? "Equipe Movia" : usuario.nome();
		LocalDate dia = p.dia();
		return transacao.execute(s -> {
			// Espera um fechamento do mês em curso (047d) e um ajuste do mesmo motorista ao mesmo tempo (047b).
			trava.compartilhar();
			jdbc.sql("select pg_advisory_xact_lock(hashtextextended(?, 0))")
				.param("ponto_ajuste:" + p.motoristaId())
				.query((rs, i) -> 1)
				.list();
			// Outra empresa: não encontrado (RLS, CA-11); outro cargo: "Escolha um motorista." (051b, CA-8).
			boolean dirige = jdbc.sql("select movia.dirige(cargo_id) from movia.motorista where id = ?")
				.param(p.motoristaId())
				.query(Boolean.class)
				.optional()
				.orElseThrow(ProblemaDoPonto::naoEncontrado);
			if (!dirige) {
				throw ProblemaDoPonto.camposInvalidos(Map.of("motorista", "Escolha um motorista."));
			}
			Motorista m = motoristas(p.motoristaId()).stream().findFirst().orElseThrow(ProblemaDoPonto::naoEncontrado);
			if (!trava.aberto(YearMonth.from(dia))) {
				throw ProblemaDoPonto.conflito("O mês está fechado. Para lançar, o administrador precisa reabrir.");
			}
			// RN-3: um horário igual (no mesmo minuto) a uma batida válida do dia é recusado na linha.
			Carga carga = cargas(p.motoristaId(), dia, dia).getOrDefault(p.motoristaId(), new Carga(List.of(), List.of()));
			List<Batida> todas = AjustesDoPonto.aplicar(carga.importadas(), carga.ajustes());
			Dia d = CalculoDoPonto.espelho(dia, dia, AjustesDoPonto.validas(todas),
					viagens(p.motoristaId(), dia, dia).getOrDefault(p.motoristaId(), List.of()), regras.ler(),
					fadiga.ler().descanso())
				.getFirst();
			Set<Instant> doDia = new HashSet<>();
			validasDoDia(d, todas).forEach(b -> doDia.add(b.quando().truncatedTo(java.time.temporal.ChronoUnit.MINUTES)));
			Map<String, String> repetidas = new LinkedHashMap<>();
			horarios.forEach((i, quando) -> {
				if (doDia.contains(quando)) {
					repetidas.put("batidas." + i, "Já há uma batida às " + hora(quando) + " neste dia.");
				}
			});
			if (!repetidas.isEmpty()) {
				throw ProblemaDoPonto.camposInvalidos(repetidas);
			}
			for (Instant quando : horarios.values()) {
				UUID id = UUID.randomUUID();
				jdbc.sql("""
						insert into movia.ponto_ajuste (id, empresa_id, motorista_id, dia, tipo, marcada_em, motivo,
						    motivo_texto, feito_por, feito_por_nome, lancamento_manual)
						values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, true)""")
					.params(id, empresa, p.motoristaId(), dia, AjustesDoPonto.INCLUSAO, quando.atOffset(ZoneOffset.UTC),
							motivo, textoFinal, usuario.usuarioId(), autor)
					.update();
				Map<String, String> detalhe = new LinkedHashMap<>();
				detalhe.put("tipo", AjustesDoPonto.INCLUSAO);
				detalhe.put("motorista", m.nome());
				detalhe.put("dia", dia.toString());
				detalhe.put("lancamento", "manual");
				registro.registrar(ENTIDADE_DO_AJUSTE, id, Operacao.CRIACAO,
						List.of(new Alteracao("batida", null, DIA_E_HORA.format(quando), false)), detalhe,
						textoFinal == null ? motivo : motivo + ": " + textoFinal);
			}
			return new Lancado(m.id(), m.nome(), dia, horarios.size());
		});
	}

	/**
	 * O campo Motorista do painel "Lançar ponto" (052, RN-2): os ativos com o cargo Motorista (051b), pelo nome (sem
	 * acentos) ou pelos números do CPF (a partir de 3), até 20, por nome. O CPF sai mascarado.
	 */
	List<MotoristaParaLancar> motoristasParaLancar(String busca) {
		String termo = busca == null ? "" : semAcentos(busca.strip());
		String digitos = busca == null ? "" : busca.replaceAll("\\D", "");
		return transacao.execute(s -> jdbc
			.sql("select id, nome, cpf from movia.motorista where ativo and movia.dirige(cargo_id) order by nome")
			.query((rs, i) -> new Motorista(rs.getObject("id", UUID.class), rs.getString("nome"), rs.getString("cpf")))
			.list()
			.stream()
			.filter(m -> termo.isEmpty() || semAcentos(m.nome()).contains(termo)
					|| (digitos.length() >= 3 && m.cpf().contains(digitos)))
			.limit(20)
			.map(m -> new MotoristaParaLancar(m.id(), m.nome(), LeitorDeAfd.mascarar(m.cpf())))
			.toList());
	}

	private static String semAcentos(String texto) {
		return java.text.Normalizer.normalize(texto, java.text.Normalizer.Form.NFD)
			.replaceAll("\\p{M}", "")
			.toLowerCase(java.util.Locale.ROOT);
	}

	/** De 1 a 8 horários por lançamento (RN-2). */
	static final int LIMITE_DE_BATIDAS = 8;

	/** A batida apontada, que precisa estar valendo (não se corrige o que já foi corrigido). */
	private static Batida alvo(String chave, Map<String, Batida> porChave) {
		Batida alvo = chave == null ? null : porChave.get(chave);
		if (alvo == null) {
			throw ProblemaDoPonto.batidaNaoEncontrada();
		}
		if (!alvo.valida()) {
			throw ProblemaDoPonto.conflito("Esta batida já foi ajustada.");
		}
		return alvo;
	}

	/** RN-5: a hora fica no dia do espelho ou na madrugada seguinte, até as 12:00. */
	private static Instant horario(LocalDate dia, String hora, boolean diaSeguinte) {
		java.time.LocalTime h;
		try {
			h = java.time.LocalTime.parse(hora == null ? "" : hora);
		}
		catch (java.time.format.DateTimeParseException e) {
			throw ProblemaDoPonto.recusado("Informe o horário.");
		}
		if (diaSeguinte && !h.isBefore(java.time.LocalTime.NOON)) {
			throw ProblemaDoPonto.recusado("O horário precisa ficar no dia ou até 12:00 do dia seguinte.");
		}
		return (diaSeguinte ? dia.plusDays(1) : dia).atTime(h.withSecond(0).withNano(0)).atZone(FUSO).toInstant();
	}

	private static LancamentoNaTela lancamento(Batida b, Instant zero, Map<String, Batida> porChave) {
		Ajuste o = b.origem();
		String situacao = "valida";
		String corrigidaPara = null;
		Ajuste risco = b.riscadaPor() != null ? b.riscadaPor() : b.desfeitaPor();
		UUID desfazer = null;
		if (b.desfeitaPor() != null) {
			situacao = "desfeita";
		}
		else if (b.riscadaPor() != null && AjustesDoPonto.CORRECAO.equals(b.riscadaPor().tipo())) {
			situacao = "corrigida";
			corrigidaPara = hora(b.riscadaPor().quando());
		}
		else if (b.riscadaPor() != null) {
			situacao = "desconsiderada";
			desfazer = b.riscadaPor().id();
		}
		else if (o != null) {
			desfazer = o.id();
		}
		return new LancamentoNaTela(b.chave(), hora(b.quando()), minutos(zero, b.quando()),
				o == null ? "relogio" : "ajuste", b.nsr(), o == null ? null : o.autor(),
				o == null ? null : o.motivoNaTela(), o == null ? null : o.feitoEm(), situacao, corrigidaPara,
				risco == null ? null : risco.autor(), risco == null ? null : risco.motivoNaTela(), desfazer);
	}

	/** Os ajustes feitos no dia e as importações das batidas dele, em ordem (CA-8). */
	/** @param manuais os ajustes do painel "Lançar ponto" (052, RN-9): "incluiu 07:00 · lançamento manual" */
	private List<EntradaDoHistorico> historico(LocalDate data, List<Batida> doDia, List<Batida> todas,
			List<Ajuste> daJanela, Set<UUID> manuais) {
		Map<String, Batida> porChave = new HashMap<>();
		todas.forEach(b -> porChave.put(b.chave(), b));
		Map<UUID, Ajuste> ajustes = new HashMap<>();
		daJanela.forEach(a -> ajustes.put(a.id(), a));
		List<EntradaDoHistorico> entradas = new ArrayList<>();
		ajustes.values()
			.stream()
			.filter(a -> a.dia().equals(data))
			.forEach(a -> entradas.add(new EntradaDoHistorico(a.feitoEm(), a.autor(),
					descrever(a, porChave, ajustes) + (manuais.contains(a.id()) ? " · lançamento manual" : "") + " ("
							+ a.motivoNaTela() + ")")));
		Set<UUID> importacoes = new HashSet<>();
		doDia.stream().map(Batida::importacao).filter(java.util.Objects::nonNull).forEach(importacoes::add);
		for (UUID i : importacoes) {
			jdbc.sql("select importada_em, importada_por_nome from movia.ponto_importacao where id = ?")
				.param(i)
				.query((rs, n) -> new EntradaDoHistorico(rs.getObject("importada_em", OffsetDateTime.class).toInstant(),
						rs.getString("importada_por_nome"), "importou o arquivo do relógio"))
				.optional()
				.ifPresent(entradas::add);
		}
		entradas.sort(java.util.Comparator.comparing(EntradaDoHistorico::quando));
		return entradas;
	}

	private static String descrever(Ajuste a, Map<String, Batida> porChave, Map<UUID, Ajuste> ajustes) {
		return switch (a.tipo()) {
			case AjustesDoPonto.INCLUSAO -> "incluiu " + hora(a.quando());
			case AjustesDoPonto.CORRECAO -> "corrigiu " + horaDoAlvo(a, porChave) + " → " + hora(a.quando());
			case AjustesDoPonto.DESCONSIDERACAO -> "desconsiderou " + horaDoAlvo(a, porChave);
			default -> {
				Ajuste alvo = ajustes.get(a.alvo());
				yield alvo == null ? "desfez um ajuste" : "desfez: " + descrever(alvo, porChave, ajustes);
			}
		};
	}

	private static String horaDoAlvo(Ajuste a, Map<String, Batida> porChave) {
		Batida alvo = porChave.get(a.chaveDoAlvo());
		return alvo == null ? "a batida" : hora(alvo.quando());
	}

	// --- Importação (CA-1, CA-2, CA-7 e CA-10) ---

	/** Lê o arquivo e conta, sem gravar nada: o que o modal mostra antes de "Importar". */
	Resultado previa(String arquivo, byte[] conteudo) {
		LeitorDeAfd.Arquivo afd = ler(conteudo);
		return transacao.execute(s -> {
			Conferencia c = conferir(afd);
			return new Resultado(arquivo, afd.marcacoes().size(), c.novas().size(), c.repetidas(),
					c.naoReconhecidas(), c.naoReconhecidos(), c.emMesFechado());
		});
	}

	/** Grava as batidas novas dos motoristas reconhecidos e o registro da importação, com o histórico. */
	Resultado importar(String arquivo, byte[] conteudo) {
		LeitorDeAfd.Arquivo afd = ler(conteudo);
		UsuarioLogado usuario = UsuarioLogado.atual()
			.orElseThrow(() -> new IllegalStateException("Importação do ponto sem usuário"));
		UUID empresa = EmpresaContexto.atual()
			.orElseThrow(() -> new IllegalStateException("Importação do ponto sem empresa"));
		return transacao.execute(s -> {
			// Espera um fechamento em curso (047d): as batidas de um mês que acabou de fechar já são recusadas.
			trava.compartilhar();
			Conferencia c = conferir(afd);
			UUID id = UUID.randomUUID();
			LocalDate primeiro = afd.marcacoes().stream().map(x -> CalculoDoPonto.dia(x.quando())).min(LocalDate::compareTo)
				.orElse(null);
			LocalDate ultimo = afd.marcacoes().stream().map(x -> CalculoDoPonto.dia(x.quando())).max(LocalDate::compareTo)
				.orElse(null);
			String autor = usuario.adminDoSistema() ? "Equipe Movia" : usuario.nome();
			// As batidas entram primeiro (a chave estrangeira é diferida): o registro da importação nasce com as
			// contagens finais, tiradas do que o banco gravou de fato.
			int novas = 0;
			for (Nova n : c.novas()) {
				novas += jdbc.sql("""
						insert into movia.ponto_batida (id, empresa_id, motorista_id, marcada_em, relogio_serie, nsr,
						    importacao_id)
						values (?, ?, ?, ?, ?, ?, ?)
						on conflict (empresa_id, relogio_serie, nsr) do nothing""")
					.params(UUID.randomUUID(), empresa, n.motorista(), n.marcacao().quando().atOffset(ZoneOffset.UTC),
							afd.serie(), n.marcacao().nsr(), id)
					.update();
			}
			int repetidas = c.repetidas() + (c.novas().size() - novas);
			jdbc.sql("""
					insert into movia.ponto_importacao (id, empresa_id, arquivo, relogio_serie, importada_por,
					    importada_por_nome, primeiro_dia, ultimo_dia, lidas, novas, repetidas, nao_reconhecidas,
					    nao_reconhecidos, em_mes_fechado)
					values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, cast(? as jsonb), ?)""")
				.params(id, empresa, arquivo, afd.serie(), usuario.usuarioId(), autor, primeiro, ultimo,
						afd.marcacoes().size(), novas, repetidas, c.naoReconhecidas(), json(c.naoReconhecidos()),
						c.emMesFechado())
				.update();
			Resultado resultado = new Resultado(arquivo, afd.marcacoes().size(), novas, repetidas, c.naoReconhecidas(),
					c.naoReconhecidos(), c.emMesFechado());
			registro.registrar(ENTIDADE, id, Operacao.CRIACAO, List.of(),
					Map.of("arquivo", arquivo, "lidas", String.valueOf(resultado.lidas()), "novas",
							String.valueOf(novas), "repetidas", String.valueOf(repetidas), "naoReconhecidas",
							String.valueOf(c.naoReconhecidas()), "emMesFechado", String.valueOf(c.emMesFechado())));
			return resultado;
		});
	}

	private record Nova(UUID motorista, Marcacao marcacao) {
	}

	private record Conferencia(List<Nova> novas, int repetidas, int naoReconhecidas,
			List<NaoReconhecido> naoReconhecidos, int emMesFechado) {
	}

	/**
	 * Separa as marcações em novas, repetidas (já gravadas ou repetidas no arquivo), não reconhecidas e, das novas,
	 * as de um mês fechado (047d, RN-2), que não entram. O mês da batida é o do dia dela no horário de Brasília.
	 */
	private Conferencia conferir(LeitorDeAfd.Arquivo afd) {
		Map<YearMonth, Boolean> fechado = new HashMap<>();
		// Só as batidas de quem tem o cargo Motorista são gravadas; as do CPF de outro cargo entram como não
		// reconhecidas, com o aviso próprio (051b, RN-5).
		Map<String, UUID> porCpf = new HashMap<>();
		Set<String> outrosCargos = new HashSet<>();
		jdbc.sql("select id, cpf, movia.dirige(cargo_id) as dirige from movia.motorista").query(rs -> {
			if (rs.getBoolean("dirige")) {
				porCpf.put(rs.getString("cpf"), rs.getObject("id", UUID.class));
			}
			else {
				outrosCargos.add(LeitorDeAfd.mascarar(rs.getString("cpf")));
			}
		});
		Set<Long> gravados = new HashSet<>(jdbc.sql("select nsr from movia.ponto_batida where relogio_serie = ?")
			.param(afd.serie())
			.query(Long.class)
			.list());
		List<Nova> novas = new ArrayList<>();
		int repetidas = 0;
		int naoReconhecidas = 0;
		int emMesFechado = 0;
		Map<String, Integer> desconhecidos = new LinkedHashMap<>();
		for (Marcacao m : afd.marcacoes()) {
			UUID motorista = porCpf.get(m.cpf());
			if (motorista == null) {
				naoReconhecidas++;
				desconhecidos.merge(LeitorDeAfd.mascarar(m.cpf()), 1, Integer::sum);
			}
			else if (!gravados.add(m.nsr())) {
				repetidas++;
			}
			else if (fechado.computeIfAbsent(YearMonth.from(CalculoDoPonto.dia(m.quando())), x -> !trava.aberto(x))) {
				emMesFechado++;
			}
			else {
				novas.add(new Nova(motorista, m));
			}
		}
		List<NaoReconhecido> lista = desconhecidos.entrySet()
			.stream()
			.map(e -> new NaoReconhecido(e.getKey(), e.getValue(), outrosCargos.contains(e.getKey())))
			.toList();
		return new Conferencia(novas, repetidas, naoReconhecidas, lista, emMesFechado);
	}

	private static LeitorDeAfd.Arquivo ler(byte[] conteudo) {
		if (conteudo == null || conteudo.length == 0) {
			throw ProblemaDoPonto.semArquivo();
		}
		if (conteudo.length > LIMITE_DO_ARQUIVO) {
			throw ProblemaDoPonto.grandeDemais();
		}
		try {
			return LeitorDeAfd.ler(conteudo);
		}
		catch (LeitorDeAfd.Invalido e) {
			throw ProblemaDoPonto.naoEAfd();
		}
	}

	// --- Leituras ---

	/**
	 * Os motoristas do Ponto: quem tem o cargo Motorista e, para o passado não mudar (051b, RN-2), quem já tem batida
	 * ou ajuste gravado, mesmo que tenha deixado de ser Motorista.
	 */
	private List<Motorista> motoristas(UUID id) {
		String sql = """
				select m.id, m.nome, m.cpf from movia.motorista m
				 where (movia.dirige(m.cargo_id)
				        or exists (select 1 from movia.ponto_batida b where b.motorista_id = m.id)
				        or exists (select 1 from movia.ponto_ajuste a where a.motorista_id = m.id))"""
				+ (id == null ? "" : " and m.id = :id") + " order by m.nome";
		JdbcClient.StatementSpec spec = jdbc.sql(sql);
		if (id != null) {
			spec = spec.param("id", id);
		}
		return spec.query((rs, i) -> new Motorista(rs.getObject("id", UUID.class), rs.getString("nome"),
				rs.getString("cpf"))).list();
	}

	/** As batidas importadas e os ajustes de cada motorista, da janela do período com a margem. */
	private record Carga(List<Importada> importadas, List<Ajuste> ajustes) {
	}

	static final String SELECT_AJUSTE = """
			select id, motorista_id, dia, tipo, batida_id, alvo_ajuste_id, marcada_em, motivo, motivo_texto,
			       feito_por_nome, feito_em
			  from movia.ponto_ajuste""";

	private Map<UUID, Carga> cargas(UUID motorista, LocalDate inicio, LocalDate fim) {
		String sql = """
				select id, motorista_id, marcada_em, nsr, importacao_id from movia.ponto_batida
				 where marcada_em >= :de and marcada_em < :ate"""
				+ (motorista == null ? "" : " and motorista_id = :motorista") + " order by marcada_em";
		JdbcClient.StatementSpec spec = jdbc.sql(sql)
			.param("de", inicioDoDia(inicio.minusDays(MARGEM)))
			.param("ate", inicioDoDia(fim.plusDays(MARGEM + 1)));
		if (motorista != null) {
			spec = spec.param("motorista", motorista);
		}
		Map<UUID, Carga> porMotorista = new HashMap<>();
		spec.query((rs, i) -> new BatidaGravada(rs.getObject("motorista_id", UUID.class),
				new Importada(rs.getObject("id", UUID.class), rs.getObject("marcada_em", OffsetDateTime.class).toInstant(),
						rs.getLong("nsr"), rs.getObject("importacao_id", UUID.class))))
			.list()
			.forEach(b -> carga(porMotorista, b.motorista()).importadas().add(b.batida()));
		JdbcClient.StatementSpec ajustes = jdbc
			.sql(SELECT_AJUSTE + " where dia >= :de and dia <= :ate"
					+ (motorista == null ? "" : " and motorista_id = :motorista") + " order by feito_em")
			.param("de", inicio.minusDays(MARGEM))
			.param("ate", fim.plusDays(MARGEM));
		if (motorista != null) {
			ajustes = ajustes.param("motorista", motorista);
		}
		ajustes.query((rs, i) -> Map.entry(rs.getObject("motorista_id", UUID.class), ajuste(rs, i)))
			.list()
			.forEach(e -> carga(porMotorista, e.getKey()).ajustes().add(e.getValue()));
		return porMotorista;
	}

	private static Carga carga(Map<UUID, Carga> cargas, UUID motorista) {
		return cargas.computeIfAbsent(motorista, k -> new Carga(new ArrayList<>(), new ArrayList<>()));
	}

	private static Ajuste ajuste(java.sql.ResultSet rs, int i) throws java.sql.SQLException {
		OffsetDateTime quando = rs.getObject("marcada_em", OffsetDateTime.class);
		return new Ajuste(rs.getObject("id", UUID.class), rs.getObject("dia", LocalDate.class), rs.getString("tipo"),
				rs.getObject("batida_id", UUID.class), rs.getObject("alvo_ajuste_id", UUID.class),
				quando == null ? null : quando.toInstant(), rs.getString("motivo"), rs.getString("motivo_texto"),
				rs.getString("feito_por_nome"), rs.getObject("feito_em", OffsetDateTime.class).toInstant());
	}

	/** Todas as batidas de cada motorista, válidas e riscadas, depois dos ajustes (047b, RN-1). */
	private Map<UUID, List<Batida>> batidas(UUID motorista, LocalDate inicio, LocalDate fim) {
		Map<UUID, List<Batida>> porMotorista = new HashMap<>();
		cargas(motorista, inicio, fim)
			.forEach((m, c) -> porMotorista.put(m, AjustesDoPonto.aplicar(c.importadas(), c.ajustes())));
		return porMotorista;
	}

	/** As viagens concluídas, com saída e chegada reais (018f), sem as excluídas (RN-7). */
	private Map<UUID, List<Viagem>> viagens(UUID motorista, LocalDate inicio, LocalDate fim) {
		String sql = """
				select v.id, v.numero, v.motorista_id, l.codigo as linha, t.codigo as turno, v.saida_real, v.chegada_real
				  from movia.viagem v
				  left join movia.linha l on l.id = v.linha_id
				  left join movia.contrato_turno t on t.id = v.turno_id
				 where v.excluida_em is null and v.status = 'concluida' and v.motorista_id is not null
				   and v.saida_real is not null and v.chegada_real is not null
				   and v.saida_real < :ate and v.chegada_real > :de""" + (motorista == null ? "" : " and v.motorista_id = :motorista");
		JdbcClient.StatementSpec spec = jdbc.sql(sql)
			.param("de", inicioDoDia(inicio.minusDays(MARGEM)))
			.param("ate", inicioDoDia(fim.plusDays(MARGEM + 1)));
		if (motorista != null) {
			spec = spec.param("motorista", motorista);
		}
		Map<UUID, List<Viagem>> porMotorista = new HashMap<>();
		spec.query((rs, i) -> {
			String linha = rs.getString("linha");
			String turno = rs.getString("turno");
			String texto = linha == null ? null : (turno == null ? linha : linha + " " + turno);
			return new ViagemDoMotorista(rs.getObject("motorista_id", UUID.class),
					new Viagem(rs.getObject("id", UUID.class), String.format("%03d", rs.getInt("numero")), texto,
							rs.getObject("saida_real", OffsetDateTime.class).toInstant(),
							rs.getObject("chegada_real", OffsetDateTime.class).toInstant()));
		}).list().forEach(v -> porMotorista.computeIfAbsent(v.motorista(), k -> new ArrayList<>()).add(v.viagem()));
		return porMotorista;
	}

	/** A importação mais recente com batidas no mês (a barra do mês). */
	private UltimaImportacao ultimaImportacao(LocalDate inicio, LocalDate fim) {
		record Linha(UUID id, Instant quando, String autor, String arquivo, int lidas, int novas, int repetidas) {
		}
		return jdbc.sql("""
				select id, importada_em, importada_por_nome, arquivo, lidas, novas, repetidas
				  from movia.ponto_importacao
				 where primeiro_dia <= :fim and ultimo_dia >= :inicio
				 order by importada_em desc
				 limit 1""")
			.param("inicio", inicio)
			.param("fim", fim)
			.query((rs, i) -> new Linha(rs.getObject("id", UUID.class),
					rs.getObject("importada_em", OffsetDateTime.class).toInstant(), rs.getString("importada_por_nome"),
					rs.getString("arquivo"), rs.getInt("lidas"), rs.getInt("novas"), rs.getInt("repetidas")))
			.optional()
			.map(l -> new UltimaImportacao(l.quando(), l.autor(), l.arquivo(), l.lidas(), l.novas(), l.repetidas(),
					naoReconhecidos(l.id())))
			.orElse(null);
	}

	private List<NaoReconhecido> naoReconhecidos(UUID importacao) {
		return jdbc.sql("""
				select x->>'cpf' as cpf, (x->>'batidas')::int as batidas,
				       coalesce((x->>'outroCargo')::boolean, false) as outro_cargo
				  from movia.ponto_importacao i, jsonb_array_elements(i.nao_reconhecidos) x
				 where i.id = ?""")
			.param(importacao)
			.query((rs, i) -> new NaoReconhecido(rs.getString("cpf"), rs.getInt("batidas"), rs.getBoolean("outro_cargo")))
			.list();
	}

	// --- Conversões ---

	private static Totais totais(Motorista m, List<Dia> dias) {
		int comBatida = 0;
		int trabalhado = 0;
		int extraUtil = 0;
		int extraDomingo = 0;
		int noturno = 0;
		int incompletos = 0;
		int fora = 0;
		int infracoes = 0;
		for (Dia d : dias) {
			infracoes += d.infracoes().size();
			if (d.comBatida()) {
				comBatida++;
			}
			if (d.incompleto()) {
				incompletos++;
			}
			else if (d.trabalhado() != null) {
				trabalhado += d.trabalhado();
				extraUtil += d.extraUtil();
				extraDomingo += d.extraDomingo();
				noturno += d.noturno();
			}
			if (d.foraDoPonto()) {
				fora++;
			}
		}
		return new Totais(m.id(), m.nome(), LeitorDeAfd.mascarar(m.cpf()), comBatida, trabalhado, extraUtil,
				extraDomingo, noturno, incompletos, fora, infracoes);
	}

	/** As batidas válidas que o cálculo pôs no dia, na ordem dele. */
	private static List<Batida> validasDoDia(Dia d, List<Batida> todas) {
		Map<Instant, java.util.ArrayDeque<Batida>> porHora = new HashMap<>();
		todas.stream()
			.filter(Batida::valida)
			.forEach(b -> porHora.computeIfAbsent(b.quando(), k -> new java.util.ArrayDeque<>()).add(b));
		return d.batidas().stream().map(i -> porHora.get(i).poll()).toList();
	}

	/** As batidas tiradas do cálculo por um ajuste feito neste dia. */
	private static List<Batida> riscadasDoDia(Dia d, List<Batida> todas) {
		return todas.stream().filter(b -> !b.valida() && d.data().equals(b.diaDoAjuste())).toList();
	}

	private static DiaNaTela naTela(Dia d, List<Batida> todas) {
		Instant zero = inicioDoDia(d.data()).toInstant();
		List<BatidaNaTela> batidas = validasDoDia(d, todas).stream()
			.map(b -> new BatidaNaTela(hora(b.quando()), minutos(zero, b.quando()), b.origem() != null))
			.toList();
		List<String> riscadas = riscadasDoDia(d, todas).stream().map(b -> hora(b.quando())).toList();
		List<ParNaTela> pares = d.pares()
			.stream()
			.map(p -> new ParNaTela(minutos(zero, p.entrada()), minutos(zero, p.saida())))
			.toList();
		List<ViagemNaTela> viagens = d.viagens()
			.stream()
			.map(v -> new ViagemNaTela(v.viagem().id(), v.viagem().numero(), v.viagem().linha(), hora(v.viagem().saida()),
					hora(v.viagem().chegada()), minutos(zero, v.viagem().saida()), minutos(zero, v.viagem().chegada()),
					v.fora(), v.motivo()))
			.toList();
		List<InfracaoNaTela> infracoes = d.infracoes()
			.stream()
			.map(i -> new InfracaoNaTela(i.tipo(), i.selo(), i.frase()))
			.toList();
		return new DiaNaTela(d.data(), batidas, pares, d.incompleto(), d.trabalhado(), d.extraUtil(), d.extraDomingo(),
				d.noturno(), viagens, d.foraDoPonto(), riscadas, infracoes);
	}

	private static RegrasNaTela naTela(Regras r) {
		int seg = r.horaNoturna();
		return new RegrasNaTela(r.jornadaDiaria(), r.extraUtil(), r.extraDomingo(), hhmm(r.noturnoInicio()),
				hhmm(r.noturnoFim()), "%d:%02d".formatted(seg / 60, seg % 60));
	}

	private static String hhmm(int minutos) {
		return "%02d:%02d".formatted(minutos / 60, minutos % 60);
	}

	private static String hora(Instant instante) {
		return hhmm(instante.atZone(FUSO).toLocalTime().toSecondOfDay() / 60);
	}

	private static int minutos(Instant zero, Instant instante) {
		return (int) Duration.between(zero, instante).toMinutes();
	}

	private static OffsetDateTime inicioDoDia(LocalDate dia) {
		return dia.atStartOfDay(FUSO).toOffsetDateTime();
	}

	/** Os não reconhecidos em JSON; o CPF mascarado só tem dígitos, "*", "." e "-". */
	private static String json(List<NaoReconhecido> lista) {
		StringBuilder s = new StringBuilder("[");
		for (int i = 0; i < lista.size(); i++) {
			NaoReconhecido n = lista.get(i);
			if (i > 0) {
				s.append(',');
			}
			s.append("{\"cpf\":\"").append(n.cpf()).append("\",\"batidas\":").append(n.batidas());
			s.append(",\"outroCargo\":").append(n.outroCargo()).append('}');
		}
		return s.append(']').toString();
	}

}
