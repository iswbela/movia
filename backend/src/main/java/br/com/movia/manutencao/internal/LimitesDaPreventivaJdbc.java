package br.com.movia.manutencao.internal;

import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.manutencao.LimitesDaPreventiva;

/** Limites da empresa do contexto por SQL; o RLS limita à empresa da transação (demanda 035). */
@Component
class LimitesDaPreventivaJdbc implements LimitesDaPreventiva {

	private final JdbcClient jdbc;

	LimitesDaPreventivaJdbc(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	@Override
	public Limites ler() {
		return ler(jdbc);
	}

	static Limites ler(JdbcClient jdbc) {
		return jdbc.sql("select km, dias, versao from movia.preventiva_limite")
			.query((rs, i) -> new Limites(rs.getInt("km"), rs.getInt("dias"), rs.getInt("versao")))
			.optional()
			.orElse(new Limites(KM_PADRAO, DIAS_PADRAO, 0));
	}

	@Override
	public boolean gravar(int km, int dias, int versaoEsperada) {
		UUID empresa = EmpresaContexto.atual()
			.orElseThrow(() -> new IllegalStateException("Limites da preventiva sem empresa no contexto"));
		int gravadas = jdbc.sql("""
				update movia.preventiva_limite set km = ?, dias = ?, versao = versao + 1
				 where empresa_id = ? and versao = ?""").params(km, dias, empresa, versaoEsperada).update();
		if (gravadas == 0 && versaoEsperada == 0) {
			gravadas = jdbc.sql("""
					insert into movia.preventiva_limite (empresa_id, km, dias, versao) values (?, ?, ?, 1)
					on conflict (empresa_id) do nothing""").params(empresa, km, dias).update();
		}
		return gravadas == 1;
	}

}
