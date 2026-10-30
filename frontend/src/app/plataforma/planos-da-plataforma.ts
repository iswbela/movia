import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { AvisosService } from '../compartilhado/avisos';
import { normalizar } from '../compartilhado/texto';
import { lerReais, reaisNoCampo } from '../manutencao/manutencao';
import { SessaoService } from '../nucleo/sessao';
import {
  FuncionalidadeDoPlano,
  INICIO,
  MENSAGENS_DO_PLANO,
  PedidoDoPlano,
  Plano,
  PlanosService,
  avisoDoPlanoComClientes,
  funcionalidadesQueSaem,
  textoDoMinimo,
  textoDoPreco,
} from './planos-api';

type Erros = Record<string, string | undefined>;

/** O painel aberto: um plano (novo ou editar) ou uma funcionalidade (nome exibido e descrição). */
type Painel =
  | { tipo: 'plano'; titulo: string; plano: Plano | null }
  | { tipo: 'funcionalidade'; titulo: string; funcionalidade: FuncionalidadeDoPlano };

/**
 * Plataforma › Planos (demanda 050e): o admin Movia cadastra os planos (preço de referência, mínimo de ônibus,
 * funcionalidades e observações comerciais) e edita o nome exibido e a descrição das funcionalidades. Sem design
 * próprio: lista e painel lateral no padrão de Plataforma › Perfis (050b). Nada é cobrado: só registrado.
 */
@Component({
  selector: 'mv-planos-da-plataforma',
  imports: [SemPermissao],
  template: `
    @if (!adminDoSistema()) {
      <mv-sem-permissao (sair)="sair()" />
    } @else {
      <div class="pagina">
        <header class="cabecalho">
          <div class="titulos">
            <span class="subtitulo">Plataforma · Planos</span>
            <h1>Planos e funcionalidades</h1>
          </div>
          @if (estado() === 'pronto') {
            <button type="button" class="botao" (click)="novo()">Novo plano</button>
          }
        </header>

        @switch (estado()) {
          @case ('carregando') {
            <section class="cartao secao esqueleto" aria-busy="true" aria-label="Carregando os planos">
              <span></span><span></span><span></span>
            </section>
          }
          @case ('erro') {
            <section class="cartao estado" role="alert">
              <p class="estado-titulo">Não foi possível carregar os planos. Verifique sua conexão e tente de novo.</p>
              <button type="button" class="botao" (click)="carregar()">Tentar de novo</button>
            </section>
          }
          @default {
            <section class="cartao secao" aria-labelledby="titulo-planos">
              <div class="titulo-da-secao">
                <h2 id="titulo-planos">Planos</h2>
                <span class="total">Preços de referência; o Movia não cobra nada automaticamente.</span>
              </div>
              @if (planos().length === 0) {
                <p class="vazio" role="status">Nenhum plano cadastrado.</p>
              } @else {
                <div class="rolagem">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Nome</th>
                        <th scope="col">Preço</th>
                        <th scope="col" class="esconde-no-celular">Mínimo</th>
                        <th scope="col">Funcionalidades</th>
                        <th scope="col">Clientes</th>
                        <th scope="col">Situação</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (p of planos(); track p.id) {
                        <tr class="linha-do-plano clicavel" tabindex="0" [attr.aria-label]="'Abrir ' + p.nome"
                          (click)="abrir(p)" (keydown.enter)="abrir(p)">
                          <td class="nome">
                            {{ p.nome }}
                            @if (p.principal) {
                              <span class="voce selo-principal">Principal</span>
                            }
                          </td>
                          <td>{{ preco(p.precoPorOnibus) }}</td>
                          <td class="esconde-no-celular">{{ minimo(p.minimoDeOnibus) }}</td>
                          <td>{{ p.funcionalidades.length }} de {{ catalogo().length }}</td>
                          <td>{{ p.clientes }}</td>
                          <td>
                            <span class="situacao" [class.ativo]="p.ativo" [class.inativo]="!p.ativo">
                              {{ p.ativo ? 'Ativo' : 'Inativo' }}
                            </span>
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
            </section>

            <section class="cartao secao" aria-labelledby="titulo-funcionalidades">
              <div class="titulo-da-secao">
                <h2 id="titulo-funcionalidades">Funcionalidades</h2>
                <span class="total">O nome e a descrição mudam aqui; o que cada uma libera vem com o sistema.</span>
              </div>
              <div class="rolagem">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Nome</th>
                      <th scope="col" class="esconde-no-celular">Descrição</th>
                      <th scope="col">Planos</th>
                      <th scope="col"><span class="mv-somente-leitor">Ações</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (f of catalogo(); track f.codigo) {
                      <tr class="linha-da-funcionalidade">
                        <td class="nome">{{ f.nome }}</td>
                        <td class="secundario-texto esconde-no-celular">{{ f.descricao ?? '—' }}</td>
                        <td class="secundario-texto">{{ planosCom(f.codigo) }}</td>
                        <td class="direita">
                          <button type="button" class="botao secundario pequeno" [attr.aria-label]="'Editar ' + f.nome"
                            (click)="editarFuncionalidade(f)">Editar</button>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </section>
          }
        }
      </div>

      @if (painel(); as aberto) {
        <div class="veu" (click)="fechar()" aria-hidden="true"></div>
        <aside class="painel" role="dialog" aria-modal="true" [attr.aria-label]="aberto.titulo" (keydown.escape)="fechar()">
          <header class="painel-cabecalho">
            <h2>{{ aberto.titulo }}</h2>
            <button type="button" class="fechar" aria-label="Fechar" (click)="fechar()">×</button>
          </header>
          <div class="painel-corpo">
            @if (aberto.tipo === 'plano') {
              <label class="campo">
                <span class="rotulo">Nome</span>
                <input type="text" maxlength="40" [value]="nome()" (input)="nome.set(valor($event))"
                  [attr.aria-invalid]="!!erros()['nome']" />
                @if (erros()['nome']; as erro) {
                  <span class="erro-do-campo">{{ erro }}</span>
                }
              </label>
              <div class="linha-de-campos">
                <label class="campo">
                  <span class="rotulo">Preço por ônibus/mês</span>
                  <input type="text" inputmode="decimal" placeholder="Sob consulta" [value]="precoDigitado()"
                    (input)="precoDigitado.set(valor($event))" [attr.aria-invalid]="!!erros()['precoPorOnibus']" />
                  @if (erros()['precoPorOnibus']; as erro) {
                    <span class="erro-do-campo">{{ erro }}</span>
                  } @else {
                    <span class="ajuda">Em reais. Vazio: "Sob consulta".</span>
                  }
                </label>
                <label class="campo">
                  <span class="rotulo">Mínimo de ônibus</span>
                  <input type="text" inputmode="numeric" maxlength="3" placeholder="Sem mínimo" [value]="minimoDigitado()"
                    (input)="minimoDigitado.set(valor($event))" [attr.aria-invalid]="!!erros()['minimoDeOnibus']" />
                  @if (erros()['minimoDeOnibus']; as erro) {
                    <span class="erro-do-campo">{{ erro }}</span>
                  }
                </label>
              </div>
              <label class="caixa">
                <input type="checkbox" [checked]="principal()" (change)="principal.set(marcado($event))" />
                <span>Plano principal</span>
              </label>
              @if (avisoDoPrincipal(); as aviso) {
                <span class="ajuda">{{ aviso }}</span>
              }
              @if (erros()['principal']; as erro) {
                <span class="erro-do-campo">{{ erro }}</span>
              }
              <fieldset class="funcionalidades">
                <legend class="rotulo">Funcionalidades</legend>
                @for (f of catalogo(); track f.codigo) {
                  <label class="caixa">
                    <input type="checkbox" [checked]="f.fixa || marcadas().has(f.codigo)" [disabled]="f.fixa"
                      (change)="marcar(f.codigo, marcado($event))" />
                    <span>
                      <span class="caixa-rotulo">{{ f.nome }}</span>
                      @if (f.fixa) {
                        <span class="caixa-descricao">Sempre incluída em todo plano.</span>
                      }
                    </span>
                  </label>
                }
                @if (erros()['funcionalidades']; as erro) {
                  <span class="erro-do-campo">{{ erro }}</span>
                }
              </fieldset>
              <label class="campo">
                <span class="rotulo">Observações comerciais</span>
                <textarea rows="4" maxlength="1000" [value]="observacoes()" (input)="observacoes.set(valor($event))"
                  [attr.aria-invalid]="!!erros()['observacoes']"></textarea>
                @if (erros()['observacoes']; as erro) {
                  <span class="erro-do-campo">{{ erro }}</span>
                } @else {
                  <span class="ajuda">O que só fica registrado: fundador, anual, adicionais.</span>
                }
              </label>
              <fieldset class="situacao-do-plano">
                <legend class="rotulo">Situação</legend>
                <label class="caixa">
                  <input type="radio" name="situacao-do-plano" [checked]="ativo()" (change)="ativo.set(true)" />
                  <span>Ativo</span>
                </label>
                <label class="caixa">
                  <input type="radio" name="situacao-do-plano" [checked]="!ativo()" (change)="ativo.set(false)" />
                  <span>Inativo</span>
                </label>
                <span class="ajuda">Plano inativo não é oferecido a cliente novo nem na troca; quem já está nele continua.</span>
              </fieldset>
            } @else {
              <label class="campo">
                <span class="rotulo">Nome exibido</span>
                <input type="text" maxlength="60" [value]="nome()" (input)="nome.set(valor($event))"
                  [attr.aria-invalid]="!!erros()['nome']" />
                @if (erros()['nome']; as erro) {
                  <span class="erro-do-campo">{{ erro }}</span>
                }
              </label>
              <label class="campo">
                <span class="rotulo">Descrição</span>
                <textarea rows="3" maxlength="200" [value]="observacoes()" (input)="observacoes.set(valor($event))"
                  [attr.aria-invalid]="!!erros()['descricao']"></textarea>
                @if (erros()['descricao']; as erro) {
                  <span class="erro-do-campo">{{ erro }}</span>
                }
              </label>
              <p class="ajuda">O código e as permissões da funcionalidade não mudam.</p>
            }
            @if (confirmacao(); as texto) {
              <div class="confirmacao" role="alertdialog" aria-labelledby="pergunta-do-plano">
                <p id="pergunta-do-plano">{{ texto }}</p>
                <div class="acoes">
                  <button type="button" class="botao secundario pequeno" (click)="confirmacao.set(null)">Voltar</button>
                  <button type="button" class="botao pequeno" [disabled]="salvando()" (click)="gravarPlano()">Confirmar</button>
                </div>
              </div>
            }
            @if (mensagem(); as m) {
              <p class="falha" role="alert">{{ m }}</p>
            }
          </div>
          <footer class="painel-rodape">
            <span class="espaco"></span>
            <button type="button" class="botao secundario" (click)="fechar()">Cancelar</button>
            <button type="button" class="botao" [disabled]="salvando() || !!confirmacao()" (click)="salvar()">
              {{ salvando() ? 'Salvando…' : aberto.tipo === 'plano' ? 'Salvar plano' : 'Salvar funcionalidade' }}
            </button>
          </footer>
        </aside>
      }
    }
  `,
  styleUrl: './plataforma.scss',
  styles: `
    .clicavel { cursor: pointer; }
    .selo-principal { margin-left: 8px; }
    .veu { position: fixed; inset: 0; background: rgb(0 0 0 / 25%); z-index: 40; }
    .painel {
      position: fixed; top: 0; right: 0; bottom: 0; width: min(520px, 100%); z-index: 41;
      display: flex; flex-direction: column; background: var(--mv-fundo-cartao, #fff);
      box-shadow: -8px 0 24px rgb(0 0 0 / 12%);
    }
    .painel-cabecalho, .painel-rodape { display: flex; align-items: center; gap: 8px; padding: 16px 20px; }
    .painel-cabecalho { justify-content: space-between; border-bottom: 1px solid var(--mv-borda, #e5e5e5); }
    .painel-cabecalho h2 { margin: 0; font-size: 18px; }
    .fechar { border: 0; background: none; font-size: 22px; cursor: pointer; }
    .painel-corpo { flex: 1; overflow: auto; padding: 16px 20px; display: flex; flex-direction: column; gap: 14px; }
    .painel-rodape { border-top: 1px solid var(--mv-borda, #e5e5e5); }
    .espaco { flex: 1; }
    .linha-de-campos { display: flex; gap: 12px; flex-wrap: wrap; }
    .campo textarea { font: inherit; font-size: 14px; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--mv-lista-borda-caixa); }
    .funcionalidades, .situacao-do-plano { border: 0; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 6px; }
    .caixa { display: flex; gap: 8px; align-items: flex-start; font-size: 14px; }
    .caixa-rotulo { display: block; }
    .caixa-descricao { display: block; color: var(--mv-lista-apoio); font-size: 14px; }
  `,
})
export class PlanosDaPlataforma implements OnInit {
  private readonly servico = inject(PlanosService);
  private readonly sessaoService = inject(SessaoService);
  private readonly router = inject(Router);
  private readonly avisos = inject(AvisosService);

  protected readonly adminDoSistema = this.sessaoService.adminDoSistema;
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly planos = signal<Plano[]>([]);
  protected readonly catalogo = signal<FuncionalidadeDoPlano[]>([]);
  protected readonly painel = signal<Painel | null>(null);

  protected readonly nome = signal('');
  /** O preço como digitado ("45,00"). */
  protected readonly precoDigitado = signal('');
  protected readonly minimoDigitado = signal('');
  protected readonly principal = signal(false);
  protected readonly marcadas = signal<ReadonlySet<string>>(new Set());
  /** Observações do plano, ou a descrição da funcionalidade. */
  protected readonly observacoes = signal('');
  protected readonly ativo = signal(true);
  protected readonly erros = signal<Erros>({});
  protected readonly mensagem = signal<string | null>(null);
  protected readonly salvando = signal(false);
  /** A pergunta antes de tirar funcionalidades de um plano com clientes (RN-6). */
  protected readonly confirmacao = signal<string | null>(null);
  private pedidoConfirmado: PedidoDoPlano | null = null;

  protected readonly preco = textoDoPreco;
  protected readonly minimo = textoDoMinimo;

  /** "O Profissional deixa de ser o principal." ao marcar o principal num outro plano (RN-5). */
  protected readonly avisoDoPrincipal = computed(() => {
    const aberto = this.painel();
    if (!this.principal() || aberto?.tipo !== 'plano') {
      return null;
    }
    const atual = this.planos().find((p) => p.principal && p.id !== aberto.plano?.id);
    return atual ? `O ${atual.nome} deixa de ser o principal.` : null;
  });

  ngOnInit(): void {
    if (this.adminDoSistema()) {
      this.carregar();
    }
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.funcionalidades().subscribe({
      next: (catalogo) => {
        this.catalogo.set(catalogo);
        this.servico.listar().subscribe({
          next: (planos) => {
            this.planos.set(planos);
            this.estado.set('pronto');
          },
          error: () => this.estado.set('erro'),
        });
      },
      error: () => this.estado.set('erro'),
    });
  }

  /** "Essencial, Profissional" (os planos que incluem a funcionalidade, RN-4). */
  protected planosCom(codigo: string): string {
    const nomes = this.planos()
      .filter((p) => p.funcionalidades.includes(codigo))
      .map((p) => p.nome);
    return nomes.length > 0 ? nomes.join(', ') : '—';
  }

  protected novo(): void {
    this.abrirPlano('Novo plano', null);
  }

  protected abrir(plano: Plano): void {
    this.abrirPlano(plano.nome, plano);
  }

  private abrirPlano(titulo: string, plano: Plano | null): void {
    this.limpar();
    this.nome.set(plano?.nome ?? '');
    this.precoDigitado.set(plano ? reaisNoCampo(plano.precoPorOnibus) : '');
    this.minimoDigitado.set(plano?.minimoDeOnibus == null ? '' : String(plano.minimoDeOnibus));
    this.principal.set(plano?.principal ?? false);
    this.marcadas.set(new Set(plano?.funcionalidades ?? [INICIO]));
    this.observacoes.set(plano?.observacoes ?? '');
    this.ativo.set(plano?.ativo ?? true);
    this.painel.set({ tipo: 'plano', titulo, plano });
  }

  protected editarFuncionalidade(f: FuncionalidadeDoPlano): void {
    this.limpar();
    this.nome.set(f.nome);
    this.observacoes.set(f.descricao ?? '');
    this.painel.set({ tipo: 'funcionalidade', titulo: `Funcionalidade: ${f.nome}`, funcionalidade: f });
  }

  private limpar(): void {
    this.erros.set({});
    this.mensagem.set(null);
    this.confirmacao.set(null);
    this.pedidoConfirmado = null;
    this.salvando.set(false);
  }

  protected fechar(): void {
    this.painel.set(null);
  }

  protected marcar(codigo: string, marcar: boolean): void {
    const novas = new Set(this.marcadas());
    if (marcar) {
      novas.add(codigo);
    } else if (codigo !== INICIO) {
      novas.delete(codigo);
    }
    this.marcadas.set(novas);
  }

  protected salvar(): void {
    const aberto = this.painel();
    if (!aberto || this.salvando()) {
      return;
    }
    if (aberto.tipo === 'funcionalidade') {
      this.salvarFuncionalidade(aberto.funcionalidade);
      return;
    }
    const pedido = this.pedidoDoPlano(aberto.plano);
    if (!pedido) {
      return;
    }
    // RN-6: tirar funcionalidades de um plano com clientes pede confirmação.
    const perdem = aberto.plano
      ? funcionalidadesQueSaem(this.catalogo(), aberto.plano.funcionalidades, pedido.funcionalidades)
      : [];
    const aviso = aberto.plano ? avisoDoPlanoComClientes(aberto.plano.clientes, perdem) : null;
    this.pedidoConfirmado = pedido;
    if (aviso) {
      this.confirmacao.set(aviso);
      return;
    }
    this.gravarPlano();
  }

  /** Confere os campos (RN-5) com as mesmas mensagens do servidor; null se algum está errado. */
  private pedidoDoPlano(plano: Plano | null): PedidoDoPlano | null {
    const erros: Erros = {};
    const nome = this.nome().trim();
    if (!nome) {
      erros['nome'] = MENSAGENS_DO_PLANO.nomeVazio;
    } else if (nome.length < 2 || nome.length > 40) {
      erros['nome'] = MENSAGENS_DO_PLANO.nomeTamanho;
    } else if (this.planos().some((p) => p.id !== plano?.id && normalizar(p.nome) === normalizar(nome))) {
      erros['nome'] = MENSAGENS_DO_PLANO.nomeRepetido;
    }
    const preco = lerReais(this.precoDigitado());
    if (preco !== null && (Number.isNaN(preco) || preco <= 0)) {
      erros['precoPorOnibus'] = MENSAGENS_DO_PLANO.preco;
    }
    const textoDoMinimo = this.minimoDigitado().trim();
    const minimo = textoDoMinimo === '' ? null : Number(textoDoMinimo);
    if (minimo !== null && (!/^\d+$/.test(textoDoMinimo) || minimo < 1 || minimo > 999)) {
      erros['minimoDeOnibus'] = MENSAGENS_DO_PLANO.minimo;
    }
    const funcionalidades = this.catalogo()
      .filter((f) => f.fixa || this.marcadas().has(f.codigo))
      .map((f) => f.codigo);
    if (funcionalidades.filter((f) => f !== INICIO).length === 0) {
      erros['funcionalidades'] = MENSAGENS_DO_PLANO.funcionalidades;
    }
    if (this.observacoes().trim().length > 1000) {
      erros['observacoes'] = MENSAGENS_DO_PLANO.observacoes;
    }
    if (this.principal() && !this.ativo()) {
      erros['principal'] = MENSAGENS_DO_PLANO.principalInativo;
    }
    this.erros.set(erros);
    this.mensagem.set(null);
    if (Object.keys(erros).length > 0) {
      return null;
    }
    return {
      nome,
      precoPorOnibus: preco,
      minimoDeOnibus: minimo,
      principal: this.principal(),
      funcionalidades,
      observacoes: this.observacoes().trim(),
      ativo: this.ativo(),
      versao: plano?.versao,
    };
  }

  protected gravarPlano(): void {
    const aberto = this.painel();
    const pedido = this.pedidoConfirmado;
    if (!aberto || aberto.tipo !== 'plano' || !pedido) {
      return;
    }
    this.salvando.set(true);
    const chamada = aberto.plano ? this.servico.alterar(aberto.plano.id, pedido) : this.servico.criar(pedido);
    chamada.subscribe({
      next: (p) => {
        this.salvando.set(false);
        this.painel.set(null);
        this.avisos.mostrar({ texto: aberto.plano ? `Plano ${p.nome} salvo.` : `Plano ${p.nome} criado.` });
        this.carregar();
      },
      error: (e: HttpErrorResponse) => this.falhou(e, 'Não foi possível salvar o plano.'),
    });
  }

  private salvarFuncionalidade(f: FuncionalidadeDoPlano): void {
    const erros: Erros = {};
    const nome = this.nome().trim();
    if (!nome) {
      erros['nome'] = MENSAGENS_DO_PLANO.nomeVazio;
    } else if (nome.length < 2 || nome.length > 60) {
      erros['nome'] = MENSAGENS_DO_PLANO.nomeDaFuncionalidade;
    }
    if (this.observacoes().trim().length > 200) {
      erros['descricao'] = MENSAGENS_DO_PLANO.descricao;
    }
    this.erros.set(erros);
    if (Object.keys(erros).length > 0) {
      return;
    }
    this.salvando.set(true);
    this.servico
      .alterarFuncionalidade(f.codigo, { nome, descricao: this.observacoes().trim(), versao: f.versao })
      .subscribe({
        next: (salva) => {
          this.salvando.set(false);
          this.painel.set(null);
          this.avisos.mostrar({ texto: `Funcionalidade ${salva.nome} salva.` });
          this.carregar();
        },
        error: (e: HttpErrorResponse) => this.falhou(e, 'Não foi possível salvar a funcionalidade.'),
      });
  }

  private falhou(e: HttpErrorResponse, padrao: string): void {
    this.salvando.set(false);
    this.confirmacao.set(null);
    const corpo = e.error as { title?: string; erros?: Erros } | null;
    if (e.status === 422 && corpo?.erros && Object.keys(corpo.erros).length > 0) {
      this.erros.set(corpo.erros);
      return;
    }
    this.mensagem.set(corpo?.title ?? (e.status === 0 ? 'Sem conexão. Tente de novo.' : padrao));
  }

  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  protected marcado(evento: Event): boolean {
    return (evento.target as HTMLInputElement).checked;
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}
