import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { LABELS, type Note, type NoteType } from 'contracts/web';
import type { Observable } from 'rxjs';
import type { AppError } from '../../core/api';
import { Icon } from '../../design-system/icon';
import { NotesApi } from '../data-access';

export interface NoteDialogData {
  caseId: string;
  memberName: string;
  /** A draft to keep editing, or a submitted note to amend. Omit for a new note. */
  note?: Note;
  mode: 'new' | 'edit' | 'amend';
}

export interface NoteDialogResult {
  note: Note;
  action: 'draft' | 'submitted' | 'amended';
}

export function openNoteDialog(dialog: MatDialog, data: NoteDialogData) {
  // MatDialog traps focus inside and returns it to the opening button when closed.
  return dialog.open<NoteDialog, NoteDialogData, NoteDialogResult | undefined>(NoteDialog, {
    data,
    width: '40rem',
    maxWidth: '95vw',
    autoFocus: 'first-tabbable',
    restoreFocus: true,
    ariaLabelledBy: 'note-dialog-title',
  });
}

export const NOTE_TYPES = Object.keys(LABELS.noteType) as NoteType[];

const FIELD_LABELS = { type: 'Type', subject: 'Subject', body: 'Note' } as const;
type Field = keyof typeof FIELD_LABELS;

/**
 * Write a case note. A note can be saved as a draft (only its author sees it) and finished later,
 * or submitted. Submitted notes never change; corrections are added as amendments.
 */
@Component({
  selector: 'app-note-dialog',
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatInputModule,
    MatSelectModule,
    Icon,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title id="note-dialog-title">{{ title() }}</h2>
    <form
      [formGroup]="form"
      (ngSubmit)="save(data.mode === 'amend' ? 'amend' : 'submit')"
      novalidate
    >
      <mat-dialog-content>
        <p class="for">
          For <strong>{{ data.memberName }}</strong> · {{ data.caseId }}
        </p>

        @if (summary().length || serverError()) {
          <div
            #errorSummary
            class="summary"
            role="alert"
            tabindex="-1"
            aria-labelledby="note-summary-title"
          >
            <p id="note-summary-title" class="summary-title">
              <ds-icon name="alert" [size]="18" />
              {{
                serverError() && !summary().length
                  ? serverError()!.message
                  : 'Fix the following to save this note:'
              }}
            </p>
            @if (summary().length) {
              <ul>
                @for (e of summary(); track e.field) {
                  <li>
                    <a href="#" (click)="focusField(e.field, $event)"
                      >{{ e.label }}: {{ e.message }}</a
                    >
                  </li>
                }
              </ul>
            }
          </div>
        }

        @if (data.mode === 'amend') {
          <section class="original" aria-labelledby="original-h">
            <h3 id="original-h">{{ data.note!.subject }}</h3>
            <p>{{ data.note!.body }}</p>
          </section>
          <p class="hint">
            Submitted notes can't be changed. Your amendment is added under the note with your name
            and the time.
          </p>
        } @else {
          <div class="pair">
            <mat-form-field>
              <mat-label>Type</mat-label>
              <mat-select formControlName="type" required>
                @for (t of types; track t) {
                  <mat-option [value]="t">{{ labels[t] }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
            <mat-form-field>
              <mat-label>Subject</mat-label>
              <input
                matInput
                formControlName="subject"
                maxlength="120"
                required
                autocomplete="off"
              />
              @if (errorFor('subject'); as err) {
                <mat-error>{{ err }}</mat-error>
              }
            </mat-form-field>
          </div>
        }

        <mat-form-field class="full">
          <mat-label>{{ data.mode === 'amend' ? 'Amendment' : 'Note' }}</mat-label>
          <textarea
            matInput
            formControlName="body"
            rows="6"
            [attr.maxlength]="data.mode === 'amend' ? 2000 : 4000"
            required
          ></textarea>
          <mat-hint>{{
            data.mode === 'amend'
              ? 'What was wrong or missing, e.g. “Correction: the call was on the mobile number.”'
              : 'What happened and what comes next. Facts only, no clinical judgments.'
          }}</mat-hint>
          @if (errorFor('body'); as err) {
            <mat-error>{{ err }}</mat-error>
          }
        </mat-form-field>
      </mat-dialog-content>

      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Cancel</button>
        @if (data.mode !== 'amend') {
          <button
            mat-stroked-button
            type="button"
            [disabled]="submitting()"
            (click)="save('draft')"
          >
            Save draft
          </button>
        }
        <button mat-flat-button type="submit" [disabled]="submitting()">
          {{ submitting() ? 'Saving…' : data.mode === 'amend' ? 'Add amendment' : 'Submit note' }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styleUrl: '../tasks/task-dialog.scss',
  styles: `
    .original {
      margin-bottom: var(--space-4);
      padding: var(--space-3) var(--space-4);
      border-left: 4px solid var(--color-border);
      background: var(--color-surface-subtle);
      h3 {
        margin: 0 0 var(--space-1);
        font-size: var(--text-md, 1rem);
      }
      p {
        margin: 0;
        white-space: pre-line;
      }
    }
    .hint {
      margin: 0 0 var(--space-3);
      color: var(--color-text-secondary);
    }
  `,
})
export class NoteDialog {
  protected readonly data = inject<NoteDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<NoteDialog, NoteDialogResult | undefined>);
  private readonly api = inject(NotesApi);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly summaryEl = viewChild<ElementRef<HTMLElement>>('errorSummary');
  protected readonly types = NOTE_TYPES;
  protected readonly labels = LABELS.noteType;

  protected readonly title = computed(() =>
    this.data.mode === 'amend'
      ? 'Add an amendment'
      : this.data.mode === 'edit'
        ? 'Edit draft note'
        : 'New note',
  );

  private readonly editing = this.data.mode === 'edit' ? this.data.note : undefined;
  protected readonly form = new FormGroup({
    type: new FormControl<NoteType>(this.editing?.type ?? 'phone_contact', { nonNullable: true }),
    subject: new FormControl(this.editing?.subject ?? '', {
      nonNullable: true,
      // An amendment has no subject of its own.
      validators:
        this.data.mode === 'amend' ? [] : [Validators.required, Validators.maxLength(120)],
      updateOn: 'blur',
    }),
    body: new FormControl(this.editing?.body ?? '', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.maxLength(this.data.mode === 'amend' ? 2000 : 4000),
      ],
      updateOn: 'blur',
    }),
  });

  protected readonly submitting = signal(false);
  protected readonly submitted = signal(false);
  protected readonly serverError = signal<AppError | null>(null);
  private readonly formVersion = signal(0);

  constructor() {
    this.form.events.subscribe(() => this.formVersion.update((v) => v + 1));
  }

  protected errorFor(field: Field): string | null {
    this.formVersion();
    const c = this.form.controls[field];
    if (!c.errors || !(c.touched || this.submitted())) return null;
    if (c.errors['required'])
      return field === 'subject'
        ? 'Enter a short subject.'
        : this.data.mode === 'amend'
          ? 'Enter the amendment.'
          : 'Enter what happened.';
    if (c.errors['maxlength'])
      return `Keep this under ${c.errors['maxlength'].requiredLength} characters.`;
    return 'Check this field.';
  }

  protected readonly summary = computed(() => {
    this.formVersion();
    if (!this.submitted()) return [];
    return (Object.keys(FIELD_LABELS) as Field[])
      .map((f) => ({
        field: f,
        label: f === 'body' && this.data.mode === 'amend' ? 'Amendment' : FIELD_LABELS[f],
        message: this.errorFor(f),
      }))
      .filter((e): e is { field: Field; label: string; message: string } => !!e.message);
  });

  protected focusField(field: Field, event: Event) {
    event.preventDefault();
    this.host.nativeElement.querySelector<HTMLElement>(`[formControlName="${field}"]`)?.focus();
  }

  protected save(action: 'draft' | 'submit' | 'amend') {
    this.submitted.set(true);
    this.serverError.set(null);
    this.form.markAllAsTouched();
    this.form.updateValueAndValidity();
    if (this.form.invalid) {
      queueMicrotask(() => this.summaryEl()?.nativeElement.focus());
      return;
    }
    const v = this.form.getRawValue();
    const fields = { type: v.type, subject: v.subject.trim(), body: v.body.trim() };
    let request: Observable<Note>;
    if (action === 'amend') request = this.api.amend(this.data.note!.id, fields.body);
    else if (this.editing)
      request = this.api.update(this.editing.id, {
        version: this.editing.version,
        ...fields,
        ...(action === 'submit' ? { status: 'submitted' as const } : {}),
      });
    else
      request = this.api.create({
        caseId: this.data.caseId,
        ...fields,
        submit: action === 'submit',
      });

    this.submitting.set(true);
    request.subscribe({
      next: (note) =>
        this.ref.close({
          note,
          action: action === 'amend' ? 'amended' : action === 'submit' ? 'submitted' : 'draft',
        }),
      error: (e: AppError) => {
        this.submitting.set(false);
        this.serverError.set(e);
        queueMicrotask(() => this.summaryEl()?.nativeElement.focus());
      },
    });
  }
}
