package br.com.movia.teste;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.test.context.DynamicPropertyRegistry;
import org.testcontainers.containers.MinIOContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * Um MinIO real por execução de testes, com a mesma imagem do {@code compose.yaml}: os arquivos
 * dos documentos vão para um object storage de verdade (demanda 011a). Sobe na primeira vez que é
 * usado.
 */
public final class ArmazenamentoDeTeste {

	public static final String BUCKET = "movia-documentos-teste";

	private static MinIOContainer container;

	private ArmazenamentoDeTeste() {
	}

	public static synchronized MinIOContainer container() {
		if (container == null) {
			container = new MinIOContainer(DockerImageName.parse(imagemDoCompose()).asCompatibleSubstituteFor("minio/minio"))
				.withUserName("movia-teste")
				.withPassword("movia-teste-senha");
			container.start();
		}
		return container;
	}

	public static void registrar(DynamicPropertyRegistry registro) {
		registro.add("movia.arquivos.endereco", () -> container().getS3URL());
		registro.add("movia.arquivos.bucket", () -> BUCKET);
		registro.add("movia.arquivos.usuario", () -> container().getUserName());
		registro.add("movia.arquivos.senha", () -> container().getPassword());
	}

	static String imagemDoCompose() {
		try {
			String compose = Files.readString(PostgresDeTeste.RAIZ_DO_REPOSITORIO.resolve("compose.yaml"));
			Matcher m = Pattern.compile("image:\\s*(\\S*minio\\S*)").matcher(compose);
			if (!m.find()) {
				throw new IllegalStateException("compose.yaml não declara a imagem do MinIO");
			}
			return m.group(1);
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

}
