package br.com.movia.contratos.internal;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import br.com.movia.empresas.Permissao;
import br.com.movia.empresas.Pode;
import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.contratos.ContratosDaEmpresa;

/**
 * Clientes e contratos (demandas 014a e 014c). Veem administrador, diretor, administrativo e tráfego; o
 * tráfego não vê os valores de cobrança, glosa e reajuste, que são financeiro (014a RN-3). Cadastrar,
 * editar, encerrar, cancelar o encerramento, desativar e reativar e ver o histórico, só administrador,
 * diretor e administrativo (014c RN-20); o admin do sistema entra como administrador.
 */
@RestController
@RequestMapping("/api/contratos")
@PreAuthorize(ContratosController.VEEM)
class ContratosController {

	static final String VEEM = Pode.ACESSAR_CLIENTES;
	static final String ALTERAM = Pode.EDITAR_CONTRATOS;
	/** O histórico do contrato, 10 por vez (RN-24). */
	static final int ENTRADAS_POR_PAGINA = 10;

	record ComVersao(Integer versao, String motivo) {
	}

	record Encerramento(Integer versao, LocalDate data, String motivo) {
	}

	record EdicaoDoCliente(Integer versao, String nome, String cnpj, String cidade, String contatoNome,
			String contatoCargo, String contatoTelefone, String contatoEmail) {

		CadastroDeClientes.Dados dados() {
			return new CadastroDeClientes.Dados(nome, cnpj, cidade, contatoNome, contatoCargo, contatoTelefone,
					contatoEmail);
		}

	}

	/** @param entidade "contrato" ou "cliente" (o selo "Cliente" na tela, RN-24) */
	record EntradaDoHistorico(Instant ocorridoEm, String autorNome, String entidade, String operacao,
			List<HistoricoDeRegistros.Alteracao> alteracoes, Map<String, String> detalhe, String motivo) {
	}

	record PaginaDoHistorico(List<EntradaDoHistorico> itens, int pagina, long total, boolean temMais) {
	}

	private final ContratosDaEmpresa contratos;
	private final ServicoDeContratos leitura;
	private final CadastroDeClientes clientes;
	private final CadastroDeContratos cadastro;
	private final HistoricoDeRegistros historico;
	private final TransactionTemplate transacao;

	ContratosController(ContratosDaEmpresa contratos, ServicoDeContratos leitura, CadastroDeClientes clientes,
			CadastroDeContratos cadastro, HistoricoDeRegistros historico, TransactionTemplate transacao) {
		this.contratos = contratos;
		this.leitura = leitura;
		this.clientes = clientes;
		this.cadastro = cadastro;
		this.historico = historico;
		this.transacao = transacao;
	}

	@GetMapping
	List<ContratosDaEmpresa.Resumo> listar() {
		return contratos.listar();
	}

	/** Os clientes, com e sem contrato, ativos e desativados: a lista ganha a linha "Sem contrato" (RN-1). */
	@GetMapping("/clientes")
	List<ContratosDaEmpresa.Cliente> clientes() {
		return contratos.clientes();
	}

	@GetMapping("/{id}")
	ContratosDaEmpresa.Contrato ficha(@PathVariable UUID id, Authentication sessao) {
		ContratosDaEmpresa.Contrato contrato = contratos.buscar(id)
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Contrato não encontrado."));
		return veFinanceiro(sessao) ? contrato : contrato.semFinanceiro();
	}

	// --- Cliente (RN-4 a RN-8) ---

	@PostMapping("/clientes")
	@PreAuthorize(ALTERAM)
	ContratosDaEmpresa.Cliente cadastrarCliente(@RequestBody EdicaoDoCliente pedido) {
		return clientes.cadastrar(pedido.dados());
	}

	@PutMapping("/clientes/{id}")
	@PreAuthorize(ALTERAM)
	CadastroDeClientes.ResultadoDaEdicao editarCliente(@PathVariable UUID id, @RequestBody EdicaoDoCliente pedido) {
		return clientes.editar(id, pedido.versao(), pedido.dados());
	}

	@PostMapping("/clientes/{id}/desativar")
	@PreAuthorize(ALTERAM)
	ContratosDaEmpresa.Cliente desativarCliente(@PathVariable UUID id, @RequestBody ComVersao pedido) {
		return clientes.desativar(id, pedido.versao(), pedido.motivo());
	}

	@PostMapping("/clientes/{id}/reativar")
	@PreAuthorize(ALTERAM)
	ContratosDaEmpresa.Cliente reativarCliente(@PathVariable UUID id) {
		return clientes.reativar(id);
	}

	// --- Contrato (RN-9 a RN-17) ---

	@PostMapping
	@PreAuthorize(ALTERAM)
	ContratosDaEmpresa.Contrato cadastrar(@RequestBody CadastroDeContratos.Pedido pedido) {
		return cadastro.cadastrar(pedido);
	}

	@PutMapping("/{id}")
	@PreAuthorize(ALTERAM)
	CadastroDeContratos.ResultadoDaEdicao editar(@PathVariable UUID id, @RequestBody CadastroDeContratos.Pedido pedido) {
		return cadastro.editar(id, pedido);
	}

	@PostMapping("/{id}/termino")
	@PreAuthorize(ALTERAM)
	ContratosDaEmpresa.Contrato encerrar(@PathVariable UUID id, @RequestBody Encerramento pedido) {
		return cadastro.encerrar(id, pedido.versao(), pedido.data(), pedido.motivo());
	}

	@PostMapping("/{id}/termino/cancelar")
	@PreAuthorize(ALTERAM)
	ContratosDaEmpresa.Contrato cancelarEncerramento(@PathVariable UUID id, @RequestBody ComVersao pedido) {
		return cadastro.cancelarEncerramento(id, pedido.versao(), pedido.motivo());
	}

	/** RN-11: os ids dos turnos que não podem ser removidos, para o painel de edição. */
	@GetMapping("/{id}/turnos-em-uso")
	@PreAuthorize(ALTERAM)
	Set<UUID> turnosEmUso(@PathVariable UUID id) {
		return cadastro.turnosEmUsoDoContrato(id);
	}

	/**
	 * RN-24: as entradas do contrato e as do cliente dele, da mais recente para a mais antiga, 10 por vez.
	 * O tráfego não vê (as entradas trazem valores de cobrança e glosa); 404 para o contrato de outra empresa.
	 */
	@GetMapping("/{id}/historico")
	@PreAuthorize(ALTERAM)
	PaginaDoHistorico historico(@PathVariable UUID id, @RequestParam(defaultValue = "0") int pagina) {
		ContratosDaEmpresa.Contrato contrato = leitura.buscar(id)
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Contrato não encontrado."));
		HistoricoDeRegistros.Pagina p = transacao.execute(s -> historico.consultarAlteracoes(
				List.of(new HistoricoDeRegistros.Alvo(CadastroDeContratos.ENTIDADE, id),
						new HistoricoDeRegistros.Alvo(CadastroDeClientes.ENTIDADE, contrato.cliente().id())),
				Math.max(pagina, 0), ENTRADAS_POR_PAGINA));
		List<EntradaDoHistorico> itens = p.itens()
			.stream()
			.map(e -> new EntradaDoHistorico(e.ocorridoEm(), e.autorNome(), e.entidade(), e.operacao().codigo(),
					e.alteracoes(), e.detalhe(), e.motivo()))
			.toList();
		return new PaginaDoHistorico(itens, p.pagina(), p.total(), (long) (p.pagina() + 1) * p.tamanho() < p.total());
	}

	/** Os valores de cobrança, glosa e reajuste são financeiro: só quem tem {@code acessar_financeiro} (050a). */
	private static boolean veFinanceiro(Authentication sessao) {
		return sessao.getAuthorities().stream().anyMatch(a -> Permissao.ACESSAR_FINANCEIRO.codigo().equals(a.getAuthority()));
	}

}
