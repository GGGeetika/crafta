'use client';
import { useState } from 'react';
import { authorNames, bookTitle, isComplete, pageCount } from '@/lib/story/engine';
import type { BookRow } from '@/lib/studioStats';
import type { StoredEvent } from '@/lib/store';
import { choiceLabel, STEP_NAME } from '@/lib/studioStats';
import type { StepId } from '@/lib/story/engine';
import { Maya } from '../art/Maya';
import { Cover } from './Cover';
import { Reader } from './Reader';

const EVENT_TEXT: Record<string, string> = {
  hero_built: 'Built the hero', choice: 'Chose', undo: 'Changed their last choice', page_peek: 'Looked back at a page', round_completed: 'Finished a round',
  book_completed: 'Finished the book', book_opened: 'Opened the book to read', page_turned: 'Turned a page', reading_completed: 'Read to the end',
  share_opened: 'Opened Save or share', book_shared: 'Shared', book_saved: 'Saved', shared_link_opened: 'Someone opened a shared link', shared_book_kept: 'Someone kept the shared book', feedback: 'Gave feedback',
};

function detail(e: StoredEvent) {
  const p = e.p ?? {};
  if (e.e === 'choice') {
    const step = p.step as StepId;
    const what = p.custom ? `their own idea: “${p.text}”` : step === 'title' ? `“${p.label}”` : choiceLabel(step, String(p.id));
    const who = p.who === 'child' ? 'little author' : p.who === 'grownup' ? 'grown-up' : 'together';
    return `${STEP_NAME[step] ?? step}: ${what} · ${who} · ${typeof p.ms === 'number' ? `${Math.round(p.ms / 1000)}s` : ''}${p.via === 'world' ? ' · tapped the picture' : ''}`;
  }
  if (e.e === 'hero_built') return `${p.name} (${p.pronoun}) · ${p.hair}, ${p.hairColor} hair · ${p.skin} skin · ${p.coat} coat${p.glasses ? ' · glasses' : ''}`;
  if (e.e === 'round_completed') return `page ${p.page}`;
  if (e.e === 'book_completed') return `in ${p.minutes} min`;
  if (e.e === 'page_turned') return `to ${p.kind} (${typeof p.msOnPrevious === 'number' ? Math.round(p.msOnPrevious / 1000) : '?'}s on the previous page)${p.shared ? ' · shared copy' : ''}`;
  if (e.e === 'book_shared' || e.e === 'book_saved') return String(p.method ?? p.where ?? '');
  if (e.e === 'feedback') return `${p.answer}${p.comment ? `: “${p.comment}”` : ''}`;
  if (e.e === 'undo' || e.e === 'page_peek') return p.step ? STEP_NAME[p.step as StepId] : p.page ? `page ${p.page}` : '';
  return '';
}

export function StudioBook({ row, events }: { row: BookRow; events: StoredEvent[] }) {
  const [reading, setReading] = useState(false);
  const s = row.story;
  const { child, grownup } = authorNames(s);
  const done = isComplete(s);
  const shown = events.filter((e) => e.e !== 'page_turned');
  const t0 = events[0]?.t ?? s.createdAt;
  return (
    <div className="st-bookpage">
      <div className="st-bookhead">
        <div className="st-bookcover">{done ? <Cover story={s} /> : <div className="st-hero"><Maya look={s.hero.look} pose="wave" expr="delighted" /></div>}</div>
        <div>
          <h1>{done ? bookTitle(s) : `${s.hero.name}’s book (in progress)`}</h1>
          <p className="st-big">by {child} &amp; {grownup}</p>
          <p>Hero: <strong>{s.hero.name}</strong> ({s.hero.pronoun}) · {s.hero.look.hair}, {s.hero.look.hairColor} hair · {s.hero.look.skin} skin · {s.hero.look.coat} coat{s.hero.look.glasses ? ' · glasses' : ''}</p>
          <p>{done ? 'Finished' : `Page ${pageCount(s)} of 6`} · started {new Date(s.createdAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })} · device {row.device}</p>
          {row.feedback && <p className="st-fb">Grown-up: <strong>{row.feedback.answer} disappointed</strong>{row.feedback.comment ? ` · “${row.feedback.comment}”` : ''}</p>}
          {pageCount(s) > 0 && <button type="button" className="btn btn-primary" onClick={() => setReading(true)}>Read this book</button>}
        </div>
      </div>
      <h2 className="st-h2">How they made it</h2>
      {shown.length ? (
        <table className="st-table">
          <thead><tr><th>Time</th><th>What happened</th><th>Details</th></tr></thead>
          <tbody>{shown.map((e, i) => <tr key={i}><td className="st-num">+{Math.round((e.t - t0) / 1000)}s</td><td>{EVENT_TEXT[e.e] ?? e.e}</td><td>{detail(e)}</td></tr>)}</tbody>
        </table>
      ) : <p className="st-empty">No interactions recorded for this book.</p>}
      {reading && <Reader story={s} silent shared={false} onClose={() => setReading(false)} onAgain={() => setReading(false)} />}
    </div>
  );
}
