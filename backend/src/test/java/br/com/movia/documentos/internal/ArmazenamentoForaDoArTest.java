package br.com.movia.documentos.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ProblemDetail;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.documentos.DocumentosDosDonos;
import br.com.movia.documentos.DonoTipo;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.TesteIntegrado;

/** CA-18 da 011a: com o storage fora do ar, salvar recusa com 503 e nada é gravado. */
class ArmazenamentoForaDoArTest extends TesteIntegrado {

	@MockitoBean
	Armazenamento armazenamento;

	@Autowired
	DocumentosDosDonos documentos;

	@Autowired
	TransactionTemplate transacao;

	@Autowired
	JdbcClient jdbc;

	@Test
	void ca18_storageForaDoAr_nadaMuda() {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		DocumentosDeTeste.criarCatalogo(empresa);
		UUID tipo = DocumentosDeTeste.idDoTipo(empresa, "veiculo", "Seguro APP/RC");
		UUID onibus = UUID.randomUUID();
		doThrow(new Armazenamento.Indisponivel(new RuntimeException("fora do ar"))).when(armazenamento)
			.guardar(anyString(), anyString(), any());
		String validade = LocalDate.now(ZoneId.of("America/Sao_Paulo")).plusYears(1).toString();
		byte[] pdf = "%PDF-1.4 teste".getBytes(StandardCharsets.US_ASCII);

		assertThatThrownBy(() -> EmpresaContexto.executarComo(empresa,
				() -> documentos.registrar(new DocumentosDosDonos.Registro(DonoTipo.VEICULO, onibus, "onibus", "1003",
						tipo, null, validade, new DocumentosDosDonos.ArquivoEnviado("seguro.pdf", pdf)))))
			.isInstanceOf(Armazenamento.Indisponivel.class);

		EmpresaContexto.executarComo(empresa, () -> transacao.executeWithoutResult(s -> {
			assertThat(jdbc.sql("select count(*) from movia.documento").query(Long.class).single()).isZero();
			assertThat(jdbc.sql("select count(*) from movia.historico where registro_id = ?")
				.param(onibus)
				.query(Long.class)
				.single()).isZero();
		}));
		// Pela API, a falha do storage vira 503 com a mensagem da tela.
		ProblemDetail resposta = new ErrosDosDocumentos()
			.armazenamento(new Armazenamento.Indisponivel(new RuntimeException("fora do ar")));
		assertThat(resposta.getStatus()).isEqualTo(503);
		assertThat(resposta.getTitle())
			.isEqualTo("Não foi possível salvar agora. Verifique sua conexão e tente de novo.");
	}

}
