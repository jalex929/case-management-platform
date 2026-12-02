import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageHeader } from '../../design-system/states';

@Component({
  selector: 'app-not-found-page',
  imports: [PageHeader, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ds-page-header
      heading="Page not found"
      subtitle="That address doesn't match any page in this demo."
    />
    <p>
      <a routerLink="/dashboard">Go to the dashboard</a> or <a routerLink="/cases">find a case</a>.
    </p>
  `,
})
export class NotFoundPage {}
