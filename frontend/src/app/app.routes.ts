import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';

import { sairDasConfiguracoes } from './configuracoes/sair-das-configuracoes';
import { deContasParaFinanceiro } from './financeiro/contas-antigas';
import { exigeEmpresa } from './nucleo/guardas';
import { abrirAvisoSobreATela } from './pendencias/gaveta-do-aviso';

export const routes: Routes = [
  {
    path: 'entrar',
    title: 'Entrar · Movia',
    loadComponent: () => import('./entrar/entrar').then((m) => m.Entrar),
  },
  {
    // O resumo do dia pelo link público (020): sem login e fora da casca.
    path: 'resumo/:codigo',
    title: 'Resumo do dia · Movia',
    loadComponent: () => import('./resumo/resumo-publico').then((m) => m.ResumoPublico),
  },
  {
    // Telas da gestão, dentro da casca do sistema (demanda 004).
    path: '',
    canActivate: [exigeEmpresa],
    loadComponent: () => import('./casca/casca').then((m) => m.Casca),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'inicio' },
      {
        path: 'inicio',
        title: 'Início · Movia',
        loadComponent: () => import('./inicio/inicio').then((m) => m.Inicio),
      },
      {
        path: 'alertas',
        title: 'Alertas · Movia',
        loadComponent: () => import('./alertas/alertas').then((m) => m.Alertas),
      },
      {
        // Viagens só para ver (018a): a lista, com o detalhe no painel lateral em /viagens/:id.
        path: 'viagens',
        title: 'Viagens · Movia',
        loadComponent: () => import('./viagens/lista-de-viagens').then((m) => m.ListaDeViagens),
        children: [
          {
            path: ':id',
            title: 'Viagem · Movia',
            loadComponent: () => import('./viagens/painel-da-viagem').then((m) => m.PainelDaViagem),
          },
        ],
      },
      {
        // Mapa (025): linhas, pontos e veículos em viagem, na posição estimada; filtro no endereço.
        path: 'mapa',
        title: 'Mapa · Movia',
        loadComponent: () => import('./mapa/mapa').then((m) => m.Mapa),
      },
      {
        // O aviso (016b; 058): o endereço abre a gaveta sobre a tela de origem; aberto direto, sobre a ficha do
        // dono (ou Alertas). A rota nunca se ativa: o guard abre a gaveta e devolve a tela de baixo.
        path: 'pendencias/:id',
        title: 'Aviso · Movia',
        canActivate: [abrirAvisoSobreATela],
        children: [],
      },
      {
        // Escala do dia só para ver (015a): quadro, conflitos calculados e livres.
        path: 'escala',
        title: 'Escala do dia · Movia',
        loadComponent: () => import('./escala/escala').then((m) => m.Escala),
      },
      {
        // Fadiga (045): os eventos da câmera da cabine e da telemetria, e o descanso curto pela escala.
        path: 'fadiga',
        title: 'Fadiga · Movia',
        loadComponent: () => import('./fadiga/lista-da-fadiga').then((m) => m.ListaDaFadiga),
      },
      {
        path: 'fadiga/descanso/:motorista/:dia',
        title: 'Descanso curto · Movia',
        loadComponent: () =>
          import('./fadiga/detalhe-do-descanso').then((m) => m.DetalheDoDescanso),
      },
      {
        path: 'fadiga/:id',
        title: 'Evento de fadiga · Movia',
        loadComponent: () => import('./fadiga/detalhe-do-evento').then((m) => m.DetalheDoEvento),
      },
      {
        // Ocorrências só para ver (023): a lista, com o detalhe no painel lateral em /ocorrencias/:id.
        path: 'ocorrencias',
        title: 'Ocorrências · Movia',
        loadComponent: () =>
          import('./ocorrencias/lista-de-ocorrencias').then((m) => m.ListaDeOcorrencias),
        children: [
          {
            path: ':id',
            title: 'Ocorrência · Movia',
            loadComponent: () =>
              import('./ocorrencias/painel-da-ocorrencia').then((m) => m.PainelDaOcorrencia),
          },
        ],
      },
      {
        // Manutenção só para ver (024): kanban e plano, com o detalhe da OS em /manutencao/os/:id.
        path: 'manutencao',
        title: 'Manutenção · Movia',
        loadComponent: () =>
          import('./manutencao/tela-de-manutencao').then((m) => m.TelaDeManutencao),
        children: [
          {
            path: 'os/:id',
            title: 'Ordem de serviço · Movia',
            loadComponent: () => import('./manutencao/painel-da-os').then((m) => m.PainelDaOs),
          },
        ],
      },
      {
        // Financeiro numa tela só (030a): período, filtros, aba, busca e ordem no endereço.
        path: 'financeiro',
        title: 'Financeiro · Movia',
        loadComponent: () =>
          import('./financeiro/tela-do-financeiro').then((m) => m.TelaDoFinanceiro),
      },
      {
        // Medições só para ver (026): a lista do mês e o detalhe em página.
        path: 'financeiro/medicoes',
        title: 'Medições · Movia',
        loadComponent: () => import('./medicoes/lista-de-medicoes').then((m) => m.ListaDeMedicoes),
      },
      {
        path: 'financeiro/medicoes/:id',
        title: 'Medição · Movia',
        loadComponent: () =>
          import('./medicoes/detalhe-da-medicao').then((m) => m.DetalheDaMedicao),
      },
      {
        // A tela antiga de Contas (027) saiu na 030b: o endereço abre o Financeiro no estado equivalente.
        path: 'financeiro/contas',
        redirectTo: ({ queryParams }) =>
          inject(Router).createUrlTree(['/financeiro'], {
            queryParams: deContasParaFinanceiro(queryParams),
          }),
      },
      {
        // A tela antiga de Rentabilidade (028) saiu na 030c: o endereço abre o Financeiro na seção dela.
        path: 'financeiro/rentabilidade',
        redirectTo: () =>
          inject(Router).createUrlTree(['/financeiro'], { queryParams: { ver: 'rentabilidade' } }),
      },
      {
        // Relatório do mês por cliente (029): mês e cliente no endereço (?mes=2026-09&cliente=<id>).
        path: 'relatorios',
        title: 'Relatórios · Movia',
        loadComponent: () => import('./relatorios/relatorios').then((m) => m.Relatorios),
      },
      {
        // Operadores (051a, RN-1): o cadastro de motoristas, mecânicos e outros cargos.
        path: 'operadores',
        title: 'Operadores · Movia',
        loadComponent: () =>
          import('./motoristas/lista-de-motoristas').then((m) => m.ListaDeMotoristas),
      },
      {
        path: 'operadores/:id',
        title: 'Ficha do operador · Movia',
        loadComponent: () =>
          import('./motoristas/ficha-do-motorista').then((m) => m.FichaDoMotorista),
      },
      {
        // Os endereços antigos /motoristas e /motoristas/:id levam aos novos com os mesmos parâmetros, sem
        // entrada a mais no "Voltar" (051a, RN-1; como a 042, RN-4).
        path: 'motoristas',
        children: [
          {
            path: '**',
            redirectTo: ({ url, queryParams, fragment }) =>
              inject(Router).createUrlTree(['/operadores', ...url.map((s) => s.path)], {
                queryParams,
                fragment: fragment ?? undefined,
              }),
          },
        ],
      },
      {
        // Ponto dos motoristas (047a): a lista do mês e o espelho de cada motorista; o mês no endereço.
        path: 'ponto',
        title: 'Ponto · Movia',
        loadComponent: () => import('./ponto/lista-do-ponto').then((m) => m.ListaDoPonto),
      },
      {
        path: 'ponto/:motorista',
        title: 'Espelho do ponto · Movia',
        loadComponent: () => import('./ponto/espelho-do-ponto').then((m) => m.EspelhoDoPonto),
      },
      {
        path: 'clientes',
        title: 'Clientes e contratos · Movia',
        loadComponent: () =>
          import('./contratos/lista-de-contratos').then((m) => m.ListaDeContratos),
      },
      {
        path: 'clientes/:id',
        title: 'Contrato · Movia',
        loadComponent: () => import('./contratos/ficha-do-contrato').then((m) => m.FichaDoContrato),
      },
      {
        path: 'linhas',
        title: 'Linhas e pontos · Movia',
        loadComponent: () => import('./linhas/lista-de-linhas').then((m) => m.ListaDeLinhas),
      },
      {
        path: 'linhas/:id',
        title: 'Linha · Movia',
        loadComponent: () => import('./linhas/ficha-da-linha').then((m) => m.FichaDaLinha),
      },
      {
        // Quem acessa a empresa e o cadastro de usuários (008); só para administradores.
        path: 'usuarios',
        title: 'Usuários · Movia',
        loadComponent: () => import('./usuarios/lista-de-usuarios').then((m) => m.ListaDeUsuarios),
      },
      {
        // Clientes do Movia (046); só para o admin Movia.
        path: 'plataforma/clientes',
        title: 'Clientes · Movia',
        loadComponent: () =>
          import('./plataforma/lista-de-clientes').then((m) => m.ListaDeClientes),
      },
      {
        // `novo` cadastra; o id edita os dados e vincula os usuários.
        path: 'plataforma/clientes/:id',
        title: 'Cliente · Movia',
        loadComponent: () => import('./plataforma/ficha-do-cliente').then((m) => m.FichaDoCliente),
      },
      {
        // Perfis e permissões do conjunto padrão (050b); só para o admin do sistema.
        path: 'plataforma/perfis',
        title: 'Perfis · Movia',
        loadComponent: () =>
          import('./plataforma/perfis-da-plataforma').then((m) => m.PerfisDaPlataforma),
      },
      {
        // Planos e funcionalidades (050e); só para o admin do sistema.
        path: 'plataforma/planos',
        title: 'Planos · Movia',
        loadComponent: () =>
          import('./plataforma/planos-da-plataforma').then((m) => m.PlanosDaPlataforma),
      },
      {
        // Os admins Movia saíram da Plataforma (050c, RN-9): o endereço antigo abre Usuários com o chip ligado.
        path: 'plataforma/admins',
        redirectTo: () =>
          inject(Router).createUrlTree(['/usuarios'], { queryParams: { filtro: 'admins-movia' } }),
      },
      {
        // Prazos dos documentos e da preventiva (035); só para administradores. Os dados da empresa foram para
        // o cadastro do cliente (046). Uma seção por vez, no endereço (056): /configuracoes?secao=prazos|
        // preventiva|jornada|historico. Sair com mudança não salva pergunta antes, também ao trocar de seção.
        path: 'configuracoes',
        title: 'Configurações · Movia',
        loadComponent: () => import('./configuracoes/configuracoes').then((m) => m.Configuracoes),
        canDeactivate: [sairDasConfiguracoes],
        runGuardsAndResolvers: 'paramsOrQueryParamsChange',
      },
      {
        path: 'onibus',
        title: 'Ônibus · Movia',
        loadComponent: () => import('./frota/lista-de-onibus').then((m) => m.ListaDeOnibus),
      },
      {
        path: 'onibus/:id',
        title: 'Ficha do ônibus · Movia',
        loadComponent: () => import('./frota/ficha-do-onibus').then((m) => m.FichaDoOnibus),
        children: [
          {
            // A OS aberta pela aba "Problemas e consertos" abre sobre a ficha e volta para ela ao fechar.
            path: 'os/:os',
            title: 'Ordem de serviço · Movia',
            data: { voltaParaAFicha: true },
            loadComponent: () => import('./manutencao/painel-da-os').then((m) => m.PainelDaOs),
          },
        ],
      },
      {
        // 042 (RN-4 e RN-5): o grupo "Cadastros" saiu do menu e as telas ganharam endereço próprio. O
        // endereço antigo leva ao novo com o mesmo resto (ids e os/:os) e os mesmos parâmetros, trocando o
        // endereço sem entrada a mais no "Voltar" (o redirecionamento do roteador não fica no histórico).
        path: 'cadastros',
        children: [
          {
            path: '**',
            redirectTo: ({ url, queryParams, fragment }) =>
              inject(Router).createUrlTree(['/', ...url.map((s) => s.path)], {
                queryParams,
                fragment: fragment ?? undefined,
              }),
          },
        ],
      },
    ],
  },
  { path: '**', redirectTo: 'inicio' },
];
