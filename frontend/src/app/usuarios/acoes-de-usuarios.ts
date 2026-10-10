import { Dialog } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AvisosService } from '../compartilhado/avisos';
import { SessaoService } from '../nucleo/sessao';
import { DadosDoModalDesativar, ModalDesativarAcesso } from './modal-desativar-acesso';
import { ModalGerarSenha } from './modal-gerar-senha';
import { ModalNovaSenhaProvisoria } from './modal-nova-senha-provisoria';
import { ModalUsuarioCadastrado } from './modal-usuario-cadastrado';
import { PainelDoUsuario } from './painel-do-usuario';
import { PainelEditarUsuario } from './painel-editar-usuario';
import {
  NovaSenhaProvisoria,
  PessoaDaEmpresa,
  ROTULO_DO_PERFIL,
  ResultadoDaEdicao,
  ResultadoDoCadastro,
  UsuariosService,
} from './usuarios';

export const AVISO_DE_CONTA_EXISTENTE =
  'Este e-mail já tinha conta no Movia. O acesso foi adicionado, e a pessoa entra com a senha que já usa.';

/**
 * Ações do cadastro de usuários (demanda 008): abre o painel e, ao salvar, o modal da senha
 * provisória (conta nova) ou o aviso de conta existente (RN-14 e RN-17). Devolve se algo mudou.
 * A nova senha provisória (demanda 009) pede confirmação e mostra a senha uma vez. Editar,
 * desativar e reativar o acesso são da demanda 010.
 */
@Injectable({ providedIn: 'root' })
export class AcoesDeUsuarios {
  private readonly dialogo = inject(Dialog);
  private readonly overlay = inject(Overlay);
  private readonly avisos = inject(AvisosService);
  private readonly sessao = inject(SessaoService).sessao;
  private readonly servico = inject(UsuariosService);

  async novo(): Promise<boolean> {
    const ref = this.dialogo.open<ResultadoDoCadastro>(PainelDoUsuario, {
      ariaLabelledBy: 'mv-titulo-painel',
      positionStrategy: this.overlay.position().global().top('0').right('0'),
      width: 'min(620px, 100vw)',
      height: '100vh',
      backdropClass: 'mv-veu-painel',
    });
    const resultado = await firstValueFrom(ref.closed);
    if (!resultado) {
      return false;
    }
    if (resultado.contaNova) {
      // Não fecha por clique fora nem por Esc: só em "Fechar" (RN-16).
      const modal = this.dialogo.open(ModalUsuarioCadastrado, {
        data: resultado,
        ariaLabelledBy: 'mv-titulo-cadastrado',
        backdropClass: 'mv-veu-modal-claro',
        disableClose: true,
      });
      await firstValueFrom(modal.closed);
    } else {
      this.avisos.mostrar({ texto: textoDaContaExistente(resultado, this.sessao()?.empresa?.id) });
    }
    return true;
  }

  /** Painel "Editar" (010, RN-5 e RN-11). Devolve se algo mudou. */
  async editar(pessoa: PessoaDaEmpresa): Promise<boolean> {
    const ref = this.dialogo.open<ResultadoDaEdicao, PessoaDaEmpresa>(PainelEditarUsuario, {
      data: pessoa,
      ariaLabelledBy: 'mv-titulo-painel',
      positionStrategy: this.overlay.position().global().top('0').right('0'),
      width: 'min(620px, 100vw)',
      height: '100vh',
      backdropClass: 'mv-veu-painel',
    });
    const resultado = await firstValueFrom(ref.closed);
    if (!resultado) {
      return false;
    }
    const n = resultado.mudancas;
    this.avisos.mostrar({
      texto:
        n === 0
          ? `Nada mudou em ${pessoa.nome}.`
          : `Alterações de ${pessoa.nome} salvas e registradas no histórico (${n} ${n === 1 ? 'mudança' : 'mudanças'}).`,
    });
    return n > 0;
  }

  /** Modal "Desativar acesso" com motivo (010, RN-12). Devolve se desativou. */
  async desativar(pessoa: PessoaDaEmpresa): Promise<boolean> {
    const ref = this.dialogo.open<string, DadosDoModalDesativar>(ModalDesativarAcesso, {
      data: { pessoa, empresa: this.sessao()?.empresa?.nome ?? 'esta empresa' },
      ariaLabelledBy: 'mv-titulo-desativar-acesso',
      backdropClass: 'mv-veu-modal-claro',
    });
    const nome = await firstValueFrom(ref.closed);
    if (!nome) {
      return false;
    }
    this.avisos.mostrar({ texto: `O acesso de ${pessoa.nome} foi desativado.` });
    return true;
  }

  /** "Reativar acesso", sem motivo, como o "Reativar" da 006 (010, RN-15). Devolve se reativou. */
  async reativar(pessoa: PessoaDaEmpresa): Promise<boolean> {
    try {
      await firstValueFrom(this.servico.reativar(pessoa.id));
      this.avisos.mostrar({ texto: `O acesso de ${pessoa.nome} foi reativado.` });
      return true;
    } catch (e) {
      const titulo = ((e as { error?: { title?: string } }).error ?? null)?.title;
      const status = (e as { status?: number }).status ?? 0;
      this.avisos.mostrar({
        texto:
          titulo && status >= 400 && status < 500
            ? titulo
            : `Não foi possível reativar o acesso de ${pessoa.nome} agora. Tente de novo.`,
      });
      return false;
    }
  }

  /** Confirmação (RN-9 da 009) e, ao gerar, o modal com a senha (RN-10). Devolve se gerou. */
  async gerarSenha(pessoa: PessoaDaEmpresa): Promise<boolean> {
    const confirmacao = this.dialogo.open<NovaSenhaProvisoria, PessoaDaEmpresa>(ModalGerarSenha, {
      data: pessoa,
      ariaLabelledBy: 'mv-titulo-gerar-senha',
      backdropClass: 'mv-veu-modal-claro',
    });
    const gerada = await firstValueFrom(confirmacao.closed);
    if (!gerada) {
      return false;
    }
    // Como o da 008: não fecha por clique fora nem por Esc, só em "Fechar".
    const modal = this.dialogo.open(ModalNovaSenhaProvisoria, {
      data: gerada,
      ariaLabelledBy: 'mv-titulo-nova-senha',
      backdropClass: 'mv-veu-modal-claro',
      disableClose: true,
    });
    await firstValueFrom(modal.closed);
    return true;
  }
}

/**
 * O aviso da RN-14. Se a empresa da sessão ficou de fora (admin do sistema), a pessoa não aparece
 * nesta lista, então o aviso diz em quais empresas o acesso entrou (RN-17).
 */
export function textoDaContaExistente(
  resultado: ResultadoDoCadastro,
  empresaDaSessao?: string,
): string {
  if (resultado.acessos.some((a) => a.empresaId === empresaDaSessao)) {
    return AVISO_DE_CONTA_EXISTENTE;
  }
  const onde = resultado.acessos
    .map((a) => `${a.codigo} · ${a.nome} — ${ROTULO_DO_PERFIL[a.perfil]}`)
    .join('; ');
  return `${AVISO_DE_CONTA_EXISTENTE} Empresas: ${onde}.`;
}
