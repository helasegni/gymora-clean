import { randomUUID } from 'node:crypto';

/** Erreur HTTP renvoyée au client sous la forme { error: message } */
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** nom@domaine.ext : domaine en lettres, chiffres et tirets, extension d'au moins deux lettres */
export const EMAIL_RE =
  /^[a-z0-9_%+'-]+(\.[a-z0-9_%+'-]+)*@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;
export const MIN_PASSWORD = 8;

/** Profil par défaut d'un nouvel adhérent */
export function defaultProfile() {
  return {
    username: 'Member',
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    gender: 'male',
    birthDate: '',
    avatarUrl: '',
    weightKg: 70,
    heightCm: 170,
    bodyFatPct: 20,
    muscleMassPct: 35,
    addresses: [],
    prefs: { workoutReminders: true, planUpdates: true, promotions: false, newsletter: false },
    twoFactor: false,
    preferredCoachId: null,
  };
}

const str = (v, max, field) => {
  if (v === undefined) return undefined;
  if (typeof v !== 'string') throw new HttpError(400, `${field} must be a string.`);
  const s = v.trim();
  if (s.length > max) throw new HttpError(400, `${field} is too long (max ${max} characters).`);
  return s;
};
const num = (v, min, max, field) => {
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max)
    throw new HttpError(400, `${field} must be between ${min} and ${max}.`);
  return Math.round(n * 10) / 10;
};
/** Ne garde que les champs définis */
const defined = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

/**
 * Valide une mise à jour (partielle) du profil et renvoie le profil complet fusionné.
 * Les champs absents conservent leur valeur actuelle.
 */
export function mergeProfile(current, input) {
  if (!input || typeof input !== 'object') throw new HttpError(400, 'Invalid profile.');

  const patch = defined({
    username: str(input.username, 60, 'Username'),
    firstName: str(input.firstName, 60, 'First name'),
    lastName: str(input.lastName, 60, 'Last name'),
    email: str(input.email, 190, 'Email')?.toLowerCase(),
    phone: str(input.phone, 30, 'Phone'),
    birthDate: str(input.birthDate, 10, 'Date of birth'),
    weightKg: num(input.weightKg, 1, 400, 'Weight'),
    heightCm: num(input.heightCm, 50, 260, 'Height'),
    bodyFatPct: num(input.bodyFatPct, 2, 70, 'Body fat'),
    muscleMassPct: num(input.muscleMassPct, 5, 80, 'Muscle mass'),
    // twoFactor : activé / désactivé uniquement par /api/auth/2fa (code par e-mail, mot de passe)
  });

  if (patch.username === '') throw new HttpError(400, 'Username is required.');
  if (patch.email !== undefined && !EMAIL_RE.test(patch.email))
    throw new HttpError(400, 'Please enter a valid email address.');
  if (patch.birthDate && !/^\d{4}-\d{2}-\d{2}$/.test(patch.birthDate))
    throw new HttpError(400, 'Date of birth must be YYYY-MM-DD.');
  if (patch.heightCm !== undefined) patch.heightCm = Math.round(patch.heightCm);

  if (input.gender !== undefined) {
    if (input.gender !== 'male' && input.gender !== 'female')
      throw new HttpError(400, 'Gender must be "male" or "female".');
    patch.gender = input.gender;
  }
  if (input.avatarUrl !== undefined) {
    const url = String(input.avatarUrl);
    if (url && !/^(data:image\/(png|jpe?g|gif|webp);base64,|https?:\/\/|images\/)/.test(url))
      throw new HttpError(400, 'Invalid profile picture.');
    if (url.length > 1_500_000)
      throw new HttpError(413, 'Profile picture is too large (max ~1 MB).');
    patch.avatarUrl = url;
  }
  if (input.preferredCoachId !== undefined) {
    const id = input.preferredCoachId;
    if (id !== null && (typeof id !== 'string' || !/^c\d{1,3}$/.test(id)))
      throw new HttpError(400, 'Invalid coach.');
    patch.preferredCoachId = id; // existence vérifiée par la route /api/profile
  }
  if (input.prefs !== undefined) {
    const p = input.prefs ?? {};
    patch.prefs = {
      workoutReminders: !!p.workoutReminders,
      planUpdates: !!p.planUpdates,
      promotions: !!p.promotions,
      newsletter: !!p.newsletter,
    };
  }
  if (input.addresses !== undefined) {
    if (!Array.isArray(input.addresses) || input.addresses.length > 10)
      throw new HttpError(400, 'Invalid address list.');
    patch.addresses = input.addresses.map((a, i) => {
      const addr = {
        id: randomUUID(),
        label: str(a?.label ?? 'Address', 60, 'Address label') || 'Address',
        line1: str(a?.line1 ?? '', 190, 'Address'),
        city: str(a?.city ?? '', 80, 'City'),
        zip: str(a?.zip ?? '', 20, 'ZIP code'),
        country: str(a?.country ?? '', 80, 'Country'),
      };
      if (!addr.line1 || !addr.city)
        throw new HttpError(400, `Address #${i + 1}: street and city are required.`);
      return addr;
    });
  }
  return { ...current, ...patch };
}

/** Valide les données d'inscription */
export function validateRegistration(body) {
  const username = str(body?.username ?? '', 60, 'Username');
  const email = str(body?.email ?? '', 190, 'Email').toLowerCase();
  const password = typeof body?.password === 'string' ? body.password : '';
  const gender = body?.gender === 'female' ? 'female' : 'male';
  if (!username) throw new HttpError(400, 'Username is required.');
  if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Please enter a valid email address.');
  if (password.length < MIN_PASSWORD)
    throw new HttpError(400, `The password must contain at least ${MIN_PASSWORD} characters.`);
  return { username, email, password, gender };
}
