package br.com.movia.viagens.internal;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.YearMonth;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.Auditoria;
import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.empresas.Perfil;
import br.com.movia.empresas.UsuarioLogado;
import br.com.movia.viagens.GravacaoDeViagens;
import br.com.movia.viagens.MedicoesDasViagens;
import br.com.movia.viagens.RecusaNaViagem;
import br.com.movia.viagens.internal.SituacaoDaViagem.Acao;

/**
 * O caminho de gravação das viagens (demanda 018b): trava a linha, confere a situação no estado atual,
 * grava com SQL e registra no histórico na mesma transação. Erro em qualquer lado desfaz os dois (RN-11).
 */
@Service
class GravacaoNoBanco implements GravacaoDeViagens {

	static final String CRIADA_POR_ENGANO = "Criada por engano";
	private static final int MOTIVO_MAXIMO = 300;
	private static final int MOTIVO_MINIMO = 3;
	private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

	private static final String CONSULTA = """
			select v.id, v.data, v.numero, v.contrato_id, cl.nome as cliente, v.status, v.motivo, v.saida_real,
			       v.chegada_real, v.passageiros_embarcados, v.km_inicial, v.km_final, v.atraso_min, v.excluida_em,
			       v.veiculo_id, ve.prefixo as veiculo, v.motorista_id, m.nome as motorista, v.tipo, v.linha_id,
			       l.codigo as linha, v.turno_id, t.codigo as turno, v.sentido, v.saida_prevista, v.chegada_prevista,
			       v.passageiros_previstos, v.observacao, v.versao
			  from movia.viagem v
			  join movia.contrato c on c.id = v.contrato_id
			  join movia.cliente cl on cl.id = c.cliente_id
			  join movia.linha l on l.id = v.linha_id
			  join movia.contrato_turno t on t.id = v.turno_id
			  left join movia.veiculo ve on ve.id = v.veiculo_id
			  left join movia.motorista m on m.id = v.motorista_id
			 where v.id = ?""";

	/** A viagem lida do banco e se ela já foi excluída. */
	private record Lida(Gravada gravada, boolean excluida) {
	}

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final RegistroDeHistorico registro;
	private final HistoricoDeRegistros historicos;
	private final ObjectProvider<MedicoesDasViagens> medicoes;
	private final Clock relogio;

	GravacaoNoBanco(JdbcClient jdbc, TransactionTemplate transacao, RegistroDeHistorico registro,
			HistoricoDeRegistros historicos, ObjectProvider<MedicoesDasViagens> medicoes, Optional<Clock> relogio) {
		this.jdbc = jdbc;
		this.transacao = transacao;
		this.registro = registro;
		this.historicos = historicos;
		this.medicoes = medicoes;
		this.relogio = relogio.orElse(Clock.system(ServicoDeViagens.FUSO));
	}

	// --- ações prontas ---

	@Override
	public void cancelar(UUID viagem, String motivo) {
		alterar(viagem, Operacao.CANCELAMENTO, g -> {
			exigir(g, Acao.CANCELAR);
			String texto = motivo(motivo, 1);
			return new Mudanca(campos(Campo.STATUS, "cancelada", Campo.MOTIVO, texto), texto, Map.of());
		});
	}

	@Override
	public void desfazerCancelamento(UUID viagem) {
		alterar(viagem, Operacao.ALTERACAO, g -> {
			exigir(g, Acao.DESFAZER_CANCELAMENTO);
			return new Mudanca(campos(Campo.STATUS, "programada", Campo.MOTIVO, null), null,
					Map.of("acao", "desfez_cancelamento"));
		});
	}

	@Override
	public void marcarComoNaoRealizada(UUID viagem, String motivo, boolean cienteDaMedicao) {
		alterar(viagem, Operacao.ALTERACAO, g -> {
			exigir(g, Acao.NAO_REALIZADA);
			String texto = motivo(motivo, MOTIVO_MINIMO);
			Map<String, String> detalhe = new LinkedHashMap<>();
			detalhe.put("acao", "nao_realizada");
			ciencia(g, cienteDaMedicao).ifPresent(c -> detalhe.put("medicao", c));
			Map<Campo, Object> campos = campos(Campo.STATUS, "nao_realizada", Campo.MOTIVO, texto);
			if ("concluida".equals(g.status())) {
				// RN-6: os dados reais da concluída saem da viagem e ficam no histórico.
				campos.put(Campo.SAIDA_REAL, null);
				campos.put(Campo.CHEGADA_REAL, null);
				campos.put(Campo.PASSAGEIROS_EMBARCADOS, null);
				campos.put(Campo.KM_INICIAL, null);
				campos.put(Campo.KM_FINAL, null);
				campos.put(Campo.ATRASO_MIN, 0);
			}
			return new Mudanca(campos, texto, detalhe);
		});
	}

	@Override
	public void excluir(UUID viagem, String motivo, boolean cienteDaMedicao) {
		transacao.executeWithoutResult(s -> {
			Gravada g = travar(viagem);
			exigir(g, Acao.EXCLUIR);
			String texto;
			if (SituacaoDaViagem.marcada(g.status(), g.data(), hoje())) {
				texto = CRIADA_POR_ENGANO;
			}
			else {
				Perfil perfil = UsuarioLogado.atual().map(UsuarioLogado::perfil).orElse(null);
				if (perfil != Perfil.ADMINISTRADOR && perfil != Perfil.DIRETOR) {
					throw new RecusaNaViagem(403,
							"Só o diretor e o admin da empresa excluem viagem que já aconteceu.");
				}
				texto = motivo(motivo, MOTIVO_MINIMO);
			}
			Map<String, String> detalhe = new LinkedHashMap<>();
			ciencia(g, cienteDaMedicao).ifPresent(c -> detalhe.put("medicao", c));
			jdbc.sql("""
					update movia.viagem set excluida_em = ?, excluida_por = ?, motivo_exclusao = ?, versao = versao + 1
					 where id = ?""")
				.param(OffsetDateTime.now(relogio))
				.param(UsuarioLogado.atual().map(UsuarioLogado::nome).orElse("Sistema"))
				.param(texto)
				.param(viagem)
				.update();
			registro.registrar(ENTIDADE, viagem, Operacao.EXCLUSAO, List.of(), detalhe, texto);
		});
	}

	@Override
	public Optional<String> avisoDeMedicao(UUID viagem) {
		return transacao.execute(s -> aviso(ler(viagem, false).gravada()));
	}

	@Override
	public List<HistoricoDeRegistros.Entrada> historico(UUID viagem) {
		return transacao.execute(s -> {
			ler(viagem, false);
			return historicos.consultarAlteracoes(ENTIDADE, viagem, 0, 500).itens();
		});
	}

	// --- o bloco comum ---

	@Override
	public boolean alterar(UUID viagem, Operacao operacao, Function<Gravada, Mudanca> decidir) {
		return Boolean.TRUE.equals(transacao.execute(s -> {
			Gravada antes = travar(viagem);
			Mudanca mudanca = decidir.apply(antes);
			return gravar(antes, operacao, mudanca);
		}));
	}

	/**
	 * Grava só os campos diferentes do gravado e sobe a versão; sem nenhum, nada é gravado nem entra no
	 * histórico (018d, RN-12). Com a data trocada (018d, RN-7), os horários previstos vão para o dia novo
	 * mesmo sem mudar o "HH:mm".
	 */
	private boolean gravar(Gravada antes, Operacao operacao, Mudanca mudanca) {
		Map<Campo, Object> campos = mudanca.campos();
		LocalDate dia = campos.get(Campo.DATA) instanceof LocalDate d ? d : antes.data();
		boolean outroDia = !dia.equals(antes.data());
		Horarios horarios = new Horarios(dia, (String) novo(campos, Campo.SAIDA_PREVISTA, antes.saidaPrevista()),
				(String) novo(campos, Campo.SAIDA_REAL, antes.saidaReal()));
		List<HistoricoDeRegistros.Alteracao> alteracoes = new ArrayList<>();
		List<String> colunas = new ArrayList<>();
		List<Object> valores = new ArrayList<>();
		for (Map.Entry<Campo, Object> e : campos.entrySet()) {
			Object atual = valorAtual(antes, e.getKey());
			boolean igual = Objects.equals(chave(atual), chave(e.getValue()));
			if (!igual) {
				// Veículo, motorista, linha e turno: compara pelo id; o histórico leva o rótulo.
				alteracoes.add(new HistoricoDeRegistros.Alteracao(e.getKey().noHistorico(), texto(atual),
						texto(e.getValue()), false));
			}
			if (!igual || outroDia && horaPrevista(e.getKey())) {
				colunas.add(coluna(e.getKey()) + " = ?");
				valores.add(paraOBanco(horarios, e.getKey(), e.getValue()));
			}
		}
		if (alteracoes.isEmpty()) {
			return false;
		}
		if (outroDia) {
			for (Campo c : List.of(Campo.SAIDA_PREVISTA, Campo.CHEGADA_PREVISTA)) {
				if (!campos.containsKey(c)) {
					colunas.add(coluna(c) + " = ?");
					valores.add(paraOBanco(horarios, c, valorAtual(antes, c)));
				}
			}
		}
		colunas.add("versao = versao + 1");
		var sql = jdbc.sql("update movia.viagem set " + String.join(", ", colunas) + " where id = ?");
		for (Object v : valores) {
			sql = sql.param(v);
		}
		sql.param(antes.id()).update();
		registro.registrar(ENTIDADE, antes.id(), operacao, alteracoes, mudanca.detalhe(), mudanca.motivo());
		return true;
	}

	/** O dia da viagem e as saídas de referência para a chegada que passa da meia-noite. */
	private record Horarios(LocalDate dia, String saidaPrevista, String saidaReal) {
	}

	private static Object novo(Map<Campo, Object> campos, Campo campo, Object atual) {
		return campos.containsKey(campo) ? campos.get(campo) : atual;
	}

	private static boolean horaPrevista(Campo campo) {
		return campo == Campo.SAIDA_PREVISTA || campo == Campo.CHEGADA_PREVISTA;
	}

	// --- leitura e regras ---

	/** Trava a linha até o fim da transação. 404 se não existe na empresa; 409 se já foi excluída. */
	private Gravada travar(UUID viagem) {
		Lida lida = ler(viagem, true);
		if (lida.excluida()) {
			throw new RecusaNaViagem(409, "Esta viagem já foi excluída.");
		}
		return lida.gravada();
	}

	private Lida ler(UUID viagem, boolean travando) {
		return jdbc.sql(CONSULTA + (travando ? " for update of v" : ""))
			.param(viagem)
			.query(GravacaoNoBanco::lida)
			.optional()
			.orElseThrow(() -> new RecusaNaViagem(404, "Viagem não encontrada."));
	}

	/** RN-14: a ação vale sobre o estado atual; se deixou de valer, nada é gravado. */
	private void exigir(Gravada g, Acao acao) {
		if (!SituacaoDaViagem.permitidas(g.status(), g.data(), hoje()).contains(acao)) {
			throw new RecusaNaViagem(409, "Esta viagem mudou enquanto você decidia (agora: "
					+ SituacaoDaViagem.nomeDoStatus(g.status()) + "). Feche e abra de novo para ver a situação atual.");
		}
	}

	/** RN-15: com a medição já enviada, só segue com a ciência, que vai para o histórico. */
	Optional<String> ciencia(Gravada g, boolean ciente) {
		Optional<String> aviso = aviso(g);
		if (aviso.isPresent() && !ciente) {
			throw new RecusaNaViagem(409, aviso.get());
		}
		return aviso.map(a -> "medição de " + mes(YearMonth.from(g.data())) + " já enviada");
	}

	private Optional<String> aviso(Gravada g) {
		MedicoesDasViagens m = medicoes.getIfAvailable();
		YearMonth competencia = YearMonth.from(g.data());
		if (m == null || !m.jaSaiuParaOCliente(g.contratoId(), competencia)) {
			return Optional.empty();
		}
		return Optional.of("Isso altera a medição de " + mes(competencia) + ", já enviada à " + g.cliente() + ".");
	}

	/** "setembro/2026". */
	static String mes(YearMonth competencia) {
		return competencia.getMonth().getDisplayName(TextStyle.FULL_STANDALONE, PT_BR) + "/" + competencia.getYear();
	}

	/** Obrigatório (422 "Informe o motivo."), de {@code minimo} a 300 caracteres. */
	static String motivo(String motivo, int minimo) {
		String texto = Auditoria.exigirMotivo(motivo);
		if (texto.length() > MOTIVO_MAXIMO) {
			throw new RecusaNaViagem(422, "O motivo tem no máximo 300 caracteres.");
		}
		if (texto.length() < minimo) {
			throw new RecusaNaViagem(422, "Escreva o motivo com pelo menos " + minimo + " caracteres.");
		}
		return texto;
	}

	OffsetDateTime agora() {
		return OffsetDateTime.now(relogio);
	}

	LocalDate hoje() {
		return LocalDate.ofInstant(relogio.instant(), ServicoDeViagens.FUSO);
	}

	private static Map<Campo, Object> campos(Campo a, Object valorA, Campo b, Object valorB) {
		Map<Campo, Object> campos = new LinkedHashMap<>();
		campos.put(a, valorA);
		campos.put(b, valorB);
		return campos;
	}

	/** O que identifica o valor: o id da {@link Referencia}; dos outros, o texto. */
	private static String chave(Object valor) {
		if (valor instanceof Referencia r) {
			return r.id() == null ? null : r.id().toString();
		}
		return valor == null ? null : valor.toString();
	}

	/** Como o valor vai para o histórico: o rótulo da {@link Referencia}; dos outros, o texto. */
	private static String texto(Object valor) {
		return valor == null ? null : valor.toString();
	}

	private static Object valorAtual(Gravada g, Campo campo) {
		return switch (campo) {
			case STATUS -> g.status();
			case MOTIVO -> g.motivo();
			case SAIDA_REAL -> g.saidaReal();
			case CHEGADA_REAL -> g.chegadaReal();
			case PASSAGEIROS_EMBARCADOS -> g.passageirosEmbarcados();
			case KM_INICIAL -> g.kmInicial();
			case KM_FINAL -> g.kmFinal();
			case ATRASO_MIN -> g.atrasoMin();
			case VEICULO -> g.veiculo();
			case MOTORISTA -> g.motorista();
			case DATA -> g.data();
			case NUMERO -> g.numero();
			case LINHA -> g.linha();
			case TURNO -> g.turno();
			case SENTIDO -> g.sentido();
			case SAIDA_PREVISTA -> g.saidaPrevista();
			case CHEGADA_PREVISTA -> g.chegadaPrevista();
			case PASSAGEIROS_PREVISTOS -> g.passageirosPrevistos();
			case OBSERVACAO -> g.observacao();
		};
	}

	/** Nomes fixos das colunas, nunca vindos da requisição. */
	private static String coluna(Campo campo) {
		return switch (campo) {
			case STATUS -> "status";
			case MOTIVO -> "motivo";
			case SAIDA_REAL -> "saida_real";
			case CHEGADA_REAL -> "chegada_real";
			case PASSAGEIROS_EMBARCADOS -> "passageiros_embarcados";
			case KM_INICIAL -> "km_inicial";
			case KM_FINAL -> "km_final";
			case ATRASO_MIN -> "atraso_min";
			case VEICULO -> "veiculo_id";
			case MOTORISTA -> "motorista_id";
			case DATA -> "data";
			case NUMERO -> "numero";
			case LINHA -> "linha_id";
			case TURNO -> "turno_id";
			case SENTIDO -> "sentido";
			case SAIDA_PREVISTA -> "saida_prevista";
			case CHEGADA_PREVISTA -> "chegada_prevista";
			case PASSAGEIROS_PREVISTOS -> "passageiros_previstos";
			case OBSERVACAO -> "observacao";
		};
	}

	/**
	 * Horário "HH:mm" vira o instante no dia da viagem, em São Paulo; a chegada antes da saída (a real, ou a
	 * prevista sem a real) é do dia seguinte (018d).
	 */
	private static Object paraOBanco(Horarios h, Campo campo, Object valor) {
		if (valor == null) {
			return null;
		}
		return switch (campo) {
			case SAIDA_REAL, SAIDA_PREVISTA -> instante(h.dia(), valor.toString(), null);
			case CHEGADA_PREVISTA -> instante(h.dia(), valor.toString(), h.saidaPrevista());
			case CHEGADA_REAL -> instante(h.dia(), valor.toString(),
					h.saidaReal() != null ? h.saidaReal() : h.saidaPrevista());
			case VEICULO, MOTORISTA, LINHA, TURNO -> ((Referencia) valor).id();
			case NUMERO -> Integer.parseInt(valor.toString());
			default -> valor;
		};
	}

	/** "HH:mm" no dia; antes de {@code saida} (quando há), no dia seguinte. */
	static OffsetDateTime instante(LocalDate dia, String hora, String saida) {
		LocalTime t = LocalTime.parse(hora);
		LocalDate noDia = saida != null && t.isBefore(LocalTime.parse(saida)) ? dia.plusDays(1) : dia;
		return noDia.atTime(t).atZone(ServicoDeViagens.FUSO).toOffsetDateTime();
	}

	private static Lida lida(ResultSet rs, int i) throws SQLException {
		Gravada g = new Gravada(rs.getObject("id", UUID.class), rs.getObject("data", LocalDate.class),
				String.format("%03d", rs.getInt("numero")), rs.getObject("contrato_id", UUID.class),
				rs.getString("cliente"), rs.getString("status"), rs.getString("motivo"),
				ServicoDeViagens.hora(rs.getObject("saida_real", OffsetDateTime.class)),
				ServicoDeViagens.hora(rs.getObject("chegada_real", OffsetDateTime.class)),
				inteiro(rs, "passageiros_embarcados"), inteiro(rs, "km_inicial"), inteiro(rs, "km_final"),
				rs.getInt("atraso_min"), referencia(rs, "veiculo_id", "veiculo"),
				referencia(rs, "motorista_id", "motorista"), rs.getString("tipo"), referencia(rs, "linha_id", "linha"),
				referencia(rs, "turno_id", "turno"), rs.getString("sentido"),
				ServicoDeViagens.hora(rs.getObject("saida_prevista", OffsetDateTime.class)),
				ServicoDeViagens.hora(rs.getObject("chegada_prevista", OffsetDateTime.class)),
				inteiro(rs, "passageiros_previstos"), rs.getString("observacao"), rs.getInt("versao"));
		return new Lida(g, rs.getObject("excluida_em", OffsetDateTime.class) != null);
	}

	private static Referencia referencia(ResultSet rs, String id, String rotulo) throws SQLException {
		UUID valor = rs.getObject(id, UUID.class);
		return valor == null ? null : new Referencia(valor, rs.getString(rotulo));
	}

	private static Integer inteiro(ResultSet rs, String coluna) throws SQLException {
		int valor = rs.getInt(coluna);
		return rs.wasNull() ? null : valor;
	}

}
