import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as wait } from 'node:timers/promises';
import { openStore } from '../src/db/index.js';
import { liveFiles, readLive, startLiveDb, writeLive } from '../src/services/live-db.js';

async function until(read) {
  for (let i = 0; i < 60; i++) {
    const value = read();
    if (value) return value;
    await wait(100);
  }
  assert.fail('no answer');
}

test('shows changes and runs SQL without another process opening the database', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'gymora-'));
  const file = join(dir, 'gymora.db');
  const store = await openStore({ file });
  const files = liveFiles(file);
  writeLive(files.request, { id: 'old', sql: 'DELETE FROM users WHERE 1 = 1' });
  const stop = startLiveDb(file);
  try {
    writeLive(files.viewer, { id: 'a', beat: 'a-0' });
    const first = await until(() => readLive(files.view));
    assert.equal(first.check, 'ok');
    assert.ok(first.counts.find(([name]) => name === 'users')[1] > 0); // ancienne demande ignorée

    const ask = async (id, sql, backup = false) => {
      writeLive(files.request, { id, sql, backup });
      return until(() => (readLive(files.result)?.id === id ? readLive(files.result) : null));
    };
    const { rows } = await ask('1', 'SELECT id FROM users ORDER BY id LIMIT 1');
    const done = await ask(
      '2',
      `UPDATE users SET username = 'Changed', phone = '55123456' WHERE id = ${rows[0].id}`,
      true,
    );
    assert.equal(done.changed, 1);
    assert.ok(existsSync(done.copy));
    assert.match((await ask('3', 'DELETE FROM users')).error, /WHERE/);
    assert.match((await ask('4', 'DROP TABLE users')).error, /Only SELECT/);

    const { changes } = await until(() =>
      readLive(files.view)?.changes.length ? readLive(files.view) : null,
    );
    assert.equal(changes[0].sign, '~');
    assert.match(changes[0].text, /-> Changed/);
    assert.ok(!readFileSync(files.view, 'utf8').includes('55123456'));
  } finally {
    stop();
    await store.close();
    const db = new DatabaseSync(file);
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
