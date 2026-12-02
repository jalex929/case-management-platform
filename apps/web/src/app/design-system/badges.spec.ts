import type { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { PriorityIndicator, StatusBadge } from './badges';

function render<T>(cmp: Type<T>, inputs: Record<string, unknown>) {
  const f = TestBed.createComponent(cmp);
  for (const [k, v] of Object.entries(inputs)) f.componentRef.setInput(k, v);
  f.detectChanges();
  return f.nativeElement as HTMLElement;
}

describe('status semantics never rely on color alone', () => {
  it('case status shows an icon and a word, with a tone for styling', () => {
    const el = render(StatusBadge, { status: 'on_hold' });
    expect(el.textContent?.trim()).toBe('On hold');
    expect(el.querySelector('svg')).not.toBeNull();
    expect(el.getAttribute('data-tone')).toBe('warning');
  });

  it('task status uses task labels', () => {
    const el = render(StatusBadge, { kind: 'task', status: 'completed' });
    expect(el.textContent?.trim()).toBe('Completed');
    expect(el.getAttribute('data-tone')).toBe('success');
  });

  it('icons are hidden from assistive technology (the word carries the meaning)', () => {
    const el = render(PriorityIndicator, { priority: 'high' });
    expect(el.textContent?.trim()).toBe('High');
    expect(el.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });
});
