import { toGymDay } from '../mappers.js';

/** Calendrier de la salle : jours fériés, fermetures et paramètres associés */
export function calendarRepository({ all, get, run }) {
  return {
    async listGymDays(from = '0000-01-01', to = '9999-12-31') {
      return all('SELECT * FROM gym_days WHERE date BETWEEN ? AND ? ORDER BY date', from, to).map(
        toGymDay,
      );
    },

    async getGymDay(date) {
      const d = get('SELECT * FROM gym_days WHERE date = ?', date);
      return d ? toGymDay(d) : null;
    },

    async upsertGymDay({ date, kind, name, openHour, closeHour, note = '' }) {
      run(
        `INSERT INTO gym_days (date, kind, name, open_hour, close_hour, note, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(date) DO UPDATE SET kind = excluded.kind, name = excluded.name, open_hour = excluded.open_hour,
             close_hour = excluded.close_hour, note = excluded.note, updated_at = excluded.updated_at`,
        date,
        kind,
        name,
        openHour ?? null,
        closeHour ?? null,
        note,
        new Date().toISOString(),
      );
    },

    async insertGymDayIfMissing({ date, kind, name, openHour, closeHour, note = '' }) {
      return (
        run(
          `INSERT OR IGNORE INTO gym_days (date, kind, name, open_hour, close_hour, note, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          date,
          kind,
          name,
          openHour ?? null,
          closeHour ?? null,
          note,
          new Date().toISOString(),
        ).changes > 0
      );
    },

    async deleteGymDay(date) {
      return run('DELETE FROM gym_days WHERE date = ?', date).changes > 0;
    },

    async getMeta(key) {
      return get('SELECT value FROM app_meta WHERE key = ?', key)?.value ?? null;
    },

    async setMeta(key, value) {
      run(
        'INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
        key,
        value,
      );
    },
  };
}
