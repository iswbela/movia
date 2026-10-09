package br.com.movia.frota.internal;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.Auditoria;
import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.auditoria.Operacao;
import br.com.movia.empresas.EmpresaContexto;

/**
 * Regras do cadastro de ônibus (demanda 006): validação com as mesmas mensagens da tela,
 * unicidade de prefixo e placa na empresa (contando os desativados), edição simultânea,
 * desativação com motivo e histórico. O isolamento entre empresas vem do banco (RLS).
 */
@Service
class ServicoDeOnibus {

	static final String ENTIDADE = "onibus";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	private static final Pattern PREFIXO = Pattern.compile("^[A-Z0-9-]{1,10}$");
	private static final Pattern PLACA = Pattern.compile("^[A-Z]{3}[0-9]([0-9]{3}|[A-Z][0-9]{2})$");
	private static final List<String> TIPOS = List.of("onibus", "micro", "van");
	private static final Map<String, String> MOTIVOS = Map.of("vendido", "Vendido", "sucata", "Sucata", "devolvido",
			"Devolvido");

	/** Dados digitados no painel "Novo ônibus" / "Editar". */
	record Dados(String prefixo, String placa, String tipo, String modelo, String carroceria, Integer ano,
			Integer lugares, Integer kmAtual, Boolean arCondicionado, Boolean acessibilidade) {
	}

	private final Veiculos veiculos;
	private final TransactionTemplate transacao;
	private final Auditoria auditoria;
	private final HistoricoDeRegistros historico;
	private final Clock relogio;

	ServicoDeOnibus(Veiculos veiculos, TransactionTemplate transacao, Auditoria auditoria,
			HistoricoDeRegistros historico, Optional<Clock> relogio) {
		this.veiculos = veiculos;
		this.transacao = transacao;
		this.auditoria = auditoria;
		this.historico = historico;
		this.relogio = relogio.orElse(Clock.system(FUSO));
	}

	List<Veiculo> listar() {
		return transacao.execute(s -> veiculos.findAll(Sort.by("prefixo")));
	}

	Veiculo buscar(UUID id) {
		return transacao.execute(s -> carregar(id));
	}

	/** Para alterar documentos: 404 se não existe na empresa, 409 se está desativado (011a, RN-17). */
	Veiculo exigirNaFrota(UUID id) {
		Veiculo onibus = buscar(id);
		if (!onibus.isAtivo()) {
			throw ProblemaDaFrota.conflito("Ônibus desativado não pode ser editado. Reative antes.");
		}
		return onibus;
	}

	Veiculo cadastrar(Dados dados) {
		String prefixo = normalizarPrefixo(dados.prefixo());
		String placa = normalizarPlaca(dados.placa());
		try {
			return transacao.execute(s -> {
				Map<String, String> erros = validar(dados, prefixo, placa, true);
				erros.putAll(duplicidades(prefixo, placa, null));
				if (!erros.isEmpty()) {
					throw ProblemaDaFrota.camposInvalidos(erros);
				}
				UUID empresa = EmpresaContexto.atual().orElseThrow();
				return veiculos.saveAndFlush(new Veiculo(empresa, prefixo, placa, dados.tipo(), dados.modelo().strip(),
						vazioComoNulo(dados.carroceria()), dados.ano(), dados.lugares(), dados.kmAtual(),
						dados.arCondicionado(), dados.acessibilidade()));
			});
		}
		catch (DataIntegrityViolationException corrida) {
			// Dois cadastros ao mesmo tempo: o banco garante a unicidade e o segundo recebe a mensagem.
			throw ProblemaDaFrota.camposInvalidos(transacao.execute(s -> duplicidades(prefixo, placa, null)));
		}
	}

	/** Devolve quantos campos mudaram (0 quando nada mudou, sem entrada no histórico). */
	int editar(UUID id, int versao, Dados dados) {
		String placa = normalizarPlaca(dados.placa());
		try {
			return transacao.execute(s -> {
				Veiculo onibus = carregar(id);
				if (!onibus.isAtivo()) {
					throw ProblemaDaFrota.conflito("Ônibus desativado não pode ser editado. Reative antes.");
				}
				if (dados.prefixo() != null && !normalizarPrefixo(dados.prefixo()).equals(onibus.getPrefixo())) {
					throw ProblemaDaFrota.camposInvalidos(Map.of("prefixo", "O prefixo não muda depois de cadastrado."));
				}
				if (onibus.getVersao() != versao) {
					throw ProblemaDaFrota.conflito("Este ônibus foi alterado por outra pessoa enquanto você editava. "
							+ "Feche e abra de novo para ver a versão atual.");
				}
				Map<String, String> erros = validar(dados, onibus.getPrefixo(), placa, false);
				erros.putAll(duplicidades(null, placa, onibus.getId()));
				if (!erros.isEmpty()) {
					throw ProblemaDaFrota.camposInvalidos(erros);
				}
				int mudancas = onibus.atualizar(placa, dados.tipo(), dados.modelo().strip(),
						vazioComoNulo(dados.carroceria()), dados.ano(), dados.lugares(), dados.kmAtual(),
						dados.arCondicionado(), dados.acessibilidade());
				veiculos.flush();
				return mudancas;
			});
		}
		catch (DataIntegrityViolationException corrida) {
			throw ProblemaDaFrota.camposInvalidos(transacao.execute(s -> duplicidades(null, placa, id)));
		}
	}

	/** Devolve o motivo como ele aparece na tela (ex.: "Vendido"). */
	String desativar(UUID id, String motivoInformado) {
		String motivo = Auditoria.exigirMotivo(motivoInformado).toLowerCase(Locale.ROOT);
		if (!MOTIVOS.containsKey(motivo)) {
			throw ProblemaDaFrota.invalido("Escolha o motivo: vendido, sucata ou devolvido.");
		}
		String rotulo = MOTIVOS.get(motivo);
		transacao.executeWithoutResult(s -> {
			Veiculo onibus = carregar(id);
			if (!onibus.isAtivo()) {
				throw ProblemaDaFrota.conflito("Este ônibus já está desativado.");
			}
			auditoria.comMotivo(rotulo, Operacao.DESATIVACAO, () -> onibus.desativar(motivo, Instant.now(relogio)));
		});
		return rotulo;
	}

	void reativar(UUID id) {
		transacao.executeWithoutResult(s -> {
			Veiculo onibus = carregar(id);
			if (onibus.isAtivo()) {
				throw ProblemaDaFrota.conflito("Este ônibus já está na frota.");
			}
			auditoria.comMotivo(null, Operacao.REATIVACAO, onibus::reativar);
		});
	}

	HistoricoDeRegistros.Pagina historico(UUID id, int pagina, int tamanho) {
		return transacao.execute(s -> {
			carregar(id);
			return historico.consultar(ENTIDADE, id, pagina, tamanho);
		});
	}

	private Veiculo carregar(UUID id) {
		return veiculos.findById(id).orElseThrow(ProblemaDaFrota::naoEncontrado);
	}

	private Map<String, String> validar(Dados d, String prefixo, String placa, boolean novo) {
		Map<String, String> erros = new LinkedHashMap<>();
		if (novo) {
			if (prefixo.isEmpty()) {
				erros.put("prefixo", "Informe o prefixo");
			}
			else if (!PREFIXO.matcher(prefixo).matches()) {
				erros.put("prefixo", "Use letras, números ou hífen (até 10)");
			}
		}
		if (placa.isEmpty()) {
			erros.put("placa", "Informe a placa");
		}
		else if (!PLACA.matcher(placa).matches()) {
			erros.put("placa", "Placa no formato ABC1D23");
		}
		if (d.tipo() == null || !TIPOS.contains(d.tipo())) {
			erros.put("tipo", "Escolha o tipo");
		}
		if (d.modelo() == null || d.modelo().isBlank()) {
			erros.put("modelo", "Informe o modelo");
		}
		else if (d.modelo().strip().length() > 80) {
			erros.put("modelo", "Use até 80 caracteres");
		}
		if (d.carroceria() != null && d.carroceria().strip().length() > 80) {
			erros.put("carroceria", "Use até 80 caracteres");
		}
		int anoMaximo = LocalDate.now(relogio.withZone(FUSO)).getYear() + 1;
		if (d.ano() == null) {
			erros.put("ano", "Informe o ano");
		}
		else if (d.ano() < 1995 || d.ano() > anoMaximo) {
			erros.put("ano", "Ano entre 1995 e " + anoMaximo);
		}
		if (d.lugares() == null) {
			erros.put("lugares", "Informe os lugares");
		}
		else if (d.lugares() < 8 || d.lugares() > 60) {
			erros.put("lugares", "Entre 8 e 60 lugares");
		}
		if (d.kmAtual() != null && (d.kmAtual() < 0 || d.kmAtual() > 9_999_999)) {
			erros.put("kmAtual", "Km entre 0 e 9.999.999");
		}
		if (d.arCondicionado() == null) {
			erros.put("arCondicionado", "Informe se tem ar-condicionado");
		}
		if (d.acessibilidade() == null) {
			erros.put("acessibilidade", "Informe se tem elevador");
		}
		return erros;
	}

	/** Mensagens de prefixo e placa repetidos na empresa; só cita ônibus da própria empresa (RLS). */
	private Map<String, String> duplicidades(String prefixo, String placa, UUID ignorar) {
		Map<String, String> erros = new LinkedHashMap<>();
		if (prefixo != null && !prefixo.isEmpty()) {
			veiculos.findByPrefixo(prefixo)
				.filter(v -> !v.getId().equals(ignorar))
				.ifPresent(v -> erros.put("prefixo",
						"Já existe o ônibus " + v.getPrefixo() + desativado(v) + ". Use outro prefixo."));
		}
		if (!placa.isEmpty()) {
			veiculos.findByPlaca(placa)
				.filter(v -> !v.getId().equals(ignorar))
				.ifPresent(v -> erros.put("placa", "Essa placa já é do ônibus " + v.getPrefixo() + desativado(v) + "."));
		}
		return erros;
	}

	private static String desativado(Veiculo v) {
		return v.isAtivo() ? "" : " (desativado)";
	}

	static String normalizarPrefixo(String prefixo) {
		return prefixo == null ? "" : prefixo.strip().toUpperCase(Locale.ROOT);
	}

	static String normalizarPlaca(String placa) {
		return placa == null ? "" : placa.replaceAll("[\\s-]", "").toUpperCase(Locale.ROOT);
	}

	private static String vazioComoNulo(String texto) {
		return texto == null || texto.isBlank() ? null : texto.strip();
	}

}
