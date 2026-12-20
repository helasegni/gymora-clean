import { AUTH_COLS, toAuth, toMember, toUserRow, toProfile } from '../mappers.js';

/** Comptes utilisateurs : identifiants, profil, adresses et rôles */
export function usersRepository({ all, get, run, tx, prepare }) {
  function insertAddresses(userId, addresses) {
    const stmt = prepare(
      'INSERT INTO addresses (id, user_id, label, line1, city, zip, country, position) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    );
    addresses.forEach((a, i) =>
      stmt.run(a.id, userId, a.label, a.line1, a.city, a.zip, a.country, i),
    );
  }

  return {
    async findUserByEmail(email) {
      return toAuth(get(`SELECT ${AUTH_COLS} FROM users WHERE email = ?`, email));
    },

    async getUserAuth(id) {
      return toAuth(get(`SELECT ${AUTH_COLS} FROM users WHERE id = ?`, id));
    },

    async createUser({ email, passwordHash, profile, role = 'member', coachId = null }) {
      return tx(() => {
        const row = {
          email,
          password_hash: passwordHash,
          ...toUserRow(profile),
          role,
          coach_id: coachId,
        };
        const cols = Object.keys(row);
        const res = run(
          `INSERT INTO users (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
          ...Object.values(row),
        );
        const id = Number(res.lastInsertRowid);
        insertAddresses(id, profile.addresses);
        return id;
      });
    },

    async getProfile(id) {
      const u = get('SELECT * FROM users WHERE id = ?', id);
      if (!u) return null;
      const addresses = all(
        'SELECT id, label, line1, city, zip, country FROM addresses WHERE user_id = ? ORDER BY position',
        id,
      );
      return toProfile(u, addresses);
    },

    async updateProfile(id, profile) {
      tx(() => {
        const row = { email: profile.email, ...toUserRow(profile) };
        run(
          `UPDATE users SET ${Object.keys(row)
            .map((c) => `${c} = ?`)
            .join(', ')} WHERE id = ?`,
          ...Object.values(row),
          id,
        );
        run('DELETE FROM addresses WHERE user_id = ?', id);
        insertAddresses(id, profile.addresses);
      });
    },

    /** Supprime un compte : séances, abonnement, commandes, messages… sont supprimés en cascade */
    async deleteUser(id) {
      return run('DELETE FROM users WHERE id = ?', id).changes > 0;
    },

    async setPassword(id, passwordHash) {
      run('UPDATE users SET password_hash = ? WHERE id = ?', passwordHash, id);
    },

    async bumpTokenVersion(id) {
      run('UPDATE users SET token_version = token_version + 1 WHERE id = ?', id);
    },

    async setTwoFactor(id, on) {
      run('UPDATE users SET two_factor = ? WHERE id = ?', on ? 1 : 0, id);
    },

    /** Adhérents avec leur abonnement (interface accueil) */
    async listMembers() {
      return all(
        `SELECT u.*, s.plan_id, s.billing, s.next_billing, s.pending_plan_id, s.pending_billing, s.pending_since
           FROM users u LEFT JOIN subscriptions s ON s.user_id = u.id
          WHERE u.role = 'member' ORDER BY u.username COLLATE NOCASE`,
      ).map(toMember);
    },

    async getMember(id) {
      const u = get(
        `SELECT u.*, s.plan_id, s.billing, s.next_billing, s.pending_plan_id, s.pending_billing, s.pending_since
           FROM users u LEFT JOIN subscriptions s ON s.user_id = u.id
          WHERE u.role = 'member' AND u.id = ?`,
        id,
      );
      return u ? toMember(u) : null;
    },

    async listUserIds(roles) {
      return all(
        'SELECT id FROM users WHERE role IN (SELECT value FROM json_each(?))',
        JSON.stringify(roles),
      ).map((r) => r.id);
    },

    /** Comptes liés à une fiche coach */
    async listCoachUserIds(coachId) {
      return all("SELECT id FROM users WHERE role = 'coach' AND coach_id = ?", coachId).map(
        (r) => r.id,
      );
    },

    /** Destinataires des annonces : adhérents (identifiant, e-mail, prénom) */
    async listMemberContacts() {
      return all(
        "SELECT id, email, username, first_name FROM users WHERE role = 'member' ORDER BY id",
      ).map((u) => ({ id: u.id, email: u.email, name: u.first_name || u.username }));
    },
  };
}
