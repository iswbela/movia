package br.com.movia.empresas;

import java.util.UUID;

/**
 * Lê o acesso das pessoas na empresa do contexto (demanda 050a): os perfis do vínculo ativo e as permissões que
 * eles dão. Os perfis e os vínculos são isolados por empresa (RLS); sem contexto, ninguém tem acesso.
 */
public interface AcessosDaEmpresa {

	/**
	 * O acesso da pessoa na empresa do contexto: o do admin Movia, se ele tiver a marca; senão, o dos perfis do
	 * vínculo ativo dela ({@link Acesso#NENHUM} sem vínculo ativo).
	 */
	Acesso daPessoa(UUID usuarioId, boolean adminMovia);

}
