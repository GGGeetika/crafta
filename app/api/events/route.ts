import { EVENTS } from '@/lib/analytics';
import { saveEvent, saveFeedback, type StoredEvent } from '@/lib/store';

const short = (v: unknown, n = 40) => (typeof v === 'string' ? v.slice(0, n) : undefined);

/** Receives interaction events from the app. Malformed or unknown events are ignored. */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (typeof body?.e !== 'string' || !(EVENTS as readonly string[]).includes(body.e)) return new Response(null, { status: 204 });
    const p: StoredEvent['p'] = {};
    if (body.p && typeof body.p === 'object') {
      for (const [k, v] of Object.entries(body.p).slice(0, 20)) {
        if (typeof v === 'number' && Number.isFinite(v)) p[k.slice(0, 30)] = v;
        else if (typeof v === 'boolean') p[k.slice(0, 30)] = v;
        else if (typeof v === 'string') p[k.slice(0, 30)] = v.slice(0, 600);
      }
    }
    const ev: StoredEvent = {
      e: body.e, d: short(body.d) || 'anon', s: short(body.s) || 'anon', b: short(body.b),
      r: Number.isInteger(body.r) ? body.r : undefined, t: Number.isFinite(body.t) ? body.t : Date.now(), p,
    };
    await saveEvent(ev);
    if (ev.e === 'feedback' && ev.b && typeof p.answer === 'string') await saveFeedback(ev.b, p.answer, typeof p.comment === 'string' ? p.comment : undefined);
  } catch (err) {
    console.error('crafta event not saved', err instanceof Error ? err.message : err);
  }
  return new Response(null, { status: 204 });
}
