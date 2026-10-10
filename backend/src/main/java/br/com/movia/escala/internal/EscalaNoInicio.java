package br.com.movia.escala.internal;

import java.util.List;

import org.springframework.stereotype.Component;

import br.com.movia.inicio.ContribuicaoDoInicio;
import br.com.movia.inicio.LugaresDoInicio;

/**
 * Os conflitos da escala no Início (015a, ADR-027): um item em "Precisa de você agora" por conflito
 * bloqueante, com "Ver na escala" [HIPÓTESE: o design diz "Resolver na escala", que é da 015b].
 * "Bloqueante · escala" para veículo ou motorista e "Bloqueante · horário" para a sobreposição. Só
 * para quem abre a Escala (RN-8); nenhum bloco novo. O {@code desde} é a saída da primeira viagem do
 * conflito (depois da meia-noite, no dia seguinte), e o conflito do veículo ou do motorista tem o assunto
 * {@code veiculo-<id>} ou {@code motorista-<id>}, para o Início juntá-lo ao item do documento.
 */
@Component
class EscalaNoInicio implements ContribuicaoDoInicio {

	static final String ROTA = "/escala";

	private final ServicoDaEscala servico;

	EscalaNoInicio(ServicoDaEscala servico) {
		this.servico = servico;
	}

	@Override
	public Contribuicao contribuir(PedidoDoInicio pedido) {
		if (!LugaresDoInicio.SEM_MANUTENCAO.contains(pedido.perfil())) {
			return Contribuicao.VAZIA;
		}
		List<Item> itens = servico.conflitos(pedido.hoje())
			.stream()
			.map(c -> new Item(
					c.tipo() == CalculoDosConflitos.Tipo.SOBREPOSICAO ? "Bloqueante · horário" : "Bloqueante · escala",
					c.texto(), Severidade.BLOQUEANTE, "Ver na escala", ROTA,
					pedido.hoje().atStartOfDay().plusMinutes(c.inicio()), LugaresDoInicio.SEM_MANUTENCAO, c.destaques(),
					c.tipo() == CalculoDosConflitos.Tipo.SOBREPOSICAO ? null : c.id(), c.continuacao()))
			.toList();
		return new Contribuicao(List.of(), itens);
	}

}
