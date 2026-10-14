package br.com.movia.teste;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.test.context.DynamicPropertyRegistry;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;

/**
 * Um PostgreSQL + PostGIS real por execução de testes (RN-14), com a mesma imagem do
 * {@code compose.yaml} e o mesmo script de papéis do ambiente local.
 */
public final class PostgresDeTeste {

	public static final String PAPEL_DONO = "movia_owner";
	public static final String PAPEL_APP = "movia_app";
	public static final String SENHA_DONO = "teste-owner";
	public static final String SENHA_APP = "teste-app";

	static final Path RAIZ_DO_REPOSITORIO = Path.of("..").toAbsolutePath().normalize();

	private static final PostgreSQLContainer CONTAINER = iniciar();

	private PostgresDeTeste() {
	}

	public static PostgreSQLContainer container() {
		return CONTAINER;
	}

	/** Aplicação com o papel sem privilégios; Flyway com o papel dono, incluindo a tabela de amostra. */
	public static void registrar(DynamicPropertyRegistry registro) {
		registro.add("spring.datasource.url", CONTAINER::getJdbcUrl);
		registro.add("spring.datasource.username", () -> PAPEL_APP);
		registro.add("spring.datasource.password", () -> SENHA_APP);
		registro.add("spring.flyway.url", CONTAINER::getJdbcUrl);
		registro.add("spring.flyway.user", () -> PAPEL_DONO);
		registro.add("spring.flyway.password", () -> SENHA_DONO);
		registro.add("spring.flyway.locations", () -> "classpath:db/migration,classpath:db/teste");
		desligarAgendas(registro);
	}

	/**
	 * A conferência de prazos (017b) não roda sozinha nos testes: eles a chamam com o relógio de teste, sem
	 * depender da hora em que rodam.
	 */
	public static void desligarAgendas(DynamicPropertyRegistry registro) {
		registro.add("movia.prazos.conferencia.diaria", () -> "-");
		registro.add("movia.prazos.conferencia.repeticao", () -> "-");
		registro.add("movia.prazos.conferencia.alarme", () -> "-");
	}

	public static String imagemDoCompose() {
		try {
			String compose = Files.readString(RAIZ_DO_REPOSITORIO.resolve("compose.yaml"));
			Matcher m = Pattern.compile("image:\\s*(postgis/postgis:\\S+)").matcher(compose);
			if (!m.find()) {
				throw new IllegalStateException("compose.yaml não declara a imagem postgis/postgis");
			}
			return m.group(1);
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	private static PostgreSQLContainer iniciar() {
		DockerImageName imagem = DockerImageName.parse(imagemDoCompose()).asCompatibleSubstituteFor("postgres");
		Path script = RAIZ_DO_REPOSITORIO.resolve("infra/postgres/init/20-movia-papeis.sh");
		PostgreSQLContainer container = new PostgreSQLContainer(imagem)
			.withDatabaseName("movia")
			.withEnv("MOVIA_DB_OWNER_PASSWORD", SENHA_DONO)
			.withEnv("MOVIA_DB_APP_PASSWORD", SENHA_APP)
			.withCopyFileToContainer(MountableFile.forHostPath(script, 0755),
					"/docker-entrypoint-initdb.d/20-movia-papeis.sh")
			// Cada contexto Spring em cache mantém o seu pool (até 10 conexões), e os testes com
			// propriedades próprias criam contextos a mais: o padrão de 100 conexões não basta.
			.withCommand("postgres", "-c", "fsync=off", "-c", "max_connections=500")
			// A primeira subida do PostGIS instala as extensões e pode passar de um minuto.
			.withStartupTimeout(Duration.ofMinutes(3));
		container.start();
		return container;
	}

}
