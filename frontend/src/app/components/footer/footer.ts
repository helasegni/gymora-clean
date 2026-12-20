import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../shared/icon';
import { AuthService } from '../../core/auth.service';
import { CalendarService } from '../../core/calendar.service';
import { hourLabel } from '../../core/date-utils';

@Component({
  selector: 'app-footer',
  imports: [RouterLink, Icon],
  templateUrl: './footer.html',
  styleUrl: './footer.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Footer {
  private auth = inject(AuthService);
  private calendar = inject(CalendarService);
  protected readonly year = new Date().getFullYear();
  /** Pages d'information : espace adhérent uniquement */
  protected readonly isMember = computed(() => this.auth.role() === 'member');
  protected readonly home = this.auth.home;
  /** « Mon–Sat 07:00–22:00 · Sun 07:00–15:00 » */
  protected readonly hours = computed(() => {
    const w = this.calendar.weekdayHours();
    const s = this.calendar.sundayHours();
    return `Mon–Sat ${hourLabel(w.open)}–${hourLabel(w.close)} · Sun ${hourLabel(s.open)}–${hourLabel(s.close)}`;
  });
  protected readonly links = [
    { path: '/about', label: 'About' },
    { path: '/help', label: 'Help' },
    { path: '/contact', label: 'Contact' },
    { path: '/terms', label: 'Terms' },
    { path: '/privacy', label: 'Privacy' },
  ];
  protected readonly social = [
    { label: 'Instagram', icon: 'instagram', url: 'https://www.instagram.com/' },
    { label: 'X', icon: 'twitter', url: 'https://x.com/' },
    { label: 'YouTube', icon: 'youtube', url: 'https://www.youtube.com/' },
    { label: 'Discord', icon: 'discord', url: 'https://discord.com/' },
  ] as const;
}
