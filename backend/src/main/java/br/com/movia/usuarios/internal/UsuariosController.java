package br.com.movia.usuarios.internal;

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

import br.com.movia.empresas.Pode;
import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.empresas.UsuarioLogado;

/**
 * Cadastros › Usuários (demandas 008 a 010). Só para o perfil administrador da sessão: o admin da empresa
 * e o admin do sistema (007, RN-3). Os demais perfis recebem 403 em {@code ProblemDetail} (RN-1).
 * As pessoas de uma empresa cabem numa resposta só: busca, filtro e paginação são feitos na tela.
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
	 */
	record PessoaDaEmpresa(UUID id, String nome, String email, String perfil, boolean voce,
			boolean aguardandoPrimeiroAcesso, String gerarSenha, boolean ativo, Instant desativadoEm,
			boolean podeDesativar, List<String> perfis) {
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

	@GetMapping
	List<PessoaDaEmpresa> listar() {
		UsuarioLogado eu = UsuarioLogado.atual().orElseThrow();
		return servico.listar()
			.stream()
			.map(p -> new PessoaDaEmpresa(p.id(), p.nome(), p.email(), p.perfil(), p.id().equals(eu.usuarioId()),
					p.senhaProvisoria(), !p.vinculoAtivo() ? "nao" : switch (ServicoDeUsuarios.quemGera(eu, p)) {
						case PODE -> "liberado";
						case SO_PELO_SUPORTE -> "suporte";
						case PROPRIA_CONTA -> "nao";
					}, p.vinculoAtivo(), p.desativadoEm(), QuemEditaUsuario.mudaOPerfilEDesativa(eu, p.id()), p.perfis()))
			.toList();
	}

	/** Dados do painel "Editar" (demanda 010, RN-5 a RN-8). */
	@GetMapping("/{id}")
	EdicaoDeUsuarios.Painel painel(@PathVariable UUID id) {
		return edicao.painel(id).comPerfis(servico.perfisDoCadastro());
	}

	/** Salva o nome e os acessos (demanda 010, RN-11): devolve quantas mudanças entraram no histórico. */
	@PutMapping("/{id}")
	EdicaoDeUsuarios.ResultadoDaEdicao editar(@PathVariable UUID id, @RequestBody EdicaoDeUsuarios.Edicao corpo) {
		return edicao.editar(id, corpo);
	}

	/** Desativa o acesso à empresa da sessão, com motivo (demanda 010, RN-12 a RN-14). */
	@PostMapping("/{id}/desativar")
	Nome desativar(@PathVariable UUID id, @RequestBody(required = false) Desativacao corpo) {
		return new Nome(edicao.desativar(id, corpo == null ? null : corpo.motivo()));
	}

	/** Reativa o acesso à empresa da sessão, com o mesmo perfil (demanda 010, RN-15). */
	@PostMapping("/{id}/reativar")
	Nome reativar(@PathVariable UUID id) {
		return new Nome(edicao.reativar(id));
	}

	/** "Histórico de alterações" da pessoa na empresa da sessão, 10 por vez (demanda 010, RN-18). */
	@GetMapping("/{id}/historico")
	PaginaDoHistorico historico(@PathVariable UUID id, @RequestParam(defaultValue = "0") int pagina,
			@RequestParam(defaultValue = "10") int tamanho) {
		HistoricoDeRegistros.Pagina p = edicao.historico(id, Math.max(pagina, 0), Math.clamp(tamanho, 1, 50));
		List<EntradaDoHistorico> itens = p.itens()
			.stream()
			.map(e -> new EntradaDoHistorico(e.ocorridoEm(), e.autorNome(), e.operacao().codigo(), e.alteracoes(),
					e.motivo(), e.detalhe()))
			.toList();
		return new PaginaDoHistorico(itens, p.pagina(), p.total(), (long) (p.pagina() + 1) * p.tamanho() < p.total());
	}

	/** Nova senha provisória para quem tem acesso à empresa da sessão (demanda 009, RN-9 e RN-10). */
	@PostMapping("/{id}/senha-provisoria")
	ServicoDeUsuarios.NovaSenhaProvisoria gerarSenhaProvisoria(@PathVariable UUID id) {
		return servico.gerarSenhaProvisoria(id);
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
