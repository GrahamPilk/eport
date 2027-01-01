# Personal site — 1-bit dither

Astro static site. Two colours only; greys are ordered (8×8 Bayer) dither patterns.
Mobile-first, because most visits come from NFC card taps.

## Quick start
```bash
npm install
npm run dev          # http://localhost:4321  (add ?intro to replay the intro)
npm run build        # → dist/
```

## Make it yours (10 minutes)
| What | Where |
|---|---|
| Name, role, tagline, email, links, domain | `src/site.config.mjs` |
| Blog posts | `src/content/blog/*.md` |
| Projects / case studies | `src/content/work/*.md` (`order` sets position) |
| Separate consulting name, logo and tagline (off) | `agency` in `src/site.config.mjs` (one place; blank means your own name) |
| Jobs and student work, on/off | `EXPERIENCE` in `src/site.config.mjs` |
| School, clubs and awards, on/off | `BACKGROUND` in `src/site.config.mjs` |
| Form questions | `src/intake-fields.mjs` |
| About page copy | `src/pages/about.astro` |
| Link preview image and phone icon | `node scripts/og.cjs` (re-run after changing your name or role) |
| Photos → 1-bit | `npm run dither -- me.jpg public/img/me.png 640` |

Post frontmatter:
```yaml
---
title: "My post"
description: "One line for lists, RSS and link previews"
date: 2026-11-24
tags: ["nfc"]
draft: false
---
```

## The intro
- Plays on the home page, **once per browser session**, ~1.5 s. Tap, click, scroll or any key skips it.
- Never plays with `prefers-reduced-motion`, without JS, or on deep links (blog posts open instantly).
- Page content is already rendered underneath, so first paint is not delayed; a CSS failsafe removes the overlay after 4.5 s even if JS dies.
- On phones the dither wave starts at the bottom edge (where the card meets the phone); on desktop from the centre.

## NFC cards
Write an NDEF **URI record** to each card: `https://grahampilkington.com/?c=01`, `?c=02`, …
The home page shows "Card 01 · thanks for tapping", and the form passes the number along. NTAG213 (144 bytes) is plenty.
Locking is permanent. Only lock a card (NFC Tools → "Lock tag") after the site is live and a tap opens it.

## Writing posts

### The editor: `grahampilkington.com/admin`
A private editor built into the publish server. One owner, no database.

- **Login:** password + 6-digit code from an authenticator app (2FA). 5 wrong tries per IP locks it for 15 min; codes can't be reused.
- **Write:** Markdown with a toolbar (Ctrl/Cmd+B, I, K), live preview using the site's own renderer, autosave to the device so a closed tab loses nothing.
- **Images:** button, paste or drag-drop. Metadata (GPS) is stripped; tick **1-bit** to dither them to match the site.
- **Publish / Save draft / Delete:** the site rebuilds in ~2 s and the status light goes solid when it's live. Drafts are saved but not public.
- With `GIT_SYNC=1` every save is committed and pushed to GitHub, so the repo stays the source of truth and you can roll back anything.
- Works on your phone (list → editor, sticky publish bar).

Set it up once on the VPS:
```bash
npm run admin:setup     # asks for a password, prints ADMIN_PASSWORD_HASH, ADMIN_TOTP_SECRET and tokens
```
Paste the output into `/etc/site-publisher.env`, add the setup key to your authenticator app, then `systemctl restart site-publisher`.

Try it locally: put the same lines in `.env`, run `npm run admin:dev`, open http://localhost:8787/admin.

### Other ways in
1. **git push:** add a `.md` file to `src/content/blog/` and push. The GitHub webhook makes the VPS pull and rebuild.
2. **API** (for scripts, Shortcuts, or Sentinel later):
   ```bash
   curl -X POST https://grahampilkington.com/api/posts \
     -H "Authorization: Bearer $PUBLISH_TOKEN" -H 'Content-Type: application/json' \
     -d '{"title":"Hello","description":"…","tags":["x"],"body":"Markdown here"}'
   SITE=https://grahampilkington.com PUBLISH_TOKEN=… scripts/publish.sh my-post.md   # raw Markdown file
   ```
   Also `GET /api/posts`, `GET|DELETE /api/posts/:slug`, `POST /api/rebuild`, `GET /api/health`. Add `?wait=1` to block until live.

Builds land in `/srv/site/<timestamp>` and `/srv/site/current` is swapped atomically: the live site never serves a half-built folder, and the last 3 builds are kept (`ln -sfn /srv/site/<old> /srv/site/current` to roll back).

## The project form
`/start` posts to `/api/intake` on the publish server. Each request is saved to `/var/lib/site-publisher/intake` (only the `site` user can read it), then emailed. If the email fails it's retried every 5 minutes. Questions live in `src/intake-fields.mjs`; the page and the server check both read that file. Test with `npm test`.

## Deploy
Follow [docs/launch.md](docs/launch.md). The server also runs other sites, so **never copy anything over `/etc/caddy/Caddyfile`**. `deploy/install.sh` adds one import line, checks the other sites before and after, and undoes itself if anything changes.

**Anything merged to `main` goes live within about 5 minutes** (`AUTO_PULL=1` in `/etc/site-publisher.env`). Changes to `deploy/` need the script run again.

## Design rules (keep it from looking generic)
- Only `--ink` and `--paper`. No opacity, no shadows except hard 1-bit offsets, no gradients except dither masks (`.d25 .d50 .d75`).
- Motion is stepped (`steps()`), never eased fades. Hover = hard invert.
- Pixel font (Silkscreen) only for labels/metadata at small sizes; everything you read is Atkinson Hyperlegible.
- 8px spacing grid, one measure for prose (66ch).
