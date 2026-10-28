package br.com.movia.usuarios.internal;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import br.com.movia.empresas.Pode;

/**
 * Usuários de um cliente, no cadastro do cliente (demanda 046): o admin do sistema vê quem acessa aquela empresa
 * e vincula uma pessoa a ela, com um perfil. O vínculo usa o mesmo cadastro da 008 (conta nova com senha
 * provisória, ou conta que já existe), só com a empresa do cliente. Editar, desativar e gerar nova senha
 * continuam em Cadastros › Usuários, dentro da empresa.
 */
@RestController
@RequestMapping("/api/plataforma/clientes/{empresa}/usuarios")
@PreAuthorize(Pode.ADMIN_MOVIA)
class UsuariosDoClienteController {

	/**
	 * @param ativo o acesso à empresa do cliente está ativo
	 * @param aguardandoPrimeiroAcesso a senha ainda é provisória
	 */
	record PessoaDoCliente(UUID id, String nome, String email, String perfil, boolean ativo,
			boolean aguardandoPrimeiroAcesso) {
	}

	record Vinculo(String nome, String email, String perfil) {
	}

	private final ContasJdbc contas;
	private final TrocaDeEmpresa outraEmpresa;
	private final ServicoDeUsuarios servico;
	private final TransactionTemplate transacao;

	UsuariosDoClienteController(ContasJdbc contas, TrocaDeEmpresa outraEmpresa, ServicoDeUsuarios servico,
			TransactionTemplate transacao) {
		this.contas = contas;
		this.outraEmpresa = outraEmpresa;
		this.servico = servico;
		this.transacao = transacao;
	}

	/**
	 * Quem tem vínculo, ativo ou não, com o cliente; contas desativadas ficam de fora, como na 008. O cliente
	 * inativo abre só para ver (050d, RN-7); vincular continua só no ativo. Cliente inexistente: 403.
	 */
	@GetMapping
	List<PessoaDoCliente> listar(@PathVariable UUID empresa) {
		List<ContasJdbc.Pessoa> pessoas = transacao.execute(s -> outraEmpresa.lerNa(empresa, contas::daEmpresa));
		return pessoas.stream()
			.filter(ContasJdbc.Pessoa::contaAtiva)
			.map(p -> new PessoaDoCliente(p.id(), p.nome(), p.email(), p.perfil(), p.vinculoAtivo(), p.senhaProvisoria()))
			.toList();
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	ServicoDeUsuarios.Resultado vincular(@PathVariable UUID empresa, @RequestBody Vinculo vinculo) {
		return servico.cadastrar(new ServicoDeUsuarios.Pedido(vinculo.nome(), vinculo.email(),
				List.of(new ServicoDeUsuarios.Acesso(empresa, vinculo.perfil()))));
	}

}
