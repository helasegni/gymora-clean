/**
 * Prépare l'archive à envoyer à l'hébergeur : `npm run package` → deploy/gymora.tar.gz
 * Elle contient le site compilé, l'API et ses dépendances, mais ni .env, ni base, ni secret :
 * la décompresser sur une installation existante met à jour le code sans toucher aux données.
 */
const { execSync, execFileSync } = require('node:child_process');
const { cpSync, mkdirSync, rmSync, statSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const deploy = join(root, 'deploy');
const app = join(deploy, 'gymora');
const run = (command, cwd) => execSync(command, { cwd, stdio: 'inherit' });

run('npm run build', root);

rmSync(deploy, { recursive: true, force: true });
mkdirSync(app, { recursive: true });
// Liste explicite : un fichier ajouté dans backend/ (base, .env…) ne part jamais par accident
for (const path of [
  'backend/src',
  'backend/db',
  'backend/scripts',
  'backend/package.json',
  'backend/package-lock.json',
  'frontend/dist/gymora/browser',
]) {
  cpSync(join(root, path), join(app, path), { recursive: true });
}
run('npm ci --omit=dev --no-audit --no-fund', join(app, 'backend'));

// Chemins relatifs : le tar de Git Bash prendrait « C: » pour un nom de machine
execFileSync('tar', ['-czf', 'gymora.tar.gz', 'gymora'], { cwd: deploy, stdio: 'inherit' });
const size = statSync(join(deploy, 'gymora.tar.gz')).size / 1024 / 1024;
console.log(`\nReady to upload: deploy/gymora.tar.gz (${size.toFixed(1)} MB)`);
