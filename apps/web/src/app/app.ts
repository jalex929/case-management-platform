import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatSelectModule } from '@angular/material/select';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LABELS } from 'contracts/web';
import { DemoSession } from './core/session';
import { Icon, type IconName } from './design-system/icon';

const ROLE_LABEL = {
  case_manager: 'Case manager',
  supervisor: 'Supervisor',
  administrator: 'Administrator',
} as const;

/** Application shell: skip link, banner, primary navigation, main landmark. */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatSelectModule, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly session = inject(DemoSession);
  private readonly router = inject(Router);
  protected readonly roleLabel = ROLE_LABEL;
  protected readonly labels = LABELS;

  protected readonly nav: { path: string; label: string; icon: IconName }[] = [
    { path: '/dashboard', label: 'Dashboard', icon: 'home' },
    { path: '/cases', label: 'Cases', icon: 'folder' },
    { path: '/tasks', label: 'Tasks', icon: 'list' },
    { path: '/settings', label: 'Settings', icon: 'settings' },
  ];

  protected readonly userGroups = computed(() => {
    const users = this.session.users();
    return (['case_manager', 'supervisor', 'administrator'] as const)
      .map((role) => ({
        role,
        label: ROLE_LABEL[role],
        users: users.filter((u) => u.role === role),
      }))
      .filter((g) => g.users.length);
  });

  protected switchUser(id: string) {
    this.session.switchUser(id);
    void this.router.navigateByUrl('/dashboard');
  }

  protected skipToMain(event: Event) {
    event.preventDefault();
    const main = document.getElementById('main');
    main?.focus();
  }
}
