import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom, forkJoin } from 'rxjs';

import { SemPermissao } from '../casca/sem-permissao';
import { AvisosService } from '../compartilhado/avisos';
import { Relogio } from '../compartilhado/relogio';
import { hojeEmSaoPaulo } from '../documentos/aba-documentos';
import { LinhasService, ResumoDaLinha } from '../linhas/linha';
import { SessaoService } from '../nucleo/sessao';
import { PassageirosDoContrato } from '../passageiros/passageiros-do-contrato';
import { AcoesDosContratos } from './acoes-dos-contratos';
import {
  Cliente,
  Contrato,
  ContratosService,
  EntradaDoHistorico,
  NOME_DO_TIPO,
  ROTULO_DO_MODELO,
  ResumoDoContrato,
  dataBr,
  diasAte,
  linhasDaCobranca,
  linhasDaEntrada,
  maiuscula,
  podeAlterarContratos,
  podeVerContratos,
  situacaoNaTela,
  terminaNoDiaSeguinte,
} from './contrato';

type Aba = 'resumo' | 'turnos' | 'linhas' | 'passageiros' | 'medicoes' | 'documentos' | 'historico';

/**
 * As abas do A5; as que ainda não têm dados aparecem "Em breve" (014a; linhas na 014b; passageiros na 022;
 * histórico na 014c, só para quem pode alterar, RN-20).
 */
const ABAS: { chave: Aba; rotulo: string; emBreve: boolean }[] = [
  { chave: 'resumo', rotulo: 'Resumo', emBreve: false },
  { chave: 'turnos', rotulo: 'Turnos e dias', emBreve: false },
  { chave: 'linhas', rotulo: 'Linhas e pontos', emBreve: false },
  { chave: 'passageiros', rotulo: 'Passageiros', emBreve: false },
  { chave: 'medicoes', rotulo: 'Medições', emBreve: true },
  { chave: 'documentos', rotulo: 'Documentos', emBreve: true },
  { chave: 'historico', rotulo: 'Histórico', emBreve: false },
];

/**
 * Ficha do contrato (demandas 014a e 014c; PROMPT-DESIGN A5): cliente, cobrança, reajuste, exigências,
 * turnos e o histórico. Cada aba tem endereço próprio ({@code ?aba=turnos}). O tráfego não vê os valores
 * financeiros (a API não os manda, RN-3) nem o histórico; quem pode alterar edita, encerra e cancela o
 * encerramento.
 */
@Component({
  selector: 'mv-ficha-do-contrato',
  imports: [SemPermissao, PassageirosDoContrato],
  templateUrl: './ficha-do-contrato.html',
  styleUrls: ['../frota/ficha-do-onibus.scss', './contratos.scss', '../linhas/linhas.scss'],
})
export class FichaDoContrato implements OnInit {
  /** Vem da rota (withComponentInputBinding). */
  readonly id = input.required<string>();
  readonly aba = input<string | undefined>();

  private readonly servico = inject(ContratosService);
  private readonly servicoDeLinhas = inject(LinhasService);
  private readonly acoes = inject(AcoesDosContratos);
  private readonly avisos = inject(AvisosService);
  private readonly router = inject(Router);
  private readonly sessaoService = inject(SessaoService);
  private readonly hoje = hojeEmSaoPaulo(inject(Relogio).agora());

  protected readonly permitido = computed(() =>
    podeVerContratos(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly podeAlterar = computed(() =>
    podeAlterarContratos(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'nao-encontrado' | 'erro'>(
    'carregando',
  );
  protected readonly contrato = signal<Contrato | null>(null);
  /** Linhas do contrato (014b); null enquanto carrega. A falha não derruba a ficha. */
  protected readonly linhas = signal<ResumoDaLinha[] | null>(null);
  protected readonly erroNasLinhas = signal(false);
  protected readonly dataBr = dataBr;
  protected readonly linhasDaEntrada = linhasDaEntrada;
  protected readonly terminaNoDiaSeguinte = terminaNoDiaSeguinte;
  protected readonly maiuscula = maiuscula;

  /** Histórico do contrato e do cliente dele, 10 por vez (RN-24). */
  protected readonly historico = signal<EntradaDoHistorico[]>([]);
  protected readonly estadoDoHistorico = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly temMaisHistorico = signal(false);
  private paginaDoHistorico = 0;
  private historicoPedido = false;

  protected readonly abas = computed(() =>
    ABAS.filter((a) => a.chave !== 'historico' || this.podeAlterar()),
  );
  protected readonly abaAtual = computed<Aba>(
    () => this.abas().find((a) => a.chave === this.aba())?.chave ?? 'resumo',
  );
  protected readonly emBreve = computed(
    () => this.abas().find((a) => a.chave === this.abaAtual())!.emBreve,
  );

  protected readonly situacao = computed(() => {
    const c = this.contrato();
    return c ? situacaoNaTela(c) : null;
  });

  /** "Cancelar encerramento" só enquanto a data não passou (RN-16). */
  protected readonly podeCancelarEncerramento = computed(() => {
    const c = this.contrato();
    return !!c?.encerramento && this.hoje <= c.encerramento;
  });

  protected readonly podeEncerrar = computed(() => {
    const c = this.contrato();
    return !!c && !c.encerramento && c.situacao !== 'ENCERRADO';
  });

  protected readonly temContato = computed(() => {
    const c = this.contrato()?.cliente;
    return !!(c?.contatoNome || c?.contatoTelefone || c?.contatoEmail);
  });

  protected readonly resumo = computed(() => {
    const c = this.contrato();
    if (!c) {
      return null;
    }
    const proximo = c.reajuste?.proximo ?? null;
    const dias = proximo ? diasAte(proximo, this.hoje) : null;
    const tipos = c.exigencias.tiposAceitos;
    return {
      cobranca: c.cobranca
        ? { modelo: ROTULO_DO_MODELO[c.cobranca.modelo], linhas: linhasDaCobranca(c.cobranca) }
        : null,
      reajuste:
        c.reajuste && proximo
          ? `${c.reajuste.indice} em ${dataBr(proximo)} (${
              dias === 0
                ? 'hoje'
                : dias === 1
                  ? 'amanhã'
                  : dias! > 0
                    ? `em ${dias} dias`
                    : `há ${-dias!} dias`
            })`
          : null,
      exigencias: [
        c.exigencias.idadeMaximaVeiculoAnos != null
          ? `Veículos com até ${c.exigencias.idadeMaximaVeiculoAnos} anos`
          : null,
        tipos && tipos.length > 0
          ? `Tipos aceitos: ${tiposPorExtenso(tipos.map((t) => NOME_DO_TIPO[t]))}`
          : c.exigencias.tipoVeiculo
            ? `Tipo: ${c.exigencias.tipoVeiculo}`
            : null,
        c.exigencias.arCondicionado ? 'Com ar-condicionado' : null,
        ...c.exigencias.outras,
      ].filter((e): e is string => !!e),
    };
  });

  ngOnInit(): void {
    if (this.permitido()) {
      this.carregar();
    }
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.buscar(this.id()).subscribe({
      next: (c) => {
        this.contrato.set(c);
        this.estado.set('pronto');
        this.carregarLinhas();
        if (this.abaAtual() === 'historico') {
          this.recarregarHistorico();
        }
      },
      error: (e: HttpErrorResponse) =>
        this.estado.set(e.status === 404 ? 'nao-encontrado' : 'erro'),
    });
  }

  /** Depois de uma ação: a ficha e, se já foi aberto, o histórico. */
  private recarregar(): void {
    this.servico.buscar(this.id()).subscribe({
      next: (c) => {
        this.contrato.set(c);
        if (this.historicoPedido) {
          this.recarregarHistorico();
        }
      },
      error: () => this.carregar(),
    });
  }

  protected carregarLinhas(): void {
    this.linhas.set(null);
    this.erroNasLinhas.set(false);
    this.servicoDeLinhas.listar(this.id()).subscribe({
      next: (lista) => this.linhas.set(lista),
      error: () => this.erroNasLinhas.set(true),
    });
  }

  protected recarregarHistorico(): void {
    this.historicoPedido = true;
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
    this.servico.historico(this.id(), this.paginaDoHistorico).subscribe({
      next: (p) => {
        this.historico.set([...this.historico(), ...p.itens]);
        this.temMaisHistorico.set(p.temMais);
        this.estadoDoHistorico.set('pronto');
      },
      error: () => this.estadoDoHistorico.set('erro'),
    });
  }

  protected dataEHora(instante: string): string {
    const d = new Date(instante);
    const data = new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(d);
    const hora = new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
    return `${data} ${hora}`;
  }

  protected abrirLinha(linha: ResumoDaLinha): void {
    void this.router.navigate(['/linhas', linha.id]);
  }

  protected irPara(aba: Aba): void {
    if (aba === 'historico' && !this.historicoPedido) {
      this.recarregarHistorico();
    }
    void this.router.navigate(['/clientes', this.id()], {
      queryParams: aba === 'resumo' ? {} : { aba },
    });
  }

  /** Os clientes e os contratos da empresa, para os avisos de repetido nos painéis. */
  private async listas(): Promise<{ clientes: Cliente[]; contratos: ResumoDoContrato[] } | null> {
    try {
      return await firstValueFrom(forkJoin({ clientes: this.servico.clientes(), contratos: this.servico.listar() }));
    } catch {
      this.avisos.mostrar({ texto: 'Não foi possível abrir a edição agora. Verifique sua conexão e tente de novo.' });
      return null;
    }
  }

  protected async editarContrato(): Promise<void> {
    const c = this.contrato();
    const listas = await this.listas();
    if (c && listas && (await this.acoes.editarContrato(c, listas.clientes, listas.contratos))) {
      this.recarregar();
    }
  }

  protected async editarCliente(): Promise<void> {
    const c = this.contrato();
    const listas = await this.listas();
    if (!c || !listas) {
      return;
    }
    const cliente = listas.clientes.find((x) => x.id === c.cliente.id) ?? c.cliente;
    const podeDesativar = !listas.contratos.some(
      (k) => k.clienteId === cliente.id && (k.situacao === 'VIGENTE' || k.situacao === 'A_INICIAR'),
    );
    if (await this.acoes.editarCliente(cliente, listas.clientes, podeDesativar)) {
      this.recarregar();
    }
  }

  protected async encerrar(): Promise<void> {
    const c = this.contrato();
    if (c && (await this.acoes.encerrar(c))) {
      this.recarregar();
    }
  }

  protected async cancelarEncerramento(): Promise<void> {
    const c = this.contrato();
    if (c && (await this.acoes.cancelarEncerramento(c))) {
      this.recarregar();
    }
  }

  protected voltar(): void {
    void this.router.navigate(['/clientes']);
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}

/** ["micro", "van"] vira "micro ou van". */
function tiposPorExtenso(tipos: string[]): string {
  return tipos.length <= 1 ? (tipos[0] ?? '') : `${tipos.slice(0, -1).join(', ')} ou ${tipos.at(-1)}`;
}
