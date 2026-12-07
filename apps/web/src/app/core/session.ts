import { HttpHandlerFn, HttpRequest } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import type { Organization, StaffMember, Team, User } from 'contracts/web';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from './api';

const STORAGE_KEY = 'cmp.demoUserId';
export const DEFAULT_DEMO_USER = 'USR-cm-alvarez';

/** The header's "View as" menu picks a role; each role signs in as one demo person. */
export const DEMO_PERSONAS = {
  case_manager: 'USR-cm-alvarez',
  supervisor: 'USR-sup-reyes',
  administrator: 'USR-adm-novak',
  /** A seeded synthetic member (Owen Copperdale); same id as DEMO_MEMBER_ID in the API seed. */
  member: 'MBR-00071',
} as const satisfies Record<User['role'], string>;
const PERSONA_IDS: readonly string[] = Object.values(DEMO_PERSONAS);

/**
 * Simulated sign-in (labelled as such in the UI). The chosen user is sent as X-Demo-User and the
 * API checks permissions for every write. Also holds the server's "today", so date labels match
 * the API even when its clock is frozen for tests and screenshots.
 */
@Injectable({ providedIn: 'root' })
export class DemoSession {
  private readonly api = inject(ApiClient);

  readonly users = signal<StaffMember[]>([]);
  /** How the department is set up: director, teams, supervisors. */
  readonly organization = signal<Organization | null>(null);
  readonly userId = signal<string>(readStoredUser());
  readonly today = signal<string>(new Date().toISOString().slice(0, 10));
  readonly timeZone = signal<string>('America/Chicago');
  /** Set when this is the shared public demo, whose data resets on a schedule. */
  readonly demoReset = signal<{ resetEveryMinutes: number; nextResetAt: string } | null>(null);
  /** The signed-in member, when viewing as a member (members are not in the staff list). */
  private readonly memberUser = signal<StaffMember | null>(null);
  /** Known from the stored choice before anything loads, so guards and nav never flash staff pages. */
  readonly isMember = computed(() => this.userId() === DEMO_PERSONAS.member);
  readonly user = computed(
    () =>
      this.users().find((u) => u.id === this.userId()) ??
      (this.isMember() && this.memberUser()?.id === this.userId() ? this.memberUser() : null),
  );
  readonly teams = computed<Team[]>(() => this.organization()?.teams ?? []);
  /** The signed-in user's team (null for the director). */
  readonly myTeam = computed(() => this.teamById(this.user()?.teamId ?? null));
  /** Who the signed-in user reports to: their supervisor, or the director for a supervisor. */
  readonly reportsTo = computed(() => this.managerOf(this.user()));
  /** Bumped whenever data changes, so open views know to refetch. */
  readonly dataVersion = signal(0);

  async init(): Promise<void> {
    try {
      const [users, org, ctx] = await Promise.all([
        firstValueFrom(this.api.get<StaffMember[]>('/users')),
        firstValueFrom(this.api.get<Organization>('/organization')),
        firstValueFrom(
          this.api.get<{
            today: string;
            timeZone: string;
            demo?: { resetEveryMinutes: number; nextResetAt: string };
          }>('/context'),
        ),
      ]);
      this.users.set(users);
      this.organization.set(org);
      this.today.set(ctx.today);
      this.timeZone.set(ctx.timeZone);
      this.demoReset.set(ctx.demo ?? null);
      // Older visits may have stored any user; the menu now offers one person per role.
      if (this.isMember()) this.loadMember();
      else if (!PERSONA_IDS.includes(this.userId()) || !users.some((u) => u.id === this.userId()))
        this.switchUser(DEFAULT_DEMO_USER);
    } catch {
      // The shell shows a connection error; individual pages offer Retry.
    }
  }

  switchUser(id: string): void {
    this.userId.set(id);
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      /* storage unavailable: the choice lasts for this tab only */
    }
    if (this.isMember()) this.loadMember();
    this.dataChanged();
  }

  /** The member's name for the header profile (role 'member', no job title or team). */
  private loadMember(): void {
    this.api.get<User>('/me').subscribe({
      next: (me) => this.memberUser.set({ ...me, title: 'Member', teamId: null }),
      error: () => this.memberUser.set(null),
    });
  }

  teamById(id: string | null): Team | null {
    return this.teams().find((t) => t.id === id) ?? null;
  }

  person(id: string | null | undefined): StaffMember | null {
    return this.users().find((u) => u.id === id) ?? null;
  }

  managerOf(u: StaffMember | null): StaffMember | null {
    if (!u || u.role === 'administrator' || u.role === 'member') return null;
    if (u.role === 'supervisor') return this.person(this.organization()?.directorId);
    return this.person(this.teamById(u.teamId)?.supervisorId);
  }

  viewAs(role: User['role']): void {
    this.switchUser(DEMO_PERSONAS[role]);
  }

  dataChanged(): void {
    this.dataVersion.update((v) => v + 1);
  }
}

function readStoredUser(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? DEFAULT_DEMO_USER;
  } catch {
    return DEFAULT_DEMO_USER;
  }
}

export function demoUserInterceptor(req: HttpRequest<unknown>, next: HttpHandlerFn) {
  const id = inject(DemoSession).userId();
  return next(req.url.startsWith('/api/') ? req.clone({ setHeaders: { 'X-Demo-User': id } }) : req);
}
