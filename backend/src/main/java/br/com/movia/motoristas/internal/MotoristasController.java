package br.com.movia.motoristas.internal;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Lista e ficha dos motoristas (demanda 013a). Veem administrador, diretor, administrativo e
 * tráfego; manutenção não (PROMPT-DESIGN §3). CPF e número da CNH completos só saem pelo
 * "mostrar", para quem pode, com a leitura registrada. Os motoristas de uma empresa cabem numa
 * resposta só: busca, filtros e paginação da lista são feitos na tela.
 */
@RestController
@RequestMapping("/api/motoristas")
@PreAuthorize(MotoristasController.VEEM)
class MotoristasController {

	static final String VEEM = "hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO', 'TRAFEGO')";
	static final String MOSTRAM = "hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO')";

	/** Linha da lista: sem CPF nem CNH, nem mascarados (RN-6). */
	record ItemDaLista(UUID id, String nome, String telefone, String cnhCategoria, LocalDate admissao) {

		static ItemDaLista de(Motorista m) {
			return new ItemDaLista(m.getId(), m.getNome(), m.getTelefone(), m.getCnhCategoria(), m.getAdmissao());
		}

	}

	/** Ficha: CPF e CNH só mascarados (RN-5); nenhum campo de estado (RN-23). */
	record Ficha(UUID id, String nome, String cpfMascarado, String telefone, String cnhNumeroMascarado,
			String cnhCategoria, LocalDate admissao) {

		static Ficha de(Motorista m) {
			return new Ficha(m.getId(), m.getNome(), Motorista.mascararCpf(m.getCpf()), m.getTelefone(),
					Motorista.mascararCnh(m.getCnhNumero()), m.getCnhCategoria(), m.getAdmissao());
		}

	}

	record Valor(String valor) {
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

	/** {@code campo}: {@code cpf} ou {@code cnh}. A resposta nunca vai para cache (RN-10). */
	@PostMapping("/{id}/mostrar/{campo}")
	@PreAuthorize(MOSTRAM)
	ResponseEntity<Valor> mostrar(@PathVariable UUID id, @PathVariable String campo) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new Valor(servico.mostrar(id, campo)));
	}

}
