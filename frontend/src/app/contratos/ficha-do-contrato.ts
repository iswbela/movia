import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { Relogio } from '../compartilhado/relogio';
import { hojeEmSaoPaulo } from '../documentos/aba-documentos';
import { LinhasService, ResumoDaLinha } from '../linhas/linha';
import { SessaoService } from '../nucleo/sessao';
import { PassageirosDoContrato } from '../passageiros/passageiros-do-contrato';
import {
  Contrato,
  ContratosService,
  ROTULO_DA_SITUACAO,
  ROTULO_DO_MODELO,
  dataBr,
  diasAte,
  linhasDaCobranca,
  podeVerContratos,
} from './contrato';

type Aba = 'resumo' | 'turnos' | 'linhas' | 'passageiros' | 'medicoes' | 'documentos' | 'historico';

/** As abas do A5; as que ainda não têm dados aparecem "Em breve" (014a; linhas na 014b; passageiros na 022). */
const ABAS: { chave: Aba; rotulo: string; emBreve: boolean }[] = [
  { chave: 'resumo', rotulo: 'Resumo', emBreve: false },
  { chave: 'turnos', rotulo: 'Turnos e dias', emBreve: false },
  { chave: 'linhas', rotulo: 'Linhas e pontos', emBreve: false },
  { chave: 'passageiros', rotulo: 'Passageiros', emBreve: false },
  { chave: 'medicoes', rotulo: 'Medições', emBreve: true },
  { chave: 'documentos', rotulo: 'Documentos', emBreve: true },
  { chave: 'historico', rotulo: 'Histórico', emBreve: true },
];

/**
 * Ficha do contrato, só para ver (demanda 014a; PROMPT-DESIGN A5): cliente, cobrança, reajuste,
 * exigências e turnos. Cada aba tem endereço próprio ({@code ?aba=turnos}). O tráfego não vê os
 * valores financeiros: a API não os manda (RN-3).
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
  private readonly router = inject(Router);
  private readonly sessaoService = inject(SessaoService);
  private readonly hoje = hojeEmSaoPaulo(inject(Relogio).agora());

  protected readonly permitido = computed(() =>
    podeVerContratos(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'nao-encontrado' | 'erro'>(
    'carregando',
  );
  protected readonly contrato = signal<Contrato | null>(null);
  /** Linhas do contrato (014b); null enquanto carrega. A falha não derruba a ficha. */
  protected readonly linhas = signal<ResumoDaLinha[] | null>(null);
  protected readonly erroNasLinhas = signal(false);
  protected readonly abas = ABAS;
  protected readonly rotuloDaSituacao = ROTULO_DA_SITUACAO;
  protected readonly dataBr = dataBr;

  protected readonly abaAtual = computed<Aba>(
    () => ABAS.find((a) => a.chave === this.aba())?.chave ?? 'resumo',
  );
  protected readonly emBreve = computed(
    () => ABAS.find((a) => a.chave === this.abaAtual())!.emBreve,
  );

  protected readonly resumo = computed(() => {
    const c = this.contrato();
    if (!c) {
      return null;
    }
    const proximo = c.reajuste?.proximo ?? null;
    const dias = proximo ? diasAte(proximo, this.hoje) : null;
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
        c.exigencias.tipoVeiculo ? `Tipo: ${c.exigencias.tipoVeiculo}` : null,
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
      },
      error: (e: HttpErrorResponse) =>
        this.estado.set(e.status === 404 ? 'nao-encontrado' : 'erro'),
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

  protected abrirLinha(linha: ResumoDaLinha): void {
    void this.router.navigate(['/cadastros/linhas', linha.id]);
  }

  protected irPara(aba: Aba): void {
    void this.router.navigate(['/cadastros/clientes', this.id()], {
      queryParams: aba === 'resumo' ? {} : { aba },
    });
  }

  protected voltar(): void {
    void this.router.navigate(['/cadastros/clientes']);
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}
