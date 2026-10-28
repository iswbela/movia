package br.com.movia.usuarios.internal;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import br.com.movia.empresas.Pode;
import br.com.movia.empresas.UsuarioLogado;

/**
 * Admins do sistema (demanda 046): só quem tem a marca lista, dá e retira; os demais perfis, inclusive o admin
 * da empresa, recebem 403. Campos de marca no corpo de outras rotas continuam ignorados (007, RN-8).
 */
@RestController
@RequestMapping("/api/plataforma/admins")
@PreAuthorize(Pode.ADMIN_MOVIA)
class AdminsDoSistemaController {

	/**
	 * @param voce a própria linha: não tem "Retirar"
	 * @param aguardandoPrimeiroAcesso a senha ainda é provisória
	 * @param desde quando recebeu a marca pela tela; nulo se recebeu direto no banco
	 */
	record AdminDoSistema(UUID id, String nome, String email, boolean voce, boolean ativo,
			boolean aguardandoPrimeiroAcesso, Instant desde) {
	}

	record Pedido(String nome, String email) {
	}

	record Nome(String nome) {
	}

	private final ServicoDeAdmins servico;

	AdminsDoSistemaController(ServicoDeAdmins servico) {
		this.servico = servico;
	}

	@GetMapping
	List<AdminDoSistema> listar() {
		UUID eu = UsuarioLogado.atual().orElseThrow().usuarioId();
		return servico.listar()
			.stream()
			.map(a -> new AdminDoSistema(a.id(), a.nome(), a.email(), a.id().equals(eu), a.ativo(), a.senhaProvisoria(),
					a.desde()))
			.toList();
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	ServicoDeAdmins.Resultado cadastrar(@RequestBody Pedido pedido) {
		return servico.cadastrar(pedido.nome(), pedido.email());
	}

	@PostMapping("/{id}/retirar")
	Nome retirar(@PathVariable UUID id) {
		return new Nome(servico.retirar(id));
	}

}
