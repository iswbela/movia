package br.com.movia.usuarios.internal;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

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

import br.com.movia.empresas.Pode;
import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.empresas.UsuarioLogado;

/**
 * Cadastros › Usuários (demandas 008 a 010 e 050c). Só para o perfil Administrador do cliente da sessão e o
 * admin Movia (050c, RN-1). Os demais perfis recebem 403 em {@code ProblemDetail}. A lista cabe numa resposta só:
 * busca, filtro e paginação são feitos na tela.
 */
@RestController
@RequestMapping("/api/usuarios")
@PreAuthorize(Pode.ADMINISTRAR)
class UsuariosController {

	/**
	 * Uma pessoa da lista: só o perfil na empresa da sessão, nada das outras empresas (RN-2).
	 *
	 * @param aguardandoPrimeiroAcesso a senha ainda é provisória (selo da RN-6 da 009)
	 * @param gerarSenha o item "Gerar nova senha provisória": {@code liberado}, {@code suporte}
	 * (desabilitado, com a dica da RN-8 da 009) ou {@code nao} (a própria linha, RN-7, ou acesso
	 * desativado). Não diz por que só o suporte gera.
	 * @param ativo acesso ativo à empresa da sessão; senão, desativado desde {@code desativadoEm} (010, RN-2)
	 * @param podeDesativar "Desativar acesso" e a troca de perfil: não na própria linha (010, RN-9)
	 * @param tipo {@code acesso} (uma pessoa num cliente) ou {@code admin_movia} (050c, RN-3 e RN-4)
	 * @param cliente o cliente da linha de acesso; nulo na linha de admin Movia ("Todos os clientes")
	 * @param tornarAdminMovia o item "Tornar admin Movia" (050c, RN-7): só para o admin Movia
	 * @param retirarAdminMovia o item "Retirar admin Movia" na linha de admin Movia, não na própria (050c, RN-7)
	 */
	record PessoaDaEmpresa(UUID id, String nome, String email, String perfil, boolean voce,
			boolean aguardandoPrimeiroAcesso, String gerarSenha, boolean ativo, Instant desativadoEm,
			boolean podeDesativar, List<String> perfis, String tipo, ClienteDaLinha cliente, boolean tornarAdminMovia,
			boolean retirarAdminMovia) {
	}

	/** O cliente de uma linha de acesso (050c, RN-3): para o Administrador, é sempre o da sessão. */
	record ClienteDaLinha(UUID id, String codigo, String nome, boolean ativo) {
	}

	/** Um perfil que os painéis oferecem (050b, RN-9): os da gestão, na ordem da lista de perfis. */
	record PerfilDoCadastro(String codigo, String nome, boolean administrador) {
	}

	/** @param motivo texto livre, obrigatório, até 200 caracteres (RN-12 e RN-13 da 010) */
	record Desativacao(String motivo) {
	}

	record Nome(String nome) {
	}

	/**
	 * Uma entrada do "Histórico de alterações" (RN-18 da 010). O autor só pelo nome: a indicação
	 * "admin do sistema" fica gravada e não sai nesta rota.
	 */
	record EntradaDoHistorico(Instant ocorridoEm, String autorNome, String operacao,
			List<HistoricoDeRegistros.Alteracao> alteracoes, String motivo, Map<String, String> detalhe) {
	}

	record PaginaDoHistorico(List<EntradaDoHistorico> itens, int pagina, long total, boolean temMais) {
	}

	record EmpresaParaCadastro(UUID id, String codigo, String nome) {
	}

	/**
	 * @param escolhe admin do sistema: caixa de seleção em cada empresa e a busca (RN-9)
	 * @param perfis os perfis que o painel oferece em cada empresa (050b, RN-9)
	 */
	record EmpresasParaCadastro(boolean escolhe, List<EmpresaParaCadastro> empresas, List<PerfilDoCadastro> perfis) {
	}

	private final ServicoDeUsuarios servico;
	private final EdicaoDeUsuarios edicao;

	UsuariosController(ServicoDeUsuarios servico, EdicaoDeUsuarios edicao) {
		this.servico = servico;
		this.edicao = edicao;
	}

	/**
	 * Uma linha por acesso (050c, RN-3 e RN-4). O Administrador do cliente recebe só as pessoas do cliente da
	 * sessão, sem nada de outro cliente e sem as linhas de admin Movia; o admin Movia recebe os acessos de todos
	 * os clientes, ativos e inativos, e uma linha por admin Movia.
	 */
	@GetMapping
	List<PessoaDaEmpresa> listar() {
		UsuarioLogado eu = UsuarioLogado.atual().orElseThrow();
		if (!eu.adminDoSistema()) {
			UsuarioLogado.EmpresaDaSessao e = eu.empresa();
			ClienteDaLinha daSessao = new ClienteDaLinha(e.id(), e.codigo(), e.nome(), true);
			return servico.listar().stream().map(p -> linha(eu, daSessao, p, false)).toList();
		}
		ServicoDeUsuarios.ListaDeTodos todos = servico.listarTodos();
		Set<UUID> admins = todos.admins().stream().map(ContasJdbc.Admin::id).collect(Collectors.toSet());
		List<PessoaDaEmpresa> linhas = new ArrayList<>();
		for (ServicoDeUsuarios.PessoaNoCliente a : todos.acessos()) {
			ClienteDaLinha cliente = new ClienteDaLinha(a.cliente().id(), a.cliente().codigo(), a.cliente().nome(),
					a.cliente().ativa());
			linhas.add(linha(eu, cliente, a.pessoa(), !admins.contains(a.pessoa().id())));
		}
		for (ContasJdbc.Admin a : todos.admins()) {
			boolean voce = a.id().equals(eu.usuarioId());
			linhas.add(new PessoaDaEmpresa(a.id(), a.nome(), a.email(), null, voce, a.senhaProvisoria(), "nao", true,
					null, false, List.of(), "admin_movia", null, false, !voce));
		}
		return linhas;
	}

	private static PessoaDaEmpresa linha(UsuarioLogado eu, ClienteDaLinha cliente, ContasJdbc.Pessoa p,
			boolean semAMarca) {
		return new PessoaDaEmpresa(p.id(), p.nome(), p.email(), p.perfil(), p.id().equals(eu.usuarioId()),
				p.senhaProvisoria(), !p.vinculoAtivo() ? "nao" : switch (ServicoDeUsuarios.quemGera(eu, p)) {
					case PODE -> "liberado";
					case SO_PELO_SUPORTE -> "suporte";
					case PROPRIA_CONTA -> "nao";
				}, p.vinculoAtivo(), p.desativadoEm(), QuemEditaUsuario.mudaOPerfilEDesativa(eu, p.id()), p.perfis(),
				"acesso", cliente, eu.adminDoSistema() && semAMarca, false);
	}

	/**
	 * Dados do painel "Editar" (demanda 010, RN-5 a RN-8). {@code empresa} é o cliente da linha (050c, RN-8): sem
	 * ele, o da sessão; outro cliente, só para o admin Movia (403 para os outros).
	 */
	@GetMapping("/{id}")
	EdicaoDeUsuarios.Painel painel(@PathVariable UUID id, @RequestParam(required = false) UUID empresa) {
		return edicao.painel(id, empresa).comPerfis(servico.perfisDoCadastro());
	}

	/** Salva o nome e os acessos (demanda 010, RN-11): devolve quantas mudanças entraram no histórico. */
	@PutMapping("/{id}")
	EdicaoDeUsuarios.ResultadoDaEdicao editar(@PathVariable UUID id, @RequestBody EdicaoDeUsuarios.Edicao corpo,
			@RequestParam(required = false) UUID empresa) {
		return edicao.editar(id, corpo, empresa);
	}

	/** Desativa o acesso ao cliente da linha, com motivo (demanda 010, RN-12 a RN-14; 050c, RN-8). */
	@PostMapping("/{id}/desativar")
	Nome desativar(@PathVariable UUID id, @RequestBody(required = false) Desativacao corpo,
			@RequestParam(required = false) UUID empresa) {
		return new Nome(edicao.desativar(id, corpo == null ? null : corpo.motivo(), empresa));
	}

	/** Reativa o acesso ao cliente da linha, com o mesmo perfil (demanda 010, RN-15; 050c, RN-8). */
	@PostMapping("/{id}/reativar")
	Nome reativar(@PathVariable UUID id, @RequestParam(required = false) UUID empresa) {
		return new Nome(edicao.reativar(id, empresa));
	}

	/** "Histórico de alterações" da pessoa no cliente da linha, 10 por vez (demanda 010, RN-18; 050c, RN-8). */
	@GetMapping("/{id}/historico")
	PaginaDoHistorico historico(@PathVariable UUID id, @RequestParam(defaultValue = "0") int pagina,
			@RequestParam(defaultValue = "10") int tamanho, @RequestParam(required = false) UUID empresa) {
		HistoricoDeRegistros.Pagina p = edicao.historico(id, Math.max(pagina, 0), Math.clamp(tamanho, 1, 50),
				empresa);
		List<EntradaDoHistorico> itens = p.itens()
			.stream()
			.map(e -> new EntradaDoHistorico(e.ocorridoEm(), e.autorNome(), e.operacao().codigo(), e.alteracoes(),
					e.motivo(), e.detalhe()))
			.toList();
		return new PaginaDoHistorico(itens, p.pagina(), p.total(), (long) (p.pagina() + 1) * p.tamanho() < p.total());
	}

	/** Nova senha provisória para quem tem acesso à empresa da sessão (demanda 009, RN-9 e RN-10). */
	@PostMapping("/{id}/senha-provisoria")
	ServicoDeUsuarios.NovaSenhaProvisoria gerarSenhaProvisoria(@PathVariable UUID id,
			@RequestParam(required = false) UUID empresa) {
		return servico.gerarSenhaProvisoria(id, empresa);
	}

	/** Os perfis que os painéis oferecem: o conjunto é o mesmo em todos os clientes (050b, RN-2 e RN-9). */
	@GetMapping("/perfis")
	List<PerfilDoCadastro> perfis() {
		return servico.perfisDoCadastro();
	}

	@GetMapping("/empresas")
	EmpresasParaCadastro empresas() {
		return new EmpresasParaCadastro(servico.escolheEmpresas(),
				servico.empresasParaCadastro()
					.stream()
					.map(e -> new EmpresaParaCadastro(e.id(), e.codigo(), e.nome()))
					.toList(), servico.perfisDoCadastro());
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	ServicoDeUsuarios.Resultado cadastrar(@RequestBody ServicoDeUsuarios.Pedido pedido) {
		return servico.cadastrar(pedido);
	}

}
