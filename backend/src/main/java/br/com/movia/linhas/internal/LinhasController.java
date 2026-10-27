package br.com.movia.linhas.internal;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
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
import org.springframework.web.server.ResponseStatusException;

import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.linhas.LinhasDaEmpresa;

/**
 * Linhas e pontos (demanda 014b), para os mesmos perfis de Clientes e contratos (RN-3). Criar, editar,
 * mexer nos pontos, turnos e horários, desativar e reativar (014d) ficam com administrador, diretor e
 * tráfego (RN-19); o serviço confere o perfil de novo.
 */
@RestController
@RequestMapping("/api/linhas")
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO', 'TRAFEGO')")
class LinhasController {

	private static final String QUEM_ALTERA = "hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'TRAFEGO')";

	private final LinhasDaEmpresa linhas;
	private final EdicaoDeLinhas edicao;

	LinhasController(LinhasDaEmpresa linhas, EdicaoDeLinhas edicao) {
		this.linhas = linhas;
		this.edicao = edicao;
	}

	/** Com {@code contrato}, só as linhas dele (aba Linhas e pontos da ficha do contrato). */
	@GetMapping
	List<LinhasDaEmpresa.Resumo> listar(@RequestParam(required = false) UUID contrato) {
		return linhas.listar(contrato);
	}

	@GetMapping("/{id}")
	LinhasDaEmpresa.Linha ficha(@PathVariable UUID id) {
		return linhas.buscar(id)
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Linha não encontrada."));
	}

	/** Os contratos, ônibus e motoristas que os painéis oferecem (RN-1 e RN-9). */
	@GetMapping("/opcoes")
	@PreAuthorize(QUEM_ALTERA)
	EdicaoDeLinhas.Opcoes opcoes() {
		return edicao.opcoes();
	}

	@PostMapping
	@PreAuthorize(QUEM_ALTERA)
	@ResponseStatus(HttpStatus.CREATED)
	EdicaoDeLinhas.Gravada criar(@RequestBody(required = false) EdicaoDeLinhas.DadosDaLinha dados) {
		return edicao.criar(dados);
	}

	@PutMapping("/{id}")
	@PreAuthorize(QUEM_ALTERA)
	EdicaoDeLinhas.Gravada editar(@PathVariable UUID id,
			@RequestBody(required = false) EdicaoDeLinhas.DadosDaLinha dados) {
		return edicao.editar(id, dados);
	}

	/** A lista inteira dos pontos, na ordem nova, tudo ou nada (RN-4). */
	@PutMapping("/{id}/pontos")
	@PreAuthorize(QUEM_ALTERA)
	EdicaoDeLinhas.Gravada pontos(@PathVariable UUID id, @RequestBody(required = false) EdicaoDeLinhas.Pontos pontos) {
		return edicao.salvarPontos(id, pontos);
	}

	/** Inclui o turno na linha ou muda a escala padrão e os horários dele (RN-8 a RN-11). */
	@PutMapping("/{id}/turnos/{turno}")
	@PreAuthorize(QUEM_ALTERA)
	EdicaoDeLinhas.Gravada turno(@PathVariable UUID id, @PathVariable UUID turno,
			@RequestBody(required = false) EdicaoDeLinhas.TurnoEditado editado) {
		return edicao.salvarTurno(id, turno, editado);
	}

	record PedidoComVersao(Integer versao) {
	}

	@PostMapping("/{id}/turnos/{turno}/remover")
	@PreAuthorize(QUEM_ALTERA)
	EdicaoDeLinhas.Gravada removerTurno(@PathVariable UUID id, @PathVariable UUID turno,
			@RequestBody(required = false) PedidoComVersao pedido) {
		return edicao.removerTurno(id, turno, pedido == null ? null : pedido.versao());
	}

	record Marcadas(int marcadas) {
	}

	/** Quantas viagens marcadas a linha tem depois da data da última viagem (confirmação, RN-14). */
	@GetMapping("/{id}/programadas-depois")
	@PreAuthorize(QUEM_ALTERA)
	Marcadas marcadasDepois(@PathVariable UUID id,
			@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate dia) {
		return new Marcadas(edicao.marcadasDepois(id, dia));
	}

	@PostMapping("/{id}/desativar")
	@PreAuthorize(QUEM_ALTERA)
	EdicaoDeLinhas.Gravada desativar(@PathVariable UUID id,
			@RequestBody(required = false) EdicaoDeLinhas.Desativacao desativacao) {
		return edicao.desativar(id, desativacao);
	}

	@PostMapping("/{id}/reativar")
	@PreAuthorize(QUEM_ALTERA)
	EdicaoDeLinhas.Gravada reativar(@PathVariable UUID id, @RequestBody(required = false) PedidoComVersao pedido) {
		return edicao.reativar(id, pedido == null ? null : pedido.versao());
	}

	record EntradaDoHistorico(Instant ocorridoEm, String autorNome, String operacao,
			List<HistoricoDeRegistros.Alteracao> alteracoes, String motivo, Map<String, String> detalhe) {
	}

	record PaginaDoHistorico(List<EntradaDoHistorico> itens, int pagina, long total, boolean temMais) {
	}

	/** Do mais recente para o mais antigo, no componente do histórico de Ônibus e Motoristas (RN-18). */
	@GetMapping("/{id}/historico")
	PaginaDoHistorico historico(@PathVariable UUID id, @RequestParam(defaultValue = "0") int pagina,
			@RequestParam(defaultValue = "10") int tamanho) {
		HistoricoDeRegistros.Pagina p = edicao.historico(id, Math.max(pagina, 0), Math.clamp(tamanho, 1, 50));
		List<EntradaDoHistorico> itens = p.itens()
			.stream()
			.map(e -> new EntradaDoHistorico(e.ocorridoEm(), e.autorNome(), e.operacao().codigo(), e.alteracoes(),
					e.motivo(), e.detalhe()))
			.toList();
		return new PaginaDoHistorico(itens, p.pagina(), p.total(), (long) (p.pagina() + 1) * p.tamanho() < p.total());
	}

}
