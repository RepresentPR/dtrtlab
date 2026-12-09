// Review queue. Only a signed request from a reviewer account (listed on the server by public id) is accepted.
import { unlockAccount, storedAccount, currentAccount, signText } from '/js/cs2-account.mjs';
const $ = (id) => document.getElementById(id);
function say(el, t, err) { el.textContent = t || ''; el.classList.toggle('err', !!err); }
async function call(path, action, extra) {
  const a = currentAccount(), ts = Date.now(), id = (extra && extra.id) || '';
  const signature = await signText(`admin\n${action}${extra && extra.decision ? ':' + extra.decision : ''}\n${id}\n${ts}`);
  return fetch('/api/clips/admin/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ publicJwk: a.publicJwk, ts, signature }, extra || {})) });
}
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
async function load() {
  const r = await call('list', 'list');
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { say($('rv-msg'), j.error || 'Not allowed.', true); return; }
  const ul = $('rv-list'); ul.textContent = '';
  $('rv-n').textContent = j.queue.length + ' waiting · en espera';
  j.queue.forEach((c) => {
    const li = el('li', 'rv-item'), v = document.createElement('video');
    v.setAttribute('playsinline', ''); v.controls = true; v.preload = 'none'; v.muted = true;
    const box = el('div');
    box.append(el('span', 'rv-badge' + (c.status === 'flagged' ? ' flag' : ''), c.status === 'flagged' ? 'Reported · ' + c.report_count : 'New'), el('h3', '', c.title),
      el('p', '', 'Credit: ' + c.credit), el('p', '', 'By ' + c.owner_name + ' · ' + c.owner_thumb), el('p', '', (c.size / 1048576).toFixed(1) + ' MB · ' + new Date(c.created_at).toLocaleString()));
    const acts = el('div', 'acts');
    const load = el('button', 'cf-ghost', 'Load preview'); load.type = 'button';
    load.addEventListener('click', async () => {
      load.disabled = true; const pr = await call('media', 'media', { id: c.id });
      if (!pr.ok) { load.textContent = 'Failed'; return; }
      v.src = URL.createObjectURL(await pr.blob()); load.remove();
    });
    const ok = el('button', 'cf-ghost ok', 'Approve · Aprobar'), no = el('button', 'cf-ghost no', 'Reject · Rechazar'); ok.type = no.type = 'button';
    const decide = async (decision) => {
      const reason = decision === 'reject' ? (prompt('Reason (short)?') || 'Rejected') : '';
      ok.disabled = no.disabled = true;
      const dr = await call('decide', 'decide', { id: c.id, decision, reason });
      if (dr.ok) li.remove(); else { say($('rv-msg'), (await dr.json().catch(() => ({}))).error || 'Failed', true); ok.disabled = no.disabled = false; }
    };
    ok.addEventListener('click', () => decide('approve')); no.addEventListener('click', () => decide('reject'));
    acts.append(load, ok, no); box.append(acts); li.append(v, box); ul.append(li);
  });
  if (j.officialReports && j.officialReports.length) {
    const li = el('li', 'rv-item'); const b = el('div'); b.append(el('h3', '', 'Reports on official clips'));
    j.officialReports.forEach((o) => b.append(el('p', '', o.clip_id + ' · ' + o.n + ' · ' + o.reason)));
    li.append(el('span'), b); ul.append(li);
  }
  $('rv-refresh').hidden = false;
}
$('a-open').addEventListener('click', async () => {
  try {
    const s = await storedAccount(); if (!s) return say($('a-msg'), 'No account on this browser. Create it on the upload page first.', true);
    await unlockAccount($('a-pass').value); $('a-pass').value = ''; $('acct-form').hidden = true; $('who').hidden = false; $('who-t').textContent = s.name + ' · ' + s.thumb; await load();
  } catch (e) { say($('a-msg'), e.message, true); }
});
$('rv-refresh').addEventListener('click', load);
