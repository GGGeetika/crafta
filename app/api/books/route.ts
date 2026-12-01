import { restore } from '@/lib/story/engine';
import { saveBook } from '@/lib/store';

/**
 * Receives a snapshot of a book every time it changes (early testing only; testers
 * know their books are saved). The story is replayed through the rules first, so
 * only well-formed books are stored.
 */
export async function POST(request: Request) {
  try {
    const raw = await request.text();
    if (raw.length > 20_000) return new Response(null, { status: 413 });
    const body = JSON.parse(raw);
    const story = restore(body?.story);
    if (story) await saveBook(story.id, typeof body.d === 'string' ? body.d.slice(0, 40) : 'anon', story, story.updatedAt);
  } catch (err) {
    console.error('crafta book not saved', err instanceof Error ? err.message : err);
  }
  return new Response(null, { status: 204 });
}
