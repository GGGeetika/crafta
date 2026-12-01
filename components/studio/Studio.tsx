'use client';
import { useCallback, useEffect, useState } from 'react';
import { authorNames, decodeBook, newStory, type Story } from '@/lib/story/engine';
import { MAYA_LOOK, type Hero } from '@/lib/story/hero';
import { HeroBuilder } from './HeroBuilder';
import { clearDraft, loadDraft, loadShelf, saveDraft, shelveBook } from '@/lib/persist';
import { deviceContext, saveBookSnapshot, track, watchSession } from '@/lib/analytics';
import { Home } from './Home';
import { Authors } from './Authors';
import { Make } from './Make';
import { Reader } from './Reader';
import { ShareSheet } from './ShareSheet';
import { Cover, byline } from './Cover';
import { Icon } from '../ui/marks';

type Screen = 'home' | 'authors' | 'hero' | 'make' | 'reveal' | 'read';

function Reveal({ story, onRead, onShare, onHome }: { story: Story; onRead: () => void; onShare: () => void; onHome: () => void }) {
  return (
    <main className="reveal">
      <div className="reveal-book"><Cover story={story} still={false} /></div>
      <div className="reveal-words">
        <p className="reveal-kicker">A new book for your shelf</p>
        <p className="reveal-by">Written by {byline(story)}</p>
        <button type="button" className="btn btn-primary btn-big" onClick={onRead} autoFocus>Let’s read together</button>
        <div className="reveal-more">
          <button type="button" className="btn-link" onClick={onShare}><Icon name="share" size={16} /> Save or share</button>
          <button type="button" className="btn-link" onClick={onHome}><Icon name="shelf" size={16} /> Our bookshelf</button>
        </div>
      </div>
    </main>
  );
}

export function Studio() {
  const [screen, setScreen] = useState<Screen>('home');
  const [story, setStory] = useState<Story | null>(null);
  const [draft, setDraft] = useState<Story | null>(null);
  const [shelf, setShelf] = useState<Story[]>([]);
  const [reading, setReading] = useState<Story | null>(null);
  const [shared, setShared] = useState(false);
  const [sharing, setSharing] = useState<Story | null>(null);
  const [notice, setNotice] = useState('');
  const [authors, setAuthors] = useState({ child: '', grownup: '' });

  useEffect(() => {
    const books = loadShelf();
    const d = loadDraft();
    setShelf(books);
    setDraft(d);
    const m = window.location.hash.match(/book=([\w-]+)/);
    track('session_started', { p: { ...deviceContext(), shelf: books.length, draft: !!d, viaSharedLink: !!m } });
    if (m) {
      const b = decodeBook(m[1]);
      if (b) { setReading(b); setShared(true); setScreen('read'); track('shared_link_opened', { b: b.id }); }
      else setNotice('That book link seems to be incomplete.');
    }
    return watchSession();
  }, []);

  useEffect(() => { window.scrollTo(0, 0); }, [screen]);

  const update = useCallback((s: Story) => {
    setStory(s);
    saveBookSnapshot(s);
    if (!saveDraft(s)) setNotice('This browser isn’t letting us save, so keep this page open until the book is finished.');
  }, []);

  function begin() {
    if (shelf.length > 0) track('second_book_started', { p: { booksOnShelf: shelf.length } });
    setScreen('authors');
  }

  function named(a: { child: string; grownup: string }) {
    setAuthors(a);
    track('authors_named', { p: { child: a.child.trim(), grownup: a.grownup.trim() } });
    setScreen('hero');
  }

  function start(hero: Hero) {
    const s = newStory(authors, Date.now(), hero);
    const { look } = s.hero;
    track('hero_built', { b: s.id, p: { name: s.hero.name, pronoun: s.hero.pronoun, skin: look.skin, hair: look.hair, hairColor: look.hairColor, coat: look.coat, glasses: look.glasses, usedMaya: s.hero.name === 'Maya' } });
    update(s);
    setDraft(s);
    setScreen('make');
  }

  function finish(s: Story) {
    track('book_completed', { b: s.id, p: { minutes: Math.round(((s.finishedAt ?? Date.now()) - s.createdAt) / 6000) / 10, title: s.picks.title?.text ?? '' } });
    if (shelveBook(s)) track('book_saved', { b: s.id, p: { where: 'shelf' } });
    clearDraft();
    setDraft(null);
    setShelf(loadShelf());
    setStory(s);
    setScreen('reveal');
  }

  function home() {
    if (window.location.hash) history.replaceState(null, '', window.location.pathname);
    setDraft(loadDraft());
    setShelf(loadShelf());
    setShared(false);
    setScreen('home');
  }

  function read(s: Story) { setReading(s); setScreen('read'); }

  const lastAuthors = story ? authorNames(story) : shelf[0] ? shelf[0].authors : draft ? draft.authors : { child: '', grownup: '' };
  const prefill = { child: lastAuthors.child === 'Little author' ? '' : lastAuthors.child, grownup: lastAuthors.grownup === 'Grown-up' ? '' : lastAuthors.grownup };

  /** Start from the hero this child made last time, so a second book feels like theirs straight away. */
  function lastHero(child: string): Hero {
    const name = child.trim() || 'Maya';
    const prev = [story, draft, ...shelf].find((b) => b && b.hero && b.hero.name === name)?.hero;
    if (prev) return prev;
    return { name, pronoun: 'she', look: MAYA_LOOK };
  }

  return (
    <>
      {screen === 'home' && <Home draft={draft} shelf={shelf} onMake={begin} onContinue={() => { if (draft) { setStory(draft); setScreen('make'); } }} onRead={read} />}
      {screen === 'authors' && <Authors initial={prefill} onStart={named} onBack={home} />}
      {screen === 'hero' && <HeroBuilder childName={authors.child} initial={lastHero(authors.child)} onDone={start} onBack={() => setScreen('authors')} />}
      {screen === 'make' && story && <Make story={story} onChange={update} onFinish={finish} onHome={home} />}
      {screen === 'reveal' && story && <Reveal story={story} onRead={() => read(story)} onShare={() => { setSharing(story); track('share_opened', { b: story.id, p: { from: 'reveal' } }); }} onHome={home} />}
      {screen === 'read' && reading && (
        <Reader
          story={reading}
          shared={shared}
          onClose={home}
          onAgain={() => { home(); begin(); }}
          onShare={() => { setSharing(reading); track('share_opened', { b: reading.id, p: { from: 'reader' } }); }}
          onKeep={() => { if (shelveBook(reading)) { track('shared_book_kept', { b: reading.id }); setShelf(loadShelf()); setNotice('Added to your bookshelf.'); } }}
        />
      )}
      {sharing && <ShareSheet story={sharing} onClose={() => setSharing(null)} />}
      {notice && <div className="toast" role="status" onClick={() => setNotice('')}>{notice}</div>}
    </>
  );
}
