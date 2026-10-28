package br.com.movia.empresas;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.Test;

import br.com.movia.teste.AcessosDeTeste;

/** Demanda 050a: a conta das permissões efetivas (RN-5 a RN-7 e RN-11), sem banco. */
class AcessoTest {

	@Test
	void rn5_variosPerfisSomamAsPermissoes_eORotuloJuntaOsNomes() {
		Acesso acesso = AcessosDeTeste.dosPerfis("trafego", "manutencao");
		assertThat(acesso.pode(Permissao.ALTERAR_ESCALA)).isTrue();
		assertThat(acesso.pode(Permissao.GERAR_OS)).isTrue();
		assertThat(acesso.pode(Permissao.AJUSTAR_PONTO)).isFalse();
		assertThat(acesso.rotulo()).isEqualTo("Tráfego · Manutenção");
		assertThat(acesso.administrador()).isFalse();
	}

	@Test
	void ca7_oAdministradorTemOCatalogo_eUmaPermissaoNovaChegaAEleSozinha() {
		List<String> catalogo = new ArrayList<>(Permissao.catalogo());
		catalogo.add("permissao_nova_de_teste");
		Acesso.PerfilGravado administrador = new Acesso.PerfilGravado("administrador", "Administrador", true, true,
				Set.of());
		Acesso.PerfilGravado diretor = new Acesso.PerfilGravado("diretor", "Diretor", false, true,
				AcessosDeTeste.PERMISSOES_PADRAO.get("diretor"));

		assertThat(Acesso.dosPerfis(List.of(administrador), catalogo).permissoes()).contains("permissao_nova_de_teste")
			.hasSize(catalogo.size());
		assertThat(Acesso.dosPerfis(List.of(diretor), catalogo).permissoes()).doesNotContain("permissao_nova_de_teste");
		assertThat(Acesso.dosPerfis(List.of(administrador), catalogo).rotulo()).isEqualTo("Administrador");
	}

	@Test
	void ca8_oAdminMoviaTemAsPermissoesDoAdministrador_eORotuloDoSistema() {
		Acesso admin = AcessosDeTeste.adminMovia();
		assertThat(admin.permissoes()).isEqualTo(AcessosDeTeste.doPerfil("administrador").permissoes());
		assertThat(admin.administrador()).isTrue();
		assertThat(admin.rotulo()).isEqualTo("Admin do sistema");
	}

	@Test
	void codigosForaDoCatalogoNaoValem_eClienteNaoEntraNaGestao() {
		Acesso.PerfilGravado estranho = new Acesso.PerfilGravado("x", "X", false, true, Set.of("nao_existe", "gerar_os"));
		assertThat(Acesso.dosPerfis(List.of(estranho), Permissao.catalogo()).permissoes()).containsExactly("gerar_os");
		assertThat(AcessosDeTeste.doPerfil("cliente").gestao()).isFalse();
		assertThat(AcessosDeTeste.doPerfil("cliente").permissoes()).isEmpty();
	}

	@Test
	void rn1_cadaPermissaoTemCodigoEmSnakeCaseFuncionalidadeRotuloEDescricao() {
		for (Permissao p : Permissao.values()) {
			assertThat(p.codigo()).matches("^[a-z][a-z_]*$");
			assertThat(p.funcionalidade()).isNotNull();
			assertThat(p.rotulo()).isNotBlank();
			assertThat(p.descricao()).isNotBlank();
			assertThat(Permissao.doCodigo(p.codigo())).contains(p);
		}
	}

}
