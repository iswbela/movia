package br.com.movia.usuarios.internal;

import java.util.List;

import org.springframework.stereotype.Component;

import br.com.movia.empresas.Perfil;
import br.com.movia.usuarios.PessoasDaEmpresa;

/** {@link PessoasDaEmpresa} pela mesma leitura da lista de usuários ({@link ContasJdbc#daEmpresa()}). */
@Component
class PessoasDaEmpresaJdbc implements PessoasDaEmpresa {

	private final ContasJdbc contas;

	PessoasDaEmpresaJdbc(ContasJdbc contas) {
		this.contas = contas;
	}

	@Override
	public List<Pessoa> ativas() {
		return contas.daEmpresa()
			.stream()
			.filter(ContasJdbc.Pessoa::ativa)
			.map(p -> new Pessoa(p.id(), p.nome(), p.email(), Perfil.doCodigo(p.perfil())))
			.toList();
	}

}
