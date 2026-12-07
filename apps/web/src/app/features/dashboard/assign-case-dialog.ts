import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatInputModule } from '@angular/material/input';
import type { CaseDetail, CaseQueuePage, CaseQueueRow } from 'contracts/web';
import { of } from 'rxjs';
import { LOADING, toLoad, type AppError } from '../../core/api';
import { DemoSession } from '../../core/session';
import { Icon } from '../../design-system/icon';
import { CasesApi } from '../data-access';

export interface AssignCaseDialogData {
  /** The team whose case managers can take the case. */
  teamId: string;
  /** Assign this one case (from the unassigned list). */
  case?: CaseQueueRow;
  /** Or rebalance: pick one of this case manager's active cases. */
  from?: { id: string; displayName: string };
}

export function openAssignCaseDialog(dialog: MatDialog, data: AssignCaseDialogData) {
  // MatDialog traps focus inside and returns it to the opening button when closed.
  return dialog.open<AssignCaseDialog, AssignCaseDialogData, CaseDetail | undefined>(
    AssignCaseDialog,
    {
      data,
      width: '32rem',
      maxWidth: '95vw',
      autoFocus: 'first-tabbable',
      restoreFocus: true,
      ariaLabelledBy: 'assign-dialog-title',
    },
  );
}

/** Supervisor assign (an unassigned case) or rebalance (move an active case to a teammate). */
@Component({
  selector: 'app-assign-case-dialog',
  imports: [MatDialogModule, MatButtonModule, MatInputModule, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title id="assign-dialog-title">
      {{ data.from ? 'Reassign a case from ' + data.from.displayName : 'Assign case' }}
    </h2>
    <form (submit)="submit($event)" novalidate>
      <mat-dialog-content>
        @if (data.case; as c) {
          <p class="for">
            <strong>{{ c.member.displayName }}</strong> · {{ c.caseId }} · Unassigned
          </p>
        }

        @if (error()) {
          <div #errorBox class="summary" role="alert" tabindex="-1">
            <ds-icon name="alert" [size]="18" />
            <span>{{ error()!.message }}</span>
          </div>
        }

        @if (data.from) {
          <mat-form-field class="full">
            <mat-label>Case to move</mat-label>
            <select
              matNativeControl
              name="caseId"
              required
              [value]="caseId()"
              (change)="caseId.set($any($event.target).value)"
            >
              <option value="" disabled>
                {{ fromCases().status === 'loading' ? 'Loading cases…' : 'Choose a case' }}
              </option>
              @for (c of fromCases().data?.items ?? []; track c.caseId) {
                <option [value]="c.caseId">{{ c.member.displayName }} · {{ c.caseId }}</option>
              }
            </select>
            <mat-hint>Active cases assigned to {{ data.from.displayName }}.</mat-hint>
          </mat-form-field>
        }

        <mat-form-field class="full">
          <mat-label>Assign to</mat-label>
          <select
            matNativeControl
            name="assignedUserId"
            required
            [value]="assigneeId()"
            (change)="assigneeId.set($any($event.target).value)"
          >
            <option value="" disabled>Choose a case manager</option>
            @for (u of assignees(); track u.id) {
              <option [value]="u.id">{{ u.displayName }} ({{ activeFor(u.id) }})</option>
            }
          </select>
          <mat-hint>Case managers on this team. Numbers are their active cases.</mat-hint>
        </mat-form-field>
      </mat-dialog-content>

      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Cancel</button>
        <button mat-flat-button type="submit" [disabled]="submitting()">
          {{ submitting() ? 'Saving…' : data.from ? 'Reassign case' : 'Assign case' }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .for {
      margin: 0 0 var(--space-4);
      color: var(--color-text-secondary);
    }
    .full {
      width: 100%;
    }
    .summary {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      margin-bottom: var(--space-4);
      padding: var(--space-3) var(--space-4);
      border-left: 4px solid var(--status-danger-fg);
      border-radius: var(--radius-sm);
      background: var(--status-danger-bg);
      color: var(--status-danger-fg);
      font-weight: 600;
    }
  `,
})
export class AssignCaseDialog {
  protected readonly data = inject<AssignCaseDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<AssignCaseDialog, CaseDetail | undefined>);
  private readonly api = inject(CasesApi);
  private readonly session = inject(DemoSession);
  private readonly errorBox = viewChild<ElementRef<HTMLElement>>('errorBox');

  /** Rebalance: the "from" case manager's active cases. */
  protected readonly fromCases = toSignal(
    toLoad(
      this.data.from
        ? this.api.list({
            assignee: this.data.from.id,
            status: 'open,in_progress,on_hold',
            sort: 'memberName',
            pageSize: 100,
          })
        : of<CaseQueuePage>({ items: [], total: 0, page: 1, pageSize: 100 }),
    ),
    { initialValue: LOADING },
  );
  /** Team workload, for the counts beside each name. */
  private readonly teamCases = toSignal(
    toLoad(
      this.api.list({
        team: this.data.teamId,
        status: 'open,in_progress,on_hold',
        pageSize: 100,
      }),
    ),
    { initialValue: LOADING },
  );

  protected readonly caseId = signal(this.data.case?.caseId ?? '');
  protected readonly assigneeId = signal('');
  protected readonly submitting = signal(false);
  protected readonly error = signal<AppError | null>(null);

  private readonly selected = computed(() =>
    this.data.case && this.data.case.caseId === this.caseId()
      ? this.data.case
      : (this.fromCases().data?.items ?? []).find((c) => c.caseId === this.caseId()),
  );
  protected readonly assignees = computed(() =>
    this.session
      .users()
      .filter(
        (u) =>
          u.role === 'case_manager' && u.teamId === this.data.teamId && u.id !== this.data.from?.id,
      ),
  );

  protected activeFor(userId: string): string {
    const data = this.teamCases().data;
    if (!data) return '…';
    const n = data.items.filter((c) => c.assignee?.id === userId).length;
    return `${n} active`;
  }

  protected submit(event: Event) {
    event.preventDefault();
    this.error.set(null);
    const c = this.selected();
    const assignedUserId = this.assigneeId();
    if (!c || !assignedUserId) {
      this.showError({
        kind: 'validation',
        message: !c ? 'Choose a case to move.' : 'Choose a case manager.',
      } as AppError);
      return;
    }
    this.submitting.set(true);
    this.api.assign(c.caseId, { version: c.version, assignedUserId }).subscribe({
      next: (updated) => this.ref.close(updated),
      error: (e: AppError) => {
        this.submitting.set(false);
        this.showError(
          e.kind === 'conflict'
            ? {
                ...e,
                message:
                  'Someone else changed this case after you opened it. Close this and try again with the latest.',
              }
            : e,
        );
      },
    });
  }

  private showError(e: AppError) {
    this.error.set(e);
    queueMicrotask(() => this.errorBox()?.nativeElement.focus());
  }
}
