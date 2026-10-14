import { Component, input } from '@angular/core';

import { Aplicada } from './solucao';

/**
 * O fim do "Resolver agora" (016c, RN-6): a mensagem final ("✓ Pronto — …", 041 RN-10) e, quando há mensagens,
 * cada uma com o link do WhatsApp (o Movia não envia sozinho, como na 015c). Os botões ficam com quem chama.
 */
@Component({
  selector: 'mv-solucao-aplicada',
  template: `
    <p class="feito" role="status">{{ aplicada().mensagem }}</p>
    @if (mensagens().length > 0) {
      <p class="nota">Abra cada conversa e envie a mensagem:</p>
      <ul class="mensagens">
        @for (m of mensagens(); track m.para) {
          <li>
            <span class="para">{{ m.para }}</span>
            @if (m.whatsapp) {
              <a [href]="m.whatsapp" target="_blank" rel="noopener">Abrir no WhatsApp</a>
            } @else {
              <span class="sem-telefone">Sem telefone no cadastro</span>
            }
          </li>
        }
      </ul>
    }
  `,
  styles: `
    .feito {
      margin: 16px 0 0;
      padding: 12px 14px;
      border-radius: 12px;
      background: var(--mv-lista-ativo-fundo);
      color: var(--mv-lista-ativo-texto);
      font: 600 15px/1.4 var(--mv-fonte);
    }
    .nota {
      margin: 12px 0 4px;
      color: var(--mv-lista-apoio);
      font: 400 14px/1.4 var(--mv-fonte);
    }
    .mensagens {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      padding: 8px 0;
      border-bottom: 1px solid var(--mv-lista-divisor);
      font: 400 15px/1.4 var(--mv-fonte);
    }
    .para {
      font-weight: 600;
    }
    a {
      color: var(--mv-lista-ativo-texto);
      font-weight: 600;
    }
    .sem-telefone {
      color: var(--mv-lista-apoio);
    }
  `,
})
export class SolucaoAplicada {
  readonly aplicada = input.required<Aplicada>();

  protected mensagens() {
    return [...this.aplicada().motoristas, ...this.aplicada().clientes];
  }
}
