import { config } from '../config.js';
import { hashPassword } from '../utils/password.js';
import { defaultProfile } from '../utils/validate.js';
import { addDays, startOfWeek, toIso } from '../utils/dates.js';

/** Mot de passe des comptes de démonstration en local (en ligne : variable DEMO_PASSWORD) */
export const DEMO_PASSWORD = 'gymora123';

/** Comptes de démonstration (version féminine et masculine du dashboard) */
const DEMO_USERS = [
  {
    email: 'hela@gymora.tn',
    plan: 'basic',
    requested: 'pro',
    coaches: ['c3', 'c1'], // Sarah (coach préférée), Mira
    profile: {
      username: 'Hela',
      firstName: 'Hela',
      lastName: 'Segni',
      gender: 'female',
      phone: '+216 20 123 456',
      birthDate: '2004-03-15',
      weightKg: 58,
      heightCm: 165,
      bodyFatPct: 20.8,
      muscleMassPct: 36.4,
      addresses: [
        {
          id: 'addr-hela-1',
          label: 'Home',
          line1: '12 Rue de la Liberté',
          city: 'Tunis',
          zip: '1002',
          country: 'Tunisia',
        },
      ],
    },
  },
  {
    email: 'salem@gymora.tn',
    plan: 'pro',
    coaches: ['c2', 'c4'], // Daniel (coach préféré), Youssef
    profile: {
      username: 'Salem',
      firstName: 'Salem',
      lastName: 'Jabnoun',
      gender: 'male',
      phone: '+216 21 234 567',
      birthDate: '2001-12-10',
      weightKg: 68,
      heightCm: 178,
      bodyFatPct: 14.2,
      muscleMassPct: 42.8,
      addresses: [
        {
          id: 'addr-salem-1',
          label: 'Home',
          line1: '12 Rue de la Liberté',
          city: 'Tunis',
          zip: '1002',
          country: 'Tunisia',
        },
      ],
    },
  },
];

/** Comptes du personnel : un compte par coach de l'équipe, et l'accueil */
const STAFF_USERS = [
  { email: 'mira@gymora.tn', role: 'coach', coachId: 'c1', firstName: 'Mira', gender: 'female' },
  { email: 'daniel@gymora.tn', role: 'coach', coachId: 'c2', firstName: 'Daniel', gender: 'male' },
  { email: 'sarah@gymora.tn', role: 'coach', coachId: 'c3', firstName: 'Sarah', gender: 'female' },
  {
    email: 'youssef@gymora.tn',
    role: 'coach',
    coachId: 'c4',
    firstName: 'Youssef',
    gender: 'male',
  },
  {
    email: 'reception@gymora.tn',
    role: 'receptionist',
    firstName: 'Amina',
    lastName: 'Reception',
    gender: 'female',
  },
];

/** Crée les comptes de démonstration s'ils n'existent pas encore */
export async function seedDemoUsers(store, password = config.demoPassword || DEMO_PASSWORD) {
  for (const staff of STAFF_USERS) {
    if (await store.findUserByEmail(staff.email)) continue;
    await store.createUser({
      email: staff.email,
      passwordHash: await hashPassword(password),
      role: staff.role,
      coachId: staff.coachId ?? null,
      profile: {
        ...defaultProfile(),
        username: staff.role === 'receptionist' ? 'Reception' : staff.firstName,
        firstName: staff.firstName,
        lastName: staff.lastName ?? '',
        gender: staff.gender,
        email: staff.email,
        phone: '+216 71 000 000',
      },
    });
  }

  for (const demo of DEMO_USERS) {
    if (await store.findUserByEmail(demo.email)) continue;
    const id = await store.createUser({
      email: demo.email,
      passwordHash: await hashPassword(password),
      profile: {
        ...defaultProfile(),
        ...demo.profile,
        email: demo.email,
        preferredCoachId: demo.coaches[0],
      },
    });

    // Séances de la semaine en cours et de la suivante (mar. / mer. / jeu. / sam.)
    const monday = startOfWeek(new Date());
    const [main, other] = demo.coaches;
    const pattern = [
      [1, 'private-coach', 11, main],
      [2, 'abs', 13, null],
      [3, 'private-coach', 10, other],
      [5, 'crossfit', 10, null],
    ];
    for (const shift of [0, 7]) {
      for (const [day, type, hour, coachId] of pattern) {
        await store.createSession(id, {
          type,
          date: toIso(addDays(monday, day + shift)),
          hour,
          coachId,
        });
      }
    }
    await store.setSubscription(id, {
      planId: demo.plan,
      billing: 'monthly',
      nextBilling: addDays(new Date(), 5).toISOString(),
    });
    await store.addFavorite(id, 'e0');
    // Demande de formule en attente de paiement (visible dans l'interface accueil)
    if (demo.requested) await store.requestPlan(id, { planId: demo.requested, billing: 'monthly' });
  }
}
