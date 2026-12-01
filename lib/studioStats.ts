import { ENDINGS, FRIENDS, PLACES, RESPONSES, THINGS, TWISTS, type ObjectId, type PlaceId } from './story/content.ts';
import { STEPS, STEP_META, isComplete, pageCount, restore, type StepId, type Story } from './story/engine.ts';
import type { StoredBook, StoredEvent } from './store.ts';

/** Everything the Studio page shows, computed from stored books and events. Pure and testable. */

export type Bar = { label: string; value: number; note?: string };
export type BookRow = { id: string; story: Story; device: string; firstSeen: number; updatedAt: number; feedback?: StoredBook['feedback'] };
export type Stats = ReturnType<typeof computeStats>;

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const count = <T,>(xs: T[], key: (x: T) => string | undefined) => {
  const m = new Map<string, number>();
  for (const x of xs) { const k = key(x); if (k) m.set(k, (m.get(k) ?? 0) + 1); }
  return m;
};
const ranked = (m: Map<string, number>, label: (k: string) => string = (k) => k): Bar[] =>
  [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: label(k), value: v }));

const SPECIAL_LABEL: Record<string, string> = { note: 'A tiny note', old: 'Very, very old', curious: 'Does something surprising' };
const NEED_LABEL: Record<string, string> = { lost: 'Lost', lonely: 'Lonely', searching: 'It’s theirs' };
const PLAN_LABEL: Record<string, string> = {
  map: 'Draw a map', ask: 'Ask Mrs. Penny', follow: 'Follow a clue', play: 'Hopscotch', introduce: 'Meet the neighbors', share: 'Share the object',
  giveback: 'Give it back', guess: '“Which hand?”', party: 'Welcome-home party',
};
const RESPONSE_LABEL: Record<string, string> = Object.fromEntries(Object.values(RESPONSES).flat().map((r) => [r.id, r.label]));

export function choiceLabel(step: StepId, id: string): string {
  if (id === 'custom') return 'Their own idea';
  switch (step) {
    case 'place': return PLACES[id as PlaceId]?.label ?? id;
    case 'object': { const t = THINGS[id as ObjectId]; if (!t) return id; const n = t.the.replace(/^the /, ''); return n[0].toUpperCase() + n.slice(1); }
    case 'special': return SPECIAL_LABEL[id] ?? id;
    case 'twist': return id === 'animal' ? 'A cheeky animal' : TWISTS[id as keyof typeof TWISTS]?.label ?? id;
    case 'response': return RESPONSE_LABEL[id] ?? id;
    case 'friend': return FRIENDS[id as keyof typeof FRIENDS]?.label ?? id;
    case 'need': return NEED_LABEL[id] ?? id;
    case 'plan': return PLAN_LABEL[id] ?? id;
    case 'ending': return ENDINGS[id as keyof typeof ENDINGS]?.label ?? id;
    default: return id;
  }
}

export const STEP_NAME: Record<StepId, string> = {
  place: 'Where to go', object: 'The discovery', special: 'What makes it special', twist: 'The twist', response: 'Hero’s reaction',
  friend: 'The new friend', need: 'What the friend needs', plan: 'How they help', ending: 'The ending', title: 'The title',
};

export function toRows(books: StoredBook[]): BookRow[] {
  return books.flatMap((b) => {
    const story = restore(b.story);
    return story ? [{ id: b.id, story, device: b.device, firstSeen: b.firstSeen, updatedAt: b.updatedAt, feedback: b.feedback }] : [];
  });
}

export function computeStats(rows: BookRow[], events: StoredEvent[], now = Date.now()) {
  const by = (e: string) => events.filter((x) => x.e === e);
  const sessions = by('session_started');
  const devices = new Set(events.map((e) => e.d));
  const finished = rows.filter((r) => isComplete(r.story));
  const booksPerDevice = count(rows, (r) => r.device);
  const finishedPerDevice = count(finished, (r) => r.device);
  const daysPerDevice = new Map<string, Set<string>>();
  for (const s of sessions) { const k = new Date(s.t).toISOString().slice(0, 10); (daysPerDevice.get(s.d) ?? daysPerDevice.set(s.d, new Set()).get(s.d)!).add(k); }

  const openedIds = new Set(by('book_opened').filter((e) => !e.p?.shared).map((e) => e.b));
  const readIds = new Set(by('reading_completed').filter((e) => !e.p?.shared).map((e) => e.b));
  const sharedIds = new Set(by('book_shared').map((e) => e.b));

  const funnel: Bar[] = [
    { label: 'Started a book', value: rows.length },
    ...[1, 2, 3, 4, 5, 6].map((n) => ({ label: `Page ${n} made`, value: rows.filter((r) => pageCount(r.story) >= n).length })),
    { label: 'Named and finished', value: finished.length },
    { label: 'Opened to read', value: finished.filter((r) => openedIds.has(r.id)).length },
    { label: 'Read to the end', value: finished.filter((r) => readIds.has(r.id)).length },
    { label: 'Shared or saved', value: finished.filter((r) => sharedIds.has(r.id) || by('book_saved').some((e) => e.b === r.id && e.p?.where !== 'shelf')).length },
  ];

  // Where unfinished books stopped (only books untouched for 30+ minutes count as abandoned).
  const stale = rows.filter((r) => !isComplete(r.story) && now - r.updatedAt > 30 * 60_000);
  const stoppedAt = ranked(count(stale, (r) => { const step = STEPS[STEPS.findIndex((k) => !r.story.picks[k])]; return step ? STEP_NAME[step] : undefined; }));

  const choices = (STEPS.filter((s) => s !== 'title') as StepId[]).map((step) => ({
    step, name: STEP_NAME[step], who: STEP_META[step].who,
    bars: ranked(count(rows, (r) => r.story.picks[step]?.id), (id) => choiceLabel(step, id)),
  }));

  const custom = rows.flatMap((r) => STEPS.flatMap((step) => {
    const c = r.story.picks[step];
    if (!c || c.id !== 'custom') return [];
    return [{ step: STEP_NAME[step], text: c.text ?? '', bookId: r.id, authors: `${r.story.authors.child || 'Little author'} & ${r.story.authors.grownup || 'Grown-up'}`, at: r.updatedAt }];
  })).sort((a, b) => b.at - a.at);

  const choiceEvents = by('choice');
  const msByStep = (STEPS as StepId[]).map((step) => {
    const ms = median(choiceEvents.filter((e) => e.p?.step === step && typeof e.p?.ms === 'number').map((e) => e.p!.ms as number));
    return { label: STEP_NAME[step], value: ms === null ? 0 : Math.round(ms / 100) / 10 };
  });
  const worldSteps = choiceEvents.filter((e) => e.p?.step === 'place' || e.p?.step === 'object' || e.p?.step === 'friend');
  const tappedPicture = worldSteps.filter((e) => e.p?.via === 'world').length;

  const fb = rows.filter((r) => r.feedback).map((r) => ({ ...r.feedback!, bookId: r.id, authors: `${r.story.authors.child} & ${r.story.authors.grownup}` }));
  const pmf: Bar[] = [
    { label: 'Very disappointed', value: fb.filter((f) => f.answer === 'very').length },
    { label: 'Somewhat disappointed', value: fb.filter((f) => f.answer === 'somewhat').length },
    { label: 'Not disappointed', value: fb.filter((f) => f.answer === 'not').length },
  ];

  const sessionMs = new Map<string, number>();
  for (const e of by('session_ended')) if (typeof e.p?.ms === 'number') sessionMs.set(e.s, Math.max(sessionMs.get(e.s) ?? 0, e.p.ms));
  const minutesToFinish = median(finished.map((r) => ((r.story.finishedAt ?? r.updatedAt) - r.story.createdAt) / 60_000));

  return {
    tiles: {
      families: devices.size,
      visits: sessions.length,
      started: rows.length,
      finished: finished.length,
      completion: pct(finished.length, rows.length),
      secondBook: [...booksPerDevice.values()].filter((n) => n >= 2).length,
      twoFinished: [...finishedPerDevice.values()].filter((n) => n >= 2).length,
      returningFamilies: [...daysPerDevice.values()].filter((d) => d.size >= 2).length,
      minutesToFinish: minutesToFinish === null ? null : Math.round(minutesToFinish * 10) / 10,
      medianVisitMinutes: (() => { const m = median([...sessionMs.values()]); return m === null ? null : Math.round(m / 6000) / 10; })(),
      shares: by('book_shared').length,
      sharedOpened: by('shared_link_opened').length,
      sharedKept: by('shared_book_kept').length,
      pmfVery: pct(pmf[0].value, fb.length),
      pmfAnswers: fb.length,
      tappedPicturePct: pct(tappedPicture, worldSteps.length),
      worldTaps: worldSteps.length,
      undos: by('undo').length,
    },
    funnel, stoppedAt, choices, custom, msByStep, pmf,
    comments: fb.filter((f) => f.comment).sort((a, b) => b.at - a.at),
    devices: ranked(count(sessions, (e) => e.p?.device as string | undefined)),
    orientation: ranked(count(sessions, (e) => e.p?.orientation as string | undefined)),
    shareMethods: ranked(count([...by('book_shared'), ...by('book_saved').filter((e) => e.p?.where !== 'shelf')], (e) => e.p?.method as string | undefined)),
    heroes: {
      pronoun: ranked(count(rows, (r) => r.story.hero.pronoun)),
      hair: ranked(count(rows.filter((r) => r.story.hero.name !== 'Maya'), (r) => r.story.hero.look.hair)),
      usedMaya: rows.filter((r) => r.story.hero.name === 'Maya').length,
    },
    undoByStep: ranked(count(by('undo'), (e) => (e.p?.step ? STEP_NAME[e.p.step as StepId] : undefined))),
  };
}

/** One book's interaction timeline, oldest first. */
export function timeline(events: StoredEvent[], bookId: string) {
  return events.filter((e) => e.b === bookId).sort((a, b) => a.t - b.t);
}
