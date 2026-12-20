import { toPerson, toReward } from '../mappers.js';

/** Cadeaux d'anniversaire */
export function birthdayRepository({ all, get, run }) {
  return {
    async getBirthdayReward(userId, year) {
      const r = get('SELECT * FROM birthday_rewards WHERE user_id = ? AND year = ?', userId, year);
      return r ? toReward(r) : null;
    },

    /** Enregistre le cadeau (ignoré s'il existe déjà pour cette année) puis le renvoie */
    async createBirthdayReward(userId, { year, code, expiresAt }) {
      run(
        `INSERT OR IGNORE INTO birthday_rewards (user_id, year, code, claimed_at, expires_at)
           VALUES (?, ?, ?, ?, ?)`,
        userId,
        year,
        code,
        new Date().toISOString(),
        expiresAt,
      );
      return this.getBirthdayReward(userId, year);
    },

    /** Cadeaux réclamés, avec l'adhérent (interface accueil) */
    async listBirthdayRewards() {
      return all(
        `SELECT r.*, u.username, u.first_name, u.last_name, u.avatar_url FROM birthday_rewards r
           JOIN users u ON u.id = r.user_id ORDER BY r.claimed_at DESC`,
      ).map((r) => ({ ...toReward(r), member: toPerson(r, r.user_id) }));
    },

    async findBirthdayReward(code) {
      const r = get('SELECT * FROM birthday_rewards WHERE code = ?', code);
      return r ? { ...toReward(r), userId: r.user_id } : null;
    },

    async redeemBirthdayReward(code) {
      return (
        run(
          'UPDATE birthday_rewards SET redeemed_at = ? WHERE code = ? AND redeemed_at IS NULL',
          new Date().toISOString(),
          code,
        ).changes > 0
      );
    },
  };
}
