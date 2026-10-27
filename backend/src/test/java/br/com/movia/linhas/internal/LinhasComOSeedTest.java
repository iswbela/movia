package br.com.movia.linhas.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.linhas.LinhasDaEmpresa;
import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;

/**
 * Demanda 014d com a massa da HML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o
 * relógio às 06:40 em São Paulo: o molde do dia com os números da 018c (CA-9), a ficha da 101 com os
 * horários do seed (CA-15), o aviso "na oficina hoje" do 1009 (CA-5), o número de passageiros lido do banco
 * (CA-4) e as viagens marcadas de D+1 a D+7 intactas depois de mudar o molde (CA-6). O único teste que muda
 * a massa (CA-6) roda por último, pela ordem dos nomes.
 */
@SpringBootTest
@TestMethodOrder(MethodOrderer.MethodName.class)
@AutoConfigureMockMvc
@Import(LinhasComOSeedTest.Configuracao.class)
class LinhasComOSeedTest {

	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final UUID HML = UUID.fromString("6f1c2a40-1e55-4a7a-9c1d-000000000001");
	static final UUID LINHA_101 = UUID.fromString("88c7f0f1-8745-5185-aab3-e125402b6f25");

	@TestConfiguration
	static class Configuracao {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_linhas_seed");
	}

	@Autowired
	MockMvc mvc;

	@Autowired
	LinhasDaEmpresa linhas;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	TransactionTemplate transacao;

	@Test
	void ca9_moldeDoDiaTemOsNumerosDa018c_eA101AIdaDe07_10() {
		assertThat(molde(LocalDate.of(2026, 10, 7))).hasSize(52);
		assertThat(molde(LocalDate.of(2026, 10, 10))).hasSize(36);
		assertThat(molde(LocalDate.of(2026, 10, 11))).hasSize(28);

		LinhasDaEmpresa.ViagemDoMolde ida = molde(LocalDate.of(2026, 10, 7)).stream()
			.filter(v -> v.linha().equals("101") && v.turno().equals("A") && v.sentido().equals("ida"))
			.findFirst()
			.orElseThrow();
		assertThat(ida.saidaPrevista()).isEqualTo(LocalDate.of(2026, 10, 7).atTime(4, 35));
		assertThat(ida.chegadaPrevista()).isEqualTo(LocalDate.of(2026, 10, 7).atTime(5, 50));
		assertThat(ida.veiculo()).isEqualTo("1001");
		assertThat(ida.motorista()).isEqualTo("Ademir Pereira");
		assertThat(ida.kmPrevisto()).isEqualByComparingTo("62");
	}

	@Test
	void ca15_aFichaDa101MostraOsTurnosABCComOsHorariosDoSeed() throws Exception {
		String ficha = ler(entrar("diretor.lessa@exemplo.com.br"), "/api/linhas/" + LINHA_101);
		assertThat(JsonPath.<List<String>>read(ficha, "$.escalaPadrao[*].turno")).containsExactly("A", "B", "C");
		assertThat(JsonPath.<List<String>>read(ficha, "$.escalaPadrao[*].horarios[*].saida")).containsExactly("04:35",
				"14:05", "12:35", "22:05", "20:35", "06:05");
		assertThat((String) JsonPath.read(ficha, "$.valeDe")).isEqualTo("2024-03-01");
		assertThat((Boolean) JsonPath.read(ficha, "$.ativa")).isTrue();
		String lista = ler(entrar("diretor.lessa@exemplo.com.br"), "/api/linhas");
		assertThat(JsonPath.<List<String>>read(lista, "$[*].situacao")).hasSize(12).containsOnly("ativa");
	}

	@Test
	void ca5_o1009ApareceComONaOficinaHojeSemBloquear() throws Exception {
		String opcoes = ler(entrar("julio.ramos@exemplo.com.br"), "/api/linhas/opcoes");
		assertThat(JsonPath.<List<String>>read(opcoes, "$.veiculos[?(@.rotulo == '1009')].aviso"))
			.containsExactly("na oficina hoje");
		assertThat(JsonPath.<List<Object>>read(opcoes, "$.veiculos[?(@.rotulo == '1001')].aviso")).containsExactly((Object) null);
	}

	@Test
	void ca4_aRemocaoDoTrevoDoRiachoDizOsPassageirosLidosDoBanco() throws Exception {
		int passageiros = EmpresaContexto.executarComo(HML, () -> transacao.execute(s -> jdbc.sql("""
				select count(*) from movia.passageiro p join movia.ponto_embarque pe on pe.id = p.ponto_id
				 where pe.linha_id = ? and pe.nome = 'Trevo do Riacho' and p.ativo""")
			.param(LINHA_101)
			.query(Integer.class)
			.single()));
		assertThat(passageiros).isPositive();
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String ficha = ler(diretor, "/api/linhas/" + LINHA_101);
		List<String> ids = JsonPath.read(ficha, "$.pontos[*].id");
		List<String> nomes = JsonPath.read(ficha, "$.pontos[*].nome");
		List<Integer> minutos = JsonPath.read(ficha, "$.pontos[*].minutosAntesDaChegada");
		StringBuilder semOTrevo = new StringBuilder();
		for (int i = 0; i < ids.size(); i++) {
			if (nomes.get(i).equals("Trevo do Riacho")) {
				continue;
			}
			semOTrevo.append(semOTrevo.isEmpty() ? "" : ", ")
				.append("{\"id\": \"%s\", \"nome\": \"%s\", \"minutosAntesDaChegada\": %d}".formatted(ids.get(i),
						nomes.get(i), minutos.get(i)));
		}
		MockHttpServletResponse r = enviar(diretor, put("/api/linhas/" + LINHA_101 + "/pontos"),
				"{\"versao\": %d, \"pontos\": [%s]}".formatted((Integer) JsonPath.read(ficha, "$.versao"), semOTrevo));
		assertThat(r.getStatus()).isEqualTo(422);
		assertThat((String) JsonPath.read(texto(r), "$.title")).isEqualTo("O ponto Trevo do Riacho tem " + passageiros
				+ " passageiros. Ele só sai da linha quando não houver passageiros nele.");
	}

	@Test
	void ultimo_ca6_mudarOTurnoADa101NaoMexeNasMarcadasDeD1aD7() throws Exception {
		String consulta = """
				select count(*) || ':' || string_agg(concat(v.id, v.veiculo_id, v.motorista_id, v.saida_prevista,
				       v.chegada_prevista, v.status), '|' order by v.id)
				  from movia.viagem v where v.linha_id = ?""";
		String antes = noBanco(consulta);
		assertThat(antes).doesNotStartWith("0:");
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String ficha = ler(diretor, "/api/linhas/" + LINHA_101);
		String turnoA = JsonPath.<List<String>>read(ficha, "$.escalaPadrao[?(@.turno == 'A')].turnoId").getFirst();
		String onibus1009 = JsonPath
			.<List<String>>read(ler(diretor, "/api/linhas/opcoes"), "$.veiculos[?(@.rotulo == '1009')].id")
			.getFirst();
		String ademir = JsonPath.<List<String>>read(ficha, "$.escalaPadrao[?(@.turno == 'A')].motoristaId").getFirst();
		MockHttpServletResponse r = enviar(diretor, put("/api/linhas/" + LINHA_101 + "/turnos/" + turnoA), """
				{"versao": %d, "veiculoId": "%s", "motoristaId": "%s", "horarios": [
				  {"sentido": "ida", "saida": "04:40", "dias": [1, 2, 3, 4, 5, 6]},
				  {"sentido": "volta", "saida": "14:05", "dias": [1, 2, 3, 4, 5, 6, 7]}]}"""
			.formatted((Integer) JsonPath.read(ficha, "$.versao"), onibus1009, ademir));
		assertThat(r.getStatus()).as(texto(r)).isEqualTo(200);
		assertThat((String) JsonPath.read(texto(r), "$.aviso")).startsWith("As ")
			.endsWith(" viagens já marcadas desta linha (até 13/10/2026) não mudam. Para mudá-las, use a Escala do dia ou Viagens.");
		assertThat(noBanco(consulta)).isEqualTo(antes);
	}

	// --- apoio ---

	List<LinhasDaEmpresa.ViagemDoMolde> molde(LocalDate dia) {
		return EmpresaContexto.executarComo(HML, () -> linhas.moldeDoDia(dia));
	}

	String noBanco(String sql) {
		return EmpresaContexto.executarComo(HML,
				() -> transacao.execute(s -> jdbc.sql(sql).param(LINHA_101).query(String.class).single()));
	}

	ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	String ler(ClienteDaApi api, String url) throws Exception {
		MockHttpServletResponse r = mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
		assertThat(r.getStatus()).as(url).isEqualTo(200);
		return texto(r);
	}

	MockHttpServletResponse enviar(ClienteDaApi api,
			org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder req, String corpo) throws Exception {
		return mvc.perform(api.comSessao(req).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(corpo))
			.andReturn()
			.getResponse();
	}

	static String texto(MockHttpServletResponse r) throws Exception {
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

}
