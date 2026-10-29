package br.com.movia.usuarios.internal;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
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

	static final String JA_E_ADMIN = "Este e-mail já é admin Movia.";
	static final String CONTA_DESATIVADA = "Este e-mail é de uma conta desativada. Fale com o suporte Movia.";
	/** 050c, CA-6: retirar a própria marca é recusado com 422. */
	static final String PROPRIA_MARCA = "Você não pode retirar a sua própria marca de admin Movia.";
	static final String JA_TEM_A_MARCA = "Esta pessoa já é admin Movia.";
	static final String MOTIVO_DOS_VINCULOS = "Usuário tornou-se admin Movia, com acesso a todos os clientes.";

	/** @param senhaProvisoria só para conta nova, e só nesta resposta (como a RN-15 da 008) */
	record Resultado(boolean contaNova, String nome, String email, String senhaProvisoria) {
	}

	private final ContasJdbc contas;
	private final PasswordEncoder senhas;
	private final TransactionTemplate transacao;
	private final AcessoDasContas acessoDasContas;
	private final TrocaDeEmpresa outraEmpresa;
	private final Vinculos vinculos;
	private final RegistroDeHistorico historico;

	ServicoDeAdmins(ContasJdbc contas, PasswordEncoder senhas, TransactionTemplate transacao,
			AcessoDasContas acessoDasContas, TrocaDeEmpresa outraEmpresa, Vinculos vinculos,
			RegistroDeHistorico historico) {
		this.contas = contas;
		this.senhas = senhas;
		this.transacao = transacao;
		this.acessoDasContas = acessoDasContas;
		this.outraEmpresa = outraEmpresa;
		this.vinculos = vinculos;
		this.historico = historico;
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
				desativarVinculos(id);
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

	/**
	 * "Tornar admin Movia" numa linha da lista de Usuários (050c, RN-7): dá a marca a quem já tem conta ativa. Os
	 * vínculos ativos são desativados, e as sessões abertas da pessoa terminam. Devolve o nome.
	 */
	String tornar(UUID id) {
		UUID autor = UsuarioLogado.atual().orElseThrow().usuarioId();
		if (id.equals(autor)) {
			throw ProblemaDeUsuarios.invalido(JA_TEM_A_MARCA);
		}
		return transacao.execute(s -> {
			if (!contas.definirAdmin(id, true, autor)) {
				// Sem conta ativa com este id, ou já com a marca.
				boolean jaTem = contas.admins().stream().anyMatch(a -> a.id().equals(id));
				throw jaTem ? ProblemaDeUsuarios.conflito(JA_TEM_A_MARCA) : ProblemaDeUsuarios.usuarioNaoEncontrado();
			}
			desativarVinculos(id);
			acessoDasContas.encerrarSessoes(id);
			return contas.admins()
				.stream()
				.filter(a -> a.id().equals(id))
				.map(ContasJdbc.Admin::nome)
				.findFirst()
				.orElseThrow(ProblemaDeUsuarios::usuarioNaoEncontrado);
		});
	}

	private void desativarVinculos(UUID id) {
		outraEmpresa.executarNosVinculosParaAdmin(id, () -> {
			vinculos.findByUsuarioId(id).filter(Vinculo::isAtivo).ifPresent(v -> {
				v.desativar(MOTIVO_DOS_VINCULOS, Instant.now());
				vinculos.flush();
				historico.registrar(ServicoDeUsuarios.ENTIDADE, id, Operacao.DESATIVACAO, List.of(),
						Map.of("evento", "tornou_admin_movia"), MOTIVO_DOS_VINCULOS);
			});
		});
	}

	/** Retira a marca sem reativar vínculos; as sessões abertas terminam na hora. Devolve o nome. */
	String retirar(UUID id) {
		UUID autor = UsuarioLogado.atual().orElseThrow().usuarioId();
		if (id.equals(autor)) {
			throw ProblemaDeUsuarios.invalido(PROPRIA_MARCA);
		}
		return transacao.execute(s -> {
			ContasJdbc.Admin admin = contas.admins()
				.stream()
				.filter(a -> a.id().equals(id))
				.findFirst()
				.orElseThrow(ProblemaDeUsuarios::usuarioNaoEncontrado);
			if (!contas.definirAdmin(id, false, autor)) {
				throw ProblemaDeUsuarios.conflito("Esta pessoa já não é admin Movia.");
			}
			acessoDasContas.encerrarSessoes(id);
			return admin.nome();
		});
	}

}
