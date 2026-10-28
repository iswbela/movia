package br.com.movia.pendencias.internal;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.documentos.DocumentosDosDonos;
import br.com.movia.documentos.DocumentosDosDonos.SituacaoDocumental;
import br.com.movia.documentos.DonoTipo;
import br.com.movia.documentos.TextosDosDocumentos;
import br.com.movia.empresas.Permissao;
import br.com.movia.empresas.UsuarioLogado;
import br.com.movia.manutencao.OnibusNaOficina;

/**
 * Passo 2 do "Avisar um problema" (016b, RN-4; 041, RN-3): os ônibus e os motoristas ativos da empresa, com a
 * próxima saída de hoje, a linha e o cliente dela e, para quem não tem viagem hoje, a situação. A ordem por
 * horário fica com a tela; aqui continua a da 016b (primeiro quem tem viagem hoje, por prefixo e por nome). A
 * manutenção não recebe motoristas (RN-15). Viagens, linhas e clientes vêm por junção no banco; a oficina e
 * os documentos, pelas APIs públicas da Manutenção e dos Documentos. Tudo na empresa do contexto (RLS).
 */
@Component
class AlvosDoAviso {

	/** Ônibus sem viagem hoje, sem oficina e sem documento vencido. [HIPÓTESE] 041 RN-3 */
	static final String RESERVA = "reserva · na garagem";

	/**
	 * Uma opção do passo 2.
	 * @param rotulo "micro 1014" ou "Thiago Santos"
	 * @param temViagemHoje tem viagem programada ou em andamento hoje (016b)
	 * @param prefixo "1014"; nulo no motorista
	 * @param proximaSaida "12:35": a próxima viagem programada de hoje depois de agora; nula sem nenhuma
	 * @param linha o código da linha da próxima viagem ou, sem ela, da primeira de hoje; nulo sem viagem hoje
	 * @param cliente o cliente da mesma viagem da linha
	 * @param situacao sem viagem hoje: "na oficina (OS-0238)", "parado — licença de fretamento vencida",
	 *        "reserva · na garagem" ou "sem viagem hoje · CNH D"; nula com viagem hoje
	 */
	record OpcaoDeAlvo(String tipo, UUID id, String rotulo, String tipoDoVeiculo, boolean temViagemHoje,
			String prefixo, String proximaSaida, String linha, String cliente, String situacao) {
	}

	/** A viagem de referência do alvo, lida junto com ele. */
	private record Lido(UUID id, String rotulo, String tipo, String prefixo, boolean hoje, String proximaSaida,
			String linha, String cliente, String cnh) {
	}

	/** A viagem de hoje do alvo {@code a}; {@code %s} é a coluna do alvo na viagem. */
	private static final String VIAGEM = """
			select to_char(vi.saida_prevista at time zone 'America/Sao_Paulo', 'HH24:MI') as saida,
			       li.codigo as linha, cl.nome as cliente
			  from movia.viagem vi
			  join movia.linha li on li.id = vi.linha_id
			  join movia.contrato co on co.id = vi.contrato_id
			  join movia.cliente cl on cl.id = co.cliente_id
			 where vi.%s = a.id and vi.data = :hoje and vi.excluida_em is null""";

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final OnibusNaOficina oficina;
	private final DocumentosDosDonos documentos;
	private final Clock relogio;

	AlvosDoAviso(JdbcClient jdbc, TransactionTemplate transacao, OnibusNaOficina oficina,
			DocumentosDosDonos documentos, Optional<Clock> relogio) {
		this.jdbc = jdbc;
		this.transacao = transacao;
		this.oficina = oficina;
		this.documentos = documentos;
		this.relogio = relogio.orElse(Clock.system(ServicoDePendencias.FUSO));
	}

	List<OpcaoDeAlvo> listar() {
		UsuarioLogado quem = UsuarioLogado.atual()
			.orElseThrow(() -> new IllegalStateException("Ação na pendência sem sessão"));
		LocalDate hoje = LocalDate.ofInstant(relogio.instant(), ServicoDePendencias.FUSO);
		OffsetDateTime agora = OffsetDateTime.ofInstant(relogio.instant(), ServicoDePendencias.FUSO);
		return transacao.execute(s -> {
			List<Lido> veiculos = ler("veiculo_id", """
					select ve.id, ve.tipo, ve.prefixo, null as nome, null as cnh, ve.prefixo as ordem
					  from movia.veiculo ve
					 where ve.ativo""", hoje, agora);
			List<UUID> semViagem = veiculos.stream().filter(v -> v.linha() == null).map(Lido::id).toList();
			Map<UUID, OnibusNaOficina.Passagem> naOficina = semViagem.isEmpty() ? Map.of() : oficina.agora();
			Map<UUID, SituacaoDocumental> situacoes = documentos.situacoes(DonoTipo.VEICULO, semViagem, hoje);

			List<OpcaoDeAlvo> opcoes = new ArrayList<>();
			veiculos.forEach(v -> opcoes.add(new OpcaoDeAlvo("veiculo", v.id(),
					ServicoDePendencias.nomeDoTipo(v.tipo()) + " " + v.prefixo(), v.tipo(), v.hoje(), v.prefixo(),
					v.proximaSaida(), v.linha(), v.cliente(),
					v.linha() != null ? null : situacao(v, naOficina.get(v.id()), situacoes.get(v.id())))));
			if (quem.pode(Permissao.ACESSAR_OPERADORES)) {
				ler("motorista_id", """
						select mo.id, null as tipo, null as prefixo, mo.nome, mo.cnh_categoria as cnh, mo.nome as ordem
						  from movia.motorista mo
						 where mo.ativo and movia.dirige(mo.cargo_id)""", hoje, agora)
					.forEach(m -> opcoes.add(new OpcaoDeAlvo("motorista", m.id(), m.rotulo(), null, m.hoje(), null,
							m.proximaSaida(), m.linha(), m.cliente(),
							m.linha() != null ? null : "sem viagem hoje · CNH " + m.cnh())));
			}
			return opcoes;
		});
	}

	/**
	 * Os alvos de um tipo com a próxima viagem (programada, saída depois de agora) e a primeira de hoje (sem as
	 * canceladas e as não realizadas), na ordem da 016b.
	 */
	private List<Lido> ler(String coluna, String alvos, LocalDate hoje, OffsetDateTime agora) {
		String viagem = VIAGEM.formatted(coluna);
		return jdbc.sql("""
				select a.*,
				       exists (select 1 from movia.viagem vi
				                where vi.%1$s = a.id and vi.data = :hoje and vi.excluida_em is null
				                  and vi.status in ('programada', 'em_andamento')) as hoje,
				       prox.saida as proxima, coalesce(prox.linha, pri.linha) as linha,
				       coalesce(prox.cliente, pri.cliente) as cliente
				  from (%2$s) a
				  left join lateral (%3$s
				                       and vi.status = 'programada' and vi.saida_prevista > :agora
				                     order by vi.saida_prevista, vi.numero limit 1) prox on true
				  left join lateral (%3$s
				                       and vi.status not in ('cancelada', 'nao_realizada')
				                     order by vi.saida_prevista, vi.numero limit 1) pri on true
				 order by hoje desc, a.ordem""".formatted(coluna, alvos, viagem))
			.param("hoje", hoje)
			.param("agora", agora)
			.query((rs, i) -> new Lido(rs.getObject("id", UUID.class), rs.getString("nome"), rs.getString("tipo"),
					rs.getString("prefixo"), rs.getBoolean("hoje"), rs.getString("proxima"), rs.getString("linha"),
					rs.getString("cliente"), rs.getString("cnh")))
			.list();
	}

	/** A situação do ônibus sem viagem hoje: a oficina, o documento vencido ou a reserva (041 RN-3). */
	private static String situacao(Lido v, OnibusNaOficina.Passagem naOficina, SituacaoDocumental documental) {
		if (naOficina != null) {
			return "na oficina (" + naOficina.numero() + ")";
		}
		if (documental != null && documental.indisponivel() && !documental.vencidos().isEmpty()) {
			return ("van".equals(v.tipo()) ? "parada" : "parado") + " — "
					+ vencidos(documental.vencidos().stream().map(DocumentosDosDonos.Vencido::tipo).toList());
		}
		return RESERVA;
	}

	/**
	 * "licença de fretamento vencida", "CRLV vencido", "CRLV e licença de fretamento vencidos". O gênero vem do
	 * nome do tipo, que é configurável: termina em "a" ou "ão", ou é a CNH, é feminino. [HIPÓTESE] 041
	 */
	static String vencidos(List<String> tipos) {
		List<String> naFrase = tipos.stream().map(TextosDosDocumentos::naFrase).toList();
		if (naFrase.size() > 1) {
			return TextosDosDocumentos.emLista(naFrase) + " vencidos";
		}
		return naFrase.getFirst() + (feminino(naFrase.getFirst()) ? " vencida" : " vencido");
	}

	private static boolean feminino(String tipo) {
		String primeira = tipo.split(" ")[0].toLowerCase();
		return "cnh".equals(primeira) || primeira.endsWith("a") || primeira.endsWith("ão");
	}

}
