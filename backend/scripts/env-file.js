import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Réglages de cette installation (fichier ignoré par Git) */
const ENV_FILE = fileURLToPath(new URL('../.env', import.meta.url));

const readLines = () => (existsSync(ENV_FILE) ? readFileSync(ENV_FILE, 'utf8') : '').split(/\r?\n/);

/** Valeur actuelle d'un réglage, ou chaîne vide */
export function readEnv(key) {
  const line = readLines().find((l) => l.startsWith(`${key}=`));
  return line ? line.slice(key.length + 1).trim() : '';
}

/** Remplace les réglages donnés dans backend/.env ; les autres lignes sont conservées */
export function updateEnv(values) {
  const kept = readLines().filter(
    (line) => !Object.keys(values).some((key) => line.startsWith(`${key}=`)),
  );
  while (kept.at(-1) === '') kept.pop();
  const lines = [...kept, ...Object.entries(values).map(([key, value]) => `${key}=${value}`)];
  writeFileSync(ENV_FILE, `${lines.join('\n')}\n`, { mode: 0o600 });
}
