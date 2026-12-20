import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Icon, IconName } from '../../shared/icon';
import { AuthService } from '../../core/auth.service';
import { CalendarService } from '../../core/calendar.service';
import { Role } from '../../core/models';

interface NavLink {
  path: string;
  label: string;
  icon: IconName;
  exact?: boolean;
}

/** Menu de chaque type de compte */
const LINKS: Record<Role, NavLink[]> = {
  member: [
    { path: '/dashboard', label: 'Dashboard', icon: 'home' },
    { path: '/my-plan', label: 'My Plan', icon: 'calendar' },
    { path: '/coaches', label: 'Coaches', icon: 'users' },
    { path: '/exercises', label: 'Exercises Library', icon: 'dumbbell' },
    { path: '/supplements', label: 'Supplements', icon: 'jar' },
    { path: '/subscription', label: 'Subscription', icon: 'card' },
    { path: '/contact', label: 'Contact Reception', icon: 'mail' },
    { path: '/settings', label: 'Settings', icon: 'cog' },
  ],
  coach: [
    { path: '/coach/schedule', label: 'My Schedule', icon: 'calendar' },
    { path: '/coach/members', label: 'My Members', icon: 'users' },
    { path: '/coach/profile', label: 'Coach Profile', icon: 'user' },
    { path: '/coach/settings', label: 'Settings', icon: 'cog' },
  ],
  receptionist: [
    { path: '/reception', label: 'Overview', icon: 'home', exact: true },
    { path: '/reception/members', label: 'Members', icon: 'users' },
    { path: '/reception/orders', label: 'Orders', icon: 'bag' },
    { path: '/reception/messages', label: 'Messages', icon: 'mail' },
    { path: '/reception/calendar', label: 'Opening Calendar', icon: 'clock' },
    { path: '/reception/settings', label: 'Settings', icon: 'cog' },
  ],
};

@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, RouterLinkActive, Icon],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Sidebar {
  /** Mobile : la sidebar devient un tiroir */
  readonly open = input(false);
  readonly closed = output<void>();

  private auth = inject(AuthService);
  protected calendar = inject(CalendarService);
  protected readonly links = computed(() => LINKS[this.auth.role()]);
  /** Libellé du rôle sous le menu (personnel uniquement) */
  protected readonly roleLabel = computed(() =>
    this.auth.role() === 'coach'
      ? 'Coach space'
      : this.auth.role() === 'receptionist'
        ? 'Reception desk'
        : '',
  );
}
