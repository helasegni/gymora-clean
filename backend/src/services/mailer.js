import nodemailer from 'nodemailer';
import { config } from '../config.js';

/**
 * Envoi des e-mails. Avec SMTP_HOST (ex. smtp-relay.brevo.com) les messages partent réellement ;
 * sans configuration, ils sont affichés dans la console du serveur (développement).
 * Interface : { configured, send({ to, subject, text, html }) }
 */
export function createMailer(smtp = config.smtp) {
  if (!smtp.host) {
    return {
      configured: false,
      async send({ to, subject, text }) {
        console.log(
          `\n[mail non envoyé : SMTP non configuré]\nÀ : ${to}\nObjet : ${subject}\n${text}\n`,
        );
      },
    };
  }
  const transport = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465, // 465 : TLS direct ; 587 : STARTTLS
    requireTLS: smtp.port === 587, // refuse d'envoyer les identifiants en clair
    pool: true, // une seule connexion réutilisée pour les envois groupés (annonces aux adhérents)
    auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
  });
  return {
    configured: true,
    async send(message) {
      await transport.sendMail({ from: config.mailFrom, ...message });
    },
  };
}

const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

/**
 * Gabarit HTML commun des e-mails (aux couleurs de Gymora).
 * @param {{ title: string, paragraphs: string[], cta?: { label: string, link: string }, code?: string, footer?: string }} c
 * Les paragraphes sont échappés ; le bouton et le code sont facultatifs.
 */
function layout({ title, paragraphs, cta, code, footer }) {
  const p = paragraphs
    .map(
      (t) =>
        `<tr><td style="padding-top:12px;font-size:15px;line-height:1.6;color:#a9b4c4">${esc(t)}</td></tr>`,
    )
    .join('');
  const button = cta
    ? `<tr><td style="padding:28px 0 8px">
          <a href="${esc(cta.link)}" style="display:inline-block;background:#e4492a;color:#ffffff;text-decoration:none;
             font-weight:700;font-size:15px;padding:14px 28px;border-radius:10px">${esc(cta.label)}</a>
        </td></tr>`
    : '';
  const codeBlock = code
    ? `<tr><td style="padding:24px 0 8px">
          <span style="display:inline-block;background:#111f33;border:1px solid #2a3b52;border-radius:12px;
             padding:14px 24px;font-size:30px;font-weight:800;letter-spacing:10px;color:#ffffff">${esc(code)}</span>
        </td></tr>`
    : '';
  const foot = footer
    ? `<tr><td style="padding-top:24px;border-top:1px solid #1c2a3d;font-size:12px;line-height:1.6;color:#7d8899">${esc(footer)}</td></tr>`
    : '';
  return `<!doctype html>
<html><body style="margin:0;background:#050b14;font-family:Arial,Helvetica,sans-serif;color:#e8edf5">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
             style="max-width:520px;background:#0b1523;border:1px solid #1c2a3d;border-radius:16px;padding:36px">
        <tr><td style="font-size:22px;font-weight:800;letter-spacing:2px;color:#f2572d">GYMORA</td></tr>
        <tr><td style="padding-top:24px;font-size:22px;font-weight:700;color:#ffffff">${esc(title)}</td></tr>
        ${p}${codeBlock}${button}${foot}
      </table>
    </td></tr>
  </table>
</body></html>`;
}

/** Version texte : paragraphes, code et lien */
const textOf = (name, paragraphs, extra = []) =>
  [`Hi ${name},`, '', ...paragraphs.flatMap((t) => [t, '']), ...extra, '— The Gymora team'].join(
    '\n',
  );

/** E-mail « Réinitialiser le mot de passe » */
export function resetPasswordEmail(name, link, minutes) {
  const paragraphs = [
    'We received a request to reset the password of your Gymora account.',
    `Click the button below to choose a new one. This link is valid for ${minutes} minutes.`,
  ];
  return {
    subject: 'Reset your Gymora password',
    text: textOf(name, paragraphs, [
      link,
      '',
      "If you didn't ask for this, you can ignore this email: your password stays the same.",
      '',
    ]),
    html: layout({
      title: 'Reset your password',
      paragraphs: [`Hi ${name},`, ...paragraphs],
      cta: { label: 'Choose a new password', link },
      footer: `Button not working? Copy this link into your browser: ${link} · If you didn't ask for this, ignore this email: your password stays the same.`,
    }),
  };
}

/** Annonce de la salle : fermeture, horaires modifiés, jour férié, événement */
export function noticeEmail(name, { subject, title, paragraphs, link, cta = 'Open Gymora' }) {
  return {
    subject,
    text: textOf(name, paragraphs, link ? [link, ''] : []),
    html: layout({
      title,
      paragraphs: [`Hi ${name},`, ...paragraphs],
      cta: link ? { label: cta, link } : undefined,
      footer:
        'You receive this email because you are a Gymora member. Important announcements about opening hours are always sent.',
    }),
  };
}

/** Code de vérification en deux étapes */
export function twoFactorEmail(name, code, minutes, purpose = 'login') {
  const intro =
    purpose === 'login'
      ? 'Someone (hopefully you) is logging in to your Gymora account. Enter this code to finish logging in:'
      : 'Enter this code in Settings to turn on two-factor authentication:';
  return {
    subject: `${code} is your Gymora verification code`,
    text: textOf(name, [intro], [code, '', `The code expires in ${minutes} minutes.`, '']),
    html: layout({
      title: 'Your verification code',
      paragraphs: [`Hi ${name},`, intro],
      code,
      footer: `The code expires in ${minutes} minutes. Never share it: Gymora staff will never ask for it. If you didn't try to log in, change your password.`,
    }),
  };
}

/** Anniversaire : barre protéinée offerte */
export function birthdayEmail(name, link, hours) {
  const paragraphs = [
    'Happy birthday from the whole Gymora team! 🎂',
    `A free protein bar is waiting for you at the reception. Claim it in the app and pick it up within ${hours} hours.`,
  ];
  return {
    subject: 'Happy birthday! A free protein bar is waiting for you 🎁',
    text: textOf(name, paragraphs, [link, '']),
    html: layout({
      title: 'Happy birthday! 🎉',
      paragraphs: [`Hi ${name},`, ...paragraphs],
      cta: { label: 'Claim my protein bar', link },
    }),
  };
}
