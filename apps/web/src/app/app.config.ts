import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { MatPaginatorIntl } from '@angular/material/paginator';
import { provideRouter, TitleStrategy, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { AccessibleTitleStrategy } from './core/route-a11y';
import { DemoSession, demoUserInterceptor } from './core/session';

/** Paginator labels written for screen readers ("Page 2 of 7", not "26 – 50 of 160" only). */
function paginatorIntl(): MatPaginatorIntl {
  const intl = new MatPaginatorIntl();
  intl.itemsPerPageLabel = 'Rows per page';
  intl.getRangeLabel = (page, pageSize, length) => {
    if (length === 0) return 'No results';
    const start = page * pageSize + 1;
    const end = Math.min(length, (page + 1) * pageSize);
    return `${start}–${end} of ${length}`;
  };
  return intl;
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withFetch(), withInterceptors([demoUserInterceptor])),
    provideAppInitializer(() => inject(DemoSession).init()),
    { provide: TitleStrategy, useClass: AccessibleTitleStrategy },
    { provide: MatPaginatorIntl, useFactory: paginatorIntl },
    { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { appearance: 'outline' } },
  ],
};
