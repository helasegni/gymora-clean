import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/**
 * Secret de signature des jetons, propre à cette installation : créé au premier démarrage, puis relu.
 * Il est rangé à côté de la base (dossier ignoré par Git) et n'apparaît donc jamais dans le code.
 * @param {string} file chemin du fichier
 */
export function loadJwtSecret(file) {
  if (existsSync(file)) {
    const saved = readFileSync(file, 'utf8').trim();
    if (saved) return saved;
  }
  const secret = randomBytes(48).toString('base64url');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${secret}\n`, { mode: 0o600 });
  return secret;
}
