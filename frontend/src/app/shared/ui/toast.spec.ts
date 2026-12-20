import { TestBed } from '@angular/core/testing';
import { ToastService } from './toast';

describe('ToastService', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('shows a toast then hides it automatically', () => {
    const svc = TestBed.inject(ToastService);
    svc.success('Saved.');
    expect(svc.items()).toEqual([expect.objectContaining({ text: 'Saved.', kind: 'success' })]);
    vi.advanceTimersByTime(4000);
    expect(svc.items()).toEqual([]);
  });

  it('keeps at most three toasts on screen', () => {
    const svc = TestBed.inject(ToastService);
    ['a', 'b', 'c', 'd'].forEach((t) => svc.show(t));
    expect(svc.items().map((t) => t.text)).toEqual(['b', 'c', 'd']);
  });

  it('can be dismissed manually', () => {
    const svc = TestBed.inject(ToastService);
    svc.error('Oops');
    svc.dismiss(svc.items()[0].id);
    expect(svc.items()).toEqual([]);
  });
});
