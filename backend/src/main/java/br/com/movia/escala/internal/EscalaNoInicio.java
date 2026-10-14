package br.com.movia.escala.internal;

import java.time.LocalDateTime;
import java.util.List;

import org.springframework.stereotype.Component;

import br.com.movia.empresas.Perfil;
import br.com.movia.inicio.ContribuicaoDoInicio;
import br.com.movia.inicio.LugaresDoInicio;

/**
 * A escala no Início (015a, ADR-027; Home v2, 031). Só para quem abre a Escala (RN-8 da 015a), a gestão sem a
 * manutenção:
 * <ul>
 * <li>um item em "Precisa de você agora" por conflito bloqueante, com "Resolver na escala" para quem troca
 * (administrador, diretor e tráfego) e "Ver na escala" para o administrativo (015b, RN-13). "Bloqueante ·
 * escala" para veículo ou motorista e "Bloqueante · horário" para a sobreposição. O {@code desde} é a saída
 * da primeira viagem do conflito (depois da meia-noite, no dia seguinte), e o conflito do veículo ou do
 * motorista tem o assunto {@code veiculo-<id>} ou {@code motorista-<id>}, para o Início juntá-lo ao item do
 * documento. O resumo vem do conflito ("1009 escalado e na oficina", "viagem extra em conflito");</li>
 * <li>em "Agora na operação", o quadro "motoristas de reserva livres" (031, RN-11);</li>
 * <li>no "Diário de hoje" (031b, RN-2), uma linha por troca da escala de hoje, pela hora da troca: "<b>Ônibus
 * 1007</b> assume as viagens 031, 034 e 051 da linha 302" ou "<b>Adriano Gomes</b> assume a viagem 031 da linha
 * 302", com "Enviado" quando a troca foi marcada como enviada aos motoristas (015c) e "Não enviado" antes.</li>
 * </ul>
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
		String acao = pedido.perfil() == Perfil.ADMINISTRATIVO ? "Ver na escala" : "Resolver na escala";
		ServicoDaEscala.NoInicio doDia = servico.noInicio(pedido.hoje());
		List<Item> itens = doDia.conflitos()
			.stream()
			.map(c -> new Item(
					c.tipo() == CalculoDosConflitos.Tipo.SOBREPOSICAO ? "Bloqueante · horário" : "Bloqueante · escala",
					c.texto(), Severidade.BLOQUEANTE, acao, ROTA,
					pedido.hoje().atStartOfDay().plusMinutes(c.inicio()), LugaresDoInicio.SEM_MANUTENCAO, c.destaques(),
					c.tipo() == CalculoDosConflitos.Tipo.SOBREPOSICAO ? null : c.id(), c.continuacao(), c.resumo()))
			.toList();
		int livres = doDia.reservaLivres();
		Bloco reserva = new Bloco(LugaresDoInicio.AGORA_NA_OPERACAO, LugaresDoInicio.BLOCO_RESERVA, null,
				new Numero(livres, livres == 1 ? "motorista de reserva livre" : "motoristas de reserva livres",
						Severidade.POSITIVO, null),
				List.of(), List.of(), LugaresDoInicio.SEM_MANUTENCAO);
		List<Fato> diario = doDia.trocas().stream().map(EscalaNoInicio::fato).toList();
		return new Contribuicao(List.of(reserva), itens, diario);
	}

	static Fato fato(ServicoDaEscala.TrocaDoDia t) {
		String destaque = "veiculo".equals(t.tipo()) ? "Ônibus " + t.quem() : t.quem();
		String viagens = t.viagens().size() == 1 ? "a viagem " + t.viagens().getFirst()
				: "as viagens " + emLista(t.viagens());
		String linhas = t.linhas().size() == 1 ? "da linha " + t.linhas().getFirst() : "das linhas " + emLista(t.linhas());
		return new Fato(TipoDoFato.TROCA, LocalDateTime.ofInstant(t.quando(), ServicoDaEscala.FUSO), destaque,
				"assume " + viagens + " " + linhas, t.enviada() ? "Enviado" : "Não enviado",
				t.enviada() ? Severidade.POSITIVO : Severidade.CRITICO, LugaresDoInicio.SEM_MANUTENCAO, null);
	}

	/** "031", "031 e 034", "031, 034 e 051". */
	static String emLista(List<String> itens) {
		if (itens.size() == 1) {
			return itens.getFirst();
		}
		return String.join(", ", itens.subList(0, itens.size() - 1)) + " e " + itens.getLast();
	}

}
