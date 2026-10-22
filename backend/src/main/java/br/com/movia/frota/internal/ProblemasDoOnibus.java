package br.com.movia.frota.internal;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.stereotype.Component;

import br.com.movia.empresas.Perfil;
import br.com.movia.ocorrencias.OcorrenciasDoOnibus;
import br.com.movia.pendencias.AvisosDoOnibus;

/**
 * A aba Problemas da ficha do ônibus (demanda 037c, RN-1 a RN-3 e RN-20): as ocorrências (023) e os
 * problemas avisados (016b) dos últimos 90 dias, do mais recente para o mais antigo, cada um com a situação
 * da pílula. O aviso ligado a uma ocorrência que já está na lista não entra de novo: a ocorrência traz o
 * status dele (016c, RN-13). Aviso cancelado não entra. Cada item traz a OS ligada e a gravidade da
 * ocorrência, para a aba "Problemas e consertos" (demanda 042, RN-12).
 */
@Component
class ProblemasDoOnibus {

	/** "Nenhum problema nos últimos 90 dias." (RN-1 e RN-3). */
	static final int JANELA_EM_DIAS = 90;

	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");

	/**
	 * Um item da linha do tempo.
	 * @param origem {@code ocorrencia} ({@code /ocorrencias/<id>}) ou {@code aviso} ({@code /pendencias/<id>})
	 * @param data dia no horário de Brasília
	 * @param hora "HH:mm" no horário de Brasília
	 * @param tipo da ocorrência ({@code quebra}, {@code avaria}, …); nulo no aviso
	 * @param numero da ocorrência ("OC-0405"); nulo no aviso
	 * @param categoria nome da categoria do aviso ("Pneu furado"); nulo na ocorrência
	 * @param descricao a descrição da ocorrência ou a observação do aviso; nula sem
	 * @param situacao {@code aberto}, {@code andamento} ou {@code resolvido}
	 * @param os a OS ligada (RN-12 da 042): a da ocorrência; sem ela, a do aviso ligado à ocorrência; no
	 * aviso, a dele. Nula sem
	 * @param gravidade da ocorrência ({@code baixa}, {@code media}, {@code alta}); nula no aviso
	 */
	record Problema(String origem, UUID id, LocalDate data, String hora, String tipo, String numero,
			String categoria, String descricao, String situacao, UUID os, String gravidade) {

		LocalDateTime quando() {
			return data.atTime(LocalTime.parse(hora, HORA));
		}

	}

	private final OcorrenciasDoOnibus ocorrencias;
	private final AvisosDoOnibus avisos;
	private final Clock relogio;

	ProblemasDoOnibus(OcorrenciasDoOnibus ocorrencias, AvisosDoOnibus avisos, Optional<Clock> relogio) {
		this.ocorrencias = ocorrencias;
		this.avisos = avisos;
		this.relogio = relogio.orElse(Clock.system(ServicoDeOnibus.FUSO));
	}

	List<Problema> doOnibus(UUID veiculo, Perfil perfil) {
		LocalDate desde = LocalDate.now(relogio.withZone(ServicoDeOnibus.FUSO)).minusDays(JANELA_EM_DIAS);
		Instant inicio = desde.atStartOfDay(ServicoDeOnibus.FUSO).toInstant();
		List<Problema> itens = new ArrayList<>();
		List<AvisosDoOnibus.AvisoDoOnibus> doOnibus = avisos.doOnibus(veiculo, inicio);
		Map<UUID, UUID> osDoAvisoPorOcorrencia = new HashMap<>();
		doOnibus.stream()
			.filter(a -> a.ocorrenciaId() != null && a.osId() != null)
			.forEach(a -> osDoAvisoPorOcorrencia.putIfAbsent(a.ocorrenciaId(), a.osId()));
		ocorrencias.doOnibus(veiculo, desde, perfil).forEach(o -> {
			var r = o.resumo();
			UUID os = o.osId() != null ? o.osId() : osDoAvisoPorOcorrencia.get(r.id());
			itens.add(new Problema("ocorrencia", r.id(), r.data(), r.hora(), r.tipo(), r.numero(), null, o.descricao(),
					situacaoDaOcorrencia(r.status()), os, r.gravidade()));
		});
		Set<UUID> naLista = itens.stream().map(Problema::id).collect(Collectors.toSet());
		doOnibus.stream()
			.filter(a -> !"cancelada".equals(a.status()))
			.filter(a -> a.ocorrenciaId() == null || !naLista.contains(a.ocorrenciaId()))
			.forEach(a -> {
				ZonedDateTime quando = a.avisadaEm().atZone(ServicoDeOnibus.FUSO);
				itens.add(new Problema("aviso", a.id(), quando.toLocalDate(), quando.format(HORA), null, null,
						a.nomeDaCategoria(), a.observacao(), situacaoDoAviso(a.status()), a.osId(), null));
			});
		itens.sort(Comparator.comparing(Problema::quando).reversed());
		return itens;
	}

	/** RN-2: aberta → em aberto; em tratamento → em andamento; resolvida → resolvido. */
	static String situacaoDaOcorrencia(String status) {
		return switch (status) {
			case "resolvida" -> "resolvido";
			case "em_tratamento" -> "andamento";
			default -> "aberto";
		};
	}

	/** RN-2: aberto → em aberto; assumido ou em andamento → em andamento; resolvido → resolvido. */
	static String situacaoDoAviso(String status) {
		return switch (status) {
			case "resolvida" -> "resolvido";
			case "em_andamento" -> "andamento";
			default -> "aberto";
		};
	}

}
