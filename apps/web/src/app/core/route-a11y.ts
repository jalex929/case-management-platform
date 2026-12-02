import { DOCUMENT } from '@angular/common';
import { afterNextRender, inject, Injectable, Injector } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

export const APP_NAME = 'Case Management Platform';

/**
 * Route changes in a single-page app are silent for screen reader users. After each navigation
 * this sets a descriptive document title and moves focus to the new page's <h1>, which screen
 * readers announce. Focus only moves on navigation, never on in-page updates.
 */
@Injectable({ providedIn: 'root' })
export class AccessibleTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private firstNavigation = true;
  private lastPath = '';

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const page = this.buildTitle(snapshot);
    this.title.setTitle(page ? `${page} | ${APP_NAME}` : APP_NAME);
    const path = snapshot.url.split('?')[0] ?? '';
    const previous = this.lastPath;
    this.lastPath = path;
    if (this.firstNavigation) {
      this.firstNavigation = false; // on first load, leave focus where the browser put it
      return;
    }
    // Filter changes on the same page, or switching sections inside one case, keep focus where it is
    // (on the control or the section tab). Only real page changes move focus to the new <h1>.
    if (path === previous || sameCase(path, previous)) return;
    afterNextRender(() => focusPageHeading(this.document), { injector: this.injector });
  }
}

export function focusPageHeading(doc: Document, attempts = 40): void {
  const h1 = doc.querySelector<HTMLElement>('main h1');
  // Lazy pages may render a tick later, and pages whose heading is data (a member's name) mark it
  // .loading until it arrives. Wait up to ~2s so the announced heading is the real one.
  if ((!h1 || h1.classList.contains('loading')) && attempts > 0) {
    setTimeout(() => focusPageHeading(doc, attempts - 1), 50);
    return;
  }
  if (!h1) return;
  h1.setAttribute('tabindex', '-1');
  h1.focus({ preventScroll: false });
}

function sameCase(a: string, b: string): boolean {
  const ca = /^\/cases\/([^/]+)\//.exec(a + '/');
  const cb = /^\/cases\/([^/]+)\//.exec(b + '/');
  return !!ca && !!cb && ca[1] === cb[1];
}
