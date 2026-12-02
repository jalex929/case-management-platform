import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { switchMap } from 'rxjs';
import { LOADING, keepPrevious, toLoad } from '../../../core/api';
import { DemoSession } from '../../../core/session';
import { EmptyState, ErrorState, Skeleton } from '../../../design-system/states';
import { CasesApi } from '../../data-access';
import { CaseContext } from './case-context';
import { TimelineItem } from './timeline-item';

/** The case timeline, built only from persisted activity events. */
@Component({
  selector: 'app-case-activity',
  imports: [MatButtonModule, EmptyState, ErrorState, Skeleton, TimelineItem],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2>Activity</h2>
    <p class="muted intro">
      Every change on this case, newest first. Entries come from the saved history and can't be
      edited.
    </p>
    @if (state().status === 'error' && !state().data) {
      <ds-error-state [message]="$any(state()).error.message" (retry)="ctx.refresh()" />
    } @else if (!state().data) {
      <ds-skeleton [lines]="6" />
    } @else if (state().data!.items.length === 0) {
      <ds-empty-state title="No activity yet" />
    } @else {
      <ol class="timeline">
        @for (e of state().data!.items; track e.id) {
          <li><app-timeline-item [event]="e" /></li>
        }
      </ol>
      @if (state().data!.items.length < state().data!.total) {
        <button mat-stroked-button type="button" (click)="more()">
          Show more ({{ state().data!.total - state().data!.items.length }} older)
        </button>
      }
    }
  `,
  styles: `
    .intro {
      margin: var(--space-1) 0 var(--space-4);
      font-size: var(--text-sm);
    }
    .timeline {
      list-style: none;
      margin: 0 0 var(--space-4);
      padding: 0;
    }
  `,
})
export class CaseActivity {
  protected readonly ctx = inject(CaseContext);
  private readonly api = inject(CasesApi);
  private readonly session = inject(DemoSession);
  private readonly pageSize = signal(25);

  protected readonly state = toSignal(
    toObservable(
      computed(() => ({
        id: this.ctx.caseId(),
        size: this.pageSize(),
        v: this.session.dataVersion(),
      })),
    ).pipe(
      switchMap(({ id, size }) => toLoad(this.api.activity(id, 1, size))),
      keepPrevious(),
    ),
    { initialValue: LOADING },
  );

  protected more() {
    this.pageSize.update((n) => Math.min(100, n + 25));
  }
}
