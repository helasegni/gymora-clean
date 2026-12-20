import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { Icon } from '../../shared/icon';
import { AuthService } from '../../core/auth.service';
import { CartService } from '../../core/shop.service';
import { OrderService } from '../../core/order.service';
import { UserService } from '../../core/user.service';
import { NotificationService } from '../../core/notification.service';
import { PlanService } from '../../core/plan.service';
import { load, save } from '../../core/storage';

const SEEN_KEY = 'gymora.seenNotifications';

@Component({
  selector: 'app-navbar',
  imports: [RouterLink, DatePipe, Icon],
  templateUrl: './navbar.html',
  styleUrl: './navbar.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Navbar {
  private router = inject(Router);
  private host = inject(ElementRef<HTMLElement>);
  protected auth = inject(AuthService);
  protected user = inject(UserService);
  protected cart = inject(CartService);

  /** Ouvre / ferme la sidebar sur mobile */
  readonly menuToggle = output<void>();
  /** État du menu mobile (aria-expanded du bouton burger) */
  readonly menuOpen = input(false);

  protected readonly userMenuOpen = signal(false);
  protected readonly notifOpen = signal(false);
  private orders = inject(OrderService);
  private plan = inject(PlanService);
  protected notifs = inject(NotificationService);
  /** Interface adhérent : recherche, panier et rappels calculés localement */
  protected readonly isMember = computed(() => this.auth.role() === 'member');
  /** Accueil : affiché par son rôle (« Logged in as Receptionist »), sans nom d'utilisateur */
  protected readonly isReceptionist = computed(() => this.auth.role() === 'receptionist');
  /** Notifications locales déjà vues (identifiants, conservés d'une visite à l'autre) */
  private readonly seen = signal(new Set<string>(load<string[]>(SEEN_KEY, [])));

  /** Rappels calculés dans le navigateur : commande prête, séance dans les prochaines 24 h */
  private readonly local = computed(() => {
    if (!this.isMember()) return [];
    const next = this.plan.upcoming()[0];
    const soon = next && this.plan.start(next).getTime() - Date.now() < 24 * 3600_000;
    return [
      ...this.orders.recentlyReady().map((o) => ({
        id: `order-${o.id}`,
        title: `Order #${o.id} is ready for pickup`,
        text: `Show code ${o.pickupCode} at the reception and pay ${o.total} DT.`,
        link: '/supplements',
        date: o.readyAt,
      })),
      ...(soon
        ? [
            {
              id: `session-${next.id}`,
              title: 'Workout reminder',
              text: `${this.plan.info(next.type).label} at ${String(next.hour).padStart(2, '0')}:00. Don’t forget your water bottle.`,
              link: '/my-plan',
              date: this.plan.start(next).toISOString(),
            },
          ]
        : []),
    ];
  });

  /** Rappels locaux puis notifications du serveur (fermetures, jours fériés, abonnement…) */
  protected readonly notifications = computed(() => [
    ...this.local().map((n) => ({ ...n, unread: !this.seen().has(n.id) })),
    ...this.notifs.items().map((n) => ({
      id: `n-${n.id}`,
      title: n.title,
      text: n.body,
      link: n.link ?? '',
      date: n.createdAt,
      unread: !n.read,
    })),
  ]);
  protected readonly unread = computed(
    () => this.notifs.unread() + this.local().filter((n) => !this.seen().has(n.id)).length,
  );
  /** Logo : accueil du rôle connecté */
  protected readonly home = this.auth.home;
  protected readonly settingsLink = computed(() =>
    this.auth.role() === 'member' ? '/settings' : `${this.auth.home()}/settings`,
  );

  /** Recherche globale → Exercises Library (?q=...) */
  protected onSearch(value: string): void {
    const q = value.trim();
    if (q) this.router.navigate(['/exercises'], { queryParams: { q } });
  }
  protected toggleUserMenu(e: Event): void {
    e.stopPropagation();
    this.notifOpen.set(false);
    this.userMenuOpen.update((v) => !v);
  }
  protected toggleNotif(e: Event): void {
    e.stopPropagation();
    this.userMenuOpen.set(false);
    this.notifOpen.update((v) => !v);
    if (!this.notifOpen()) return;
    // les éléments restent marqués « nouveau » tant que le panneau est ouvert, puis passent à « lu »
    const ids = this.local().map((n) => n.id);
    this.seen.set(new Set(ids));
    save(SEEN_KEY, ids);
    this.notifs.markAllRead().catch(() => undefined);
  }
  protected logout(): void {
    this.userMenuOpen.set(false);
    this.auth.logout();
  }

  @HostListener('document:click', ['$event'])
  protected onDocClick(e: Event): void {
    if (!this.host.nativeElement.contains(e.target as Node)) {
      this.userMenuOpen.set(false);
      this.notifOpen.set(false);
    }
  }
  @HostListener('document:keydown.escape')
  protected onEsc(): void {
    this.userMenuOpen.set(false);
    this.notifOpen.set(false);
  }
}
