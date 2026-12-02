import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LABELS, type CaseStatus, type Priority, type TaskStatus } from 'contracts/web';
import { Icon, type IconName } from './icon';

type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

const CASE_STATUS: Record<CaseStatus, { tone: Tone; icon: IconName }> = {
  open: { tone: 'info', icon: 'circle' },
  in_progress: { tone: 'info', icon: 'activity' },
  on_hold: { tone: 'warning', icon: 'pause' },
  closed: { tone: 'neutral', icon: 'check' },
};
const TASK_STATUS: Record<TaskStatus, { tone: Tone; icon: IconName }> = {
  open: { tone: 'info', icon: 'circle' },
  in_progress: { tone: 'info', icon: 'activity' },
  completed: { tone: 'success', icon: 'check' },
  cancelled: { tone: 'neutral', icon: 'x' },
};

/**
 * Status badge: tinted background, icon AND word, so status never depends on color alone.
 * Purely presentational; it is not focusable and has no role.
 */
@Component({
  selector: 'ds-status-badge',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ds-icon [name]="spec().icon" [size]="14" /><span>{{ label() }}</span>`,
  host: { '[attr.data-tone]': 'spec().tone', class: 'ds-badge' },
  styleUrl: './badges.scss',
})
export class StatusBadge {
  readonly kind = input<'case' | 'task'>('case');
  readonly status = input.required<CaseStatus | TaskStatus>();
  protected readonly spec = computed(() =>
    this.kind() === 'task'
      ? TASK_STATUS[this.status() as TaskStatus]
      : CASE_STATUS[this.status() as CaseStatus],
  );
  protected readonly label = computed(() =>
    this.kind() === 'task'
      ? LABELS.taskStatus[this.status() as TaskStatus]
      : LABELS.caseStatus[this.status() as CaseStatus],
  );
}

const PRIORITY: Record<Priority, { tone: Tone; icon: IconName }> = {
  high: { tone: 'danger', icon: 'arrow-up' },
  normal: { tone: 'neutral', icon: 'minus' },
  low: { tone: 'neutral', icon: 'arrow-down' },
};

/** Operational priority (set by people; not a clinical risk score). Icon + word. */
@Component({
  selector: 'ds-priority',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ds-icon [name]="spec().icon" [size]="14" /><span>{{ label() }}</span>`,
  host: { '[attr.data-tone]': 'spec().tone', class: 'ds-badge ds-badge--plain' },
  styleUrl: './badges.scss',
})
export class PriorityIndicator {
  readonly priority = input.required<Priority>();
  protected readonly spec = computed(() => PRIORITY[this.priority()]);
  protected readonly label = computed(() => LABELS.priority[this.priority()]);
}

/** A warning such as "2 overdue tasks". Same icon + text rule. */
@Component({
  selector: 'ds-flag',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ds-icon [name]="icon()" [size]="14" /><span><ng-content /></span>`,
  host: { '[attr.data-tone]': 'tone()', class: 'ds-badge' },
  styleUrl: './badges.scss',
})
export class Flag {
  readonly tone = input<Tone>('danger');
  readonly icon = input<IconName>('alert');
}
