import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
  type AbstractControl,
  type ValidationErrors,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';
import { MatSelectModule } from '@angular/material/select';
import { isDateOnly, type Priority, type TaskWithMember } from 'contracts/web';
import type { AppError } from '../../core/api';
import { DemoSession } from '../../core/session';
import { Icon } from '../../design-system/icon';
import { formatDate, quickDueDates, relativeDue } from '../../shared/dates';
import { TasksApi } from '../data-access';

export interface TaskDialogData {
  caseId: string;
  memberName: string;
  /** The case's team: tasks go to its case managers or its supervisor. */
  teamId?: string;
}

export function openTaskDialog(dialog: MatDialog, data: TaskDialogData) {
  // MatDialog traps focus inside and returns it to the opening button when closed.
  return dialog.open<TaskDialog, TaskDialogData, TaskWithMember | undefined>(TaskDialog, {
    data,
    width: '36rem',
    maxWidth: '95vw',
    autoFocus: 'first-tabbable',
    restoreFocus: true,
    ariaLabelledBy: 'task-dialog-title',
  });
}

function dueDateValidator(today: () => string) {
  return (c: AbstractControl<string>): ValidationErrors | null => {
    const v = c.value;
    if (!v) return null; // "required" reports this
    if (!isDateOnly(v)) return { date: true };
    if (v < today()) return { past: true };
    return null;
  };
}

const FIELD_LABELS = {
  title: 'Task',
  dueDate: 'Due date',
  assignedUserId: 'Assigned to',
  priority: 'Priority',
  description: 'Details',
} as const;
type Field = keyof typeof FIELD_LABELS;

/**
 * Create a follow-up task. Validation runs when a field is left or on submit (not while typing).
 * On a failed submit, an error summary lists each problem as a link that moves focus to the field.
 */
@Component({
  selector: 'app-task-dialog',
  imports: [
    ReactiveFormsModule,
    MatDialogModule,
    MatButtonModule,
    MatInputModule,
    MatSelectModule,
    MatRadioModule,
    Icon,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './task-dialog.html',
  styleUrl: './task-dialog.scss',
})
export class TaskDialog {
  protected readonly data = inject<TaskDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<TaskDialog, TaskWithMember | undefined>);
  private readonly api = inject(TasksApi);
  protected readonly session = inject(DemoSession);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly summaryEl = viewChild<ElementRef<HTMLElement>>('errorSummary');

  protected readonly quickDates = computed(() => quickDueDates(this.session.today()));
  protected readonly assignees = computed(() =>
    this.session
      .users()
      .filter(
        (u) => u.role !== 'administrator' && (!this.data.teamId || u.teamId === this.data.teamId),
      ),
  );

  protected readonly form = new FormGroup({
    title: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(120)],
      updateOn: 'blur',
    }),
    dueDate: new FormControl(quickDueDates(this.session.today())[0]!.value, {
      nonNullable: true,
      validators: [Validators.required, dueDateValidator(() => this.session.today())],
    }),
    assignedUserId: new FormControl(this.session.userId(), {
      nonNullable: true,
      validators: [Validators.required],
    }),
    priority: new FormControl<Priority>('normal', { nonNullable: true }),
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(2000)],
    }),
  });

  protected readonly submitting = signal(false);
  protected readonly submitted = signal(false);
  protected readonly serverError = signal<AppError | null>(null);
  private readonly serverFieldErrors = signal<Partial<Record<Field, string>>>({});
  private readonly formVersion = signal(0);

  constructor() {
    this.form.events.subscribe(() => this.formVersion.update((v) => v + 1));
  }

  protected errorFor(field: Field): string | null {
    this.formVersion();
    const c = this.form.controls[field];
    const server = this.serverFieldErrors()[field];
    if (server) return server;
    if (!c.errors || !(c.touched || this.submitted())) return null;
    if (c.errors['required'])
      return field === 'title'
        ? 'Enter what needs to happen.'
        : `Enter a ${FIELD_LABELS[field].toLowerCase()}.`;
    if (c.errors['maxlength'])
      return `Keep this under ${c.errors['maxlength'].requiredLength} characters.`;
    if (c.errors['date']) return 'Enter a real date.';
    if (c.errors['past']) return 'Choose today or a later date.';
    return 'Check this field.';
  }

  protected readonly summary = computed(() => {
    this.formVersion();
    this.serverFieldErrors();
    if (!this.submitted()) return [];
    return (Object.keys(FIELD_LABELS) as Field[])
      .map((f) => ({ field: f, label: FIELD_LABELS[f], message: this.errorFor(f) }))
      .filter(
        (e): e is { field: Field; label: (typeof FIELD_LABELS)[Field]; message: string } =>
          !!e.message,
      );
  });

  protected dueHint(): string {
    this.formVersion();
    const v = this.form.controls.dueDate.value;
    return v && isDateOnly(v) ? `${formatDate(v)} (${relativeDue(v, this.session.today())})` : '';
  }

  protected pickDate(value: string) {
    this.form.controls.dueDate.setValue(value);
    this.form.controls.dueDate.markAsTouched();
  }

  protected focusField(field: Field, event: Event) {
    event.preventDefault();
    const el = this.host.nativeElement.querySelector<HTMLElement>(`[formControlName="${field}"]`);
    el?.focus();
  }

  protected submit() {
    this.submitted.set(true);
    this.serverError.set(null);
    this.serverFieldErrors.set({});
    this.form.markAllAsTouched();
    this.form.updateValueAndValidity();
    if (this.form.invalid) {
      queueMicrotask(() => this.summaryEl()?.nativeElement.focus());
      return;
    }
    const v = this.form.getRawValue();
    this.submitting.set(true);
    this.api
      .create({
        caseId: this.data.caseId,
        title: v.title.trim(),
        dueDate: v.dueDate,
        assignedUserId: v.assignedUserId,
        priority: v.priority,
        ...(v.description.trim() ? { description: v.description.trim() } : {}),
      })
      .subscribe({
        next: (task) => this.ref.close(task),
        error: (e: AppError) => {
          this.submitting.set(false);
          this.serverError.set(e);
          if (e.fieldErrors) {
            const mapped: Partial<Record<Field, string>> = {};
            for (const [k, msg] of Object.entries(e.fieldErrors))
              if (k in FIELD_LABELS) mapped[k as Field] = msg;
            this.serverFieldErrors.set(mapped);
          }
          queueMicrotask(() => this.summaryEl()?.nativeElement.focus());
        },
      });
  }
}
