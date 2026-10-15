package br.com.movia.documentos;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * As linhas de Alertas que viram pendência de prazo (017b, RN-6), pelo mesmo cálculo da tela: os
 * documentos e as preventivas em Vencido, Crítico ou Atenção, com o id da fonte (o documento ou o item
 * do plano). Planejamento fica de fora. A "Conferência de prazos" (módulo {@code pendencias}) compara
 * estas linhas com as pendências abertas; o painel da pendência mostra a situação agora da fonte. Tudo
 * na empresa do contexto (o RLS isola) e calculado na leitura: nada é gravado aqui.
 */
public interface PrazosDosAlertas {

	/** A categoria do documento (016a). */
	String DOCUMENTO = "documento";
	/** A categoria da preventiva (017a). */
	String PREVENTIVA = "preventiva";

	/**
	 * Uma linha de Alertas fora de Planejamento.
	 * @param categoria {@link #DOCUMENTO} ou {@link #PREVENTIVA}
	 * @param fonte o id do documento ou do item do plano
	 * @param grupo {@code VENCIDO}, {@code CRITICO} ou {@code ATENCAO}
	 * @param texto "Seguro APP/RC — ônibus 1003", como na linha
	 * @param prazo "vence em 9 dias", "vencida há 1.200 km", como na linha
	 * @param data a data embaixo do prazo; nula quando há {@code complemento}
	 * @param complemento "por km"; nulo no documento
	 * @param detalhe o que é próprio da categoria (na preventiva, o item do plano com a OS aberta)
	 * @param resumo o prazo no texto do histórico: "seguro APP/RC vence em 15/10/2026"
	 */
	record Prazo(String categoria, UUID fonte, DonoTipo donoTipo, UUID donoId, SituacaoDoDocumento grupo,
			String texto, String prazo, LocalDate data, String complemento, Object detalhe, String resumo) {
	}

	/**
	 * Por que a fonte saiu da janela (RN-9).
	 * @param cancelada {@code true} quando a pendência fica Cancelada (tipo desativado, item fora do
	 *        plano); senão, Resolvida
	 * @param texto "Documento renovado: nova validade 30/09/2027."
	 */
	record Saida(boolean cancelada, String texto) {
	}

	/** As linhas de documento e de preventiva fora de Planejamento, de todos os donos ativos, no dia. */
	List<Prazo> prazos(LocalDate hoje);

	/** A linha da fonte no dia; vazia quando a fonte está fora da janela (em dia, renovada, desativada). */
	Optional<Prazo> prazo(String categoria, UUID fonte, LocalDate hoje);

	/**
	 * Por que a fonte não está mais na janela, no dia. O dono desativado fica com quem conhece o alvo da
	 * pendência (ela já tem o ônibus ou o motorista).
	 */
	Saida saida(String categoria, UUID fonte, LocalDate hoje);

	/** O dia de hoje em São Paulo, pelo relógio da aplicação. */
	LocalDate hoje();

}
