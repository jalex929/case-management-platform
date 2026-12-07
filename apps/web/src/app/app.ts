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
  member: 'Member',
} as const;

type Role = keyof typeof ROLE_LABEL;
type NavItem = { path: string; label: string; icon: IconName };

/** What each role can do, shown under its name in the "View as" menu. */
const ROLE_HINT: Record<Role, string> = {
  case_manager: 'Works their own caseload',
  supervisor: "Leads a team; can change the team's cases",
  administrator: 'Directs the department; sees everything, changes no cases',
  member: 'Sees their own case in plain words, read-only',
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

  private readonly staffNav: NavItem[] = [
    { path: '/dashboard', label: 'Dashboard', icon: 'home' },
    { path: '/cases', label: 'Cases', icon: 'folder' },
    { path: '/tasks', label: 'Tasks', icon: 'list' },
    { path: '/team', label: 'Team', icon: 'users' },
    { path: '/settings', label: 'Settings', icon: 'settings' },
  ];
  /** A member sees only their own page and the demo's About text. */
  private readonly memberNav: NavItem[] = [
    { path: '/my-case', label: 'My case', icon: 'home' },
    { path: '/settings', label: 'About', icon: 'settings' },
  ];
  protected readonly nav = computed(() =>
    this.session.isMember() ? this.memberNav : this.staffNav,
  );
  protected readonly homePath = computed(() =>
    this.session.isMember() ? '/my-case' : '/dashboard',
  );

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
    void this.router.navigateByUrl(this.homePath());
  }

  protected skipToMain(event: Event) {
    event.preventDefault();
    const main = document.getElementById('main');
    main?.focus();
  }
}
