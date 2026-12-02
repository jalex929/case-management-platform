import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { MatButtonModule } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import type { TaskStatus, TaskWithMember } from 'contracts/web';
import type { AppError } from '../../core/api';
import { Flag, PriorityIndicator, StatusBadge } from '../../design-system/badges';
import { Icon } from '../../design-system/icon';
import { DatePipe, RelativeDuePipe } from '../../shared/dates';
import { TasksApi } from '../data-access';

/**
 * A list of task cards with complete / reopen actions. Used in the case Tasks section and on
 * the Tasks page. Action buttons carry the task title in their accessible name.
 */
@Component({
  selector: 'app-task-list',
  imports: [
    RouterLink,
    MatButtonModule,
    StatusBadge,
    PriorityIndicator,
    Flag,
    Icon,
    DatePipe,
    RelativeDuePipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="tasks">
      @for (t of tasks(); track t.id) {
        <li class="task card" [class.done]="t.status === 'completed' || t.status === 'cancelled'">
          <div class="main">
            <h3 class="title">{{ t.title }}</h3>
            <p class="meta">
              <ds-status-badge kind="task" [status]="t.status" />
              <ds-priority [priority]="t.priority" />
              <span>{{ t.assignee.displayName }}</span>
              @if (showMember()) {
                <a [routerLink]="['/cases', t.caseId, 'tasks']"
                  >{{ t.memberDisplayName }} · {{ t.caseId }}</a
                >
              }
            </p>
            @if (t.description) {
              <p class="desc">{{ t.description }}</p>
            }
          </div>
          <div class="due">
            @if (t.status === 'completed') {
              <span class="muted">Completed {{ t.completedAt!.slice(0, 10) | date8601 }}</span>
            } @else if (t.dueDate) {
              <strong>{{ t.dueDate | date8601 }}</strong>
              @if (t.overdue) {
                <ds-flag>{{ t.dueDate | relativeDue }}</ds-flag>
              } @else {
                <span class="muted">{{ t.dueDate | relativeDue }}</span>
              }
            }
          </div>
          @if (canWrite()) {
            <div class="actions">
              @if (t.status === 'open' || t.status === 'in_progress') {
                <button
                  mat-stroked-button
                  type="button"
                  [attr.aria-label]="'Mark complete: ' + t.title"
                  [disabled]="busy() === t.id"
                  (click)="setStatus(t, 'completed')"
                >
                  <ds-icon name="check" [size]="16" /> Mark complete
                </button>
              } @else {
                <button
                  mat-button
                  type="button"
                  [attr.aria-label]="'Reopen: ' + t.title"
                  [disabled]="busy() === t.id"
                  (click)="setStatus(t, 'open')"
                >
                  Reopen
                </button>
              }
            </div>
          }
        </li>
      }
    </ul>
  `,
  styles: `
    .tasks {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: var(--space-3);
    }
    .task {
      display: grid;
      grid-template-columns: 1fr auto auto;
      gap: var(--space-4);
      align-items: center;
      padding: var(--space-4);
    }
    .task.done .title {
      color: var(--color-text-secondary);
    }
    .title {
      margin: 0 0 var(--space-2);
    }
    .meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2) var(--space-4);
      margin: 0;
      font-size: var(--text-sm);
      color: var(--color-text-secondary);
    }
    .desc {
      margin: var(--space-2) 0 0;
      font-size: var(--text-sm);
    }
    .due {
      display: grid;
      justify-items: end;
      gap: var(--space-1);
      white-space: nowrap;
      font-size: var(--text-sm);
    }
    @media (max-width: 40rem) {
      .task {
        grid-template-columns: 1fr;
      }
      .due {
        justify-items: start;
      }
    }
  `,
})
export class TaskList {
  readonly tasks = input.required<TaskWithMember[]>();
  readonly canWrite = input(false);
  readonly showMember = input(false);
  readonly failed = output<AppError>();

  private readonly api = inject(TasksApi);
  private readonly announcer = inject(LiveAnnouncer);
  protected readonly busy = signal<string | null>(null);

  protected setStatus(task: TaskWithMember, status: TaskStatus) {
    this.busy.set(task.id);
    this.api.update(task.id, { version: task.version, status }).subscribe({
      next: (t) => {
        this.busy.set(null);
        void this.announcer.announce(
          status === 'completed' ? `Completed: ${t.title}` : `Reopened: ${t.title}`,
          'polite',
        );
      },
      error: (e: AppError) => {
        this.busy.set(null);
        this.failed.emit(e);
      },
    });
  }
}
