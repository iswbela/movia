import { AfterViewInit, Directive, ElementRef, inject } from '@angular/core';

/** Põe o foco no campo quando ele aparece (a busca do passo 2, 041 RN-3: "foco automático"). */
@Directive({ selector: '[mvFocoAoAparecer]' })
export class FocoAoAparecer implements AfterViewInit {
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);

  ngAfterViewInit(): void {
    this.elemento.nativeElement.focus();
  }
}
