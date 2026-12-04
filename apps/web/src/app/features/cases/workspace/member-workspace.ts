import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatTabsModule } from '@angular/material/tabs';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Title } from '@angular/platform-browser';
import { Flag, PriorityIndicator, StatusBadge } from '../../../design-system/badges';
import { Icon } from '../../../design-system/icon';
import { ErrorState, Skeleton } from '../../../design-system/states';
import { APP_NAME } from '../../../core/route-a11y';
import { DatePipe, RelativeDuePipe, TimestampPipe } from '../../../shared/dates';
import { openTaskDialog } from '../../tasks/task-dialog';
import { CaseContext } from './case-context';

/**
 * The member workspace: a persistent member header plus section navigation. Sections are child
 * routes (/cases/:id/overview, /tasks, /activity) so each can be bookmarked and refreshed.
 */
@Component({
  selector: 'app-member-workspace',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatTabsModule,
    MatButtonModule,
    StatusBadge,
    PriorityIndicator,
    Flag,
    Icon,
    ErrorState,
    Skeleton,
    DatePipe,
    RelativeDuePipe,
    TimestampPipe,
  ],
  providers: [CaseContext],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './member-workspace.html',
  styleUrl: './member-workspace.scss',
})
export class MemberWorkspace {
  readonly caseId = input.required<string>();
  protected readonly ctx = inject(CaseContext);
  private readonly dialog = inject(MatDialog);
  private readonly announcer = inject(LiveAnnouncer);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly title = inject(Title);

  protected readonly sections = [
    { path: 'overview', label: 'Overview' },
    { path: 'tasks', label: 'Tasks' },
    { path: 'notes', label: 'Notes' },
    { path: 'activity', label: 'Activity' },
  ];

  protected readonly memberName = computed(() => {
    const m = this.ctx.detail()?.member;
    return m ? `${m.preferredName ?? m.firstName} ${m.lastName}` : '';
  });

  constructor() {
    effect(() => this.ctx.caseId.set(this.caseId()));
    // Section titles come from the route; prefix the member name once it's known.
    effect(() => {
      const name = this.memberName();
      const section = this.sections.find((s) => this.router.url.includes(`/${s.path}`))?.label;
      if (name) this.title.setTitle(`${section ? section + ' · ' : ''}${name} | ${APP_NAME}`);
    });
  }

  protected backToQueue(event: Event) {
    // Prefer history so the queue's filters, sort and page come back exactly as they were.
    const nav = this.router.lastSuccessfulNavigation();
    if (
      nav?.previousNavigation?.finalUrl?.toString().startsWith('/cases?') ||
      nav?.previousNavigation?.finalUrl?.toString() === '/cases'
    ) {
      event.preventDefault();
      this.location.back();
    }
  }

  protected newFollowUp() {
    const c = this.ctx.detail();
    if (!c) return;
    openTaskDialog(this.dialog, { caseId: c.id, memberName: this.memberName(), teamId: c.team.id })
      .afterClosed()
      .subscribe((task) => {
        if (task) {
          void this.announcer.announce(
            `Follow-up created: ${task.title}, due ${task.dueDate}.`,
            'polite',
          );
          void this.router.navigate(['/cases', c.id, 'tasks']);
        }
      });
  }
}
