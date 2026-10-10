package br.com.movia.documentos;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import br.com.movia.empresas.Perfil;

/**
 * Outro módulo que põe alertas na tela de Alertas, no sino e no cartão do Início (017a: a manutenção,
 * com as preventivas vencidas e próximas). O {@code documentos} recebe as fontes por injeção e não
 * conhece quem as implementa (como {@link DonosComDocumentos}, ADR-027). Tudo é calculado na leitura:
 * nada é gravado.
 *
 * <p>A ordem das fontes é explícita (016c): cada uma se anota com {@code @Order} e uma das constantes
 * abaixo, e o painel as ordena por ela. Dentro de cada grupo: documentos, preventivas e avisos.
 */
public interface FonteDeAlertas {

	/** A posição das preventivas (017a) entre as fontes. */
	int ORDEM_PREVENTIVAS = 10;
	/** A posição dos avisos de problema (016c) entre as fontes: depois das preventivas. */
	int ORDEM_PROBLEMAS = 20;

	/** O chip de categoria da tela ("preventiva"). */
	String categoria();

	/**
	 * Os alertas da empresa do contexto (o RLS isola), no dia dado, já na ordem em que aparecem dentro
	 * de cada grupo. Entram nos grupos depois dos documentos.
	 */
	List<Alerta> alertas(LocalDate hoje);

	/**
	 * Os alertas que o perfil vê (016c: a manutenção só vê os avisos de ônibus). Sem regra de perfil, os de
	 * {@link #alertas(LocalDate)}, que a gestão inteira vê.
	 */
	default List<Alerta> alertas(Perfil perfil, LocalDate hoje) {
		return alertas(hoje);
	}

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
