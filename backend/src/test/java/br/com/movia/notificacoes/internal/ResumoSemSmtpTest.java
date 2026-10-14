package br.com.movia.notificacoes.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.TesteIntegrado;

/**
 * CA-10 da 020: sem endereço de SMTP (o caso de todos os testes integrados), a aplicação sobe normalmente e o job
 * não grava fotografia nem envio, mesmo com um diretor na empresa e às 05:00.
 */
class ResumoSemSmtpTest extends TesteIntegrado {

	@Autowired
	ResumoDiario resumo;

	@Test
	void ca10_semSmtp_oJobNaoGravaFotografiaNemEnvio() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa("Viação Sem SMTP 020", true);
		UUID diretor = BancoComoDono.criarUsuario("Diretor Sem SMTP", "diretor.sem.smtp.020@exemplo.com.br",
				"Senha-de-teste-1", true);
		BancoComoDono.vincular(empresa, diretor, "diretor", true);

		ResumoDiario.Resultado r = resumo.executar(LocalDate.now(ResumoDiario.FUSO)
			.atTime(LocalTime.of(5, 0))
			.atZone(ResumoDiario.FUSO)
			.toInstant());

		assertThat(r.ligado()).isFalse();
		assertThat(contar(empresa, "resumo_fotografia")).isZero();
		assertThat(contar(empresa, "resumo_envio")).isZero();
	}

	private static long contar(UUID empresa, String tabela) throws Exception {
		List<Long> total = new ArrayList<>();
		try (Connection c = BancoComoDono.conectar(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + empresa + "', true)");
			try (ResultSet rs = st.executeQuery("select count(*) from movia." + tabela)) {
				rs.next();
				total.add(rs.getLong(1));
			}
			c.commit();
		}
		return total.getFirst();
	}

}
