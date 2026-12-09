// DTRT Clips community API. Pure fetch handler: no Cloudflare-only imports, so the same
// code runs on a Worker (D1 + R2) and in the local mock (node:sqlite + files).
// Accounts reuse the site's key-vault pattern (js/cs2-account.mjs): the browser holds a P-256 key
// sealed by the visitor's password; the server only sees the public key and signatures.
// A password never reaches this code or any log.

export const LIMITS = {
  maxVideoBytes: 40 * 1024 * 1024,
  maxPosterBytes: 300 * 1024,
  maxTitle: 60,
  maxCredit: 40,
  perAccountPerDay: 3,
  perAccountPending: 5,
  globalPending: 60,
  reportAutoHide: 3,
  reportsPerIpPerHour: 10,
  sigWindowMs: 5 * 60 * 1000,
  termsVersion: '2026-12-09',
};
const REASONS = ['unsafe', 'spam', 'child', 'mine'];
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 _.-]{1,22}$/;
const ID_RE = /^[a-f0-9]{12}$/;
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('');
const sha256Hex = async (data) => hex(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? enc.encode(data) : data));
const json = (obj, status = 200, extra = {}) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...extra } });
const fail = (status, error) => json({ ok: false, error }, status);
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

export function thumbOf(jwk) {
  return sha256Hex(JSON.stringify({ crv: 'P-256', kty: 'EC', x: jwk.x, y: jwk.y })).then((h) => h.slice(0, 16));
}
function cleanJwk(jwk) {
  if (!jwk || typeof jwk !== 'object' || jwk.d || jwk.kty !== 'EC' || jwk.crv !== 'P-256' || !jwk.x || !jwk.y) throw new HttpError(400, 'Send only a P-256 public key.');
  if (String(jwk.x).length > 128 || String(jwk.y).length > 128) throw new HttpError(400, 'Bad public key.');
  return { kty: 'EC', crv: 'P-256', x: String(jwk.x), y: String(jwk.y) };
}
async function verify(jwk, message, signatureB64) {
  let sig;
  try { sig = Uint8Array.from(atob(String(signatureB64 || '')), (c) => c.charCodeAt(0)); } catch { throw new HttpError(401, 'Missing signature.'); }
  if (sig.length !== 64) throw new HttpError(401, 'Missing signature.');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, sig, enc.encode(message));
  if (!ok) throw new HttpError(401, 'That signature does not match the account.');
}
function freshTs(ts, now) {
  const t = Number(ts);
  if (!Number.isFinite(t) || Math.abs(now - t) > LIMITS.sigWindowMs) throw new HttpError(401, 'Clock is off. Reload and try again.');
  return t;
}
const list = (s) => new Set(String(s || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean));
export const roleOf = (env, thumb) => (list(env.CLIPS_DEV_THUMBS).has(thumb) ? 'dev' : list(env.CLIPS_ADMIN_THUMBS).has(thumb) ? 'admin' : 'user');
const sameOrigin = (request) => {
  const o = request.headers.get('origin');
  if (!o) return false;
  try { return new URL(o).host === new URL(request.url).host; } catch { return false; }
};
const uploadsOn = (env) => String(env.CLIPS_UPLOADS_ENABLED || '') === '1' && !!env.CLIPS_DB && !!env.CLIPS_MEDIA;
const isVideo = (b) => (b.length > 12 && String.fromCharCode(b[4], b[5], b[6], b[7]) === 'ftyp') || (b.length > 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3);
const isJpeg = (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
const q = (db, sql, ...a) => db.prepare(sql).bind(...a);
const cleanText = (v, max, label) => {
  const t = String(v ?? '').replace(/[\u0000-\u001F<>]/g, '').replace(/\s+/g, ' ').trim();
  if (!t || t.length > max) throw new HttpError(400, `${label}: 1 to ${max} characters.`);
  return t;
};

export async function handleClipsApi(request, env, now = Date.now()) {
  const url = new URL(request.url);
  const p = url.pathname.replace(/\/+$/, '');
  if (!p.startsWith('/api/clips')) return null;
  try {
    const sub = p.slice('/api/clips'.length) || '/';
    if (request.method === 'GET' && sub === '/status') return json({ ok: true, uploads: uploadsOn(env), limits: { maxMB: LIMITS.maxVideoBytes / 1048576, maxSeconds: 90 } });
    if (!uploadsOn(env)) return fail(503, 'Uploads are off.');
    const db = env.CLIPS_DB;
    if (request.method === 'GET' && sub === '/approved') {
      const r = await q(db, "SELECT id, title, credit, owner_name AS by, created_at AS at FROM clips WHERE status='approved' ORDER BY created_at DESC LIMIT 40").all();
      return json({ ok: true, mediaBase: env.CLIPS_MEDIA_BASE || '/api/clips/media', clips: r.results || [] }, 200, { 'cache-control': 'public, max-age=60' });
    }
    if (request.method === 'GET' && sub.startsWith('/media/')) return await serveMedia(request, env, sub.slice(7), false);
    if (request.method !== 'POST') return fail(405, 'Method not allowed.');
    if (!sameOrigin(request)) return fail(403, 'Same-origin requests only.');
    if (sub === '/upload') return await upload(request, env, now);
    if (sub === '/report') return await report(request, env, now);
    if (sub === '/admin/list') return await adminList(request, env, now);
    if (sub === '/admin/media') return await adminMedia(request, env, now);
    if (sub === '/admin/decide') return await adminDecide(request, env, now);
    return fail(404, 'Not found.');
  } catch (e) {
    if (e instanceof HttpError) return fail(e.status, e.message);
    return fail(500, 'Something went wrong.');
  }
}

async function serveMedia(request, env, tail, anyStatus) {
  const m = /^([a-f0-9]{12})(\.jpg)?$/.exec(tail);
  if (!m) return fail(404, 'Not found.');
  if (!anyStatus) {
    const row = await q(env.CLIPS_DB, "SELECT id FROM clips WHERE id=? AND status='approved'", m[1]).first();
    if (!row) return fail(404, 'Not found.');
  }
  const key = (m[2] ? 'poster/' : 'video/') + m[1];
  const head = await env.CLIPS_MEDIA.head(key);
  if (!head) return fail(404, 'Not found.');
  const size = head.size;
  const type = m[2] ? 'image/jpeg' : (head.httpMetadata && head.httpMetadata.contentType) || 'video/mp4';
  const base = { 'content-type': type, 'accept-ranges': 'bytes', 'x-content-type-options': 'nosniff', 'cache-control': anyStatus ? 'private, no-store' : 'public, max-age=3600' };
  const rng = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
  if (rng && (rng[1] || rng[2])) {
    let start = rng[1] ? Number(rng[1]) : Math.max(0, size - Number(rng[2]));
    let end = rng[1] && rng[2] ? Math.min(Number(rng[2]), size - 1) : size - 1;
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
    const obj = await env.CLIPS_MEDIA.get(key, { range: { offset: start, length: end - start + 1 } });
    return new Response(obj.body, { status: 206, headers: { ...base, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': String(end - start + 1) } });
  }
  const obj = await env.CLIPS_MEDIA.get(key);
  return new Response(obj.body, { status: 200, headers: { ...base, 'content-length': String(size) } });
}

async function upload(request, env, now) {
  const len = Number(request.headers.get('content-length') || 0);
  if (!len || len > LIMITS.maxVideoBytes + LIMITS.maxPosterBytes + 64 * 1024) throw new HttpError(413, 'Too big. 40 MB max.');
  const form = await request.formData();
  let meta;
  try { meta = JSON.parse(String(form.get('meta') || '')); } catch { throw new HttpError(400, 'Bad form.'); }
  const file = form.get('file'), poster = form.get('poster');
  if (!file || typeof file === 'string' || !poster || typeof poster === 'string') throw new HttpError(400, 'Add the video.');
  if (!meta.terms) throw new HttpError(400, 'Accept the terms.');
  if (file.size < 1024 || file.size > LIMITS.maxVideoBytes) throw new HttpError(413, 'Too big. 40 MB max.');
  if (poster.size < 100 || poster.size > LIMITS.maxPosterBytes) throw new HttpError(413, 'Cover image is too big.');
  const jwk = cleanJwk(meta.publicJwk);
  const thumb = await thumbOf(jwk);
  const name = String(meta.name || '').trim().replace(/\s+/g, ' ');
  if (!NAME_RE.test(name)) throw new HttpError(400, 'That display name is not allowed.');
  const title = cleanText(meta.title, LIMITS.maxTitle, 'Title');
  const credit = cleanText(meta.credit || name, LIMITS.maxCredit, 'Credit');
  const vb = new Uint8Array(await file.arrayBuffer());
  const pb = new Uint8Array(await poster.arrayBuffer());
  if (!isVideo(vb)) throw new HttpError(415, 'MP4, MOV or WebM only.');
  if (!isJpeg(pb)) throw new HttpError(415, 'Cover must be a JPEG.');
  const digest = await sha256Hex(vb);
  const ts = freshTs(meta.ts, now);
  await verify(jwk, `upload\n${thumb}\n${digest}\n${vb.length}\n${ts}`, meta.signature);
  const role = roleOf(env, thumb);
  const db = env.CLIPS_DB;
  if (role === 'user') {
    const day = await q(db, 'SELECT COUNT(*) AS n FROM clips WHERE owner_thumb=? AND created_at>?', thumb, now - 86400000).first();
    if ((day && day.n) >= LIMITS.perAccountPerDay) throw new HttpError(429, 'Daily limit reached. Try tomorrow.');
    const pend = await q(db, "SELECT COUNT(*) AS n FROM clips WHERE owner_thumb=? AND status IN ('pending','flagged')", thumb).first();
    if ((pend && pend.n) >= LIMITS.perAccountPending) throw new HttpError(429, 'Too many clips waiting for review.');
    const all = await q(db, "SELECT COUNT(*) AS n FROM clips WHERE status='pending'").first();
    if ((all && all.n) >= LIMITS.globalPending) throw new HttpError(503, 'The review queue is full. Try later.');
  }
  const dupe = await q(db, 'SELECT id FROM clips WHERE sha256=?', digest).first();
  if (dupe) throw new HttpError(409, 'That video was already sent.');
  const id = hex(crypto.getRandomValues(new Uint8Array(6)));
  const status = role === 'dev' ? 'approved' : 'pending';
  await env.CLIPS_MEDIA.put('video/' + id, vb, { httpMetadata: { contentType: vb[0] === 0x1a ? 'video/webm' : 'video/mp4' } });
  await env.CLIPS_MEDIA.put('poster/' + id, pb, { httpMetadata: { contentType: 'image/jpeg' } });
  await q(db, 'INSERT INTO clips (id,status,title,credit,owner_thumb,owner_name,size,mime,sha256,terms_version,created_at,reviewed_at,reviewed_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
    id, status, title, credit, thumb, name, vb.length, vb[0] === 0x1a ? 'video/webm' : 'video/mp4', digest, LIMITS.termsVersion, now, status === 'approved' ? now : null, status === 'approved' ? 'dev:' + thumb : null).run();
  return json({ ok: true, id, status, role });
}

async function report(request, env, now) {
  let b; try { b = await request.json(); } catch { throw new HttpError(400, 'Bad request.'); }
  const id = String(b.id || ''), reason = String(b.reason || '');
  if (!/^[a-z0-9-]{3,40}$/.test(id) || !REASONS.includes(reason)) throw new HttpError(400, 'Bad report.');
  const ip = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || 'local';
  const iph = (await sha256Hex((env.CLIPS_IP_SALT || 'dev-salt') + '|' + ip)).slice(0, 24);
  const db = env.CLIPS_DB;
  const recent = await q(db, 'SELECT COUNT(*) AS n FROM reports WHERE ip_hash=? AND at>?', iph, now - 3600000).first();
  if ((recent && recent.n) >= LIMITS.reportsPerIpPerHour) throw new HttpError(429, 'Too many reports.');
  await q(db, 'INSERT OR IGNORE INTO reports (clip_id,reason,ip_hash,at) VALUES (?,?,?,?)', id, reason, iph, now).run();
  if (ID_RE.test(id)) {
    const n = await q(db, 'SELECT COUNT(*) AS n FROM reports WHERE clip_id=?', id).first();
    const count = (n && n.n) || 0;
    await q(db, 'UPDATE clips SET report_count=? WHERE id=?', count, id).run();
    // Hide at once for "child"; otherwise after 3 different reporters. A person re-approves in the queue.
    if (reason === 'child' || count >= LIMITS.reportAutoHide) await q(db, "UPDATE clips SET status='flagged' WHERE id=? AND status='approved'", id).run();
  }
  return json({ ok: true });
}

async function adminAuth(request, env, now, action) {
  let b; try { b = await request.json(); } catch { throw new HttpError(400, 'Bad request.'); }
  const jwk = cleanJwk(b.publicJwk);
  const thumb = await thumbOf(jwk);
  const ts = freshTs(b.ts, now);
  const id = String(b.id || '');
  await verify(jwk, `admin\n${action}${b.decision ? ':' + b.decision : ''}\n${id}\n${ts}`, b.signature);
  const role = roleOf(env, thumb);
  if (role === 'user') throw new HttpError(403, 'Reviewers only.');
  return { b, thumb, role };
}
async function adminList(request, env, now) {
  await adminAuth(request, env, now, 'list');
  const db = env.CLIPS_DB;
  const r = await q(db, "SELECT id,status,title,credit,owner_name,owner_thumb,size,created_at,report_count FROM clips WHERE status IN ('pending','flagged') ORDER BY created_at ASC LIMIT 100").all();
  const off = await q(db, "SELECT clip_id, COUNT(*) AS n, MAX(reason) AS reason FROM reports WHERE clip_id NOT GLOB '[a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9][a-f0-9]' GROUP BY clip_id ORDER BY n DESC LIMIT 20").all();
  return json({ ok: true, queue: r.results || [], officialReports: off.results || [] });
}
async function adminMedia(request, env, now) {
  const { b } = await adminAuth(request, env, now, 'media');
  const id = String(b.id || '');
  if (!ID_RE.test(id) && !/^[a-f0-9]{12}\.jpg$/.test(id)) throw new HttpError(400, 'Bad id.');
  return await serveMedia(new Request(request.url, { headers: request.headers }), env, id, true);
}
async function adminDecide(request, env, now) {
  const { b, thumb } = await adminAuth(request, env, now, 'decide');
  const id = String(b.id || '');
  if (!ID_RE.test(id)) throw new HttpError(400, 'Bad id.');
  const d = String(b.decision || '');
  if (d !== 'approve' && d !== 'reject') throw new HttpError(400, 'Approve or reject.');
  const reason = d === 'reject' ? String(b.reason || 'Rejected').slice(0, 120).replace(/[\u0000-\u001F<>]/g, '') : null;
  const r = await q(env.CLIPS_DB, 'UPDATE clips SET status=?, reviewed_at=?, reviewed_by=?, reject_reason=? WHERE id=? AND status IN (\'pending\',\'flagged\')',
    d === 'approve' ? 'approved' : 'rejected', now, thumb, reason, id).run();
  if (!r.meta || !r.meta.changes) throw new HttpError(404, 'Not waiting for review.');
  if (d === 'approve') await q(env.CLIPS_DB, 'DELETE FROM reports WHERE clip_id=?', id).run();
  return json({ ok: true, id, status: d === 'approve' ? 'approved' : 'rejected' });
}
