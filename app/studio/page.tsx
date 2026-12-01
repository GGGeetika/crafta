import { headers } from 'next/headers';
import Link from 'next/link';
import { listBooks, listEvents, storageMode } from '@/lib/store';
import { studioAccess } from '@/lib/studioAuth';
import { computeStats, toRows, type Bar } from '@/lib/studioStats';
import { bookTitle, isComplete, pageCount } from '@/lib/story/engine';
import { Cover } from '@/components/studio/Cover';
import { BrandMark } from '@/components/ui/marks';

export const metadata = { title: 'Studio · Crafta', robots: { index: false, follow: false } };

const ago = (t: number, now: number) => {
  const m = Math.round((now - t) / 60_000);
  if (m < 60) return `${Math.max(m, 0)}m ago`;
  if (m < 48 * 60) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / 1440)}d ago`;
};

function Tile({ label, value, note }: { label: string; value: string | number | null; note?: string }) {
  return (
    <div className="st-tile">
      <span className="st-tile-label">{label}</span>
      <span className="st-tile-value">{value ?? '—'}</span>
      {note && <span className="st-tile-note">{note}</span>}
    </div>
  );
}

/** One series of horizontal bars, values printed beside them; hover for the full reading. */
function Bars({ bars, unit = '', empty = 'Nothing yet' }: { bars: Bar[]; unit?: string; empty?: string }) {
  const max = Math.max(0, ...bars.map((b) => b.value));
  if (!bars.length || max === 0) return <p className="st-empty">{empty}</p>;
  return (
    <table className="st-bars">
      <tbody>
        {bars.map((b) => (
          <tr key={b.label} title={`${b.label}: ${b.value}${unit}`}>
            <th scope="row">{b.label}</th>
            <td className="st-bar-cell"><span className="st-bar" style={{ width: `${(b.value / max) * 100}%` }} /></td>
            <td className="st-num">{b.value}{unit}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default async function StudioPage() {
  if (studioAccess((await headers()).get('authorization')) !== 'ok') return <main className="studio"><p>Studio access requires the password.</p></main>;
  const now = Date.now();
  const [books, events] = await Promise.all([listBooks(500), listEvents(50_000)]);
  const rows = toRows(books);
  const s = computeStats(rows, events, now);
  const t = s.tiles;

  return (
    <main className="studio">
      <header className="st-head">
        <span className="wordmark" style={{ fontSize: 24 }}><BrandMark size={32} /><span>Crafta Studio</span></span>
        <span className="st-sub">{rows.length} books · {events.length} interactions · updated {new Date(now).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</span>
      </header>
      {storageMode !== 'redis' && (
        <p className="st-warn" role="status">
          {storageMode === 'off' ? 'Saving is switched off (CRAFTA_SAVE=off).' : 'The database isn’t connected yet, so nothing is being saved permanently. Connect Upstash Redis to this project in Vercel (Storage tab).'}
        </p>
      )}

      <section className="st-tiles" aria-label="Headline numbers">
        <Tile label="Families" value={t.families} note={`${t.visits} visits`} />
        <Tile label="Books finished" value={t.finished} note={`${t.started} started · ${t.completion}% finished`} />
        <Tile label="Made a second book" value={t.secondBook} note={`${t.twoFinished} finished two or more`} />
        <Tile label="Came back another day" value={t.returningFamilies} />
        <Tile label="Minutes to finish" value={t.minutesToFinish} note="median" />
        <Tile label="“Very disappointed”" value={t.pmfAnswers ? `${t.pmfVery}%` : null} note={`${t.pmfAnswers} ${t.pmfAnswers === 1 ? 'answer' : 'answers'} · 40%+ signals fit`} />
        <Tile label="Tapped the picture" value={t.worldTaps ? `${t.tappedPicturePct}%` : null} note="of place, object and friend choices" />
        <Tile label="Shared" value={t.shares} note={`${t.sharedOpened} shared links opened · ${t.sharedKept} kept`} />
      </section>

      <div className="st-grid">
        <section className="st-card"><h2>From start to shared</h2><p className="st-hint">How many books reached each step</p><Bars bars={s.funnel} /></section>
        <section className="st-card"><h2>Where unfinished books stopped</h2><p className="st-hint">Books left alone for 30+ minutes, by the step they were on</p><Bars bars={s.stoppedAt} empty="No abandoned books yet" /></section>
        <section className="st-card"><h2>How would you feel without Crafta?</h2><p className="st-hint">The grown-up’s answer after reading</p><Bars bars={s.pmf} empty="No answers yet" /></section>
        <section className="st-card"><h2>Seconds per step</h2><p className="st-hint">Median time from question to choice</p><Bars bars={s.msByStep.filter((b) => b.value > 0)} unit="s" /></section>
      </div>

      <section className="st-card st-wide">
        <h2>What families made up</h2>
        <p className="st-hint">Every “write our own” answer, newest first</p>
        {s.custom.length ? (
          <table className="st-table"><thead><tr><th>Step</th><th>Their idea</th><th>Authors</th><th /></tr></thead>
            <tbody>{s.custom.slice(0, 100).map((c, i) => <tr key={i}><td>{c.step}</td><td className="st-quote">“{c.text}”</td><td>{c.authors}</td><td><Link href={`/studio/book/${c.bookId}`}>Book</Link></td></tr>)}</tbody>
          </table>
        ) : <p className="st-empty">No custom answers yet</p>}
      </section>

      {s.comments.length > 0 && (
        <section className="st-card st-wide">
          <h2>Grown-ups’ comments</h2>
          <table className="st-table"><tbody>{s.comments.map((c, i) => <tr key={i}><td className="st-quote">“{c.comment}”</td><td>{c.answer} disappointed</td><td>{c.authors}</td><td><Link href={`/studio/book/${c.bookId}`}>Book</Link></td></tr>)}</tbody></table>
        </section>
      )}

      <h2 className="st-h2">What families choose</h2>
      <div className="st-grid">
        {s.choices.map((c) => (
          <section className="st-card" key={c.step}>
            <h3>{c.name}</h3>
            <p className="st-hint">{c.who === 'child' ? 'Little author’s pick' : c.who === 'grownup' ? 'Grown-up’s pick' : 'Picked together'}</p>
            <Bars bars={c.bars} />
          </section>
        ))}
      </div>

      <h2 className="st-h2">Heroes, devices and habits</h2>
      <div className="st-grid">
        <section className="st-card"><h3>Hero pronouns</h3><Bars bars={s.heroes.pronoun} /><p className="st-hint">{s.heroes.usedMaya} chose “Use Maya instead”</p></section>
        <section className="st-card"><h3>Hairstyles chosen</h3><Bars bars={s.heroes.hair} /></section>
        <section className="st-card"><h3>Devices</h3><p className="st-hint">Per visit</p><Bars bars={s.devices} /></section>
        <section className="st-card"><h3>Screen orientation</h3><p className="st-hint">Per visit, at the start</p><Bars bars={s.orientation} /></section>
        <section className="st-card"><h3>“Change our last choice”</h3><p className="st-hint">{t.undos} {t.undos === 1 ? 'tap' : 'taps'}, by step</p><Bars bars={s.undoByStep} empty="No changes yet" /></section>
        <section className="st-card"><h3>How books were shared</h3><Bars bars={s.shareMethods} empty="No shares yet" /></section>
      </div>

      <h2 className="st-h2">Every book</h2>
      <ul className="st-books">
        {rows.slice(0, 120).map((r) => (
          <li key={r.id}>
            <Link href={`/studio/book/${r.id}`} className="st-book">
              {isComplete(r.story) ? <Cover story={r.story} /> : <span className="st-book-draft">In progress<br />page {pageCount(r.story)} of 6</span>}
              <span className="st-book-title">{isComplete(r.story) ? bookTitle(r.story) : `${r.story.hero.name}’s book`}</span>
              <span className="st-book-meta">{r.story.authors.child || 'Little author'} & {r.story.authors.grownup || 'Grown-up'} · {ago(r.updatedAt, now)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {!rows.length && <p className="st-empty">No books yet. They’ll appear here as families make them.</p>}
    </main>
  );
}
