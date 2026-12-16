# michealachilihu.com

Personal website of Micheal Chibueze Achilihu. Plain HTML, CSS and JavaScript: no build step, nothing to install to edit it.
This file is never shown on the website (see `_redirects`).

## What lives where

| Path | What it is |
| --- | --- |
| `index.html` | The homepage |
| `assets/site.css`, `assets/site.js` | The homepage's styles and behaviour |
| `assets/config.js` | The three **public** keys (Supabase address, Supabase publishable key, Turnstile site key). Never put a secret key here |
| `inbox/`, `assets/inbox.*` | The private inbox at `/inbox/` |
| `assets/vendor/` | Supabase's sign-in library, stored here so the inbox never depends on another website |
| `privacy/`, `404.html` | Privacy notice and the "page not found" page |
| `connect/` | The link pages. **Do not change anything in this folder** |
| `mercy-seat-network` | Old page, kept on purpose. Visitors to that address are sent to `mercyseatnetwork.com/connect/` by `_redirects` |
| `_headers`, `_redirects` | Cloudflare rules: security headers, caching, redirects. Read by Cloudflare, never shown |
| `supabase/` | Database setup and the `send-message` function. Never shown on the website |
| `tests/` | Automated tests for the database rules and the `send-message` function |
| `backups/` | Local backups. Ignored by Git, never uploaded |

## Publishing a change

1. Edit the files and check them by opening `index.html` in a browser.
2. If you changed `site.css` or `site.js`, raise the number after `?v=` where `index.html` loads them (for example `site.css?v=21` becomes `site.css?v=22`), so visitors get the new file.
3. In GitHub Desktop (or a terminal in this folder: `git add -A`, `git commit -m "what changed"`, `git push`), commit and push.
4. Cloudflare Pages publishes the pushed version automatically within a minute or two. The live site then matches GitHub exactly.

## Editing the testimonials

Both are in `index.html`, under the Speaking section, and are live on the website:

* **Speaking testimonial (TACSFON):** search for `SPEAKING TESTIMONIAL` and replace the text inside `[ ]`. The comment there shows how to swap the placeholder for your photo.
* **Mentee carousel:** search for `MENTORING TESTIMONIALS` and replace the text inside `[ ]` on each card. Delete or copy whole cards to change how many there are; the numbering for screen readers updates itself.

Whatever is in these blocks is public as soon as you publish, so replace every `[ ]` first. Only publish words people have agreed, in writing, to have on your site.

## Contact form, database and inbox

How a message travels:

1. The visitor ticks Cloudflare's "Verify you are human" box.
2. The browser sends the message to the Supabase Edge Function `send-message`.
3. The function checks the human check with Cloudflare, checks every field, limits each sender to 3 messages in 10 minutes, saves the message, and (once Resend is set up) emails it to you.
4. If the server could not email it, the browser sends the email through Formspree instead, so no message is lost.
5. You read, mark and delete messages at `/inbox/`. Database rules allow only emails listed in `inbox_owners`.

Until `assets/config.js` is filled in, the form simply emails through Formspree, as it always has.

### One-time setup

1. **Supabase:** create a project. In SQL Editor, run `supabase/migrations/20261216120000_contact_messages.sql`.
2. In Authentication, Users, add yourself with an email and password. In Authentication, Sign In / Providers, turn **off** "Allow new users to sign up".
3. Back in SQL Editor run, with your own email in lower case:
   `insert into public.inbox_owners (email) values ('you@example.com') on conflict do nothing;`
4. **Cloudflare Turnstile:** add a widget for `michealachilihu.com` and `www.michealachilihu.com`. Keep the Site Key and the Secret Key.
5. **Edge Function:** in Supabase, Edge Functions, deploy a function named `send-message` with the two files in `supabase/functions/send-message/`. Turn **off** "Verify JWT" for it (the form uses only the public key).
6. In Edge Functions, Secrets, add `TURNSTILE_SECRET_KEY` and `RATE_LIMIT_SALT` (any long random text). See `supabase/.env.example` for the optional email settings.
7. Fill in `assets/config.js` with the Project URL, the **publishable** key and the Turnstile **Site** key, then publish.
8. Optional, recommended: with Resend set up and tested, delete the old Formspree form so the only way in is through the human check.

### Retention

`select public.tidy_old_messages();` deletes messages older than 24 months and clears spam-limit codes older than 30 days. Run it now and then, or schedule it in Supabase (Database, Cron).

### Backups

Supabase's free plan keeps no downloadable backups. Once a month, export the `messages` table (Table Editor, messages, Export to CSV) and keep it somewhere private.

## Tests

* Database rules: `node tests/db.test.mjs` (needs `npm i @electric-sql/pglite` once)
* `send-message` function: `deno test tests/send-message.test.ts`
