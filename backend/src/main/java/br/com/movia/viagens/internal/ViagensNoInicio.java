package br.com.movia.viagens.internal;

import java.util.List;

import org.springframework.stereotype.Component;

import br.com.movia.empresas.Permissao;
import br.com.movia.inicio.ContribuicaoDoInicio;
import br.com.movia.inicio.LugaresDoInicio;
import br.com.movia.viagens.ViagensDaEmpresa.Resumo;

/**
 * As viagens de hoje no Início (018a; design Home v2, 031):
 * <ul>
 * <li>cartão "Viagens de hoje": as concluídas "de {total} feitas", com "{em andamento} em andamento" e
 * "{atrasadas} chegaram atrasadas" (RN-7). Leva à aba Hoje; a manutenção vê os números sem link, porque não
 * abre a lista (018a, RN-6). O apoio do número é o total para a linha-resumo do topo ("53 viagens hoje",
 * RN-4);</li>
 * <li>em "Agora na operação", os quadros "em viagem" e "atrasadas hoje" (RN-11), com os mesmos números.</li>
 * </ul>
 * Os status são os gravados (018a, RN-8); "atrasadas" são as acima da tolerância; a cancelada (018b) fica
 * fora do total, como no design. Nenhum item em "Precisa de você agora".
 *
 * <p>No "Diário de hoje" (031b, RN-2): cada viagem concluída hoje acima da tolerância, pela chegada real,
 * "<b>Linha 302</b> chegou 41 min atrasada", com o selo "Atraso", para toda a gestão. O assunto
 * {@code viagem-<id>} tira a ocorrência de atraso da mesma viagem, que não repete o atraso.
 */
@Component
class ViagensNoInicio implements ContribuicaoDoInicio {

	static final String LISTA = "/viagens?aba=hoje";

	private final ServicoDeViagens servico;

	ViagensNoInicio(ServicoDeViagens servico) {
		this.servico = servico;
	}

	@Override
	public Contribuicao contribuir(PedidoDoInicio pedido) {
		List<Resumo> hoje = servico.doDia(pedido.hoje());
		String link = pedido.acesso().pode(Permissao.ACESSAR_VIAGENS) ? LISTA : null;
		// Como no design (vTotal), a cancelada não conta no total do dia.
		long total = hoje.stream().filter(v -> !"cancelada".equals(v.status())).count();
		long concluidas = hoje.stream().filter(v -> "concluida".equals(v.status())).count();
		long emAndamento = hoje.stream().filter(v -> "em_andamento".equals(v.status())).count();
		long atrasadas = hoje.stream().filter(Resumo::acimaDaTolerancia).count();

		Bloco cartao = new Bloco(LugaresDoInicio.VIAGENS_DE_HOJE, LugaresDoInicio.BLOCO_VIAGENS, null,
				new Numero(concluidas, "de " + total + (total == 1 ? " feita" : " feitas"), Severidade.NEUTRO, link, null,
						new Numero(total, total == 1 ? "viagem hoje" : "viagens hoje", Severidade.NEUTRO, null)),
				List.of(new Numero(emAndamento, "em andamento", Severidade.INFORMATIVO, null),
						new Numero(atrasadas, atrasadas == 1 ? "chegou atrasada" : "chegaram atrasadas",
								atrasadas > 0 ? Severidade.CRITICO : Severidade.NEUTRO, null)),
				List.of(), LugaresDoInicio.GESTAO);
		Bloco emViagem = new Bloco(LugaresDoInicio.AGORA_NA_OPERACAO, LugaresDoInicio.BLOCO_EM_VIAGEM, null,
				new Numero(emAndamento, "em viagem", Severidade.INFORMATIVO, null), List.of(), List.of(),
				LugaresDoInicio.GESTAO);
		Bloco atrasadasHoje = new Bloco(LugaresDoInicio.AGORA_NA_OPERACAO, LugaresDoInicio.BLOCO_ATRASADAS, null,
				new Numero(atrasadas, atrasadas == 1 ? "atrasada hoje" : "atrasadas hoje", Severidade.CRITICO, null),
				List.of(), List.of(), LugaresDoInicio.GESTAO);
		List<Fato> diario = servico.chegadasAtrasadas(pedido.hoje())
			.stream()
			.map(c -> new Fato(TipoDoFato.ATRASO, c.chegadaReal(), "Linha " + c.linha(),
					"chegou " + c.minutos() + " min atrasada", "Atraso", Severidade.CRITICO, LugaresDoInicio.GESTAO,
					Fato.daViagem(c.id())))
			.toList();
		return new Contribuicao(List.of(cartao, emViagem, atrasadasHoje), List.of(), diario);
	}

}
