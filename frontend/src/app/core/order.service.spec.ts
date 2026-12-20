import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { OrderService } from './order.service';
import { Order } from './models';

describe('OrderService (retrait à la salle)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-24T10:00:00Z'));
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });
  afterEach(() => vi.useRealTimers());

  const order = (id: number, readyAt: string): Order => ({
    id,
    total: 89,
    createdAt: '2026-11-24T09:50:00Z',
    items: [{ productId: 'p1', name: 'Whey', unitPrice: 89, qty: 1 }],
    status: 'preparing',
    readyAt,
    collectedAt: null,
    pickupCode: `GYM-000${id}`,
  });

  it('switches an order from "preparing" to "ready" when its pickup time is reached', async () => {
    const svc = TestBed.inject(OrderService);
    const http = TestBed.inject(HttpTestingController);
    const loading = svc.load();
    http.expectOne('/api/orders').flush([order(1, '2026-11-24T10:20:00Z')]);
    await loading;

    expect(svc.orders()[0].status).toBe('preparing');
    expect(svc.recentlyReady()).toEqual([]);

    vi.advanceTimersByTime(21 * 60_000); // 10:21 : la commande est prête
    expect(svc.orders()[0].status).toBe('ready');
    expect(svc.recentlyReady().map((o) => o.pickupCode)).toEqual(['GYM-0001']);
  });

  it('puts a new order first', () => {
    const svc = TestBed.inject(OrderService);
    svc.add(order(2, '2026-11-24T10:30:00Z'));
    svc.add(order(3, '2026-11-24T10:40:00Z'));
    expect(svc.orders().map((o) => o.id)).toEqual([3, 2]);
  });
});
