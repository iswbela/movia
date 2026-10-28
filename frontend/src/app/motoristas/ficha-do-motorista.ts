import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { AbaDocumentos } from '../documentos/aba-documentos';
import {
  AbaDeDocumentos,
  DocumentosService,
  donoMotorista,
  pendentes,
  quadroDoMotorista,
} from '../documentos/documento';
import { data } from '../frota/onibus';
import { SessaoService } from '../nucleo/sessao';
import { AvisarUmProblema } from '../pendencias/avisar-um-problema';
import { podeAvisar } from '../pendencias/pendencia';
import { AbaAusencias } from './aba-ausencias';
import { AcoesDoMotorista } from './acoes-do-motorista';
import { podeAlterarAusencias } from './ausencia';
import {
  CampoSensivel,
  DadosDaFicha,
  ehMotorista,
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
 * Ficha do operador (demandas 013a, 013b e 051a, com o cargo no alto): dados com CPF e CNH mascarados e o "Mostrar", que
 * registra a leitura no servidor; situação, ações conforme o perfil e o "Histórico de alterações"
 * (as leituras ficam gravadas, mas não aparecem na ficha). A 011b traz as abas Resumo e Documentos
 * (cada uma com endereço próprio, `?aba=documentos`) e o estado "Pode dirigir" / "Não pode dirigir",
 * calculado pelos documentos.
 */
@Component({
  selector: 'mv-ficha-do-motorista',
  imports: [SemPermissao, CdkMenuTrigger, CdkMenu, CdkMenuItem, AbaDocumentos, AbaAusencias],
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
  private readonly documentos = inject(DocumentosService);
  /** Parâmetro `aba` do endereço (011b, RN-5). */
  readonly aba = input<string | undefined>();

  protected readonly sessao = this.sessaoService.sessao;
  protected readonly permitido = computed(() => podeVerMotoristas(this.sessao()?.permissoes));
  /** Editar, "⋯" e os documentos: quem tem `editar_operadores` (050a; antes, só o administrador). */
  protected readonly podeAdministrar = computed(() => this.sessaoService.pode('editar_operadores'));
  private readonly avisarUmProblema = inject(AvisarUmProblema);
  /** "Reportar um problema" (016b, RN-18; 058): quem reporta e vê operadores (050a; antes, fora da manutenção). */
  protected readonly podeAvisar = computed(
    () =>
      podeAvisar(this.sessaoService.sessao()?.permissoes) &&
      this.sessaoService.pode('acessar_operadores'),
  );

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

  protected readonly abaDeDocumentos = signal<AbaDeDocumentos | null>(null);
  protected readonly estadoDosDocumentos = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly abaAtual = computed(() =>
    this.aba() === 'documentos' || this.aba() === 'ausencias' ? this.aba()! : 'resumo',
  );
  /** Registrar, editar e cancelar ausências (034, RN-15): administrador, diretor e tráfego. */
  protected readonly podeAlterarAusencias = computed(() =>
    podeAlterarAusencias(this.sessaoService.sessao()?.permissoes),
  );
  protected readonly donoDosDocumentos = computed(() => {
    const m = this.motorista();
    return m ? donoMotorista(m.id, m.nome) : null;
  });

  /** Documentos fora de "em dia"; vermelho se algum venceu, sem selo quando é zero. */
  protected readonly selo = computed(() => {
    const a = this.abaDeDocumentos();
    return a ? pendentes(a.linhas) : { quantidade: 0, vencido: false };
  });

  /** A situação vem da aba quando ela já carregou, para o selo e o quadro concordarem. */
  private readonly situacaoDocumental = computed(
    () => this.abaDeDocumentos()?.situacao ?? this.motorista()?.situacaoDocumental ?? null,
  );
  /** O operador tem o cargo Motorista: só então há "pode dirigir" e aviso de problema (051b, RN-3). */
  protected readonly dirige = computed(() => {
    const m = this.motorista();
    return !!m && ehMotorista(m);
  });
  protected readonly naoPodeDirigir = computed(
    () =>
      this.dirige() && !!this.motorista()?.ativo && !!this.situacaoDocumental()?.indisponivel,
  );
  protected readonly iconeDoQuadro = { parado: '■', aviso: '!', neutro: '✓', desativado: '–' };

  protected readonly revelados = signal<Record<CampoSensivel, Revelado>>({
    cpf: OCULTO,
    cnh: OCULTO,
  });

  protected readonly resumo = computed(() => {
    const m = this.motorista();
    if (!m) {
      return null;
    }
    const partes = m.cnhCategoria ? [`CNH categoria ${m.cnhCategoria}`] : [];
    if (m.admissao) {
      partes.push(`admissão em ${textoDaData(m.admissao)}`);
    }
    return {
      quadro: !m.ativo
        ? {
            tom: 'desativado' as const,
            texto: `Desativado em ${m.desativadoEm ? data(m.desativadoEm) : '—'} — ${(m.motivoDesativacao ?? '').toLowerCase()}. Não entra na escala; a ficha e o histórico continuam aqui.`,
          }
        : ehMotorista(m)
          ? quadroDoMotorista(this.situacaoDocumental() ?? m.situacaoDocumental)
          : null,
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
    const sensiveis = [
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
        texto: r.cnh.valor ?? m.cnhNumeroMascarado ?? '',
        ...r.cnh,
      },
    ];
    // Sem CNH (cargo que não é Motorista, 051a RN-6), não há o que mostrar.
    return m.cnhNumeroMascarado ? sensiveis : sensiveis.filter((c) => c.campo !== 'cnh');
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
        this.carregarDocumentos();
      },
      error: (e: HttpErrorResponse) =>
        this.estado.set(e.status === 404 ? 'nao-encontrado' : 'erro'),
    });
  }

  protected carregarDocumentos(): void {
    const dono = this.donoDosDocumentos();
    if (!dono) {
      return;
    }
    if (!this.abaDeDocumentos()) {
      this.estadoDosDocumentos.set('carregando');
    }
    this.documentos.listar(dono).subscribe({
      next: (a) => {
        this.abaDeDocumentos.set(a);
        this.estadoDosDocumentos.set('pronto');
      },
      error: () => this.estadoDosDocumentos.set('erro'),
    });
  }

  protected irPara(aba: 'resumo' | 'documentos' | 'ausencias'): void {
    void this.router.navigate(['/operadores', this.id], {
      queryParams: aba === 'resumo' ? {} : { aba },
    });
  }

  /** Depois de informar ou renovar: ficha, histórico e documentos de novo (011b, RN-6). */
  protected aoRegistrar(): void {
    this.carregar();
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

  /** "Reportar um problema" (058) com o motorista já escolhido (016b, RN-6 e RN-18). */
  protected async avisar(): Promise<void> {
    const m = this.motorista();
    if (m) {
      await this.avisarUmProblema.abrir({ tipo: 'motorista', id: m.id, rotulo: m.nome });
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
    void this.router.navigate(['/operadores']);
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }

  private definir(campo: CampoSensivel, revelado: Revelado): void {
    this.revelados.set({ ...this.revelados(), [campo]: revelado });
  }
}
