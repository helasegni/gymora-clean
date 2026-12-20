# Gymora : Smart Gym Management Platform

**Projet Web · Version finale**
SUP'COM · INDP2 F · Encadrement : Dr. Maroua Nouioua
Réalisé par **Hela Segni** et **Salem Jabnoun**

Gymora est la plateforme web d'une salle de sport. L'adhérent suit ses mesures, réserve ses séances (CrossFit, Abs, coach privé), choisit son coach, consulte une bibliothèque d'exercices, commande des compléments à retirer à la salle et gere son abonnement.

**Site en ligne : [gymora.alwaysdata.net](https://gymora.alwaysdata.net)**

---

## Technologies

| Couche           | Choix                                                          |
| ---------------- | -------------------------------------------------------------- |
| Frontend         | Angular 21 (composants standalone, signals, lazy loading)      |
| Backend          | Node.js + Express 5, API REST                                  |
| Base de données  | SQLite (module natif `node:sqlite`, aucun serveur à installer) |
| Authentification | JWT + mots de passe hachés (scrypt)                            |
| Qualité          | ESLint, Prettier, Vitest, `node:test`                          |

## Lancement

Prérequis : **Node.js 22.13 ou plus récent** et npm.

```bash
npm run setup            # installe frontend/ et backend/
```

Développement (deux terminaux) :

```bash
cd backend && npm start     # API sur http://localhost:3000
cd frontend && npm start    # Angular sur http://localhost:4200
```

Production (un seul serveur) :

```bash
npm run build            # compile frontend/
npm start                # site + API sur http://localhost:3000
```

Comptes de démonstration (mot de passe défini dans `backend/src/db/seed.js`) :

| Rôle     | Comptes                                           | Interface    |
| -------- | ------------------------------------------------- | ------------ |
| Adhérent | `hela@gymora.tn`, `salem@gymora.tn`               | `/dashboard` |
| Coach    | `mira@`, `daniel@`, `sarah@`, `youssef@gymora.tn` | `/coach`     |
| Accueil  | `reception@gymora.tn`                             | `/reception` |

Il est aussi possible de créer un compte adhérent depuis **Sign up**. Chaque rôle est redirigé vers sa propre interface après connexion.
La base `backend/data/gymora.db` est créée au premier démarrage ; la supprimer remet l'application à zéro.

### E-mails (code de vérification, mot de passe oublié)

**Forgot password** envoie un lien à usage unique, valable 30 minutes, qui ouvre la page `/reset-password`. Changer le mot de passe déconnecte toutes les sessions ouvertes.
Pour envoyer de vrais e-mails, lancez `npm run setup-email` et choisissez Gmail (adresse et [mot de passe d'application](https://myaccount.google.com/apppasswords)) ou [Brevo](https://www.brevo.com) (expéditeur validé et clé SMTP). La commande envoie un e-mail de test et enregistre la configuration dans `backend/.env`. Redémarrez ensuite le serveur. Pour un autre fournisseur, partez de `backend/.env.example`. Sans configuration SMTP, la double authentification et « Forgot password » affichent une erreur : aucun e-mail ne peut partir.
L'inscription, l'ajout d'un adhérent par l'accueil et le changement d'adresse n'acceptent que les domaines capables de recevoir des e-mails (enregistrement MX).
Les comptes de démonstration `@gymora.tn` n'ont pas de boîte de réception : utilisez un compte créé avec une vraie adresse.

### Mise en ligne (alwaysdata)

Un seul serveur pour tout le monde : mêmes comptes et mêmes e-mails depuis n'importe quel appareil.

1. `npm run package` crée `deploy/gymora.tar.gz` (site compilé, API et dépendances ; ni base, ni `.env`).
2. Dans l'administration alwaysdata : **Environment > Node.js**, choisir la version 24 ; **Remote access > SSH/SFTP**, activer la connexion par mot de passe.
3. Envoyer l'archive avec `scp deploy/gymora.tar.gz [compte]@ssh-[compte].alwaysdata.net:`, puis se connecter avec `ssh [compte]@ssh-[compte].alwaysdata.net` :

```bash
tar -xzf gymora.tar.gz && cd gymora/backend
npm run setup-online -- https://[compte].alwaysdata.net   # affiche le mot de passe des comptes de démonstration
npm run setup-email                                       # Gmail ou Brevo, avec un e-mail de test
```

4. **Web > Sites** : modifier le site existant `[compte].alwaysdata.net` : type **Node.js**, version 24, répertoire de travail `gymora/backend` (relatif à `/home/[compte]`) et commande
   `node --env-file=/home/[compte]/gymora/backend/.env /home/[compte]/gymora/backend/src/index.js`.
   Cocher **Force HTTPS** (onglet SSL) et mettre le temps d'inactivité à 0 (onglet Advanced) pour que les rappels partent.

En ligne, les comptes de démonstration n'utilisent jamais le mot de passe écrit dans le code (`DEMO_PASSWORD` est obligatoire).

**Mettre le site en ligne à jour** après une modification : `npm run deploy`. La commande compile, n'envoie que les fichiers modifiés et demande une fois le mot de passe SSH ; la base et le `.env` en ligne ne changent pas. Si l'API a changé, redémarrer ensuite le site dans **Web > Sites**.

### Voir la base en temps réel

`cd backend && npm run watch-db` affiche chaque ligne créée, modifiée ou supprimée dans la base locale (lecture seule, e-mails masqués). `npm run edit-db` permet de la modifier en SQL : une copie est enregistrée avant la première modification. Le site doit être démarré : c'est lui qui lit et modifie la base.

`npm run share-access`, à la racine, donne à un membre de l'équipe un accès SSH complet au site hébergé avec sa propre clé (`-- --remove` pour le retirer).
Pour la base du site en ligne, depuis n'importe quel PC : dans VS Code, **Terminal > Run Task > Gymora: live online database**, puis le mot de passe SSH alwaysdata.

### Sécurité

- Le secret des jetons est propre à chaque installation : il est créé au premier démarrage dans `backend/data/jwt-secret`, hors de Git.
- Connexion : 5 essais par compte et 60 échecs par adresse réseau en 15 minutes, puis attente. Les codes de vérification sont aussi limités.
- Double authentification facultative : un code envoyé par e-mail est demandé à chaque connexion.
- Suppression définitive du compte par l'adhérent, confirmée par son mot de passe.
  
## Pages

| Page                | Route                                                                                                 | Contenu                                                                                                                                                        |
| ------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentification    | `/login`, `/sign-up`, `/forgot-password`, `/reset-password`                                           | Connexion, inscription, validation des formulaires                                                                                                             |
| Dashboard | `/dashboard` | Statistiques modifiables, IMC, composition corporelle, abonnement, coachs, semaine en cours, cadeau d'anniversaire |                                                               |
| My Plan | `/my-plan` | Calendrier semaine / mois, réservation et annulation de séances, choix du coach pour les séances privées, places restantes des cours collectifs (CrossFit 12, Abs 15) |                                                    |
| Coaches             | `/coaches`                                                                                            | Équipe de coachs, coach préféré, réservation d'une séance avec un coach                                                                                        |
| Exercises Library   | `/exercises`                                                                                          | 36 exercices illustrés, 9 groupes musculaires, recherche, tri, favoris, fiche détail                                                                           |
| Supplements         | `/supplements`                                                                                        | Catalogue, panier, commande à retirer et payer à l'accueil, suivi « Preparing » puis « Ready for pickup »                                                      |
| Subscription        | `/subscription`                                                                                       | Formules Basic / Pro / Elite, facturation mensuelle ou annuelle                                                                                                |
| Settings | `/settings` | Profil, photo, adresses, notifications, mot de passe, déconnexion de tous les appareils, double authentification par e-mail, suppression du compte |                                                                   |
| Contact             | `/contact`                                                                                            | Formulaire envoyé à l'API, historique des messages et réponses de l'accueil                                                                                    |
| Coach               | `/coach/schedule`, `/coach/members`, `/coach/profile`                                                 | Planning des séances privées (nom de l'adhérent), pointage présent / absent, annulation avec message, créneaux indisponibles, adhérents suivis, fiche publique |
| Accueil | `/reception`, `/reception/members`, `/reception/orders`, `/reception/messages`, `/reception/calendar` | Tableau de bord, paiements et abonnements, inscription au comptoir, commandes à remettre, réponses aux messages, jours fériés et fermetures, cadeaux d'anniversaire, e-mail aux adhérents |               |
| Pages d'information | `/about`, `/help`, `/terms`, `/privacy`                                                               | Contenu statique                                                                                                                                               |
| 404                 | toute adresse inconnue                                                                                | Page « Page not found »                                                                                                                                        |

## Horaires, jours fériés et notifications

- **Horaires** : lundi → samedi 07:00 – 22:00, dimanche 07:00 – 15:00. Les créneaux hors horaires sont grisés dans My Plan et refusés par l'API.
- **Jours fériés tunisiens** (2026–2027) : 07:00 – 20:00 ; Aïd el-Fitr et Aïd el-Idha : fermé. Les dates des fêtes religieuses sont estimées et l'accueil peut les déplacer.
- **Fermetures exceptionnelles** (maintenance, travaux…) : annoncées par l'accueil sur une ou plusieurs journées. Les séances réservées hors des nouveaux horaires sont annulées.
- **Notifications in-app** (cloche) : fermeture ou jour férié (dans les 10 jours), formule activée, séance annulée par un coach, réponse de l'accueil ; côté personnel : nouvelle réservation, paiement attendu, nouveau message.
- **Abonnement payé à l'accueil** : une formule choisie en ligne reste « en attente de paiement » (montant affiché) et n'est activée qu'une fois le paiement enregistré par l'accueil.

## Réalisation

**Composants réutilisables** (`frontend/src/app/shared/ui/`) : `Modal`, `Toast`, `Spinner`, `Skeleton`, `EmptyState`, ainsi que `LoadingBar` pour la navigation.

**Données dynamiques** : toutes les pages lisent et écrivent dans l'API (séances, coach préféré, commandes, favoris, messages, profil).

**Expérience utilisateur**

- États de chargement (barre de navigation, spinners, squelettes) et messages vides explicites.
- Animations légères et transitions entre les pages, désactivées si le système demande de réduire les animations.
- Interface responsive (mobile, tablette, desktop) avec menu latéral repliable.

**Accessibilité**

- Lien d'évitement, focus visible, navigation complète au clavier, rôles et états ARIA.
- Contraste conforme WCAG AA sur les boutons.

**Performances**

- Images en WebP avec dimensions explicites (aucun décalage de mise en page).
- Pages chargées à la demande et préchargées quand le navigateur est inactif ; bundle initial de 97 Ko transférés.
- Compression gzip et cache longue durée côté serveur.

**Scores Lighthouse** (build de production)

|                         | Performance | Accessibilité | Bonnes pratiques | SEO |
| ----------------------- | ----------- | ------------- | ---------------- | --- |
| Desktop                 | 100         | 100           | 100              | 100 |
| Mobile (CPU ralenti ×4) | 76 à 94     | 100           | 96 à 100         | 100 |

## Qualité et tests

```bash
npm run lint      # ESLint : frontend (règles Angular, accessibilité) et backend
npm test          # tests unitaires Angular, puis tests de l'API (base SQLite temporaire)
```

## Structure

```
frontend/        application Angular
  src/app/
    core/          services (état et appels API), modèles, intercepteur JWT, resolver
    layout/        gabarits de l'espace membre et des pages publiques
    components/    navbar, sidebar, footer, barre de chargement
    pages/         une page par dossier
    shared/        icônes et composants d'interface réutilisables
  public/images/   visuels optimisés (WebP)
backend/         API REST (Node.js, Express, SQLite)
  db/            schéma SQLite (schema.sql)
  src/
    routes/      une route Express par domaine (auth, sessions, orders…)
    services/    logique métier : calendrier, e-mails, anniversaires, tâches planifiées
    db/          connexion, migrations, catalogue et comptes de démonstration
      repositories/  requêtes SQL, un fichier par domaine
    middleware/  authentification JWT et contrôle des rôles
    utils/       dates, horaires, tarifs, mots de passe, validation
    data/        catalogue de référence
  scripts/       configuration des e-mails et de la mise en ligne
  test/          tests de l'API
scripts/         mise en ligne (npm run package, npm run deploy)
design/          images sources
docs/            présentation de l'architecture
```

## API REST

Les routes marquées _auth_ demandent l'en-tête `Authorization: Bearer <jwt>`.

| Méthode                             | Route                                                                                                                    | Rôle                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| POST                                | `/api/auth/register`, `/api/auth/login`                                                                                  | Inscription, connexion                                                |
| POST                                | `/api/auth/forgot-password`, `/api/auth/reset-password`, `/api/auth/reset-password/verify`                               | Lien de réinitialisation par e-mail, nouveau mot de passe             |
| PUT / POST (auth)                   | `/api/auth/password`, `/api/auth/logout-all`                                                                             | Mot de passe, révocation des sessions                                 |
| GET / PUT (auth)                    | `/api/profile`                                                                                                           | Profil, dont le coach préféré                                         |
| GET                                 | `/api/exercises`, `/api/products`, `/api/plans`, `/api/coaches`                                                          | Catalogue                                                             |
| GET / PUT / DELETE (auth)           | `/api/favorites`                                                                                                         | Exercices favoris                                                     |
| GET / POST / DELETE (auth)          | `/api/sessions`                                                                                                          | Séances ; un coach ne peut être réservé deux fois sur un même créneau |
| GET (auth)                          | `/api/sessions/coach-busy`                                                                                               | Créneaux déjà pris par un coach                                       |
| GET / PUT / DELETE (adhérent)       | `/api/subscription`, `/api/subscription/pending`                                                                         | Abonnement ; une nouvelle formule reste en attente de paiement        |
| GET                                 | `/api/calendar`                                                                                                          | Horaires, jours fériés et fermetures                                  |
| GET / POST (auth)                   | `/api/notifications`, `/api/notifications/read`                                                                          | Notifications in-app                                                  |
| GET / PATCH / POST / DELETE (coach) | `/api/coach/schedule`, `/api/coach/sessions/:id`, `/api/coach/blocks`, `/api/coach/members`, `/api/coach/profile`        | Interface coach                                                       |
| GET / POST / DELETE (accueil)       | `/api/reception/overview`, `/members`, `/members/:id/payment`, `/orders/:id/collect`, `/messages/:id/reply`, `/calendar` | Interface accueil                                                     |
| GET / POST (auth)                   | `/api/orders`                                                                                                            | Commandes à retirer, avec statut et code de retrait                   |
| GET / POST (auth)                   | `/api/contact`                 
| POST | `/api/auth/login/verify`, `/api/auth/login/resend` | Code de vérification à la connexion |
| POST (auth) | `/api/auth/2fa/setup`, `/api/auth/2fa/enable`, `/api/auth/2fa/disable` | Double authentification |
| DELETE (adhérent) | `/api/profile` | Suppression du compte |
| GET (adhérent) | `/api/sessions/classes` | Places occupées dans les cours collectifs |
| GET / POST (adhérent) | `/api/birthday`, `/api/birthday/claim` | Cadeau d'anniversaire, code valable 48 h |
| GET / POST (accueil) | `/api/reception/birthday-rewards`, `/api/reception/birthday-rewards/:code/redeem` | Remise du cadeau d'anniversaire |
| POST (accueil) | `/api/reception/announcements` | Message à tous les adhérents | Messages au support                                                   |

Les coordonnées affichées sur la page Contact sont des données de démonstration.
