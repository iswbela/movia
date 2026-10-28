package br.com.movia.pendencias.internal;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

import org.springframework.stereotype.Component;

import br.com.movia.empresas.Permissao;
import br.com.movia.inicio.LugaresDoInicio;
import br.com.movia.inicio.ContribuicaoDoInicio;

/**
 * A conferência de prazos de hoje que falhou ou está atrasada, em "Precisa de você agora" (017b, RN-16;
 * ADR-027), só para o administrador e o diretor, que podem "Conferir agora". Some quando uma conferência
 * conclui. As pendências de prazo não viram itens (RN-22).
 */
@Component
class ConferenciaNoInicio implements ContribuicaoDoInicio {

	static final String ROTULO = "Sistema · prazos";
	static final String TEXTO = "A conferência de prazos de hoje não terminou. Os responsáveis podem estar desatualizados.";
	/** A frase curta do cartão "Precisa de atenção" e das Notificações (031, RN-6). */
	static final String RESUMO = "conferência de prazos não terminou";
	static final Set<Permissao> PERFIS = Set.of(Permissao.CONFERIR_PRAZOS);

	private final ConferenciaDePrazos conferencia;

	ConferenciaNoInicio(ConferenciaDePrazos conferencia) {
		this.conferencia = conferencia;
	}

	@Override
	public Contribuicao contribuir(PedidoDoInicio pedido) {
		if (!LugaresDoInicio.ve(PERFIS, pedido.acesso())) {
			return Contribuicao.VAZIA;
		}
		ConferenciaDePrazos.Situacao s = conferencia.situacao();
		if (!s.precisaDeAviso()) {
			return Contribuicao.VAZIA;
		}
		LocalDateTime desde = s.desde() == null ? null : LocalDateTime.ofInstant(s.desde(), ServicoDePendencias.FUSO);
		return new Contribuicao(List.of(), List.of(new Item(ROTULO, TEXTO, Severidade.ATENCAO, "Ver alertas", "/alertas",
				desde, PERFIS, List.of(), null, null, RESUMO)));
	}

}
