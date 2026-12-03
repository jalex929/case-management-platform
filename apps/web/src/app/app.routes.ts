import { Routes } from '@angular/router';

/** Every screen has its own URL so it can be bookmarked and survives a refresh. Features lazy-load. */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: 'dashboard',
    title: 'Dashboard',
    loadComponent: () => import('./features/dashboard/dashboard.page').then((m) => m.DashboardPage),
  },
  {
    path: 'cases',
    title: 'Cases',
    loadComponent: () => import('./features/cases/case-queue.page').then((m) => m.CaseQueuePage),
  },
  {
    path: 'cases/:caseId',
    loadComponent: () =>
      import('./features/cases/workspace/member-workspace').then((m) => m.MemberWorkspace),
    loadChildren: () =>
      import('./features/cases/workspace/workspace.routes').then((m) => m.workspaceRoutes),
  },
  {
    path: 'tasks',
    title: 'My tasks',
    loadComponent: () => import('./features/tasks/tasks.page').then((m) => m.TasksPage),
  },
  {
    path: 'team',
    title: 'Team',
    loadComponent: () => import('./features/team/team.page').then((m) => m.TeamPage),
  },
  {
    path: 'settings',
    title: 'Settings',
    loadComponent: () => import('./features/settings/settings.page').then((m) => m.SettingsPage),
  },
  {
    path: '**',
    title: 'Page not found',
    loadComponent: () => import('./features/settings/not-found.page').then((m) => m.NotFoundPage),
  },
];
