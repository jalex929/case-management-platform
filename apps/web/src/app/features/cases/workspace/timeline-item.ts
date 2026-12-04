import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { ActivityEvent } from 'contracts/web';
import { Icon, type IconName } from '../../../design-system/icon';
import { TimestampPipe } from '../../../shared/dates';

const ICONS: Partial<Record<ActivityEvent['type'], IconName>> = {
  case_opened: 'folder',
  task_created: 'plus',
  task_completed: 'check',
  task_cancelled: 'x',
  task_reopened: 'refresh',
  task_updated: 'activity',
  note_drafted: 'edit',
  note_draft_updated: 'edit',
  note_submitted: 'note',
  note_amended: 'edit',
};

/** One timeline entry: what happened, who did it, and when. */
@Component({
  selector: 'app-timeline-item',
  imports: [Icon, TimestampPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="marker"><ds-icon [name]="icon()" [size]="14" /></span>
    <div>
      <p class="summary">{{ event().summary }}</p>
      <p class="meta">
        {{ event().actor.displayName }} ·
        <time [attr.datetime]="event().occurredAt">{{ event().occurredAt | timestamp }}</time>
      </p>
    </div>
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: 2rem 1fr;
      gap: var(--space-3);
      padding-bottom: var(--space-4);
      position: relative;
    }
    :host::before {
      content: '';
      position: absolute;
      left: 0.95rem;
      top: 2rem;
      bottom: 0;
      border-left: 2px solid var(--color-border);
    }
    .marker {
      display: grid;
      place-items: center;
      width: 2rem;
      height: 2rem;
      border-radius: 50%;
      background: var(--status-info-bg);
      color: var(--status-info-fg);
    }
    .summary {
      margin: 0.3rem 0 0;
      font-weight: 600;
    }
    .meta {
      margin: var(--space-1) 0 0;
      font-size: var(--text-sm);
      color: var(--color-text-secondary);
    }
  `,
})
export class TimelineItem {
  readonly event = input.required<ActivityEvent>();
  protected readonly icon = computed(() => ICONS[this.event().type] ?? 'activity');
}
