import assert from 'node:assert/strict';
import test from 'node:test';
import { feedbackCli, feedbackHandler } from './server.js';

// In-memory stand-in for a Neon client: enough for insert/select/update in server.js
function fakeSql() {
  const rows = [];
  const sql = async (strings, ...v) => {
    const q = strings.join('?');
    if (q.includes('insert')) {
      const [site, page, target, snippet, source, viewport, reviewer, note, x, y] = v;
      const row = { id: rows.length + 1, created_at: new Date('2026-12-17'), status: 'open', site, page, target, snippet, source, viewport, reviewer, note, x, y };
      rows.push(row);
      return [row];
    }
    if (q.includes('update')) return rows.filter((r) => v[0].includes(r.id)).map((r) => ((r.status = 'done'), { id: r.id }));
    if (q.includes('where site')) return rows.filter((r) => r.site === v[0] && r.page === v[1] && r.status === 'open');
    return rows.filter((r) => r.status === 'open');
  };
  sql.query = async () => [];
  return sql;
}

const req = (method, body, key = 'k') =>
  new Request('http://x/api/feedback/?page=/a/', { method, headers: { 'x-review-key': key }, body: body && JSON.stringify(body) });

test('comments flow from overlay POST to GET pins to CLI text', async () => {
  const sql = fakeSql();
  const handle = feedbackHandler({ sql, key: 'k', site: 'example.com' });

  assert.equal((await feedbackHandler({ site: 'x' })(req('GET'))).status, 503);
  assert.equal((await handle(req('GET', undefined, 'wrong'))).status, 401);
  assert.equal((await feedbackHandler({ sql, open: true, site: 'example.com' })(req('GET', undefined, ''))).status, 200);
  assert.equal(await (await handle(req('POST', { page: '/a/', target: 'body' }))).text(), 'page, target and note required');

  const posted = await handle(req('POST', { page: '/a/', target: '#hero > h1', snippet: 'Hi', viewport: '390x844', reviewer: 'Asha', note: 'Bigger', x: 0.5, y: 2 }));
  assert.equal(posted.status, 201);
  assert.deepEqual(await posted.json().then((r) => [r.id, r.x, r.y]), [1, 0.5, null]);
  assert.deepEqual(await (await handle(req('GET'))).json().then((rs) => rs.map((r) => r.note)), ['Bigger']);

  assert.equal(
    await feedbackCli(sql, []),
    '#1 example.com/a/ (Asha, 2026-12-17, 390x844)\ncomponent: #hero > h1\ntext: "Hi"\nfeedback: Bigger',
  );
  assert.equal(await feedbackCli(sql, ['done', '1']), 'marked done: 1');
  assert.equal(await feedbackCli(sql, []), 'no open feedback');
});
