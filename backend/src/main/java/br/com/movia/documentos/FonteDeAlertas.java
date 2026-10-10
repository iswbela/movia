package br.com.movia.documentos;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Outro módulo que põe alertas na tela de Alertas, no sino e no cartão do Início (017a: a manutenção,
 * com as preventivas vencidas e próximas). O {@code documentos} recebe as fontes por injeção e não
 * conhece quem as implementa (como {@link DonosComDocumentos}, ADR-027). Tudo é calculado na leitura:
 * nada é gravado.
 */
public interface FonteDeAlertas {

	/** O chip de categoria da tela ("preventiva"). */
	String categoria();

	/**
	 * Os alertas da empresa do contexto (o RLS isola), no dia dado, já na ordem em que aparecem dentro
	 * de cada grupo. Entram nos grupos depois dos documentos.
	 */
	List<Alerta> alertas(LocalDate hoje);

	/**
	 * Um alerta de outra categoria.
	 * @param grupo o grupo da tela: {@code VENCIDO}, {@code CRITICO}, {@code ATENCAO} ou {@code SEM_DATA}
	 * @param texto "Alinhamento e balanceamento — ônibus 1003"
	 * @param prazo "vencida há 1.200 km"
	 * @param data a data que aparece embaixo do prazo; nula quando há {@code complemento}
	 * @param complemento o texto embaixo do prazo quando não há data ("por km")
	 * @param detalhe o que é próprio da categoria, para os atalhos da tela (na preventiva, o item do plano)
	 */
	record Alerta(SituacaoDoDocumento grupo, String texto, String prazo, LocalDate data, String complemento,
			DonoTipo donoTipo, UUID donoId, Object detalhe) {
	}

}
