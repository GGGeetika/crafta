# Crafta — The Story Studio (V2)

**A classic children’s book that you make together.** Little books. Big memories.

A child and a grown-up sit side by side with one device and make a six-page picture book, taking turns. **The child is the hero**: before page one, they draw themself into the book. The illustrated world is the interface: you tap the bakery and your hero walks there; pick “a big gust of wind” and the trees bend and the kite flies off. After every round a new page drops into the growing book. At the end the cover is revealed, then the app gets out of the way so you can read your book together.

No accounts, no server-side storage, no AI image generation. Works offline once loaded.

## Run it

Node 22.6+ (or 24) and npm.

```sh
npm install
npm run dev          # http://localhost:3000
npm test             # story engine: all 19,683 paths + branching, custom text, restore, sharing
npm run typecheck
npm run build && npm start
```

`/model-sheet` is an internal studio page: Maya’s poses and expressions, the cast, objects and the four backdrops on one sheet. Use it to review the art or brief an illustrator.

## The experience

| | |
|---|---|
| **Home / bookshelf** | Maple Street, the tagline, *Make a book together* (or *Continue our book*), and finished books shown as covers on a shelf. |
| **Authors** | A title page: “written by ___ and ___”. First names or nicknames only. |
| **Who’s the hero?** | The little author builds their hero from drawn parts: 5 hairstyles, 4 hair colours, 5 skin tones, 4 coats, glasses. A grown-up picks she, he or they. The hero takes the child’s name everywhere: the story, the titles, the cover. *Use Maya instead* is the fallback, and the next book starts from the hero the child made last time. No photos. |
| **Six rounds** | Each round is a turn for the little author (crayon), the grown-up (pen), or both together, shown with an icon, a coloured band and the author’s name, so colour is never the only cue. |
| **Growing book** | After each round the new page flies into the “Our book” strip, and the page text appears in book type for the grown-up to read aloud. Tap any finished page to revisit it. |
| **Cover reveal** | A cloth-bound cover with the title, both names, and an illustration built from the story’s own characters and object. Primary action: *Let’s read together.* |
| **Reader** | Full screen, no app chrome. Spreads in landscape, single pages in portrait. Swipe, tap or use the arrow keys. Three text sizes. Ends with *The End*, an authorship page, and *Make another adventure*. |
| **Save & share** | Behind a press-and-hold grown-up gate: a private reading link, the whole book as one self-contained HTML file, and the cover as a PNG. Uses the native share sheet where the device supports it. |

### The six rounds

1. **Where shall we go?** (The hero is called Maya below; in a real book it’s the child.) Child taps Little Crumb, the park or the station in the picture.
2. **A little discovery.** Child taps one of three objects at that place. Grown-up decides what makes it special: a note / very old / does something surprising / *write your own*.
3. **Something unexpected.** Grown-up picks the twist: wind / a cheeky animal / rain. Child picks Maya’s reaction, which sets her trait (quick / cheerful / clever). The last page comes back to that trait.
4. **A new friend.** Child taps Grandpa Otis, Juniper or Biscuit the dog. Grown-up says what they need: lost / lonely / *the object is theirs* / *write your own*.
5. **What shall we do?** Together. There are three solutions for each need, and they depend on the object and the place.
6. **Until next time.** Together. Pick an ending and a title (three suggestions built from the story, or your own).

Every choice changes the text and the picture. The test suite checks that no two options at any step lead to the same book.

## Architecture

```
lib/story/hero.ts      Hero model (name, she/he/they, look) and heroize(): fills name/pronoun/coat tokens in all text
lib/story/content.ts   Story bible: places, objects, twists, cast, needs, plans, endings, all prose fragments
lib/story/engine.ts    Story state, step order + whose turn, options, validation, prose assembly, titles,
                       restore() (replays saved choices through the rules), share-link encode/decode
lib/story/compose.ts   Pure scene composition: story state → positioned, layered actors on a 1000×700 stage.
                       Feeds the live canvas, every book page and the cover, so they always match.
lib/persist.ts         localStorage: autosaved draft + bookshelf (always validated through restore())
lib/analytics.ts       Anonymous event names only → /api/events (server log). No names, choices or text.

components/art/        The illustration system (hand-authored SVG)
  defs.tsx               shared pen-wobble + paper-tooth filters; Shape/Limb/Ink primitives
  palette.ts             the one limited palette
  Maya.tsx               the hero template (Maya is the default look): 14 poses × 8 expressions,
                         parametrised by skin, hairstyle, hair colour, coat and glasses
  cast.tsx               Otis, Juniper, Biscuit, Mrs. Penny, cat, squirrel, pigeon
  objects.tsx            9 discovery objects (+ note/old/curious looks), thought bubbles, rain, wind, props
  scenery.tsx            trees, lamp, bench, houses, Little Crumb, train, pond…
  backdrops.tsx          Maple Street, bakery, park, station (day/dusk, clear/wind/rain)
  Stage.tsx              layered renderer: static backdrop + one SVG layer per actor + forgiving hit areas
components/studio/     Home, Authors, Make (canvas + turn panel + book strip), Cover, Reader, ShareSheet, exporter
```

**Art approach.** Every asset is hand-authored SVG in the same world units. One shared filter turns the geometry into a steady pen line with a little paper tooth. Washes sit slightly off-register, the way they do in printed books. A larger, looser filter blooms the edges of skies and hills. Characters are reusable components with poses and expressions, so the hero looks the same on every page. Scenes are layered (backdrop → actors → weather), and actors move by animating their layer, so the heavy backdrop never repaints.

**Reliability.** Stories are deterministic templates filled with the authors’ choices, so there is no network dependency and no waiting. A typed custom answer is cleaned (markup stripped, length capped) and woven into sentence frames that work with any wording. Progress autosaves after every choice. Reload and you’ll see *Continue our book*.

**Privacy (testing version).** For early testing with families who know what is saved, Crafta saves every book (names, hero, choices and typed answers), every interaction, and grown-up feedback to the Studio database (see *Studio* below). Each device also keeps its own copy in local storage. A private link carries the whole book inside the URL *fragment* (`#book=…`), so recipients need no account. Set `CRAFTA_SAVE=off` in Vercel to stop saving before any wider launch.

## Studio (testing insights)

`/studio` is a private, password-protected page for the Crafta team. It shows:

- **Headline numbers:** families, books started and finished, second books, returning families, minutes to finish, the product-market-fit score ("very disappointed" share; 40%+ is the usual signal of fit), how often children tap the picture rather than the list, and sharing.
- **Funnel and drop-off:** how many books reach each page, get read and get shared, and where unfinished books stopped.
- **What families invent:** every typed answer and custom title, plus grown-ups' comments.
- **Choice popularity:** for every step (place, object, twist, friend, ending…), plus heroes, devices and "Change" taps.
- **Every book:** open any book to read it exactly as the family made it, with a step-by-step timeline of how they made it (each choice, how long it took, picture or list).

**What is saved (testing version, with testers' knowledge):** complete books (authors' names, the hero, every choice and typed answer), every interaction, and the grown-up's feedback. The app says so on its home page and title page. `lib/analytics.ts` sends events and `/api/books` receives book snapshots; `lib/store.ts` stores them; `lib/studioStats.ts` computes the numbers (tested in `tests/studio.test.ts`).

**Setup (once):**

1. **Database.** In the Vercel project, open **Storage** → **Create** (or Browse Marketplace) → **Upstash** → **Upstash for Redis** → free plan → connect it to the `crafta` project. This adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` automatically.
2. **Password.** In **Settings → Environment Variables**, add `STUDIO_PASSWORD` with a password of your choice.
3. **Redeploy** (Deployments → latest → Redeploy) so the new settings take effect, then open `/studio`. Any username works with that password.

Until the database is connected, the Studio shows a warning and nothing is saved permanently. To stop saving (for example before a wider launch), add `CRAFTA_SAVE=off`.

## Deploy: publish.craftabooks.com

Crafta is a web app hosted on Vercel at **https://publish.craftabooks.com**. `craftabooks.com` itself (and `www`) stays with the Shopify store. `main` is the live app; every merge to `main` deploys it. Work in progress goes on branches, and Vercel builds a private preview link for each one (behind your Vercel login) to check before merging. V1 stays in `main`'s history at commit `d92ae8d` (optionally tag it `v1` on GitHub under Releases).

1. **Vercel project.** The repo is already connected to the Vercel project `crafta` (production branch `main`, detected Next.js settings, no environment variables). To set it up from scratch: import `GGGeetika/crafta` at https://vercel.com/new with those settings.
2. **Add the domain in Vercel.** In the project's **Domains** page, add `publish.craftabooks.com`. Vercel shows the CNAME record it needs.
3. **Add the DNS record in Shopify** (craftabooks.com's DNS is managed there). Go to Settings → Domains → craftabooks.com → Domain settings → Edit DNS settings → Add custom record: type **CNAME**, name **`publish`**, value as shown by Vercel. Leave all existing records alone; the shop keeps working.

The site's link preview (`app/opengraph-image.png`, served via `metadataBase` in `app/layout.tsx`) is rendered from the real Maple Street artwork. If the app moves to another address, update `metadataBase` and the address on the card. Shared book links carry the book after the `#`, which link previewers never see, so they always show this generic card and never a child's name or story.

The build uses `next build --webpack` because the cloud sandbox this was developed in restricts Turbopack worker ports. It works the same on Vercel.

## Known limitations

- The art is hand-coded vector illustration in a classic picture-book idiom. It is consistent and original, but it is not a professional illustrator’s brushwork. The component boundaries (characters, poses, objects, backdrops) are designed so an illustrator’s artwork can replace them one piece at a time.
- One world (Maple Street) and three friends. The hero is built from a fixed set of drawn parts; there’s no free-form customization, and that’s intentional. Seated poses exist for the hero only.
- Story text uses the hero’s pronouns (she/he/they). Juniper and Mrs. Penny keep their own.
- Custom answers change the text but not the pictures; the picture falls back to the closest built-in choice.
- No voice input. Typed custom answers only.
- The shared link holds the whole book (around 300–400 characters), so it is long but works without a server.
