import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { IconeDoMenu } from './icone-do-menu';
import { acessoDoMenu } from '../nucleo/permissoes-de-teste';
import { MENU, maisDoAcesso, menuDoAcesso } from './menu';

@Component({
  imports: [IconeDoMenu],
  template: `<mv-icone-do-menu nome="configuracoes" /><mv-icone-do-menu nome="ponto" />`,
})
class Anfitriao {}

describe('Ícone do menu (056)', () => {
  it('CA-9/RN-10: "configuracoes" é a engrenagem, no traço, tamanho e cor dos outros ícones', () => {
    const fixture = TestBed.createComponent(Anfitriao);
    fixture.detectChanges();
    const [engrenagem, outro] = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('svg'));
    expect(engrenagem.querySelector('path.engrenagem')).not.toBeNull();
    expect(engrenagem.querySelector('circle')!.getAttribute('r')).toBe('3');
    for (const atributo of ['width', 'height', 'stroke', 'stroke-width', 'fill']) {
      expect(engrenagem.getAttribute(atributo)).toBe(outro.getAttribute(atributo));
    }
  });

  it('CA-9: o item Configurações do menu lateral e da gaveta "Mais" usa o ícone configuracoes', () => {
    const lateral = menuDoAcesso(acessoDoMenu('administrador'), MENU).find((i) => i.rotulo === 'Configurações')!;
    expect(lateral.icone).toBe('configuracoes');
    const mais = maisDoAcesso(acessoDoMenu('administrador'), MENU).find((i) => i.rotulo === 'Configurações')!;
    expect(mais.icone).toBe('configuracoes');
  });
});
