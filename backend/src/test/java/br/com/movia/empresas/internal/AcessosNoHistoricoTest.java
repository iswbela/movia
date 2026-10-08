package br.com.movia.empresas.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.auditoria.HistoricoDeRegistros.Entrada;
import br.com.movia.auditoria.Operacao;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.TesteIntegrado;

/** Eventos de acesso no histórico da empresa (CA-11, CA-12, CA-13 e sessão expirada da demanda 003). */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
@TestPropertySource(properties = { "movia.sessao.inatividade=1s", "movia.sessao.limpeza=-" })
class AcessosNoHistoricoTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";

	@Autowired
	MockMvc mvc;

	@Autowired
	HistoricoDeRegistros historico;

	@Autowired
	TransactionTemplate transacao;

	@Autowired
	LimpezaDeSessoes limpeza;

	String email(String nome) {
		return nome + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
	}

	List<Entrada> acessos(UUID empresa, UUID usuario) {
		return EmpresaContexto.executarComo(empresa,
				() -> transacao.execute(s -> historico.consultar("acesso", usuario, 0, 50).itens()));
	}

	@Test
	void ca11_entradaDiretaESaidaFicamNoHistoricoDaEmpresa() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		String email = email("diretor");
		UUID diretor = BancoComoDono.criarUsuario("Sr. Lessa", email, SENHA, true);
		BancoComoDono.vincular(empresa, diretor, "diretor", true);
		ClienteDaApi api = new ClienteDaApi(mvc);

		api.entrar(email, SENHA, true);
		api.sair();

		List<Entrada> entradas = acessos(empresa, diretor);
		assertThat(entradas).extracting(Entrada::operacao).containsExactly(Operacao.SAIDA, Operacao.ENTRADA);
		Entrada entrada = entradas.get(1);
		assertThat(entrada.autorNome()).isEqualTo("Sr. Lessa");
		assertThat(entrada.autorId()).isEqualTo(diretor);
		assertThat(entrada.ocorridoEm()).isNotNull();
		assertThat(entrada.detalhe()).containsEntry("perfil", "diretor");
	}

	@Test
	void ca12_escolhaDeEmpresaFicaSoNoHistoricoDaEmpresaEscolhida() throws Exception {
		UUID b = BancoComoDono.criarEmpresa(true);
		UUID c = BancoComoDono.criarEmpresa(true);
		String email = email("equipe");
		UUID equipe = BancoComoDono.criarUsuario("Equipe Movia", email, SENHA, true);
		BancoComoDono.vincular(b, equipe, "administrador", true);
		BancoComoDono.vincular(c, equipe, "administrador", true);
		ClienteDaApi api = new ClienteDaApi(mvc);

		api.entrar(email, SENHA, true);
		api.escolher(c);

		assertThat(acessos(c, equipe)).extracting(Entrada::operacao).containsExactly(Operacao.ESCOLHA_EMPRESA);
		assertThat(acessos(c, equipe).getFirst().detalhe()).containsEntry("perfil", "administrador");
		assertThat(acessos(b, equipe)).isEmpty();
	}

	@Test
	void ca13_falhaDeLoginNaoVaiParaOHistoricoEOLogMascaraOEmail(CapturedOutput saida) throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		String email = "diretor.lessa." + UUID.randomUUID().toString().substring(0, 6) + "@exemplo.com.br";
		UUID diretor = BancoComoDono.criarUsuario("Sr. Lessa", email, SENHA, true);
		BancoComoDono.vincular(empresa, diretor, "diretor", true);

		new ClienteDaApi(mvc).entrar(email, "Senha-Errada-77", false);

		assertThat(acessos(empresa, diretor)).isEmpty();
		String log = saida.getOut() + saida.getErr();
		assertThat(log).contains("Tentativa de entrada recusada para di***@exemplo.com.br");
		assertThat(log).doesNotContain(email).doesNotContain("Senha-Errada-77");
	}

	@Test
	void sessaoExpiradaEhRegistradaNaEmpresaQuandoALimpezaADetecta() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		String email = email("expira");
		UUID diretor = BancoComoDono.criarUsuario("Diretor que esqueceu", email, SENHA, true);
		BancoComoDono.vincular(empresa, diretor, "diretor", true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);

		Thread.sleep(2_000);
		limpeza.limpar();

		List<Entrada> entradas = acessos(empresa, diretor);
		assertThat(entradas).extracting(Entrada::operacao).containsExactly(Operacao.SESSAO_EXPIRADA, Operacao.ENTRADA);
		assertThat(entradas.getFirst().autorNome()).isEqualTo("Diretor que esqueceu");
		assertThat(api.sessao().getStatus()).isEqualTo(401);
	}

	@Test
	void sessaoExpiradaDoAdminDoSistemaGuardaAIndicacao() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		String email = email("suporte");
		UUID suporte = BancoComoDono.criarUsuario("Equipe Movia", email, SENHA, true);
		BancoComoDono.marcarAdminDoSistema(suporte, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		api.escolher(empresa);

		Thread.sleep(2_000);
		limpeza.limpar();

		List<Entrada> entradas = acessos(empresa, suporte);
		assertThat(entradas).extracting(Entrada::operacao)
			.containsExactly(Operacao.SESSAO_EXPIRADA, Operacao.ESCOLHA_EMPRESA);
		assertThat(entradas).allSatisfy(e -> assertThat(e.autorAdminDoSistema()).isTrue());
	}

}
