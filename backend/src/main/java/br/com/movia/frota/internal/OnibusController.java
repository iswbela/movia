package br.com.movia.frota.internal;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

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
import br.com.movia.empresas.Permissao;
import br.com.movia.empresas.UsuarioLogado;
import br.com.movia.manutencao.ManutencaoDaFrota;
import br.com.movia.manutencao.OnibusNaOficina;
import br.com.movia.manutencao.ProximaPreventiva;
import br.com.movia.pendencias.ProblemasQueImpedemRodar;

/**
 * Cadastro de ônibus (demandas 005 e 006). Todos os perfis da gestão leem; só os administradores
 * (o da empresa e o do sistema, que entra com o perfil administrador) cadastram, editam,
 * desativam e reativam. A frota de uma empresa cabe numa resposta só: busca, filtros e paginação
 * da lista são feitos na tela.
 */
@RestController
@RequestMapping("/api/onibus")
@PreAuthorize(Pode.ACESSAR_ONIBUS)
class OnibusController {

	static final String SO_ADMINISTRADOR = Pode.EDITAR_ONIBUS;

	/**
	 * @param situacaoDocumental calculada na leitura, nunca editada: "Parado (documento)" quando algum
	 *        obrigatório está vencido (demanda 011a, RN-10)
	 * @param renavamMascarado só na ficha, nunca na lista; nulo sem valor (011c, RN-3)
	 * @param oficina a OS que deixa o ônibus na oficina agora; nula fora dela (024, RN-3)
	 * @param proximaPreventiva só na lista: o item do plano preventivo mais urgente; nulo sem plano
	 * @param problema o problema avisado que impede o ônibus de rodar agora; nulo sem (016b, RN-13)
	 * @param situacao só na lista: a situação do dia (037a, RN-2), {@code pronto}, {@code viagem},
	 *        {@code oficina}, {@code parado} ou {@code desativado}
	 * @param viagemEmAndamento só na lista; nula fora de viagem e para a manutenção
	 * @param linhaPadrao só na lista; nula na reserva e para a manutenção (037a, RN-11 e RN-18)
	 * @param proximoVencimento só na lista (037a, RN-13)
	 * @param documentos só na lista: o pior documento (037a, RN-8)
	 * @param manutencao só na lista: preventivas e consertos abertos (037a, RN-8)
	 * @param problemaEmAberto algum problema avisado em aberto (037a, RN-7)
	 * @param ficha só na ficha: próxima viagem, viagens de hoje e exigências (037b, RN-13)
	 */
	record Onibus(UUID id, String prefixo, String placa, String tipo, String modelo, String carroceria, int ano,
			int lugares, Integer kmAtual, boolean arCondicionado, boolean acessibilidade, boolean ativo,
			Instant desativadoEm, String motivoDesativacao, int versao,
			DocumentosDosDonos.SituacaoDocumental situacaoDocumental, String renavamMascarado,
			String chassiMascarado, OnibusNaOficina.Passagem oficina, ProximaPreventiva.Item proximaPreventiva,
			ProblemasQueImpedemRodar.Problema problema, String situacao,
			SituacaoDaLista.ViagemEmAndamento viagemEmAndamento, SituacaoDaLista.LinhaPadrao linhaPadrao,
			SituacaoDaLista.ProximoVencimento proximoVencimento, String documentos,
			ManutencaoDaFrota.Resumo manutencao, Boolean problemaEmAberto, ResumoDaFicha.Ficha ficha) {

		static Onibus de(Veiculo v, DocumentosDosDonos.SituacaoDocumental situacao) {
			return new Onibus(v.getId(), v.getPrefixo(), v.getPlaca(), v.getTipo(), v.getModelo(), v.getCarroceria(),
					v.getAno(), v.getLugares(), v.getKmAtual(), v.isArCondicionado(), v.isAcessibilidade(), v.isAtivo(),
					v.getDesativadoEm(), v.getMotivoDesativacao(), v.getVersao(),
					situacao == null ? DocumentosDosDonos.SituacaoDocumental.VAZIA : situacao, null, null, null, null,
					null, null, null, null, null, null, null, null, null);
		}

		/**
		 * A lista: "Na oficina" (pela OS ou pelo problema avisado), a próxima preventiva (polimento da 024) e
		 * os campos de leitura da 037a.
		 */
		static Onibus daLista(Veiculo v, DocumentosDosDonos.SituacaoDocumental situacao,
				OnibusNaOficina.Passagem oficina, ProximaPreventiva.Item proximaPreventiva,
				ProblemasQueImpedemRodar.Problema problema, SituacaoDaLista.Extras extras) {
			Onibus o = de(v, situacao);
			return new Onibus(o.id(), o.prefixo(), o.placa(), o.tipo(), o.modelo(), o.carroceria(), o.ano(),
					o.lugares(), o.kmAtual(), o.arCondicionado(), o.acessibilidade(), o.ativo(), o.desativadoEm(),
					o.motivoDesativacao(), o.versao(), o.situacaoDocumental(), null, null, oficina, proximaPreventiva,
					problema, extras.situacao(), extras.viagemEmAndamento(), extras.linhaPadrao(),
					extras.proximoVencimento(), extras.documentos(), extras.manutencao(), extras.problemaEmAberto(),
					null);
		}

		/**
		 * A ficha e o painel de edição: RENAVAM e chassi só mascarados, os campos de leitura da lista (037b,
		 * RN-13) e os da ficha.
		 */
		static Onibus daFicha(Onibus daLista, Veiculo v, ResumoDaFicha.Ficha ficha) {
			Onibus o = daLista;
			return new Onibus(o.id(), o.prefixo(), o.placa(), o.tipo(), o.modelo(), o.carroceria(), o.ano(),
					o.lugares(), o.kmAtual(), o.arCondicionado(), o.acessibilidade(), o.ativo(), o.desativadoEm(),
					o.motivoDesativacao(), o.versao(), o.situacaoDocumental(), Veiculo.mascararRenavam(v.getRenavam()),
					Veiculo.mascararChassi(v.getChassi()), o.oficina(), o.proximaPreventiva(), o.problema(),
					o.situacao(), o.viagemEmAndamento(), o.linhaPadrao(), o.proximoVencimento(), o.documentos(),
					o.manutencao(), o.problemaEmAberto(), ficha);
		}

	}

	/**
	 * O painel inteiro, com o passo Documentos (011c), na parte {@code dados} do envio multipart. Os
	 * arquivos vão nas partes {@code arquivo.<tipoId>}.
	 * @param versao do ônibus que o painel abriu (só no editar)
	 * @param renavam valor novo; nulo ou vazio mantém o atual
	 */
	record Painel(Integer versao, String prefixo, String placa, String tipo, String modelo, String carroceria,
			Integer ano, Integer lugares, Integer kmAtual, Boolean arCondicionado, Boolean acessibilidade,
			String renavam, String chassi, List<LinhaDoPainel> documentos, List<String> fotosExcluidas) {

		ServicoDeOnibus.Dados dados() {
			return new ServicoDeOnibus.Dados(prefixo, placa, tipo, modelo, carroceria, ano, lugares, kmAtual,
					arCondicionado, acessibilidade);
		}

		ServicoDeOnibus.Crlv crlv() {
			return new ServicoDeOnibus.Crlv(renavam, chassi);
		}

	}

	/** Uma linha do passo Documentos, como a tela mostrava e o que foi digitado (validade aaaa-mm-dd). */
	record LinhaDoPainel(UUID tipoId, UUID documentoAtual, Integer versao, String validade) {
	}

	record Valor(String valor) {
	}

	record Edicao(int versao, String prefixo, String placa, String tipo, String modelo, String carroceria, Integer ano,
			Integer lugares, Integer kmAtual, Boolean arCondicionado, Boolean acessibilidade) {

		ServicoDeOnibus.Dados dados() {
			return new ServicoDeOnibus.Dados(prefixo, placa, tipo, modelo, carroceria, ano, lugares, kmAtual,
					arCondicionado, acessibilidade);
		}

	}

	record Desativacao(String motivo) {
	}

	record ResultadoDaEdicao(int mudancas, Onibus onibus) {
	}

	/**
	 * @param autorAdminDoSistema feita por um admin do sistema; a tela não exibe (P-2 da 007)
	 * @param detalhe nas entradas de documento, o nome do tipo ({@code documento}), demanda 011a
	 */
	record EntradaDoHistorico(Instant ocorridoEm, String autorNome, boolean autorAdminDoSistema, String operacao,
			List<HistoricoDeRegistros.Alteracao> alteracoes, String motivo, Map<String, String> detalhe) {
	}

	record PaginaDoHistorico(List<EntradaDoHistorico> itens, int pagina, long total, boolean temMais) {
	}

	/** A faixa de atenção da empresa, o "30" de "Vence em até 30 dias" (037a, RN-8 e RN-19). */
	static final String CABECALHO_DA_FAIXA = "X-Faixa-Atencao-Dias";

	private final ServicoDeOnibus servico;
	private final DocumentosDosDonos documentos;
	private final SituacaoDaLista lista;
	private final ResumoDaFicha resumoDaFicha;
	private final FotosDoOnibus fotos;

	OnibusController(ServicoDeOnibus servico, DocumentosDosDonos documentos, SituacaoDaLista lista,
			ResumoDaFicha resumoDaFicha, FotosDoOnibus fotos) {
		this.servico = servico;
		this.documentos = documentos;
		this.lista = lista;
		this.resumoDaFicha = resumoDaFicha;
		this.fotos = fotos;
	}

	/**
	 * A frota com os campos de leitura da 037a. A manutenção não vê linhas, contratos nem viagens
	 * (014b RN-3; 037a RN-18): para ela, nada de linha padrão nem dos dados da viagem.
	 */
	@GetMapping
	ResponseEntity<List<Onibus>> listar() {
		List<Veiculo> frota = servico.listar();
		SituacaoDaLista.Calculo c = lista.calcular(frota, veLinhas());
		List<Onibus> corpo = frota.stream().map(v -> daLista(v, c)).toList();
		return ResponseEntity.ok().header(CABECALHO_DA_FAIXA, String.valueOf(c.atencaoDias())).body(corpo);
	}

	@GetMapping("/{id}")
	Onibus ficha(@PathVariable UUID id) {
		return comSituacao(servico.buscar(id));
	}

	/**
	 * A aba Viagens da ficha (037b, RN-10): as últimas e as próximas. Só quem vê viagens (018a, RN-6); de
	 * outra empresa, o ônibus não existe (404).
	 */
	@GetMapping("/{id}/viagens")
	@PreAuthorize(Pode.ACESSAR_VIAGENS)
	ResumoDaFicha.ViagensDoOnibus viagens(@PathVariable UUID id) {
		return resumoDaFicha.viagens(servico.buscar(id).getId());
	}

	/** Linhas do passo Documentos do painel "Novo ônibus" (011c): os tipos ativos, sem documento. */
	@GetMapping("/tipos-de-documento")
	@PreAuthorize(SO_ADMINISTRADOR)
	List<DocumentosDosDonos.Linha> tiposDeDocumento() {
		return documentos.modelo(DonoTipo.VEICULO);
	}

	/** {@code campo}: {@code renavam} ou {@code chassi}. Cada chamada é uma leitura nova (011c, RN-4). */
	@PostMapping("/{id}/mostrar/{campo}")
	@PreAuthorize(Pode.ACESSAR_ONIBUS + " and " + Pode.MOSTRAR_DADOS_SENSIVEIS)
	ResponseEntity<Valor> mostrar(@PathVariable UUID id, @PathVariable String campo) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new Valor(servico.mostrar(id, campo)));
	}

	/** Painel "Novo ônibus" com o passo Documentos (011c): tudo é gravado junto, ou nada. */
	@PostMapping(path = "/cadastro", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	@ResponseStatus(HttpStatus.CREATED)
	@PreAuthorize(SO_ADMINISTRADOR)
	Onibus cadastrarComDocumentos(@RequestPart("dados") Painel painel, MultipartHttpServletRequest envio) {
		return comSituacao(servico.cadastrar(painel.dados(), painel.crlv(), linhas(painel, envio)));
	}

	/** Painel "Editar" com o passo Documentos (011c): tudo é gravado junto, ou nada. */
	@PostMapping(path = "/{id}/cadastro", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	@PreAuthorize(SO_ADMINISTRADOR)
	ResultadoDaEdicao editarComDocumentos(@PathVariable UUID id, @RequestPart("dados") Painel painel,
			MultipartHttpServletRequest envio) {
		int mudancas = servico.editar(id, painel.versao() == null ? -1 : painel.versao(), painel.dados(),
				painel.crlv(), linhas(painel, envio), fotos(painel, envio));
		return new ResultadoDaEdicao(mudancas, comSituacao(servico.buscar(id)));
	}

	/**
	 * A foto do ônibus (054, RN-6 e RN-8): só da empresa da sessão e de quem vê o ônibus; de outra empresa, 404. O
	 * endereço tem o id da foto, que muda quando ela muda: cache privado e longo.
	 */
	@GetMapping("/{id}/fotos/{foto}")
	ResponseEntity<byte[]> foto(@PathVariable UUID id, @PathVariable UUID foto) {
		servico.buscar(id);
		FotosDoOnibus.Arquivo arquivo;
		try {
			arquivo = fotos.abrir(id, foto).orElseThrow(ProblemaDaFrota::naoEncontrado);
		}
		catch (FotosDoOnibus.Indisponivel foraDoAr) {
			throw ProblemaDaFrota.indisponivel("Não foi possível abrir a foto agora. Tente de novo em alguns minutos.");
		}
		return ResponseEntity.ok()
			.contentType(MediaType.parseMediaType(arquivo.tipo()))
			.cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePrivate())
			.header("X-Content-Type-Options", "nosniff")
			.body(arquivo.conteudo());
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	@PreAuthorize(SO_ADMINISTRADOR)
	Onibus cadastrar(@RequestBody ServicoDeOnibus.Dados dados) {
		return comSituacao(servico.cadastrar(dados));
	}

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
			.map(e -> new EntradaDoHistorico(e.ocorridoEm(), e.autorNome(), e.autorAdminDoSistema(),
					e.operacao().codigo(), e.alteracoes(), e.motivo(), e.detalhe()))
			.toList();
		return new PaginaDoHistorico(itens, p.pagina(), p.total(), (long) (p.pagina() + 1) * p.tamanho() < p.total());
	}

	/**
	 * A ficha com a situação do dia e os campos da lista, calculados pelo mesmo lugar da lista
	 * ({@link SituacaoDaLista}), e os da ficha (037b, RN-13). A manutenção não vê linha, cliente nem
	 * exigências (014b RN-3; 037b RN-13).
	 */
	private Onibus comSituacao(Veiculo v) {
		boolean veLinhas = veLinhas();
		SituacaoDaLista.Calculo c = lista.calcular(List.of(v), veLinhas);
		Onibus daLista = daLista(v, c);
		return Onibus.daFicha(daLista, v,
				resumoDaFicha.calcular(v, daLista.linhaPadrao(), veLinhas).comFotos(fotos.lerAtuais(v.getId())));
	}

	private static Onibus daLista(Veiculo v, SituacaoDaLista.Calculo c) {
		return Onibus.daLista(v, c.situacoes().get(v.getId()), c.naOficina().get(v.getId()),
				v.isAtivo() ? c.proximas().get(v.getId()) : null, c.naoRodam().get(v.getId()),
				c.extras().get(v.getId()));
	}

	/** Quem não vê viagens (a manutenção) não vê linhas, contratos nem viagens (014b RN-3; 037a RN-18; 050a). */
	private static boolean veLinhas() {
		return UsuarioLogado.atualPode(Permissao.ACESSAR_VIAGENS);
	}

	/**
	 * As fotos do passo Fotos (054, RN-2 e RN-4): o arquivo de cada posição na parte {@code foto.<posição>} e as
	 * posições a excluir em {@code fotosExcluidas}.
	 */
	static FotosDoOnibus.Pedido fotos(Painel painel, MultipartHttpServletRequest envio) {
		List<FotosDoOnibus.FotoEnviada> enviadas = new ArrayList<>();
		for (String posicao : FotosDoOnibus.POSICOES) {
			MultipartFile arquivo = envio.getFile("foto." + posicao);
			if (arquivo != null && !arquivo.isEmpty()) {
				try {
					enviadas.add(new FotosDoOnibus.FotoEnviada(posicao, arquivo.getBytes()));
				}
				catch (IOException erro) {
					throw new UncheckedIOException(erro);
				}
			}
		}
		Set<String> excluidas = painel.fotosExcluidas() == null ? Set.of()
				: painel.fotosExcluidas().stream().filter(FotosDoOnibus.POSICOES::contains).collect(Collectors.toSet());
		return new FotosDoOnibus.Pedido(enviadas, excluidas);
	}

	/** Junta cada linha ao arquivo enviado na parte {@code arquivo.<tipoId>}, se houver. */
	static List<DocumentosDosDonos.LinhaDoCadastro> linhas(Painel painel, MultipartHttpServletRequest envio) {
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
