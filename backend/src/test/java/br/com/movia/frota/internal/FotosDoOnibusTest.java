package br.com.movia.frota.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;

/** As fotos do ônibus (demanda 054), com Postgres e MinIO reais: envio, troca, exclusão, galeria e isolamento. */
class FotosDoOnibusTest extends ApoioDasFotosDoOnibus {

	@Test
	void ca1_enviarAFotoDaFrente_galeriaMostraAFrenteEAsOutrasSemFoto() throws Exception {
		Cenario c = cenario();
		MockMultipartFile frente = jpg("frente", 2 * 1024 * 1024);

		MockHttpServletResponse r = editar(c, edicao(c.admin(), c.onibus()), frente);
		assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(200);
		assertThat(JsonPath.<Integer>read(r.getContentAsString(), "$.mudancas")).isEqualTo(1);

		String ficha = ficha(c.admin(), c.onibus()).getContentAsString();
		String id = JsonPath.read(ficha, "$.ficha.fotos.frente.id");
		assertThat(JsonPath.<String>read(ficha, "$.ficha.fotos.frente.enviadaPor")).isEqualTo("Marcela Bastos");
		assertThat(JsonPath.<Object>read(ficha, "$.ficha.fotos.lateral")).isNull();
		assertThat(JsonPath.<Object>read(ficha, "$.ficha.fotos.interior")).isNull();

		MockHttpServletResponse arquivo = foto(c.admin(), c.onibus(), id);
		assertThat(arquivo.getStatus()).isEqualTo(200);
		assertThat(arquivo.getContentType()).isEqualTo("image/jpeg");
		assertThat(arquivo.getContentAsByteArray()).isEqualTo(frente.getBytes());
		assertThat(arquivo.getHeader("Cache-Control")).contains("private");
	}

	@Test
	void ca2_ca5Rn5_trocarAFrenteEExcluirALateral_galeriaEHistoricoComOAutor_semApagarNada() throws Exception {
		Cenario c = cenario();
		assertThat(editar(c, edicao(c.admin(), c.onibus()), jpg("frente", 2048), png("lateral")).getStatus())
			.isEqualTo(200);
		String antes = ficha(c.admin(), c.onibus()).getContentAsString();
		String frenteAntiga = JsonPath.read(antes, "$.ficha.fotos.frente.id");

		Map<String, Object> d = edicao(c.admin(), c.onibus());
		d.put("fotosExcluidas", List.of("lateral"));
		MockMultipartFile nova = jpg("frente", 3000);
		MockHttpServletResponse r = editar(c, d, nova);
		assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(200);

		String depois = ficha(c.admin(), c.onibus()).getContentAsString();
		String frenteNova = JsonPath.read(depois, "$.ficha.fotos.frente.id");
		assertThat(frenteNova).isNotEqualTo(frenteAntiga);
		assertThat(JsonPath.<Object>read(depois, "$.ficha.fotos.lateral")).isNull();
		assertThat(foto(c.admin(), c.onibus(), frenteNova).getContentAsByteArray()).isEqualTo(nova.getBytes());

		List<HistoricoDeRegistros.Entrada> entradas = historicoDo(c.empresa(), c.onibus());
		assertThat(entradas).filteredOn(e -> e.detalhe() != null && e.detalhe().containsKey("foto"))
			.extracting(e -> e.detalhe().get("texto"))
			.contains("Foto da frente enviada", "Foto da lateral enviada", "Foto da frente trocada",
					"Foto da lateral excluída");
		assertThat(entradas).filteredOn(e -> e.detalhe() != null && "excluida".equals(e.detalhe().get("acao")))
			.extracting(HistoricoDeRegistros.Entrada::autorNome)
			.containsExactly("Marcela Bastos");
		// RN-5: nada se apaga; as fotos trocadas e excluídas continuam registradas.
		assertThat(fotosGravadas(c.empresa())).isEqualTo(3);
	}

	@Test
	void ca4_pdfOuTextoComNomeDeJpgOuFotoDe12Mb_422ComAsMensagensENadaGravado() throws Exception {
		Cenario c = cenario();
		byte[] pdf = "%PDF-1.4 teste".getBytes(StandardCharsets.US_ASCII);
		MockMultipartFile comoPdf = new MockMultipartFile("foto.frente", "foto.pdf", "application/pdf", pdf);
		MockMultipartFile textoComoJpg = new MockMultipartFile("foto.lateral", "foto.jpg", "image/jpeg",
				"não é uma foto".getBytes(StandardCharsets.UTF_8));
		MockMultipartFile grande = jpg("interior", 10 * 1024 * 1024 + 1);
		Map<String, Object> d = edicao(c.admin(), c.onibus());
		d.put("placa", "FTO2B05");

		MockHttpServletResponse r = editar(c, d, comoPdf, textoComoJpg, grande);

		assertThat(r.getStatus()).isEqualTo(422);
		assertThat(JsonPath.<String>read(r.getContentAsString(), "$.erros['fotos.frente']"))
			.isEqualTo("Envie uma foto (JPG ou PNG).");
		assertThat(JsonPath.<String>read(r.getContentAsString(), "$.erros['fotos.lateral']"))
			.isEqualTo("Envie uma foto (JPG ou PNG).");
		assertThat(JsonPath.<String>read(r.getContentAsString(), "$.erros['fotos.interior']"))
			.isEqualTo("O arquivo passa de 10 MB. Envie um arquivo menor.");
		assertThat(fotosGravadas(c.empresa())).isZero();
		assertThat(JsonPath.<String>read(ficha(c.admin(), c.onibus()).getContentAsString(), "$.placa"))
			.isEqualTo("FTO1A05");
	}

	@Test
	void ca7_trafegoVeAFotoMasNaoEnvia403() throws Exception {
		Cenario c = cenario();
		assertThat(editar(c, edicao(c.admin(), c.onibus()), jpg("frente", 2048)).getStatus()).isEqualTo(200);
		String id = JsonPath.read(ficha(c.admin(), c.onibus()).getContentAsString(), "$.ficha.fotos.frente.id");
		ClienteDaApi trafego = entrarComo(c.empresa(), "trafego", "Júlio Ramos");

		assertThat(foto(trafego, c.onibus(), id).getStatus()).isEqualTo(200);
		MockHttpServletResponse r = enviar(trafego, "/api/onibus/" + c.onibus() + "/cadastro",
				edicao(c.admin(), c.onibus()), jpg("lateral", 2048));
		assertThat(r.getStatus()).isEqualTo(403);
		assertThat(fotosGravadas(c.empresa())).isEqualTo(1);
	}

	@Test
	void ca9_isolamento_outraEmpresaRecebe404NaFotoENaoVeOOnibus() throws Exception {
		Cenario a = cenario();
		assertThat(editar(a, edicao(a.admin(), a.onibus()), jpg("frente", 2048)).getStatus()).isEqualTo(200);
		String id = JsonPath.read(ficha(a.admin(), a.onibus()).getContentAsString(), "$.ficha.fotos.frente.id");

		UUID b = BancoComoDono.criarEmpresa(true);
		ClienteDaApi deB = entrarComo(b, "administrador", "Admin de B");
		assertThat(foto(deB, a.onibus(), id).getStatus()).isEqualTo(404);
		assertThat(ficha(deB, a.onibus()).getStatus()).isEqualTo(404);
		// A foto de A com o id de um ônibus de B também não sai.
		Map<String, Object> d = dados("2001", "FTO3C01");
		MockHttpServletResponse r = enviar(deB, "/api/onibus/cadastro", d);
		UUID onibusDeB = UUID.fromString(JsonPath.read(r.getContentAsString(), "$.id"));
		assertThat(foto(deB, onibusDeB, id).getStatus()).isEqualTo(404);
		assertThat(fotosGravadas(b)).isZero();
	}

	@Test
	void ca10_onibusDesativadoContinuaComAFotoNaFicha() throws Exception {
		Cenario c = cenario();
		assertThat(editar(c, edicao(c.admin(), c.onibus()), jpg("interior", 2048)).getStatus()).isEqualTo(200);
		MockHttpServletResponse desativar = mvc.perform(c.admin()
			.comSessao(post("/api/onibus/" + c.onibus() + "/desativar"))
			.contentType("application/json")
			.content("{\"motivo\": \"vendido\"}")
			.with(csrf())).andReturn().getResponse();
		assertThat(desativar.getStatus()).isEqualTo(200);

		ClienteDaApi diretor = entrarComo(c.empresa(), "diretor", "Sr. Lessa");
		String ficha = ficha(diretor, c.onibus()).getContentAsString();
		assertThat(JsonPath.<Boolean>read(ficha, "$.ativo")).isFalse();
		String id = JsonPath.read(ficha, "$.ficha.fotos.interior.id");
		assertThat(foto(diretor, c.onibus(), id).getStatus()).isEqualTo(200);
	}

}
