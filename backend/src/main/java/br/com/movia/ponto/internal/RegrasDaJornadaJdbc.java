package br.com.movia.ponto.internal;

import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.ponto.RegrasDaJornada;

/** Regras da empresa do contexto por SQL; o RLS limita à empresa da transação (demanda 047a, RN-5). */
@Component
class RegrasDaJornadaJdbc implements RegrasDaJornada {

	private final JdbcClient jdbc;

	RegrasDaJornadaJdbc(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	@Override
	public Regras ler() {
		return jdbc.sql("""
				select jornada_diaria_min, jornada_semanal_min, extra_util_pct, extra_domingo_pct, noturno_inicio_min,
				       noturno_fim_min, hora_noturna_seg, adicional_noturno_pct, versao
				  from movia.ponto_regra""")
			.query((rs, i) -> new Regras(rs.getInt(1), rs.getInt(2), rs.getInt(3), rs.getInt(4), rs.getInt(5),
					rs.getInt(6), rs.getInt(7), rs.getInt(8), rs.getInt(9)))
			.optional()
			.orElse(PADRAO);
	}

	@Override
	public boolean gravar(Regras r, int versaoEsperada) {
		UUID empresa = EmpresaContexto.atual()
			.orElseThrow(() -> new IllegalStateException("Regras da jornada sem empresa no contexto"));
		int gravadas = jdbc.sql("""
				update movia.ponto_regra
				   set jornada_diaria_min = ?, jornada_semanal_min = ?, extra_util_pct = ?, extra_domingo_pct = ?,
				       noturno_inicio_min = ?, noturno_fim_min = ?, hora_noturna_seg = ?, adicional_noturno_pct = ?,
				       versao = versao + 1
				 where empresa_id = ? and versao = ?""")
			.params(r.jornadaDiaria(), r.jornadaSemanal(), r.extraUtil(), r.extraDomingo(), r.noturnoInicio(),
					r.noturnoFim(), r.horaNoturna(), r.adicionalNoturno(), empresa, versaoEsperada)
			.update();
		if (gravadas == 0 && versaoEsperada == 0) {
			gravadas = jdbc.sql("""
					insert into movia.ponto_regra (empresa_id, jornada_diaria_min, jornada_semanal_min, extra_util_pct,
					    extra_domingo_pct, noturno_inicio_min, noturno_fim_min, hora_noturna_seg, adicional_noturno_pct,
					    versao)
					values (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
					on conflict (empresa_id) do nothing""")
				.params(empresa, r.jornadaDiaria(), r.jornadaSemanal(), r.extraUtil(), r.extraDomingo(),
						r.noturnoInicio(), r.noturnoFim(), r.horaNoturna(), r.adicionalNoturno())
				.update();
		}
		return gravadas == 1;
	}

}
