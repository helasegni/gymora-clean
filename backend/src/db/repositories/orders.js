import { orderStatus } from '../../utils/orders.js';
import { toPerson, withItems } from '../mappers.js';

/** Commandes de compléments à retirer à l'accueil */
export function ordersRepository({ all, get, run, tx, prepare }) {
  return {
    async createOrder(userId, { items, total }) {
      const createdAt = new Date().toISOString();
      return tx(() => {
        const id = Number(
          run(
            'INSERT INTO orders (user_id, total, created_at) VALUES (?, ?, ?)',
            userId,
            total,
            createdAt,
          ).lastInsertRowid,
        );
        const stmt = prepare(
          'INSERT INTO order_items (order_id, product_id, name, unit_price, qty) VALUES (?, ?, ?, ?, ?)',
        );
        for (const i of items) stmt.run(id, i.productId, i.name, i.unitPrice, i.qty);
        return { id, total, createdAt, items, ...orderStatus(id, createdAt, null) };
      });
    },

    async listOrders(userId) {
      const orders = all(
        'SELECT id, total, created_at, collected_at FROM orders WHERE user_id = ? ORDER BY id DESC',
        userId,
      );
      const items = all(
        `SELECT oi.order_id, oi.product_id, oi.name, oi.unit_price, oi.qty FROM order_items oi
                         JOIN orders o ON o.id = oi.order_id WHERE o.user_id = ?`,
        userId,
      );
      return withItems(orders, items);
    },

    /** Toutes les commandes, avec l'adhérent (interface accueil) */
    async listAllOrders() {
      const orders = all(
        `SELECT o.id, o.total, o.created_at, o.collected_at, u.id AS user_id, u.username, u.first_name, u.last_name, u.avatar_url
           FROM orders o JOIN users u ON u.id = o.user_id ORDER BY o.id DESC`,
      );
      const items = all('SELECT order_id, product_id, name, unit_price, qty FROM order_items');
      return withItems(orders, items).map((o, i) => ({
        ...o,
        member: toPerson(orders[i], orders[i].user_id),
      }));
    },

    async getOrderOwner(id) {
      return get('SELECT user_id, collected_at FROM orders WHERE id = ?', id) ?? null;
    },

    async markOrderCollected(id) {
      run('UPDATE orders SET collected_at = ? WHERE id = ?', new Date().toISOString(), id);
    },
  };
}
