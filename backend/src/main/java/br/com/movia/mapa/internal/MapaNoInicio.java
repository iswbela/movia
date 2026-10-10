package br.com.movia.mapa.internal;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Optional;

import org.springframework.stereotype.Component;

import br.com.movia.empresas.Perfil;
import br.com.movia.inicio.ContribuicaoDoInicio;
import br.com.movia.inicio.LugaresDoInicio;

/**
 * "Em viagem agora" no Início (025): quantos estão em viagem, uma linha por veículo ("Linha 101 ·
 * 1001", "chega 07:23" e a barra dos 43% do trajeto) e o mini mapa com os prefixos e "posição estimada às HH:MM". O cartão
 * leva ao Mapa; a manutenção vê os números e os prefixos sem link, porque não abre o Mapa (RN-5).
 * Nenhum item em "Precisa de você agora".
 */
@Component
class MapaNoInicio implements ContribuicaoDoInicio {

	static final String ROTA = "/mapa";
	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");

	private final ServicoDoMapa servico;
	private final Clock relogio;

	MapaNoInicio(ServicoDoMapa servico, Optional<Clock> relogio) {
		this.servico = servico;
		this.relogio = relogio.orElse(Clock.system(ServicoDoMapa.FUSO));
	}

	@Override
	public Contribuicao contribuir(PedidoDoInicio pedido) {
		LocalDateTime agora = LocalDateTime.ofInstant(relogio.instant(), ServicoDoMapa.FUSO);
		List<ServicoDoMapa.VeiculoNoMapa> veiculos = servico.veiculos(agora);
		String link = pedido.perfil() == Perfil.MANUTENCAO ? null : ROTA;
		List<Linha> lista = veiculos.stream()
			.map(v -> new Linha("Linha " + v.linha() + " · " + prefixo(v), "chega " + v.chegadaEstimada(),
					Severidade.INFORMATIVO, v.percentual()))
			.toList();
		List<Marcador> marcadores = veiculos.stream()
			.filter(v -> v.latitude() != null && v.longitude() != null)
			.map(v -> new Marcador(prefixo(v), v.latitude(), v.longitude(), v.percentual()))
			.toList();
		Bloco bloco = new Bloco(LugaresDoInicio.EM_VIAGEM_AGORA, LugaresDoInicio.BLOCO_EM_VIAGEM, null,
				new Numero(veiculos.size(), "em viagem", Severidade.INFORMATIVO, link), List.of(), lista,
				LugaresDoInicio.GESTAO, null, new MiniMapa("posição estimada às " + agora.format(HORA), marcadores));
		return new Contribuicao(List.of(bloco), List.of());
	}

	private static String prefixo(ServicoDoMapa.VeiculoNoMapa v) {
		return v.veiculo() == null ? "—" : v.veiculo();
	}

}
