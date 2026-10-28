package br.com.movia.frota.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.documentos.ArquivosDaEmpresa;

/** CA-5 da 054: com o storage fora do ar, a placa e a foto não mudam (tudo ou nada) e a tela recebe o 503. */
class FotosDoOnibusForaDoArTest extends ApoioDasFotosDoOnibus {

	@MockitoBean
	ArquivosDaEmpresa arquivos;

	@Test
	void ca5_storageForaDoAr_placaEFotoNaoMudam_503ComAMensagem() throws Exception {
		Cenario c = cenario();
		when(arquivos.guardar(anyString(), anyString(), any()))
			.thenThrow(new ArquivosDaEmpresa.Indisponivel(new RuntimeException("fora do ar")));
		Map<String, Object> d = edicao(c.admin(), c.onibus());
		d.put("placa", "FTO9Z05");

		MockHttpServletResponse r = editar(c, d, jpg("frente", 2048));

		assertThat(r.getStatus()).isEqualTo(503);
		assertThat(JsonPath.<String>read(r.getContentAsString(), "$.title"))
			.isEqualTo("Não foi possível enviar as fotos agora. Tente de novo em alguns minutos.");
		String ficha = ficha(c.admin(), c.onibus()).getContentAsString();
		assertThat(JsonPath.<String>read(ficha, "$.placa")).isEqualTo("FTO1A05");
		assertThat(JsonPath.<Object>read(ficha, "$.ficha.fotos.frente")).isNull();
		assertThat(fotosGravadas(c.empresa())).isZero();
		assertThat(historicoDo(c.empresa(), c.onibus())).noneMatch(e -> e.detalhe() != null
				&& e.detalhe().containsKey("foto"));
		assertThat(UUID.fromString(JsonPath.read(ficha, "$.id"))).isEqualTo(c.onibus());
	}

}
