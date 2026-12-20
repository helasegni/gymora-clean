/**
 * Affiche la base en temps réel : `npm run watch-db` (Ctrl+C pour quitter).
 * Lecture seule. Chaque ligne créée, modifiée ou supprimée apparaît en une à deux secondes.
 * Les e-mails sont masqués et les empreintes raccourcies : l'écran peut être montré ou filmé.
 * Le site doit être démarré : c'est lui qui lit la base (voir src/services/live-db.js).
 */
import { randomUUID } from 'node:crypto';
import { config } from '../src/config.js';
import { liveFiles, readLive, writeLive } from '../src/services/live-db.js';

const paint = (code) => (text) => `\x1b[${code}m${text}\x1b[0m`;
const [bold, dim, green, yellow, red] = [1, 2, 32, 33, 31].map(paint);
const COLORS = { '+': green, '~': yellow, '-': red };

const files = liveFiles(config.dbFile);
const id = randomUUID();
const started = Date.now();
let beat = 0;
let shown = '';

function draw() {
  const view = readLive(files.view);
  let lines;
  if (view?.id === id) {
    const counts = view.counts.map(([name, rows, diff]) => {
      const since = diff > 0 ? green(`+${diff}`) : diff < 0 ? red(diff) : '';
      return `  ${name.padEnd(18)}${String(rows).padStart(5)}  ${since}`;
    });
    const room = Math.max(5, (process.stdout.rows ?? 30) - counts.length - 7);
    const recent = view.changes
      .slice(-room)
      .map(({ time, sign, text }) => `${dim(time)} ${COLORS[sign](`${sign} ${text}`)}`);
    lines = [
      bold('GYMORA  live database'),
      view.check === 'ok'
        ? dim('  table               rows  since start')
        : red(`  DATABASE PROBLEM: ${view.check}`),
      ...counts,
      '',
      bold('Latest changes'),
      ...(recent.length ? recent : [dim('  Waiting for a change on the site...')]),
    ];
  } else if (shown.includes('Latest changes')) {
    return; // fichier en cours d'écriture : l'écran actuel reste valable
  } else {
    lines = [bold('GYMORA  live database'), dim('  Connecting to the site...')];
    if (Date.now() - started > 10_000)
      lines.push('', `  No answer yet. Open ${config.appUrl} in your browser to wake the site up,`);
    if (Date.now() - started > 10_000)
      lines.push('  and restart it if you have just deployed. This screen updates by itself.');
  }
  const screen = `\x1b[2J\x1b[H${lines.join('\n')}\n`;
  if (screen === shown) return;
  shown = screen;
  process.stdout.write(screen);
}

function signal() {
  writeLive(files.viewer, { id, beat: `${id}-${beat++}` });
}

signal();
draw();
setInterval(signal, 3000);
setInterval(draw, 400);
process.stdout.on('resize', draw);
