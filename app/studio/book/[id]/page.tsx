import { headers } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getBook, listEvents } from '@/lib/store';
import { studioAccess } from '@/lib/studioAuth';
import { timeline, toRows } from '@/lib/studioStats';
import { StudioBook } from '@/components/studio/StudioBook';

export const metadata = { title: 'Book · Crafta Studio', robots: { index: false, follow: false } };

export default async function StudioBookPage({ params }: { params: Promise<{ id: string }> }) {
  if (studioAccess((await headers()).get('authorization')) !== 'ok') return <main className="studio"><p>Studio access requires the password.</p></main>;
  const { id } = await params;
  const book = await getBook(id);
  const row = book ? toRows([book])[0] : undefined;
  if (!row) notFound();
  const events = timeline(await listEvents(50_000), id);
  return (
    <main className="studio">
      <p><Link href="/studio">← All books</Link></p>
      <StudioBook row={row} events={events} />
    </main>
  );
}
