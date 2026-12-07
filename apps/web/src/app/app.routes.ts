import { inject } from '@angular/core';
import { CanMatchFn, Router, Routes } from '@angular/router';
import { DemoSession } from './core/session';

/** Staff screens: a member is sent to their own page (the API would answer 403 anyway). */
const staffOnly: CanMatchFn = () =>
  !inject(DemoSession).isMember() || inject(Router).parseUrl('/my-case');
/** The member page: staff are sent to their dashboard. */
const memberOnly: CanMatchFn = () =>
  inject(DemoSession).isMember() || inject(Router).parseUrl('/dashboard');

/** Every screen has its own URL so it can be bookmarked and survives a refresh. Features lazy-load. */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: 'dashboard',
    canMatch: [staffOnly],
    title: 'Dashboard',
    loadComponent: () => import('./features/dashboard/dashboard.page').then((m) => m.DashboardPage),
  },
  {
    path: 'cases',
    canMatch: [staffOnly],
    title: 'Cases',
    loadComponent: () => import('./features/cases/case-queue.page').then((m) => m.CaseQueuePage),
  },
  {
    path: 'cases/:caseId',
    canMatch: [staffOnly],
    loadComponent: () =>
      import('./features/cases/workspace/member-workspace').then((m) => m.MemberWorkspace),
    loadChildren: () =>
      import('./features/cases/workspace/workspace.routes').then((m) => m.workspaceRoutes),
  },
  {
    path: 'tasks',
    canMatch: [staffOnly],
    title: 'My tasks',
    loadComponent: () => import('./features/tasks/tasks.page').then((m) => m.TasksPage),
  },
  {
    path: 'team',
    canMatch: [staffOnly],
    title: 'Team',
    loadComponent: () => import('./features/team/team.page').then((m) => m.TeamPage),
  },
  {
    path: 'my-case',
    title: 'My case',
    canMatch: [memberOnly],
    loadComponent: () => import('./features/member/my-case.page').then((m) => m.MyCasePage),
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
