package br.com.movia.frota.internal;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import br.com.movia.auditoria.HistoricoDeRegistros;

/**
 * Cadastro de ônibus (demandas 005 e 006). Todos os perfis da gestão leem; só os administradores
 * (o da empresa e o do sistema, que entra com o perfil administrador) cadastram, editam,
 * desativam e reativam. A frota de uma empresa cabe numa resposta só: busca, filtros e paginação
 * da lista são feitos na tela.
 */
@RestController
@RequestMapping("/api/onibus")
class OnibusController {

	static final String SO_ADMINISTRADOR = "hasRole('ADMINISTRADOR')";

	record Onibus(UUID id, String prefixo, String placa, String tipo, String modelo, String carroceria, int ano,
			int lugares, Integer kmAtual, boolean arCondicionado, boolean acessibilidade, boolean ativo,
			Instant desativadoEm, String motivoDesativacao, int versao) {

		static Onibus de(Veiculo v) {
			return new Onibus(v.getId(), v.getPrefixo(), v.getPlaca(), v.getTipo(), v.getModelo(), v.getCarroceria(),
					v.getAno(), v.getLugares(), v.getKmAtual(), v.isArCondicionado(), v.isAcessibilidade(), v.isAtivo(),
					v.getDesativadoEm(), v.getMotivoDesativacao(), v.getVersao());
		}

	}

	record Edicao(int versao, String prefixo, String placa, String tipo, String modelo, String carroceria, Integer ano,
			Integer lugares, Integer kmAtual, Boolean arCondicionado, Boolean acessibilidade) {

		ServicoDeOnibus.Dados dados() {
			return new ServicoDeOnibus.Dados(prefixo, placa, tipo, modelo, carroceria, ano, lugares, kmAtual,
					arCondicionado, acessibilidade);
		}

	}

	record Desativacao(String motivo) {
	}

	record ResultadoDaEdicao(int mudancas, Onibus onibus) {
	}

	/** @param autorAdminDoSistema a tela mostra "(admin do sistema)" depois do nome (RN-13 da 007) */
	record EntradaDoHistorico(Instant ocorridoEm, String autorNome, boolean autorAdminDoSistema, String operacao,
			List<HistoricoDeRegistros.Alteracao> alteracoes, String motivo) {
	}

	record PaginaDoHistorico(List<EntradaDoHistorico> itens, int pagina, long total, boolean temMais) {
	}

	private final ServicoDeOnibus servico;

	OnibusController(ServicoDeOnibus servico) {
		this.servico = servico;
	}

	@GetMapping
	List<Onibus> listar() {
		return servico.listar().stream().map(Onibus::de).toList();
	}

	@GetMapping("/{id}")
	Onibus ficha(@PathVariable UUID id) {
		return Onibus.de(servico.buscar(id));
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	@PreAuthorize(SO_ADMINISTRADOR)
	Onibus cadastrar(@RequestBody ServicoDeOnibus.Dados dados) {
		return Onibus.de(servico.cadastrar(dados));
	}

	@PutMapping("/{id}")
	@PreAuthorize(SO_ADMINISTRADOR)
	ResultadoDaEdicao editar(@PathVariable UUID id, @RequestBody Edicao edicao) {
		int mudancas = servico.editar(id, edicao.versao(), edicao.dados());
		return new ResultadoDaEdicao(mudancas, Onibus.de(servico.buscar(id)));
	}

	@PostMapping("/{id}/desativar")
	@PreAuthorize(SO_ADMINISTRADOR)
	Map<String, String> desativar(@PathVariable UUID id, @RequestBody(required = false) Desativacao desativacao) {
		return Map.of("motivo", servico.desativar(id, desativacao == null ? null : desativacao.motivo()));
	}

	@PostMapping("/{id}/reativar")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	@PreAuthorize(SO_ADMINISTRADOR)
	void reativar(@PathVariable UUID id) {
		servico.reativar(id);
	}

	@GetMapping("/{id}/historico")
	PaginaDoHistorico historico(@PathVariable UUID id, @RequestParam(defaultValue = "0") int pagina,
			@RequestParam(defaultValue = "10") int tamanho) {
		HistoricoDeRegistros.Pagina p = servico.historico(id, Math.max(pagina, 0), Math.clamp(tamanho, 1, 50));
		List<EntradaDoHistorico> itens = p.itens()
			.stream()
			.map(e -> new EntradaDoHistorico(e.ocorridoEm(), e.autorNome(), e.autorAdminDoSistema(),
					e.operacao().codigo(), e.alteracoes(), e.motivo()))
			.toList();
		return new PaginaDoHistorico(itens, p.pagina(), p.total(), (long) (p.pagina() + 1) * p.tamanho() < p.total());
	}

}
