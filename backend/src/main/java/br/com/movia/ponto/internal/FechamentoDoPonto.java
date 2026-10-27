package br.com.movia.ponto.internal;

import java.time.YearMonth;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.UsuarioLogado;

/**
 * Fechar e reabrir o mês do ponto e exportar a planilha para a folha (demanda 047d). Fechar trava a importação e os
 * ajustes do mês (RN-2) e só vale sem dia incompleto (RN-1); reabrir pede motivo (RN-3); a planilha sai aberto ou
 * fechado, com "PREVIA" no nome no mês aberto (RN-4). As três ações vão para o histórico (CA-8). As permissões
 * (RN-5) ficam no {@link PontoController}.
 */
@Service
class FechamentoDoPonto {

	/** Entidade do fechar e do reabrir no histórico; o registro é o id do registro em {@code ponto_fechamento}. */
	static final String ENTIDADE = "ponto_fechamento";
	/** Entidade da exportação no histórico; cada planilha baixada tem um id próprio. */
	static final String ENTIDADE_DA_EXPORTACAO = "ponto_exportacao";
	static final int LIMITE_DO_MOTIVO = 200;

	/** A planilha pronta para baixar. */
	record Planilha(String nome, byte[] conteudo) {
	}

	private final JdbcClient jdbc;
	private final ServicoDoPonto ponto;
	private final TravaDoMes trava;
	private final RegistroDeHistorico registro;
	private final TransactionTemplate transacao;

	FechamentoDoPonto(JdbcClient jdbc, ServicoDoPonto ponto, TravaDoMes trava, RegistroDeHistorico registro,
			TransactionTemplate transacao) {
		this.jdbc = jdbc;
		this.ponto = ponto;
		this.trava = trava;
		this.registro = registro;
		this.transacao = transacao;
	}

	/**
	 * Fecha o mês (RN-1): recusa com o número de dias incompletos; infrações não impedem. Calcula o mês depois de
	 * pegar a trava, então um ajuste ou uma importação que estava gravando já entra na conta.
	 */
	TravaDoMes.Situacao fechar(YearMonth mes) {
		UsuarioLogado usuario = usuario();
		UUID empresa = empresa();
		return transacao.execute(s -> {
			trava.travar();
			if (!trava.aberto(mes)) {
				throw ProblemaDoPonto.conflito("O mês já está fechado.");
			}
			int incompletos = ponto.calcular(mes, false).incompletos();
			if (incompletos > 0) {
				throw ProblemaDoPonto.recusado(incompletosNaFrase(incompletos));
			}
			gravar(empresa, mes, "fechamento", null, usuario);
			return trava.situacao(mes);
		});
	}

	/** Reabre o mês com motivo (RN-3); volta a aceitar importação e ajustes (CA-4). */
	TravaDoMes.Situacao reabrir(YearMonth mes, String motivo) {
		String texto = motivo == null ? "" : motivo.strip();
		if (texto.isEmpty()) {
			throw ProblemaDoPonto.recusado("Informe o motivo para reabrir o mês.");
		}
		if (texto.length() > LIMITE_DO_MOTIVO) {
			throw ProblemaDoPonto.recusado("Descreva o motivo em até 200 caracteres.");
		}
		UsuarioLogado usuario = usuario();
		UUID empresa = empresa();
		return transacao.execute(s -> {
			trava.travar();
			if (trava.aberto(mes)) {
				throw ProblemaDoPonto.conflito("O mês já está aberto.");
			}
			gravar(empresa, mes, "reabertura", texto, usuario);
			return trava.situacao(mes);
		});
	}

	/**
	 * A planilha do mês (RN-4), com os mesmos números da lista (CA-5) e só os motoristas da empresa do contexto
	 * (CA-7, pelo RLS). Cada exportação vai para o histórico (CA-8).
	 */
	Planilha exportar(YearMonth mes) {
		return transacao.execute(s -> {
			ServicoDoPonto.MesCalculado calculado = ponto.calcular(mes, true);
			boolean fechado = trava.situacao(mes).fechado();
			String nome = PlanilhaDoPonto.nome(mes, fechado);
			byte[] conteudo = PlanilhaDoPonto.escrever(calculado);
			Map<String, String> detalhe = new LinkedHashMap<>();
			detalhe.put("mes", mes.toString());
			detalhe.put("arquivo", nome);
			detalhe.put("previa", String.valueOf(!fechado));
			detalhe.put("motoristas", String.valueOf(calculado.motoristas().size()));
			registro.registrar(ENTIDADE_DA_EXPORTACAO, UUID.randomUUID(), Operacao.CRIACAO, List.of(), detalhe);
			return new Planilha(nome, conteudo);
		});
	}

	/** "Ainda há 3 dias incompletos. Complete ou desconsidere antes de fechar." (RN-1, CA-1). */
	static String incompletosNaFrase(int n) {
		return "Ainda há " + n + (n == 1 ? " dia incompleto" : " dias incompletos")
				+ ". Complete ou desconsidere antes de fechar.";
	}

	private void gravar(UUID empresa, YearMonth mes, String acao, String motivo, UsuarioLogado usuario) {
		UUID id = UUID.randomUUID();
		jdbc.sql("""
				insert into movia.ponto_fechamento (id, empresa_id, mes, acao, motivo, feito_por, feito_por_nome)
				values (?, ?, ?, ?, ?, ?, ?)""")
			.params(id, empresa, mes.atDay(1), acao, motivo, usuario.usuarioId(), autor(usuario))
			.update();
		boolean fechou = "fechamento".equals(acao);
		Map<String, String> detalhe = new LinkedHashMap<>();
		detalhe.put("mes", mes.toString());
		detalhe.put("acao", acao);
		registro.registrar(ENTIDADE, id, Operacao.ALTERACAO,
				List.of(new Alteracao("situacao", fechou ? "aberto" : "fechado", fechou ? "fechado" : "aberto", false)),
				detalhe, motivo);
	}

	/** O admin do sistema aparece como "Equipe Movia", como na importação e nos ajustes. */
	private static String autor(UsuarioLogado usuario) {
		return usuario.adminDoSistema() ? "Equipe Movia" : usuario.nome();
	}

	private static UsuarioLogado usuario() {
		return UsuarioLogado.atual().orElseThrow(() -> new IllegalStateException("Fechamento do ponto sem usuário"));
	}

	private static UUID empresa() {
		return EmpresaContexto.atual().orElseThrow(() -> new IllegalStateException("Fechamento do ponto sem empresa"));
	}

}
