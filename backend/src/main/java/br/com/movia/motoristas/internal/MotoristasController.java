package br.com.movia.motoristas.internal;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.multipart.MultipartHttpServletRequest;

import br.com.movia.empresas.Pode;
import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.documentos.DocumentosDosDonos;
import br.com.movia.documentos.DonoTipo;

/**
 * Cadastro de motoristas (demandas 013a e 013b). Veem administrador, diretor, administrativo e
 * tráfego; manutenção não (PROMPT-DESIGN §3). CPF e número da CNH completos só saem pelo
 * "mostrar", com a leitura registrada; por enquanto, todos que veem podem mostrar (P-3). Só o
 * administrador cadastra, edita, desativa e reativa. Os motoristas de uma empresa cabem numa
 * resposta só: busca, filtros e paginação da lista são feitos na tela.
 */
@RestController
@RequestMapping("/api/motoristas")
@PreAuthorize(MotoristasController.VEEM)
class MotoristasController {

	static final String VEEM = Pode.ACESSAR_OPERADORES;
	static final String SO_ADMINISTRADOR = Pode.EDITAR_OPERADORES;

	/**
	 * O cargo do operador (051a, RN-7).
	 * @param padrao {@code motorista}, {@code mecanico} ou nulo (cargo criado pelo cliente)
	 */
	record CargoDoOperador(UUID id, String nome, String padrao) {

		static CargoDoOperador de(Cargo c) {
			return c == null ? null : new CargoDoOperador(c.getId(), c.getNome(), c.getPadrao());
		}

	}

	/**
	 * Linha da lista: sem CPF nem CNH, nem mascarados (013a, RN-6).
	 * @param situacaoDocumental calculada na leitura, nunca editada: "Não pode dirigir" quando algum
	 * documento obrigatório venceu (011b, RN-2)
	 * @param cnhCategoria nula para quem não é Motorista e não informou a CNH (051a, RN-6)
	 */
	record ItemDaLista(UUID id, String nome, String telefone, String cnhCategoria, LocalDate admissao, boolean ativo,
			Instant desativadoEm, String motivoDesativacao, DocumentosDosDonos.SituacaoDocumental situacaoDocumental,
			CargoDoOperador cargo) {

		static ItemDaLista de(Motorista m, DocumentosDosDonos.SituacaoDocumental situacao, Cargo cargo) {
			return new ItemDaLista(m.getId(), m.getNome(), m.getTelefone(), m.getCnhCategoria(), m.getAdmissao(),
					m.isAtivo(), m.getDesativadoEm(), ServicoDeMotoristas.rotuloDoMotivo(m.getMotivoDesativacao()),
					situacao == null ? DocumentosDosDonos.SituacaoDocumental.VAZIA : situacao,
					CargoDoOperador.de(cargo));
		}

	}

	/**
	 * Ficha: CPF e CNH só mascarados (013a, RN-5); estado calculado pelos documentos (011b, RN-2).
	 * @param ausenciaHoje a folga, as férias ou o afastamento de hoje, para o chip do alto (034, RN-14); nulo
	 *        sem ausência hoje
	 */
	record Ficha(UUID id, String nome, String cpfMascarado, String telefone, String cnhNumeroMascarado,
			String cnhCategoria, LocalDate admissao, boolean ativo, Instant desativadoEm, String motivoDesativacao,
			int versao, DocumentosDosDonos.SituacaoDocumental situacaoDocumental,
			ServicoDeAusencias.DeHoje ausenciaHoje, CargoDoOperador cargo) {

		static Ficha de(Motorista m, DocumentosDosDonos.SituacaoDocumental situacao,
				ServicoDeAusencias.DeHoje ausenciaHoje, Cargo cargo) {
			return new Ficha(m.getId(), m.getNome(), Motorista.mascararCpf(m.getCpf()), m.getTelefone(),
					Motorista.mascararCnh(m.getCnhNumero()), m.getCnhCategoria(), m.getAdmissao(), m.isAtivo(),
					m.getDesativadoEm(), ServicoDeMotoristas.rotuloDoMotivo(m.getMotivoDesativacao()), m.getVersao(),
					situacao, ausenciaHoje, CargoDoOperador.de(cargo));
		}

	}

	record Valor(String valor) {
	}

	/** @param cargoId o cargo escolhido (051a, RN-5); ausente, mantém o atual */
	record Edicao(int versao, String nome, String cpf, String telefone, String cnhNumero, String cnhCategoria,
			String admissao, String cargoId) {

		ServicoDeMotoristas.Dados dados() {
			return new ServicoDeMotoristas.Dados(nome, cpf, telefone, cnhNumero, cnhCategoria, admissao, cargoId);
		}

	}

	record Desativacao(String motivo) {
	}

	/**
	 * O painel inteiro, com o passo Documentos (011c, RN-12), na parte {@code dados} do envio
	 * multipart. Os arquivos vão nas partes {@code arquivo.<tipoId>}. CPF e CNH nulos mantêm os atuais.
	 * @param versao do cadastro que o painel abriu (só no editar)
	 */
	record Painel(Integer versao, String nome, String cpf, String telefone, String cnhNumero, String cnhCategoria,
			String admissao, List<LinhaDoPainel> documentos, String cargoId) {

		ServicoDeMotoristas.Dados dados() {
			return new ServicoDeMotoristas.Dados(nome, cpf, telefone, cnhNumero, cnhCategoria, admissao, cargoId);
		}

	}

	/** Uma linha do passo Documentos, como a tela mostrava e o que foi digitado (validade aaaa-mm-dd). */
	record LinhaDoPainel(UUID tipoId, UUID documentoAtual, Integer versao, String validade) {
	}

	record ResultadoDaEdicao(int mudancas, Ficha motorista) {
	}

	/** @param detalhe nas entradas de documento, o nome do tipo ({@code documento}), demanda 011b */
	record EntradaDoHistorico(Instant ocorridoEm, String autorNome, String operacao,
			List<HistoricoDeRegistros.Alteracao> alteracoes, String motivo, Map<String, String> detalhe) {
	}

	record PaginaDoHistorico(List<EntradaDoHistorico> itens, int pagina, long total, boolean temMais) {
	}

	private final ServicoDeMotoristas servico;
	private final DocumentosDosDonos documentos;
	private final ServicoDeAusencias ausencias;

	MotoristasController(ServicoDeMotoristas servico, DocumentosDosDonos documentos, ServicoDeAusencias ausencias) {
		this.servico = servico;
		this.documentos = documentos;
		this.ausencias = ausencias;
	}

	/** A situação de todos sai numa consulta só, e não uma por motorista. */
	@GetMapping
	List<ItemDaLista> listar() {
		List<Motorista> todos = servico.listar();
		Map<UUID, DocumentosDosDonos.SituacaoDocumental> situacoes = documentos.situacoes(DonoTipo.MOTORISTA,
				todos.stream().map(Motorista::getId).toList(), documentos.hoje());
		Map<UUID, Cargo> cargos = servico.cargosPorId();
		return todos.stream()
			.map(m -> ItemDaLista.de(m, situacoes.get(m.getId()), cargos.get(m.getCargoId())))
			.toList();
	}

	@GetMapping("/{id}")
	Ficha ficha(@PathVariable UUID id) {
		return comSituacao(servico.buscar(id));
	}

	/** {@code campo}: {@code cpf} ou {@code cnh}. A resposta nunca vai para cache (013a, RN-10). */
	@PostMapping("/{id}/mostrar/{campo}")
	@PreAuthorize(Pode.ACESSAR_OPERADORES + " and " + Pode.MOSTRAR_DADOS_SENSIVEIS)
	ResponseEntity<Valor> mostrar(@PathVariable UUID id, @PathVariable String campo) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new Valor(servico.mostrar(id, campo)));
	}

	/** Linhas do passo Documentos do painel "Novo motorista" (011c): os tipos ativos, sem documento. */
	@GetMapping("/tipos-de-documento")
	@PreAuthorize(SO_ADMINISTRADOR)
	List<DocumentosDosDonos.Linha> tiposDeDocumento() {
		return documentos.modelo(DonoTipo.MOTORISTA);
	}

	/** Painel "Novo motorista" com o passo Documentos (011c): tudo é gravado junto, ou nada. */
	@PostMapping(path = "/cadastro", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	@ResponseStatus(HttpStatus.CREATED)
	@PreAuthorize(SO_ADMINISTRADOR)
	Ficha cadastrarComDocumentos(@RequestPart("dados") Painel painel, MultipartHttpServletRequest envio) {
		return comSituacao(servico.cadastrar(painel.dados(), linhas(painel, envio)));
	}

	/** Painel "Editar" com o passo Documentos (011c): tudo é gravado junto, ou nada. */
	@PostMapping(path = "/{id}/cadastro", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	@PreAuthorize(SO_ADMINISTRADOR)
	ResultadoDaEdicao editarComDocumentos(@PathVariable UUID id, @RequestPart("dados") Painel painel,
			MultipartHttpServletRequest envio) {
		int mudancas = servico.editar(id, painel.versao() == null ? -1 : painel.versao(), painel.dados(),
				linhas(painel, envio));
		return new ResultadoDaEdicao(mudancas, comSituacao(servico.buscar(id)));
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	@PreAuthorize(SO_ADMINISTRADOR)
	Ficha cadastrar(@RequestBody ServicoDeMotoristas.Dados dados) {
		return comSituacao(servico.cadastrar(dados));
	}

	/** CPF e CNH ausentes (nulos) mantêm os atuais: o formulário nunca recebe os valores completos. */
	@PutMapping("/{id}")
	@PreAuthorize(SO_ADMINISTRADOR)
	ResultadoDaEdicao editar(@PathVariable UUID id, @RequestBody Edicao edicao) {
		int mudancas = servico.editar(id, edicao.versao(), edicao.dados());
		return new ResultadoDaEdicao(mudancas, comSituacao(servico.buscar(id)));
	}

	@PostMapping("/{id}/desativar")
	@PreAuthorize(SO_ADMINISTRADOR)
	Map<String, String> desativar(@PathVariable UUID id, @RequestBody(required = false) Desativacao desativacao) {
		return Map.of("motivo", servico.desativar(id, desativacao == null ? null : desativacao.motivo()));
	}

	@PostMapping("/{id}/reativar")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	@PreAuthorize(SO_ADMINISTRADOR)
	void reativar(@PathVariable UUID id) {
		servico.reativar(id);
	}

	@GetMapping("/{id}/historico")
	PaginaDoHistorico historico(@PathVariable UUID id, @RequestParam(defaultValue = "0") int pagina,
			@RequestParam(defaultValue = "10") int tamanho) {
		HistoricoDeRegistros.Pagina p = servico.historico(id, Math.max(pagina, 0), Math.clamp(tamanho, 1, 50));
		List<EntradaDoHistorico> itens = p.itens()
			.stream()
			.map(e -> new EntradaDoHistorico(e.ocorridoEm(), e.autorNome(), e.operacao().codigo(), e.alteracoes(),
					e.motivo(), e.detalhe()))
			.toList();
		return new PaginaDoHistorico(itens, p.pagina(), p.total(), (long) (p.pagina() + 1) * p.tamanho() < p.total());
	}

	private Ficha comSituacao(Motorista m) {
		return Ficha.de(m, documentos.situacao(DonoTipo.MOTORISTA, m.getId(), documentos.hoje()),
				m.isAtivo() ? ausencias.deHoje(m.getId()) : null, servico.cargosPorId().get(m.getCargoId()));
	}


	/** Junta cada linha ao arquivo enviado na parte {@code arquivo.<tipoId>}, se houver. */
	private static List<DocumentosDosDonos.LinhaDoCadastro> linhas(Painel painel, MultipartHttpServletRequest envio) {
		if (painel.documentos() == null) {
			return List.of();
		}
		return painel.documentos().stream().map(l -> {
			MultipartFile arquivo = envio.getFile("arquivo." + l.tipoId());
			return new DocumentosDosDonos.LinhaDoCadastro(l.tipoId(), l.documentoAtual(), l.versao(), l.validade(),
					enviado(arquivo));
		}).toList();
	}

	private static DocumentosDosDonos.ArquivoEnviado enviado(MultipartFile arquivo) {
		if (arquivo == null || arquivo.isEmpty()) {
			return null;
		}
		try {
			return new DocumentosDosDonos.ArquivoEnviado(arquivo.getOriginalFilename(), arquivo.getBytes());
		}
		catch (IOException erro) {
			throw new UncheckedIOException(erro);
		}
	}

}
