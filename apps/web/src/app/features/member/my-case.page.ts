import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { switchMap } from 'rxjs';
import { LOADING, keepPrevious, toLoad } from '../../core/api';
import { DemoSession } from '../../core/session';
import { StatusBadge } from '../../design-system/badges';
import { ErrorState, PageHeader, Skeleton } from '../../design-system/states';
import { DatePipe, relativeDue } from '../../shared/dates';
import { MemberApi } from '../data-access';

const CONTACT_LABEL = {
  phone: 'a phone call',
  email: 'email',
  text: 'a text message',
  mail: 'a letter',
};

/**
 * The member view (DECISIONS.md 2026-12-07): one read-only page in plain words. Who the case
 * manager is, how to reach the team, what is happening now and the next date. No notes, no tasks,
 * no other members; the API only serves this member's own summary.
 */
@Component({
  selector: 'app-my-case-page',
  imports: [PageHeader, Skeleton, ErrorState, StatusBadge, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ds-page-header
      [heading]="home() ? 'Hello, ' + home()!.firstName : 'Your case'"
      subtitle="Your case at a glance. This page is read-only."
    />
    @if (state().status === 'error' && !home()) {
      <ds-error-state [message]="$any(state()).error.message" (retry)="retry()" />
    } @else if (home(); as h) {
      <div class="grid">
        <section class="card panel" aria-labelledby="now-h">
          <h2 id="now-h">What is happening now</h2>
          <p class="status-line">Status: <ds-status-badge [status]="h.status" /></p>
          <p>{{ h.statusText }}</p>
          @if (h.holdText) {
            <p><strong>Why it is paused:</strong> {{ h.holdText }}</p>
          }
        </section>

        <section class="card panel" aria-labelledby="next-h">
          <h2 id="next-h">Your next step</h2>
          @if (h.nextContact; as next) {
            <p class="next-date">
              {{ next.date | date8601 }} <span class="muted">({{ relative(next.date) }})</span>
            </p>
            <p>{{ next.text }}</p>
          } @else if (h.status === 'closed') {
            <p>There is nothing scheduled. Contact the team if you need help again.</p>
          } @else {
            <p>No date is set yet. Your case manager will let you know the next date.</p>
          }
          @if (contactBy(); as by) {
            <p class="muted">You asked us to reach you by {{ by }}.</p>
          }
        </section>

        <section class="card panel" aria-labelledby="cm-h">
          <h2 id="cm-h">Your case manager</h2>
          @if (h.caseManager; as cm) {
            <p class="cm-name">{{ cm.displayName }}</p>
            <p class="muted">{{ cm.title }}, {{ h.team.name }} team</p>
          } @else {
            <p>
              A case manager will be assigned soon. The {{ h.team.name }} team can help until then.
            </p>
          }
        </section>

        <section class="card panel" aria-labelledby="reach-h">
          <h2 id="reach-h">How to reach the team</h2>
          <dl class="contact">
            <dt>Phone</dt>
            <dd>
              <a [href]="'tel:' + h.team.phone.replace(phoneStrip, '')">{{ h.team.phone }}</a>
            </dd>
            <dt>Email</dt>
            <dd>
              <a [href]="'mailto:' + h.team.email">{{ h.team.email }}</a>
            </dd>
            <dt>Hours</dt>
            <dd>{{ h.team.hours }}</dd>
          </dl>
          <p class="muted">Demo contact details. They are fictional and reach no one.</p>
        </section>
      </div>
      <p class="muted case-ref">Case reference: {{ h.caseId }}</p>
    } @else {
      <ds-skeleton [lines]="6" />
    }
  `,
  styles: `
    .grid {
      display: grid;
      gap: var(--space-4);
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
      max-width: 60rem;
    }
    .panel {
      padding: var(--space-5);
      min-width: 0;
      overflow-wrap: anywhere;
    }
    h2 {
      margin-bottom: var(--space-2);
    }
    p + p {
      margin-top: var(--space-2);
    }
    .status-line {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }
    .next-date,
    .cm-name {
      font-size: var(--text-lg);
      font-weight: 600;
    }
    .muted {
      color: var(--color-text-secondary);
    }
    .contact {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: var(--space-1) var(--space-3);
      margin: 0 0 var(--space-2);
    }
    .contact dt {
      font-weight: 600;
    }
    .contact dd {
      margin: 0;
      min-width: 0;
    }
    .case-ref {
      margin-top: var(--space-4);
    }
  `,
})
export class MyCasePage {
  private readonly api = inject(MemberApi);
  private readonly session = inject(DemoSession);
  private readonly reload = signal(0);
  protected readonly phoneStrip = /[^\d+]/g;

  protected readonly state = toSignal(
    toObservable(
      computed(() => [this.session.userId(), this.session.dataVersion(), this.reload()]),
    ).pipe(
      switchMap(() => toLoad(this.api.home())),
      keepPrevious(),
    ),
    { initialValue: LOADING },
  );
  protected readonly home = computed(() => this.state().data ?? null);
  protected readonly contactBy = computed(() => {
    const m = this.home()?.preferredContactMethod;
    return m ? CONTACT_LABEL[m] : null;
  });

  protected relative(date: string): string {
    return relativeDue(date, this.session.today());
  }

  protected retry(): void {
    this.reload.update((n) => n + 1);
  }
}
