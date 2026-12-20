import { randomUUID } from 'node:crypto';
import { toSession, toPerson } from '../mappers.js';

/** Séances réservées et indisponibilités des coachs */
export function sessionsRepository({ all, get, run, tx }) {
  return {
    async listSessions(userId) {
      return all(
        'SELECT id, type, date, hour, coach_id, attendance FROM sessions WHERE user_id = ? ORDER BY date, hour',
        userId,
      ).map(toSession);
    },

    async getSession(id) {
      const s = get('SELECT * FROM sessions WHERE id = ?', id);
      return s ? { ...toSession(s), userId: s.user_id } : null;
    },

    /** Séances de tous les adhérents à une date (application des horaires d'une journée) */
    async listSessionsOn(date) {
      return all('SELECT * FROM sessions WHERE date = ? ORDER BY hour', date).map((s) => ({
        ...toSession(s),
        userId: s.user_id,
      }));
    },

    /**
     * Réserve une séance. Avec capacity (cours collectif), le nombre d'inscrits est vérifié
     * dans la même transaction que l'insertion : renvoie null si le cours est complet.
     */
    async createSession(userId, { type, date, hour, coachId = null }, { capacity = null } = {}) {
      const session = { id: randomUUID(), type, date, hour, coachId };
      return tx(() => {
        if (capacity != null) {
          const { n } = get(
            'SELECT COUNT(*) AS n FROM sessions WHERE type = ? AND date = ? AND hour = ?',
            type,
            date,
            hour,
          );
          if (n >= capacity) return null;
        }
        run(
          'INSERT INTO sessions (id, user_id, type, date, hour, coach_id) VALUES (?, ?, ?, ?, ?, ?)',
          session.id,
          userId,
          type,
          date,
          hour,
          coachId,
        );
        return session;
      });
    },

    async deleteSession(userId, id) {
      return run('DELETE FROM sessions WHERE id = ? AND user_id = ?', id, userId).changes > 0;
    },

    async deleteSessions(ids) {
      if (!ids.length) return;
      run('DELETE FROM sessions WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(ids));
    },

    /** Séances privées d'un coach, avec l'adhérent (interface coach) */
    async listCoachSessions(coachId, from, to) {
      return all(
        `SELECT s.*, u.username, u.first_name, u.last_name, u.avatar_url FROM sessions s
           JOIN users u ON u.id = s.user_id
          WHERE s.coach_id = ? AND s.date BETWEEN ? AND ? ORDER BY s.date, s.hour`,
        coachId,
        from,
        to,
      ).map((s) => ({ ...toSession(s), member: toPerson(s, s.user_id) }));
    },

    async setAttendance(id, attendance) {
      run('UPDATE sessions SET attendance = ? WHERE id = ?', attendance, id);
    },

    /** Inscrits par cours collectif (CrossFit, Abs) entre deux dates */
    async listClassOccupancy(from, to) {
      return all(
        `SELECT date, hour, type, COUNT(*) AS count FROM sessions
          WHERE type IN ('crossfit', 'abs') AND date BETWEEN ? AND ?
          GROUP BY date, hour, type ORDER BY date, hour`,
        from,
        to,
      );
    },

    /** Créneaux déjà pris par un coach entre deux dates (séances de tous les adhérents) */
    async listCoachBusy(coachId, from, to) {
      // séances réservées + créneaux bloqués par le coach
      return all(
        `SELECT date, hour FROM sessions WHERE coach_id = ? AND date BETWEEN ? AND ?
         UNION SELECT date, hour FROM coach_blocks WHERE coach_id = ? AND date BETWEEN ? AND ?
         ORDER BY date, hour`,
        coachId,
        from,
        to,
        coachId,
        from,
        to,
      );
    },

    async listBlocks(coachId, from, to) {
      return all(
        'SELECT id, date, hour FROM coach_blocks WHERE coach_id = ? AND date BETWEEN ? AND ? ORDER BY date, hour',
        coachId,
        from,
        to,
      );
    },

    async addBlock(coachId, date, hour) {
      const block = { id: randomUUID(), date, hour };
      run(
        'INSERT OR IGNORE INTO coach_blocks (id, coach_id, date, hour) VALUES (?, ?, ?, ?)',
        block.id,
        coachId,
        date,
        hour,
      );
      return get(
        'SELECT id, date, hour FROM coach_blocks WHERE coach_id = ? AND date = ? AND hour = ?',
        coachId,
        date,
        hour,
      );
    },

    async deleteBlock(coachId, id) {
      return run('DELETE FROM coach_blocks WHERE id = ? AND coach_id = ?', id, coachId).changes > 0;
    },
  };
}
