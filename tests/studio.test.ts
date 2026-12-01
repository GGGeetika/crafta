import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choose, newStory, options, isComplete, type Story } from '../lib/story/engine.ts';
import { choiceLabel, computeStats, timeline, toRows } from '../lib/studioStats.ts';
import type { StoredBook, StoredEvent } from '../lib/store.ts';

function play(child: string, picks: (string | [string, string])[], t0: number): Story {
  let s = newStory({ child, grownup: 'Mom' }, t0, { name: child, pronoun: 'they', look: { skin: 'tan', hair: 'curls', hairColor: 'black', coat: 'blue', glasses: false } });
  for (const p of picks) s = choose(s, typeof p === 'string' ? { id: p } : { id: p[0], text: p[1] }, t0 + 60_000);
  return s;
}
const asStored = (s: Story, device: string, extra: Partial<StoredBook> = {}): StoredBook => ({ id: s.id, device, firstSeen: s.createdAt, updatedAt: s.updatedAt, story: JSON.parse(JSON.stringify(s)), ...extra });

test('studio stats: funnel, custom ideas, repeat use, feedback and picture taps', () => {
  const t0 = 1_700_000_000_000;
  let done = play('Lyla', ['park', 'kite', ['custom', 'it belonged to a lighthouse keeper'], 'wind', 'run', 'otis', 'lost', 'map', 'home'], t0);
  done = choose(done, { id: 'custom', text: 'The Lighthouse Kite' }, t0 + 5 * 60_000);
  assert.ok(isComplete(done));
  const second = play('Lyla', ['bakery', 'letter'], t0 + 86_400_000);
  const stalled = play('Theo', ['station'], t0);
  const books = [asStored(done, 'dev1', { feedback: { answer: 'very', comment: 'More places!', at: t0 } }), asStored(second, 'dev1'), asStored(stalled, 'dev2'), { id: 'junk', device: 'x', firstSeen: 0, updatedAt: 0, story: { nope: true } }];
  const rows = toRows(books);
  assert.equal(rows.length, 3, 'malformed stored books are skipped');
  const ev = (e: string, d: string, b?: string, p: StoredEvent['p'] = {}, t = t0): StoredEvent => ({ e, d, s: `${d}-${t}`, b, t, p });
  const events: StoredEvent[] = [
    ev('session_started', 'dev1', undefined, { device: 'tablet', orientation: 'landscape' }),
    ev('session_started', 'dev1', undefined, { device: 'tablet', orientation: 'landscape' }, t0 + 86_400_000),
    ev('session_started', 'dev2', undefined, { device: 'phone', orientation: 'portrait' }),
    ev('choice', 'dev1', done.id, { step: 'place', id: 'park', via: 'world', ms: 4000 }),
    ev('choice', 'dev1', done.id, { step: 'object', id: 'kite', via: 'panel', ms: 2000 }),
    ev('book_opened', 'dev1', done.id, { shared: false }),
    ev('reading_completed', 'dev1', done.id, { shared: false }),
    ev('book_shared', 'dev1', done.id, { method: 'link' }),
  ];
  const s = computeStats(rows, events, t0 + 2 * 86_400_000);
  assert.equal(s.tiles.families, 2);
  assert.equal(s.tiles.started, 3);
  assert.equal(s.tiles.finished, 1);
  assert.equal(s.tiles.secondBook, 1);
  assert.equal(s.tiles.returningFamilies, 1);
  assert.equal(s.tiles.pmfVery, 100);
  assert.equal(s.tiles.tappedPicturePct, 50);
  assert.equal(s.tiles.minutesToFinish, 5);
  const f = Object.fromEntries(s.funnel.map((b) => [b.label, b.value]));
  assert.equal(f['Started a book'], 3);
  assert.equal(f['Page 1 made'], 3);
  assert.equal(f['Named and finished'], 1);
  assert.equal(f['Read to the end'], 1);
  assert.equal(f['Shared or saved'], 1);
  assert.deepEqual(s.custom.map((c) => c.text).sort(), ['The Lighthouse Kite', 'it belonged to a lighthouse keeper']);
  assert.equal(s.comments[0].comment, 'More places!');
  assert.ok(s.stoppedAt.length >= 1, 'stale unfinished books are counted as stopped');
  assert.equal(s.choices.find((c) => c.step === 'place')!.bars.length, 3);
  assert.equal(choiceLabel('object', 'kite'), 'Red kite');
  assert.equal(choiceLabel('need', 'searching'), 'It’s theirs');
  assert.equal(timeline(events, done.id).length, 5);
  for (const step of ['place', 'object', 'special', 'twist', 'friend', 'need', 'ending'] as const) for (const o of options(newStory({ child: '', grownup: '' }), step)) assert.ok(choiceLabel(step, o.id).length > 1);
});
