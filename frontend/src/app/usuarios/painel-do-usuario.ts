import { DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';

import { normalizar } from '../compartilhado/texto';
import { SessaoService } from '../nucleo/sessao';
import {
  EMAIL,
  EmpresaParaCadastro,
  PERFIS_PADRAO_DO_CADASTRO,
  PerfilDoCadastro,
  ResultadoDoCadastro,
  UsuariosService,
  marcarPerfil,
  rotuloDosPerfis,
  temPerfil,
} from './usuarios';

type Campo = 'nome' | 'email';

/**
 * Painel lateral "Novo usuário" (demanda 008, no padrão do painel "Novo ônibus" da 006). O admin
 * da empresa escolhe só o perfil na empresa da sessão; o admin do sistema marca uma ou mais
 * empresas ativas, com um perfil em cada (RN-9). Valida com as mesmas mensagens do servidor, que
 * valida tudo de novo. "Já tem acesso" só aparece depois de salvar, porque a tela não conhece as
 * contas.
 */
@Component({
  selector: 'mv-painel-do-usuario',
  imports: [ReactiveFormsModule],
  templateUrl: './painel-do-usuario.html',
  // Mesmos estilos do painel do ônibus (006), mais o bloco "Acesso às empresas".
  styleUrls: ['../frota/painel-do-onibus.scss', './painel-do-usuario.scss'],
})
export class PainelDoUsuario implements OnInit {
  private readonly dialogo = inject<DialogRef<ResultadoDoCadastro>>(DialogRef);
  private readonly servico = inject(UsuariosService);
  private readonly empresaDaSessao = inject(SessaoService).sessao()?.empresa?.id;

  /** Os perfis oferecidos em cada empresa (050b, RN-9): os da API; sem eles, os padrão. */
  protected readonly perfis = signal<readonly PerfilDoCadastro[]>(PERFIS_PADRAO_DO_CADASTRO);
  protected readonly temPerfil = temPerfil;
  protected readonly rotuloDosPerfis = rotuloDosPerfis;

  /** Com o Administrador marcado, os outros ficam desmarcados e desabilitados (050b, RN-10). */
  protected bloqueado(marcados: string, p: PerfilDoCadastro): boolean {
    return !p.administrador && temPerfil(marcados, 'administrador');
  }

  protected readonly form = inject(NonNullableFormBuilder).group({ nome: '', email: '' });
  private readonly valores = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  protected readonly carregando = signal(true);
  protected readonly falhaAoCarregar = signal(false);
  protected readonly empresas = signal<EmpresaParaCadastro[]>([]);
  /** Admin do sistema: várias empresas, com caixa de seleção e busca (RN-9). */
  protected readonly escolheEmpresas = signal(false);
  protected readonly buscaDeEmpresa = signal('');
  protected readonly empresasVisiveis = computed(() => {
    const busca = normalizar(this.buscaDeEmpresa());
    return busca === ''
      ? this.empresas()
      : this.empresas().filter((e) => normalizar(`${e.codigo} ${e.nome}`).includes(busca));
  });

  /**
   * A caixa "Admin Movia (acesso a todos os clientes)", só para o admin Movia (050c, RN-6): marcada, a seção de
   * clientes e perfis fica desabilitada, e a pessoa recebe a marca sem vínculo.
   */
  protected readonly adminMovia = signal(false);

  /** Empresas marcadas, com o perfil escolhido em cada uma ('' = ainda sem perfil). */
  protected readonly marcadas = signal<ReadonlyMap<string, string>>(new Map());

  private readonly tocados = signal<ReadonlySet<Campo>>(new Set());
  protected readonly tentouSalvar = signal(false);
  protected readonly salvando = signal(false);
  protected readonly errosDoServidor = signal<Record<string, string>>({});
  protected readonly falha = signal<string | null>(null);

  /** Mensagens da RN-11, as mesmas do servidor. */
  private readonly erros = computed<Record<string, string>>(() => {
    const v = { ...this.form.getRawValue(), ...this.valores() };
    const erros: Record<string, string> = {};
    const nome = (v.nome ?? '').trim();
    const email = (v.email ?? '').trim().toLowerCase();
    if (!nome) {
      erros['nome'] = 'Informe o nome';
    } else if (nome.length > 120) {
      erros['nome'] = 'Use até 120 caracteres';
    }
    if (!email) {
      erros['email'] = 'Informe o e-mail';
    } else if (email.length > 254 || !EMAIL.test(email)) {
      erros['email'] = 'Informe um e-mail válido.';
    }
    if (this.adminMovia()) {
      // O admin Movia acessa todos os clientes, sem vínculo (050c, RN-6).
      return erros;
    }
    if (this.marcadas().size === 0) {
      erros['acessos'] = 'Escolha pelo menos uma empresa';
    }
    for (const [empresaId, perfil] of this.marcadas()) {
      if (!perfil) {
        erros[`acesso.${empresaId}`] = 'Escolha pelo menos um perfil';
      }
    }
    return erros;
  });

  protected readonly temErro = computed(() => Object.keys(this.erros()).length > 0);
  protected readonly temErroDoServidor = computed(
    () => Object.keys(this.errosDoServidor()).length > 0,
  );

  ngOnInit(): void {
    this.carregarEmpresas();
  }

  protected carregarEmpresas(): void {
    this.carregando.set(true);
    this.falhaAoCarregar.set(false);
    this.servico.empresas().subscribe({
      next: ({ escolhe, empresas, perfis }) => {
        this.empresas.set(empresas);
        if (perfis?.length) {
          this.perfis.set(perfis);
        }
        this.escolheEmpresas.set(escolhe);
        // A empresa da sessão vem marcada; para o admin da empresa, é a única (RN-9).
        const daSessao =
          empresas.find((e) => e.id === this.empresaDaSessao) ??
          (empresas.length === 1 ? empresas[0] : undefined);
        this.marcadas.set(new Map(daSessao ? [[daSessao.id, '']] : []));
        this.carregando.set(false);
      },
      error: () => {
        this.falhaAoCarregar.set(true);
        this.carregando.set(false);
      },
    });
  }

  protected erroDe(chave: string): string | null {
    const servidor = this.errosDoServidor()[chave];
    if (servidor) {
      return servidor;
    }
    const mostrar = this.tentouSalvar() || this.tocados().has(chave as Campo);
    return mostrar ? (this.erros()[chave] ?? null) : null;
  }

  protected tocou(campo: Campo): void {
    this.tocados.set(new Set([...this.tocados(), campo]));
  }

  protected digitou(campo: Campo): void {
    if (campo === 'email') {
      // Outro e-mail: os avisos de "já tem acesso" e de conta desativada deixam de valer.
      this.limparErrosDoServidor((chave) => chave === 'email' || chave.startsWith('acesso.'));
    }
    this.limparErrosDoServidor((chave) => chave === campo);
    this.falha.set(null);
  }

  protected estaMarcada(empresaId: string): boolean {
    return this.marcadas().has(empresaId);
  }

  protected perfilDe(empresaId: string): string {
    return this.marcadas().get(empresaId) ?? '';
  }

  protected alternar(empresaId: string, marcar: boolean): void {
    const novas = new Map(this.marcadas());
    if (marcar) {
      novas.set(empresaId, novas.get(empresaId) ?? '');
    } else {
      novas.delete(empresaId);
    }
    this.marcadas.set(novas);
    this.limparErrosDoServidor((chave) => chave === 'acessos' || chave === `acesso.${empresaId}`);
    this.falha.set(null);
  }

  protected clicouNaCaixa(empresaId: string, evento: Event): void {
    this.alternar(empresaId, (evento.target as HTMLInputElement).checked);
  }

  protected escolherPerfil(empresaId: string, codigo: string, marcar: boolean): void {
    const perfil = marcarPerfil(this.marcadas().get(empresaId) ?? '', codigo, marcar);
    this.marcadas.set(new Map([...this.marcadas(), [empresaId, perfil]]));
    this.limparErrosDoServidor((chave) => chave === `acesso.${empresaId}`);
    this.falha.set(null);
  }

  protected marcouAdminMovia(evento: Event): void {
    this.adminMovia.set((evento.target as HTMLInputElement).checked);
    this.limparErrosDoServidor((chave) => chave === 'acessos' || chave.startsWith('acesso.'));
    this.falha.set(null);
  }

  protected buscarEmpresa(evento: Event): void {
    this.buscaDeEmpresa.set((evento.target as HTMLInputElement).value);
  }

  protected cancelar(): void {
    this.dialogo.close();
  }

  protected salvar(): void {
    if (this.salvando() || this.carregando() || this.falhaAoCarregar()) {
      return;
    }
    this.tentouSalvar.set(true);
    if (this.temErro()) {
      return;
    }
    const { nome, email } = this.form.getRawValue();
    this.salvando.set(true);
    this.falha.set(null);
    this.servico
      .cadastrar({
        nome: nome.trim(),
        email: email.trim().toLowerCase(),
        acessos: this.adminMovia()
          ? []
          : [...this.marcadas()].map(([empresaId, perfil]) => ({
              empresaId,
              perfil: perfil.split(',')[0],
              perfis: perfil.split(','),
            })),
        ...(this.adminMovia() ? { adminMovia: true } : {}),
      })
      .subscribe({
        next: (resultado) => this.dialogo.close(resultado),
        error: (e: HttpErrorResponse) => this.recusado(e),
      });
  }

  /** O painel continua aberto com o que foi digitado (RN-17). */
  private recusado(erro: HttpErrorResponse): void {
    this.salvando.set(false);
    const corpo = erro.error as { title?: string; erros?: Record<string, string> } | null;
    if (erro.status === 422 && corpo?.erros) {
      this.errosDoServidor.set(corpo.erros);
      return;
    }
    if ((erro.status === 403 || erro.status === 422) && corpo?.title) {
      this.falha.set(corpo.title);
      return;
    }
    this.falha.set('Não foi possível salvar agora. Verifique sua conexão e tente de novo.');
  }

  private limparErrosDoServidor(apagar: (chave: string) => boolean): void {
    const atuais = this.errosDoServidor();
    if (Object.keys(atuais).some(apagar)) {
      this.errosDoServidor.set(
        Object.fromEntries(Object.entries(atuais).filter(([chave]) => !apagar(chave))),
      );
    }
  }
}
