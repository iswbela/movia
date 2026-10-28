import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';

import { normalizar } from '../compartilhado/texto';
import { SessaoService } from '../nucleo/sessao';
import { dataEHora } from '../frota/onibus';
import {
  AcessoDoPainel,
  DICA_DO_EMAIL,
  DICA_NOME_SO_PELO_SUPORTE,
  EntradaDoHistorico,
  PERFIS_PADRAO_DO_CADASTRO,
  PainelDeEdicao,
  PerfilDoCadastro,
  PessoaDaEmpresa,
  ROTULO_DO_PERFIL,
  ResultadoDaEdicao,
  UsuariosService,
  linhasDaEntrada,
  marcarPerfil,
  rotuloDosPerfis,
  empresaDaLinha,
  temPerfil,
} from './usuarios';

export const FALHA_AO_SALVAR =
  'Não foi possível salvar agora. Verifique sua conexão e tente de novo.';

/**
 * Painel "Editar Edson Pires" (demanda 010, RN-5 a RN-11 e RN-18), no padrão do painel da 008: nome,
 * e-mail só para leitura, acesso às empresas e o "Histórico de alterações". O admin da empresa vê
 * só a linha da empresa da sessão; o admin do sistema vê todas as empresas ativas e pode dar acesso
 * a outras. Valida com as mesmas mensagens do servidor, que valida tudo de novo.
 */
@Component({
  selector: 'mv-painel-editar-usuario',
  templateUrl: './painel-editar-usuario.html',
  // Mesmos estilos do painel do ônibus (006) e do "Novo usuário" (008), mais o histórico.
  styleUrls: [
    '../frota/painel-do-onibus.scss',
    './painel-do-usuario.scss',
    './painel-editar-usuario.scss',
  ],
})
export class PainelEditarUsuario implements OnInit {
  protected readonly pessoa = inject<PessoaDaEmpresa>(DIALOG_DATA);
  private readonly dialogo = inject<DialogRef<ResultadoDaEdicao>>(DialogRef);
  private readonly servico = inject(UsuariosService);
  /** O painel abre a partir do cliente da linha (050c, RN-8). */
  private readonly empresa = empresaDaLinha(
    this.pessoa,
    inject(SessaoService).sessao()?.empresa?.id,
  );

  protected readonly dicaDoEmail = DICA_DO_EMAIL;
  protected readonly dicaDoNome = DICA_NOME_SO_PELO_SUPORTE;
  /** Os perfis oferecidos em cada empresa (050b, RN-9): os da API; sem eles, os padrão. */
  protected readonly perfis = signal<readonly PerfilDoCadastro[]>(PERFIS_PADRAO_DO_CADASTRO);
  protected readonly temPerfil = temPerfil;
  protected readonly rotuloDosPerfis = rotuloDosPerfis;

  /** Com o Administrador marcado, os outros ficam desmarcados e desabilitados (050b, RN-10). */
  protected bloqueado(marcados: string, p: PerfilDoCadastro): boolean {
    return !p.administrador && temPerfil(marcados, 'administrador');
  }
  protected readonly rotuloDoPerfil = ROTULO_DO_PERFIL;

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly dados = signal<PainelDeEdicao | null>(null);
  protected readonly nome = signal('');
  /** Perfil escolhido por empresa: as que já têm acesso ativo e as marcadas agora ('' = sem perfil). */
  protected readonly escolhas = signal<ReadonlyMap<string, string>>(new Map());
  protected readonly buscaDeEmpresa = signal('');

  protected readonly tentouSalvar = signal(false);
  protected readonly salvando = signal(false);
  protected readonly errosDoServidor = signal<Record<string, string>>({});
  protected readonly falha = signal<string | null>(null);

  protected readonly historico = signal<EntradaDoHistorico[]>([]);
  protected readonly estadoDoHistorico = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly temMaisHistorico = signal(false);
  private paginaDoHistorico = 0;

  protected readonly empresasVisiveis = computed(() => {
    const acessos = this.dados()?.acessos ?? [];
    const busca = normalizar(this.buscaDeEmpresa());
    return busca === ''
      ? acessos
      : acessos.filter((a) => normalizar(`${a.codigo} ${a.nome}`).includes(busca));
  });

  /** Mensagens da 008 (RN-11), as mesmas do servidor. */
  private readonly erros = computed<Record<string, string>>(() => {
    const erros: Record<string, string> = {};
    const nome = this.nome().trim();
    if (!nome) {
      erros['nome'] = 'Informe o nome';
    } else if (nome.length > 120) {
      erros['nome'] = 'Use até 120 caracteres';
    }
    for (const [empresaId, perfil] of this.escolhas()) {
      if (!perfil) {
        erros[`acesso.${empresaId}`] = 'Escolha pelo menos um perfil';
      }
    }
    return erros;
  });
  protected readonly temErro = computed(() => Object.keys(this.erros()).length > 0);

  ngOnInit(): void {
    this.carregar();
    this.recarregarHistorico();
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.painel(this.pessoa.id, this.empresa).subscribe({
      next: (dados) => {
        if (dados.perfis?.length) {
          this.perfis.set(dados.perfis);
        }
        this.dados.set(dados);
        this.nome.set(dados.nome);
        this.escolhas.set(
          new Map(
            dados.acessos
              .filter((a) => a.situacao === 'ativo')
              .map(
                (a) =>
                  [
                    a.empresaId,
                    (a.perfis?.length ? a.perfis : a.perfil ? [a.perfil] : []).join(','),
                  ] as const,
              ),
          ),
        );
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected erroDe(chave: string): string | null {
    const servidor = this.errosDoServidor()[chave];
    if (servidor) {
      return servidor;
    }
    return this.tentouSalvar() ? (this.erros()[chave] ?? null) : null;
  }

  protected digitouNome(evento: Event): void {
    this.nome.set((evento.target as HTMLInputElement).value);
    this.limparErrosDoServidor((chave) => chave === 'nome');
    this.falha.set(null);
  }

  protected marcada(acesso: AcessoDoPainel): boolean {
    return this.escolhas().has(acesso.empresaId);
  }

  protected perfilDe(empresaId: string): string {
    return this.escolhas().get(empresaId) ?? '';
  }

  /** Só as empresas sem acesso se marcam e desmarcam; tirar o acesso é "Desativar acesso" (RN-7). */
  protected clicouNaCaixa(acesso: AcessoDoPainel, evento: Event): void {
    if (acesso.situacao !== 'sem_acesso') {
      return;
    }
    const novas = new Map(this.escolhas());
    if ((evento.target as HTMLInputElement).checked) {
      novas.set(acesso.empresaId, '');
    } else {
      novas.delete(acesso.empresaId);
    }
    this.escolhas.set(novas);
    this.limparErrosDoServidor((chave) => chave === `acesso.${acesso.empresaId}`);
    this.falha.set(null);
  }

  protected escolherPerfil(empresaId: string, codigo: string, marcar: boolean): void {
    const perfil = marcarPerfil(this.escolhas().get(empresaId) ?? '', codigo, marcar);
    this.escolhas.set(new Map([...this.escolhas(), [empresaId, perfil]]));
    this.limparErrosDoServidor((chave) => chave === `acesso.${empresaId}`);
    this.falha.set(null);
  }

  protected buscarEmpresa(evento: Event): void {
    this.buscaDeEmpresa.set((evento.target as HTMLInputElement).value);
  }

  protected cancelar(): void {
    this.dialogo.close();
  }

  protected salvar(): void {
    const dados = this.dados();
    if (!dados || this.salvando()) {
      return;
    }
    this.tentouSalvar.set(true);
    if (this.temErro()) {
      return;
    }
    const versoes = new Map(dados.acessos.map((a) => [a.empresaId, a.versao]));
    this.salvando.set(true);
    this.falha.set(null);
    this.servico
      .editar(
        dados.id,
        {
          versao: dados.versao,
          nome: this.nome().trim(),
          acessos: [...this.escolhas()].map(([empresaId, perfil]) => ({
            empresaId,
            perfil: perfil.split(',')[0],
            perfis: perfil.split(','),
            versao: versoes.get(empresaId) ?? null,
          })),
        },
        this.empresa,
      )
      .subscribe({
        next: (resultado) => this.dialogo.close(resultado),
        error: (e: HttpErrorResponse) => this.recusado(e),
      });
  }

  /** O painel continua aberto com o que foi digitado (RN-11). */
  private recusado(erro: HttpErrorResponse): void {
    this.salvando.set(false);
    const corpo = erro.error as { title?: string; erros?: Record<string, string> } | null;
    if (erro.status === 422 && corpo?.erros) {
      this.errosDoServidor.set(corpo.erros);
      this.falha.set('Corrija os campos marcados para continuar.');
      return;
    }
    if ([403, 404, 409, 422].includes(erro.status) && corpo?.title) {
      this.falha.set(corpo.title);
      return;
    }
    this.falha.set(FALHA_AO_SALVAR);
  }

  private limparErrosDoServidor(apagar: (chave: string) => boolean): void {
    const atuais = this.errosDoServidor();
    if (Object.keys(atuais).some(apagar)) {
      this.errosDoServidor.set(
        Object.fromEntries(Object.entries(atuais).filter(([chave]) => !apagar(chave))),
      );
    }
  }

  // --- Histórico de alterações (RN-18) ---

  protected quemEQuando(entrada: EntradaDoHistorico): string {
    return `${entrada.autorNome} · ${dataEHora(entrada.ocorridoEm)}`;
  }

  protected linhasDaEntrada(entrada: EntradaDoHistorico): string[] {
    return linhasDaEntrada(entrada);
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
    this.servico.historico(this.pessoa.id, this.paginaDoHistorico, this.empresa).subscribe({
      next: (p) => {
        this.historico.set([...this.historico(), ...p.itens]);
        this.temMaisHistorico.set(p.temMais);
        this.estadoDoHistorico.set('pronto');
      },
      error: () => this.estadoDoHistorico.set('erro'),
    });
  }
}
