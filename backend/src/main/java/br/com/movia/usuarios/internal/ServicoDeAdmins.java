package br.com.movia.usuarios.internal;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.empresas.AcessoDasContas;
import br.com.movia.empresas.UsuarioLogado;

/**
 * Admins do sistema (demanda 046): quem tem a marca vê todos os clientes do Movia, com o perfil administrador
 * em cada um (ADR-021). Um admin do sistema dá a marca a outra pessoa pelo e-mail (conta nova, com senha
 * provisória, ou conta que já existe) e retira a de outra pessoa, nunca a própria. O banco registra quem deu
 * ou retirou e quando (V64).
 */
@Service
class ServicoDeAdmins {

	static final String JA_E_ADMIN = "Este e-mail já é admin do sistema.";
	static final String CONTA_DESATIVADA = "Este e-mail é de uma conta desativada. Fale com o suporte Movia.";
	static final String PROPRIA_MARCA = "Você não pode retirar a sua própria marca de admin do sistema.";

	/** @param senhaProvisoria só para conta nova, e só nesta resposta (como a RN-15 da 008) */
	record Resultado(boolean contaNova, String nome, String email, String senhaProvisoria) {
	}

	private final ContasJdbc contas;
	private final PasswordEncoder senhas;
	private final TransactionTemplate transacao;
	private final AcessoDasContas acessoDasContas;

	ServicoDeAdmins(ContasJdbc contas, PasswordEncoder senhas, TransactionTemplate transacao,
			AcessoDasContas acessoDasContas) {
		this.contas = contas;
		this.senhas = senhas;
		this.transacao = transacao;
		this.acessoDasContas = acessoDasContas;
	}

	List<ContasJdbc.Admin> listar() {
		return transacao.execute(s -> contas.admins());
	}

	/**
	 * Dá a marca pelo e-mail. Conta que já existe: o nome e a senha não mudam, e o nome digitado é ignorado
	 * (como a RN-14 da 008). As sessões abertas da pessoa terminam: a marca vale a partir da próxima entrada.
	 */
	Resultado cadastrar(String nomeDigitado, String emailDigitado) {
		String nome = nomeDigitado == null ? "" : nomeDigitado.strip();
		String email = emailDigitado == null ? "" : emailDigitado.strip().toLowerCase(Locale.ROOT);
		Map<String, String> erros = ServicoDeUsuarios.errosDoNomeEDoEmail(nome, email);
		if (!erros.isEmpty()) {
			throw ProblemaDeUsuarios.camposInvalidos(erros);
		}
		UUID autor = UsuarioLogado.atual().orElseThrow().usuarioId();
		try {
			return transacao.execute(s -> {
				ContasJdbc.Conta existente = contas.porEmail(email).orElse(null);
				if (existente != null && !existente.ativo()) {
					throw ProblemaDeUsuarios.camposInvalidos(Map.of("email", CONTA_DESATIVADA));
				}
				UUID id = existente == null ? UUID.randomUUID() : existente.id();
				String senha = null;
				if (existente == null) {
					senha = SenhaProvisoria.gerar();
					contas.criar(id, nome, email, senhas.encode(senha));
				}
				if (!contas.definirAdmin(id, true, autor)) {
					throw ProblemaDeUsuarios.camposInvalidos(Map.of("email", JA_E_ADMIN));
				}
				acessoDasContas.encerrarSessoes(id);
				return new Resultado(existente == null, existente == null ? nome : existente.nome(), email, senha);
			});
		}
		catch (DataIntegrityViolationException corrida) {
			// Outro cadastro com o mesmo e-mail terminou primeiro: nada deste ficou gravado.
			throw ProblemaDeUsuarios.camposInvalidos(
					Map.of("email", "Este e-mail acabou de ser cadastrado. Confira a lista e tente de novo."));
		}
	}

	/** Retira a marca de outra pessoa; as sessões abertas dela terminam na hora. Devolve o nome. */
	String retirar(UUID id) {
		UUID autor = UsuarioLogado.atual().orElseThrow().usuarioId();
		if (id.equals(autor)) {
			throw ProblemaDeUsuarios.proibido(PROPRIA_MARCA);
		}
		return transacao.execute(s -> {
			ContasJdbc.Admin admin = contas.admins()
				.stream()
				.filter(a -> a.id().equals(id))
				.findFirst()
				.orElseThrow(ProblemaDeUsuarios::usuarioNaoEncontrado);
			if (!contas.definirAdmin(id, false, autor)) {
				throw ProblemaDeUsuarios.conflito("Esta pessoa já não é admin do sistema.");
			}
			acessoDasContas.encerrarSessoes(id);
			return admin.nome();
		});
	}

}
