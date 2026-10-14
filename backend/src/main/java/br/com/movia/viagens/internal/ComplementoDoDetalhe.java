package br.com.movia.viagens.internal;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.documentos.DocumentosDosDonos;
import br.com.movia.documentos.DocumentosDosDonos.SituacaoDocumental;
import br.com.movia.documentos.DonoTipo;
import br.com.movia.documentos.TextosDosDocumentos;
import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * O que o painel da viagem no design mostra além do detalhe (demanda 032b, RN-21): o contato do cliente, tipo,
 * lugares e ano dos ônibus, a CNH e a situação do motorista e a marca de "regular avulsa". Contato, ônibus e
 * CNH vêm por junção no banco, só para mostrar, como os nomes da lista; a situação do motorista vem dos
 * documentos obrigatórios na data da viagem (011b). Roda na empresa do contexto: o RLS isola as empresas.
 */
@Service
class ComplementoDoDetalhe {

	static final String DOCUMENTOS_EM_DIA = "documentos em dia";
	private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final DocumentosDosDonos documentos;

	ComplementoDoDetalhe(JdbcClient jdbc, TransactionTemplate transacao, DocumentosDosDonos documentos) {
		this.jdbc = jdbc;
		this.transacao = transacao;
		this.documentos = documentos;
	}

	private record Base(String contato, String cnh, boolean avulsa) {
	}

	DetalheDaViagem.Complemento de(ViagensDaEmpresa.Viagem v) {
		ViagensDaEmpresa.Resumo r = v.resumo();
		return transacao.execute(s -> {
			Base base = jdbc.sql("""
					select cl.contato_nome, m.cnh_categoria, v.tipo = 'regular' and v.criada_por is not null as avulsa
					  from movia.viagem v
					  join movia.contrato c on c.id = v.contrato_id
					  join movia.cliente cl on cl.id = c.cliente_id
					  left join movia.motorista m on m.id = v.motorista_id
					 where v.id = ?""")
				.param(r.id())
				.query((rs, i) -> new Base(rs.getString("contato_nome"), rs.getString("cnh_categoria"),
						rs.getBoolean("avulsa")))
				.optional()
				.orElse(new Base(null, null, false));

			Set<UUID> ids = new LinkedHashSet<>();
			if (r.veiculoId() != null) {
				ids.add(r.veiculoId());
			}
			v.trechos().stream().map(ViagensDaEmpresa.Trecho::veiculoId).filter(id -> id != null).forEach(ids::add);
			List<DetalheDaViagem.Onibus> onibus = new ArrayList<>();
			for (UUID id : ids) {
				jdbc.sql("select prefixo, tipo, lugares, ano from movia.veiculo where id = ?")
					.param(id)
					.query((rs, i) -> new DetalheDaViagem.Onibus(id, rs.getString("prefixo"), rs.getString("tipo"),
							rs.getInt("lugares"), rs.getInt("ano")))
					.optional()
					.ifPresent(onibus::add);
			}

			DetalheDaViagem.Motorista motorista = r.motoristaId() == null ? null
					: new DetalheDaViagem.Motorista(r.motoristaId(), base.cnh(), situacao(r.motoristaId(), r.data()));
			return new DetalheDaViagem.Complemento(vazioComoNulo(base.contato()), onibus, motorista, base.avulsa());
		});
	}

	/** "documentos em dia" ou o motivo de não poder dirigir na data, como nas sugestões da escala (015a). */
	private String situacao(UUID motorista, LocalDate data) {
		SituacaoDocumental s = Optional.ofNullable(documentos.situacao(DonoTipo.MOTORISTA, motorista, data))
			.orElse(SituacaoDocumental.VAZIA);
		if (!s.indisponivel()) {
			return DOCUMENTOS_EM_DIA;
		}
		if (s.vencidos().isEmpty()) {
			return "não pode dirigir";
		}
		List<String> nomes = s.vencidos().stream().map(x -> TextosDosDocumentos.naFrase(x.tipo())).toList();
		if (nomes.size() == 1) {
			return nomes.getFirst() + (feminino(nomes.getFirst()) ? " vencida" : " vencido");
		}
		return "documentos vencidos: " + String.join(", ", nomes.subList(0, nomes.size() - 1)) + " e "
				+ nomes.getLast();
	}

	/** O mesmo critério da escala (015a): o nome do tipo é configurável e não tem gênero gravado [HIPÓTESE]. */
	private static boolean feminino(String tipo) {
		String primeira = tipo.strip().split("\\s+")[0].toLowerCase(PT_BR);
		return primeira.equals("cnh") || primeira.endsWith("a") || primeira.endsWith("ção")
				|| primeira.endsWith("são") || primeira.endsWith("dade");
	}

	private static String vazioComoNulo(String texto) {
		return texto == null || texto.isBlank() ? null : texto.strip();
	}

}
