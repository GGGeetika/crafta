/**
 * Interaction tracking for early testing with known families (who are told what is saved).
 * Events go to /api/events and book snapshots to /api/books; the team reads both in /studio.
 * Every call is fire-and-forget: tracking never blocks or breaks the experience.
 */
export const EVENTS = [
  'session_started', 'session_ended', 'authors_named', 'hero_built', 'choice', 'undo', 'page_peek',
  'round_completed', 'book_completed', 'book_opened', 'page_turned', 'reading_completed',
  'share_opened', 'book_saved', 'book_shared', 'shared_link_opened', 'shared_book_kept', 'second_book_started', 'feedback',
] as const;
export type EventName = (typeof EVENTS)[number];
type Props = Record<string, string | number | boolean | undefined>;

function stored(key: string, make: () => string) {
  try {
    let v = localStorage.getItem(key);
    if (!v) { v = make(); localStorage.setItem(key, v); return { v, fresh: true }; }
    return { v, fresh: false };
  } catch { return { v: make(), fresh: true }; }
}
const rand = () => Math.random().toString(36).slice(2, 12);

let ctx: { d: string; s: string; returning: boolean } | null = null;
function context() {
  if (!ctx) {
    const dev = stored('crafta.v2.anon', rand);
    ctx = { d: dev.v, s: rand(), returning: !dev.fresh };
  }
  return ctx;
}

export function deviceContext(): Props {
  const w = window.innerWidth, h = window.innerHeight, short = Math.min(w, h);
  return {
    device: short < 500 ? 'phone' : short < 900 ? 'tablet' : 'desktop',
    orientation: w >= h ? 'landscape' : 'portrait',
    screen: `${w}x${h}`,
    touch: 'ontouchstart' in window,
    returning: context().returning,
  };
}

function send(url: string, body: unknown) {
  try {
    const json = JSON.stringify(body);
    if (navigator.sendBeacon && json.length < 60_000) navigator.sendBeacon(url, new Blob([json], { type: 'application/json' }));
    else void fetch(url, { method: 'POST', body: json, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => {});
  } catch { /* offline is fine */ }
}

export function track(e: EventName, opts: { b?: string; r?: number; p?: Props } = {}) {
  if (typeof window === 'undefined') return;
  const { d, s } = context();
  const p: Props = {};
  for (const [k, v] of Object.entries(opts.p ?? {})) if (v !== undefined) p[k] = v;
  send('/api/events', { e, d, s, b: opts.b, r: opts.r, t: Date.now(), p });
}

/** Save the whole book (names, hero, choices and typed answers) every time it changes. */
export function saveBookSnapshot(story: unknown) {
  if (typeof window === 'undefined') return;
  send('/api/books', { d: context().d, story });
}

/** Session length, sent when the page is hidden or closed. */
export function watchSession() {
  if (typeof window === 'undefined') return () => {};
  const started = Date.now();
  let sent = false;
  const end = () => { if (!sent) { sent = true; track('session_ended', { p: { ms: Date.now() - started } }); } };
  const onHide = () => { if (document.visibilityState === 'hidden') end(); else sent = false; };
  window.addEventListener('pagehide', end);
  document.addEventListener('visibilitychange', onHide);
  return () => { window.removeEventListener('pagehide', end); document.removeEventListener('visibilitychange', onHide); };
}
