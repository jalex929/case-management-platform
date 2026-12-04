import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/**
 * Small inline SVG icon set (no icon font, no external requests). Decorative by default
 * (aria-hidden); meaning is always carried by adjacent text.
 */
const PATHS = {
  alert: 'M12 3 2 21h20L12 3Zm0 6v5m0 3v.5',
  check: 'M5 12.5 10 17l9-10',
  'check-circle': 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-4 9.5 3 3 5-6',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3 2',
  'arrow-up': 'M12 19V5m-6 6 6-6 6 6',
  'arrow-down': 'M12 5v14m-6-6 6 6 6-6',
  minus: 'M5 12h14',
  plus: 'M12 5v14M5 12h14',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Zm4.6 11.1L20 20',
  'chevron-left': 'M15 5l-7 7 7 7',
  'chevron-right': 'M9 5l7 7-7 7',
  home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4v-9Z',
  folder: 'M3 6h6l2 2h10v11H3V6Z',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.5M4 12h.5M4 18h.5',
  settings:
    'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm0-6v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1',
  circle: 'M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z',
  pause: 'M9 6v12m6-12v12',
  x: 'M6 6l12 12M18 6 6 18',
  activity: 'M3 12h4l3-7 4 14 3-7h4',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4 21c1-4 4.5-6 8-6s7 2 8 6',
  users:
    'M9 4a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM2.5 20c.8-3.4 3.4-5 6.5-5s5.7 1.6 6.5 5M15.5 4.6a3.5 3.5 0 0 1 0 6.3M18 15.3c1.8.6 3 2.2 3.5 4.7',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  inbox: 'M3 13h5l2 3h4l2-3h5M5 5h14l2 8v6H3v-6l2-8Z',
  note: 'M6 3h9l4 4v14H6V3Zm9 0v4h4M9 12h7M9 16h7',
  edit: 'M4 20h4L19 9l-4-4L4 16v4Zm9-13 4 4',
} as const;

export type IconName = keyof typeof PATHS;

@Component({
  selector: 'ds-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg
    viewBox="0 0 24 24"
    [attr.width]="size()"
    [attr.height]="size()"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <path [attr.d]="d()" />
  </svg>`,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      line-height: 0;
    }
  `,
})
export class Icon {
  readonly name = input.required<IconName>();
  readonly size = input(16);
  protected readonly d = computed(() => PATHS[this.name()]);
}
