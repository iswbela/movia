package br.com.movia.manutencao.internal;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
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
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.manutencao.AberturaDeOs;

/**
 * Manutenção (demandas 024, 024b e 024c): o kanban das OS, o detalhe, o plano preventivo, a aba
 * Manutenção da ficha do ônibus e o histórico da OS, para os 5 perfis da gestão; abrir, editar,
 * corrigir custos, mover, concluir, cancelar e reabrir, só para administrador, diretor e manutenção
 * (024b RN-15, 024c RN-11). O cliente e o motorista recebem 403.
 */
@RestController
@RequestMapping("/api/manutencao")
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO', 'TRAFEGO', 'MANUTENCAO')")
class ManutencaoController {

	/** Quem mexe na OS (024b, RN-15). O admin do sistema entra como administrador. */
	private static final String MEXEM_NA_OS = "hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'MANUTENCAO')";

	/** @param de status que a tela conhece (RN-5); nulo não confere */
	record Mudanca(String de, String para) {
	}

	record ComMotivo(String de, String motivo) {
	}

	record Conclusao(String de, BigDecimal custoPecas, BigDecimal custoMaoObra, Integer km, String observacao) {
	}

	/** O painel "Nova OS" (024c RN-2). */
	record NovaOs(UUID onibus, String tipo, List<UUID> itensDoPlano, String descricao, String origem,
			String ocorrencia, String origemOutra, Boolean impedeRodar, String oficina, String oficinaNome,
			String responsavel, Instant previsao) {
	}

	/** O painel "Editar a OS-0241" (024c RN-6): {@code versao} é a que a tela abriu (RN-7). */
	record Edicao(Integer versao, String descricao, String origem, String ocorrencia, String origemOutra,
			Boolean impedeRodar, String oficina, String oficinaNome, String responsavel, Instant previsao,
			List<UUID> itensDoPlano) {
	}

	record Custos(Integer versao, BigDecimal custoPecas, BigDecimal custoMaoObra, String motivo) {
	}

	record EntradaDoHistorico(Instant ocorridoEm, String autorNome, String operacao,
			List<HistoricoDeRegistros.Alteracao> alteracoes, String motivo) {
	}

	record PaginaDoHistorico(List<EntradaDoHistorico> itens, int pagina, long total, boolean temMais) {
	}

	private final ServicoDeManutencao servico;
	private final AcoesNaOs acoes;
	private final AberturaEEdicaoDaOs abertura;

	ManutencaoController(ServicoDeManutencao servico, AcoesNaOs acoes, AberturaEEdicaoDaOs abertura) {
		this.servico = servico;
		this.acoes = acoes;
		this.abertura = abertura;
	}

	@GetMapping("/os")
	List<ServicoDeManutencao.OrdemDeServico> kanban() {
		return servico.doKanban();
	}

	@GetMapping("/os/{id}")
	ServicoDeManutencao.OrdemDeServico detalhe(@PathVariable UUID id) {
		return servico.buscar(id)
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "OS não encontrada."));
	}

	@GetMapping("/plano")
	List<ServicoDeManutencao.ItemDoPlano> plano() {
		return servico.plano();
	}

	@GetMapping("/onibus/{id}")
	ServicoDeManutencao.DoOnibus doOnibus(@PathVariable UUID id) {
		return servico.abaDoOnibus(id)
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Ônibus não encontrado."));
	}

	/** 024c RN-3: a OS aberta, como o detalhe a mostra. */
	@PostMapping("/os")
	@PreAuthorize(MEXEM_NA_OS)
	ServicoDeManutencao.OrdemDeServico abrir(@RequestBody NovaOs pedido) {
		return abertura.abrirOs(new AberturaDeOs.NovaOs(pedido.onibus(), pedido.tipo(), pedido.itensDoPlano(),
				pedido.descricao(), pedido.origem(), pedido.ocorrencia(), pedido.origemOutra(), pedido.impedeRodar(),
				pedido.oficina(), pedido.oficinaNome(), pedido.responsavel(), pedido.previsao()));
	}

	@PutMapping("/os/{id}")
	@PreAuthorize(MEXEM_NA_OS)
	AberturaEEdicaoDaOs.ResultadoDaEdicao editar(@PathVariable UUID id, @RequestBody Edicao pedido) {
		return abertura.editar(id, new AberturaEEdicaoDaOs.Edicao(pedido.versao(), pedido.descricao(), pedido.origem(),
				pedido.ocorrencia(), pedido.origemOutra(), pedido.impedeRodar(), pedido.oficina(), pedido.oficinaNome(),
				pedido.responsavel(), pedido.previsao(), pedido.itensDoPlano()));
	}

	@PostMapping("/os/{id}/custos")
	@PreAuthorize(MEXEM_NA_OS)
	AberturaEEdicaoDaOs.ResultadoDaEdicao corrigirCustos(@PathVariable UUID id, @RequestBody Custos pedido) {
		return abertura.corrigirCustos(id, new AberturaEEdicaoDaOs.CorrecaoDeCustos(pedido.versao(),
				pedido.custoPecas(), pedido.custoMaoObra(), pedido.motivo()));
	}

	@PostMapping("/os/{id}/mover")
	@PreAuthorize(MEXEM_NA_OS)
	ServicoDeManutencao.OrdemDeServico mover(@PathVariable UUID id, @RequestBody Mudanca pedido) {
		return acoes.mover(id, pedido.de(), pedido.para());
	}

	@PostMapping("/os/{id}/concluir")
	@PreAuthorize(MEXEM_NA_OS)
	AcoesNaOs.ResultadoDaConclusao concluir(@PathVariable UUID id, @RequestBody Conclusao pedido) {
		return acoes.concluir(id, new AcoesNaOs.Conclusao(pedido.de(), pedido.custoPecas(), pedido.custoMaoObra(),
				pedido.km(), pedido.observacao()));
	}

	@PostMapping("/os/{id}/cancelar")
	@PreAuthorize(MEXEM_NA_OS)
	ServicoDeManutencao.OrdemDeServico cancelar(@PathVariable UUID id, @RequestBody ComMotivo pedido) {
		return acoes.cancelar(id, pedido.de(), pedido.motivo());
	}

	@PostMapping("/os/{id}/reabrir")
	@PreAuthorize(MEXEM_NA_OS)
	ServicoDeManutencao.OrdemDeServico reabrir(@PathVariable UUID id, @RequestBody ComMotivo pedido) {
		return acoes.reabrir(id, pedido.de(), pedido.motivo());
	}

	/** RN-16: os 5 perfis veem; 404 para OS de outra empresa. */
	@GetMapping("/os/{id}/historico")
	PaginaDoHistorico historico(@PathVariable UUID id, @RequestParam(defaultValue = "0") int pagina,
			@RequestParam(defaultValue = "20") int tamanho) {
		HistoricoDeRegistros.Pagina p = acoes.historico(id, Math.max(pagina, 0), Math.clamp(tamanho, 1, 50));
		List<EntradaDoHistorico> itens = p.itens()
			.stream()
			.map(e -> new EntradaDoHistorico(e.ocorridoEm(), e.autorNome(), e.operacao().codigo(), e.alteracoes(),
					e.motivo()))
			.toList();
		return new PaginaDoHistorico(itens, p.pagina(), p.total(), (long) (p.pagina() + 1) * p.tamanho() < p.total());
	}

}
