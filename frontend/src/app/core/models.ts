export type Gender = 'male' | 'female';
/** Type de compte : adhérent, coach ou accueil (chacun a sa propre interface) */
export type Role = 'member' | 'coach' | 'receptionist';

export interface Address {
  id: string;
  label: string;
  line1: string;
  city: string;
  zip: string;
  country: string;
}

export interface Prefs {
  workoutReminders: boolean;
  planUpdates: boolean;
  promotions: boolean;
  newsletter: boolean;
}

export interface UserProfile {
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  gender: Gender;
  birthDate: string;
  avatarUrl: string;
  weightKg: number;
  heightCm: number;
  bodyFatPct: number;
  muscleMassPct: number;
  addresses: Address[];
  prefs: Prefs;
  twoFactor: boolean;
  /** Coach préféré (page Coaches), pré-sélectionné pour les séances privées */
  preferredCoachId: string | null;
  role: Role;
  /** Compte coach : fiche coach liée */
  coachId: string | null;
}

export type SessionType = 'crossfit' | 'abs' | 'private-coach';
export interface SessionTypeInfo {
  id: SessionType;
  label: string;
  description: string;
  color: string;
}
export interface Session {
  id: string;
  type: SessionType;
  date: string;
  hour: number;
  /** Coach d'une séance « private-coach » */
  coachId?: string | null;
  /** Pointage du coach */
  attendance?: Attendance | null;
}
export type Attendance = 'attended' | 'no-show'; // date = YYYY-MM-DD, 1 h per session
export interface Coach {
  id: string;
  name: string;
  specialty: string;
  photo: string;
  bio: string;
}

export type Muscle =
  'chest' | 'back' | 'shoulders' | 'arms' | 'biceps' | 'triceps' | 'legs' | 'calves' | 'abs';
export type Difficulty = 'easy' | 'medium' | 'hard';
export interface Exercise {
  id: string;
  name: string;
  muscle: Muscle;
  difficulty: Difficulty;
  equipment: string;
  image?: string | null;
  imageFemale?: string | null;
}

export type ProductCategory =
  'proteins' | 'creatine' | 'vitamins' | 'amino-acids' | 'weight-management' | 'snacks';
export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  price: number;
  rating: number;
  reviews: number;
  size: string;
  badge?: 'Bestseller' | 'Popular' | null;
  featured?: boolean;
  image?: string | null;
}
export interface CartItem {
  product: Product;
  qty: number;
}
export interface OrderItem {
  productId: string;
  name: string;
  unitPrice: number;
  qty: number;
}
/** Commande retirée et payée à l'accueil de la salle (pas de livraison) */
export type OrderStatus = 'preparing' | 'ready' | 'collected';
export interface Order {
  id: number;
  total: number;
  createdAt: string;
  items: OrderItem[];
  status: OrderStatus;
  /** Heure à laquelle la commande est prête à l'accueil */
  readyAt: string;
  /** Code à présenter à l'accueil */
  pickupCode: string;
  /** Payée et retirée à l'accueil */
  collectedAt: string | null;
}

export type PlanId = 'basic' | 'pro' | 'elite';
export type Billing = 'monthly' | 'yearly';
export type ContactTopic =
  'general' | 'booking' | 'subscription' | 'order' | 'technical' | 'feedback' | 'facility';
export interface ContactMessage {
  id: number;
  topic: ContactTopic;
  subject: string;
  body: string;
  status: 'open' | 'answered';
  createdAt: string;
  /** Réponse de l'accueil */
  reply: string | null;
  repliedAt: string | null;
}

export interface PlanInfo {
  id: PlanId;
  name: string;
  tagline: string;
  monthlyPrice: number;
  features: string[];
  popular?: boolean;
  icon: 'user' | 'bolt' | 'crown';
}

/** Formule choisie en ligne, activée après paiement à l'accueil */
export interface PendingPlan {
  planId: PlanId;
  billing: Billing;
  since: string;
  /** Prix mensuel */
  price?: number;
  /** Montant à régler à l'accueil (12 mois en annuel) */
  amountDue: number;
}
export interface Subscription {
  planId: PlanId;
  billing: Billing;
  nextBilling: string;
  price: number;
  expired: boolean;
  pending: PendingPlan | null;
}

// ----- Horaires et calendrier de la salle
export interface Hours {
  open: number;
  close: number;
}
/** Jour particulier : jour férié ou fermeture (openHour null : fermé toute la journée) */
export interface GymDay {
  date: string;
  kind: 'holiday' | 'closure';
  name: string;
  openHour: number | null;
  closeHour: number | null;
  note: string;
}
/** Horaires effectifs d'une journée */
export interface DayHours {
  date: string;
  open: number | null;
  close: number | null;
  closed: boolean;
  kind: 'regular' | 'holiday' | 'closure';
  name: string;
  note: string;
}

// ----- Notifications in-app
export interface AppNotification {
  id: number;
  kind: 'closure' | 'holiday' | 'subscription' | 'session' | 'message' | string;
  title: string;
  body: string;
  link: string | null;
  createdAt: string;
  read: boolean;
}

// ----- Cadeau d'anniversaire (barre protéinée offerte, à retirer dans les 48 h)
export interface BirthdayReward {
  year: number;
  /** Code à présenter à l'accueil */
  code: string;
  claimedAt: string;
  expiresAt: string;
  redeemedAt: string | null;
}
export interface BirthdayStatus {
  /** Dans les 48 h qui suivent le début du jour d'anniversaire */
  birthday: boolean;
  activeMembership: boolean;
  eligible: boolean;
  availableUntil: string | null;
  reward: BirthdayReward | null;
}
export interface StaffBirthdayReward extends BirthdayReward {
  member: Person;
}

// ----- Interfaces du personnel
/** Identité courte d'un adhérent */
export interface Person {
  id: number;
  name: string;
  username: string;
  avatarUrl: string;
}
export interface CoachSession extends Session {
  member: Person;
}
export interface CoachBlock {
  id: string;
  date: string;
  hour: number;
}
export interface CoachMember extends Omit<Person, 'username'> {
  email: string;
  phone: string;
  gender: Gender;
  weightKg: number;
  heightCm: number;
  bodyFatPct: number;
  muscleMassPct: number;
  planId: PlanId | null;
  preferred: boolean;
  sessions: number;
  attended: number;
  noShows: number;
  lastSession: { date: string; hour: number } | null;
  nextSession: { date: string; hour: number } | null;
}
export interface Member extends Person {
  email: string;
  birthDate: string;
  phone: string;
  gender: Gender;
  createdAt: string;
  preferredCoachId: string | null;
  subscription: Subscription | null;
}
export interface StaffOrder extends Order {
  member: Person;
}
export interface StaffMessage extends ContactMessage {
  member: Person & { email: string };
}
