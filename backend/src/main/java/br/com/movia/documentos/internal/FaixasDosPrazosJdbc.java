package br.com.movia.documentos.internal;

import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.movia.documentos.FaixasDosPrazos;
import br.com.movia.empresas.EmpresaContexto;

/** Faixas da empresa do contexto por SQL; o RLS limita à empresa da transação (demanda 035). */
@Component
class FaixasDosPrazosJdbc implements FaixasDosPrazos {

	private final JdbcClient jdbc;

	FaixasDosPrazosJdbc(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	@Override
	public Faixas ler() {
		return jdbc.sql("select critico_dias, atencao_dias, versao from movia.faixa_severidade")
			.query((rs, i) -> new Faixas(rs.getInt("critico_dias"), rs.getInt("atencao_dias"), rs.getInt("versao")))
			.optional()
			.orElse(new Faixas(FaixasDeSeveridade.PADRAO.getCriticoDias(), FaixasDeSeveridade.PADRAO.getAtencaoDias(), 0));
	}

	@Override
	public boolean gravar(int criticoDias, int atencaoDias, int versaoEsperada) {
		UUID empresa = EmpresaContexto.atual()
			.orElseThrow(() -> new IllegalStateException("Faixas dos prazos sem empresa no contexto"));
		int gravadas = jdbc.sql("""
				update movia.faixa_severidade set critico_dias = ?, atencao_dias = ?, versao = versao + 1
				 where empresa_id = ? and versao = ?""").params(criticoDias, atencaoDias, empresa, versaoEsperada).update();
		if (gravadas == 0 && versaoEsperada == 0) {
			gravadas = jdbc.sql("""
					insert into movia.faixa_severidade (empresa_id, critico_dias, atencao_dias, versao) values (?, ?, ?, 1)
					on conflict (empresa_id) do nothing""").params(empresa, criticoDias, atencaoDias).update();
		}
		return gravadas == 1;
	}

}
