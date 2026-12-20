import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import {
  Attendance,
  Billing,
  Coach,
  CoachBlock,
  CoachMember,
  CoachSession,
  Gender,
  GymDay,
  Member,
  PlanId,
  StaffMessage,
  StaffBirthdayReward,
  StaffOrder,
} from './models';
import { API } from './api';

/** Interface coach : /api/coach */
@Injectable({ providedIn: 'root' })
export class CoachService {
  private http = inject(HttpClient);

  schedule(from: string, to: string) {
    return firstValueFrom(
      this.http.get<{ coach: Coach; sessions: CoachSession[]; blocks: CoachBlock[] }>(
        `${API}/coach/schedule`,
        { params: { from, to } },
      ),
    );
  }
  setAttendance(id: string, attendance: Attendance | null) {
    return firstValueFrom(
      this.http.patch<CoachSession>(`${API}/coach/sessions/${id}`, { attendance }),
    );
  }
  cancelSession(id: string, reason: string) {
    return firstValueFrom(
      this.http.delete<void>(`${API}/coach/sessions/${id}`, { body: { reason } }),
    );
  }
  block(date: string, hours: number[]) {
    return firstValueFrom(this.http.post<CoachBlock[]>(`${API}/coach/blocks`, { date, hours }));
  }
  unblock(id: string) {
    return firstValueFrom(this.http.delete<void>(`${API}/coach/blocks/${id}`));
  }
  members() {
    return firstValueFrom(this.http.get<CoachMember[]>(`${API}/coach/members`));
  }
  profile() {
    return firstValueFrom(this.http.get<Coach>(`${API}/coach/profile`));
  }
  updateProfile(data: Pick<Coach, 'specialty' | 'bio' | 'photo'>) {
    return firstValueFrom(this.http.put<Coach>(`${API}/coach/profile`, data));
  }
}

export interface ReceptionOverviewData {
  members: number;
  activeMembers: number;
  pending: Member[];
  expiring: Member[];
  ordersReady: StaffOrder[];
  ordersPreparing: number;
  openMessages: number;
  todaySessions: number;
  upcomingDays: GymDay[];
  /** Cadeaux d'anniversaire réclamés, à remettre */
  birthdayRewards: StaffBirthdayReward[];
}

export interface NewMember {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  gender: Gender;
  planId: PlanId;
  billing: Billing;
}

/** Interface accueil : /api/reception */
@Injectable({ providedIn: 'root' })
export class ReceptionService {
  private http = inject(HttpClient);

  overview() {
    return firstValueFrom(this.http.get<ReceptionOverviewData>(`${API}/reception/overview`));
  }
  members() {
    return firstValueFrom(this.http.get<Member[]>(`${API}/reception/members`));
  }
  register(data: NewMember) {
    return firstValueFrom(
      this.http.post<{ member: Member; tempPassword: string }>(`${API}/reception/members`, data),
    );
  }
  /** Paiement reçu : active / renouvelle la formule */
  recordPayment(memberId: number, planId: PlanId, billing: Billing) {
    return firstValueFrom(
      this.http.post<{ member: Member; paid: number }>(
        `${API}/reception/members/${memberId}/payment`,
        { planId, billing },
      ),
    );
  }
  /** Supprime le compte d'un adhérent */
  deleteMember(memberId: number) {
    return firstValueFrom(this.http.delete<void>(`${API}/reception/members/${memberId}`));
  }
  rejectPending(memberId: number) {
    return firstValueFrom(this.http.delete<Member>(`${API}/reception/members/${memberId}/pending`));
  }
  /** Barre protéinée d'anniversaire remise à l'adhérent */
  redeemBirthday(code: string) {
    return firstValueFrom(
      this.http.post<void>(
        `${API}/reception/birthday-rewards/${encodeURIComponent(code)}/redeem`,
        {},
      ),
    );
  }
  orders() {
    return firstValueFrom(this.http.get<StaffOrder[]>(`${API}/reception/orders`));
  }
  collect(orderId: number) {
    return firstValueFrom(
      this.http.post<StaffOrder>(`${API}/reception/orders/${orderId}/collect`, {}),
    );
  }
  messages() {
    return firstValueFrom(this.http.get<StaffMessage[]>(`${API}/reception/messages`));
  }
  reply(id: number, reply: string) {
    return firstValueFrom(
      this.http.post<StaffMessage>(`${API}/reception/messages/${id}/reply`, { reply }),
    );
  }
  saveDays(data: {
    from: string;
    to?: string;
    kind: 'holiday' | 'closure';
    name: string;
    closed: boolean;
    openHour?: number;
    closeHour?: number;
    note?: string;
  }) {
    return firstValueFrom(
      this.http.post<{ days: GymDay[]; cancelled: number; emailed: number }>(
        `${API}/reception/calendar`,
        data,
      ),
    );
  }
  /** Annonce à tous les adhérents : notification in-app + e-mail */
  announce(subject: string, message: string) {
    return firstValueFrom(
      this.http.post<{ notified: number; emailed: number }>(`${API}/reception/announcements`, {
        subject,
        message,
      }),
    );
  }
  resetDay(date: string) {
    return firstValueFrom(this.http.delete<void>(`${API}/reception/calendar/${date}`));
  }
}
