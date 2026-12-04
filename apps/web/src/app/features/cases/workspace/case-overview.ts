import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { combineLatest, switchMap } from 'rxjs';
import { LOADING, keepPrevious, toLoad } from '../../../core/api';
import { DemoSession } from '../../../core/session';
import { Flag } from '../../../design-system/badges';
import { EmptyState, ErrorState, Skeleton } from '../../../design-system/states';
import { LABELS } from 'contracts/web';
import { DatePipe, RelativeDuePipe, TimestampPipe } from '../../../shared/dates';
import { CasesApi, NotesApi, TasksApi } from '../../data-access';
import { CaseAiSummary } from './case-ai-summary';
import { CaseContext } from './case-context';
import { TimelineItem } from './timeline-item';

const CONTACT = { phone: 'Phone', email: 'Email', text: 'Text message', mail: 'Mail' } as const;

/** Case overview: the summary and the next things to look at, each linking to its section. */
@Component({
  selector: 'app-case-overview',
  imports: [
    RouterLink,
    CaseAiSummary,
    Flag,
    EmptyState,
    ErrorState,
    Skeleton,
    TimelineItem,
    DatePipe,
    RelativeDuePipe,
    TimestampPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 class="visually-hidden">Overview</h2>
    <div class="grid">
      <section class="card panel" aria-labelledby="summary-h">
        <h3 id="summary-h">Case summary</h3>
        @if (ctx.detail(); as c) {
          <p>{{ c.summary }}</p>
          <dl class="facts">
            <dt>Preferred contact</dt>
            <dd>
              {{
                c.member.preferredContactMethod
                  ? contact[c.member.preferredContactMethod]
                  : 'Not recorded'
              }}
            </dd>
            <dt>Date of birth</dt>
            <dd>{{ c.member.dateOfBirth | date8601 }}</dd>
            <dt>Case opened</dt>
            <dd>{{ c.openedAt.slice(0, 10) | date8601 }}</dd>
          </dl>
        } @else {
          <ds-skeleton [lines]="4" />
        }
      </section>

      <section class="card panel" aria-labelledby="open-tasks-h">
        <div class="panel-head">
          <h3 id="open-tasks-h">Open tasks</h3>
          <a routerLink="../tasks">All tasks</a>
        </div>
        @if (data(); as d) {
          @if (d.openTasks.length) {
            <ul class="rows">
              @for (t of d.openTasks; track t.id) {
                <li>
                  <span class="grow">{{ t.title }}</span>
                  @if (t.overdue) {
                    <ds-flag>{{ t.dueDate | relativeDue }}</ds-flag>
                  } @else {
                    <span class="muted">{{ t.dueDate | relativeDue }}</span>
                  }
                </li>
              }
            </ul>
          } @else {
            <ds-empty-state icon="check-circle" title="No open tasks" />
          }
        } @else if (state().status === 'error') {
          <ds-error-state [message]="$any(state()).error.message" (retry)="ctx.refresh()" />
        } @else {
          <ds-skeleton [lines]="4" />
        }
      </section>

      <app-case-ai-summary class="wide" />

      <section class="card panel wide" aria-labelledby="latest-note-h">
        <div class="panel-head">
          <h3 id="latest-note-h">Latest note</h3>
          <a routerLink="../notes">All notes</a>
        </div>
        @if (data(); as d) {
          @if (d.latestNote; as n) {
            <p class="note-meta">
              <strong>{{ noteLabels[n.type] }}</strong> · {{ n.author.displayName }} ·
              <time [attr.datetime]="n.submittedAt">{{ n.submittedAt! | timestamp }}</time>
            </p>
            <p class="note-subject">{{ n.subject }}</p>
            <p class="note-body">{{ n.body }}</p>
          } @else {
            <ds-empty-state icon="note" title="No notes yet" />
          }
        } @else {
          <ds-skeleton [lines]="3" />
        }
      </section>

      <section class="card panel wide" aria-labelledby="recent-h">
        <div class="panel-head">
          <h3 id="recent-h">Recent activity</h3>
          <a routerLink="../activity">Full history</a>
        </div>
        @if (data(); as d) {
          <ol class="plain">
            @for (e of d.activity; track e.id) {
              <li><app-timeline-item [event]="e" /></li>
            }
          </ol>
        } @else {
          <ds-skeleton [lines]="4" />
        }
      </section>
    </div>
    <p class="muted coming">
      Assessments and care plans are added in later milestones of this demo.
    </p>
  `,
  styles: `
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--space-4);
    }
    .wide {
      grid-column: 1 / -1;
    }
    .panel {
      padding: var(--space-5);
    }
    .panel-head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      margin-bottom: var(--space-3);
    }
    .facts {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: var(--space-2) var(--space-4);
      margin: var(--space-3) 0 0;
      dt {
        color: var(--color-text-secondary);
      }
      dd {
        margin: 0;
      }
    }
    .rows,
    .plain {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    .rows li {
      display: flex;
      gap: var(--space-3);
      align-items: center;
      padding: var(--space-2) 0;
      border-top: 1px solid var(--color-border);
    }
    .rows li:first-child {
      border-top: 0;
    }
    .grow {
      flex: 1;
    }
    .note-meta {
      margin: 0;
      font-size: var(--text-sm);
      color: var(--color-text-secondary);
    }
    .note-subject {
      margin: var(--space-1) 0;
      font-weight: 650;
    }
    .note-body {
      margin: 0;
      white-space: pre-line;
      max-width: 70ch;
    }
    .coming {
      margin-top: var(--space-4);
      font-size: var(--text-sm);
    }
    @media (max-width: 64rem) {
      .grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class CaseOverview {
  protected readonly ctx = inject(CaseContext);
  private readonly tasks = inject(TasksApi);
  private readonly cases = inject(CasesApi);
  private readonly notes = inject(NotesApi);
  protected readonly noteLabels = LABELS.noteType;
  private readonly session = inject(DemoSession);
  protected readonly contact = CONTACT;

  protected readonly state = toSignal(
    toObservable(computed(() => ({ id: this.ctx.caseId(), v: this.session.dataVersion() }))).pipe(
      switchMap(({ id }) =>
        toLoad(
          combineLatest({
            tasks: this.tasks.forCase(id),
            activity: this.cases.activity(id, 1, 5),
            notes: this.notes.forCase(id),
          }),
        ),
      ),
      keepPrevious(),
    ),
    { initialValue: LOADING },
  );
  protected readonly data = computed(() => {
    const d = this.state().data;
    if (!d) return undefined;
    return {
      openTasks: d.tasks.items
        .filter((t) => t.status === 'open' || t.status === 'in_progress')
        .slice(0, 5),
      activity: d.activity.items,
      latestNote: d.notes.items.find((n) => n.status === 'submitted'),
    };
  });
}
