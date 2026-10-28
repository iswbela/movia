package br.com.movia.documentos.internal;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.core.annotation.AnnotationAwareOrderComparator;
import org.springframework.stereotype.Component;

import br.com.movia.documentos.DonoTipo;
import br.com.movia.documentos.DonosComDocumentos;
import br.com.movia.documentos.FonteDeAlertas;
import br.com.movia.documentos.SituacaoDoDocumento;
import br.com.movia.empresas.Acesso;

/**
 * Os alertas que um perfil vê numa data, calculados na leitura: os de documento (016a, RN-1 a RN-5),
 * a partir dos donos ativos ({@link DonosComDocumentos}) e das faixas da empresa do contexto, e os das
 * outras fontes ({@link FonteDeAlertas}; 017a, as preventivas). É o único cálculo: a tela de Alertas,
 * o sino do topo e o cartão do Início usam este painel, para que os números batam. Nada é gravado.
 */
@Component
class PainelDeAlertas {

	/** Ordem dos grupos na tela: Vencido, Crítico, Atenção, Planejamento (sem data). */
	static final List<SituacaoDoDocumento> ORDEM = List.of(SituacaoDoDocumento.VENCIDO, SituacaoDoDocumento.CRITICO,
			SituacaoDoDocumento.ATENCAO, SituacaoDoDocumento.SEM_DATA);

	record AlertaDoDono(DonoTipo donoTipo, UUID donoId, String dono, ServicoDeDocumentos.Alerta alerta) {

		/** "Seguro APP/RC — ônibus 1003"; tipo não obrigatório com "(opcional)" (RN-4). */
		String texto() {
			return alerta.tipo() + (alerta.obrigatorio() ? "" : " (opcional)") + " — " + dono;
		}

		SituacaoDoDocumento situacao() {
			return alerta.situacao();
		}

	}

	/** Um alerta de outra fonte, com a categoria dela ("preventiva"). */
	record AlertaDeFonte(String categoria, FonteDeAlertas.Alerta alerta) {
	}

	/**
	 * @param alertas os de documento, por grupo e validade
	 * @param outros os das outras fontes, na ordem de cada fonte
	 */
	record Painel(List<AlertaDoDono> alertas, List<AlertaDeFonte> outros, int criticoDias, int atencaoDias) {

		long contar(SituacaoDoDocumento situacao) {
			return alertas.stream().filter(a -> a.situacao() == situacao).count()
					+ outros.stream().filter(a -> a.alerta().grupo() == situacao).count();
		}

		/** O número do sino: todos, de todos os grupos. */
		int total() {
			return alertas.size() + outros.size();
		}

	}

	private final ServicoDeDocumentos documentos;
	private final List<DonosComDocumentos> donos;
	private final List<FonteDeAlertas> fontes;

	PainelDeAlertas(ServicoDeDocumentos documentos, List<DonosComDocumentos> donos, List<FonteDeAlertas> fontes) {
		this.documentos = documentos;
		this.donos = donos;
		// A ordem das fontes não depende da ordem de injeção (016c): documentos, preventivas, avisos.
		List<FonteDeAlertas> ordenadas = new ArrayList<>(fontes);
		AnnotationAwareOrderComparator.sort(ordenadas);
		this.fontes = List.copyOf(ordenadas);
	}

	/** As fontes na ordem em que entram nos grupos. */
	List<FonteDeAlertas> fontes() {
		return fontes;
	}

	/**
	 * Os alertas dos donos que o perfil vê, por grupo e, no grupo, da validade mais antiga para a
	 * mais nova (os "sem data" por último, que estão no grupo próprio), e os das outras fontes, que a
	 * gestão inteira vê (017a, RN-9).
	 */
	Painel montar(Acesso acesso, LocalDate hoje) {
		List<AlertaDoDono> todos = new ArrayList<>();
		int critico = FaixasDeSeveridade.PADRAO.getCriticoDias();
		int atencao = FaixasDeSeveridade.PADRAO.getAtencaoDias();
		for (DonosComDocumentos d : donos) {
			if (!acesso.gestao() || !d.exige().stream().allMatch(acesso::pode)) {
				continue;
			}
			Map<UUID, String> ativos = d.ativos();
			ServicoDeDocumentos.AlertasComFaixas lidos = documentos.alertas(d.donoTipo(), ativos.keySet(), hoje);
			critico = lidos.criticoDias();
			atencao = lidos.atencaoDias();
			for (ServicoDeDocumentos.Alerta a : lidos.alertas()) {
				todos.add(new AlertaDoDono(d.donoTipo(), a.donoId(), ativos.get(a.donoId()), a));
			}
		}
		todos.sort(Comparator.comparingInt((AlertaDoDono a) -> ORDEM.indexOf(a.situacao()))
			.thenComparing(a -> a.alerta().validade(), Comparator.nullsLast(Comparator.naturalOrder()))
			.thenComparing(AlertaDoDono::texto));
		List<AlertaDeFonte> outros = new ArrayList<>();
		for (FonteDeAlertas f : fontes) {
			f.alertas(acesso, hoje).forEach(a -> outros.add(new AlertaDeFonte(f.categoria(), a)));
		}
		return new Painel(List.copyOf(todos), List.copyOf(outros), critico, atencao);
	}

}
