import {
  AfterViewInit,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import {
  DadosDaCobranca,
  linkDoWhatsapp,
  mensagem,
  textoDaCobranca,
  tituloDaCobranca,
} from './cobranca';
import { FinanceiroService, Tom, UltimaCobranca } from './financeiro';

/** O que a aba aberta no clique precisa ter (a janela do navegador ou um dublê nos testes). */
type Aba = Pick<Window, 'close'> & { location: { href: string }; opener: unknown };

/**
 * O modal "Cobrar a NF 1.282 do Diego?" (demanda 030d, RN-6 e RN-7; design `Financeiro.dc.html`, modal
 * COBRANÇA): o tom, a prévia no balão do WhatsApp e "Aprovar e enviar", que registra a cobrança e só depois
 * leva ao `wa.me`. A aba é aberta em branco no clique (o navegador bloqueia aba aberta depois de uma
 * chamada) e fechada se o registro falhar. Esc e "Voltar" fecham sem gravar (o Esc é tratado na tela).
 */
@Component({
  selector: 'mv-modal-de-cobranca',
  templateUrl: './modal-de-cobranca.html',
  styleUrl: './modal-de-cobranca.scss',
})
export class ModalDeCobranca implements AfterViewInit {
  private readonly servico = inject(FinanceiroService);

  readonly dados = input.required<DadosDaCobranca>();
  readonly fechar = output<void>();
  readonly cobrada = output<UltimaCobranca>();

  protected readonly tons: { chave: Tom; rotulo: string }[] = [
    { chave: 'cordial', rotulo: 'Cordial' },
    { chave: 'direto', rotulo: 'Direto' },
  ];
  protected readonly tom = signal<Tom>('cordial');
  protected readonly enviando = signal(false);
  protected readonly erro = signal<string | null>(null);

  protected readonly titulo = computed(() => tituloDaCobranca(this.dados()));
  protected readonly texto = computed(() => textoDaCobranca(this.dados()));
  protected readonly mensagem = computed(() => mensagem(this.tom(), this.dados()));

  private readonly primeiroBotao = viewChild<ElementRef<HTMLButtonElement>>('botaoDoTom');

  ngAfterViewInit(): void {
    this.primeiroBotao()?.nativeElement.focus();
  }

  protected escolher(tom: Tom): void {
    if (!this.enviando()) this.tom.set(tom);
  }

  /** RN-7: registra, e só então abre o WhatsApp; um clique só vale enquanto a chamada não volta. */
  protected aprovar(): void {
    if (this.enviando()) return;
    this.enviando.set(true);
    this.erro.set(null);
    const d = this.dados();
    const tom = this.tom();
    const texto = this.mensagem();
    const link = linkDoWhatsapp(d.telefone, texto);
    const aba = window.open('', '_blank') as Aba | null;
    if (aba) aba.opener = null;
    this.servico.cobrar(d.contaId, tom, texto).subscribe({
      next: (cobranca) => {
        if (aba) {
          aba.location.href = link;
        } else {
          window.open(link, '_blank', 'noopener');
        }
        this.enviando.set(false);
        this.cobrada.emit(cobranca);
      },
      error: () => {
        aba?.close();
        this.enviando.set(false);
        this.erro.set('Não foi possível registrar a cobrança. Tente de novo.');
      },
    });
  }
}
