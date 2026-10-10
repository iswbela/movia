import { Dialog } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AvisosService } from '../compartilhado/avisos';
import { SessaoService } from '../nucleo/sessao';
import { ModalGerarSenha } from './modal-gerar-senha';
import { ModalNovaSenhaProvisoria } from './modal-nova-senha-provisoria';
import { ModalUsuarioCadastrado } from './modal-usuario-cadastrado';
import { PainelDoUsuario } from './painel-do-usuario';
import {
  NovaSenhaProvisoria,
  PessoaDaEmpresa,
  ROTULO_DO_PERFIL,
  ResultadoDoCadastro,
} from './usuarios';

export const AVISO_DE_CONTA_EXISTENTE =
  'Este e-mail já tinha conta no Movia. O acesso foi adicionado, e a pessoa entra com a senha que já usa.';

/**
 * Ações do cadastro de usuários (demanda 008): abre o painel e, ao salvar, o modal da senha
 * provisória (conta nova) ou o aviso de conta existente (RN-14 e RN-17). Devolve se algo mudou.
 * A nova senha provisória (demanda 009) pede confirmação e mostra a senha uma vez.
 */
@Injectable({ providedIn: 'root' })
export class AcoesDeUsuarios {
  private readonly dialogo = inject(Dialog);
  private readonly overlay = inject(Overlay);
  private readonly avisos = inject(AvisosService);
  private readonly sessao = inject(SessaoService).sessao;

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
