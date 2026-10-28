package br.com.movia.inicio.internal;

import java.text.NumberFormat;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

import org.springframework.stereotype.Component;

import br.com.movia.empresas.Acesso;
import br.com.movia.inicio.ContribuicaoDoInicio.Numero;
import br.com.movia.inicio.FotografiaDoInicio;
import br.com.movia.inicio.LugaresDoInicio;

/**
 * {@link FotografiaDoInicio} pela mesma montagem do {@code GET /api/inicio} (020, RN-4): os itens de "Precisa de
 * você agora" e os cartões Viagens de hoje, Frota e Vencimentos, com os números escritos como na tela
 * ({@code textoDoNumero} do frontend).
 */
@Component
class FotografiaPelaMontagem implements FotografiaDoInicio {

	/** Os cartões de "Hoje", na ordem do Início. */
	static final Set<String> CARTOES_DE_HOJE = Set.of(LugaresDoInicio.VIAGENS_DE_HOJE, LugaresDoInicio.FROTA,
			LugaresDoInicio.VENCIMENTOS);

	private final MontagemDoInicio montagem;

	FotografiaPelaMontagem(MontagemDoInicio montagem) {
		this.montagem = montagem;
	}

	@Override
	public Fotografia fotografar(Acesso acesso, Instant agora) {
		MontagemDoInicio.Inicio inicio = montagem.montar(acesso, agora, true);
		List<ItemDaFotografia> itens = new ArrayList<>();
		List<LinhaDaFotografia> hoje = new ArrayList<>();
		for (MontagemDoInicio.Cartao cartao : inicio.cartoes()) {
			if (LugaresDoInicio.PRECISA_DE_VOCE.equals(cartao.chave())) {
				cartao.itens().forEach(i -> itens.add(new ItemDaFotografia(i.rotulo(), i.texto(), i.severidade())));
			}
			else if (CARTOES_DE_HOJE.contains(cartao.chave())) {
				cartao.blocos()
					.stream()
					.filter(b -> !b.emBreve() && b.principal() != null)
					.findFirst()
					.ifPresent(b -> hoje.add(new LinhaDaFotografia(cartao.chave(), cartao.titulo(), texto(b))));
			}
		}
		return new Fotografia(inicio.empresa().nome(), List.copyOf(itens), List.copyOf(hoje));
	}

	/** "15 de 18 prontos · 3 parados: 1009 (oficina), …". */
	static String texto(MontagemDoInicio.BlocoDoCartao bloco) {
		List<String> partes = new ArrayList<>();
		partes.add(textoDoNumero(bloco.principal()));
		bloco.detalhes().stream().map(FotografiaPelaMontagem::textoDoNumero).filter(t -> !t.isEmpty()).forEach(partes::add);
		return String.join(" · ", partes);
	}

	/** "{valor} {rotulo}", sem o espaço quando o valor vem vazio ("Nenhum parado"), como a tela. */
	static String textoDoNumero(Numero n) {
		String valor = n.valorFormatado() != null ? n.valorFormatado()
				: NumberFormat.getIntegerInstance(Locale.forLanguageTag("pt-BR")).format(n.valor());
		return valor.isEmpty() ? n.rotulo() : valor + " " + n.rotulo();
	}

}
