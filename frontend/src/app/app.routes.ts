import { Routes } from '@angular/router';

import { exigeEmpresa } from './nucleo/guardas';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'inicio' },
  {
    path: 'entrar',
    title: 'Entrar · Movia',
    loadComponent: () => import('./entrar/entrar').then((m) => m.Entrar),
  },
  {
    path: 'inicio',
    title: 'Início · Movia',
    canActivate: [exigeEmpresa],
    loadComponent: () => import('./inicio/inicio').then((m) => m.Inicio),
  },
  { path: '**', redirectTo: 'inicio' },
];
