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
