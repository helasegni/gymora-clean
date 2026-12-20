import { toPerson, toMessage } from '../mappers.js';

/** Messages à l'accueil (page Contact) et réponses */
export function messagesRepository({ all, get, run }) {
  return {
    async createMessage(userId, { topic, subject, body }) {
      const createdAt = new Date().toISOString();
      const id = Number(
        run(
          'INSERT INTO messages (user_id, topic, subject, body, created_at) VALUES (?, ?, ?, ?, ?)',
          userId,
          topic,
          subject,
          body,
          createdAt,
        ).lastInsertRowid,
      );
      return { id, topic, subject, body, status: 'open', createdAt };
    },

    async listMessages(userId) {
      return all('SELECT * FROM messages WHERE user_id = ? ORDER BY id DESC', userId).map(
        toMessage,
      );
    },

    /** Tous les messages, avec l'adhérent (interface accueil) */
    async listAllMessages() {
      return all(
        `SELECT m.*, u.username, u.first_name, u.last_name, u.avatar_url, u.email
           FROM messages m JOIN users u ON u.id = m.user_id ORDER BY m.status = 'answered', m.id DESC`,
      ).map((m) => ({ ...toMessage(m), member: { ...toPerson(m, m.user_id), email: m.email } }));
    },

    async replyMessage(id, reply) {
      const repliedAt = new Date().toISOString();
      const res = run(
        "UPDATE messages SET reply = ?, replied_at = ?, status = 'answered' WHERE id = ?",
        reply,
        repliedAt,
        id,
      );
      if (!res.changes) return null;
      const m = get('SELECT * FROM messages WHERE id = ?', id);
      return { ...toMessage(m), userId: m.user_id };
    },
  };
}
