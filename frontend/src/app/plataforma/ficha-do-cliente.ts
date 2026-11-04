import { Dialog } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { AvisosService } from '../compartilhado/avisos';
import { AcaoDoLogo, MENSAGENS, tipoDoLogo } from '../configuracoes/configuracoes-api';
import { data } from '../frota/onibus';
import { mascararTelefone, textoDoTelefone } from '../motoristas/motorista';
import { SessaoService } from '../nucleo/sessao';
import { ModalUsuarioCadastrado } from '../usuarios/modal-usuario-cadastrado';
import { ModalInativarCliente } from './modal-inativar-cliente';
import {
  FuncionalidadeDoPlano,
  Plano,
  PlanosService,
  avisoDaTrocaDePlano,
  funcionalidadesQueSaem,
} from './planos-api';
import { PERFIS_DO_CADASTRO, ROTULO_DO_PERFIL } from '../usuarios/usuarios';
import {
  Cliente,
  PessoaDoCliente,
  PlataformaService,
  enderecoDoLogoDoCliente,
  errosDoCliente,
  siglaDigitada,
} from './plataforma-api';

type Erros = Record<string, string | undefined>;

interface Gravacao {
  salvando: boolean;
  mensagem: string | null;
  erros: Erros;
}

const LIVRE: Gravacao = { salvando: false, mensagem: null, erros: {} };
const SEM_CONEXAO = 'Não foi possível salvar. Verifique sua conexão e tente de novo.';

/**
 * Cadastro de um cliente do Movia (046): nome, sigla, telefone para dúvidas e logo (os "Dados da empresa" que
 * eram das Configurações, 035) e, depois de cadastrado, os usuários do cliente, com o vínculo de uma pessoa a
 * ele. `/plataforma/clientes/novo` cadastra; `/plataforma/clientes/:id` edita. Só o admin do sistema. "Inativar
 * cliente" e "Reativar cliente" são da 050d: o cliente inativo abre só para ver. O plano do cliente é da 050e: o
 * cliente novo vem com o plano principal, e mudar para um plano com menos funcionalidades pede confirmação.
 */
@Component({
  selector: 'mv-ficha-do-cliente',
  imports: [ReactiveFormsModule, RouterLink, SemPermissao],
  templateUrl: './ficha-do-cliente.html',
  styleUrl: './plataforma.scss',
})
export class FichaDoCliente implements OnInit, OnDestroy {
  private readonly servico = inject(PlataformaService);
  private readonly planosService = inject(PlanosService);
  private readonly sessaoService = inject(SessaoService);
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialogo = inject(Dialog);
  private readonly avisos = inject(AvisosService);
  private readonly destruir = inject(DestroyRef);

  protected readonly adminDoSistema = this.sessaoService.adminDoSistema;
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro' | 'nao-encontrado'>('carregando');
  /** Null no cadastro de um cliente novo. */
  protected readonly cliente = signal<Cliente | null>(null);
  protected readonly novo = computed(() => this.cliente() === null);
  /** Cliente inativo (050d, RN-7): campos e usuários só leitura, com o aviso e "Reativar cliente". */
  protected readonly inativo = computed(() => this.cliente()?.ativo === false);
  protected readonly confirmandoReativacao = signal(false);
  protected readonly reativando = signal(false);

  protected readonly dados = this.fb.group({ nome: '', sigla: '', telefone: '', plano: '' });

  /** Os planos do Movia e o catálogo de funcionalidades, para a escolha do plano (050e). */
  protected readonly planos = signal<Plano[]>([]);
  private readonly catalogo = signal<FuncionalidadeDoPlano[]>([]);
  protected readonly estadoDosPlanos = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  /** A confirmação da troca para um plano com menos funcionalidades (RN-12). */
  protected readonly confirmandoPlano = signal(false);
  private planoConfirmado = false;
  private readonly valor = toSignal(this.dados.valueChanges, { initialValue: this.dados.value });
  protected readonly gravacao = signal<Gravacao>(LIVRE);

  protected readonly acaoDoLogo = signal<AcaoDoLogo>('manter');
  protected readonly arquivoDoLogo = signal<File | null>(null);
  protected readonly previaDoLogo = signal<string | null>(null);
  protected readonly confirmandoRemocao = signal(false);

  protected readonly pessoas = signal<PessoaDoCliente[]>([]);
  protected readonly estadoDasPessoas = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly vinculo = this.fb.group({ nome: '', email: '', perfil: '' });
  protected readonly gravacaoDoVinculo = signal<Gravacao>(LIVRE);
  protected readonly perfis = PERFIS_DO_CADASTRO;
  protected readonly rotuloDoPerfil = ROTULO_DO_PERFIL;

  protected readonly mudou = computed(() => {
    const v = this.valor();
    const c = this.cliente();
    if (!c) {
      return true;
    }
    return (
      (v.nome ?? '') !== c.nome ||
      (v.sigla ?? '').toUpperCase() !== c.sigla ||
      (v.telefone ?? '').replace(/\D/g, '') !== (c.telefone ?? '') ||
      (!!v.plano && v.plano !== (c.plano?.id ?? '')) ||
      this.acaoDoLogo() !== 'manter'
    );
  });

  /** Planos ativos, mais o atual do cliente se ele estiver inativo (RN-5 e RN-8). */
  protected readonly planosOferecidos = computed(() => {
    const atual = this.cliente()?.plano?.id;
    return this.planos().filter((p) => p.ativo || p.id === atual);
  });

  /**
   * "Viação Ipê Dourado perde: Financeiro, Rentabilidade, Fadiga, Ponto. Os dados ficam guardados…" ao escolher um
   * plano com menos funcionalidades que o atual (RN-12); null no cadastro ou sem perda.
   */
  protected readonly avisoDoPlano = computed(() => {
    const c = this.cliente();
    const escolhido = this.valor().plano;
    if (!c?.plano?.id || !escolhido || escolhido === c.plano.id) {
      return null;
    }
    const antes = this.planos().find((p) => p.id === c.plano!.id);
    const depois = this.planos().find((p) => p.id === escolhido);
    if (!antes || !depois) {
      return null;
    }
    return avisoDaTrocaDePlano(c.nome, funcionalidadesQueSaem(this.catalogo(), antes.funcionalidades, depois.funcionalidades));
  });

  /** O logo que a tela mostra: o escolhido (prévia), o atual, ou nenhum (selo com a sigla). */
  protected readonly logoNaTela = computed(() => {
    if (this.acaoDoLogo() === 'remover') {
      return null;
    }
    const previa = this.previaDoLogo();
    if (previa) {
      return previa;
    }
    const c = this.cliente();
    return c?.logo ? enderecoDoLogoDoCliente(c.id, c.logo) : null;
  });

  protected readonly siglaNoSelo = computed(() => (this.valor().sigla || this.cliente()?.sigla || '—').toUpperCase());

  ngOnInit(): void {
    if (!this.adminDoSistema()) {
      return;
    }
    this.carregarPlanos();
    const sub = this.rota.paramMap.subscribe((p) => {
      const id = p.get('id');
      if (!id || id === 'novo') {
        this.cliente.set(null);
        this.descartar();
        this.estado.set('pronto');
      } else {
        this.carregar(id);
      }
    });
    this.destruir.onDestroy(() => sub.unsubscribe());
  }

  /** "Cliente inativo desde 28/10/2026, por Equipe Movia: Contrato encerrado." (050d, RN-7). */
  protected readonly avisoDoInativo = computed(() => {
    const c = this.cliente();
    if (!c || c.ativo) {
      return null;
    }
    const desde = c.inativoDesde ? ` desde ${data(c.inativoDesde)}` : '';
    const por = c.inativadoPor ? `, por ${c.inativadoPor}` : '';
    const motivo = c.motivo ? `: ${c.motivo}` : '';
    return `Cliente inativo${desde}${por}${motivo}.`;
  });

  ngOnDestroy(): void {
    this.trocarPrevia(null);
  }

  protected carregar(id: string): void {
    this.estado.set('carregando');
    this.servico.cliente(id).subscribe({
      next: (c) => {
        this.cliente.set(c);
        this.descartar();
        this.estado.set('pronto');
        this.carregarPessoas();
      },
      error: (e: HttpErrorResponse) => this.estado.set(e.status === 404 ? 'nao-encontrado' : 'erro'),
    });
  }

  /** Modal com o motivo (050d, RN-4); ao inativar, o cadastro passa a só leitura. */
  protected inativar(): void {
    const c = this.cliente();
    if (!c || !c.ativo || c.recusaDaInativacao) {
      return;
    }
    const ref = this.dialogo.open<Cliente, Cliente>(ModalInativarCliente, {
      data: c,
      ariaLabelledBy: 'mv-titulo-inativar-cliente',
      backdropClass: 'mv-veu-modal-claro',
    });
    ref.closed.subscribe((inativado) => {
      if (!inativado) {
        return;
      }
      this.cliente.set(inativado);
      this.descartar();
      this.carregarPessoas();
      this.avisos.mostrar({ texto: `${inativado.nome} foi inativado.` });
    });
  }

  /** Confirmação simples, sem motivo (050d, RN-8): os vínculos voltam a valer como estavam. */
  protected reativar(): void {
    const c = this.cliente();
    if (!c || c.ativo || this.reativando()) {
      return;
    }
    this.reativando.set(true);
    this.servico.reativar(c.id).subscribe({
      next: (reativado) => {
        this.reativando.set(false);
        this.confirmandoReativacao.set(false);
        this.cliente.set(reativado);
        this.descartar();
        this.carregarPessoas();
        this.avisos.mostrar({ texto: `${reativado.nome} foi reativado.` });
      },
      error: (e: HttpErrorResponse) => {
        this.reativando.set(false);
        const titulo = (e.error as { title?: string } | null)?.title;
        this.avisos.mostrar({
          texto:
            titulo && e.status >= 400 && e.status < 500
              ? titulo
              : `Não foi possível reativar ${c.nome} agora. Tente de novo.`,
        });
      },
    });
  }

  protected recarregar(): void {
    const id = this.rota.snapshot.paramMap.get('id');
    if (id && id !== 'novo') {
      this.carregar(id);
    }
  }

  // --- Dados do cliente ---

  protected mascarar(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    this.dados.controls.telefone.setValue(mascararTelefone(campo.value));
  }

  protected digitarSigla(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    this.dados.controls.sigla.setValue(siglaDigitada(campo.value));
  }

  protected async escolherLogo(evento: Event): Promise<void> {
    const campo = evento.target as HTMLInputElement;
    const arquivo = campo.files?.[0] ?? null;
    campo.value = '';
    if (!arquivo) {
      return;
    }
    this.confirmandoRemocao.set(false);
    const tipo = await tipoDoLogo(arquivo);
    if (!tipo) {
      this.gravacao.update((g) => ({ ...g, erros: { ...g.erros, logo: MENSAGENS.logo } }));
      return;
    }
    this.gravacao.update((g) => ({ ...g, erros: { ...g.erros, logo: undefined } }));
    this.arquivoDoLogo.set(arquivo);
    this.trocarPrevia(URL.createObjectURL(arquivo));
    this.acaoDoLogo.set('trocar');
  }

  protected confirmarRemocao(): void {
    this.confirmandoRemocao.set(false);
    this.arquivoDoLogo.set(null);
    this.trocarPrevia(null);
    this.acaoDoLogo.set(this.cliente()?.logo ? 'remover' : 'manter');
  }

  /** Os planos e o catálogo (050e); o cliente novo vem com o plano principal (RN-8). */
  private carregarPlanos(): void {
    this.estadoDosPlanos.set('carregando');
    this.planosService.funcionalidades().subscribe({
      next: (catalogo) => this.catalogo.set(catalogo),
      error: () => this.catalogo.set([]),
    });
    this.planosService.listar().subscribe({
      next: (planos) => {
        this.planos.set(planos);
        this.estadoDosPlanos.set('pronto');
        if (!this.dados.controls.plano.value) {
          this.dados.controls.plano.setValue(this.planoInicial());
        }
      },
      error: () => this.estadoDosPlanos.set('erro'),
    });
  }

  /** O plano atual do cliente, ou o principal no cadastro (RN-8). */
  private planoInicial(): string {
    const c = this.cliente();
    if (c) {
      return c.plano?.id ?? '';
    }
    return this.planos().find((p) => p.principal && p.ativo)?.id ?? '';
  }

  protected confirmarPlano(): void {
    this.planoConfirmado = true;
    this.confirmandoPlano.set(false);
    this.salvar();
  }

  protected descartar(): void {
    const c = this.cliente();
    this.confirmandoPlano.set(false);
    this.planoConfirmado = false;
    this.dados.setValue({
      nome: c?.nome ?? '',
      sigla: c?.sigla ?? '',
      telefone: c?.telefone ? textoDoTelefone(c.telefone) : '',
      plano: this.planoInicial(),
    });
    this.acaoDoLogo.set('manter');
    this.arquivoDoLogo.set(null);
    this.trocarPrevia(null);
    this.confirmandoRemocao.set(false);
    this.gravacao.set(LIVRE);
  }

  protected salvar(): void {
    if (!this.mudou() || this.gravacao().salvando || this.inativo()) {
      return;
    }
    const v = this.dados.getRawValue();
    const erros = errosDoCliente(v);
    if (Object.keys(erros).length > 0) {
      this.gravacao.set({ salvando: false, mensagem: null, erros });
      return;
    }
    const c = this.cliente();
    // RN-12: trocar para um plano com menos funcionalidades pede confirmação.
    if (this.avisoDoPlano() && !this.planoConfirmado) {
      this.confirmandoPlano.set(true);
      return;
    }
    this.planoConfirmado = false;
    this.gravacao.set({ ...LIVRE, salvando: true });
    const pedido = {
      nome: v.nome,
      sigla: v.sigla.toUpperCase(),
      telefone: v.telefone,
      ...(v.plano ? { plano: v.plano } : {}),
    };
    const resposta = c
      ? this.servico.salvar(c.id, { ...pedido, logo: this.acaoDoLogo(), versao: c.versao }, this.arquivoDoLogo())
      : this.servico.cadastrar(pedido, this.acaoDoLogo() === 'trocar' ? this.arquivoDoLogo() : null);
    resposta.subscribe({
      next: (salvo) => {
        this.gravacao.set(LIVRE);
        if (salvo.id === this.sessaoService.sessao()?.empresa?.id) {
          this.sessaoService.atualizarEmpresa(salvo.nome, salvo.logo, salvo.sigla);
        }
        if (!c) {
          this.avisos.mostrar({ texto: `${salvo.nome} foi cadastrado. Agora vincule os usuários.` });
          void this.router.navigate(['/plataforma/clientes', salvo.id], { replaceUrl: true });
          return;
        }
        this.cliente.set(salvo);
        this.descartar();
        this.avisos.mostrar({ texto: 'Dados do cliente salvos.' });
      },
      error: (e: HttpErrorResponse) => this.gravacao.set(falha(e)),
    });
  }

  // --- Usuários do cliente ---

  private carregarPessoas(): void {
    const c = this.cliente();
    if (!c) {
      return;
    }
    this.estadoDasPessoas.set('carregando');
    this.servico.usuarios(c.id).subscribe({
      next: (lista) => {
        this.pessoas.set(lista);
        this.estadoDasPessoas.set('pronto');
      },
      error: () => this.estadoDasPessoas.set('erro'),
    });
  }

  protected recarregarPessoas(): void {
    this.carregarPessoas();
  }

  protected vincular(): void {
    const c = this.cliente();
    if (!c || !c.ativo || this.gravacaoDoVinculo().salvando) {
      return;
    }
    const v = this.vinculo.getRawValue();
    const erros: Erros = {};
    if (!v.nome.trim()) {
      erros['nome'] = 'Informe o nome';
    }
    if (!v.email.trim()) {
      erros['email'] = 'Informe o e-mail';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) {
      erros['email'] = 'Informe um e-mail válido.';
    }
    if (!v.perfil) {
      erros['perfil'] = 'Escolha o perfil';
    }
    if (Object.keys(erros).length > 0) {
      this.gravacaoDoVinculo.set({ salvando: false, mensagem: null, erros });
      return;
    }
    this.gravacaoDoVinculo.set({ ...LIVRE, salvando: true });
    this.servico.vincular(c.id, v).subscribe({
      next: (resultado) => {
        this.gravacaoDoVinculo.set(LIVRE);
        this.vinculo.setValue({ nome: '', email: '', perfil: '' });
        this.carregarPessoas();
        if (resultado.contaNova) {
          // A senha provisória aparece uma vez só (008, RN-16): o modal não fecha por clique fora.
          this.dialogo.open(ModalUsuarioCadastrado, {
            data: resultado,
            ariaLabelledBy: 'mv-titulo-cadastrado',
            backdropClass: 'mv-veu-modal-claro',
            disableClose: true,
          });
        } else {
          this.avisos.mostrar({
            texto: `${resultado.nome} já tinha conta no Movia. O acesso a ${c.nome} foi adicionado, e a pessoa entra com a senha que já usa.`,
          });
        }
      },
      error: (e: HttpErrorResponse) => {
        const corpo = (e.error ?? {}) as { erros?: Erros };
        if (e.status === 422 && corpo.erros) {
          // O erro do perfil vem na chave da empresa (008): "acesso.<id>".
          const erros = { ...corpo.erros, perfil: corpo.erros[`acesso.${c.id}`] };
          this.gravacaoDoVinculo.set({ salvando: false, mensagem: null, erros });
          return;
        }
        this.gravacaoDoVinculo.set(falha(e));
      },
    });
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }

  private trocarPrevia(endereco: string | null): void {
    const anterior = this.previaDoLogo();
    if (anterior) {
      URL.revokeObjectURL(anterior);
    }
    this.previaDoLogo.set(endereco);
  }
}

/** A resposta de erro da gravação: campos (422), conflito (409), storage (503) ou sem conexão. */
function falha(e: HttpErrorResponse): Gravacao {
  const corpo = (e.error ?? {}) as { title?: string; erros?: Erros };
  if (e.status === 422 && corpo.erros) {
    return { salvando: false, mensagem: null, erros: corpo.erros };
  }
  if (e.status === 409 || e.status === 503) {
    return { salvando: false, mensagem: corpo.title ?? SEM_CONEXAO, erros: {} };
  }
  if (e.status === 403) {
    return { salvando: false, mensagem: 'Só o admin do sistema cadastra clientes.', erros: {} };
  }
  return { salvando: false, mensagem: SEM_CONEXAO, erros: {} };
}
