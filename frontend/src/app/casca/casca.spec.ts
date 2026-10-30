import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { AlertasService } from '../alertas/alertas-api';
import { Sessao, SessaoService } from '../nucleo/sessao';
import { AvisarUmProblema } from '../pendencias/avisar-um-problema';
import { Casca } from './casca';
import { MENU, iniciais, menuDoAcesso } from './menu';
import { acessoDeTeste, acessoDoMenu } from '../nucleo/permissoes-de-teste';

@Component({ template: '<h1>Início</h1>' })
class InicioFalso {}

function sessao(nome: string, codigo: string, rotulo: string, acessaGestao = true): Sessao {
  return {
    usuario: { nome },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo, acessaGestao }, ...acessoDeTeste(codigo),
    empresas: [],
    contato: acessaGestao ? null : 'Sr. Lessa',
  };
}

const DIRETOR = sessao('Sr. Lessa', 'diretor', 'Diretor');

describe('Casca do sistema', () => {
  let fixture: ComponentFixture<Casca>;
  let http: HttpTestingController;
  let router: Router;
  let tela: HTMLElement;

  async function montar(s: Sessao) {
    await TestBed.configureTestingModule({
      imports: [Casca],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'inicio', component: InicioFalso },
          { path: 'financeiro/medicoes/:id', component: InicioFalso },
          { path: 'alertas', component: InicioFalso },
          { path: 'onibus', component: InicioFalso },
          { path: 'onibus/:id', component: InicioFalso },
          { path: 'manutencao/os/:id', component: InicioFalso },
          { path: 'linhas/:id', component: InicioFalso },
          { path: 'clientes', component: InicioFalso },
        ]),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(s);
    await router.navigateByUrl('/inicio');
    fixture = TestBed.createComponent(Casca);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const rotulos = () =>
    Array.from(tela.querySelectorAll('nav .item')).map((e) =>
      e.querySelector('.rotulo')!.childNodes[0].textContent!.trim(),
    );
  const item = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLElement>('nav .item, nav .subitem')).find((e) =>
      e.textContent!.trim().startsWith(rotulo),
    )!;

  it('CA-1/RN-1 (042 CA-1): itens na ordem do design, sem "Cadastros", com separador antes de Relatórios', async () => {
    await montar(DIRETOR);
    expect(rotulos()).toEqual([
      'Início',
      'Operação',
      'Viagens',
      'Mapa',
      'Alertas',
      'Ônibus',
      'Manutenção',
      'Operadores',
      'Ponto',
      'Clientes e linhas',
      'Financeiro',
      'Relatórios',
    ]);
    expect(tela.querySelector('nav')!.textContent).not.toContain('Cadastros');
    expect(tela.querySelector('.separador + .item')!.textContent).toContain('Relatórios');
  });

  it('CA-2: "Início" leva ao Início e fica marcado como página atual', async () => {
    await montar(DIRETOR);
    const inicio = item('Início');
    expect(inicio.getAttribute('href')).toBe('/inicio');
    expect(inicio.getAttribute('aria-current')).toBe('page');
    expect(inicio.classList).toContain('atual');
  });

  it('CA-3: nenhum item fica "Em breve": Configurações, o último, foi liberado pela 035', async () => {
    await montar(DIRETOR);
    // Alertas foi liberado pela 016a, Viagens pela 018a, Mapa pela 025, Relatórios pela 029 e
    // Configurações pela 035 (só para o administrador); Operação virou grupo com a 023 e Financeiro com a 026.
    expect(tela.querySelector('nav')!.textContent).not.toContain('Em breve');
    expect(tela.querySelector('[aria-disabled="true"]')).toBeNull();
  });

  it('042 CA-1/RN-1: Ônibus, Manutenção, Motoristas e Clientes e linhas no primeiro nível, cada um com o seu ícone', async () => {
    await montar(DIRETOR);
    const novos = ['Ônibus', 'Manutenção', 'Operadores', 'Clientes e linhas'].map((r) => item(r));
    expect(novos.map((e) => e.tagName)).toEqual(['A', 'A', 'A', 'A']);
    expect(novos.map((e) => e.getAttribute('href'))).toEqual([
      '/onibus',
      '/manutencao',
      '/operadores',
      '/clientes',
    ]);
    for (const e of novos) {
      expect(e.querySelector('mv-icone-do-menu svg')).not.toBeNull();
    }
    expect(tela.querySelector('.filhos .subitem[href="/onibus"]')).toBeNull();
  });

  it('CA-5: mostra o selo e o nome da empresa, as iniciais, o nome e o perfil', async () => {
    await montar(DIRETOR);
    expect(tela.querySelector('.selo')!.textContent).toBe('IML');
    expect(tela.querySelector('.empresa-nome')!.textContent).toContain('Irmãos Lessa');
    expect(tela.querySelector('.avatar')!.textContent).toBe('SL');
    expect(tela.querySelector('.usuario-nome')!.textContent).toBe('Sr. Lessa');
    expect(tela.querySelector('.usuario-perfil')!.textContent).toBe('Diretor');
  });

  it('CA-7: "Sair" no menu do usuário encerra a sessão e volta ao login', async () => {
    await montar(DIRETOR);
    const navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    tela.querySelector<HTMLButtonElement>('.usuario')!.click();
    await atualizar();
    const sair = document.querySelector<HTMLButtonElement>('.menu-sair')!;
    expect(document.querySelector('.menu-empresa')!.textContent).toContain('IML · Irmãos Lessa');
    sair.click();
    http.expectOne('/api/sessao/sair').flush(null, { status: 204, statusText: 'No Content' });
    await atualizar();
    expect(navegar).toHaveBeenCalledWith(['/entrar']);
  });

  it('CA-8/CA-9: Financeiro some para tráfego e manutenção e aparece para diretor e administrativo', () => {
    const rotulosDe = (perfil: string) => menuDoAcesso(acessoDoMenu(perfil)).map((i) => i.rotulo);
    expect(rotulosDe('trafego')).not.toContain('Financeiro');
    expect(rotulosDe('manutencao')).not.toContain('Financeiro');
    expect(rotulosDe('trafego')).toHaveLength(10); // sem Usuários e Configurações (008; 035, RN-1)
    expect(rotulosDe('diretor')).toContain('Financeiro');
    expect(rotulosDe('administrativo')).toContain('Financeiro');
    expect(rotulosDe('administrador')).toContain('Financeiro');
  });

  it('018a CA-5/RN-6: Viagens leva a /viagens e some para a manutenção', async () => {
    await montar(DIRETOR);
    expect(item('Viagens').getAttribute('href')).toBe('/viagens');
    expect(menuDoAcesso(acessoDoMenu('manutencao')).map((i) => i.rotulo)).not.toContain('Viagens');
    for (const perfil of ['administrador', 'diretor', 'administrativo', 'trafego']) {
      expect(menuDoAcesso(acessoDoMenu(perfil)).map((i) => i.rotulo)).toContain('Viagens');
    }
  });

  it('029 CA-5/RN-4: Relatórios leva a /relatorios e some para a manutenção, sem perder o separador', async () => {
    await montar(DIRETOR);
    expect(item('Relatórios').getAttribute('href')).toBe('/relatorios');
    expect(item('Relatórios').getAttribute('aria-disabled')).toBeNull();
    const daManutencao = menuDoAcesso(acessoDoMenu('manutencao'));
    expect(daManutencao.map((i) => i.rotulo)).not.toContain('Relatórios');
    expect(daManutencao.map((i) => i.rotulo)).not.toContain('Configurações');
    for (const perfil of ['administrador', 'diretor', 'administrativo', 'trafego']) {
      expect(menuDoAcesso(acessoDoMenu(perfil)).map((i) => i.rotulo)).toContain('Relatórios');
    }
  });

  it('025 CA-4/RN-5: Mapa leva a /mapa e some para a manutenção', async () => {
    await montar(DIRETOR);
    expect(item('Mapa').getAttribute('href')).toBe('/mapa');
    expect(item('Mapa').getAttribute('aria-disabled')).toBeNull();
    expect(menuDoAcesso(acessoDoMenu('manutencao')).map((i) => i.rotulo)).not.toContain('Mapa');
    for (const perfil of ['administrador', 'diretor', 'administrativo', 'trafego']) {
      expect(menuDoAcesso(acessoDoMenu(perfil)).map((i) => i.rotulo)).toContain('Mapa');
    }
  });

  it('023: o grupo Operação tem Ocorrências, que leva a /ocorrencias, para os 5 perfis da gestão', async () => {
    await montar(DIRETOR);
    const grupo = item('Operação') as HTMLButtonElement;
    expect(grupo.classList).toContain('grupo');
    grupo.click();
    await atualizar();
    expect(item('Ocorrências').getAttribute('href')).toBe('/ocorrencias');
    for (const perfil of ['administrador', 'diretor', 'administrativo', 'trafego', 'manutencao']) {
      const operacao = menuDoAcesso(acessoDoMenu(perfil)).find((i) => i.rotulo === 'Operação')!;
      expect(operacao.filhos!.map((f) => f.rotulo)).toContain('Ocorrências');
    }
  });

  it('030a CA-1: Financeiro é um item só (/financeiro), sem Medições, Contas nem Rentabilidade; marcado também nas Medições', async () => {
    await montar(DIRETOR);
    const financeiro = item('Financeiro');
    expect(financeiro.tagName).toBe('A');
    expect(financeiro.getAttribute('href')).toBe('/financeiro');
    expect(tela.querySelector('nav .subitem')?.textContent ?? '').not.toMatch(
      /Medições|Contas|Rentabilidade/,
    );
    for (const perfil of ['administrador', 'diretor', 'administrativo']) {
      const f = menuDoAcesso(acessoDoMenu(perfil)).find((i) => i.rotulo === 'Financeiro')!;
      expect(f.rota).toBe('/financeiro');
      expect(f.filhos).toBeUndefined();
    }
    const todos = JSON.stringify(menuDoAcesso(acessoDoMenu('diretor')));
    expect(todos).not.toContain('Medições');
    expect(todos).not.toContain('Rentabilidade');
    expect(menuDoAcesso(acessoDoMenu('trafego')).find((i) => i.rotulo === 'Financeiro')).toBeUndefined();

    await router.navigateByUrl('/financeiro/medicoes/m1');
    await atualizar();
    expect(item('Financeiro').classList).toContain('atual');
  });

  it('013a CA-2/RN-11 (042 CA-2): Motoristas e Clientes e linhas somem para a manutenção e aparecem para os demais', () => {
    const rotulosDe = (perfil: string) => menuDoAcesso(acessoDoMenu(perfil)).map((i) => i.rotulo);
    // 014a: a manutenção também não vê Clientes e linhas (sem contratos, PROMPT-DESIGN §3).
    // 024 CA-6: Manutenção aparece para os 5 perfis da gestão.
    expect(rotulosDe('manutencao')).toEqual(['Início', 'Operação', 'Alertas', 'Ônibus', 'Manutenção']);
    for (const perfil of ['diretor', 'administrativo', 'trafego']) {
      expect(rotulosDe(perfil)).toEqual(
        expect.arrayContaining(['Ônibus', 'Manutenção', 'Operadores', 'Clientes e linhas', 'Relatórios']),
      );
      expect(rotulosDe(perfil)).not.toContain('Usuários');
      expect(rotulosDe(perfil)).not.toContain('Configurações');
    }
    // A manutenção não fica com separador sobrando no fim (RN-1).
    expect(menuDoAcesso(acessoDoMenu('manutencao')).some((i) => i.separadorAntes)).toBe(false);
  });

  it('046 e 050c CA-4: o grupo Plataforma (Clientes e Perfis, sem "Admins do sistema") só aparece para o admin Movia', () => {
    const rotulos = (adminDoSistema: boolean) =>
      menuDoAcesso(acessoDoMenu('administrador', adminDoSistema), MENU).map((i) => i.rotulo);
    expect(rotulos(false)).not.toContain('Plataforma');
    const plataforma = menuDoAcesso(acessoDoMenu('administrador', true)).find((i) => i.rotulo === 'Plataforma')!;
    expect(plataforma.filhos!.map((f) => [f.rotulo, f.rota])).toEqual([
      ['Clientes', '/plataforma/clientes'],
      ['Perfis', '/plataforma/perfis'],
      ['Planos', '/plataforma/planos'],
    ]);
    // O admin da empresa continua sem o grupo, mesmo com Configurações.
    expect(rotulos(false)).toContain('Configurações');
  });

  it('008 CA-1 (042 CA-2): "Usuários" depois do separador, com Relatórios e Configurações, só para o administrador', () => {
    const admin = menuDoAcesso(acessoDoMenu('administrador'));
    const depois = admin.slice(admin.findIndex((i) => i.separadorAntes));
    expect(depois.map((i) => i.rotulo)).toEqual(['Relatórios', 'Usuários', 'Configurações']);
    expect(depois[1].rota).toBe('/usuarios');
    expect(depois[2].rota).toBe('/configuracoes');
    for (const perfil of ['diretor', 'administrativo', 'trafego', 'manutencao']) {
      expect(menuDoAcesso(acessoDoMenu(perfil)).map((f) => f.rotulo)).not.toContain('Usuários');
    }
    for (const perfil of ['diretor', 'administrativo', 'trafego', 'manutencao', 'cliente', 'motorista']) {
      expect(menuDoAcesso(acessoDoMenu(perfil)).map((i) => i.rotulo)).not.toContain('Configurações');
    }
  });

  it('CA-10: perfil sem gestão vê "sem permissão", sem o menu lateral', async () => {
    await montar(sessao('Renata Duarte', 'cliente', 'Cliente', false));
    expect(tela.querySelector('nav')).toBeNull();
    // 007 P-4: texto genérico, sem nome de ninguém da empresa.
    expect(tela.querySelector('h1')!.textContent).toBe('Acesso não autorizado');
    expect(tela.textContent).toContain('Seu perfil não tem permissão para acessar esta área.');
    expect(tela.textContent).toContain('fale com o suporte Movia para revisar suas permissões.');
    expect(tela.textContent).not.toContain('Sr. Lessa');
  });

  it('016a CA-1: "Alertas" no menu leva a /alertas', async () => {
    await montar(DIRETOR);
    expect(item('Alertas').getAttribute('href')).toBe('/alertas');
  });

  it('016a CA-5 (057 RN-8: o sino abre o menu e não navega): o sino mostra o total do perfil', async () => {
    await montar(DIRETOR);
    http.expectOne('/api/alertas/total').flush({ total: 7 });
    await atualizar();
    const sino = tela.querySelector<HTMLButtonElement>('.sino')!;
    expect(sino.tagName).toBe('BUTTON');
    expect(sino.getAttribute('href')).toBeNull();
    expect(sino.getAttribute('aria-haspopup')).toBe('menu');
    expect(sino.getAttribute('aria-label')).toBe('Alertas: 7');
    expect(sino.querySelector('.selo-do-sino')!.textContent).toBe('7');
  });

  it('016a CA-5: sem alertas, o sino aparece sem selo', async () => {
    await montar(DIRETOR);
    http.expectOne('/api/alertas/total').flush({ total: 0 });
    await atualizar();
    expect(tela.querySelector('.sino')).not.toBeNull();
    expect(tela.querySelector('.selo-do-sino')).toBeNull();
    expect(tela.querySelector('.sino')!.getAttribute('aria-label')).toBe('Alertas: 0');
  });

  it('016a CA-8: se a consulta do sino falha, ele fica sem selo e a casca continua de pé', async () => {
    await montar(DIRETOR);
    http.expectOne('/api/alertas/total').flush(null, { status: 500, statusText: 'Erro' });
    await atualizar();
    expect(tela.querySelector('.selo-do-sino')).toBeNull();
    expect(tela.querySelector('.sino')!.getAttribute('aria-label')).toBe('Alertas');
    expect(tela.querySelector('nav')).not.toBeNull();
  });

  describe('033a: número ao lado de "Alertas" no menu', () => {
    const numeroDoMenu = () => item('Alertas').querySelector('.numero-do-menu');

    it('CA-1 e CA-6 (RN-13): o mesmo total do sino, da mesma consulta, com o nome "Alertas, 10 alertas"', async () => {
      await montar(DIRETOR);
      http.expectOne('/api/alertas/total').flush({ total: 10 });
      http.expectNone('/api/alertas/total');
      await atualizar();
      expect(numeroDoMenu()!.textContent).toBe('10');
      expect(numeroDoMenu()!.getAttribute('aria-hidden')).toBe('true');
      expect(item('Alertas').getAttribute('aria-label')).toBe('Alertas, 10 alertas');
      expect(tela.querySelector('.selo-do-sino')!.textContent).toBe('10');
      expect(tela.querySelector('.sino')!.getAttribute('aria-label')).toBe('Alertas: 10');
      // Só no item Alertas.
      expect(tela.querySelectorAll('.numero-do-menu')).toHaveLength(1);

      // Em outra tela da casca, uma consulta por navegação, e os dois mudam juntos.
      await router.navigateByUrl('/onibus');
      http.expectOne('/api/alertas/total').flush({ total: 1 });
      await atualizar();
      expect(numeroDoMenu()!.textContent).toBe('1');
      expect(item('Alertas').getAttribute('aria-label')).toBe('Alertas, 1 alerta');
      expect(tela.querySelector('.selo-do-sino')!.textContent).toBe('1');
    });

    it('CA-6: com zero, nem o sino nem o menu têm número, e o sino se chama "Alertas: 0"', async () => {
      await montar(DIRETOR);
      http.expectOne('/api/alertas/total').flush({ total: 0 });
      await atualizar();
      expect(numeroDoMenu()).toBeNull();
      expect(item('Alertas').getAttribute('aria-label')).toBeNull();
      expect(tela.querySelector('.selo-do-sino')).toBeNull();
      expect(tela.querySelector('.sino')!.getAttribute('aria-label')).toBe('Alertas: 0');
    });

    it('CA-6: se a consulta falha, nenhum dos dois tem número e a casca continua de pé', async () => {
      await montar(DIRETOR);
      http.expectOne('/api/alertas/total').flush(null, { status: 500, statusText: 'Erro' });
      await atualizar();
      expect(numeroDoMenu()).toBeNull();
      expect(tela.querySelector('.selo-do-sino')).toBeNull();
      expect(rotulos()).toContain('Alertas');
    });

    it('CA-3: o total que a tela de Alertas atualiza depois de anexar aparece no sino e no menu sem nova consulta', async () => {
      await montar(DIRETOR);
      http.expectOne('/api/alertas/total').flush({ total: 10 });
      await atualizar();
      TestBed.inject(AlertasService).totalNoTopo.set(9);
      await atualizar();
      http.expectNone('/api/alertas/total');
      expect(numeroDoMenu()!.textContent).toBe('9');
      expect(tela.querySelector('.selo-do-sino')!.textContent).toBe('9');
    });
  });

  it('016a RN-5: perfil sem gestão não vê o sino nem consulta o total', async () => {
    await montar(sessao('Renata Duarte', 'cliente', 'Cliente', false));
    expect(tela.querySelector('.sino')).toBeNull();
    http.expectNone('/api/alertas/total');
  });

  it('polimento 016a: a conferência da sessão é a própria contagem do sino, sem consultar o Início', async () => {
    await montar(DIRETOR);
    http.expectOne('/api/alertas/total').flush({ total: 7 });
    await atualizar();

    // Volta para a aba: uma contagem só, que também confere a sessão.
    document.dispatchEvent(new Event('visibilitychange'));
    http.expectOne('/api/alertas/total').flush({ total: 5 });
    http.expectNone('/api/inicio');
    await atualizar();
    expect(tela.querySelector('.selo-do-sino')!.textContent).toBe('5');

    // Clique no menu e a navegação que ele causa: uma consulta enquanto a anterior não volta.
    item('Início').click();
    await atualizar();
    http.expectOne('/api/alertas/total').flush({ total: 5 });
    http.expectNone('/api/inicio');
  });

  it('CA-14: nada de demonstração nem busca', async () => {
    await montar(DIRETOR);
    for (const texto of [
      'Reiniciar demo',
      'Relógio da demo',
      'Precisa de ajuda?',
      'Buscar no sistema',
    ]) {
      expect(tela.textContent).not.toContain(texto);
    }
  });

  it('016b RN-18 (a 004 CA-14 muda de lado): "Reportar um problema" no topo, à esquerda do sino', async () => {
    await montar(DIRETOR);
    const topo = tela.querySelector('.topo')!;
    const botao = topo.querySelector<HTMLButtonElement>('button.avisar')!;
    expect(botao.textContent).toContain('Reportar um problema');
    const filhos = Array.from(topo.children);
    expect(filhos.indexOf(botao)).toBeLessThan(filhos.indexOf(topo.querySelector('mv-menu-do-sino')!));
  });

  it('016b RN-15: a manutenção também vê o botão', async () => {
    await montar(sessao('Edson Pires', 'manutencao', 'Manutenção'));
    expect(tela.querySelector('.topo button.avisar')).not.toBeNull();
  });

  describe('020: "Resumo diário por e-mail" no menu do usuário', () => {
    const TRAFEGO = sessao('Júlio Ramos', 'trafego', 'Tráfego');
    const ESCOLHA = '/api/resumo-diario/escolha';
    const resumo = () => document.querySelector<HTMLElement>('.menu-resumo');
    const aviso = () => document.querySelector('mv-avisos .aviso .texto')?.textContent;

    async function abrirMenu() {
      tela.querySelector<HTMLButtonElement>('.usuario')!.click();
      await atualizar();
    }

    it('CA-4: o tráfego vê o interruptor desligado e, ao ligar, "Resumo diário ligado."', async () => {
      await montar(TRAFEGO);
      await abrirMenu();
      expect(resumo()!.getAttribute('aria-busy')).toBe('true');
      http.expectOne(ESCOLHA).flush({ ligado: false, disponivel: true });
      await atualizar();

      const item = resumo()!;
      expect(item.getAttribute('role')).toBe('menuitemcheckbox');
      expect(item.getAttribute('aria-checked')).toBe('false');
      expect(item.querySelector('.menu-resumo-titulo')!.textContent).toBe('Resumo diário por e-mail');
      expect(item.querySelector('.menu-rotulo')!.textContent).toBe(
        'Às 05:00, com o que precisa de atenção hoje.',
      );
      expect(item.querySelector('.interruptor')!.classList).not.toContain('ligado');

      item.click();
      const gravar = http.expectOne((r) => r.url === ESCOLHA && r.method === 'PUT');
      expect(gravar.request.body).toEqual({ ligado: true });
      gravar.flush({ ligado: true, disponivel: true });
      await atualizar();
      expect(aviso()).toBe('Resumo diário ligado.');

      await abrirMenu();
      http.expectOne(ESCOLHA).flush({ ligado: true, disponivel: true });
      await atualizar();
      expect(resumo()!.getAttribute('aria-checked')).toBe('true');
      expect(resumo()!.querySelector('.interruptor')!.classList).toContain('ligado');
    });

    it('CA-4: o diretor desliga e vê "Resumo diário desligado."', async () => {
      await montar(DIRETOR);
      await abrirMenu();
      http.expectOne(ESCOLHA).flush({ ligado: true, disponivel: true });
      await atualizar();
      resumo()!.click();
      const gravar = http.expectOne((r) => r.url === ESCOLHA && r.method === 'PUT');
      expect(gravar.request.body).toEqual({ ligado: false });
      gravar.flush({ ligado: false, disponivel: true });
      await atualizar();
      expect(aviso()).toBe('Resumo diário desligado.');
    });

    it('CA-11: se gravar falha, o interruptor volta e aparece "Não foi possível salvar. Tente de novo."', async () => {
      await montar(TRAFEGO);
      await abrirMenu();
      http.expectOne(ESCOLHA).flush({ ligado: false, disponivel: true });
      await atualizar();
      resumo()!.click();
      http
        .expectOne((r) => r.url === ESCOLHA && r.method === 'PUT')
        .flush({}, { status: 500, statusText: 'Erro' });
      await atualizar();
      expect(aviso()).toBe('Não foi possível salvar. Tente de novo.');

      await abrirMenu();
      // Antes de a leitura voltar, o interruptor já está na posição anterior.
      expect(resumo()!.getAttribute('aria-checked')).toBe('false');
      http.expectOne(ESCOLHA).flush({ ligado: false, disponivel: true });
    });

    it('RN-1: o admin do sistema (sem vínculo) não vê o interruptor', async () => {
      await montar(sessao('Equipe Movia', 'administrador', 'Admin Movia'));
      await abrirMenu();
      http.expectOne(ESCOLHA).flush({ ligado: false, disponivel: false });
      await atualizar();
      expect(resumo()).toBeNull();
      expect(document.querySelector('.menu-sair')).not.toBeNull();
    });

    it('CA-11: se a leitura falha, o menu mostra o aviso e continua com "Sair"', async () => {
      await montar(TRAFEGO);
      await abrirMenu();
      http.expectOne(ESCOLHA).flush({}, { status: 500, statusText: 'Erro' });
      await atualizar();
      expect(document.querySelector('.menu-resumo[role="alert"] .menu-rotulo')?.textContent).toBe(
        'Não foi possível carregar o resumo diário.',
      );
    });
  });

  it('RN-7: iniciais do nome', () => {
    expect(iniciais('Sr. Lessa')).toBe('SL');
    expect(iniciais('Equipe Movia')).toBe('EM');
    expect(iniciais('Patrícia Moura')).toBe('PM');
    expect(iniciais('Renata')).toBe('R');
  });

  describe('038: casca fiel ao design', () => {
    const topo = () => tela.querySelector<HTMLElement>('.topo')!;
    const grupo = (rotulo: string) => item(rotulo) as HTMLButtonElement;
    async function irPara(url: string) {
      await router.navigateByUrl(url);
      await atualizar();
    }

    it('CA-1: o topo tem "Reportar um problema" (com o ícone de alerta), o sino e o usuário, nesta ordem, sem a busca', async () => {
      await montar(DIRETOR);
      const filhos = Array.from(topo().children).filter(
        (e) => !e.classList.contains('topo-empresa'),
      );
      // O sino é o componente do menu das notificações (057).
      const tipo = (e: Element) =>
        e.tagName === 'MV-MENU-DO-SINO' ? 'sino' : ['avisar', 'usuario'].find((c) => e.classList.contains(c));
      expect(filhos.map(tipo)).toEqual(['avisar', 'sino', 'usuario']);
      const avisar = topo().querySelector<HTMLButtonElement>('button.avisar')!;
      expect(avisar.textContent!.trim()).toBe('Reportar um problema');
      expect(avisar.querySelector('svg')).not.toBeNull();
      expect(topo().textContent).not.toContain('Buscar no sistema');
      expect(topo().querySelector('input')).toBeNull();
    });

    it('CA-1: clicar em "Reportar um problema" abre o "Reportar um problema" da 016b', async () => {
      await montar(DIRETOR);
      const abrir = vi.spyOn(TestBed.inject(AvisarUmProblema), 'abrir').mockResolvedValue(null);
      topo().querySelector<HTMLButtonElement>('button.avisar')!.click();
      expect(abrir).toHaveBeenCalledWith();
    });

    it('CA-2: o sino fica cinza fora de Alertas e vermelho-claro na tela de Alertas, com o mesmo selo', async () => {
      await montar(DIRETOR);
      http.expectOne('/api/alertas/total').flush({ total: 7 });
      await atualizar();
      const sino = () => tela.querySelector<HTMLAnchorElement>('.sino')!;
      expect(sino().classList).not.toContain('na-tela');

      await irPara('/onibus');
      http.expectOne('/api/alertas/total').flush({ total: 7 });
      await atualizar();
      expect(sino().classList).not.toContain('na-tela');

      await irPara('/alertas');
      http.expectOne('/api/alertas/total').flush({ total: 7 });
      await atualizar();
      expect(sino().classList).toContain('na-tela');
      expect(sino().querySelector('.selo-do-sino')!.textContent).toBe('7');
      expect(sino().getAttribute('aria-label')).toBe('Alertas: 7');
    });

    it('CA-3 (042 CA-3): em Ônibus o item fica marcado; no Início, Operação fecha e, aberto pelo teclado, não fica em destaque', async () => {
      await montar(DIRETOR);
      await irPara('/onibus');
      expect(item('Ônibus').getAttribute('aria-current')).toBe('page');
      expect(item('Ônibus').classList).toContain('atual');
      // Os grupos fechados ficam como itens comuns.
      expect(grupo('Operação').classList).not.toContain('com-atual');

      await irPara('/inicio');
      expect(item('Ônibus').classList).not.toContain('atual');
      expect(grupo('Operação').getAttribute('aria-expanded')).toBe('false');

      // O cabeçalho é um botão: Enter e Espaço disparam o clique.
      expect(grupo('Operação').tagName).toBe('BUTTON');
      grupo('Operação').focus();
      grupo('Operação').click();
      await atualizar();
      expect(grupo('Operação').getAttribute('aria-expanded')).toBe('true');
      expect(grupo('Operação').classList).not.toContain('com-atual');
    });

    it('042 CA-3/RN-2: a ficha marca Ônibus, a OS marca Manutenção e a linha marca Clientes e linhas', async () => {
      await montar(DIRETOR);
      const marcados = () =>
        Array.from(tela.querySelectorAll('nav .item.atual')).map((e) => e.querySelector('.rotulo')!.textContent!.trim());
      await irPara('/onibus/o1009?aba=problemas');
      expect(marcados()).toEqual(['Ônibus']);
      expect(item('Ônibus').getAttribute('aria-current')).toBe('page');
      await irPara('/manutencao/os/os-0241');
      expect(marcados()).toEqual(['Manutenção']);
      await irPara('/linhas/l302');
      expect(marcados()).toEqual(['Clientes e linhas']);
      await irPara('/clientes');
      expect(marcados()).toEqual(['Clientes e linhas']);
    });

    it('CA-4: o diretor vê "SL", "Sr. Lessa", "Diretor" e a seta; o menu tem a empresa e "Sair"', async () => {
      await montar(DIRETOR);
      const usuario = topo().querySelector<HTMLButtonElement>('.usuario')!;
      expect(usuario.querySelector('.avatar')!.textContent).toBe('SL');
      expect(usuario.querySelector('.usuario-nome')!.textContent).toBe('Sr. Lessa');
      expect(usuario.querySelector('.usuario-perfil')!.textContent).toBe('Diretor');
      expect(usuario.querySelector('svg.usuario-seta')).not.toBeNull();
      usuario.click();
      await atualizar();
      expect(document.querySelector('.menu-empresa')!.textContent).toContain('IML · Irmãos Lessa');
      expect(document.querySelector('.menu-sair')!.textContent).toBe('Sair');
    });

    it('CA-4: a administradora vê "MB", "Marcela Bastos" e "Administrador"', async () => {
      await montar(sessao('Marcela Bastos', 'administrador', 'Administrador'));
      expect(tela.querySelector('.avatar')!.textContent).toBe('MB');
      expect(tela.querySelector('.usuario-nome')!.textContent).toBe('Marcela Bastos');
      expect(tela.querySelector('.usuario-perfil')!.textContent).toBe('Administrador');
    });

    it('CA-5: sem logo, o alto do menu mostra o selo "IML" e "Irmãos Lessa"', async () => {
      await montar(DIRETOR);
      const empresa = tela.querySelector('.lateral .empresa')!;
      expect(empresa.querySelector('.selo')!.textContent).toBe('IML');
      expect(empresa.textContent).toContain('Irmãos Lessa');
      expect(empresa.querySelector('img')).toBeNull();
    });

    it('035 CA-4: com logo, o alto do menu mostra só o logo, para qualquer perfil da gestão', async () => {
      await montar({ ...sessao('Júlio Ramos', 'trafego', 'Tráfego'), logo: 'logo-1' });
      const empresa = tela.querySelector('.lateral .empresa')!;
      const logo = empresa.querySelector('img')!;
      expect(logo.getAttribute('src')).toBe('/api/configuracoes/logo?v=logo-1');
      expect(logo.getAttribute('alt')).toBe('Irmãos Lessa');
      expect(empresa.querySelector('.selo')).toBeNull();
      // O logo não carregou (storage fora do ar): volta o selo.
      logo.dispatchEvent(new Event('error'));
      fixture.detectChanges();
      expect(tela.querySelector('.lateral .empresa .selo')!.textContent).toBe('IML');
    });

    it('CA-6: os itens do tráfego e da manutenção são os de antes', () => {
      const arvore = (perfil: string) =>
        menuDoAcesso(acessoDoMenu(perfil)).map((i) =>
          i.filhos ? `${i.rotulo} [${i.filhos.map((f) => f.rotulo).join(', ')}]` : i.rotulo,
        );
      // 042: sem o grupo "Cadastros".
      expect(arvore('trafego')).toEqual([
        'Início',
        'Operação [Escala do dia, Fadiga, Ocorrências]',
        'Viagens',
        'Mapa',
        'Alertas',
        'Ônibus',
        'Manutenção',
        'Operadores',
        'Clientes e linhas',
        'Relatórios',
      ]);
      expect(arvore('manutencao')).toEqual([
        'Início',
        'Operação [Ocorrências]',
        'Alertas',
        'Ônibus',
        'Manutenção',
      ]);
    });

    it('CA-6: o cliente continua com "Acesso não autorizado", sem a casca', async () => {
      await montar(sessao('Renata Duarte', 'cliente', 'Cliente', false));
      expect(tela.querySelector('.casca')).toBeNull();
      expect(tela.querySelector('.topo')).toBeNull();
      expect(tela.querySelector('h1')!.textContent).toBe('Acesso não autorizado');
    });

    it('CA-7: nada de demonstração, ajuda nem busca', async () => {
      await montar(DIRETOR);
      for (const texto of [
        'Reiniciar demo',
        'Relógio da demo',
        'dados de exemplo',
        'Precisa de ajuda?',
        'Buscar no sistema',
      ]) {
        expect(tela.textContent).not.toContain(texto);
      }
    });

    it('CA-8: na ordem do documento (a do Tab), o menu vem antes de "Reportar um problema", do sino e do usuário', async () => {
      await montar(DIRETOR);
      const focaveis = Array.from(
        tela.querySelectorAll<HTMLElement>(
          '.lateral a[href], .lateral button, .lateral [tabindex="0"], .topo button, .topo a[href]',
        ),
      );
      const indice = (seletor: string) =>
        focaveis.indexOf(tela.querySelector<HTMLElement>(seletor)!);
      const doMenu = focaveis.filter((e) => e.closest('.lateral')).map((e) => focaveis.indexOf(e));
      expect(Math.max(...doMenu)).toBeLessThan(indice('.topo .avisar'));
      expect(indice('.topo .avisar')).toBeLessThan(indice('.topo .sino'));
      expect(indice('.topo .sino')).toBeLessThan(indice('.topo .usuario'));
    });
  });
});
