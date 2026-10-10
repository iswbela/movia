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
			       v.veiculo_id, ve.prefixo as veiculo, v.motorista_id, m.nome as motorista
			  from movia.viagem v
			  join movia.contrato c on c.id = v.contrato_id
			  join movia.cliente cl on cl.id = c.cliente_id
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
					update movia.viagem set excluida_em = ?, excluida_por = ?, motivo_exclusao = ?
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
	public void alterar(UUID viagem, Operacao operacao, Function<Gravada, Mudanca> decidir) {
		transacao.executeWithoutResult(s -> {
			Gravada antes = travar(viagem);
			Mudanca mudanca = decidir.apply(antes);
			gravar(antes, operacao, mudanca);
		});
	}

	private void gravar(Gravada antes, Operacao operacao, Mudanca mudanca) {
		List<HistoricoDeRegistros.Alteracao> alteracoes = new ArrayList<>();
		List<String> colunas = new ArrayList<>();
		List<Object> valores = new ArrayList<>();
		for (Map.Entry<Campo, Object> e : mudanca.campos().entrySet()) {
			Object atual = valorAtual(antes, e.getKey());
			if (Objects.equals(chave(atual), chave(e.getValue()))) {
				continue;
			}
			// Veículo e motorista (015b): compara pelo id; o histórico leva o prefixo ou o nome.
			alteracoes.add(new HistoricoDeRegistros.Alteracao(e.getKey().noHistorico(), texto(atual),
					texto(e.getValue()), false));
			colunas.add(coluna(e.getKey()) + " = ?");
			valores.add(paraOBanco(antes.data(), e.getKey(), e.getValue()));
		}
		if (!colunas.isEmpty()) {
			var sql = jdbc.sql("update movia.viagem set " + String.join(", ", colunas) + " where id = ?");
			for (Object v : valores) {
				sql = sql.param(v);
			}
			sql.param(antes.id()).update();
		}
		registro.registrar(ENTIDADE, antes.id(), operacao, alteracoes, mudanca.detalhe(), mudanca.motivo());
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
	private Optional<String> ciencia(Gravada g, boolean ciente) {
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

	private LocalDate hoje() {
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
		};
	}

	/** Horário "HH:mm" vira o instante no dia da viagem, em São Paulo. */
	private static Object paraOBanco(LocalDate dia, Campo campo, Object valor) {
		if (valor == null) {
			return null;
		}
		return switch (campo) {
			case SAIDA_REAL, CHEGADA_REAL -> dia.atTime(LocalTime.parse(valor.toString()))
				.atZone(ServicoDeViagens.FUSO)
				.toOffsetDateTime();
			case VEICULO, MOTORISTA -> ((Referencia) valor).id();
			default -> valor;
		};
	}

	private static Lida lida(ResultSet rs, int i) throws SQLException {
		Gravada g = new Gravada(rs.getObject("id", UUID.class), rs.getObject("data", LocalDate.class),
				String.format("%03d", rs.getInt("numero")), rs.getObject("contrato_id", UUID.class),
				rs.getString("cliente"), rs.getString("status"), rs.getString("motivo"),
				ServicoDeViagens.hora(rs.getObject("saida_real", OffsetDateTime.class)),
				ServicoDeViagens.hora(rs.getObject("chegada_real", OffsetDateTime.class)),
				inteiro(rs, "passageiros_embarcados"), inteiro(rs, "km_inicial"), inteiro(rs, "km_final"),
				rs.getInt("atraso_min"), referencia(rs, "veiculo_id", "veiculo"),
				referencia(rs, "motorista_id", "motorista"));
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
