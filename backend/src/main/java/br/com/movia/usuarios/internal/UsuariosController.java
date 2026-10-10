package br.com.movia.usuarios.internal;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import br.com.movia.empresas.UsuarioLogado;

/**
 * Cadastros › Usuários (demanda 008). Só para o perfil administrador da sessão: o admin da empresa
 * e o admin do sistema (007, RN-3). Os demais perfis recebem 403 em {@code ProblemDetail} (RN-1).
 * As pessoas de uma empresa cabem numa resposta só: busca, filtro e paginação são feitos na tela.
 */
@RestController
@RequestMapping("/api/usuarios")
@PreAuthorize("hasRole('ADMINISTRADOR')")
class UsuariosController {

	/** Uma pessoa da lista: só o perfil na empresa da sessão, nada das outras empresas (RN-2). */
	record PessoaDaEmpresa(UUID id, String nome, String email, String perfil, boolean voce) {
	}

	record EmpresaParaCadastro(UUID id, String codigo, String nome) {
	}

	/** @param escolhe admin do sistema: caixa de seleção em cada empresa e a busca (RN-9) */
	record EmpresasParaCadastro(boolean escolhe, List<EmpresaParaCadastro> empresas) {
	}

	private final ServicoDeUsuarios servico;

	UsuariosController(ServicoDeUsuarios servico) {
		this.servico = servico;
	}

	@GetMapping
	List<PessoaDaEmpresa> listar() {
		UUID eu = UsuarioLogado.atual().orElseThrow().usuarioId();
		return servico.listar()
			.stream()
			.map(p -> new PessoaDaEmpresa(p.id(), p.nome(), p.email(), p.perfil(), p.id().equals(eu)))
			.toList();
	}

	@GetMapping("/empresas")
	EmpresasParaCadastro empresas() {
		return new EmpresasParaCadastro(servico.escolheEmpresas(),
				servico.empresasParaCadastro()
					.stream()
					.map(e -> new EmpresaParaCadastro(e.id(), e.codigo(), e.nome()))
					.toList());
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	ServicoDeUsuarios.Resultado cadastrar(@RequestBody ServicoDeUsuarios.Pedido pedido) {
		return servico.cadastrar(pedido);
	}

}
