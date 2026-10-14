package br.com.movia.mapa.internal;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Component;

import br.com.movia.documentos.DocumentosDosDonos;
import br.com.movia.documentos.DonoTipo;
import br.com.movia.linhas.LinhasDaEmpresa;
import br.com.movia.manutencao.OnibusNaOficina;
import br.com.movia.pendencias.ProblemasQueImpedemRodar;
import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * Onde está cada ônibus ativo (040), calculado na leitura, na transação de quem chama e na empresa do
 * contexto. A situação é a primeira que valer desta ordem (RN-1, [HIPÓTESE]): em viagem (025, RN-2), parado
 * por documento (011a), na oficina (024, RN-3, ou aviso que impede rodar, 016b, RN-13), aguardando no destino
 * (a última viagem concluída hoje como veículo do último trecho) e na garagem. A posição (RN-2) é a estimada
 * da 025 para quem está em viagem, o último ponto do sentido para quem aguarda e o local da garagem para os
 * demais. Os textos da lista e do painel saem prontos daqui (RN-5 e RN-8).
 */
@Component
class FrotaNoMapa {

	static final String EM_VIAGEM = "em_viagem";
	static final String AGUARDANDO = "aguardando";
	static final String GARAGEM = "garagem";
	static final String OFICINA = "oficina";
	static final String DOCUMENTO = "documento";
	/** O id do local da garagem. */
	static final String LOCAL_DA_GARAGEM = "garagem";

	/** Quantas próximas viagens o painel mostra (RN-8). */
	static final int PROXIMAS = 4;

	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");
	private static final DateTimeFormatter DIA_E_MES = DateTimeFormatter.ofPattern("dd/MM");
	private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");
	private static final double RAIO_DA_TERRA_KM = 6371.0;

	/**
	 * Um ônibus ativo no mapa.
	 * @param tipo {@code onibus}, {@code micro} ou {@code van}
	 * @param ficha "Volkswagen 17.230 OD · Marcopolo Torino · 2019 · 44 lugares · com ar" (+ " · acessível")
	 * @param situacao {@code em_viagem}, {@code aguardando}, {@code garagem}, {@code oficina} ou {@code documento}
	 * @param linha a linha de hoje: a da viagem atual, a da última concluída ou a da próxima; nula na reserva
	 * @param resumo a linha cinza da lista ("Linha 101 · volta · chega 07:23", "Reserva livre")
	 * @param localId o local onde está parado; nulo em viagem ou sem coordenada (garagem não cadastrada)
	 * @param latitude nula quando não há onde pôr no mapa (idem a longitude)
	 * @param desde "05:40", "ontem, 08:00" ou "02/10": desde quando aguarda ou está na oficina
	 * @param motorista o da viagem atual, o da última (aguardando) ou o da próxima saída (garagem)
	 * @param chegouDe o fim de "Parado desde 05:50. …": "Chegou da linha 301 (ida das 05:10)"
	 * @param proximas as próximas viagens de hoje dele, até {@value #PROXIMAS}, pela saída prevista
	 */
	record OnibusNoMapa(UUID id, String prefixo, String placa, String tipo, String ficha, String situacao,
			String linha, String resumo, String localId, Double latitude, Double longitude, String desde,
			EmViagem viagem, Motorista motorista, String chegouDe, Oficina oficina, Documento documento,
			List<Proxima> proximas) {
	}

	/**
	 * A viagem em andamento (025, RN-3, e 040, RN-8).
	 * @param numero "010"
	 * @param linhaNome o nome da linha no sentido: na volta, invertido nos dois lados do "→"
	 * @param kmFaltando a soma das distâncias em linha reta até o fim; nula sem coordenadas
	 * @param rumo em graus, de 0 (norte) a 360, para onde aponta a seta do marcador
	 */
	record EmViagem(UUID viagemId, String numero, String linha, String linhaNome, String cliente, String sentido,
			String turno, String saida, String chegadaEstimada, long minutosParaChegar, int percentual,
			Integer kmFaltando, String proximoPonto, String horaDoProximo, Double rumo,
			List<PontoDoItinerario> itinerario) {
	}

	/** @param passado o ônibus já passou por ele */
	record PontoDoItinerario(String nome, String hora, Double latitude, Double longitude, boolean passado) {
	}

	/** @param telefone com DDD, só os números; nulo sem telefone */
	record Motorista(String nome, String telefone) {
	}

	/**
	 * @param os "OS-0241"; nula quando é só o aviso (016b)
	 * @param aviso a categoria do aviso que impede rodar, no meio da frase ("quebrou / não liga")
	 */
	record Oficina(UUID osId, String os, String descricao, UUID pendenciaId, String aviso) {
	}

	/** @param vencidoEm "30/09/2026" */
	record Documento(String tipo, String vencidoEm) {
	}

	/** @param linhaNome no sentido, como no cartão da viagem */
	record Proxima(UUID viagemId, String hora, String linha, String sentido, String turno, String linhaNome,
			String motorista) {
	}

	/**
	 * Onde os ônibus parados ficam (RN-2 e RN-9).
	 * @param id {@code garagem} ou o ponto da linha
	 * @param descricao a da garagem ou o cliente da linha (portaria e ponto)
	 */
	record LocalNoMapa(String id, String nome, String descricao, double latitude, double longitude,
			boolean garagem) {
	}

	/** @param garagemCadastrada a empresa tem o local da garagem (sem ele, "Local da garagem não cadastrado") */
	record Frota(List<OnibusNoMapa> onibus, List<LocalNoMapa> locais, boolean garagemCadastrada) {
	}

	private final LeituraDaFrota leitura;
	private final OnibusNaOficina oficina;
	private final ProblemasQueImpedemRodar problemas;
	private final DocumentosDosDonos documentos;

	FrotaNoMapa(LeituraDaFrota leitura, OnibusNaOficina oficina, ProblemasQueImpedemRodar problemas,
			DocumentosDosDonos documentos) {
		this.leitura = leitura;
		this.oficina = oficina;
		this.problemas = problemas;
		this.documentos = documentos;
	}

	Frota montar(LocalDateTime agora, Map<UUID, LinhasDaEmpresa.Linha> linhas,
			List<ViagensDaEmpresa.Resumo> doDia) {
		LocalDate hoje = agora.toLocalDate();
		List<LeituraDaFrota.Onibus> ativos = leitura.onibus();
		Optional<LeituraDaFrota.Garagem> garagem = leitura.garagem();
		Map<UUID, LeituraDaFrota.DetalheDaViagem> detalhes = leitura.detalhesDoDia(hoje);
		List<UUID> ids = ativos.stream().map(LeituraDaFrota.Onibus::id).toList();
		Map<UUID, DocumentosDosDonos.SituacaoDocumental> docs = ids.isEmpty() ? Map.of()
				: documentos.situacoes(DonoTipo.VEICULO, ids, hoje);
		Map<UUID, OnibusNaOficina.Passagem> naOficina = oficina.agora();
		Map<UUID, ProblemasQueImpedemRodar.Problema> avisos = problemas.veiculos();

		Set<UUID> motoristas = new HashSet<>();
		Set<UUID> outros = new HashSet<>();
		doDia.stream().map(ViagensDaEmpresa.Resumo::motoristaId).filter(Objects::nonNull).forEach(motoristas::add);
		detalhes.values().stream().map(LeituraDaFrota.DetalheDaViagem::primeiro).filter(Objects::nonNull)
			.forEach(outros::add);
		Map<UUID, String> telefones = leitura.telefones(motoristas);
		Map<UUID, String> prefixos = leitura.prefixos(outros);

		Map<String, LocalNoMapa> locais = new LinkedHashMap<>();
		garagem.ifPresent(g -> locais.put(LOCAL_DA_GARAGEM,
				new LocalNoMapa(LOCAL_DA_GARAGEM, g.nome(), g.descricao(), g.latitude(), g.longitude(), true)));

		List<OnibusNoMapa> noMapa = new ArrayList<>();
		for (LeituraDaFrota.Onibus o : ativos) {
			Contexto c = new Contexto(agora, linhas, detalhes, telefones, prefixos);
			noMapa.add(onibus(o, c, doDia, docs.get(o.id()), naOficina.get(o.id()), avisos.get(o.id()), garagem,
					locais));
		}
		// Só os locais com alguém parado, e a garagem sempre que cadastrada.
		Set<String> usados = new HashSet<>();
		noMapa.stream().map(OnibusNoMapa::localId).filter(Objects::nonNull).forEach(usados::add);
		List<LocalNoMapa> lista = locais.values()
			.stream()
			.filter(l -> l.garagem() || usados.contains(l.id()))
			.toList();
		return new Frota(noMapa, lista, garagem.isPresent());
	}

	private record Contexto(LocalDateTime agora, Map<UUID, LinhasDaEmpresa.Linha> linhas,
			Map<UUID, LeituraDaFrota.DetalheDaViagem> detalhes, Map<UUID, String> telefones,
			Map<UUID, String> prefixos) {

		/** O veículo que está com a viagem: o do último trecho ou, sem trechos, o da viagem (025, RN-2). */
		UUID veiculoAtual(ViagensDaEmpresa.Resumo v) {
			LeituraDaFrota.DetalheDaViagem d = detalhes.get(v.id());
			return d != null && d.ultimo() != null ? d.ultimo() : v.veiculoId();
		}

		Motorista motorista(ViagensDaEmpresa.Resumo v) {
			return v.motorista() == null ? null : new Motorista(v.motorista(), telefones.get(v.motoristaId()));
		}

	}

	private OnibusNoMapa onibus(LeituraDaFrota.Onibus o, Contexto c, List<ViagensDaEmpresa.Resumo> doDia,
			DocumentosDosDonos.SituacaoDocumental doc, OnibusNaOficina.Passagem passagem,
			ProblemasQueImpedemRodar.Problema aviso, Optional<LeituraDaFrota.Garagem> garagem,
			Map<String, LocalNoMapa> locais) {
		List<ViagensDaEmpresa.Resumo> comEle = doDia.stream()
			.filter(v -> o.id().equals(c.veiculoAtual(v)))
			.toList();
		Optional<ViagensDaEmpresa.Resumo> atual = comEle.stream()
			.filter(v -> "em_andamento".equals(v.status()))
			.findFirst();
		Optional<ViagensDaEmpresa.Resumo> ultima = comEle.stream()
			.filter(v -> "concluida".equals(v.status()))
			.max(Comparator.comparing((ViagensDaEmpresa.Resumo v) -> chegada(v, c)));
		List<ViagensDaEmpresa.Resumo> futuras = doDia.stream()
			.filter(v -> o.id().equals(v.veiculoId()) && "programada".equals(v.status()))
			.limit(PROXIMAS)
			.toList();
		List<Proxima> proximas = futuras.stream()
			.map(v -> new Proxima(v.id(), v.saidaPrevista(), v.linha(), v.sentido(), v.turno(),
					nomeNoSentido(c.linhas().get(v.linhaId()), v.sentido()), v.motorista()))
			.toList();
		String ficha = ficha(o);
		String linha = atual.map(ViagensDaEmpresa.Resumo::linha)
			.or(() -> ultima.map(ViagensDaEmpresa.Resumo::linha))
			.or(() -> futuras.stream().findFirst().map(ViagensDaEmpresa.Resumo::linha))
			.orElse(null);
		String proximaSaida = proximas.isEmpty() ? "Reserva livre"
				: "Sai " + proximas.getFirst().hora() + " · linha " + proximas.getFirst().linha();

		if (atual.isPresent()) {
			Estimada estimada = emViagem(atual.get(), c);
			EmViagem viagem = estimada.viagem();
			return new OnibusNoMapa(o.id(), o.prefixo(), o.placa(), o.tipo(), ficha, EM_VIAGEM, linha,
					"Linha " + viagem.linha() + " · " + viagem.sentido() + " · chega " + viagem.chegadaEstimada(),
					null, estimada.latitude(), estimada.longitude(), null, viagem, c.motorista(atual.get()), null,
					null, null, proximas);
		}
		LocalNoMapa naGaragem = garagem.isPresent() ? locais.get(LOCAL_DA_GARAGEM) : null;
		if (doc != null && doc.indisponivel() && !doc.vencidos().isEmpty()) {
			DocumentosDosDonos.Vencido vencido = doc.vencidos().getFirst();
			return parado(o, ficha, DOCUMENTO, linha, vencido.tipo() + " vencida", naGaragem, null, null, null,
					null, new Documento(vencido.tipo(), DATA.format(vencido.validade())), proximas);
		}
		if (passagem != null || aviso != null) {
			Oficina dados;
			String desde;
			String resumo;
			Optional<LeituraDaFrota.Os> os = passagem == null ? Optional.empty() : leitura.os(passagem.os());
			if (passagem != null) {
				desde = os.map(LeituraDaFrota.Os::abertura).map(a -> desde(a, c.agora())).orElse(null);
				dados = new Oficina(passagem.os(), passagem.numero(), os.map(LeituraDaFrota.Os::descricao).orElse(null),
						aviso == null ? null : aviso.pendencia(), aviso == null ? null : aviso.nomeDaCategoria());
				resumo = passagem.numero() + (desde == null ? "" : " · desde " + desde);
			}
			else {
				desde = desde(aviso.avisadaEm().atZone(ServicoDoMapa.FUSO).toLocalDateTime(), c.agora());
				dados = new Oficina(null, null, null, aviso.pendencia(), aviso.nomeDaCategoria());
				resumo = "Aviso: " + aviso.nomeDaCategoria() + " · desde " + desde;
			}
			return parado(o, ficha, OFICINA, linha, resumo, naGaragem, desde, null, null, dados, null, proximas);
		}
		if (ultima.isPresent()) {
			ViagensDaEmpresa.Resumo v = ultima.get();
			LocalNoMapa local = fimDoSentido(c.linhas().get(v.linhaId()), v.sentido());
			if (local != null) {
				locais.putIfAbsent(local.id(), local);
			}
			LocalDateTime chegada = chegada(v, c);
			String desde = chegada == null ? null : chegada.format(HORA);
			String nomeDoLocal = local == null ? "Destino da linha " + v.linha() : local.nome();
			return new OnibusNoMapa(o.id(), o.prefixo(), o.placa(), o.tipo(), ficha, AGUARDANDO, linha,
					nomeDoLocal + (desde == null ? "" : " · desde " + desde), local == null ? null : local.id(),
					local == null ? null : local.latitude(), local == null ? null : local.longitude(), desde, null,
					c.motorista(v), chegouDe(o, v, c), null, null, proximas);
		}
		return parado(o, ficha, GARAGEM, linha, proximaSaida, naGaragem, null,
				proximas.isEmpty() ? null : motoristaDaProxima(futuras.getFirst(), c), null, null, null, proximas);
	}

	private static OnibusNoMapa parado(LeituraDaFrota.Onibus o, String ficha, String situacao, String linha,
			String resumo, LocalNoMapa local, String desde, Motorista motorista, String chegouDe, Oficina oficina,
			Documento documento, List<Proxima> proximas) {
		return new OnibusNoMapa(o.id(), o.prefixo(), o.placa(), o.tipo(), ficha, situacao, linha, resumo,
				local == null ? null : local.id(), local == null ? null : local.latitude(),
				local == null ? null : local.longitude(), desde, null, motorista, chegouDe, oficina, documento,
				proximas);
	}

	private static Motorista motoristaDaProxima(ViagensDaEmpresa.Resumo v, Contexto c) {
		return c.motorista(v);
	}

	/**
	 * "Chegou da linha 301 (ida das 05:10)" ou, se cobriu a viagem no lugar de outro (trechos), "Cobriu a
	 * linha 302 no lugar do 1009", com "— chegou com 41 min de atraso" acima da tolerância.
	 */
	private static String chegouDe(LeituraDaFrota.Onibus o, ViagensDaEmpresa.Resumo v, Contexto c) {
		LeituraDaFrota.DetalheDaViagem d = c.detalhes().get(v.id());
		if (d != null && d.primeiro() != null && !o.id().equals(d.primeiro())) {
			String texto = "Cobriu a linha " + v.linha() + " no lugar do "
					+ c.prefixos().getOrDefault(d.primeiro(), "outro ônibus");
			return v.acimaDaTolerancia() ? texto + " — chegou com " + v.atrasoMin() + " min de atraso" : texto;
		}
		return "Chegou da linha " + v.linha() + " (" + v.sentido() + " das " + v.saidaPrevista() + ")";
	}

	/** A chegada real ou, sem ela, a prevista. */
	private static LocalDateTime chegada(ViagensDaEmpresa.Resumo v, Contexto c) {
		LeituraDaFrota.DetalheDaViagem d = c.detalhes().get(v.id());
		if (d != null && d.chegadaReal() != null) {
			return d.chegadaReal();
		}
		String prevista = v.chegadaPrevista() != null ? v.chegadaPrevista() : v.saidaPrevista();
		return prevista == null ? v.data().atStartOfDay() : v.data().atTime(LocalTime.parse(prevista));
	}

	/** "05:40" hoje, "ontem, 08:00" ou "02/10" (RN-5). */
	static String desde(LocalDateTime instante, LocalDateTime agora) {
		LocalDate dia = instante.toLocalDate();
		if (dia.equals(agora.toLocalDate())) {
			return instante.format(HORA);
		}
		if (dia.equals(agora.toLocalDate().minusDays(1))) {
			return "ontem, " + instante.format(HORA);
		}
		return instante.format(DIA_E_MES);
	}

	/** O último ponto do sentido (RN-2): a portaria na ida e o primeiro ponto da linha na volta. */
	private static LocalNoMapa fimDoSentido(LinhasDaEmpresa.Linha linha, String sentido) {
		if (linha == null || linha.pontos().isEmpty()) {
			return null;
		}
		Comparator<LinhasDaEmpresa.Ponto> ordem = Comparator.comparingInt(LinhasDaEmpresa.Ponto::ordem);
		LinhasDaEmpresa.Ponto fim = "volta".equals(sentido) ? linha.pontos().stream().min(ordem).orElseThrow()
				: linha.pontos().stream().max(ordem).orElseThrow();
		if (fim.latitude() == null || fim.longitude() == null) {
			return null;
		}
		double latitude = fim.latitude().doubleValue();
		double longitude = fim.longitude().doubleValue();
		String id = "ponto:" + fim.nome() + "@" + latitude + "," + longitude;
		return new LocalNoMapa(id, fim.nome(), linha.cliente(), latitude, longitude, false);
	}

	/** O nome da linha no sentido: na volta, invertido nos dois lados do "→" (RN-8). */
	static String nomeNoSentido(LinhasDaEmpresa.Linha linha, String sentido) {
		if (linha == null) {
			return null;
		}
		String nome = linha.nome();
		if (!"volta".equals(sentido) || !nome.contains("→")) {
			return nome;
		}
		String[] partes = nome.split("→");
		List<String> invertidas = new ArrayList<>();
		for (int i = partes.length - 1; i >= 0; i--) {
			invertidas.add(partes[i].trim());
		}
		return String.join(" → ", invertidas);
	}

	private static String ficha(LeituraDaFrota.Onibus o) {
		List<String> partes = new ArrayList<>();
		partes.add(o.modelo());
		if (o.carroceria() != null && !o.carroceria().isBlank()) {
			partes.add(o.carroceria());
		}
		partes.add(String.valueOf(o.ano()));
		partes.add(o.lugares() + " lugares");
		partes.add(o.arCondicionado() ? "com ar" : "sem ar");
		if (o.acessivel()) {
			partes.add("acessível");
		}
		return String.join(" · ", partes);
	}

	/** A viagem em andamento e a posição estimada dela (025, RN-3). */
	private record Estimada(EmViagem viagem, Double latitude, Double longitude) {
	}

	private static Estimada emViagem(ViagensDaEmpresa.Resumo v, Contexto c) {
		LocalDateTime agora = c.agora();
		LocalDate dia = v.data() == null ? agora.toLocalDate() : v.data();
		String inicioTexto = v.saidaReal() != null ? v.saidaReal() : v.saidaPrevista();
		LocalDateTime inicio = inicioTexto == null ? agora : dia.atTime(LocalTime.parse(inicioTexto));
		LinhasDaEmpresa.Linha linha = c.linhas().get(v.linhaId());
		List<EstimativaDaPosicao.Ponto> pontos = linha == null ? List.of()
				: linha.pontos()
					.stream()
					.map(p -> new EstimativaDaPosicao.Ponto(p.ordem(), p.nome(), p.minutosAntesDaChegada(),
							p.latitude(), p.longitude()))
					.toList();
		boolean volta = "volta".equals(v.sentido());
		EstimativaDaPosicao.Posicao posicao = EstimativaDaPosicao.estimar(pontos, volta, inicio,
				ServicoDoMapa.duracao(v), agora);
		double decorridos = Duration.between(inicio, agora).toSeconds() / 60.0;
		boolean noFim = posicao.percentual() >= 100;
		List<PontoDoItinerario> itinerario = EstimativaDaPosicao.itinerario(pontos, volta)
			.stream()
			.map(p -> new PontoDoItinerario(p.nome(), inicio.plusMinutes(p.minuto()).format(HORA), p.latitude(),
					p.longitude(), noFim || p.minuto() <= decorridos))
			.toList();
		Integer km = null;
		Double rumo = null;
		if (posicao.latitude() != null && posicao.longitude() != null) {
			double[] de = { posicao.latitude(), posicao.longitude() };
			double soma = 0;
			double[] atual = de;
			List<double[]> faltam = itinerario.stream()
				.filter(p -> !p.passado() && p.latitude() != null && p.longitude() != null)
				.map(p -> new double[] { p.latitude(), p.longitude() })
				.toList();
			for (double[] p : faltam) {
				soma += distanciaKm(atual, p);
				atual = p;
			}
			km = (int) Math.round(soma);
			List<double[]> comCoordenada = itinerario.stream()
				.filter(p -> p.latitude() != null && p.longitude() != null)
				.map(p -> new double[] { p.latitude(), p.longitude() })
				.toList();
			// Antes de sair, o ônibus está no primeiro ponto: a seta aponta para o seguinte.
			Optional<double[]> alvo = faltam.stream().filter(p -> distanciaKm(de, p) > 0.001).findFirst();
			if (alvo.isPresent()) {
				rumo = rumo(de, alvo.get());
			}
			else if (comCoordenada.size() > 1) {
				rumo = rumo(comCoordenada.get(comCoordenada.size() - 2), comCoordenada.getLast());
			}
		}
		long minutos = Math.max(0, Duration.between(agora, posicao.chegadaEstimada()).toMinutes());
		EmViagem viagem = new EmViagem(v.id(), v.numero(), v.linha(), nomeNoSentido(linha, v.sentido()), v.cliente(),
				v.sentido(), v.turno(), inicioTexto, posicao.chegadaEstimada().format(HORA), minutos,
				posicao.percentual(), km, posicao.proximo(),
				posicao.horaDoProximo() == null ? null : posicao.horaDoProximo().format(HORA), rumo, itinerario);
		return new Estimada(viagem, posicao.latitude(), posicao.longitude());
	}

	/** Distância em linha reta (haversine), em km. */
	static double distanciaKm(double[] a, double[] b) {
		double dLat = Math.toRadians(b[0] - a[0]);
		double dLon = Math.toRadians(b[1] - a[1]);
		double h = Math.pow(Math.sin(dLat / 2), 2)
				+ Math.cos(Math.toRadians(a[0])) * Math.cos(Math.toRadians(b[0])) * Math.pow(Math.sin(dLon / 2), 2);
		return 2 * RAIO_DA_TERRA_KM * Math.asin(Math.min(1, Math.sqrt(h)));
	}

	/** O rumo de a para b, em graus a partir do norte, no sentido horário. */
	static double rumo(double[] a, double[] b) {
		double la = Math.toRadians(a[0]);
		double lb = Math.toRadians(b[0]);
		double dLon = Math.toRadians(b[1] - a[1]);
		double y = Math.sin(dLon) * Math.cos(lb);
		double x = Math.cos(la) * Math.sin(lb) - Math.sin(la) * Math.cos(lb) * Math.cos(dLon);
		return (Math.toDegrees(Math.atan2(y, x)) + 360) % 360;
	}

}
