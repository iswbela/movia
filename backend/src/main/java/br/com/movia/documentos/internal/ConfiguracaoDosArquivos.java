package br.com.movia.documentos.internal;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Endereço, bucket e credenciais do object storage, vindos de variáveis de ambiente (sem segredo
 * no código). Ver {@code movia.arquivos} no application.yml.
 */
@ConfigurationProperties("movia.arquivos")
record ConfiguracaoDosArquivos(String endereco, String bucket, String regiao, String usuario, String senha) {
}
