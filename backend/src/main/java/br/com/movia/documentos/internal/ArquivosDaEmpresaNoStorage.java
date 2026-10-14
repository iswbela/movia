package br.com.movia.documentos.internal;

import java.util.UUID;

import org.springframework.stereotype.Component;

import br.com.movia.documentos.ArquivosDaEmpresa;
import br.com.movia.empresas.EmpresaContexto;

/** Os arquivos da empresa no mesmo storage dos documentos, com a chave {@code <empresa>/<pasta>/<uuid>}. */
@Component
class ArquivosDaEmpresaNoStorage implements ArquivosDaEmpresa {

	private final Armazenamento armazenamento;

	ArquivosDaEmpresaNoStorage(Armazenamento armazenamento) {
		this.armazenamento = armazenamento;
	}

	@Override
	public String guardar(String pasta, String tipoDeConteudo, byte[] conteudo) {
		if (!pasta.matches("[a-z]+")) {
			throw new IllegalArgumentException("Pasta inválida: " + pasta);
		}
		String chave = empresa() + "/" + pasta + "/" + UUID.randomUUID();
		try {
			armazenamento.guardar(chave, tipoDeConteudo, conteudo);
		}
		catch (Armazenamento.Indisponivel erro) {
			throw new Indisponivel(erro);
		}
		return chave;
	}

	@Override
	public byte[] ler(String chave) {
		if (!chave.startsWith(empresa() + "/")) {
			throw new IllegalArgumentException("A chave não é da empresa do contexto");
		}
		try {
			return armazenamento.ler(chave);
		}
		catch (Armazenamento.Indisponivel erro) {
			throw new Indisponivel(erro);
		}
	}

	private static UUID empresa() {
		return EmpresaContexto.atual()
			.orElseThrow(() -> new IllegalStateException("Arquivo da empresa sem empresa no contexto"));
	}

}
