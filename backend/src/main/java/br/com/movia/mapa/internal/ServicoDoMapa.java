package br.com.movia.mapa.internal;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.linhas.LinhasDaEmpresa;
import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * Monta o mapa (025 e 040), só leitura, numa transação somente leitura com a empresa do contexto: o RLS
 * isola as empresas. As linhas e os pontos vêm da {@link LinhasDaEmpresa} e as viagens, da
 * {@link ViagensDaEmpresa}. Em viagem = viagem de hoje com o status gravado "em andamento" (RN-2); a
 * posição é estimada pela {@link EstimativaDaPosicao}, e nunca pelo campo {@code posicao} da massa,
 * que simula um rastreador (RN-4).
 */
@Service
class ServicoDoMapa {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");

	/**
	 * @param agora "06:40", a hora da estimativa
	 * @param linhas as linhas com os pontos, para desenhar o trajeto do ônibus aberto, os trajetos em andamento
	 *        e a linha do endereço ({@code ?linha=101}); não ficam desenhadas o tempo todo (040)
	 * @param onibus a frota ativa inteira, cada um com a situação e o lugar no mapa (040, RN-1 e RN-2)
	 * @param locais a garagem e os pontos onde há ônibus parados (040, RN-2 e RN-9)
	 * @param garagemCadastrada sem ela, os ônibus da garagem ficam só na lista (040, RN-2)
	 */
	record Mapa(LocalDate dia, String agora, List<LinhaNoMapa> linhas, List<FrotaNoMapa.OnibusNoMapa> onibus,
			List<FrotaNoMapa.LocalNoMapa> locais, boolean garagemCadastrada) {
	}

	record LinhaNoMapa(UUID id, String codigo, String nome, UUID contratoId, String contrato, String cliente,
			List<PontoNoMapa> pontos) {
	}

	/** @param chegada o último ponto da linha: a portaria do cliente, com marcador próprio */
	record PontoNoMapa(int ordem, String nome, int minutosAntesDaChegada, BigDecimal latitude, BigDecimal longitude,
			boolean chegada) {
	}

	/**
	 * Um veículo em viagem.
	 * @param viagem o número da viagem no dia ("010")
	 * @param saida "HH:mm": a saída real ou, sem ela, a prevista (o início da estimativa)
	 * @param latitude nula quando a linha não tem ponto com coordenada (idem a longitude)
	 * @param pontoAnterior o último ponto por que passou; {@code proximoPonto} e {@code horaDoProximo}
	 *        são nulos no fim do trajeto
	 */
	record VeiculoNoMapa(UUID viagemId, String viagem, String veiculo, UUID linhaId, String linha, String turno,
			String sentido, String motorista, UUID contratoId, String cliente, String saida, String chegadaEstimada,
			int percentual, Double latitude, Double longitude, String pontoAnterior, String proximoPonto,
			String horaDoProximo) {
	}

	private final LinhasDaEmpresa linhas;
	private final ViagensDaEmpresa viagens;
	private final FrotaNoMapa frota;
	private final TransactionTemplate leitura;

	ServicoDoMapa(LinhasDaEmpresa linhas, ViagensDaEmpresa viagens, FrotaNoMapa frota,
			PlatformTransactionManager transacoes) {
		this.linhas = linhas;
		this.viagens = viagens;
		this.frota = frota;
		this.leitura = new TransactionTemplate(transacoes);
		this.leitura.setReadOnly(true);
	}

	/** As linhas com os pontos e onde está cada ônibus no instante {@code agora} (hora de Brasília). */
	Mapa montar(LocalDateTime agora) {
		return leitura.execute(s -> {
			Map<UUID, LinhasDaEmpresa.Linha> todas = linhas();
			List<LinhaNoMapa> noMapa = todas.values().stream().map(ServicoDoMapa::linhaNoMapa).toList();
			FrotaNoMapa.Frota daFrota = frota.montar(agora, todas, viagens.doDia(agora.toLocalDate()));
			return new Mapa(agora.toLocalDate(), agora.format(HORA), noMapa, daFrota.onibus(), daFrota.locais(),
					daFrota.garagemCadastrada());
		});
	}

	/** Só os veículos em viagem, para o Início. */
	List<VeiculoNoMapa> veiculos(LocalDateTime agora) {
		return leitura.execute(s -> emViagem(agora, linhas()));
	}

	private Map<UUID, LinhasDaEmpresa.Linha> linhas() {
		Map<UUID, LinhasDaEmpresa.Linha> todas = new LinkedHashMap<>();
		for (LinhasDaEmpresa.Resumo r : linhas.listar(null)) {
			linhas.buscar(r.id()).ifPresent(l -> todas.put(l.id(), l));
		}
		return todas;
	}

	private List<VeiculoNoMapa> emViagem(LocalDateTime agora, Map<UUID, LinhasDaEmpresa.Linha> todas) {
		LocalDate hoje = agora.toLocalDate();
		List<VeiculoNoMapa> veiculos = new ArrayList<>();
		for (ViagensDaEmpresa.Resumo v : viagens.doDia(hoje)) {
			if (!"em_andamento".equals(v.status())) {
				continue;
			}
			String inicioTexto = v.saidaReal() != null ? v.saidaReal() : v.saidaPrevista();
			if (inicioTexto == null) {
				continue;
			}
			LocalDateTime inicio = hoje.atTime(LocalTime.parse(inicioTexto));
			LinhasDaEmpresa.Linha linha = todas.get(v.linhaId());
			List<EstimativaDaPosicao.Ponto> pontos = linha == null ? List.of()
					: linha.pontos()
						.stream()
						.map(p -> new EstimativaDaPosicao.Ponto(p.ordem(), p.nome(), p.minutosAntesDaChegada(),
								p.latitude(), p.longitude()))
						.toList();
			EstimativaDaPosicao.Posicao posicao = EstimativaDaPosicao.estimar(pontos, "volta".equals(v.sentido()),
					inicio, duracao(v), agora);
			veiculos.add(new VeiculoNoMapa(v.id(), v.numero(), veiculoAtual(v), v.linhaId(), v.linha(), v.turno(),
					v.sentido(), v.motorista(), v.contratoId(), v.cliente(), inicioTexto,
					posicao.chegadaEstimada().format(HORA), posicao.percentual(), posicao.latitude(),
					posicao.longitude(), posicao.anterior(), posicao.proximo(),
					posicao.horaDoProximo() == null ? null : posicao.horaDoProximo().format(HORA)));
		}
		return veiculos;
	}

	/** Na viagem com trechos, o veículo é o do último trecho (RN-2, [HIPÓTESE]). */
	private String veiculoAtual(ViagensDaEmpresa.Resumo v) {
		return viagens.buscar(v.id())
			.map(ViagensDaEmpresa.Viagem::trechos)
			.filter(t -> !t.isEmpty())
			.map(t -> t.getLast().veiculo())
			.orElse(v.veiculo());
	}

	/** Chegada prevista − saída prevista, em minutos; passa da meia-noite quando a chegada é menor. */
	static int duracao(ViagensDaEmpresa.Resumo v) {
		if (v.saidaPrevista() == null || v.chegadaPrevista() == null) {
			return 0;
		}
		int saida = LocalTime.parse(v.saidaPrevista()).toSecondOfDay() / 60;
		int chegada = LocalTime.parse(v.chegadaPrevista()).toSecondOfDay() / 60;
		return Math.floorMod(chegada - saida, 24 * 60);
	}

	private static LinhaNoMapa linhaNoMapa(LinhasDaEmpresa.Linha l) {
		int ultima = l.pontos().stream().mapToInt(LinhasDaEmpresa.Ponto::ordem).max().orElse(0);
		return new LinhaNoMapa(l.id(), l.codigo(), l.nome(), l.contratoId(), l.contrato(), l.cliente(),
				l.pontos()
					.stream()
					.map(p -> new PontoNoMapa(p.ordem(), p.nome(), p.minutosAntesDaChegada(), p.latitude(),
							p.longitude(), p.ordem() == ultima))
					.toList());
	}

}
