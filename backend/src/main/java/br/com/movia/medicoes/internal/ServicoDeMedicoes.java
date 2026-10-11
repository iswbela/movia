package br.com.movia.medicoes.internal;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.contas.ContasAReceber;
import br.com.movia.contratos.ContratosDaEmpresa;
import br.com.movia.linhas.LinhasDaEmpresa;
import br.com.movia.medicoes.MedicoesDaEmpresa;
import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * Consultas das medições (demanda 026), só leitura, na transação com a empresa do contexto: o RLS isola as
 * empresas. Os totais e os itens são os gravados (RN-2); a pontualidade é calculada aqui (RN-3). Número e
 * cliente do contrato, cobrança e tolerância vêm da {@link ContratosDaEmpresa}; data, código, linha, turno
 * e sentido de cada falha, da {@link ViagensDaEmpresa} (RN-5).
 */
@Service
class ServicoDeMedicoes implements MedicoesDaEmpresa {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");
	private static final BigDecimal CEM = BigDecimal.valueOf(100);

	private static final String CONSULTA = """
			select id, competencia, contrato_id, versao, status, nota_fiscal, dias_operacao, km_em_linha,
			       viagens_previstas, viagens_realizadas, viagens_nao_realizadas, viagens_extras,
			       atrasos_acima_tolerancia, valor_total, previa_versao, enviada_em, enviada_para,
			       aprovada_em, aprovada_por, aprovacao, contestada_em, contestada_por, contestacao, nf_vencimento
			  from movia.medicao
			""";

	/** Uma medição como está no banco, antes de saber o número e o cliente do contrato. */
	private record Registro(UUID id, YearMonth competencia, UUID contratoId, int versao, String status,
			String notaFiscal, int diasDeOperacao, int kmEmLinha, int previstas, int realizadas, int naoRealizadas,
			int extras, int atrasos, BigDecimal valor, Integer previaVersao, OffsetDateTime enviadaEm,
			String enviadaPara, OffsetDateTime aprovadaEm, String aprovadaPor, String aprovacao,
			OffsetDateTime contestadaEm, String contestadaPor, String contestacao, LocalDate nfVencimento) {
	}

	/** A lista de uma competência e as competências que têm medição, da mais recente para a mais antiga. */
	record Lista(String competencia, List<String> competencias, List<Resumo> medicoes) {
	}

	/**
	 * As regras do contrato que a tela resume ("Fixo mensal por veículo · tolerância 10 min · glosa ...").
	 * @param modelo {@code fixo_mensal_por_veiculo}, {@code por_viagem} ou {@code por_km}
	 */
	record Regras(String modelo, int toleranciaMin, BigDecimal glosaNaoRealizada, BigDecimal glosaAtraso) {
	}

	/**
	 * Um item do cálculo; a glosa vem negativa.
	 * @param descricao com a contagem cobrada ("Glosa — 6 atrasos acima da tolerância × R$ 150,00")
	 * @param abono "1 abonado" ou "2 abonadas" quando há falha abonada do tipo do item (026b, RN-6); nulo sem
	 *        abono
	 */
	record Item(String descricao, BigDecimal valor, String abono) {
	}

	/**
	 * Uma viagem com falha.
	 * @param viagem código da viagem ("V-20260908-010"), RN-5
	 * @param tipo {@code nao_realizada} ou {@code atraso}
	 * @param atrasoMin só no atraso
	 * @param abonavel "pode ser abonada"
	 * @param abonada já abonada (026b, RN-6), com a justificativa
	 */
	record Falha(UUID id, UUID viagemId, String viagem, LocalDate data, String linha, String turno, String sentido,
			String tipo, Integer atrasoMin, String motivo, BigDecimal glosa, boolean abonavel, boolean abonada,
			String justificativa) {
	}

	record Evento(LocalDate data, String hora, String quem, String oQue) {
	}

	/** O contato do cliente no cadastro (014a), para o envio (026b, RN-10). Campos nulos quando faltam. */
	record Contato(String nome, String cargo, String email, String telefone) {
	}

	/** Quando e para quem a medição foi marcada como enviada (026b, RN-10). */
	record Envio(LocalDate data, String hora, String para) {
	}

	/**
	 * A resposta do cliente registrada pelo financeiro (026c, RN-2 e RN-3): quando, quem registrou e o texto
	 * ("e-mail da Renata Duarte em 06/10").
	 */
	record Resposta(LocalDate data, String hora, String quem, String texto) {
	}

	/**
	 * A nota da medição faturada (026c, RN-4 e RN-6).
	 * @param notaFiscal "NF 1.285"
	 * @param vencimento nulo se não foi informado
	 * @param contaReceber "CR-1285", a conta lançada pela medição; nula se não há
	 */
	record Faturamento(String notaFiscal, LocalDate vencimento, String contaReceber) {
	}

	/**
	 * O detalhe.
	 * @param regras nulas se o contrato não está visível (não acontece com o RLS e a chave estrangeira)
	 * @param falhas da mais antiga para a mais recente
	 * @param historico da linha mais recente para a mais antiga (026b, RN-12)
	 * @param previaConferida a prévia da versão atual foi conferida (026b, RN-9)
	 * @param envio nulo antes de marcar como enviada (e na medição que já veio enviada na massa)
	 * @param contato o contato do cliente; nulo se o contrato não está visível
	 * @param aprovacao nula se a aprovação não foi registrada no Movia (e na aprovada que veio da massa)
	 * @param contestacao só na contestada
	 * @param faturamento só na faturada
	 * @param proximaNotaFiscal só na aprovada: a maior NF das medições da empresa + 1 (1285); nula sem NF
	 *        anterior (026c, RN-4)
	 */
	record Medicao(Resumo resumo, int versao, int diasDeOperacao, int kmEmLinha, Regras regras, List<Item> itens,
			List<Falha> falhas, List<Evento> historico, boolean previaConferida, Envio envio, Contato contato,
			Resposta aprovacao, Resposta contestacao, Faturamento faturamento, Integer proximaNotaFiscal) {
	}

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final ContratosDaEmpresa contratos;
	private final ViagensDaEmpresa viagens;
	private final LinhasDaEmpresa linhas;
	private final ContasAReceber contas;

	ServicoDeMedicoes(JdbcClient jdbc, TransactionTemplate transacao, ContratosDaEmpresa contratos,
			ViagensDaEmpresa viagens, LinhasDaEmpresa linhas, ContasAReceber contas) {
		this.jdbc = jdbc;
		this.transacao = transacao;
		this.contratos = contratos;
		this.viagens = viagens;
		this.linhas = linhas;
		this.contas = contas;
	}

	@Override
	public List<Resumo> daCompetencia(YearMonth competencia) {
		return transacao.execute(s -> {
			List<Registro> registros = jdbc.sql(CONSULTA + "where competencia = ?")
				.param(competencia.atDay(1))
				.query(ServicoDeMedicoes::registro)
				.list();
			if (registros.isEmpty()) {
				return List.<Resumo>of();
			}
			Map<UUID, ContratosDaEmpresa.Resumo> porId = contratos.listar()
				.stream()
				.collect(Collectors.toMap(ContratosDaEmpresa.Resumo::id, Function.identity()));
			return registros.stream()
				.map(r -> resumo(r, porId.get(r.contratoId())))
				.sorted(Comparator.comparing(Resumo::contratoId, linhas.contratosNaOrdemDasLinhas())
					.thenComparing(Resumo::contrato, Comparator.nullsLast(Comparator.naturalOrder())))
				.toList();
		});
	}

	@Override
	public List<Resumo> porIds(Collection<UUID> ids) {
		if (ids.isEmpty()) {
			return List.of();
		}
		return transacao.execute(s -> {
			List<Registro> registros = jdbc.sql(CONSULTA + "where id in (:ids)")
				.param("ids", ids)
				.query(ServicoDeMedicoes::registro)
				.list();
			if (registros.isEmpty()) {
				return List.<Resumo>of();
			}
			Map<UUID, ContratosDaEmpresa.Resumo> porId = contratos.listar()
				.stream()
				.collect(Collectors.toMap(ContratosDaEmpresa.Resumo::id, Function.identity()));
			return registros.stream().map(r -> resumo(r, porId.get(r.contratoId()))).toList();
		});
	}

	@Override
	public Optional<Operacao> doContrato(UUID contratoId, YearMonth competencia) {
		return transacao.execute(s -> jdbc.sql(CONSULTA + "where contrato_id = ? and competencia = ?")
			.param(contratoId)
			.param(competencia.atDay(1))
			.query(ServicoDeMedicoes::registro)
			.optional()
			.map(r -> {
				ContratosDaEmpresa.Resumo contrato = contratos.listar()
					.stream()
					.filter(c -> c.id().equals(r.contratoId()))
					.findFirst()
					.orElse(null);
				List<MedicoesDaEmpresa.Falha> falhas = falhasGravadas(r.id()).stream()
					.map(this::falhaDaOperacao)
					.sorted(Comparator
						.comparing(MedicoesDaEmpresa.Falha::data, Comparator.nullsLast(Comparator.naturalOrder()))
						.thenComparing(MedicoesDaEmpresa.Falha::viagem,
								Comparator.nullsLast(Comparator.naturalOrder())))
					.toList();
				return new Operacao(resumo(r, contrato), r.kmEmLinha(), falhas);
			}));
	}

	private List<FalhaGravada> falhasGravadas(UUID medicaoId) {
		return jdbc.sql("""
				select id, viagem_id, tipo, atraso_min, motivo, glosa, abonavel, abonada_em, abono_justificativa
				  from movia.medicao_falha where medicao_id = ?""")
			.param(medicaoId)
			.query((rs, i) -> falhaGravada(rs))
			.list();
	}

	private MedicoesDaEmpresa.Falha falhaDaOperacao(FalhaGravada f) {
		Optional<ViagensDaEmpresa.Viagem> v = viagens.buscar(f.viagemId());
		Optional<ViagensDaEmpresa.Resumo> r = v.map(ViagensDaEmpresa.Viagem::resumo);
		return new MedicoesDaEmpresa.Falha(f.viagemId(), r.map(ViagensDaEmpresa.Resumo::codigo).orElse(null),
				r.map(ViagensDaEmpresa.Resumo::data).orElse(null), r.map(ViagensDaEmpresa.Resumo::linha).orElse(null),
				v.map(ViagensDaEmpresa.Viagem::linhaNome).orElse(null), r.map(ViagensDaEmpresa.Resumo::turno).orElse(null),
				r.map(ViagensDaEmpresa.Resumo::sentido).orElse(null), f.tipo(), f.atrasoMin(), f.motivo(), f.glosa(),
				f.abonada());
	}

	/** A lista da competência pedida e as competências que têm medição. */
	Lista listar(YearMonth competencia) {
		return transacao.execute(s -> {
			List<String> competencias = jdbc
				.sql("select distinct competencia from movia.medicao order by competencia desc")
				.query((rs, i) -> YearMonth.from(rs.getObject(1, LocalDate.class)).toString())
				.list();
			return new Lista(competencia.toString(), competencias, daCompetencia(competencia));
		});
	}

	/** O detalhe com os itens, as falhas e o histórico; vazio se não existe na empresa. */
	Optional<Medicao> buscar(UUID id) {
		return transacao.execute(s -> jdbc.sql(CONSULTA + "where id = ?")
			.param(id)
			.query(ServicoDeMedicoes::registro)
			.optional()
			.map(this::detalhe));
	}

	private Medicao detalhe(Registro r) {
		Optional<ContratosDaEmpresa.Contrato> contrato = contratos.buscar(r.contratoId());
		Resumo resumo = new Resumo(r.id(), r.competencia().toString(), r.contratoId(),
				contrato.map(ContratosDaEmpresa.Contrato::numero).orElse(null),
				contrato.map(c -> c.cliente().nome()).orElse(null), r.previstas(), r.realizadas(), r.naoRealizadas(),
				r.extras(), r.atrasos(), contrato.map(ContratosDaEmpresa.Contrato::toleranciaAtrasoMin).orElse(null),
				pontualidade(r.realizadas(), r.atrasos()), r.valor(), r.status(), r.notaFiscal());
		Regras regras = contrato.map(c -> new Regras(c.cobranca() == null ? null : c.cobranca().modelo(),
				c.toleranciaAtrasoMin(), c.cobranca() == null ? null : c.cobranca().glosaViagemNaoRealizada(),
				c.cobranca() == null ? null : c.cobranca().glosaAtraso()))
			.orElse(null);
		List<Item> itens = jdbc.sql("""
				select descricao, valor, tipo_glosa, abonados from movia.medicao_item
				 where medicao_id = ? order by ordem""")
			.param(r.id())
			.query((rs, i) -> new Item(rs.getString("descricao"), rs.getBigDecimal("valor"),
					textoDoAbono(rs.getString("tipo_glosa"), rs.getInt("abonados"))))
			.list();
		List<Falha> falhas = falhasGravadas(r.id()).stream()
			.map(this::falha)
			.sorted(Comparator.comparing(Falha::data, Comparator.nullsLast(Comparator.naturalOrder()))
				.thenComparing(Falha::viagem, Comparator.nullsLast(Comparator.naturalOrder())))
			.toList();
		List<Evento> historico = jdbc
			.sql("""
					select quando, quem, o_que from movia.medicao_evento
					 where medicao_id = ? order by quando desc, sequencia desc""")
			.param(r.id())
			.query((rs, i) -> {
				ZonedDateTime quando = rs.getObject("quando", OffsetDateTime.class).atZoneSameInstant(FUSO);
				return new Evento(quando.toLocalDate(), quando.format(HORA), rs.getString("quem"),
						rs.getString("o_que"));
			})
			.list();
		Envio envio = r.enviadaEm() == null ? null
				: new Envio(r.enviadaEm().atZoneSameInstant(FUSO).toLocalDate(),
						r.enviadaEm().atZoneSameInstant(FUSO).format(HORA), r.enviadaPara());
		Contato contato = contrato.map(ContratosDaEmpresa.Contrato::cliente)
			.map(c -> new Contato(c.contatoNome(), c.contatoCargo(), c.contatoEmail(), c.contatoTelefone()))
			.orElse(null);
		boolean previaConferida = r.previaVersao() != null && r.previaVersao() == r.versao();
		Resposta aprovacao = resposta(r.aprovadaEm(), r.aprovadaPor(), r.aprovacao());
		Resposta contestacao = "contestada".equals(r.status())
				? resposta(r.contestadaEm(), r.contestadaPor(), r.contestacao()) : null;
		Faturamento faturamento = "faturada".equals(r.status())
				? new Faturamento(r.notaFiscal(), r.nfVencimento(), contas.numeroDaMedicao(r.id()).orElse(null)) : null;
		Integer proximaNotaFiscal = "aprovada".equals(r.status()) ? proximaNotaFiscal() : null;
		return new Medicao(resumo, r.versao(), r.diasDeOperacao(), r.kmEmLinha(), regras, itens, falhas, historico,
				previaConferida, envio, contato, aprovacao, contestacao, faturamento, proximaNotaFiscal);
	}

	/** 026c, RN-4: a maior NF registrada nas medições da empresa + 1; nula sem NF anterior. */
	Integer proximaNotaFiscal() {
		int maior = jdbc.sql("select coalesce(max(nf_numero), 0) from movia.medicao").query(Integer.class).single();
		return maior == 0 ? null : maior + 1;
	}

	private static Resposta resposta(OffsetDateTime quando, String quem, String texto) {
		if (quando == null) {
			return null;
		}
		ZonedDateTime local = quando.atZoneSameInstant(FUSO);
		return new Resposta(local.toLocalDate(), local.format(HORA), quem, texto);
	}

	/** "1 abonado", "2 abonados", "1 abonada" (não realizada); nulo sem abono (026b, RN-6). */
	static String textoDoAbono(String tipoGlosa, int abonados) {
		if (abonados <= 0 || tipoGlosa == null) {
			return null;
		}
		String palavra = "atraso".equals(tipoGlosa) ? "abonado" : "abonada";
		return abonados + " " + palavra + (abonados > 1 ? "s" : "");
	}

	/** A falha como está no banco, antes de buscar a viagem. */
	private record FalhaGravada(UUID id, UUID viagemId, String tipo, Integer atrasoMin, String motivo,
			BigDecimal glosa, boolean abonavel, boolean abonada, String justificativa) {
	}

	private static FalhaGravada falhaGravada(ResultSet rs) throws SQLException {
		int atraso = rs.getInt("atraso_min");
		Integer atrasoMin = rs.wasNull() ? null : atraso;
		return new FalhaGravada(rs.getObject("id", UUID.class), rs.getObject("viagem_id", UUID.class),
				rs.getString("tipo"), atrasoMin, rs.getString("motivo"), rs.getBigDecimal("glosa"),
				rs.getBoolean("abonavel"), rs.getObject("abonada_em") != null, rs.getString("abono_justificativa"));
	}

	private Falha falha(FalhaGravada f) {
		Optional<ViagensDaEmpresa.Resumo> v = viagens.buscar(f.viagemId()).map(ViagensDaEmpresa.Viagem::resumo);
		return new Falha(f.id(), f.viagemId(), v.map(ViagensDaEmpresa.Resumo::codigo).orElse(null),
				v.map(ViagensDaEmpresa.Resumo::data).orElse(null), v.map(ViagensDaEmpresa.Resumo::linha).orElse(null),
				v.map(ViagensDaEmpresa.Resumo::turno).orElse(null), v.map(ViagensDaEmpresa.Resumo::sentido).orElse(null),
				f.tipo(), f.atrasoMin(), f.motivo(), f.glosa(), f.abonavel(), f.abonada(), f.justificativa());
	}

	private static Resumo resumo(Registro r, ContratosDaEmpresa.Resumo contrato) {
		return new Resumo(r.id(), r.competencia().toString(), r.contratoId(), contrato == null ? null : contrato.numero(),
				contrato == null ? null : contrato.cliente(), r.previstas(), r.realizadas(), r.naoRealizadas(),
				r.extras(), r.atrasos(), contrato == null ? null : contrato.toleranciaAtrasoMin(),
				pontualidade(r.realizadas(), r.atrasos()), r.valor(), r.status(), r.notaFiscal());
	}

	/**
	 * RN-3: (realizadas - atrasos acima da tolerância) / realizadas, em %, com uma casa e meia para cima.
	 * Extras não entram. Nula sem viagem realizada.
	 */
	static BigDecimal pontualidade(int realizadas, int atrasos) {
		if (realizadas <= 0) {
			return null;
		}
		return BigDecimal.valueOf((long) realizadas - atrasos)
			.multiply(CEM)
			.divide(BigDecimal.valueOf(realizadas), 1, RoundingMode.HALF_UP);
	}

	private static Registro registro(ResultSet rs, int i) throws SQLException {
		return new Registro(rs.getObject("id", UUID.class), YearMonth.from(rs.getObject("competencia", LocalDate.class)),
				rs.getObject("contrato_id", UUID.class), rs.getInt("versao"), rs.getString("status"),
				rs.getString("nota_fiscal"), rs.getInt("dias_operacao"), rs.getInt("km_em_linha"),
				rs.getInt("viagens_previstas"), rs.getInt("viagens_realizadas"), rs.getInt("viagens_nao_realizadas"),
				rs.getInt("viagens_extras"), rs.getInt("atrasos_acima_tolerancia"), rs.getBigDecimal("valor_total"),
				(Integer) rs.getObject("previa_versao"), rs.getObject("enviada_em", OffsetDateTime.class),
				rs.getString("enviada_para"), rs.getObject("aprovada_em", OffsetDateTime.class),
				rs.getString("aprovada_por"), rs.getString("aprovacao"), rs.getObject("contestada_em", OffsetDateTime.class),
				rs.getString("contestada_por"), rs.getString("contestacao"), rs.getObject("nf_vencimento", LocalDate.class));
	}

}
