import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { data } from '../frota/onibus';
import { SessaoService } from '../nucleo/sessao';
import { AcoesDoMotorista } from './acoes-do-motorista';
import {
  CampoSensivel,
  DadosDaFicha,
  EntradaDoHistorico,
  MotoristasService,
  linhasDaEntrada,
  podeVerMotoristas,
  textoDaData,
  textoDoCpf,
  textoDoTelefone,
  quemEQuando,
} from './motorista';

interface Revelado {
  valor: string | null;
  carregando: boolean;
  erro: boolean;
}

const OCULTO: Revelado = { valor: null, carregando: false, erro: false };

/**
 * Ficha do motorista (demandas 013a e 013b): dados com CPF e CNH mascarados e o "Mostrar", que
 * registra a leitura no servidor; situação, ações conforme o perfil e o "Histórico de alterações"
 * (as leituras ficam gravadas, mas não aparecem na ficha). O estado ("pode dirigir") é derivado dos documentos e só aparece quando eles
 * estiverem no sistema (011); até lá, o quadro diz isso. Sem abas nesta fase.
 */
@Component({
  selector: 'mv-ficha-do-motorista',
  imports: [SemPermissao, CdkMenuTrigger, CdkMenu, CdkMenuItem],
  templateUrl: './ficha-do-motorista.html',
  // Mesmos estilos da ficha do ônibus, mais os desta tela.
  styleUrls: ['../frota/ficha-do-onibus.scss', './ficha-do-motorista.scss'],
})
export class FichaDoMotorista implements OnInit {
  private readonly servico = inject(MotoristasService);
  private readonly router = inject(Router);
  private readonly sessaoService = inject(SessaoService);
  private readonly acoes = inject(AcoesDoMotorista);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';

  protected readonly sessao = this.sessaoService.sessao;
  protected readonly permitido = computed(() => podeVerMotoristas(this.sessao()?.perfil?.codigo));
  protected readonly podeAdministrar = this.sessaoService.podeAdministrar;

  protected readonly estado = signal<'carregando' | 'pronto' | 'nao-encontrado' | 'erro'>(
    'carregando',
  );
  protected readonly motorista = signal<DadosDaFicha | null>(null);
  protected readonly historico = signal<EntradaDoHistorico[]>([]);
  protected readonly estadoDoHistorico = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly temMaisHistorico = signal(false);
  private paginaDoHistorico = 0;
  protected readonly quemEQuando = quemEQuando;
  protected readonly linhasDaEntrada = linhasDaEntrada;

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
      situacao: m.ativo
        ? 'Se o motorista pode dirigir ou não pode ser escalado vai aparecer aqui quando a CNH, o curso de transporte coletivo e o exame toxicológico estiverem no sistema, com as validades.'
        : `Desativado em ${m.desativadoEm ? data(m.desativadoEm) : '—'} — ${(m.motivoDesativacao ?? '').toLowerCase()}. Não entra na escala; a ficha e o histórico continuam aqui.`,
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
    if (!this.motorista()) {
      this.estado.set('carregando');
    }
    this.servico.buscar(this.id).subscribe({
      next: (m) => {
        this.motorista.set(m);
        // Depois de editar, o valor mostrado pode não ser mais o atual: volta à máscara.
        this.revelados.set({ cpf: OCULTO, cnh: OCULTO });
        this.estado.set('pronto');
        this.recarregarHistorico();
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

  protected recarregarHistorico(): void {
    this.paginaDoHistorico = 0;
    this.historico.set([]);
    this.carregarHistorico();
  }

  protected verMaisAntigas(): void {
    this.paginaDoHistorico++;
    this.carregarHistorico();
  }

  private carregarHistorico(): void {
    this.estadoDoHistorico.set('carregando');
    this.servico.historico(this.id, this.paginaDoHistorico).subscribe({
      next: (p) => {
        this.historico.set([...this.historico(), ...p.itens]);
        this.temMaisHistorico.set(p.temMais);
        this.estadoDoHistorico.set('pronto');
      },
      error: () => this.estadoDoHistorico.set('erro'),
    });
  }

  protected async editar(): Promise<void> {
    const m = this.motorista();
    if (m && (await this.acoes.editar(m))) {
      this.carregar();
    }
  }

  protected async desativar(): Promise<void> {
    const m = this.motorista();
    if (m && (await this.acoes.desativar(m))) {
      this.carregar();
    }
  }

  protected async reativar(): Promise<void> {
    const m = this.motorista();
    if (m && (await this.acoes.reativar(m))) {
      this.carregar();
    }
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
