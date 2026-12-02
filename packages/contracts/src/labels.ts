import type { CaseStatus, Priority, TaskStatus } from './schemas';

/** Human labels, shared so the UI and API messages agree. */
export const LABELS = {
  caseStatus: { open: 'Open', in_progress: 'In progress', on_hold: 'On hold', closed: 'Closed' },
  taskStatus: { open: 'Open', in_progress: 'In progress', completed: 'Completed', cancelled: 'Cancelled' },
  priority: { low: 'Low', normal: 'Normal', high: 'High' },
} as const satisfies {
  caseStatus: Record<CaseStatus, string>;
  taskStatus: Record<TaskStatus, string>;
  priority: Record<Priority, string>;
};
