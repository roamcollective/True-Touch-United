# TrueTouch United website

A fast static website. All the words, photos, links, events and numbers live in plain files in `content/`
and are edited through a point-and-click dashboard at **/admin** (Sveltia CMS, free and open source).
The design (HTML/CSS) lives in `src/templates/` and does not need to be touched for day-to-day edits.

## For staff: how to update the site
1. Go to **https://www.truetouchunited.com/admin/** and choose **Sign In with GitHub**.
2. Pick a page (Home, About, Events, Gallery, Contact, Donate) or **Site settings**.
3. Open a section (click the little arrow), change the text or swap a photo, then press **Save**.
4. The site rebuilds itself and your change is live in about a minute.

Tips
- **Headings:** press Enter for a new line. Words in `[[double square brackets]]` show in the highlight color.
- **Bold:** put `**two stars**` around words in paragraphs that allow it.
- **Photos:** upload a JPG (ideally under 500 KB, about 1600 px wide). Big phone photos make the site slow.
- **Events:** Events page → "Events" list → *Add*. Tick **Already happened** to grey one out.
- **Home page countdown / featured event:** Home page → *Upcoming Event card* and *Countdown section*.
- **Fundraising meter:** Site settings → *Fundraising meter* → change **Raised so far**.
- Made a mistake? Everything is saved in GitHub history, so any change can be undone.

## How it is built
- `content/*.json` — the editable content (what the dashboard reads and writes)
- `src/templates/*.html` — the page designs with `{{placeholders}}`
- `scripts/build.mjs` — zero-dependency builder (`node scripts/build.mjs` writes the finished site to `public/`)
- `admin/` — the dashboard (`config.yml` defines every field editors see)
- `api/auth.js`, `api/callback.js` — the small login helper for the dashboard (needs `GITHUB_OAUTH_ID` and `GITHUB_OAUTH_SECRET`, see HANDOVER.md)
- `_original-static/` — the hand-written pages from before the dashboard, kept for reference. Safe to delete once the owner is happy.

Hosting: Vercel (build command `node scripts/build.mjs`, output directory `public`). Cost: $0 apart from the domain renewal.
