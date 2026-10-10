package br.com.movia.manutencao.internal;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.NumberFormat;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.Auditoria;
import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.manutencao.KmInformadoNaConclusao;
import br.com.movia.manutencao.internal.RegrasDaOs.Status;
import br.com.movia.manutencao.internal.ServicoDeManutencao.ItemDoPlano;
import br.com.movia.manutencao.internal.ServicoDeManutencao.OrdemDeServico;

/**
 * Ações sobre a OS que já existe (demanda 024b): mover entre os status, concluir com custos e km,
 * cancelar e reabrir como retrabalho, cada uma numa transação na empresa do contexto (o RLS isola as
 * empresas). A OS é travada ({@code for update}) e a ação parte do status gravado, nunca do que a tela
 * mandou (RN-1); o status que a tela conhece só serve para avisar que outra pessoa mexeu (RN-5).
 *
 * <p>As OS são gravadas com SQL direto, então o histórico sai explicitamente pelo
 * {@link RegistroDeHistorico} (ADR-019), na mesma transação. O km do ônibus vai para a frota pelo
 * evento {@link KmInformadoNaConclusao}, também na mesma transação (RN-9, tudo ou nada).
 */
@Service
class AcoesNaOs {

	/** Entidade da OS no histórico (003). */
	static final String ENTIDADE = "ordem_servico";
	/** Entidade do item do plano no histórico (RN-17). */
	static final String ENTIDADE_DO_PLANO = "plano_preventivo";

	static final BigDecimal VALOR_MAXIMO = new BigDecimal("999999.99");
	static final int KM_MAXIMO = 9_999_999;
	static final int MOTIVO_MINIMO = 3;
	static final int MOTIVO_MAXIMO = 300;
	static final int OBSERVACAO_MAXIMA = 500;

	static final String VALOR_FORA_DA_FAIXA = "Informe um valor entre R$ 0,00 e R$ 999.999,99";
	static final String KM_FORA_DA_FAIXA = "Km entre 0 e 9.999.999";
	static final String TAMANHO_DO_MOTIVO = "Escreva o motivo com 3 a 300 caracteres.";
	static final String SO_CONCLUIDA_REABRE = "Só uma OS concluída pode ser reaberta como retrabalho.";
	static final String CORRIJA_OS_CAMPOS = "Corrija os campos marcados para continuar.";

	/** O que o modal "Concluir" envia (RN-7); {@code de} é o status que a tela conhece (RN-5). */
	record Conclusao(String de, BigDecimal custoPecas, BigDecimal custoMaoObra, Integer km, String observacao) {
	}

	/**
	 * @param voltouParaAFrota a OS prendia o ônibus e nenhuma outra o prende agora (aviso da RN-9)
	 * @param itensAtualizados itens do plano atualizados, já com o próximo recalculado
	 */
	record ResultadoDaConclusao(OrdemDeServico os, boolean voltouParaAFrota, List<ItemDoPlano> itensAtualizados) {
	}

	/** A OS travada para a ação, com o que as regras precisam. */
	private record Travada(UUID id, String numero, UUID veiculoId, String tipo, Status status, boolean impedeRodar,
			boolean retrabalho, BigDecimal custoPecas, BigDecimal custoMaoObra, Integer kmConclusao, String observacao,
			Integer kmAtual, boolean onibusAtivo) {
	}

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final ServicoDeManutencao leitura;
	private final RegistroDeHistorico registro;
	private final HistoricoDeRegistros historico;
	private final ApplicationEventPublisher eventos;
	private final Clock relogio;

	AcoesNaOs(JdbcClient jdbc, TransactionTemplate transacao, ServicoDeManutencao leitura,
			RegistroDeHistorico registro, HistoricoDeRegistros historico, ApplicationEventPublisher eventos,
			Optional<Clock> relogio) {
		this.jdbc = jdbc;
		this.transacao = transacao;
		this.leitura = leitura;
		this.registro = registro;
		this.historico = historico;
		this.eventos = eventos;
		this.relogio = relogio.orElse(Clock.system(ServicoDeManutencao.FUSO));
	}

	/**
	 * Transição sem dados a pedir (RN-2). Concluir, cancelar e reabrir têm rota própria: por aqui,
	 * depois de conferida a transição, recebem 422 pedindo os dados.
	 */
	OrdemDeServico mover(UUID id, String de, String para) {
		Status destino = status(para);
		return transacao.execute(s -> {
			Travada os = travar(id, de);
			RegrasDaOs.recusa(os.status(), destino).ifPresent(m -> {
				throw ProblemaDaManutencao.conflito(m);
			});
			if (destino == Status.CONCLUIDA) {
				throw ProblemaDaManutencao.invalido(RegrasDaOs.CAMPOS_FALTANDO);
			}
			if (destino == Status.CANCELADA || os.status() == Status.CONCLUIDA) {
				Auditoria.exigirMotivo(null);
			}
			Instant agora = relogio.instant();
			// Sem "impede rodar", a OS passa a prender o ônibus ao entrar em execução (CA-3: "parado há 0 h").
			boolean passaAPrender = destino == Status.EM_EXECUCAO && !os.impedeRodar();
			jdbc.sql("""
					update movia.ordem_servico
					   set status = ?, versao = versao + 1,
					       parado_desde = case when ? then ? else parado_desde end
					 where id = ?""")
				.param(destino.codigo)
				.param(passaAPrender)
				.param(OffsetDateTime.ofInstant(agora, ServicoDeManutencao.FUSO))
				.param(id)
				.update();
			registro.registrar(ENTIDADE, id, Operacao.ALTERACAO,
					List.of(alteracao("status", os.status().codigo, destino.codigo)), Map.of("numero", os.numero()));
			return detalhe(id);
		});
	}

	/** RN-7 a RN-9: tudo ou nada. */
	ResultadoDaConclusao concluir(UUID id, Conclusao dados) {
		return transacao.execute(s -> {
			Travada os = travar(id, dados.de());
			if (os.status() != Status.EM_EXECUCAO) {
				throw ProblemaDaManutencao.conflito(RegrasDaOs.recusa(os.status(), Status.CONCLUIDA).orElseThrow());
			}
			BigDecimal pecas = arredondar(dados.custoPecas());
			BigDecimal maoDeObra = arredondar(dados.custoMaoObra());
			String observacao = dados.observacao() == null || dados.observacao().isBlank() ? null
					: dados.observacao().strip();
			validar(os, pecas, maoDeObra, dados.km(), observacao);

			Instant agora = relogio.instant();
			int km = dados.km();
			String observacaoFinal = observacao != null ? observacao : os.observacao();
			jdbc.sql("""
					update movia.ordem_servico
					   set status = 'concluida', conclusao = ?, custo_pecas = ?, custo_mao_obra = ?, km_conclusao = ?,
					       observacao = ?, versao = versao + 1
					 where id = ?""")
				.param(OffsetDateTime.ofInstant(agora, ServicoDeManutencao.FUSO))
				.param(pecas)
				.param(maoDeObra)
				.param(km)
				.param(observacaoFinal)
				.param(id)
				.update();
			List<Alteracao> alteracoes = new ArrayList<>();
			alteracoes.add(alteracao("status", os.status().codigo, Status.CONCLUIDA.codigo));
			seMudou(alteracoes, "custoPecas", texto(os.custoPecas()), texto(pecas));
			seMudou(alteracoes, "custoMaoObra", texto(os.custoMaoObra()), texto(maoDeObra));
			seMudou(alteracoes, "kmConclusao", texto(os.kmConclusao()), texto(km));
			seMudou(alteracoes, "observacao", os.observacao(), observacaoFinal);
			registro.registrar(ENTIDADE, id, Operacao.ALTERACAO, alteracoes, Map.of("numero", os.numero()));

			String motivo = "Conclusão da " + os.numero();
			if (os.kmAtual() == null || km > os.kmAtual()) {
				eventos.publishEvent(new KmInformadoNaConclusao(os.veiculoId(), km, motivo));
			}
			List<ItemDoPlano> itens = "preventiva".equals(os.tipo())
					? atualizarPlano(os, km, agora, motivo)
					: List.of();
			boolean voltou = os.onibusAtivo() && !onibusNaOficina(os.veiculoId());
			return new ResultadoDaConclusao(detalhe(id), voltou, itens);
		});
	}

	/** RN-11: só de Aberta, Em diagnóstico ou Aguardando peça, com motivo. */
	OrdemDeServico cancelar(UUID id, String de, String motivoInformado) {
		return transacao.execute(s -> {
			Travada os = travar(id, de);
			RegrasDaOs.recusa(os.status(), Status.CANCELADA).ifPresent(m -> {
				throw ProblemaDaManutencao.conflito(m);
			});
			String motivo = motivo(motivoInformado);
			jdbc.sql("""
					update movia.ordem_servico
					   set status = 'cancelada', motivo_cancelamento = ?, versao = versao + 1
					 where id = ?""")
				.param(motivo)
				.param(id)
				.update();
			registro.registrar(ENTIDADE, id, Operacao.CANCELAMENTO,
					List.of(alteracao("status", os.status().codigo, Status.CANCELADA.codigo)),
					Map.of("numero", os.numero()), motivo);
			return detalhe(id);
		});
	}

	/**
	 * RN-12: de Concluída para Em diagnóstico, marcada como retrabalho para sempre. Os custos e o km da
	 * conclusão ficam; o plano não volta.
	 */
	OrdemDeServico reabrir(UUID id, String de, String motivoInformado) {
		return transacao.execute(s -> {
			Travada os = travar(id, de);
			if (os.status() != Status.CONCLUIDA) {
				throw ProblemaDaManutencao
					.conflito(RegrasDaOs.recusa(os.status(), Status.EM_DIAGNOSTICO).orElse(SO_CONCLUIDA_REABRE));
			}
			String motivo = motivo(motivoInformado);
			OffsetDateTime agora = OffsetDateTime.ofInstant(relogio.instant(), ServicoDeManutencao.FUSO);
			jdbc.sql("""
					update movia.ordem_servico
					   set status = 'em_diagnostico', retrabalho = true, conclusao = null, reaberta_em = ?,
					       parado_desde = ?, versao = versao + 1
					 where id = ?""")
				.param(agora)
				.param(agora)
				.param(id)
				.update();
			List<Alteracao> alteracoes = new ArrayList<>();
			alteracoes.add(alteracao("status", os.status().codigo, Status.EM_DIAGNOSTICO.codigo));
			seMudou(alteracoes, "retrabalho", String.valueOf(os.retrabalho()), "true");
			registro.registrar(ENTIDADE, id, Operacao.ALTERACAO, alteracoes, Map.of("numero", os.numero()), motivo);
			return detalhe(id);
		});
	}

	/** RN-16: do mais recente para o mais antigo; 404 para OS de outra empresa. */
	HistoricoDeRegistros.Pagina historico(UUID id, int pagina, int tamanho) {
		return transacao.execute(s -> {
			boolean existe = jdbc.sql("select count(*) from movia.ordem_servico where id = ?")
				.param(id)
				.query(Long.class)
				.single() > 0;
			if (!existe) {
				throw ProblemaDaManutencao.naoEncontrada();
			}
			return historico.consultarAlteracoes(ENTIDADE, id, pagina, tamanho);
		});
	}

	// --- apoio ---

	/** Trava a OS e confere o status que a tela conhece (RN-5). 404 se não existe na empresa. */
	private Travada travar(UUID id, String de) {
		Status conhecido = de == null || de.isBlank() ? null : status(de);
		Travada os = jdbc.sql("""
				select os.id, os.numero, os.veiculo_id, os.tipo, os.status, os.impede_rodar, os.retrabalho,
				       os.custo_pecas, os.custo_mao_obra, os.km_conclusao, os.observacao, ve.km_atual, ve.ativo
				  from movia.ordem_servico os
				  join movia.veiculo ve on ve.id = os.veiculo_id
				 where os.id = ?
				   for update of os""")
			.param(id)
			.query((rs, i) -> new Travada(rs.getObject("id", UUID.class),
					ServicoDeManutencao.numero(rs.getInt("numero")), rs.getObject("veiculo_id", UUID.class),
					rs.getString("tipo"), status(rs.getString("status")), rs.getBoolean("impede_rodar"),
					rs.getBoolean("retrabalho"), rs.getBigDecimal("custo_pecas"), rs.getBigDecimal("custo_mao_obra"),
					ServicoDeManutencao.inteiro(rs, "km_conclusao"), rs.getString("observacao"),
					ServicoDeManutencao.inteiro(rs, "km_atual"), rs.getBoolean("ativo")))
			.optional()
			.orElseThrow(ProblemaDaManutencao::naoEncontrada);
		if (conhecido != null && conhecido != os.status()) {
			throw ProblemaDaManutencao.mudouDeStatus(os.status());
		}
		return os;
	}

	private static Status status(String codigo) {
		return RegrasDaOs.Status.doCodigo(codigo)
			.orElseThrow(() -> ProblemaDaManutencao.invalido("Status de OS desconhecido."));
	}

	/** RN-8: os três obrigatórios, as faixas e o km que não volta. */
	private static void validar(Travada os, BigDecimal pecas, BigDecimal maoDeObra, Integer km, String observacao) {
		Map<String, String> erros = new LinkedHashMap<>();
		boolean faltando = false;
		if (pecas == null) {
			erros.put("custoPecas", "Informe o custo de peças");
			faltando = true;
		}
		else if (foraDaFaixa(pecas)) {
			erros.put("custoPecas", VALOR_FORA_DA_FAIXA);
		}
		if (maoDeObra == null) {
			erros.put("custoMaoObra", "Informe o custo de mão de obra");
			faltando = true;
		}
		else if (foraDaFaixa(maoDeObra)) {
			erros.put("custoMaoObra", VALOR_FORA_DA_FAIXA);
		}
		if (km == null) {
			erros.put("km", "Informe o km do ônibus");
			faltando = true;
		}
		else if (km < 0 || km > KM_MAXIMO) {
			erros.put("km", KM_FORA_DA_FAIXA);
		}
		else if (os.kmAtual() != null && km < os.kmAtual()) {
			erros.put("km", "O km não pode ser menor que o km atual do ônibus (" + milhar(os.kmAtual()) + " km).");
		}
		if (observacao != null && observacao.length() > OBSERVACAO_MAXIMA) {
			erros.put("observacao", "Use até 500 caracteres");
		}
		if (!erros.isEmpty()) {
			throw ProblemaDaManutencao.camposInvalidos(faltando ? RegrasDaOs.CAMPOS_FALTANDO : CORRIJA_OS_CAMPOS, erros);
		}
	}

	private static boolean foraDaFaixa(BigDecimal valor) {
		return valor.signum() < 0 || valor.compareTo(VALOR_MAXIMO) > 0;
	}

	private static BigDecimal arredondar(BigDecimal valor) {
		return valor == null ? null : valor.setScale(2, RoundingMode.HALF_UP);
	}

	/** RN-11 e RN-12: obrigatório (422 "Informe o motivo.", 003) e de 3 a 300 caracteres. */
	private static String motivo(String informado) {
		String motivo = Auditoria.exigirMotivo(informado);
		if (motivo.length() < MOTIVO_MINIMO || motivo.length() > MOTIVO_MAXIMO) {
			throw ProblemaDaManutencao.camposInvalidos(TAMANHO_DO_MOTIVO, Map.of("motivo", TAMANHO_DO_MOTIVO));
		}
		return motivo;
	}

	/**
	 * RN-9, item 3, e RN-17: último km (itens com intervalo em km) e última data (itens com intervalo
	 * em dias) de cada item ligado, com entrada no histórico do item.
	 */
	private List<ItemDoPlano> atualizarPlano(Travada os, int km, Instant agora, String motivo) {
		LocalDate hoje = LocalDate.ofInstant(agora, ServicoDeManutencao.FUSO);
		record Item(UUID id, String item, Integer intervaloKm, Integer intervaloDias, Integer ultimoKm,
				LocalDate ultimaData) {
		}
		List<Item> itens = jdbc.sql("""
				select p.id, p.item, p.intervalo_km, p.intervalo_dias, p.ultimo_km, p.ultima_data
				  from movia.ordem_servico_plano l
				  join movia.plano_preventivo p on p.id = l.plano_preventivo_id
				 where l.ordem_servico_id = ?
				 order by p.item
				   for update of p""")
			.param(os.id())
			.query((rs, i) -> new Item(rs.getObject("id", UUID.class), rs.getString("item"),
					ServicoDeManutencao.inteiro(rs, "intervalo_km"), ServicoDeManutencao.inteiro(rs, "intervalo_dias"),
					ServicoDeManutencao.inteiro(rs, "ultimo_km"), rs.getObject("ultima_data", LocalDate.class)))
			.list();
		for (Item item : itens) {
			Integer novoKm = item.intervaloKm() != null ? Integer.valueOf(km) : item.ultimoKm();
			LocalDate novaData = item.intervaloDias() != null ? hoje : item.ultimaData();
			jdbc.sql("update movia.plano_preventivo set ultimo_km = ?, ultima_data = ? where id = ?")
				.param(novoKm)
				.param(novaData)
				.param(item.id())
				.update();
			List<Alteracao> alteracoes = new ArrayList<>();
			seMudou(alteracoes, "ultimoKm", texto(item.ultimoKm()), texto(novoKm));
			seMudou(alteracoes, "ultimaData", texto(item.ultimaData()), texto(novaData));
			if (!alteracoes.isEmpty()) {
				registro.registrar(ENTIDADE_DO_PLANO, item.id(), Operacao.ALTERACAO, alteracoes,
						Map.of("item", item.item(), "numero", os.numero()), motivo);
			}
		}
		List<UUID> ids = itens.stream().map(Item::id).toList();
		return leitura.plano(os.veiculoId()).stream().filter(p -> ids.contains(p.id())).toList();
	}

	/** Alguma OS ainda prende o ônibus (024, RN-3)? */
	private boolean onibusNaOficina(UUID veiculo) {
		return jdbc.sql("""
				select count(*)
				  from movia.ordem_servico os
				  join movia.veiculo ve on ve.id = os.veiculo_id
				 where os.veiculo_id = ? and """ + ServicoDeManutencao.NA_OFICINA)
			.param(veiculo)
			.query(Long.class)
			.single() > 0;
	}

	private OrdemDeServico detalhe(UUID id) {
		return leitura.buscar(id).orElseThrow(ProblemaDaManutencao::naoEncontrada);
	}

	private static Alteracao alteracao(String campo, String antes, String depois) {
		return new Alteracao(campo, antes, depois, false);
	}

	private static void seMudou(List<Alteracao> alteracoes, String campo, String antes, String depois) {
		if (!Objects.equals(antes, depois)) {
			alteracoes.add(alteracao(campo, antes, depois));
		}
	}

	/** Valores do histórico como texto sem formatação ("1840.00", "333629", "2026-10-06"). */
	private static String texto(Object valor) {
		if (valor instanceof BigDecimal b) {
			return b.setScale(2, RoundingMode.HALF_UP).toPlainString();
		}
		return valor == null ? null : valor.toString();
	}

	private static String milhar(int valor) {
		return NumberFormat.getIntegerInstance(Locale.forLanguageTag("pt-BR")).format(valor);
	}

}
