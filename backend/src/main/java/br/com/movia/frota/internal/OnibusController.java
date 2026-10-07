package br.com.movia.frota.internal;

import java.util.List;
import java.util.UUID;

import org.springframework.data.domain.Sort;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Lista da frota da empresa da sessão (demanda 005). A frota de uma empresa de fretamento cabe
 * numa resposta só: a busca, os filtros, a ordenação e a paginação são feitos na tela, na hora.
 * O isolamento vem do banco (RLS): a consulta não filtra por empresa.
 */
@RestController
class OnibusController {

	record Onibus(UUID id, String prefixo, String placa, String tipo, String modelo, String carroceria, int ano,
			int lugares, Integer kmAtual, boolean arCondicionado, boolean acessibilidade, boolean ativo) {

		static Onibus de(Veiculo v) {
			return new Onibus(v.getId(), v.getPrefixo(), v.getPlaca(), v.getTipo(), v.getModelo(), v.getCarroceria(),
					v.getAno(), v.getLugares(), v.getKmAtual(), v.isArCondicionado(), v.isAcessibilidade(), v.isAtivo());
		}

	}

	private final Veiculos veiculos;
	private final TransactionTemplate transacao;

	OnibusController(Veiculos veiculos, TransactionTemplate transacao) {
		this.veiculos = veiculos;
		this.transacao = transacao;
	}

	@GetMapping("/api/onibus")
	List<Onibus> listar() {
		return transacao.execute(s -> veiculos.findAll(Sort.by("prefixo")).stream().map(Onibus::de).toList());
	}

}
