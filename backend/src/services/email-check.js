import { Resolver } from 'node:dns/promises';
import { EMAIL_RE, HttpError } from '../utils/validate.js';

const resolver = new Resolver({ timeout: 3000, tries: 2 });
/** Réponses DNS qui prouvent que le domaine n'existe pas ou ne reçoit pas d'e-mails */
const NO_MAIL = new Set(['ENOTFOUND', 'ENODATA', 'EBADNAME']);

/**
 * Refuse une adresse dont le domaine ne peut pas recevoir d'e-mails (aucun enregistrement MX) :
 * les codes de vérification et les liens de réinitialisation n'arriveraient jamais.
 * L'existence de la boîte elle-même ne peut pas être vérifiée de cette façon.
 */
export async function checkEmailDomain(email, resolveMx = (domain) => resolver.resolveMx(domain)) {
  if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Please enter a valid email address.');
  const domain = email.split('@')[1];
  let servers;
  try {
    servers = await resolveMx(domain);
  } catch (err) {
    if (!NO_MAIL.has(err.code)) {
      console.error(`Vérification du domaine ${domain} impossible : ${err.code ?? err.message}`);
      throw new HttpError(503, 'Something went wrong. Please check your connection and try again.');
    }
    servers = [];
  }
  // un enregistrement MX vide (RFC 7505) signifie « ce domaine n'accepte aucun e-mail »
  if (!servers.some((s) => s.exchange && s.exchange !== '.'))
    throw new HttpError(400, 'Please enter a valid email address.');
}
