import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** A person: initials, name and a second line (job title, team). Marks the signed-in user with "You". */
@Component({
  selector: 'ds-person',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="avatar" aria-hidden="true">{{ initials() }}</span>
    <span class="text">
      <span class="name"
        >{{ name() }}
        @if (you()) {
          <span class="you">You</span>
        }
      </span>
      @if (detail()) {
        <span class="detail">{{ detail() }}</span>
      }
    </span>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      min-width: 0;
    }
    .avatar {
      display: grid;
      place-items: center;
      flex: none;
      width: 2.25rem;
      height: 2.25rem;
      border-radius: 50%;
      background: var(--status-info-bg);
      color: var(--status-info-fg);
      font-size: var(--text-sm);
      font-weight: 750;
    }
    .text {
      display: flex;
      flex-direction: column;
      min-width: 0;
      line-height: 1.3;
    }
    .name {
      font-weight: 650;
    }
    .detail {
      font-size: var(--text-sm);
      color: var(--color-text-secondary);
    }
    .you {
      margin-left: var(--space-1);
      padding: 0 var(--space-2);
      border-radius: var(--radius-pill);
      background: var(--color-brand);
      color: var(--color-brand-contrast);
      font-size: var(--text-xs);
      font-weight: 700;
      vertical-align: 0.1em;
    }
  `,
})
export class Person {
  readonly name = input.required<string>();
  readonly detail = input<string>('');
  readonly you = input(false);
  protected readonly initials = computed(() =>
    this.name()
      .split(/\s+/)
      .map((p) => p[0] ?? '')
      .join('')
      .slice(0, 2)
      .toUpperCase(),
  );
}
