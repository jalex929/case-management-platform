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

type Role = keyof typeof ROLE_LABEL;

/** What each role can do, shown under its name in the "View as" menu. */
const ROLE_HINT: Record<Role, string> = {
  case_manager: 'Works their own caseload',
  supervisor: "Leads a team; can change the team's cases",
  administrator: 'Directs the department; sees everything, changes no cases',
};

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
    { path: '/team', label: 'Team', icon: 'users' },
    { path: '/settings', label: 'Settings', icon: 'settings' },
  ];

  protected readonly roles = (Object.keys(ROLE_LABEL) as Role[]).map((role) => ({
    role,
    label: ROLE_LABEL[role],
    hint: ROLE_HINT[role],
  }));

  protected readonly initials = computed(() =>
    (this.session.user()?.displayName ?? '')
      .split(/\s+/)
      .map((part) => part[0] ?? '')
      .join('')
      .slice(0, 2)
      .toUpperCase(),
  );

  protected viewAs(role: Role) {
    this.session.viewAs(role);
    void this.router.navigateByUrl('/dashboard');
  }

  protected skipToMain(event: Event) {
    event.preventDefault();
    const main = document.getElementById('main');
    main?.focus();
  }
}
