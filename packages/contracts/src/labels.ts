import type { CaseStatus, NoteType, Priority, TaskStatus } from './schemas';

/** Human labels, shared so the UI and API messages agree. */
export const LABELS = {
  caseStatus: { open: 'Open', in_progress: 'In progress', on_hold: 'On hold', closed: 'Closed' },
  taskStatus: { open: 'Open', in_progress: 'In progress', completed: 'Completed', cancelled: 'Cancelled' },
  priority: { low: 'Low', normal: 'Normal', high: 'High' },
  noteType: {
    phone_contact: 'Phone contact',
    appointment_coordination: 'Appointment coordination',
    general_update: 'General update',
    follow_up_attempt: 'Follow-up attempt',
    administrative: 'Administrative',
  },
} as const satisfies {
  caseStatus: Record<CaseStatus, string>;
  taskStatus: Record<TaskStatus, string>;
  priority: Record<Priority, string>;
  noteType: Record<NoteType, string>;
};
