import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DemoSession } from '../../core/session';
import { TaskDialog } from './task-dialog';

/** The form is protected; tests drive it the way the template does. */
const formOf = (f: ComponentFixture<TaskDialog>) =>
  (f.componentInstance as unknown as { form: TaskDialog['form'] }).form;

describe('TaskDialog', () => {
  let close: ReturnType<typeof vi.fn>;
  let http: HttpTestingController;

  beforeEach(() => {
    close = vi.fn();
    TestBed.configureTestingModule({
      imports: [TaskDialog],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: MAT_DIALOG_DATA,
          useValue: { caseId: 'CASE-00035', memberName: 'Theo Marrowvale' },
        },
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
    const session = TestBed.inject(DemoSession);
    session.today.set('2026-12-02');
    session.users.set([
      {
        id: 'USR-cm-alvarez',
        displayName: 'Dana Alvarez',
        role: 'case_manager',
        title: 'Case Manager',
        teamId: 'TEAM-community',
      },
    ]);
    session.userId.set('USR-cm-alvarez');
    http = TestBed.inject(HttpTestingController);
  });

  function setup() {
    const f = TestBed.createComponent(TaskDialog);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    const submit = () => {
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      f.detectChanges();
    };
    return { f, el, submit };
  }

  it('defaults the due date to tomorrow (server today) and the assignee to me', () => {
    const { el } = setup();
    expect((el.querySelector('input[type="date"]') as HTMLInputElement).value).toBe('2026-12-03');
    expect(el.textContent).toContain('Thu, Dec 3, 2026 (Tomorrow)');
  });

  it('does not save an empty task and shows a linked error summary', () => {
    const { el, submit } = setup();
    submit();
    const summary = el.querySelector('[role="alert"]')!;
    expect(summary.textContent).toContain('Fix the following to save this task');
    expect(summary.querySelector('a')?.textContent).toContain('Task: Enter what needs to happen.');
    http.expectNone('/api/tasks');
    expect(close).not.toHaveBeenCalled();
  });

  it('rejects a past due date', () => {
    const { f, el, submit } = setup();
    formOf(f).setValue({
      title: 'Call',
      dueDate: '2026-12-01',
      assignedUserId: 'USR-cm-alvarez',
      priority: 'normal',
      description: '',
    });
    submit();
    expect(el.textContent).toContain('Choose today or a later date.');
    http.expectNone('/api/tasks');
  });

  it('posts a trimmed task and closes with the created task', () => {
    const { f, submit } = setup();
    formOf(f).patchValue({ title: '  Call about ride  ' });
    submit();
    const req = http.expectOne('/api/tasks');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      caseId: 'CASE-00035',
      title: 'Call about ride',
      dueDate: '2026-12-03',
      assignedUserId: 'USR-cm-alvarez',
      priority: 'normal',
    });
    req.flush({ id: 'TSK-1', title: 'Call about ride', dueDate: '2026-12-03' });
    expect(close).toHaveBeenCalledWith(expect.objectContaining({ id: 'TSK-1' }));
  });

  it('shows the server message when the API refuses (e.g. permissions)', () => {
    const { f, el, submit } = setup();
    formOf(f).patchValue({ title: 'Call' });
    submit();
    http.expectOne('/api/tasks').flush(
      {
        code: 'forbidden',
        message: 'Only the assigned case manager or a supervisor can change work on this case.',
      },
      { status: 403, statusText: 'Forbidden' },
    );
    f.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Only the assigned case manager',
    );
    expect(close).not.toHaveBeenCalled();
  });
});
