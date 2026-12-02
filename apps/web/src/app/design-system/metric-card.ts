import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink, type Params } from '@angular/router';
import { Icon, type IconName } from './icon';

/**
 * A workload number that is also the way into the matching filtered list. The whole card is one
 * link whose accessible name reads "16 Overdue tasks, assigned to you".
 */
@Component({
  selector: 'ds-metric-card',
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a [routerLink]="link()" [queryParams]="query()" [attr.data-tone]="tone()">
      <span class="top">
        <ds-icon [name]="icon()" [size]="18" />
        <span class="label">{{ label() }}</span>
      </span>
      <span class="value">{{ value() ?? '–' }}</span>
      <span class="hint">{{ hint() }}</span>
    </a>
  `,
  styles: `
    a {
      display: grid;
      gap: var(--space-1);
      min-height: 7.5rem;
      padding: var(--space-4) var(--space-5);
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      background: var(--color-surface);
      box-shadow: var(--elevation-1);
      color: var(--color-text-primary);
      text-decoration: none;
      transition: border-color var(--motion-fast);
    }
    a:hover {
      border-color: var(--color-border-strong);
    }
    a:hover .label {
      text-decoration: underline;
    }
    .top {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      color: var(--color-text-secondary);
      font-weight: 600;
      font-size: var(--text-sm);
    }
    a[data-tone='danger'] .top {
      color: var(--status-danger-fg);
    }
    a[data-tone='warning'] .top {
      color: var(--status-warning-fg);
    }
    .value {
      font-size: 2rem;
      font-weight: 650;
      line-height: 1.1;
      font-variant-numeric: tabular-nums;
    }
    .hint {
      font-size: var(--text-sm);
      color: var(--color-text-secondary);
    }
  `,
})
export class MetricCard {
  readonly label = input.required<string>();
  readonly value = input<number | null>(null);
  readonly hint = input('');
  readonly icon = input<IconName>('folder');
  readonly tone = input<'neutral' | 'warning' | 'danger'>('neutral');
  readonly link = input.required<string>();
  readonly query = input<Params>({});
}
