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
 * Admins do sistema (demanda 046), os admins Movia: só quem tem a marca lista, dá e retira; os demais perfis,
 * inclusive o Administrador do cliente, recebem 403. Desde a 050c, a tela é a de Usuários (o item da Plataforma
 * saiu); estas rotas continuam por trás dela. Campos de marca no corpo de outras rotas continuam ignorados, salvo o
 * {@code adminMovia} do "Novo usuário" para o próprio admin Movia (050c, RN-6).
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

	/** "Tornar admin Movia" na lista de Usuários (050c, RN-7). */
	@PostMapping("/{id}/tornar")
	Nome tornar(@PathVariable UUID id) {
		return new Nome(servico.tornar(id));
	}

	@PostMapping("/{id}/retirar")
	Nome retirar(@PathVariable UUID id) {
		return new Nome(servico.retirar(id));
	}

}
