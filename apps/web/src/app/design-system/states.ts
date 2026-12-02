import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Icon, type IconName } from './icon';

/** Explains why nothing is shown and, where useful, what to do next (projected actions). */
@Component({
  selector: 'ds-empty-state',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ds-icon [name]="icon()" [size]="28" />
    <div>
      <p class="title">{{ title() }}</p>
      @if (detail()) {
        <p class="detail">{{ detail() }}</p>
      }
      <div class="actions"><ng-content /></div>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      gap: var(--space-4);
      align-items: flex-start;
      padding: var(--space-6);
      color: var(--color-text-secondary);
    }
    .title {
      margin: 0;
      font-weight: 600;
      color: var(--color-text-primary);
    }
    .detail {
      margin: var(--space-1) 0 0;
    }
    .actions:not(:empty) {
      margin-top: var(--space-3);
    }
  `,
})
export class EmptyState {
  readonly title = input.required<string>();
  readonly detail = input<string>();
  readonly icon = input<IconName>('inbox');
}

/**
 * A failed load with a way to recover. role="alert" so it is announced when it appears in place
 * of content the user was waiting for.
 */
@Component({
  selector: 'ds-error-state',
  imports: [Icon, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div role="alert" class="box">
      <ds-icon name="alert" [size]="22" />
      <div>
        <p class="title">{{ title() }}</p>
        <p class="detail">{{ message() }}</p>
        <button mat-stroked-button type="button" (click)="retry.emit()">Try again</button>
      </div>
    </div>
  `,
  styles: `
    .box {
      display: flex;
      gap: var(--space-3);
      padding: var(--space-4);
      border-radius: var(--radius-md);
      background: var(--status-danger-bg);
      color: var(--status-danger-fg);
    }
    .title {
      margin: 0;
      font-weight: 600;
    }
    .detail {
      margin: var(--space-1) 0 var(--space-3);
      color: var(--color-text-primary);
    }
  `,
})
export class ErrorState {
  readonly title = input('This couldn’t be loaded');
  readonly message = input.required<string>();
  readonly retry = output<void>();
}

/** Placeholder blocks sized like the content they stand in for (prevents layout shift). */
@Component({
  selector: 'ds-skeleton',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@for (l of linesArray(); track $index) {
    <span class="line" [style.width]="$index % 3 === 2 ? '60%' : '100%'"></span>
  }`,
  host: { 'aria-hidden': 'true' },
  styles: `
    :host {
      display: grid;
      gap: var(--space-2);
    }
    .line {
      display: block;
      height: var(--line-height, 1rem);
      border-radius: var(--radius-sm);
      background: linear-gradient(
        90deg,
        var(--color-surface-sunken),
        var(--color-surface-subtle),
        var(--color-surface-sunken)
      );
      background-size: 200% 100%;
      animation: shimmer 1.4s linear infinite;
    }
    @keyframes shimmer {
      to {
        background-position: -200% 0;
      }
    }
  `,
})
export class Skeleton {
  readonly lines = input(3);
  protected linesArray() {
    return Array.from({ length: this.lines() });
  }
}

/** Page title row with optional supporting text and actions. Pages own their single <h1>. */
@Component({
  selector: 'ds-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div>
      <ng-content select="[eyebrow]" />
      <h1>{{ heading() }}</h1>
      @if (subtitle()) {
        <p class="muted subtitle">{{ subtitle() }}</p>
      }
    </div>
    <div class="actions"><ng-content /></div>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-4);
      align-items: flex-end;
      justify-content: space-between;
      margin-bottom: var(--space-6);
    }
    .subtitle {
      margin: var(--space-1) 0 0;
    }
    .actions {
      display: flex;
      gap: var(--space-2);
    }
  `,
})
export class PageHeader {
  readonly heading = input.required<string>();
  readonly subtitle = input<string>();
}
