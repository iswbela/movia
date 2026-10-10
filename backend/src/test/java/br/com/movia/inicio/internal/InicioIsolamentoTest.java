package br.com.movia.inicio.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.TesteIntegrado;

/**
 * CA-6 da 019a (isolamento): a empresa A tem um ônibus parado e um motorista com documento
 * vencido; um usuário de B chama {@code GET /api/inicio} e não vê nenhum número, item ou nome de A.
 * O isolamento vem do banco (RLS), com o contexto da sessão.
 */
@AutoConfigureMockMvc
class InicioIsolamentoTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";

	@Autowired
	MockMvc mvc;

	@Test
	void ca6_usuarioDeBNaoVeNadaDeA() throws Exception {
		UUID a = BancoComoDono.criarEmpresa("Viação Alfa Isolada", true);
		UUID b = BancoComoDono.criarEmpresa("Viação Beta Isolada", true);
		DocumentosDeTeste.criarCatalogo(a);
		DocumentosDeTeste.criarCatalogo(b);
		LocalDate vencida = LocalDate.now().minusDays(10);

		UUID onibus = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(a, """
				insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, carroceria, ano, lugares,
				                           km_atual, ar_condicionado, acessibilidade)
				values (?, ?, '9701', 'ISO9A01', 'onibus', 'Modelo Alfa', null, 2020, 44, 1000, true, false)""",
				onibus, a);
		documento(a, "veiculo", onibus, "Licença de fretamento", vencida);
		UUID motorista = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(a, """
				insert into movia.motorista (id, empresa_id, nome, cpf, telefone, cnh_numero, cnh_categoria, admissao)
				values (?, ?, 'Valdir Exclusivo da Alfa', '00197228348', '31900009701', '00000018065', 'D', '2015-01-01')""",
				motorista, a);
		documento(a, "motorista", motorista, "Exame toxicológico", vencida);

		UUID diretorA = BancoComoDono.criarUsuario("Diretor A", "diretor.a.019a@exemplo.com.br", SENHA, true);
		BancoComoDono.vincular(a, diretorA, "diretor", true);
		UUID diretorB = BancoComoDono.criarUsuario("Diretor B", "diretor.b.019a@exemplo.com.br", SENHA, true);
		BancoComoDono.vincular(b, diretorB, "diretor", true);

		// Na A, os dados existem e aparecem.
		String deA = inicio("diretor.a.019a@exemplo.com.br");
		assertThat(deA).contains("9701", "Valdir Exclusivo da Alfa");
		assertThat(JsonPath.<List<Object>>read(deA, "$.cartoes[0].itens")).hasSize(2);

		// Na B, nada da A: números zerados, sem itens e sem nomes.
		String deB = inicio("diretor.b.019a@exemplo.com.br");
		assertThat(deB).doesNotContain("9701", "Valdir", "Alfa", a.toString(), onibus.toString(), motorista.toString());
		assertThat(JsonPath.<List<Object>>read(deB, "$.cartoes[0].itens")).isEmpty();
		assertThat(JsonPath.<List<Integer>>read(deB, "$.cartoes[*].blocos[*].principal.valor")).containsOnly(0);
		assertThat(JsonPath.<List<Integer>>read(deB, "$.cartoes[*].blocos[*].detalhes[*].valor")).containsOnly(0);
		// A única linha é o "Nenhuma medição no mês" do cartão do mês anterior (polimento do Início).
		assertThat(JsonPath.<List<String>>read(deB, "$.cartoes[*].blocos[*].lista[*].texto"))
			.containsOnly("Nenhuma medição no mês");
		assertThat(JsonPath.<String>read(deB, "$.empresa.nome")).isEqualTo("Viação Beta Isolada");
	}

	private String inicio(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, SENHA, false).getStatus()).isEqualTo(200);
		MockHttpServletResponse r = api.inicio();
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private static void documento(UUID empresa, String donoTipo, UUID dono, String tipo, LocalDate validade) {
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.documento (id, empresa_id, dono_tipo, dono_id, tipo_id, validade)
				values (?, ?, ?, ?, ?, ?)""", UUID.randomUUID(), empresa, donoTipo, dono,
				DocumentosDeTeste.idDoTipo(empresa, donoTipo, tipo), validade);
	}

}
