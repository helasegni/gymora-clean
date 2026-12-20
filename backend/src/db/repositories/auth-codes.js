/** Codes temporaires : vérification en deux étapes et réinitialisation du mot de passe */
export function authCodesRepository({ get, run, tx }) {
  return {
    /** Nouveau code : remplace la tentative en cours du même compte pour le même usage */
    async createTwoFactorCode({ userId, purpose, challengeHash, codeHash, expiresAt }) {
      tx(() => {
        run('DELETE FROM two_factor_codes WHERE user_id = ? AND purpose = ?', userId, purpose);
        run(
          `INSERT INTO two_factor_codes (challenge_hash, user_id, purpose, code_hash, created_at, expires_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
          challengeHash,
          userId,
          purpose,
          codeHash,
          new Date().toISOString(),
          expiresAt,
        );
      });
    },

    /** Tentative encore valable → { userId, codeHash, createdAt, attempts }, sinon null */
    async findTwoFactorCode(challengeHash, purpose) {
      const r = get(
        'SELECT * FROM two_factor_codes WHERE challenge_hash = ? AND purpose = ? AND expires_at > ?',
        challengeHash,
        purpose,
        new Date().toISOString(),
      );
      return r
        ? {
            userId: r.user_id,
            codeHash: r.code_hash,
            createdAt: r.created_at,
            attempts: r.attempts,
          }
        : null;
    },

    /** Renvoi d'un code : même tentative, nouveau code et nouveau délai */
    async renewTwoFactorCode(challengeHash, codeHash, expiresAt) {
      run(
        'UPDATE two_factor_codes SET code_hash = ?, created_at = ?, expires_at = ?, attempts = 0 WHERE challenge_hash = ?',
        codeHash,
        new Date().toISOString(),
        expiresAt,
        challengeHash,
      );
    },

    async countTwoFactorFailure(challengeHash) {
      run(
        'UPDATE two_factor_codes SET attempts = attempts + 1 WHERE challenge_hash = ?',
        challengeHash,
      );
    },

    async clearTwoFactorCodes(userId) {
      run('DELETE FROM two_factor_codes WHERE user_id = ?', userId);
    },

    async createPasswordReset(userId, tokenHash, expiresAt) {
      tx(() => {
        run('DELETE FROM password_resets WHERE user_id = ?', userId);
        run(
          'INSERT INTO password_resets (user_id, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?)',
          userId,
          tokenHash,
          new Date().toISOString(),
          expiresAt,
        );
      });
    },

    /** Date du dernier lien envoyé à ce compte (anti-spam) */
    async lastPasswordReset(userId) {
      return (
        get('SELECT created_at FROM password_resets WHERE user_id = ?', userId)?.created_at ?? null
      );
    },

    /** Lien encore valable → identifiant du compte, sinon null */
    async findPasswordReset(tokenHash) {
      return (
        get(
          'SELECT user_id FROM password_resets WHERE token_hash = ? AND expires_at > ?',
          tokenHash,
          new Date().toISOString(),
        )?.user_id ?? null
      );
    },

    async clearPasswordResets(userId) {
      run('DELETE FROM password_resets WHERE user_id = ?', userId);
    },
  };
}
