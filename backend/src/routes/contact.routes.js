import { Router } from 'express';
import { HttpError } from '../utils/validate.js';

const TOPICS = ['general', 'booking', 'subscription', 'order', 'technical', 'feedback', 'facility'];

/** /api/contact : messages envoyés à l'accueil (questions, avis, problèmes signalés à la salle) */
export function contactRoutes(store) {
  const r = Router();

  // GET /api/contact : messages déjà envoyés par l'adhérent
  r.get('/', async (req, res) => {
    res.json(await store.listMessages(req.user.id));
  });

  // POST /api/contact  { topic, subject, body }
  r.post('/', async (req, res) => {
    const { topic, subject, body } = req.body ?? {};
    if (!TOPICS.includes(topic)) throw new HttpError(400, 'Choose a topic.');
    const s = typeof subject === 'string' ? subject.trim() : '';
    const b = typeof body === 'string' ? body.trim() : '';
    if (s.length < 3 || s.length > 120)
      throw new HttpError(400, 'The subject must be 3 to 120 characters long.');
    if (b.length < 10 || b.length > 2000)
      throw new HttpError(400, 'The message must be 10 to 2000 characters long.');
    const message = await store.createMessage(req.user.id, { topic, subject: s, body: b });
    await store.notify(await store.listUserIds(['receptionist']), {
      kind: 'message',
      title: 'New message from a member',
      body: s,
      link: '/reception/messages',
    });
    res.status(201).json(message);
  });

  return r;
}
