package br.com.movia.fadiga.internal;

import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.fadiga.LimitesDaFadiga;

/** Limite da empresa do contexto por SQL; o RLS limita à empresa da transação (demanda 045). */
@Component
class LimitesDaFadigaJdbc implements LimitesDaFadiga {

	private final JdbcClient jdbc;

	LimitesDaFadigaJdbc(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	@Override
	public Limites ler() {
		return jdbc.sql("select descanso_min, versao from movia.fadiga_limite")
			.query((rs, i) -> new Limites(rs.getInt("descanso_min"), rs.getInt("versao")))
			.optional()
			.orElse(new Limites(DESCANSO_PADRAO, 0));
	}

	@Override
	public boolean gravar(int descanso, int versaoEsperada) {
		UUID empresa = EmpresaContexto.atual()
			.orElseThrow(() -> new IllegalStateException("Limite da fadiga sem empresa no contexto"));
		int gravadas = jdbc.sql("""
				update movia.fadiga_limite set descanso_min = ?, versao = versao + 1
				 where empresa_id = ? and versao = ?""").params(descanso, empresa, versaoEsperada).update();
		if (gravadas == 0 && versaoEsperada == 0) {
			gravadas = jdbc.sql("""
					insert into movia.fadiga_limite (empresa_id, descanso_min, versao) values (?, ?, 1)
					on conflict (empresa_id) do nothing""").params(empresa, descanso).update();
		}
		return gravadas == 1;
	}

}
