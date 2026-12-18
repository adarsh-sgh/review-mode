// Feedback API (fetch-style Request → Response) and CLI over a Neon `sql` client the caller passes in.

const SCHEMA = [
  `create table if not exists feedback (
    id serial primary key,
    created_at timestamptz not null default now(),
    site text not null,                 -- partitions one DB across sites, e.g. example.com
    page text not null,                 -- URL path, e.g. /projects/
    target text not null,               -- CSS selector of the clicked element
    snippet text,                       -- element text, helps when the selector drifts
    source text,                        -- component file:line (Astro dev only)
    viewport text,                      -- e.g. 1440x900
    reviewer text,
    note text not null check (btrim(note) <> ''),
    status text not null default 'open' check (status in ('open', 'done')),
    x real check (x between 0 and 1),   -- click point within target, as fractions
    y real check (y between 0 and 1)
  )`,
  `create index if not exists feedback_open_page on feedback (site, page) where status = 'open'`,
];

const ready = new WeakMap();
function ensureSchema(sql) {
  if (!ready.has(sql)) ready.set(sql, (async () => { for (const s of SCHEMA) await sql.query(s); })().catch((err) => (ready.delete(sql), Promise.reject(err))));
  return ready.get(sql);
}

const TEXT = ['page', 'target', 'snippet', 'source', 'viewport', 'reviewer', 'note'];
const frac = (v) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : null);

/** Serves GET ?page= (open comments) and POST (new comment), gated by the x-review-key header unless `open`. */
export function feedbackHandler({ sql, key, open = false, site }) {
  return async (request) => {
    if (!sql || !(key || open)) return new Response('review mode not configured', { status: 503 });
    if (!open && request.headers.get('x-review-key') !== key) return new Response('bad review key', { status: 401 });
    await ensureSchema(sql);

    if (request.method === 'GET') {
      const page = new URL(request.url).searchParams.get('page') ?? '';
      return Response.json(
        await sql`select id, target, x, y, reviewer, note, created_at from feedback
                  where site = ${site} and page = ${page} and status = 'open' order by id`,
      );
    }
    if (request.method !== 'POST') return new Response('GET or POST only', { status: 405 });

    const body = await request.json().catch(() => ({}));
    const f = Object.fromEntries(TEXT.map((k) => [k, String(body[k] ?? '').slice(0, 4000)]));
    if (!f.note.trim() || !f.page || !f.target) return new Response('page, target and note required', { status: 400 });
    const [row] = await sql`
      insert into feedback (site, page, target, snippet, source, viewport, reviewer, note, x, y)
      values (${site}, ${f.page}, ${f.target}, ${f.snippet}, ${f.source}, ${f.viewport}, ${f.reviewer}, ${f.note}, ${frac(body.x)}, ${frac(body.y)})
      returning id, target, x, y, reviewer, note, created_at`;
    return Response.json(row, { status: 201 });
  };
}

/** `[]` → open items as LLM-ready text; `['done', '3', '4']` → marks them done. Returns what to print. */
export async function feedbackCli(sql, [cmd, ...ids]) {
  await ensureSchema(sql);
  if (cmd === 'done') {
    const rows = await sql`update feedback set status = 'done' where id = any(${ids.map(Number)}) returning id`;
    return `marked done: ${rows.map((r) => r.id).join(', ') || 'none'}`;
  }
  const rows = await sql`select * from feedback where status = 'open' order by site, page, id`;
  const item = (r) =>
    [
      `#${r.id} ${r.site}${r.page} (${r.reviewer || 'anon'}, ${new Date(r.created_at).toISOString().slice(0, 10)}, ${r.viewport})`,
      `component: ${r.target}`,
      r.source && `source: ${r.source}`,
      r.snippet && `text: "${r.snippet}"`,
      `feedback: ${r.note}`,
    ]
      .filter(Boolean)
      .join('\n');
  return rows.map(item).join('\n\n') || 'no open feedback';
}
