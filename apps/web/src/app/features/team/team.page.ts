import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import type { StaffMember } from 'contracts/web';
import { DemoSession } from '../../core/session';
import { Person } from '../../design-system/person';
import { PageHeader, Skeleton } from '../../design-system/states';

/**
 * How the department is set up: the director, each team with its supervisor and case managers,
 * and what each role can do. Everyone can see it, so a case manager knows who they report to.
 */
@Component({
  selector: 'app-team-page',
  imports: [PageHeader, Person, Skeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './team.page.html',
  styleUrl: './team.page.scss',
})
export class TeamPage {
  protected readonly session = inject(DemoSession);

  protected readonly director = computed(() =>
    this.session.person(this.session.organization()?.directorId),
  );

  protected readonly teams = computed(() =>
    this.session.teams().map((team) => ({
      team,
      supervisor: this.session.person(team.supervisorId),
      caseManagers: this.session
        .users()
        .filter((u) => u.role === 'case_manager' && u.teamId === team.id),
    })),
  );

  protected readonly counts = computed(() => {
    const users = this.session.users();
    return {
      teams: this.session.teams().length,
      supervisors: users.filter((u) => u.role === 'supervisor').length,
      caseManagers: users.filter((u) => u.role === 'case_manager').length,
    };
  });

  protected isMe(u: StaffMember | null) {
    return !!u && u.id === this.session.userId();
  }
}
