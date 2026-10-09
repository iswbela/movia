package br.com.movia.inicio.internal;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import br.com.movia.empresas.UsuarioLogado;

/**
 * {@code GET /api/inicio}: a empresa da sessão (os campos da 002, que a tela de carregamento e a
 * casca usam para conferir a sessão) e os cartões do Início para o perfil da sessão (019a). Só a
 * gestão chega aqui: cliente e motorista recebem 403 da configuração de segurança.
 */
@RestController
class InicioController {

	private final MontagemDoInicio montagem;

	InicioController(MontagemDoInicio montagem) {
		this.montagem = montagem;
	}

	@GetMapping("/api/inicio")
	MontagemDoInicio.Inicio inicio() {
		return montagem.montar(UsuarioLogado.atual().orElseThrow().perfil());
	}

}
