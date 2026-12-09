# DTRT Clips community uploads (optional, off by default)

The static feed at `/dtrt-clips/` works with no Functions. Uploads, the review queue and the report button need this API.
Nothing here is deployed by the Pages workflow, and no Cloudflare resource exists yet. Ian approves creating them first.

## How it is wired
- `cloudflare/clips-api.mjs` is one fetch handler (`/api/clips/*`). `cloudflare/clips-worker/index.mjs` wraps it as a **separate Worker routed only at `dtrtlab.com/api/clips/*`**. The Pages site, `_worker.js` and `_routes.json` are not touched; static pages never invoke it. (`_routes.json` already lists `/api/*`, so nothing new is needed there.)
- Local mock for preview and tests: `node tools/clips-dev-server.mjs` (node:sqlite + files, same SQL as D1). `DTRT_CLIPS_UPLOADS=0` simulates "Functions off".
- The pages ship with `data-api="off"` (upload form disabled, report button goes to Contact, no API fetch). Flip those to `"on"` in `dtrt-clips/**/*.html` only when the Worker is live.

## Resources a live version needs
1. One Worker `dtrt-clips-api` with a route `dtrtlab.com/api/clips/*` (zone dtrtlab.com).
2. One D1 database `dtrt-clips` (schema in `cloudflare/clips-schema.sql`), binding `CLIPS_DB`.
3. One R2 bucket `dtrt-clips-media` (private), binding `CLIPS_MEDIA`.
4. Variables: `CLIPS_UPLOADS_ENABLED=1`, `CLIPS_DEV_THUMBS` and `CLIPS_ADMIN_THUMBS` (comma lists of public account ids, not secrets). Secret: `CLIPS_IP_SALT` (random string, set in the dashboard, never in git).
5. Optional later: Turnstile (free) on the upload form; a public R2 domain for approved videos (`CLIPS_MEDIA_BASE`) so playback skips the Worker.

## Limits and costs (checked against Cloudflare docs on 2026-12-09; confirm in the dashboard before enabling)
- Workers Free: 100,000 requests/day, 10 ms CPU per request. Each feed view costs 1 request (the approved list) and each video play costs a few (range requests) while media goes through the Worker.
- D1 Free: 5 million rows read/day, 100,000 rows written/day, 5 GB total, 10 databases. This app uses a few rows per action.
- R2 Free: 10 GB-month storage, 1 million Class A and 10 million Class B operations/month, no egress fees. After that: $0.015/GB-month (rising to $0.0185 for new subscriptions from 2027-01-01), $4.50 per million writes, $0.36 per million reads. R2 may ask for a payment method on file even on the free tier, which is Ian's call.
- Upload cap is 40 MB per clip (Workers accept up to 100 MB bodies on Free/Pro), so 10 GB holds roughly 250 full-size clips.
- Per account: 3 uploads/day, 5 waiting at once; 60 waiting site-wide; 10 reports/hour per visitor.

## Accounts and Ian's dev account (no passwords in chat or the repo)
Accounts reuse the site's existing key-vault pattern (`js/cs2-account.mjs`): the browser makes a P-256 key, seals it with the visitor's password in the browser (IndexedDB), and the server only ever receives the public key and signatures. There is no password database and no reset.
1. Ian opens `/dtrt-clips/upload/` on his own phone and creates an account with a password he chooses. The password stays on that phone.
2. The page shows his **account id** (16 characters, public). He sends only that id.
3. The id is added to `CLIPS_DEV_THUMBS` (and `CLIPS_ADMIN_THUMBS`) as a Worker variable. From then on, uploads signed by his key publish at once, and his key can approve or reject at `/dtrt-clips/review/`.
4. Reviewers: add more ids to `CLIPS_ADMIN_THUMBS`. Remove an id to revoke.
Limit: a lost password or lost phone means making a new account and swapping the id.

## Moderation rules built in
Pending until a reviewer approves; a reject keeps the file but never shows it. Any "child" report hides an approved clip at once, and 3 different reporters hide it too; it goes back to the queue for a person to decide. Video type is checked by file signature (MP4/MOV/WebM), the cover must be a JPEG, and duplicates are refused by hash. Length (90 s) is checked in the browser only; the 40 MB cap is enforced on the server.
