import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from '../src/db/index.js';
import { addDays, toIso } from '../src/utils/dates.js';

// Une séance « private-coach » réservée avant l'ajout des coachs reçoit un coach libre de l'équipe
test('assigns a coach to private sessions booked before coaches existed', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'gymora-'));
  const file = join(dir, 'test.db');
  try {
    let store = await openStore({ file });
    const hela = await store.findUserByEmail('hela@gymora.tn'); // compte de démo (profil féminin)
    const date = toIso(addDays(new Date(), 40));
    const legacy = await store.createSession(hela.id, { type: 'private-coach', date, hour: 15 });
    assert.equal(legacy.coachId, null);
    await store.close();

    store = await openStore({ file }); // réouverture : migrate() complète les anciennes séances
    const s = (await store.listSessions(hela.id)).find((x) => x.id === legacy.id);
    const coach = (await store.listCoaches()).find((c) => c.id === s.coachId);
    assert.ok(coach, 'a coach of the team is assigned');
    await store.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
