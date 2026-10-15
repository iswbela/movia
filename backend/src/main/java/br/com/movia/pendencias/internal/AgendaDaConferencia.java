package br.com.movia.pendencias.internal;

import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Quando a "Conferência de prazos" roda sozinha (017b, RN-2), em {@code America/Sao_Paulo}, com os horários
 * em configuração ({@code movia.prazos.conferencia.*}; {@code -} desliga, como nos testes):
 * <ul>
 * <li>todo dia às 04:30, em todas as empresas ativas, antes do resumo diário das 05:00 (020);</li>
 * <li>de hora em hora, das 05:30 às 23:30, só nas empresas sem conferência concluída no dia: cobre a falha e
 * a aplicação fora do ar às 04:30, inclusive no dia da subida;</li>
 * <li>às 06:00, uma linha de erro no log com a quantidade e os códigos das empresas ativas com a conferência
 * de hoje atrasada ou com falha (RN-18).</li>
 * </ul>
 */
@Component
class AgendaDaConferencia {

	private static final Logger log = LoggerFactory.getLogger(AgendaDaConferencia.class);
	private static final String FUSO = "America/Sao_Paulo";

	private final ConferenciaDePrazos conferencia;

	AgendaDaConferencia(ConferenciaDePrazos conferencia) {
		this.conferencia = conferencia;
	}

	@Scheduled(cron = "${movia.prazos.conferencia.diaria:0 30 4 * * *}", zone = FUSO)
	void diaria() {
		conferencia.conferirTodas(ConferenciaDePrazos.Inicio.AGENDADA);
	}

	@Scheduled(cron = "${movia.prazos.conferencia.repeticao:0 30 5-23 * * *}", zone = FUSO)
	void repeticao() {
		conferencia.conferirTodas(ConferenciaDePrazos.Inicio.REPETICAO);
	}

	@Scheduled(cron = "${movia.prazos.conferencia.alarme:0 0 6 * * *}", zone = FUSO)
	void alarme() {
		alertarAtrasadas();
	}

	/** As empresas atrasadas ou com falha, no log de erro; nada quando todas estão em dia (RN-18). */
	List<String> alertarAtrasadas() {
		List<String> codigos = conferencia.situacaoDasEmpresas()
			.entrySet()
			.stream()
			.filter(e -> "falhou".equals(e.getValue()) || "atrasada".equals(e.getValue()))
			.map(Map.Entry::getKey)
			.toList();
		if (!codigos.isEmpty()) {
			log.error("Conferência de prazos atrasada ou com falha em {} empresa(s) ativa(s): {}", codigos.size(),
					String.join(", ", codigos));
		}
		return codigos;
	}

}
