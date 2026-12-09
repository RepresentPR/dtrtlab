// DTRT Clips community API: signed uploads, dev auto-publish, review queue, reports, limits. Local mock storage only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { webcrypto as crypto } from 'node:crypto';
import { handleClipsApi, thumbOf, LIMITS } from '../cloudflare/clips-api.mjs';
import { localEnv } from '../tools/clips-local.mjs';

const ORIGIN = 'http://clips.test';
async function account() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const j = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const publicJwk = { kty: 'EC', crv: 'P-256', x: j.x, y: j.y };
  return { publicJwk, thumb: await thumbOf(publicJwk), key: pair.privateKey };
}
async function sign(a, text) {
  const s = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, a.key, new TextEncoder().encode(text));
  return Buffer.from(s).toString('base64');
}
const mp4 = (n = 4096, seed = 1) => { const b = new Uint8Array(n); b.set([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32], 0); b[100] = seed; b[101] = Math.floor(Math.random() * 255); return b; };
const jpg = () => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(300).fill(7)]);
async function uploadReq(a, { video = mp4(), terms = true, title = 'Mi clip', ts = Date.now(), badSig = false, poster = jpg() } = {}) {
  const digest = Buffer.from(await crypto.subtle.digest('SHA-256', video)).toString('hex');
  const signature = badSig ? 'AAAA' : await sign(a, `upload\n${a.thumb}\n${digest}\n${video.length}\n${ts}`);
  const fd = new FormData();
  fd.append('meta', JSON.stringify({ publicJwk: a.publicJwk, name: 'Tester', title, credit: '@tester', terms, ts, signature }));
  fd.append('file', new Blob([video]), 'clip'); fd.append('poster', new Blob([poster]), 'p.jpg');
  const req = new Request(ORIGIN + '/api/clips/upload', { method: 'POST', body: fd, headers: { origin: ORIGIN } });
  const buf = new Uint8Array(await req.arrayBuffer());
  return new Request(ORIGIN + '/api/clips/upload', { method: 'POST', body: buf, headers: { origin: ORIGIN, 'content-type': req.headers.get('content-type'), 'content-length': String(buf.length) } });
}
const post = (p, body, ip = '1.1.1.1') => new Request(ORIGIN + p, { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify(body) });
async function admin(a, action, extra = {}) {
  const ts = Date.now(), id = extra.id || '';
  const signature = await sign(a, `admin\n${action}${extra.decision ? ':' + extra.decision : ''}\n${id}\n${ts}`);
  return { publicJwk: a.publicJwk, ts, signature, ...extra };
}
async function setup(extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clips-test-'));
  const dev = await account(), mod = await account(), user = await account();
  const env = localEnv(dir, { CLIPS_DEV_THUMBS: dev.thumb, CLIPS_ADMIN_THUMBS: mod.thumb, ...extra });
  return { env, dev, mod, user, dir };
}
const call = async (req, env) => { const r = await handleClipsApi(req, env); return { r, j: r.headers.get('content-type').includes('json') ? await r.json() : null }; };

test('API stays off (and the static feed is unaffected) when uploads are disabled', async () => {
  const { env } = await setup({ CLIPS_UPLOADS_ENABLED: '0' });
  const { r, j } = await call(new Request(ORIGIN + '/api/clips/approved'), env);
  assert.equal(r.status, 503); assert.equal(j.ok, false);
  const s = await call(new Request(ORIGIN + '/api/clips/status'), env);
  assert.equal(s.j.uploads, false);
  assert.equal(await handleClipsApi(new Request(ORIGIN + '/dtrt-clips/'), env), null);
});

test('regular upload goes to pending and is not public; dev upload publishes at once', async () => {
  const { env, dev, user } = await setup();
  const u = await call(await uploadReq(user), env);
  assert.equal(u.r.status, 200); assert.equal(u.j.status, 'pending'); assert.equal(u.j.role, 'user');
  assert.equal((await call(new Request(ORIGIN + '/api/clips/approved'), env)).j.clips.length, 0);
  assert.equal((await call(new Request(ORIGIN + `/api/clips/media/${u.j.id}`), env)).r.status, 404);
  const d = await call(await uploadReq(dev), env);
  assert.equal(d.j.status, 'approved'); assert.equal(d.j.role, 'dev');
  const pub = await call(new Request(ORIGIN + '/api/clips/approved'), env);
  assert.deepEqual(pub.j.clips.map((c) => c.id), [d.j.id]);
  const m = await handleClipsApi(new Request(ORIGIN + `/api/clips/media/${d.j.id}`, { headers: { range: 'bytes=0-9' } }), env);
  assert.equal(m.status, 206); assert.equal(m.headers.get('content-range'), 'bytes 0-9/4096');
});

test('limits: terms, type, size, signature, duplicates, daily cap', async () => {
  const { env, user } = await setup();
  assert.equal((await call(await uploadReq(user, { terms: false }), env)).r.status, 400);
  assert.equal((await call(await uploadReq(user, { video: new Uint8Array(4096).fill(3) }), env)).r.status, 415);
  assert.equal((await call(await uploadReq(user, { poster: new Uint8Array(400).fill(1) }), env)).r.status, 415);
  assert.equal((await call(await uploadReq(user, { badSig: true }), env)).r.status, 401);
  assert.equal((await call(await uploadReq(user, { ts: Date.now() - 3600e3 }), env)).r.status, 401);
  const big = mp4(LIMITS.maxVideoBytes + 10);
  assert.equal((await call(await uploadReq(user, { video: big }), env)).r.status, 413);
  const v = mp4(4096, 9);
  assert.equal((await call(await uploadReq(user, { video: v }), env)).r.status, 200);
  assert.equal((await call(await uploadReq(user, { video: v }), env)).r.status, 409);
  for (let i = 0; i < LIMITS.perAccountPerDay - 1; i++) assert.equal((await call(await uploadReq(user, { video: mp4(4096, 20 + i) }), env)).r.status, 200);
  assert.equal((await call(await uploadReq(user, { video: mp4(4096, 99) }), env)).r.status, 429);
});

test('review queue: only reviewers; approve publishes, reject stays hidden', async () => {
  const { env, mod, user } = await setup();
  const a = (await call(await uploadReq(user, { video: mp4(4096, 31) }), env)).j.id;
  const b = (await call(await uploadReq(user, { video: mp4(4096, 32) }), env)).j.id;
  const forbid = await call(post('/api/clips/admin/list', await admin(user, 'list')), env);
  assert.equal(forbid.r.status, 403);
  const forged = await admin(mod, 'list'); forged.publicJwk = user.publicJwk;
  assert.equal((await call(post('/api/clips/admin/list', forged), env)).r.status, 401);
  const list = await call(post('/api/clips/admin/list', await admin(mod, 'list')), env);
  assert.deepEqual(list.j.queue.map((c) => c.id).sort(), [a, b].sort());
  const media = await handleClipsApi(post('/api/clips/admin/media', await admin(mod, 'media', { id: a })), env);
  assert.equal(media.status, 200);
  assert.equal((await call(post('/api/clips/admin/decide', await admin(mod, 'decide', { id: a, decision: 'approve' })), env)).j.status, 'approved');
  assert.equal((await call(post('/api/clips/admin/decide', await admin(mod, 'decide', { id: b, decision: 'reject', reason: 'Not safe' })), env)).j.status, 'rejected');
  assert.deepEqual((await call(new Request(ORIGIN + '/api/clips/approved'), env)).j.clips.map((c) => c.id), [a]);
  assert.equal((await call(new Request(ORIGIN + `/api/clips/media/${b}`), env)).r.status, 404);
});

test('reports: child hides at once; 3 different reporters hide; one reporter counts once; queue shows it again', async () => {
  const { env, dev, mod } = await setup();
  const id = (await call(await uploadReq(dev, { video: mp4(4096, 41) }), env)).j.id;
  assert.equal((await call(post('/api/clips/report', { id, reason: 'bad' }), env)).r.status, 400);
  await call(post('/api/clips/report', { id, reason: 'spam' }, '9.9.9.1'), env);
  await call(post('/api/clips/report', { id, reason: 'spam' }, '9.9.9.1'), env);
  assert.equal((await call(new Request(ORIGIN + '/api/clips/approved'), env)).j.clips.length, 1);
  await call(post('/api/clips/report', { id, reason: 'spam' }, '9.9.9.2'), env);
  await call(post('/api/clips/report', { id, reason: 'unsafe' }, '9.9.9.3'), env);
  assert.equal((await call(new Request(ORIGIN + '/api/clips/approved'), env)).j.clips.length, 0);
  const q = (await call(post('/api/clips/admin/list', await admin(mod, 'list')), env)).j.queue;
  assert.equal(q[0].status, 'flagged');
  const id2 = (await call(await uploadReq(dev, { video: mp4(4096, 42) }), env)).j.id;
  await call(post('/api/clips/report', { id: id2, reason: 'child' }, '8.8.8.8'), env);
  assert.equal((await call(new Request(ORIGIN + '/api/clips/approved'), env)).j.clips.length, 0);
  const off = await call(post('/api/clips/report', { id: 'vale-la-pena', reason: 'spam' }, '7.7.7.7'), env);
  assert.equal(off.j.ok, true);
});

test('POST needs same origin; no password or private key ever appears in stored data', async () => {
  const { env, user, dir } = await setup();
  const r = await handleClipsApi(new Request(ORIGIN + '/api/clips/report', { method: 'POST', body: '{}', headers: { origin: 'http://evil.test' } }), env);
  assert.equal(r.status, 403);
  await call(await uploadReq(user, { video: mp4(4096, 51) }), env);
  const rows = JSON.stringify(env._sqlite.prepare('SELECT * FROM clips').all());
  assert.ok(!/"d"\s*:|password|privateKey/i.test(rows));
});
