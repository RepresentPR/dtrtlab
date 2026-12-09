// Upload page. Account = the site's browser key vault (cs2-account.mjs): the password never leaves this device;
// the server gets the public key and a signature over the file hash.
import { createAccount, unlockAccount, storedAccount, currentAccount, lockAccount, signText } from '/js/cs2-account.mjs';

const $ = (id) => document.getElementById(id);
const T = document.querySelector('main').dataset;
const MAX = 40 * 1024 * 1024, MAXS = 90;
const okType = /^video\/(mp4|quicktime|webm)$/;
let file = null, poster = null, busy = false;

function say(el, text, err) { el.textContent = text || ''; el.classList.toggle('err', !!err); }
function refresh() {
  const acct = currentAccount();
  $('who').hidden = !acct; $('a-lock').hidden = !acct;
  $('acct-form').hidden = !!acct;
  if (acct) $('who-t').textContent = T.who + ': ' + acct.name + ' · ' + acct.thumb;
  $('f-send').disabled = busy || !(acct && file && poster && $('f-title').value.trim() && $('f-terms').checked);
}
async function init() {
  const s = await storedAccount();
  if (s) { $('a-name').value = s.name; $('a-name').readOnly = true; $('a-make').hidden = true; $('a-open').hidden = false; }
  if (T.api !== 'on') { say($('f-msg'), T.off, true); $('f-file').disabled = true; $('a-make').disabled = true; $('a-open').disabled = true; }
  refresh();
}
$('a-make').addEventListener('click', async () => {
  try {
    if ($('a-pass').value.length < 8) return say($('a-msg'), T.badpass, true);
    await createAccount($('a-name').value, $('a-pass').value); $('a-pass').value = ''; say($('a-msg'), T.created); refresh();
  } catch (e) { say($('a-msg'), e.message, true); }
});
$('a-open').addEventListener('click', async () => {
  try { await unlockAccount($('a-pass').value); $('a-pass').value = ''; say($('a-msg'), ''); refresh(); } catch (e) { say($('a-msg'), e.message, true); }
});
$('a-lock').addEventListener('click', () => { lockAccount(); location.reload(); });
['f-title', 'f-terms'].forEach((id) => $(id).addEventListener('input', refresh));

function grabPoster(v) {
  return new Promise((resolve) => {
    const c = document.createElement('canvas'); const w = 540, h = 960; c.width = w; c.height = h;
    const draw = () => {
      const x = c.getContext('2d'); x.fillStyle = '#16120C'; x.fillRect(0, 0, w, h);
      const r = Math.max(w / v.videoWidth, h / v.videoHeight), dw = v.videoWidth * r, dh = v.videoHeight * r;
      x.drawImage(v, (w - dw) / 2, (h - dh) / 2, dw, dh);
      let q = 0.82; const step = () => c.toBlob((b) => { if (b && b.size > 280 * 1024 && q > 0.4) { q -= 0.1; step(); } else resolve(b); }, 'image/jpeg', q); step();
    };
    v.addEventListener('seeked', draw, { once: true });
    v.currentTime = Math.min(1, (v.duration || 2) / 3);
  });
}
$('f-file').addEventListener('change', async (e) => {
  file = null; poster = null; $('f-prev').classList.remove('on'); say($('f-msg'), '');
  const f = e.target.files[0]; if (!f) return refresh();
  if (!okType.test(f.type)) { say($('f-msg'), T.badtype, true); return refresh(); }
  if (f.size > MAX) { say($('f-msg'), T.big, true); return refresh(); }
  const v = $('f-prev'); v.src = URL.createObjectURL(f);
  await new Promise((r) => { v.addEventListener('loadedmetadata', r, { once: true }); v.addEventListener('error', r, { once: true }); });
  if (!v.duration || v.duration > MAXS + 0.5) { say($('f-msg'), v.duration ? T.long : T.badtype, true); v.removeAttribute('src'); return refresh(); }
  poster = await grabPoster(v); file = f; v.classList.add('on'); refresh();
});
$('up-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const acct = currentAccount();
  if (!acct) return say($('f-msg'), T.needacct, true);
  if (!$('f-terms').checked) return say($('f-msg'), T.needterms, true);
  busy = true; refresh(); say($('f-msg'), T.sending);
  try {
    const buf = await file.arrayBuffer();
    const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map((x) => x.toString(16).padStart(2, '0')).join('');
    const ts = Date.now();
    const signature = await signText(`upload\n${acct.thumb}\n${digest}\n${buf.byteLength}\n${ts}`);
    const meta = { publicJwk: acct.publicJwk, name: acct.name, title: $('f-title').value, credit: acct.name, terms: true, ts, signature };
    const fd = new FormData(); fd.append('meta', JSON.stringify(meta)); fd.append('file', new Blob([buf], { type: file.type }), 'clip'); fd.append('poster', poster, 'poster.jpg');
    const r = await fetch('/api/clips/upload', { method: 'POST', body: fd });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || T.fail);
    say($('f-msg'), j.status === 'approved' ? T.doneDev : T.donePend);
    $('up-form').reset(); file = null; poster = null; $('f-prev').classList.remove('on');
  } catch (err) { say($('f-msg'), err.message || T.fail, true); }
  busy = false; refresh();
});
init();
