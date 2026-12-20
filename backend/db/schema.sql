-- ============================================================
--  Gymora : schéma de la base SQLite
--  Exécuté automatiquement au démarrage de l'API (CREATE ... IF NOT EXISTS).
--  Les clés étrangères sont activées à l'ouverture (PRAGMA foreign_keys = ON).
-- ============================================================

CREATE TABLE IF NOT EXISTS users (
  id                      INTEGER PRIMARY KEY AUTOINCREMENT,
  email                   TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  password_hash           TEXT    NOT NULL,
  token_version           INTEGER NOT NULL DEFAULT 0,
  username                TEXT    NOT NULL,
  first_name              TEXT    NOT NULL DEFAULT '',
  last_name               TEXT    NOT NULL DEFAULT '',
  phone                   TEXT    NOT NULL DEFAULT '',
  gender                  TEXT    NOT NULL DEFAULT 'male' CHECK (gender IN ('male', 'female')),
  birth_date              TEXT    NOT NULL DEFAULT '',
  avatar_url              TEXT,
  weight_kg               REAL    NOT NULL DEFAULT 70,
  height_cm               INTEGER NOT NULL DEFAULT 170,
  body_fat_pct            REAL    NOT NULL DEFAULT 20,
  muscle_mass_pct         REAL    NOT NULL DEFAULT 35,
  pref_workout_reminders  INTEGER NOT NULL DEFAULT 1,   -- booléens : 0 / 1
  pref_plan_updates       INTEGER NOT NULL DEFAULT 1,
  pref_promotions         INTEGER NOT NULL DEFAULT 0,
  pref_newsletter         INTEGER NOT NULL DEFAULT 0,
  two_factor              INTEGER NOT NULL DEFAULT 0,
  preferred_coach_id      TEXT    REFERENCES coaches(id) ON DELETE SET NULL, -- coach préféré (page Coaches)
  role                    TEXT    NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'coach', 'receptionist')),
  coach_id                TEXT    REFERENCES coaches(id) ON DELETE SET NULL, -- compte d'un coach : sa fiche
  created_at              TEXT    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS addresses (
  id       TEXT    PRIMARY KEY,
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label    TEXT    NOT NULL,
  line1    TEXT    NOT NULL,
  city     TEXT    NOT NULL,
  zip      TEXT    NOT NULL DEFAULT '',
  country  TEXT    NOT NULL DEFAULT '',
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS exercises (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  muscle     TEXT NOT NULL CHECK (muscle IN ('chest','back','shoulders','arms','biceps','triceps','legs','calves','abs')),
  difficulty TEXT NOT NULL CHECK (difficulty IN ('easy','medium','hard')),
  equipment  TEXT NOT NULL,
  image      TEXT,
  image_female TEXT,                                  -- illustration féminine (facultative)
  position   INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS favorites (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exercise_id TEXT    NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, exercise_id)
);

CREATE TABLE IF NOT EXISTS products (
  id       TEXT    PRIMARY KEY,
  name     TEXT    NOT NULL,
  category TEXT    NOT NULL CHECK (category IN ('proteins','creatine','vitamins','amino-acids','weight-management','snacks','accessories')),
  price    REAL    NOT NULL,
  rating   REAL    NOT NULL DEFAULT 0,
  reviews  INTEGER NOT NULL DEFAULT 0,
  size     TEXT    NOT NULL,
  badge    TEXT,
  featured INTEGER NOT NULL DEFAULT 0,
  image    TEXT,
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS plans (
  id            TEXT    PRIMARY KEY,
  name          TEXT    NOT NULL,
  tagline       TEXT    NOT NULL,
  monthly_price REAL    NOT NULL,
  icon          TEXT    NOT NULL,
  popular       INTEGER NOT NULL DEFAULT 0,
  features      TEXT    NOT NULL,                       -- tableau JSON
  position      INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS coaches (
  id        TEXT PRIMARY KEY,
  name      TEXT NOT NULL,
  specialty TEXT NOT NULL,
  photo     TEXT NOT NULL,
  bio       TEXT NOT NULL DEFAULT '',
  edited    INTEGER NOT NULL DEFAULT 0,               -- 1 : fiche modifiée par le coach (n'est plus écrasée par le catalogue)
  position  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sessions (
  id      TEXT    PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type    TEXT    NOT NULL CHECK (type IN ('crossfit','abs','private-coach')),
  date    TEXT    NOT NULL,                             -- YYYY-MM-DD
  hour    INTEGER NOT NULL,                             -- 8 → 20 (créneaux d'une heure)
  coach_id TEXT   REFERENCES coaches(id),               -- coach d'une séance « private-coach »
  attendance TEXT CHECK (attendance IN ('attended', 'no-show')), -- pointage par le coach
  UNIQUE (user_id, date, hour)
);

CREATE TABLE IF NOT EXISTS subscriptions (
  user_id      INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  plan_id      TEXT    NOT NULL REFERENCES plans(id),
  billing      TEXT    NOT NULL CHECK (billing IN ('monthly','yearly')),
  next_billing TEXT    NOT NULL,                        -- date ISO 8601
  -- formule demandée en ligne, activée seulement après paiement à l'accueil
  pending_plan_id TEXT REFERENCES plans(id),
  pending_billing TEXT CHECK (pending_billing IN ('monthly','yearly')),
  pending_since   TEXT
);

CREATE TABLE IF NOT EXISTS orders (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  total      REAL    NOT NULL,
  created_at TEXT    NOT NULL,                          -- date ISO 8601
  collected_at TEXT                                     -- payée et retirée à l'accueil
);

CREATE TABLE IF NOT EXISTS order_items (
  order_id   INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id TEXT    NOT NULL REFERENCES products(id),
  name       TEXT    NOT NULL,
  unit_price REAL    NOT NULL,
  qty        INTEGER NOT NULL,
  PRIMARY KEY (order_id, product_id)
);

-- Messages envoyés à l'accueil depuis la page Contact (questions, avis, problèmes signalés)
CREATE TABLE IF NOT EXISTS messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  topic      TEXT    NOT NULL CHECK (topic IN ('general','booking','subscription','order','technical','feedback','facility')),
  subject    TEXT    NOT NULL,
  body       TEXT    NOT NULL,
  status     TEXT    NOT NULL DEFAULT 'open' CHECK (status IN ('open','answered')),
  created_at TEXT    NOT NULL,                          -- date ISO 8601
  reply      TEXT,                                      -- réponse de l'accueil
  replied_at TEXT
);

-- Jours particuliers : jours fériés (pré-remplis) et fermetures annoncées par l'accueil.
-- open_hour / close_hour NULL : salle fermée toute la journée.
CREATE TABLE IF NOT EXISTS gym_days (
  date       TEXT    PRIMARY KEY,                       -- YYYY-MM-DD
  kind       TEXT    NOT NULL CHECK (kind IN ('holiday','closure')),
  name       TEXT    NOT NULL,
  open_hour  INTEGER,
  close_hour INTEGER,
  note       TEXT    NOT NULL DEFAULT '',
  updated_at TEXT    NOT NULL
);

-- Créneaux bloqués par un coach (indisponible : les adhérents ne peuvent pas les réserver)
CREATE TABLE IF NOT EXISTS coach_blocks (
  id       TEXT    PRIMARY KEY,
  coach_id TEXT    NOT NULL REFERENCES coaches(id) ON DELETE CASCADE,
  date     TEXT    NOT NULL,
  hour     INTEGER NOT NULL,
  UNIQUE (coach_id, date, hour)
);

-- Notifications in-app (cloche de la barre de navigation). ref : clé anti-doublon facultative.
CREATE TABLE IF NOT EXISTS notifications (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ref        TEXT,
  kind       TEXT    NOT NULL,
  title      TEXT    NOT NULL,
  body       TEXT    NOT NULL,
  link       TEXT,
  created_at TEXT    NOT NULL,
  read_at    TEXT,
  UNIQUE (user_id, ref)
);

-- Liens de réinitialisation du mot de passe : seule l'empreinte SHA-256 du jeton est stockée
CREATE TABLE IF NOT EXISTS password_resets (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT    NOT NULL UNIQUE,
  created_at TEXT    NOT NULL,
  expires_at TEXT    NOT NULL
);

-- E-mails envoyés aux adhérents (annonces, jours fériés, anniversaire) : un seul envoi par sujet (ref)
CREATE TABLE IF NOT EXISTS email_log (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ref     TEXT    NOT NULL,
  sent_at TEXT    NOT NULL,
  PRIMARY KEY (user_id, ref)
);

-- Cadeau d'anniversaire : une barre protéinée offerte, à retirer à l'accueil dans les 48 h
CREATE TABLE IF NOT EXISTS birthday_rewards (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  year        INTEGER NOT NULL,
  code        TEXT    NOT NULL UNIQUE,
  claimed_at  TEXT    NOT NULL,
  expires_at  TEXT    NOT NULL,
  redeemed_at TEXT,
  PRIMARY KEY (user_id, year)
);

-- Vérification en deux étapes : codes à 6 chiffres envoyés par e-mail (connexion, activation).
-- challenge_hash identifie la tentative en cours ; seules les empreintes SHA-256 sont stockées.
CREATE TABLE IF NOT EXISTS two_factor_codes (
  challenge_hash TEXT    PRIMARY KEY,
  user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose        TEXT    NOT NULL CHECK (purpose IN ('login', 'enable')),
  code_hash      TEXT    NOT NULL,
  created_at     TEXT    NOT NULL,
  expires_at     TEXT    NOT NULL,
  attempts       INTEGER NOT NULL DEFAULT 0
);
