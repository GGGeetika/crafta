import 'server-only';

/**
 * Server-side storage for the early-testing Studio: every interaction event and a
 * snapshot of every book (finished or not), so the team can see how families use
 * Crafta and read what they make.
 *
 * Uses Upstash Redis over its REST API (added from the Vercel Marketplace, which sets
 * KV_REST_API_URL / KV_REST_API_TOKEN, or UPSTASH_REDIS_REST_URL / _TOKEN).
 * Without those, data lives in memory for local development only.
 *
 * Saving can be switched off entirely with CRAFTA_SAVE=off.
 */

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
export const storageMode: 'redis' | 'memory' | 'off' = process.env.CRAFTA_SAVE === 'off' ? 'off' : URL_ && TOKEN ? 'redis' : 'memory';

const MAX_EVENTS = 100_000;

export type StoredEvent = { e: string; d: string; s: string; b?: string; r?: number; t: number; p?: Record<string, string | number | boolean> };
export type StoredBook = {
  id: string; device: string; firstSeen: number; updatedAt: number; story: unknown;
  feedback?: { answer: string; comment?: string; at: number };
};

type Mem = { events: string[]; books: Map<string, string> };
const g = globalThis as unknown as { __craftaMem?: Mem };
const mem: Mem = (g.__craftaMem ??= { events: [], books: new Map() });

async function redis(commands: (string | number)[][]): Promise<unknown[]> {
  const res = await fetch(`${URL_}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`storage ${res.status}`);
  const out = (await res.json()) as { result?: unknown; error?: string }[];
  return out.map((r) => r.result);
}

export async function saveEvent(ev: StoredEvent) {
  if (storageMode === 'off') return;
  const json = JSON.stringify(ev);
  if (storageMode === 'memory') { mem.events.unshift(json); mem.events.length = Math.min(mem.events.length, MAX_EVENTS); return; }
  await redis([['LPUSH', 'ev', json], ['LTRIM', 'ev', 0, MAX_EVENTS - 1]]);
}

export async function getBook(id: string): Promise<StoredBook | null> {
  if (storageMode === 'memory') { const j = mem.books.get(id); return j ? JSON.parse(j) : null; }
  if (storageMode === 'off') return null;
  const [j] = await redis([['GET', `book:${id}`]]);
  return typeof j === 'string' ? JSON.parse(j) : null;
}

async function putBook(b: StoredBook) {
  const json = JSON.stringify(b);
  if (storageMode === 'memory') { mem.books.set(b.id, json); return; }
  await redis([['SET', `book:${b.id}`, json], ['ZADD', 'books', b.updatedAt, b.id]]);
}

export async function saveBook(id: string, device: string, story: unknown, updatedAt: number) {
  if (storageMode === 'off') return;
  const prev = await getBook(id);
  await putBook({ id, device: prev?.device || device, firstSeen: prev?.firstSeen ?? Date.now(), updatedAt, story, feedback: prev?.feedback });
}

export async function saveFeedback(id: string, answer: string, comment?: string) {
  if (storageMode === 'off') return;
  const prev = await getBook(id);
  if (!prev) return;
  await putBook({ ...prev, feedback: { answer, comment, at: Date.now() } });
}

export async function listBooks(limit = 500): Promise<StoredBook[]> {
  if (storageMode === 'memory') return [...mem.books.values()].map((j) => JSON.parse(j) as StoredBook).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, limit);
  if (storageMode === 'off') return [];
  const [ids] = await redis([['ZRANGE', 'books', 0, limit - 1, 'REV']]);
  if (!Array.isArray(ids) || !ids.length) return [];
  const [rows] = await redis([['MGET', ...ids.map((i) => `book:${i}`)]]);
  return (rows as (string | null)[]).filter((r): r is string => !!r).map((r) => JSON.parse(r));
}

export async function listEvents(limit = 50_000): Promise<StoredEvent[]> {
  if (storageMode === 'memory') return mem.events.slice(0, limit).map((j) => JSON.parse(j));
  if (storageMode === 'off') return [];
  const [rows] = await redis([['LRANGE', 'ev', 0, limit - 1]]);
  return (rows as string[]).map((r) => JSON.parse(r));
}
