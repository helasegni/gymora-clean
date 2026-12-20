/** Notifications in-app et journal des e-mails envoyés */
export function notificationsRepository({ all, get, run, tx, prepare }) {
  return {
    /** Envoie une notification à plusieurs utilisateurs (ignorée si la même ref existe déjà) */
    async notify(userIds, { ref = null, kind, title, body, link = null }) {
      if (!userIds.length) return;
      const createdAt = new Date().toISOString();
      tx(() => {
        const stmt = prepare(
          `INSERT OR IGNORE INTO notifications (user_id, ref, kind, title, body, link, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        );
        for (const id of userIds) stmt.run(id, ref, kind, title, body, link, createdAt);
      });
    },

    async listNotifications(userId, limit = 30) {
      return all(
        'SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT ?',
        userId,
        limit,
      ).map((n) => ({
        id: n.id,
        kind: n.kind,
        title: n.title,
        body: n.body,
        link: n.link,
        createdAt: n.created_at,
        read: !!n.read_at,
      }));
    },

    async countUnread(userId) {
      return get(
        'SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL',
        userId,
      ).n;
    },

    async markNotificationsRead(userId, id = null) {
      run(
        `UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL ${id == null ? '' : 'AND id = ?'}`,
        new Date().toISOString(),
        userId,
        ...(id == null ? [] : [id]),
      );
    },

    /** Références déjà envoyées à un adhérent parmi une liste */
    async sentEmailRefs(userId, refs) {
      return all(
        'SELECT ref FROM email_log WHERE user_id = ? AND ref IN (SELECT value FROM json_each(?))',
        userId,
        JSON.stringify(refs),
      ).map((r) => r.ref);
    },

    async logEmails(userId, refs) {
      const at = new Date().toISOString();
      tx(() => {
        const stmt = prepare(
          'INSERT OR IGNORE INTO email_log (user_id, ref, sent_at) VALUES (?, ?, ?)',
        );
        for (const ref of refs) stmt.run(userId, ref, at);
      });
    },
  };
}
