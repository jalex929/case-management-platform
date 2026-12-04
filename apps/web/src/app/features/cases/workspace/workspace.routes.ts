import { Routes } from '@angular/router';

export const workspaceRoutes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'overview' },
  {
    path: 'overview',
    title: 'Case overview',
    loadComponent: () => import('./case-overview').then((m) => m.CaseOverview),
  },
  {
    path: 'tasks',
    title: 'Case tasks',
    loadComponent: () => import('./case-tasks').then((m) => m.CaseTasks),
  },
  {
    path: 'notes',
    title: 'Case notes',
    loadComponent: () => import('./case-notes').then((m) => m.CaseNotes),
  },
  {
    path: 'activity',
    title: 'Case activity',
    loadComponent: () => import('./case-activity').then((m) => m.CaseActivity),
  },
];
