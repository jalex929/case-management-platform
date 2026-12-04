import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import type { CaseSummary } from 'contracts/web';
import type { AppError } from '../../../core/api';
import { Icon } from '../../../design-system/icon';
import { TimestampPipe } from '../../../shared/dates';
import { CasesApi } from '../../data-access';
import { CaseContext } from './case-context';

/**
 * On-demand AI summary of the case's submitted notes. It runs only when asked (each run costs
 * money), is labeled as AI-generated, and is never saved to the case: the notes stay the record.
 */
@Component({
  selector: 'app-case-ai-summary',
  imports: [MatButtonModule, Icon, TimestampPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card panel" aria-labelledby="ai-h" [attr.aria-busy]="loading()">
      <div class="panel-head">
        <h3 id="ai-h">AI summary of notes</h3>
        <button mat-stroked-button type="button" [disabled]="loading()" (click)="run()">
          {{ loading() ? 'Summarizing…' : result() ? 'Summarize again' : 'Summarize notes' }}
        </button>
      </div>

      <div aria-live="polite">
        @if (result(); as r) {
          <p class="tag">
            <ds-icon name="alert" [size]="14" /> AI-generated. Check it against the notes before
            acting on it.
          </p>
          <p class="text">{{ r.summary }}</p>
          <p class="meta">
            From {{ r.noteCount }} submitted {{ r.noteCount === 1 ? 'note' : 'notes' }} ·
            {{ r.model }} ·
            <time [attr.datetime]="r.generatedAt">{{ r.generatedAt | timestamp }}</time> · Not saved
            to the case
          </p>
        } @else if (error(); as e) {
          <p class="error" role="alert"><ds-icon name="alert" [size]="16" /> {{ e.message }}</p>
        } @else if (!loading()) {
          <p class="muted">
            A short summary of where this case stands and the next step, written by Claude from the
            submitted notes. Drafts are left out.
          </p>
        }
      </div>
    </section>
  `,
  styles: `
    .panel {
      padding: var(--space-5);
    }
    .panel-head {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: var(--space-3);
      margin-bottom: var(--space-3);
      h3 {
        margin: 0;
      }
    }
    .tag {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
      margin: 0 0 var(--space-2);
      padding: 0.125rem var(--space-2);
      border-radius: var(--radius-sm);
      background: var(--status-info-bg);
      color: var(--status-info-fg);
      font-size: var(--text-sm);
      font-weight: 600;
    }
    .text {
      margin: 0;
      white-space: pre-line;
      max-width: 70ch;
    }
    .meta,
    .muted {
      margin: var(--space-2) 0 0;
      font-size: var(--text-sm);
      color: var(--color-text-secondary);
    }
    .error {
      display: flex;
      gap: var(--space-2);
      align-items: center;
      margin: 0;
      color: var(--status-danger-fg);
    }
  `,
})
export class CaseAiSummary {
  private readonly ctx = inject(CaseContext);
  private readonly cases = inject(CasesApi);
  protected readonly loading = signal(false);
  protected readonly result = signal<CaseSummary | null>(null);
  protected readonly error = signal<AppError | null>(null);

  constructor() {
    // A different case starts blank.
    effect(() => {
      this.ctx.caseId();
      this.result.set(null);
      this.error.set(null);
    });
  }

  protected run() {
    this.loading.set(true);
    this.error.set(null);
    this.cases.summarize(this.ctx.caseId()).subscribe({
      next: (r) => {
        this.result.set(r);
        this.loading.set(false);
      },
      error: (e: AppError) => {
        this.result.set(null);
        this.error.set(e);
        this.loading.set(false);
      },
    });
  }
}
