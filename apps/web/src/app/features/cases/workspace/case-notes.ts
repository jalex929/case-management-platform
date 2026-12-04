import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatSelectModule } from '@angular/material/select';
import { LABELS, type Note, type NoteType } from 'contracts/web';
import { switchMap } from 'rxjs';
import { LOADING, keepPrevious, toLoad } from '../../../core/api';
import { DemoSession } from '../../../core/session';
import { Icon } from '../../../design-system/icon';
import { EmptyState, ErrorState, Skeleton } from '../../../design-system/states';
import { TimestampPipe } from '../../../shared/dates';
import { NotesApi } from '../../data-access';
import { NOTE_TYPES, openNoteDialog, type NoteDialogData } from '../../notes/note-dialog';
import { CaseContext } from './case-context';

/** Case notes: newest first, drafts on top, filterable by type. */
@Component({
  selector: 'app-case-notes',
  imports: [
    MatButtonModule,
    MatSelectModule,
    Icon,
    EmptyState,
    ErrorState,
    Skeleton,
    TimestampPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="head">
      <h2>Notes</h2>
      <div class="tools">
        <mat-form-field subscriptSizing="dynamic" class="type-filter">
          <mat-label>Type</mat-label>
          <mat-select [value]="type()" (valueChange)="type.set($event)">
            <mat-option value="">All types</mat-option>
            @for (t of types; track t) {
              <mat-option [value]="t">{{ labels[t] }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        @if (ctx.canWrite()) {
          <button mat-flat-button type="button" (click)="open('new')">
            <ds-icon name="plus" [size]="16" /> New note
          </button>
        }
      </div>
    </div>

    @if (state().status === 'error' && !state().data) {
      <ds-error-state [message]="$any(state()).error.message" (retry)="ctx.refresh()" />
    } @else if (!state().data) {
      <ds-skeleton [lines]="6" />
    } @else {
      <p class="count" aria-live="polite">
        {{ notes().length }} {{ notes().length === 1 ? 'note' : 'notes'
        }}{{ type() ? ' of type ' + typeLabel() : '' }}
      </p>
      @if (notes().length) {
        <ol class="notes">
          @for (n of notes(); track n.id) {
            <li class="card note" [class.draft]="n.status === 'draft'">
              <article [attr.aria-labelledby]="'note-' + n.id">
                <p class="eyebrow">
                  <span class="type">{{ labels[n.type] }}</span>
                  @if (n.status === 'draft') {
                    <span class="draft-tag"
                      ><ds-icon name="edit" [size]="14" /> Draft, only you can see it</span
                    >
                  }
                </p>
                <h3 [id]="'note-' + n.id">{{ n.subject }}</h3>
                <p class="meta">
                  {{ n.author.displayName }} ·
                  <time [attr.datetime]="n.submittedAt ?? n.updatedAt">{{
                    n.submittedAt ?? n.updatedAt | timestamp
                  }}</time>
                </p>
                <p class="body">{{ n.body }}</p>
                @if (n.amendments.length) {
                  <ul class="amendments" [attr.aria-label]="'Amendments to ' + n.subject">
                    @for (a of n.amendments; track a.id) {
                      <li>
                        <p class="amend-label">
                          Amendment · {{ a.author.displayName }} ·
                          <time [attr.datetime]="a.createdAt">{{ a.createdAt | timestamp }}</time>
                        </p>
                        <p>{{ a.body }}</p>
                      </li>
                    }
                  </ul>
                }
                @if (ctx.canWrite()) {
                  <div class="actions">
                    @if (n.status === 'draft') {
                      <button mat-stroked-button type="button" (click)="open('edit', n)">
                        Finish draft<span class="visually-hidden">: {{ n.subject }}</span>
                      </button>
                    } @else {
                      <button mat-button type="button" (click)="open('amend', n)">
                        Add amendment<span class="visually-hidden">: {{ n.subject }}</span>
                      </button>
                    }
                  </div>
                }
              </article>
            </li>
          }
        </ol>
      } @else {
        <ds-empty-state
          icon="note"
          [title]="type() ? 'No ' + typeLabel().toLowerCase() + ' notes' : 'No notes yet'"
          [detail]="
            type()
              ? 'Choose All types to see every note.'
              : 'Notes record each contact and what comes next.'
          "
        />
      }
    }
  `,
  styles: `
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      margin-bottom: var(--space-2);
    }
    .tools {
      display: flex;
      align-items: center;
      gap: var(--space-3);
    }
    .type-filter {
      width: 16rem;
    }
    .count {
      margin: 0 0 var(--space-3);
      color: var(--color-text-secondary);
    }
    .notes {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: var(--space-3);
    }
    .note {
      padding: var(--space-4) var(--space-5);
    }
    .note.draft {
      border-left: 4px solid var(--color-focus);
    }
    .eyebrow {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3);
      margin: 0 0 var(--space-1);
      font-size: var(--text-sm);
      font-weight: 650;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--color-text-secondary);
    }
    .draft-tag {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      color: var(--status-info-fg);
      text-transform: none;
      letter-spacing: 0;
    }
    h3 {
      margin: 0;
    }
    .meta {
      margin: var(--space-1) 0 var(--space-2);
      font-size: var(--text-sm);
      color: var(--color-text-secondary);
    }
    .body {
      margin: 0;
      white-space: pre-line;
      max-width: 70ch;
    }
    .amendments {
      list-style: none;
      margin: var(--space-3) 0 0;
      padding: 0;
      li {
        padding: var(--space-2) var(--space-3);
        border-left: 3px solid var(--color-border);
        background: var(--color-surface-subtle);
        p {
          margin: 0;
        }
      }
    }
    .amend-label {
      font-size: var(--text-sm);
      font-weight: 600;
      color: var(--color-text-secondary);
    }
    .actions {
      margin-top: var(--space-3);
    }
  `,
})
export class CaseNotes {
  protected readonly ctx = inject(CaseContext);
  private readonly api = inject(NotesApi);
  private readonly session = inject(DemoSession);
  private readonly dialog = inject(MatDialog);
  private readonly announcer = inject(LiveAnnouncer);
  protected readonly types = NOTE_TYPES;
  protected readonly labels = LABELS.noteType;
  protected readonly type = signal<NoteType | ''>('');
  protected readonly typeLabel = computed(() => {
    const t = this.type();
    return t ? LABELS.noteType[t] : '';
  });

  protected readonly state = toSignal(
    toObservable(
      computed(() => ({ id: this.ctx.caseId(), t: this.type(), v: this.session.dataVersion() })),
    ).pipe(
      switchMap(({ id, t }) => toLoad(this.api.forCase(id, t ? [t] : []))),
      keepPrevious(),
    ),
    { initialValue: LOADING },
  );
  protected readonly notes = computed<Note[]>(() => this.state().data?.items ?? []);

  protected open(mode: NoteDialogData['mode'], note?: Note) {
    const c = this.ctx.detail();
    if (!c) return;
    const memberName = `${c.member.preferredName ?? c.member.firstName} ${c.member.lastName}`;
    openNoteDialog(this.dialog, { caseId: c.id, memberName, mode, ...(note ? { note } : {}) })
      .afterClosed()
      .subscribe((result) => {
        if (!result) return;
        const what =
          result.action === 'amended'
            ? 'Amendment added'
            : result.action === 'submitted'
              ? 'Note submitted'
              : 'Draft saved';
        void this.announcer.announce(`${what}: ${result.note.subject}.`, 'polite');
      });
  }
}
