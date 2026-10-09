package br.com.movia.documentos.internal;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Component;

import br.com.movia.documentos.DonoTipo;
import br.com.movia.documentos.DonosComDocumentos;
import br.com.movia.documentos.SituacaoDoDocumento;
import br.com.movia.empresas.Perfil;

/**
 * Os alertas de documento que um perfil vê numa data (016a, RN-1 a RN-5), calculados na leitura a
 * partir dos donos ativos ({@link DonosComDocumentos}) e das faixas da empresa do contexto. É o
 * único cálculo: a tela de Alertas, o sino do topo e o cartão do Início usam esta lista, para que os
 * números batam. Nada é gravado.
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

	record Painel(List<AlertaDoDono> alertas, int criticoDias, int atencaoDias) {

		long contar(SituacaoDoDocumento situacao) {
			return alertas.stream().filter(a -> a.situacao() == situacao).count();
		}

	}

	private final ServicoDeDocumentos documentos;
	private final List<DonosComDocumentos> donos;

	PainelDeAlertas(ServicoDeDocumentos documentos, List<DonosComDocumentos> donos) {
		this.documentos = documentos;
		this.donos = donos;
	}

	/**
	 * Os alertas dos donos que o perfil vê, por grupo e, no grupo, da validade mais antiga para a
	 * mais nova (os "sem data" por último, que estão no grupo próprio).
	 */
	Painel montar(Perfil perfil, LocalDate hoje) {
		List<AlertaDoDono> todos = new ArrayList<>();
		int critico = FaixasDeSeveridade.PADRAO.getCriticoDias();
		int atencao = FaixasDeSeveridade.PADRAO.getAtencaoDias();
		for (DonosComDocumentos d : donos) {
			if (!d.perfis().contains(perfil)) {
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
		return new Painel(List.copyOf(todos), critico, atencao);
	}

}
