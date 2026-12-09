// Local mock of the Cloudflare bindings used by cloudflare/clips-api.mjs:
//   CLIPS_DB    ~ D1  (node:sqlite, same SQL)         CLIPS_MEDIA ~ R2 (plain files)
// Nothing here talks to Cloudflare. Data lives in DTRT_CLIPS_DATA (default: ./.clips-dev, gitignored).
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export function localEnv(dir, extra = {}) {
  fs.mkdirSync(path.join(dir, 'video'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'poster'), { recursive: true });
  const sqlite = new DatabaseSync(path.join(dir, 'clips.sqlite'));
  sqlite.exec(fs.readFileSync(new URL('../cloudflare/clips-schema.sql', import.meta.url), 'utf8'));
  const CLIPS_DB = {
    prepare(sql) {
      const st = sqlite.prepare(sql);
      return {
        bind(...a) {
          return {
            first: async () => st.get(...a) || null,
            all: async () => ({ results: st.all(...a).map((r) => ({ ...r })) }),
            run: async () => { const r = st.run(...a); return { meta: { changes: Number(r.changes) } }; },
          };
        },
      };
    },
  };
  const file = (key) => path.join(dir, key.replace(/[^a-z0-9/_-]/gi, ''));
  const CLIPS_MEDIA = {
    async put(key, body, opts) { fs.writeFileSync(file(key), body); fs.writeFileSync(file(key) + '.type', (opts && opts.httpMetadata && opts.httpMetadata.contentType) || ''); },
    async head(key) { try { const s = fs.statSync(file(key)); let t = ''; try { t = fs.readFileSync(file(key) + '.type', 'utf8'); } catch {} return { size: s.size, httpMetadata: { contentType: t } }; } catch { return null; } },
    async get(key, o) {
      const f = file(key); const size = fs.statSync(f).size;
      if (o && o.range) { const b = Buffer.alloc(o.range.length); const fd = fs.openSync(f, 'r'); fs.readSync(fd, b, 0, o.range.length, o.range.offset); fs.closeSync(fd); return { size, body: b }; }
      return { size, body: fs.readFileSync(f) };
    },
  };
  return { CLIPS_DB, CLIPS_MEDIA, CLIPS_UPLOADS_ENABLED: '1', CLIPS_IP_SALT: 'local-dev-salt', ...extra, _sqlite: sqlite };
}
