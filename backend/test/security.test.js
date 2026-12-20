import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from '../src/db/index.js';
import { DEMO_PASSWORD, seedDemoUsers } from '../src/db/seed.js';
import { createSqliteStore } from '../src/db/sqlite-store.js';
import { loadJwtSecret } from '../src/services/jwt-secret.js';
import { createAttemptLimiter } from '../src/utils/attempts.js';
import { verifyPassword } from '../src/utils/password.js';

test('creates one private token secret per installation and keeps it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'gymora-'));
  try {
    const secret = loadJwtSecret(join(dir, 'data', 'jwt-secret'));
    assert.ok(secret.length >= 64);
    assert.equal(loadJwtSecret(join(dir, 'data', 'jwt-secret')), secret);
    assert.notEqual(loadJwtSecret(join(dir, 'other')), secret);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('allows new attempts once the waiting time is over', () => {
  let time = 0;
  const limiter = createAttemptLimiter({ max: 2, windowMs: 60_000, now: () => time });
  limiter.add('a');
  assert.equal(limiter.waitSeconds('a'), 0);
  limiter.add('a');
  time = 20_000;
  assert.equal(limiter.waitSeconds('a'), 40);
  assert.equal(limiter.waitSeconds('b'), 0);
  time = 60_000;
  assert.equal(limiter.waitSeconds('a'), 0);
});

test('creates the demo accounts with the password chosen for the site', async () => {
  const store = createSqliteStore(':memory:');
  await store.init();
  await seedDemoUsers(store, 'private-password');
  const { passwordHash } = await store.findUserByEmail('reception@gymora.tn');
  assert.equal(await verifyPassword('private-password', passwordHash), true);
  assert.equal(await verifyPassword(DEMO_PASSWORD, passwordHash), false);
  await store.close();
});

test('keeps the local demo password when none is chosen', async () => {
  const store = await openStore({ file: ':memory:' });
  const { passwordHash } = await store.findUserByEmail('salem@gymora.tn');
  assert.equal(await verifyPassword(DEMO_PASSWORD, passwordHash), true);
  await store.close();
});
