import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { nomeDoAnexo, salvarArquivo } from '../compartilhado/arquivos';
import { paginar } from '../compartilhado/lista/lista';
import { Paginacao } from '../compartilhado/lista/paginacao';
import {
  CampoDoSistema,
  ConfiguracaoDaImportacao,
  Conferencia,
  DetalheDaImportacao,
  FALHA_AO_BAIXAR_O_MODELO,
  FALHA_AO_IMPORTAR,
  Importada,
  ImportacaoService,
  Leitura,
  Ligacao,
  ResumoDaImportacao,
  emLista,
  faixasDaConferencia,
  jaCadastrados,
  linhasComErro,
  quando,
  recusaAntesDeEnviar,
} from './importacao';

const POR_PAGINA = 50;
const NAO_ABRE =
  'Não foi possível ler a planilha. Abra no Excel, salve de novo como .xlsx ou CSV e tente outra vez.';

/** O que o modal devolve ao fechar: a importação feita, ou nada (cancelado). */
export interface ResultadoDaImportacao {
  importada: Importada;
}

interface GrupoDeCampos {
  grupo: string;
  campos: CampoDoSistema[];
}

/**
 * Modal "Importar planilha" (demanda 012, design Cadastros-Onibus §C.8 e B4): o arquivo, as colunas e
 * conferir, em sequência, sem a barra de passos e no padrão dos modais do design (037c, RN-14 a RN-17).
 * Fechar antes de importar não grava nada. O arquivo fica só na memória da tela e vai de novo a cada
 * passo; a API lê e confere tudo outra vez ao importar (RN-19).
 */
@Component({
  selector: 'mv-modal-de-importacao',
  imports: [Paginacao],
  templateUrl: './modal-de-importacao.html',
  styleUrl: './modal-de-importacao.scss',
})
export class ModalDeImportacao implements OnInit {
  protected readonly config = inject<ConfiguracaoDaImportacao>(DIALOG_DATA);
  protected readonly dialogo = inject<DialogRef<ResultadoDaImportacao>>(DialogRef);
  private readonly servico = inject(ImportacaoService);
  private readonly router = inject(Router);
  protected readonly textos = this.config.textos;
  protected readonly titulo = this.config.textos.titulo ?? 'Importar planilha';
  protected readonly quando = quando;
  protected readonly jaCadastrados = jaCadastrados;
  protected readonly linhasComErro = linhasComErro;

  protected readonly passo = signal<1 | 2 | 3>(1);
  protected readonly arrastando = signal(false);

  // Passo 1
  private readonly arquivo = signal<File | null>(null);
  protected readonly lendo = signal(false);
  protected readonly erroDoArquivo = signal<string | null>(null);
  protected readonly ultimas = signal<ResumoDaImportacao[]>([]);
  protected readonly estadoDasUltimas = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly aberta = signal<string | null>(null);
  protected readonly detalhe = signal<DetalheDaImportacao | null>(null);
  protected readonly estadoDoDetalhe = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly baixandoOModelo = signal(false);
  protected readonly erroDoModelo = signal<string | null>(null);

  // Passo 2
  protected readonly leitura = signal<Leitura | null>(null);
  protected readonly erroDaLeitura = signal<string | null>(null);
  protected readonly escolhas = signal<(string | null)[]>([]);
  protected readonly padroes = signal<Record<string, string>>({});
  protected readonly avisoDaTroca = signal<string | null>(null);
  protected readonly conferindo = signal(false);
  protected readonly erroDaConferencia = signal<string | null>(null);

  // Passo 3
  protected readonly conferencia = signal<Conferencia | null>(null);
  /** A situação da linha ou `marca:<marca>` (037c, RN-17). */
  protected readonly filtro = signal<string | null>(null);
  protected readonly indiceDaPagina = signal(0);
  protected readonly importando = signal(false);
  protected readonly erroDoImportar = signal<string | null>(null);

  protected readonly grupos = computed<GrupoDeCampos[]>(() => {
    const grupos: GrupoDeCampos[] = [];
    for (const campo of this.leitura()?.campos ?? []) {
      const atual = grupos.find((g) => g.grupo === campo.grupo);
      if (atual) {
        atual.campos.push(campo);
      } else {
        grupos.push({ grupo: campo.grupo, campos: [campo] });
      }
    }
    return grupos;
  });

  /** "Escolha a coluna de: Modelo e Lugares." quando falta ligar algum obrigatório (RN-9). */
  protected readonly faltando = computed(() => {
    const ligados = new Set(this.escolhas());
    const faltam = (this.leitura()?.campos ?? [])
      .filter((c) => c.obrigatorio && !ligados.has(c.chave))
      .map((c) => c.rotulo);
    return faltam.length ? `Escolha a coluna de: ${emLista(faltam)}.` : null;
  });

  protected readonly podeContinuar = computed(
    () =>
      !!this.leitura() &&
      !this.erroDaLeitura() &&
      !this.faltando() &&
      !this.conferindo() &&
      !this.lendo(),
  );

  /** As faixas do resumo: o número grande, o rótulo e o detalhe (037c, RN-17). */
  protected readonly faixas = computed(() => {
    const c = this.conferencia();
    return c ? faixasDaConferencia(c, this.textos) : [];
  });

  protected readonly pagina = computed(() => {
    const c = this.conferencia();
    const filtro = this.filtro();
    const marca = filtro?.startsWith('marca:') ? filtro.slice(6) : null;
    const linhas = (c?.linhas ?? []).filter(
      (l) => !filtro || (marca ? l.marcas.includes(marca) : l.situacao === filtro),
    );
    return paginar(linhas, this.indiceDaPagina(), POR_PAGINA);
  });

  /** "As 4 linhas com erro ficam de fora. …" abaixo do botão (RN-18). */
  protected readonly notaDosErros = computed(() => {
    const n = this.conferencia()?.comErro ?? 0;
    if (n === 0) {
      return null;
    }
    const comeco =
      n === 1 ? 'A linha com erro fica de fora.' : `As ${n} linhas com erro ficam de fora.`;
    return `${comeco} Corrija a planilha e importe de novo quando quiser: o que já entrou vai aparecer como “já cadastrado”.`;
  });

  ngOnInit(): void {
    this.carregarUltimas();
  }

  // ===== Passo 1 =====

  protected carregarUltimas(): void {
    this.estadoDasUltimas.set('carregando');
    this.servico.ultimas(this.config.oQue).subscribe({
      next: (lista) => {
        this.ultimas.set(lista);
        this.estadoDasUltimas.set('pronto');
        if (this.config.abrirImportacao && lista.some((u) => u.id === this.config.abrirImportacao)) {
          this.abrir(this.config.abrirImportacao);
        }
      },
      error: () => this.estadoDasUltimas.set('erro'),
    });
  }

  /** "Baixar modelo da planilha" (060a, RN-1): o .xlsx com os títulos e as instruções; falhar não sai do passo. */
  protected baixarModelo(): void {
    this.baixandoOModelo.set(true);
    this.erroDoModelo.set(null);
    this.servico.modelo(this.config.oQue).subscribe({
      next: (r) => {
        this.baixandoOModelo.set(false);
        if (r.body) {
          salvarArquivo(r.body, nomeDoAnexo(r.headers.get('Content-Disposition')) ?? `modelo-${this.config.oQue}.xlsx`);
        }
      },
      error: () => {
        this.baixandoOModelo.set(false);
        this.erroDoModelo.set(FALHA_AO_BAIXAR_O_MODELO);
      },
    });
  }

  /** Clicar numa importação abre o detalhe; clicar de novo fecha. */
  protected abrir(id: string): void {
    if (this.aberta() === id) {
      this.aberta.set(null);
      return;
    }
    this.aberta.set(id);
    this.detalhe.set(null);
    this.estadoDoDetalhe.set('carregando');
    this.servico.detalhe(this.config.oQue, id).subscribe({
      next: (d) => {
        this.detalhe.set(d);
        this.estadoDoDetalhe.set('pronto');
      },
      error: () => this.estadoDoDetalhe.set('erro'),
    });
  }

  protected irParaFicha(id: string): void {
    this.dialogo.close();
    void this.router.navigate(this.textos.rotaDaFicha(id));
  }

  protected escolheu(evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    const arquivo = entrada.files?.[0];
    entrada.value = '';
    if (arquivo) {
      this.receber(arquivo);
    }
  }

  protected sobre(evento: DragEvent): void {
    evento.preventDefault();
    this.arrastando.set(true);
  }

  protected saiu(): void {
    this.arrastando.set(false);
  }

  protected soltou(evento: DragEvent): void {
    evento.preventDefault();
    this.arrastando.set(false);
    const arquivo = evento.dataTransfer?.files?.[0];
    if (arquivo) {
      this.receber(arquivo);
    }
  }

  /** Confere a extensão e o tamanho e lê; se der certo, vai sozinho para o passo 2 (RN-4). */
  protected receber(arquivo: File): void {
    if (this.lendo()) {
      return;
    }
    const recusa = recusaAntesDeEnviar(arquivo, this.textos);
    if (recusa) {
      this.erroDoArquivo.set(recusa);
      return;
    }
    this.erroDoArquivo.set(null);
    this.lendo.set(true);
    this.servico.ler(this.config.oQue, arquivo, null).subscribe({
      next: (leitura) => {
        this.lendo.set(false);
        this.arquivo.set(arquivo);
        this.aplicarLeitura(leitura);
        this.conferencia.set(null);
        this.passo.set(2);
      },
      error: (e: HttpErrorResponse) => {
        this.lendo.set(false);
        this.erroDoArquivo.set(tituloDo(e) ?? NAO_ABRE);
      },
    });
  }

  private aplicarLeitura(leitura: Leitura): void {
    this.leitura.set(leitura);
    this.erroDaLeitura.set(null);
    this.avisoDaTroca.set(null);
    this.escolhas.set(leitura.colunas.map((c) => c.sugestao));
    this.padroes.set(Object.fromEntries(leitura.padroes.map((p) => [p.campo, p.valor])));
  }

  // ===== Passo 2 =====

  /** Trocar a aba refaz a leitura (RN-5). */
  protected trocarAba(evento: Event): void {
    const aba = (evento.target as HTMLSelectElement).value;
    const arquivo = this.arquivo();
    const atual = this.leitura();
    if (!arquivo || !atual) {
      return;
    }
    this.lendo.set(true);
    this.servico.ler(this.config.oQue, arquivo, aba).subscribe({
      next: (leitura) => {
        this.lendo.set(false);
        this.aplicarLeitura(leitura);
      },
      error: (e: HttpErrorResponse) => {
        this.lendo.set(false);
        this.leitura.set({ ...atual, aba, colunas: [] });
        this.escolhas.set([]);
        this.erroDaLeitura.set(tituloDo(e) ?? NAO_ABRE);
      },
    });
  }

  /** Um campo só vai para uma coluna: a anterior volta para "Não importar", com o aviso (RN-9). */
  protected escolherCampo(indice: number, evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value || null;
    const escolhas = [...this.escolhas()];
    this.avisoDaTroca.set(null);
    if (valor) {
      const anterior = escolhas.findIndex((e, i) => e === valor && i !== indice);
      if (anterior >= 0) {
        escolhas[anterior] = null;
        const campo = this.leitura()!.campos.find((c) => c.chave === valor)!;
        const titulo = this.leitura()!.colunas[anterior].titulo;
        this.avisoDaTroca.set(`${campo.rotulo} estava na coluna “${titulo}” e passou para esta.`);
      }
    }
    escolhas[indice] = valor;
    this.escolhas.set(escolhas);
  }

  protected escolherPadrao(campo: string, valor: string): void {
    this.padroes.set({ ...this.padroes(), [campo]: valor });
  }

  private ligacao(assinatura?: string): Ligacao {
    return {
      aba: this.leitura()?.aba ?? null,
      colunas: this.escolhas(),
      padroes: this.padroes(),
      ...(assinatura ? { assinatura } : {}),
    };
  }

  protected continuar(): void {
    const arquivo = this.arquivo();
    if (!arquivo || !this.podeContinuar()) {
      return;
    }
    this.conferindo.set(true);
    this.erroDaConferencia.set(null);
    this.servico.conferir(this.config.oQue, arquivo, this.ligacao()).subscribe({
      next: (c) => {
        this.conferindo.set(false);
        this.mostrarConferencia(c);
        this.erroDoImportar.set(null);
        this.passo.set(3);
      },
      error: (e: HttpErrorResponse) => {
        this.conferindo.set(false);
        this.erroDaConferencia.set(
          e.status === 422 && tituloDo(e) ? tituloDo(e) : 'Não foi possível conferir agora. Verifique sua conexão e tente de novo.',
        );
      },
    });
  }

  private mostrarConferencia(c: Conferencia): void {
    this.conferencia.set(c);
    this.filtro.set(null);
    this.indiceDaPagina.set(0);
  }

  // ===== Passo 3 =====

  /** Cada faixa aplica o filtro da lista; clicar de novo tira (RN-17). */
  protected filtrar(filtro: string): void {
    this.filtro.set(this.filtro() === filtro ? null : filtro);
    this.indiceDaPagina.set(0);
  }

  /** Um clique só: enquanto espera, o botão mostra "Importando…" e não envia de novo (RN-19). */
  protected importar(): void {
    const arquivo = this.arquivo();
    const c = this.conferencia();
    if (!arquivo || !c || c.novos === 0 || this.importando()) {
      return;
    }
    this.importando.set(true);
    this.erroDoImportar.set(null);
    this.servico.importar(this.config.oQue, arquivo, this.ligacao(c.assinatura)).subscribe({
      next: (importada) => this.dialogo.close({ importada }),
      error: (e: HttpErrorResponse) => {
        this.importando.set(false);
        const atualizada = (e.error as { conferencia?: Conferencia } | null)?.conferencia;
        if (e.status === 409 && atualizada) {
          this.mostrarConferencia(atualizada);
          this.erroDoImportar.set(tituloDo(e));
        } else if (e.status === 422 && tituloDo(e)) {
          this.erroDoImportar.set(tituloDo(e));
        } else {
          this.erroDoImportar.set(FALHA_AO_IMPORTAR);
        }
      },
    });
  }

  protected voltar(): void {
    if (this.passo() === 3) {
      this.passo.set(2);
    } else if (this.passo() === 2) {
      this.passo.set(1);
    }
  }

  protected cancelar(): void {
    this.dialogo.close();
  }

  protected rotuloDoCampo(chave: string | null): string {
    return this.leitura()?.campos.find((c) => c.chave === chave)?.rotulo ?? 'Não importar';
  }
}

function tituloDo(e: HttpErrorResponse): string | null {
  return (e.error as { title?: string } | null)?.title ?? null;
}
