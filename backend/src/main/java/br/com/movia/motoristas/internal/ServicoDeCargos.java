package br.com.movia.motoristas.internal;

import java.time.Clock;
import java.time.Instant;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.Auditoria;
import br.com.movia.auditoria.Operacao;
import br.com.movia.empresas.EmpresaContexto;

/**
 * Os cargos dos operadores de um cliente (demanda 051a, RN-3 e RN-4): a lista com quantos operadores ativos
 * tem cada um, criar, renomear e excluir. Os padrão (Motorista e Mecânico) não mudam. O isolamento vem do
 * banco (RLS): o cargo de outro cliente simplesmente não é encontrado.
 */
@Service
class ServicoDeCargos {

	static final String CAMPO = "nome";
	private static final String JA_EXISTE = "Já existe um cargo com este nome.";
	private static final String PADRAO_NAO_MUDA = "Os cargos padrão não podem ser renomeados nem excluídos.";

	/** Um cargo da lista do modal "Cargos" e do seletor do painel. */
	record CargoDaLista(UUID id, String nome, boolean padrao, String codigoPadrao, long ativos) {
	}

	private final Cargos cargos;
	private final Motoristas motoristas;
	private final TransactionTemplate transacao;
	private final Auditoria auditoria;
	private final Clock relogio;

	ServicoDeCargos(Cargos cargos, Motoristas motoristas, TransactionTemplate transacao, Auditoria auditoria,
			Optional<Clock> relogio) {
		this.cargos = cargos;
		this.motoristas = motoristas;
		this.transacao = transacao;
		this.auditoria = auditoria;
		this.relogio = relogio.orElse(Clock.system(ServicoDeMotoristas.FUSO));
	}

	/** Os padrão primeiro (Motorista, depois Mecânico), depois os do cliente em ordem alfabética (RN-4). */
	List<CargoDaLista> listar() {
		return transacao.execute(s -> {
			Map<UUID, Long> ativos = new HashMap<>();
			for (Object[] linha : motoristas.ativosPorCargo()) {
				ativos.put((UUID) linha[0], (Long) linha[1]);
			}
			return cargos.findByExcluidoEmIsNull()
				.stream()
				.sorted(ORDEM)
				.map(c -> new CargoDaLista(c.getId(), c.getNome(), c.isPadrao(), c.getPadrao(),
						ativos.getOrDefault(c.getId(), 0L)))
				.toList();
		});
	}

	static final Comparator<Cargo> ORDEM = Comparator.comparing((Cargo c) -> !c.isPadrao())
		.thenComparing(c -> !c.isMotorista())
		.thenComparing(c -> Cargo.chave(c.getNome()))
		.thenComparing(Cargo::getNome);

	Cargo criar(String nomeInformado) {
		String nome = validar(nomeInformado);
		return gravando(() -> transacao.execute(s -> {
			exigirNomeLivre(nome, null);
			return cargos.saveAndFlush(new Cargo(EmpresaContexto.atual().orElseThrow(), nome));
		}));
	}

	void renomear(UUID id, String nomeInformado) {
		String nome = validar(nomeInformado);
		gravando(() -> transacao.execute(s -> {
			Cargo cargo = mutavel(id);
			exigirNomeLivre(nome, cargo.getId());
			cargo.renomear(nome);
			cargos.flush();
			return cargo;
		}));
	}

	/** Só sem nenhum operador, ativo ou desativado, com o cargo (RN-4). */
	void excluir(UUID id) {
		transacao.executeWithoutResult(s -> {
			Cargo cargo = mutavel(id);
			long n = motoristas.countByCargoId(cargo.getId());
			if (n > 0) {
				throw ProblemaDosMotoristas.invalido(n == 1
						? "1 operador tem este cargo. Troque o cargo deles antes de excluir."
						: n + " operadores têm este cargo. Troque o cargo deles antes de excluir.");
			}
			auditoria.comMotivo(null, Operacao.EXCLUSAO, () -> cargo.excluir(Instant.now(relogio)));
		});
	}

	private Cargo mutavel(UUID id) {
		Cargo cargo = cargos.travarParaMudar(id)
			.filter(c -> !c.isExcluido())
			.orElseThrow(ProblemaDosMotoristas::cargoNaoEncontrado);
		if (cargo.isPadrao()) {
			throw ProblemaDosMotoristas.invalido(PADRAO_NAO_MUDA);
		}
		return cargo;
	}

	/** Nome obrigatório, de 2 a 40 caracteres, sem espaços nas pontas (RN-4). */
	private static String validar(String nomeInformado) {
		String nome = nomeInformado == null ? "" : nomeInformado.strip().replaceAll("\\s+", " ");
		if (nome.isEmpty()) {
			throw ProblemaDosMotoristas.invalido(CAMPO, "Informe o nome do cargo");
		}
		if (nome.length() < 2 || nome.length() > 40) {
			throw ProblemaDosMotoristas.invalido(CAMPO, "Use de 2 a 40 caracteres");
		}
		return nome;
	}

	private void exigirNomeLivre(String nome, UUID ignorar) {
		String chave = Cargo.chave(nome);
		boolean existe = cargos.findByExcluidoEmIsNull()
			.stream()
			.anyMatch(c -> !c.getId().equals(ignorar) && Cargo.chave(c.getNome()).equals(chave));
		if (existe) {
			throw ProblemaDosMotoristas.invalido(CAMPO, JA_EXISTE);
		}
	}

	/** Dois cadastros do mesmo nome ao mesmo tempo: o índice único do banco segura o segundo. */
	private static <T> T gravando(Supplier<T> acao) {
		try {
			return acao.get();
		}
		catch (DataIntegrityViolationException corrida) {
			throw ProblemaDosMotoristas.invalido(CAMPO, JA_EXISTE);
		}
	}

}
