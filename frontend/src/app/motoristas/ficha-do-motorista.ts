import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { SessaoService } from '../nucleo/sessao';
import {
  CampoSensivel,
  DadosDaFicha,
  MotoristasService,
  podeMostrarDadosSensiveis,
  podeVerMotoristas,
  textoDaData,
  textoDoCpf,
  textoDoTelefone,
} from './motorista';

interface Revelado {
  valor: string | null;
  carregando: boolean;
  erro: boolean;
}

const OCULTO: Revelado = { valor: null, carregando: false, erro: false };

/**
 * Ficha do motorista (demanda 013a): dados com CPF e CNH mascarados e o "Mostrar", que registra a
 * leitura no servidor. O estado ("pode dirigir") é derivado dos documentos e só aparece quando
 * eles estiverem no sistema (011); até lá, o quadro diz isso. Sem abas nem ações nesta fase.
 */
@Component({
  selector: 'mv-ficha-do-motorista',
  imports: [SemPermissao],
  templateUrl: './ficha-do-motorista.html',
  styleUrl: './ficha-do-motorista.scss',
})
export class FichaDoMotorista implements OnInit {
  private readonly servico = inject(MotoristasService);
  private readonly router = inject(Router);
  private readonly sessaoService = inject(SessaoService);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';

  protected readonly sessao = this.sessaoService.sessao;
  protected readonly permitido = computed(() => podeVerMotoristas(this.sessao()?.perfil?.codigo));
  protected readonly podeMostrar = computed(() =>
    podeMostrarDadosSensiveis(this.sessao()?.perfil?.codigo),
  );

  protected readonly estado = signal<'carregando' | 'pronto' | 'nao-encontrado' | 'erro'>(
    'carregando',
  );
  protected readonly motorista = signal<DadosDaFicha | null>(null);
  protected readonly revelados = signal<Record<CampoSensivel, Revelado>>({
    cpf: OCULTO,
    cnh: OCULTO,
  });

  protected readonly resumo = computed(() => {
    const m = this.motorista();
    if (!m) {
      return null;
    }
    const partes = [`CNH categoria ${m.cnhCategoria}`];
    if (m.admissao) {
      partes.push(`admissão em ${textoDaData(m.admissao)}`);
    }
    return {
      linha: partes.join(' · '),
      telefone: textoDoTelefone(m.telefone),
      admissao: textoDaData(m.admissao),
    };
  });

  protected readonly sensiveis = computed(() => {
    const m = this.motorista();
    if (!m) {
      return [];
    }
    const r = this.revelados();
    return [
      {
        campo: 'cpf' as const,
        rotulo: 'CPF',
        nomeAcessivel: 'CPF',
        texto: r.cpf.valor ? textoDoCpf(r.cpf.valor) : m.cpfMascarado,
        ...r.cpf,
      },
      {
        campo: 'cnh' as const,
        rotulo: 'Número da CNH',
        nomeAcessivel: 'número da CNH',
        texto: r.cnh.valor ?? m.cnhNumeroMascarado,
        ...r.cnh,
      },
    ];
  });

  ngOnInit(): void {
    if (this.permitido()) {
      this.carregar();
    }
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.buscar(this.id).subscribe({
      next: (m) => {
        this.motorista.set(m);
        this.estado.set('pronto');
      },
      error: (e: HttpErrorResponse) =>
        this.estado.set(e.status === 404 ? 'nao-encontrado' : 'erro'),
    });
  }

  /** "Mostrar" pede o valor ao servidor (nova leitura registrada); "Ocultar" só esconde. */
  protected alternar(campo: CampoSensivel): void {
    const atual = this.revelados()[campo];
    if (atual.carregando) {
      return;
    }
    if (atual.valor) {
      this.definir(campo, OCULTO);
      return;
    }
    this.definir(campo, { valor: null, carregando: true, erro: false });
    this.servico.mostrar(this.id, campo).subscribe({
      next: (valor) => this.definir(campo, { valor, carregando: false, erro: false }),
      error: () => this.definir(campo, { valor: null, carregando: false, erro: true }),
    });
  }

  protected voltar(): void {
    void this.router.navigate(['/cadastros/motoristas']);
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }

  private definir(campo: CampoSensivel, revelado: Revelado): void {
    this.revelados.set({ ...this.revelados(), [campo]: revelado });
  }
}
