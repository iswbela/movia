import { Routes } from '@angular/router';

import { exigeEmpresa } from './nucleo/guardas';

export const routes: Routes = [
  {
    path: 'entrar',
    title: 'Entrar · Movia',
    loadComponent: () => import('./entrar/entrar').then((m) => m.Entrar),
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
        path: 'cadastros/motoristas',
        title: 'Motoristas · Movia',
        loadComponent: () =>
          import('./motoristas/lista-de-motoristas').then((m) => m.ListaDeMotoristas),
      },
      {
        path: 'cadastros/motoristas/:id',
        title: 'Ficha do motorista · Movia',
        loadComponent: () =>
          import('./motoristas/ficha-do-motorista').then((m) => m.FichaDoMotorista),
      },
      {
        path: 'cadastros/clientes',
        title: 'Clientes e contratos · Movia',
        loadComponent: () =>
          import('./contratos/lista-de-contratos').then((m) => m.ListaDeContratos),
      },
      {
        path: 'cadastros/clientes/:id',
        title: 'Contrato · Movia',
        loadComponent: () => import('./contratos/ficha-do-contrato').then((m) => m.FichaDoContrato),
      },
      {
        path: 'cadastros/linhas',
        title: 'Linhas e pontos · Movia',
        loadComponent: () => import('./linhas/lista-de-linhas').then((m) => m.ListaDeLinhas),
      },
      {
        path: 'cadastros/linhas/:id',
        title: 'Linha · Movia',
        loadComponent: () => import('./linhas/ficha-da-linha').then((m) => m.FichaDaLinha),
      },
      {
        path: 'cadastros/onibus',
        title: 'Ônibus · Movia',
        loadComponent: () => import('./frota/lista-de-onibus').then((m) => m.ListaDeOnibus),
      },
      {
        path: 'cadastros/onibus/:id',
        title: 'Ficha do ônibus · Movia',
        loadComponent: () => import('./frota/ficha-do-onibus').then((m) => m.FichaDoOnibus),
      },
    ],
  },
  { path: '**', redirectTo: 'inicio' },
];
