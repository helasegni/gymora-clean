/**
 * Données de référence de Gymora (catalogue).
 * Elles sont insérées dans la base au premier démarrage (voir db/seed.js).
 */

/**
 * Bibliothèque d'exercices : une illustration par exercice (public/images/exercises/<fichier>.webp).
 * [fichier image, nom, muscle, difficulté, équipement]
 */
const EXERCISE_ROWS = [
  // Pectoraux
  ['chest-press', 'Machine Chest Press', 'chest', 'easy', 'Machine'],
  ['dumbbell-chest-press', 'Dumbbell Chest Press', 'chest', 'medium', 'Dumbbells'],
  ['incline-bench-press', 'Incline Bench Press', 'chest', 'medium', 'Barbell'],
  ['chest-fly', 'Pec Deck Fly', 'chest', 'easy', 'Machine'],
  ['pushups', 'Push-ups', 'chest', 'easy', 'Bodyweight'],
  // Dos
  ['back-lat-pulldown', 'Lat Pulldown', 'back', 'easy', 'Cable machine'],
  ['back-seated-cable-row', 'Seated Cable Row', 'back', 'easy', 'Cable machine'],
  ['back-lever-seated-row', 'Lever Seated Row', 'back', 'medium', 'Machine'],
  ['back-incline-row', 'Incline Dumbbell Row', 'back', 'medium', 'Dumbbells'],
  ['back-hyperextension', 'Hyperextension', 'back', 'medium', 'Roman chair'],
  // Épaules
  ['shoulders-press', 'Machine Shoulder Press', 'shoulders', 'medium', 'Machine'],
  ['shoulders-lateral-raises', 'Lateral Raises', 'shoulders', 'easy', 'Dumbbells'],
  ['shoulders-front-raises', 'Front Raises', 'shoulders', 'easy', 'Dumbbells'],
  [
    'shoulders-cable-one-arm-lateral-raise',
    'One-arm Cable Lateral Raise',
    'shoulders',
    'medium',
    'Cable machine',
  ],
  ['shoulders-rear-delt-flys', 'Rear Delt Fly', 'shoulders', 'medium', 'Machine'],
  ['shoulders-upright-row', 'Upright Row', 'shoulders', 'medium', 'Dumbbells'],
  ['shrug', 'Dumbbell Shrug', 'shoulders', 'easy', 'Dumbbells'],
  // Biceps
  ['alternate-biceps-curl', 'Alternate Biceps Curl', 'biceps', 'easy', 'Dumbbells'],
  ['biceps-hammer-curl', 'Hammer Curl', 'biceps', 'easy', 'Dumbbells'],
  // Triceps
  ['cable-triceps-pushdown', 'Triceps Pushdown', 'triceps', 'easy', 'Cable machine'],
  ['cable-triceps-extension', 'Overhead Cable Extension', 'triceps', 'medium', 'Cable machine'],
  ['triceps-bench-dip', 'Bench Dips', 'triceps', 'medium', 'Bench'],
  // Jambes
  ['leg-barbell-squat', 'Barbell Squat', 'legs', 'hard', 'Barbell'],
  ['leg-press', 'Leg Press', 'legs', 'easy', 'Machine'],
  ['leg-dumbbell-lunges', 'Dumbbell Lunges', 'legs', 'medium', 'Dumbbells'],
  ['leg-sumo-squat', 'Sumo Squat', 'legs', 'medium', 'Dumbbell'],
  ['leg-extension', 'Leg Extension', 'legs', 'easy', 'Machine'],
  ['lying-leg-curl', 'Lying Leg Curl', 'legs', 'easy', 'Machine'],
  // Mollets
  ['dumbbell-calf-raise', 'Dumbbell Calf Raise', 'calves', 'easy', 'Dumbbells'],
  ['seated-calf-raise', 'Seated Calf Raise', 'calves', 'easy', 'Machine'],
  // Abdominaux
  ['abs-front-plank', 'Front Plank', 'abs', 'easy', 'Bodyweight'],
  ['abs-crunch-floor', 'Floor Crunch', 'abs', 'easy', 'Bodyweight'],
  ['abs-alternate-heel-touchers', 'Alternate Heel Touchers', 'abs', 'easy', 'Bodyweight'],
  ['abs-elbow-to-knee', 'Elbow-to-Knee Crunch', 'abs', 'medium', 'Bodyweight'],
  ['abs-russian-twist', 'Russian Twist', 'abs', 'medium', 'Bodyweight'],
  ['abs-leg-raise', 'Lying Leg Raise', 'abs', 'hard', 'Bodyweight'],
];

/** Exercices disposant d'une illustration féminine (public/images/exercises/female/<fichier>.webp) */
const FEMALE_IMAGES = new Set([
  'chest-press',
  'dumbbell-chest-press',
  'incline-bench-press',
  'chest-fly',
  'pushups',
  'back-lat-pulldown',
  'back-seated-cable-row',
  'back-lever-seated-row',
  'back-incline-row',
  'back-hyperextension',
  'shoulders-press',
  'shoulders-lateral-raises',
  'shoulders-front-raises',
  'shoulders-cable-one-arm-lateral-raise',
  'shoulders-rear-delt-flys',
  'shoulders-upright-row',
  'biceps-hammer-curl',
  'cable-triceps-pushdown',
  'triceps-bench-dip',
  'leg-barbell-squat',
  'leg-press',
  'leg-dumbbell-lunges',
  'leg-sumo-squat',
  'leg-extension',
  'lying-leg-curl',
  'dumbbell-calf-raise',
  'seated-calf-raise',
  'abs-front-plank',
  'abs-elbow-to-knee',
  'abs-russian-twist',
  'abs-leg-raise',
]);

export const EXERCISES = EXERCISE_ROWS.map(([file, name, muscle, difficulty, equipment], i) => ({
  id: `e${i}`,
  name,
  muscle,
  difficulty,
  equipment,
  image: `images/exercises/${file}.webp`,
  imageFemale: FEMALE_IMAGES.has(file) ? `images/exercises/female/${file}.webp` : null, // sinon : image masculine
}));

/** « Arms » regroupe les exercices de biceps et de triceps */
export const MUSCLE_GROUPS = { arms: ['arms', 'biceps', 'triceps'] };

/**
 * Catalogue de compléments : uniquement les produits dont on a la photo.
 * Prix en DT relevés en décembre 2026 dans les boutiques tunisiennes (protein.tn, nutribeast.tn,
 * gohardnutrition.tn, primini.tn, geantdrive.tn), pour un format comparable
 * (Vegan Clear Protein : estimation, aucun équivalent trouvé). La barre est vendue à l'unité.
 */
export const PRODUCTS = [
  {
    id: 'p1',
    name: 'Impact Whey Protein',
    category: 'proteins',
    price: 259,
    rating: 4.8,
    reviews: 542,
    size: '2.27 kg',
    badge: 'Bestseller',
    featured: true,
    image: 'images/products/whey.webp',
  },
  {
    id: 'p2',
    name: 'Night Protein (Micellar Casein)',
    category: 'proteins',
    price: 199,
    rating: 4.6,
    reviews: 214,
    size: '2 kg',
    image: 'images/products/night-protein.webp',
  },
  {
    id: 'p3',
    name: 'Vegan Clear Protein',
    category: 'proteins',
    price: 99,
    rating: 4.4,
    reviews: 131,
    size: '500 g',
    badge: 'New',
    image: 'images/products/vegan-clear-protein.webp',
  },
  {
    id: 'p4',
    name: 'Creatine Monohydrate',
    category: 'creatine',
    price: 119,
    rating: 4.6,
    reviews: 198,
    size: '500 g',
    featured: true,
    image: 'images/products/creatine.webp',
  },
  {
    id: 'p6',
    name: 'Multivitamin Complex',
    category: 'vitamins',
    price: 59,
    rating: 4.4,
    reviews: 89,
    size: '60 tablets',
    featured: true,
    image: 'images/products/multivitamin.webp',
  },
  {
    id: 'p17',
    name: 'Ashwagandha',
    category: 'vitamins',
    price: 89,
    rating: 4.6,
    reviews: 118,
    size: '60 caps',
    image: 'images/products/ashwagandha.webp',
  },
  {
    id: 'p9',
    name: 'BCAA 2:1:1',
    category: 'amino-acids',
    price: 89,
    rating: 4.7,
    reviews: 156,
    size: '400 g',
    badge: 'Popular',
    featured: true,
    image: 'images/products/bcaa.webp',
  },
  {
    id: 'p11',
    name: 'Pre-Workout',
    category: 'weight-management',
    price: 119,
    rating: 4.5,
    reviews: 121,
    size: '300 g',
    featured: true,
    image: 'images/products/preworkout.webp',
  },
  {
    id: 'p18',
    name: 'L-Carnitine 1500',
    category: 'weight-management',
    price: 149,
    rating: 4.5,
    reviews: 140,
    size: '120 caps',
    image: 'images/products/l-carnitine.webp',
  },
  {
    id: 'p13',
    name: 'Protein Bar',
    category: 'snacks',
    price: 8,
    rating: 4.2,
    reviews: 67,
    size: '60 g',
    featured: true,
    image: 'images/products/protein-bar.webp',
  },
].map((p) => ({ badge: null, featured: false, image: null, ...p }));

/** Formules d'abonnement (prix mensuels en DT) */
export const PLANS = [
  {
    id: 'basic',
    name: 'Basic',
    tagline: 'Get started and build the habit.',
    monthlyPrice: 50,
    icon: 'user',
    popular: false,
    features: [
      'Access to workout plans',
      'Exercise library',
      'Track your progress',
      'Basic support',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'More tools. Better results.',
    monthlyPrice: 120,
    icon: 'bolt',
    popular: true,
    features: [
      'Everything in Basic',
      'Personalized workout plans',
      'Nutrition guidance',
      'Priority support',
    ],
  },
  {
    id: 'elite',
    name: 'Elite',
    tagline: 'The complete experience.',
    monthlyPrice: 180,
    icon: 'crown',
    popular: false,
    features: [
      'Everything in Pro',
      '1-on-1 private coaching',
      'Advanced analytics',
      'Exclusive content',
    ],
  },
];
/** Réduction appliquée à la facturation annuelle */
export const YEARLY_DISCOUNT = 0.2;

/** Coachs de la salle (la même équipe pour tous les adhérents) */
export const COACHES = [
  {
    id: 'c1',
    name: 'Mira',
    specialty: 'Yoga & mobility',
    photo: 'images/coaches/mira.webp',
    bio: 'Certified yoga teacher. Mobility, breathing and posture work to recover faster and move better.',
  },
  {
    id: 'c2',
    name: 'Daniel',
    specialty: 'Strength',
    photo: 'images/coaches/daniel.webp',
    bio: 'Powerlifting background. Builds solid strength foundations with safe, progressive programs.',
  },
  {
    id: 'c3',
    name: 'Sarah',
    specialty: 'CrossFit',
    photo: 'images/coaches/sarah.webp',
    bio: 'CrossFit Level 2 coach. High-intensity WODs, Olympic lifting technique and conditioning.',
  },
  {
    id: 'c4',
    name: 'Youssef',
    specialty: 'Conditioning',
    photo: 'images/coaches/youssef.webp',
    bio: 'Endurance and HIIT specialist. Cardio, fat loss and athletic conditioning.',
  },
];

/** Délai simulé de préparation d'une commande de compléments (retrait et paiement à l'accueil de la salle) */
export const ORDER_READY_MINUTES = Number(process.env.ORDER_READY_MINUTES ?? 30);

/** Types de séances réservables */
export const SESSION_TYPES = ['crossfit', 'abs', 'private-coach'];
/** Cours collectifs : nombre maximal de participants par créneau */
export const CLASS_CAPACITY = { crossfit: 12, abs: 15 };

/**
 * Horaires d'ouverture de la salle (heure de Tunis).
 * Lundi → samedi : 07:00 – 22:00 ; dimanche : 07:00 – 15:00.
 * Les séances durent une heure : la dernière commence une heure avant la fermeture.
 */
export const OPENING_HOURS = {
  weekday: { open: 7, close: 22 },
  sunday: { open: 7, close: 15 },
};
/** Jours fériés « ordinaires » : 07:00 – 20:00 ; Aïds : salle fermée */
export const HOLIDAY_HOURS = { open: 7, close: 20 };
/** Premier et dernier créneau réservables, tous jours confondus */
export const FIRST_HOUR = 7;
export const LAST_HOUR = 21;

/** Jours fériés civils de Tunisie (date fixe, MM-DD) */
const FIXED_HOLIDAYS = [
  ['01-01', "New Year's Day"],
  ['03-20', 'Independence Day'],
  ['04-09', "Martyrs' Day"],
  ['05-01', 'Labour Day'],
  ['07-25', 'Republic Day'],
  ['08-13', "Women's Day"],
  ['10-15', 'Evacuation Day'],
  ['12-17', 'Revolution Day'],
];
/**
 * Fêtes religieuses (calendrier lunaire) : dates estimées, à confirmer par l'annonce officielle.
 * L'accueil peut les déplacer depuis son interface. closed = true pour les Aïds.
 */
const LUNAR_HOLIDAYS = [
  ['2026-03-20', 'Aïd el-Fitr', true],
  ['2026-03-21', 'Aïd el-Fitr (day 2)', true],
  ['2026-05-27', 'Aïd el-Idha', true],
  ['2026-05-28', 'Aïd el-Idha (day 2)', true],
  ['2026-06-16', 'Ras el-Am el-Hijri', false],
  ['2026-08-25', 'Mouled', false],
  ['2027-03-09', 'Aïd el-Fitr', true],
  ['2027-03-10', 'Aïd el-Fitr (day 2)', true],
  ['2027-05-16', 'Aïd el-Idha', true],
  ['2027-05-17', 'Aïd el-Idha (day 2)', true],
  ['2027-06-06', 'Ras el-Am el-Hijri', false],
  ['2027-08-14', 'Mouled', false],
];
const LUNAR_NOTE = 'Estimated date (lunar calendar), confirmed by the official announcement.';

/** Jours fériés 2026–2027 : { date, name, closed, note } (les Aïds l'emportent sur un jour civil) */
export const HOLIDAYS = (() => {
  const byDate = new Map();
  for (const year of [2026, 2027])
    for (const [md, name] of FIXED_HOLIDAYS)
      byDate.set(`${year}-${md}`, { date: `${year}-${md}`, name, closed: false, note: '' });
  for (const [date, name, closed] of LUNAR_HOLIDAYS) {
    const civil = byDate.get(date);
    byDate.set(date, {
      date,
      name: civil ? `${name} · ${civil.name}` : name,
      closed: closed || (civil?.closed ?? false),
      note: LUNAR_NOTE,
    });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
})();
