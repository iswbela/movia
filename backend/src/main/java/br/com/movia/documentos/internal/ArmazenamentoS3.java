package br.com.movia.documentos.internal;

import java.net.URI;
import java.util.concurrent.atomic.AtomicBoolean;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.stereotype.Component;

import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.S3Exception;

/**
 * Armazenamento em S3 (MinIO no ambiente local). O bucket é criado na primeira gravação, se não
 * existir, e é privado: nenhum objeto é público. A aplicação sobe mesmo com o storage fora do ar;
 * só gravar e ler falham, com {@link Armazenamento.Indisponivel}.
 */
@Component
@EnableConfigurationProperties(ConfiguracaoDosArquivos.class)
class ArmazenamentoS3 implements Armazenamento {

	private final S3Client s3;
	private final String bucket;
	private final AtomicBoolean bucketConferido = new AtomicBoolean();

	ArmazenamentoS3(ConfiguracaoDosArquivos config) {
		this.bucket = config.bucket();
		this.s3 = S3Client.builder()
			.endpointOverride(URI.create(config.endereco()))
			.region(Region.of(config.regiao()))
			.credentialsProvider(
					StaticCredentialsProvider.create(AwsBasicCredentials.create(config.usuario(), config.senha())))
			.forcePathStyle(true)
			.build();
	}

	@Override
	public void guardar(String chave, String tipoDeConteudo, byte[] conteudo) {
		try {
			conferirBucket();
			s3.putObject(b -> b.bucket(bucket).key(chave).contentType(tipoDeConteudo),
					RequestBody.fromBytes(conteudo));
		}
		catch (SdkException erro) {
			throw new Indisponivel(erro);
		}
	}

	@Override
	public byte[] ler(String chave) {
		try {
			return s3.getObjectAsBytes(b -> b.bucket(bucket).key(chave)).asByteArray();
		}
		catch (SdkException erro) {
			throw new Indisponivel(erro);
		}
	}

	private void conferirBucket() {
		if (bucketConferido.get()) {
			return;
		}
		try {
			s3.headBucket(b -> b.bucket(bucket));
		}
		catch (S3Exception erro) {
			if (erro.statusCode() != 404) {
				throw erro;
			}
			s3.createBucket(b -> b.bucket(bucket));
		}
		bucketConferido.set(true);
	}

}
