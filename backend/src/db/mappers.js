import { orderStatus } from '../utils/orders.js';

// Conversion lignes SQL <-> objets métier

/** Colonnes nécessaires à l'authentification */
export const AUTH_COLS = 'id, email, password_hash, token_version, role, coach_id, two_factor';

export function toAuth(u) {
  return u
    ? {
        id: u.id,
        email: u.email,
        passwordHash: u.password_hash,
        tokenVersion: u.token_version,
        role: u.role ?? 'member',
        coachId: u.coach_id ?? null,
        twoFactor: !!u.two_factor,
      }
    : null;
}

export function toSession(s) {
  return {
    id: s.id,
    type: s.type,
    date: s.date,
    hour: s.hour,
    coachId: s.coach_id ?? null,
    attendance: s.attendance ?? null,
  };
}

/** Identité courte d'un utilisateur (listes des interfaces coach et accueil) */
export function toPerson(u, id = u.id) {
  const full = `${u.first_name ?? ''} ${u.last_name ?? ''}`.trim();
  return { id, name: full || u.username, username: u.username, avatarUrl: u.avatar_url || '' };
}

export function toSubscription(s) {
  return {
    planId: s.plan_id,
    billing: s.billing,
    nextBilling: s.next_billing,
    pending: s.pending_plan_id
      ? { planId: s.pending_plan_id, billing: s.pending_billing, since: s.pending_since }
      : null,
  };
}

export function toMember(u) {
  return {
    ...toPerson(u),
    email: u.email,
    phone: u.phone,
    gender: u.gender,
    birthDate: u.birth_date ?? '',
    createdAt: u.created_at,
    weightKg: u.weight_kg,
    heightCm: u.height_cm,
    bodyFatPct: u.body_fat_pct,
    muscleMassPct: u.muscle_mass_pct,
    preferredCoachId: u.preferred_coach_id ?? null,
    subscription: u.plan_id ? toSubscription(u) : null,
  };
}

export function toReward(r) {
  return {
    year: r.year,
    code: r.code,
    claimedAt: r.claimed_at,
    expiresAt: r.expires_at,
    redeemedAt: r.redeemed_at ?? null,
  };
}

export function toMessage(m) {
  return {
    id: m.id,
    topic: m.topic,
    subject: m.subject,
    body: m.body,
    status: m.status,
    createdAt: m.created_at,
    reply: m.reply ?? null,
    repliedAt: m.replied_at ?? null,
  };
}

export function toGymDay(d) {
  return {
    date: d.date,
    kind: d.kind,
    name: d.name,
    openHour: d.open_hour,
    closeHour: d.close_hour,
    note: d.note,
  };
}

/** Commandes + articles + statut de retrait */
export function withItems(orders, items) {
  return orders.map((o) => ({
    id: o.id,
    total: o.total,
    createdAt: o.created_at,
    ...orderStatus(o.id, o.created_at, o.collected_at),
    items: items
      .filter((i) => i.order_id === o.id)
      .map((i) => ({
        productId: i.product_id,
        name: i.name,
        unitPrice: i.unit_price,
        qty: i.qty,
      })),
  }));
}

export function toUserRow(p) {
  const b = (v) => (v ? 1 : 0);
  return {
    username: p.username,
    first_name: p.firstName,
    last_name: p.lastName,
    phone: p.phone,
    gender: p.gender,
    birth_date: p.birthDate,
    avatar_url: p.avatarUrl ?? '',
    weight_kg: p.weightKg,
    height_cm: p.heightCm,
    body_fat_pct: p.bodyFatPct,
    muscle_mass_pct: p.muscleMassPct,
    pref_workout_reminders: b(p.prefs.workoutReminders),
    pref_plan_updates: b(p.prefs.planUpdates),
    pref_promotions: b(p.prefs.promotions),
    pref_newsletter: b(p.prefs.newsletter),
    two_factor: b(p.twoFactor),
    preferred_coach_id: p.preferredCoachId ?? null,
  };
}

export function toProfile(u, addresses) {
  return {
    username: u.username,
    firstName: u.first_name,
    lastName: u.last_name,
    email: u.email,
    phone: u.phone,
    gender: u.gender,
    birthDate: u.birth_date,
    avatarUrl: u.avatar_url ?? '',
    weightKg: u.weight_kg,
    heightCm: u.height_cm,
    bodyFatPct: u.body_fat_pct,
    muscleMassPct: u.muscle_mass_pct,
    addresses: addresses.map((a) => ({ ...a })),
    prefs: {
      workoutReminders: !!u.pref_workout_reminders,
      planUpdates: !!u.pref_plan_updates,
      promotions: !!u.pref_promotions,
      newsletter: !!u.pref_newsletter,
    },
    twoFactor: !!u.two_factor,
    preferredCoachId: u.preferred_coach_id ?? null,
    role: u.role ?? 'member',
    coachId: u.coach_id ?? null,
  };
}
