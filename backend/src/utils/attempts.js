/**
 * Compteur d'essais en mémoire, sur une fenêtre de temps : limite les tentatives de connexion.
 * Remis à zéro au redémarrage du serveur.
 * @param {{ max: number, windowMs: number, now?: () => number }} options
 */
export function createAttemptLimiter({ max, windowMs, now = Date.now }) {
  /** clé → { count, resetAt } */
  const entries = new Map();

  function current(key) {
    const entry = entries.get(key);
    if (entry && entry.resetAt <= now()) {
      entries.delete(key);
      return undefined;
    }
    return entry;
  }

  return {
    /** Secondes à attendre avant un nouvel essai (0 : essai autorisé) */
    waitSeconds(key) {
      const entry = current(key);
      return entry && entry.count >= max ? Math.ceil((entry.resetAt - now()) / 1000) : 0;
    },
    /** Compte un essai */
    add(key) {
      const entry = current(key);
      if (entry) {
        entry.count++;
        return;
      }
      // Nettoyage occasionnel : la mémoire ne grossit pas avec des clés périmées
      if (entries.size >= 1000) for (const k of [...entries.keys()]) current(k);
      entries.set(key, { count: 1, resetAt: now() + windowMs });
    },
    /** Oublie les essais (connexion réussie) */
    clear(key) {
      entries.delete(key);
    },
  };
}
