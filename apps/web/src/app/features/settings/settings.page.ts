import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DemoSession } from '../../core/session';
import { PageHeader } from '../../design-system/states';
import { DatePipe } from '../../shared/dates';

@Component({
  selector: 'app-settings-page',
  imports: [PageHeader, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ds-page-header heading="Settings" />
    <section class="card panel" aria-labelledby="about-h">
      <h2 id="about-h">About this demo</h2>
      <p>
        Case Management Platform is a portfolio demonstration of an Angular workspace for healthcare
        case managers.
        <strong>Every member, case and task is synthetic.</strong> It is not an electronic health
        record, does not give clinical advice, and is not a production or HIPAA-compliant system.
      </p>
      <p>
        <strong>Sign-in is simulated.</strong> Use the “View as” menu to see the app as a case
        manager, a supervisor, an administrator or a member; your name and role show beside it. A
        member sees only a plain-language summary of their own case. The API still checks
        permissions on every request, the way a real backend must.
      </p>
      @if (session.demoReset(); as reset) {
        <p>
          <strong>This is a shared demo.</strong> Everyone visiting works with the same synthetic
          data, so you may see changes other visitors made. The data resets to a fresh copy every
          {{ reset.resetEveryMinutes === 60 ? 'hour' : reset.resetEveryMinutes + ' minutes' }}.
        </p>
      }
      <p>
        “Needs attention” and priority flags come from simple, named operational rules (for example,
        “has an overdue task”). They are reminders, not clinical risk predictions. Care decisions
        stay with people.
      </p>
    </section>
    <section class="card panel" aria-labelledby="time-h">
      <h2 id="time-h">Dates and time zone</h2>
      <p>Today is {{ session.today() | date8601 }}. Times are shown in {{ session.timeZone() }}.</p>
    </section>
  `,
  styles: `
    .panel {
      padding: var(--space-5);
      margin-bottom: var(--space-4);
      max-width: 48rem;
    }
    h2 {
      margin-bottom: var(--space-2);
    }
  `,
})
export class SettingsPage {
  protected readonly session = inject(DemoSession);
}
