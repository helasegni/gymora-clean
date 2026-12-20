import { config } from '../config.js';
import { noticeEmail } from './mailer.js';

/**
 * Envoie une annonce par e-mail aux adhérents.
 * @param {object} store
 * @param {{ send: Function } | null} mailer
 * @param {object} a
 * @param {string[]} a.refs       clés anti-doublon enregistrées pour chaque adhérent prévenu
 * @param {boolean} [a.force]     envoie même si l'adhérent a déjà reçu ces clés (annonce faite par l'accueil)
 * @param {string} a.subject
 * @param {string} a.title
 * @param {string[]} a.paragraphs
 * @param {(userId: number) => string | null} [a.extra]  paragraphe personnalisé (ex. séances annulées)
 * @param {string} [a.path]       page du site ouverte par le bouton (ex. /my-plan)
 * @param {string} [a.cta]        texte du bouton
 * @returns {Promise<number>} nombre d'e-mails envoyés
 * Un échec d'envoi est journalisé sans interrompre les envois suivants.
 */
export async function emailMembers(store, mailer, a) {
  if (!mailer) return 0;
  let sent = 0;
  for (const m of await store.listMemberContacts()) {
    if (!a.force && (await store.sentEmailRefs(m.id, a.refs)).length === a.refs.length) continue;
    const extra = a.extra?.(m.id);
    try {
      await mailer.send({
        to: m.email,
        ...noticeEmail(m.name, {
          subject: a.subject,
          title: a.title,
          paragraphs: extra ? [...a.paragraphs, extra] : a.paragraphs,
          link: a.path ? `${config.appUrl}${a.path}` : undefined,
          cta: a.cta,
        }),
      });
      await store.logEmails(m.id, a.refs);
      sent++;
    } catch (err) {
      console.error(`E-mail « ${a.subject} » non envoyé à ${m.email} : ${err.message}`);
    }
  }
  return sent;
}
