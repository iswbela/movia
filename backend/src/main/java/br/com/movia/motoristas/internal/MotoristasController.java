package br.com.movia.motoristas.internal;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import br.com.movia.auditoria.HistoricoDeRegistros;

/**
 * Cadastro de motoristas (demandas 013a e 013b). Veem administrador, diretor, administrativo e
 * tráfego; manutenção não (PROMPT-DESIGN §3). CPF e número da CNH completos só saem pelo
 * "mostrar", para quem pode, com a leitura registrada. Só o administrador cadastra, edita,
 * desativa e reativa. Os motoristas de uma empresa cabem numa resposta só: busca, filtros e
 * paginação da lista são feitos na tela.
 */
@RestController
@RequestMapping("/api/motoristas")
@PreAuthorize(MotoristasController.VEEM)
class MotoristasController {

	static final String VEEM = "hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO', 'TRAFEGO')";
	static final String MOSTRAM = "hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO')";
	static final String SO_ADMINISTRADOR = "hasRole('ADMINISTRADOR')";

	/** Linha da lista: sem CPF nem CNH, nem mascarados (013a, RN-6). */
	record ItemDaLista(UUID id, String nome, String telefone, String cnhCategoria, LocalDate admissao, boolean ativo,
			Instant desativadoEm, String motivoDesativacao) {

		static ItemDaLista de(Motorista m) {
			return new ItemDaLista(m.getId(), m.getNome(), m.getTelefone(), m.getCnhCategoria(), m.getAdmissao(),
					m.isAtivo(), m.getDesativadoEm(), ServicoDeMotoristas.rotuloDoMotivo(m.getMotivoDesativacao()));
		}

	}

	/** Ficha: CPF e CNH só mascarados (013a, RN-5); nenhum campo de estado derivado (RN-23). */
	record Ficha(UUID id, String nome, String cpfMascarado, String telefone, String cnhNumeroMascarado,
			String cnhCategoria, LocalDate admissao, boolean ativo, Instant desativadoEm, String motivoDesativacao,
			int versao) {

		static Ficha de(Motorista m) {
			return new Ficha(m.getId(), m.getNome(), Motorista.mascararCpf(m.getCpf()), m.getTelefone(),
					Motorista.mascararCnh(m.getCnhNumero()), m.getCnhCategoria(), m.getAdmissao(), m.isAtivo(),
					m.getDesativadoEm(), ServicoDeMotoristas.rotuloDoMotivo(m.getMotivoDesativacao()), m.getVersao());
		}

	}

	record Valor(String valor) {
	}

	record Edicao(int versao, String nome, String cpf, String telefone, String cnhNumero, String cnhCategoria,
			String admissao) {

		ServicoDeMotoristas.Dados dados() {
			return new ServicoDeMotoristas.Dados(nome, cpf, telefone, cnhNumero, cnhCategoria, admissao);
		}

	}

	record Desativacao(String motivo) {
	}

	record ResultadoDaEdicao(int mudancas, Ficha motorista) {
	}

	record EntradaDoHistorico(Instant ocorridoEm, String autorNome, String operacao,
			List<HistoricoDeRegistros.Alteracao> alteracoes, String motivo) {
	}

	record PaginaDoHistorico(List<EntradaDoHistorico> itens, int pagina, long total, boolean temMais) {
	}

	private final ServicoDeMotoristas servico;

	MotoristasController(ServicoDeMotoristas servico) {
		this.servico = servico;
	}

	@GetMapping
	List<ItemDaLista> listar() {
		return servico.listar().stream().map(ItemDaLista::de).toList();
	}

	@GetMapping("/{id}")
	Ficha ficha(@PathVariable UUID id) {
		return Ficha.de(servico.buscar(id));
	}

	/** {@code campo}: {@code cpf} ou {@code cnh}. A resposta nunca vai para cache (013a, RN-10). */
	@PostMapping("/{id}/mostrar/{campo}")
	@PreAuthorize(MOSTRAM)
	ResponseEntity<Valor> mostrar(@PathVariable UUID id, @PathVariable String campo) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new Valor(servico.mostrar(id, campo)));
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	@PreAuthorize(SO_ADMINISTRADOR)
	Ficha cadastrar(@RequestBody ServicoDeMotoristas.Dados dados) {
		return Ficha.de(servico.cadastrar(dados));
	}

	/** CPF e CNH ausentes (nulos) mantêm os atuais: o formulário nunca recebe os valores completos. */
	@PutMapping("/{id}")
	@PreAuthorize(SO_ADMINISTRADOR)
	ResultadoDaEdicao editar(@PathVariable UUID id, @RequestBody Edicao edicao) {
		int mudancas = servico.editar(id, edicao.versao(), edicao.dados());
		return new ResultadoDaEdicao(mudancas, Ficha.de(servico.buscar(id)));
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
					e.motivo()))
			.toList();
		return new PaginaDoHistorico(itens, p.pagina(), p.total(), (long) (p.pagina() + 1) * p.tamanho() < p.total());
	}

}
