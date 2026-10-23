package br.com.movia.empresas.internal;

import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.empresas.DadosDaEmpresa;
import br.com.movia.empresas.EmpresaContexto;

/** Dados da empresa do contexto por SQL; o RLS limita tudo à empresa da transação (demanda 035). */
@Component
class DadosDaEmpresaJdbc implements DadosDaEmpresa {

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;

	DadosDaEmpresaJdbc(JdbcClient jdbc, TransactionTemplate transacao) {
		this.jdbc = jdbc;
		this.transacao = transacao;
	}

	/** Na transação de quem chama, ou numa própria (com a empresa do contexto). */
	@Override
	public Dados ler() {
		return transacao.execute(s -> jdbc.sql("""
				select e.codigo, e.nome, d.telefone, coalesce(d.versao, 0) as versao, l.id as logo_id, l.chave, l.tipo
				  from movia.empresa e
				  left join movia.empresa_dados d on d.empresa_id = e.id
				  left join movia.empresa_logo l on l.id = d.logo_id
				""").query((rs, i) -> {
			UUID logo = rs.getObject("logo_id", UUID.class);
			return new Dados(rs.getString("codigo"), rs.getString("nome"), rs.getString("telefone"),
					logo == null ? null : new Logo(logo, rs.getString("chave"), rs.getString("tipo")),
					rs.getInt("versao"));
		}).single());
	}

	@Override
	public boolean gravar(int versaoEsperada, Mudanca mudanca) {
		UUID empresa = EmpresaContexto.atual()
			.orElseThrow(() -> new IllegalStateException("Dados da empresa sem empresa no contexto"));
		Dados atual = ler();
		if (atual.versao() != versaoEsperada) {
			return false;
		}
		UUID logo = atual.logo() == null ? null : atual.logo().id();
		if (mudanca.logoNovo() != null) {
			logo = UUID.randomUUID();
			jdbc.sql("insert into movia.empresa_logo (id, empresa_id, chave, tipo, tamanho) values (?, ?, ?, ?, ?)")
				.params(logo, empresa, mudanca.logoNovo().chave(), mudanca.logoNovo().tipo(), mudanca.logoNovo().tamanho())
				.update();
		}
		else if (mudanca.removerLogo()) {
			logo = null;
		}
		// A versão é conferida de novo na gravação: quem chega depois não acha a linha na versão esperada.
		int gravadas = jdbc.sql("""
				update movia.empresa_dados set telefone = ?, logo_id = ?, versao = versao + 1, alterado_em = now()
				 where empresa_id = ? and versao = ?""").params(mudanca.telefone(), logo, empresa, versaoEsperada).update();
		if (gravadas == 0) {
			if (versaoEsperada != 0) {
				return false;
			}
			gravadas = jdbc.sql("""
					insert into movia.empresa_dados (empresa_id, telefone, logo_id, versao) values (?, ?, ?, 1)
					on conflict (empresa_id) do nothing""").params(empresa, mudanca.telefone(), logo).update();
			if (gravadas == 0) {
				return false;
			}
		}
		if (!atual.nome().equals(mudanca.nome())) {
			jdbc.sql("update movia.empresa set nome = ? where id = ?").params(mudanca.nome(), empresa).update();
		}
		if (mudanca.codigo() != null && !atual.codigo().equals(mudanca.codigo())) {
			jdbc.sql("update movia.empresa set codigo = ? where id = ?").params(mudanca.codigo(), empresa).update();
		}
		return true;
	}

}
