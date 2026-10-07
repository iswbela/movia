package br.com.movia;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;

/** CA-3: senhas só por variável de ambiente; o .env real fica fora do Git. */
class SemSegredosNoRepositorioTest {

	private static final Path RAIZ = Path.of("..").toAbsolutePath().normalize();

	@Test
	void ca3_configuracaoDoBackendNaoTemSenhaLiteral() throws IOException {
		try (Stream<Path> arquivos = Files.list(Path.of("src/main/resources"))) {
			List<String> linhasComSenha = arquivos.filter(p -> p.getFileName().toString().startsWith("application"))
				.flatMap(SemSegredosNoRepositorioTest::linhas)
				.filter(l -> l.trim().matches("(password|secret|token|chave)\\s*:.*"))
				.filter(l -> !l.trim().matches("\\w+\\s*:\\s*\\$\\{[A-Z0-9_]+}"))
				.toList();
			assertThat(linhasComSenha).as("senhas precisam vir de ${VARIAVEL} sem valor padrão").isEmpty();
		}
	}

	@Test
	void ca3_envFicaForaDoGitEOExemploFicaDentro() throws IOException {
		List<String> gitignore = Files.readAllLines(RAIZ.resolve(".gitignore"));
		assertThat(gitignore).contains(".env", "!.env.example");
		assertThat(RAIZ.resolve(".env.example")).exists();
	}

	private static Stream<String> linhas(Path arquivo) {
		try {
			return Files.readAllLines(arquivo).stream();
		}
		catch (IOException e) {
			throw new java.io.UncheckedIOException(e);
		}
	}

}
