// The sitemap drift check (scripts/check-live-links.mjs, checkSitemapDrift) fails closed:
// a public page (built, no noindex) missing from the sitemap fails the run, whether or
// not the drift baseline lists it. Until 2026-11-10 the baseline exempted 15 such pages,
// /evidence among them, and the deploy passed with them missing.
//
// Run: node --test scripts/check-live-links.test.mjs
// No network: every sitemap URL in these cases is a built page, so no live fetch is made.

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import http from 'node:http';
import { checkPageLinks, checkSitemapDrift, DeniedError, guardedFetch, isDenied } from './check-live-links.mjs';

const ORIGIN = 'https://headlessoracle.com';
const page = (robots) => `<!doctype html><html><head><meta name="robots" content="${robots}"><title>t</title></head><body></body></html>`;

let root;
let cwd;
before(() => {
  cwd = process.cwd();
  root = mkdtempSync(join(os.tmpdir(), 'drift-'));
  mkdirSync(join(root, 'dist', 'evidence', 'for'), { recursive: true });
  writeFileSync(join(root, 'dist', 'index.html'), page('index, follow'));
  writeFileSync(join(root, 'dist', 'evidence.html'), page('index, follow'));
  writeFileSync(join(root, 'dist', 'evidence', 'for', 'pack.html'), page('noindex, nofollow'));
  mkdirSync(join(root, 'scripts'));
  process.chdir(root); // the check reads scripts/sitemap-drift-baseline.json from the working directory
});
after(() => {
  process.chdir(cwd);
  rmSync(root, { recursive: true, force: true });
});

const baseline = (missing) =>
  writeFileSync(join(root, 'scripts', 'sitemap-drift-baseline.json'), JSON.stringify({ missing_from_sitemap: missing, not_indexable_in_sitemap: [] }));

test('a public page missing from the sitemap fails', async () => {
  baseline([]);
  const r = await checkSitemapDrift(join(root, 'dist'), [`${ORIGIN}/`]);
  assert.ok(r.fail >= 1);
  assert.ok(r.lines.some((l) => l.startsWith('FAIL') && l.includes('/evidence')), r.lines.join('\n'));
});

test('a public page missing from the sitemap fails even when the baseline lists it', async () => {
  baseline(['/evidence']);
  const r = await checkSitemapDrift(join(root, 'dist'), [`${ORIGIN}/`]);
  assert.ok(r.fail >= 1, r.lines.join('\n'));
  assert.ok(r.lines.some((l) => l.startsWith('FAIL') && l.includes('/evidence')), r.lines.join('\n'));
});

test('a noindex page may be missing; with every public page listed the check passes', async () => {
  baseline([]);
  const r = await checkSitemapDrift(join(root, 'dist'), [`${ORIGIN}/`, `${ORIGIN}/evidence`]);
  assert.equal(r.fail, 0, r.lines.join('\n'));
  assert.ok(!r.lines.some((l) => l.includes('/evidence/for/pack')), 'the noindex page is not reported');
});

// The deny list (added 2026-12-01): this gate never requests two GitHub issue pages, in any
// spelling, directly or through a redirect. No network: fetch is replaced in these three tests.
const DENIED = [
  'https://github.com/agentsystems/agentsystems-notary/issues/40',
  'https://www.github.com/AgentSystems/Agentsystems-Notary/issues/40/',
  'https://github.com/agentsystems/agentsystems-notary/issues/40#issuecomment-1',
  'https://github.com//agentsystems/agentsystems-notary//issues/40?x=1',
  'https://github.com/agentsystems/agentsystems-notary/issues/%34%30',
  'https://api.github.com/repos/agentsystems/agentsystems-notary/issues/40/comments',
  'https://github.com/DataDog/documentation/issues/41891',
  'https://github.com/datadog/documentation/issues/41891/',
  'https://GITHUB.COM./DataDog/documentation/issues/41891#top',
  'https://github.com/agentsystems/agentsystems-notary/issues/040',
  'https://github.com/DataDog/documentation/issues/0041891/',
];
const ALLOWED = [
  'https://github.com/agentsystems/agentsystems-notary/issues/400',
  'https://github.com/agentsystems/agentsystems-notary/issues/4',
  'https://github.com/agentsystems/agentsystems-notary/tree/38df4c49f0e9374ae0f46c6caf676f27053d39c9',
  'https://github.com/DataDog/documentation/issues/41890',
  'https://example.com/agentsystems/agentsystems-notary/issues/40',
  'https://api.github.com/repos/agentsystems/agentsystems-notary',
  'https://github.com/agentsystems/agentsystems-notary/issues/0400',
  'https://github.com/DataDog/documentation/issues/418910',
];

function stubFetch(asked) {
  return async (url) => {
    const u = String(url);
    asked.push(u);
    if (u === 'https://example.invalid/hop') return new Response(null, { status: 301, headers: { location: 'https://github.com/agentsystems/agentsystems-notary/issues/40' } });
    return new Response(null, { status: 200 });
  };
}

test('the deny list matches both issue pages in every spelling, and nothing else', () => {
  for (const u of DENIED) assert.equal(isDenied(u), true, u);
  for (const u of ALLOWED) assert.equal(isDenied(u), false, u);
});

test('guardedFetch never requests a denied address, directly or on a redirect hop', async () => {
  const real = globalThis.fetch;
  const asked = [];
  globalThis.fetch = stubFetch(asked);
  try {
    for (const u of DENIED) await assert.rejects(guardedFetch(u, { method: 'HEAD' }), DeniedError);
    await assert.rejects(guardedFetch('https://example.invalid/hop', { method: 'HEAD' }), DeniedError);
    const ok = await guardedFetch('https://example.invalid/ok', { method: 'HEAD' });
    assert.equal(ok.status, 200);
  } finally {
    globalThis.fetch = real;
  }
  assert.deepEqual(asked, ['https://example.invalid/hop', 'https://example.invalid/ok']);
});

test('checkPageLinks reports the two issue links as DENIED and requests neither', async () => {
  const d = mkdtempSync(join(os.tmpdir(), 'deny-'));
  writeFileSync(join(d, 'p.html'), '<a href="https://github.com/agentsystems/agentsystems-notary/issues/40">a</a> <a href="https://github.com/DataDog/documentation/issues/41891#x">b</a> <a href="https://example.invalid/hop">c</a> <a href="https://example.invalid/ok">d</a>');
  const real = globalThis.fetch;
  const asked = [];
  globalThis.fetch = stubFetch(asked);
  let r;
  try {
    r = await checkPageLinks(d, new Map());
  } finally {
    globalThis.fetch = real;
    rmSync(d, { recursive: true, force: true });
  }
  assert.equal(r.fail, 0, r.lines.join('\n'));
  assert.equal(asked.filter((u) => isDenied(u)).length, 0, asked.join('\n'));
  assert.equal(r.lines.filter((l) => l.startsWith('DENIED')).length, 3, r.lines.join('\n'));
  assert.ok(r.lines.some((l) => l.startsWith('PAGE-LINKS') && l.includes('2 external, 2 denied (never requested)')), r.lines.join('\n'));
});

// For every address that is not denied, guardedFetch follows redirects as fetch does: the same
// final status or the same error, after the same requests, in each case below. Checked against Node's own fetch (what this gate
// called before the deny list) on a local server on 127.0.0.1; nothing leaves this machine.
function startServer() {
  const log = [];
  const srv = http.createServer((req, res) => {
    const p = new URL(req.url, 'http://x').pathname;
    log.push(`${req.method} ${p}`);
    const redir = (code, loc) => { res.writeHead(code, loc === null ? {} : { location: loc }); res.end('r'); };
    let m;
    if (p === '/ok') { res.writeHead(200, { 'x-method': req.method }); return res.end('ok'); }
    if (p === '/nf') { res.writeHead(404); return res.end('nf'); }
    if ((m = p.match(/^\/chain(\d+)(ok|nf)\/(\d+)$/))) {
      const n = Number(m[1]), i = Number(m[3]);
      if (i < n) return redir(302, `/chain${n}${m[2]}/${i + 1}`);
      res.writeHead(m[2] === 'ok' ? 200 : 404); return res.end('x');
    }
    if (p === '/s300') return redir(300, '/nf');
    if (p === '/s304') return redir(304, '/nf');
    if (p === '/s301') return redir(301, '/ok');
    if (p === '/s303') return redir(303, '/ok');
    if (p === '/s307') return redir(307, '/nf');
    if (p === '/s308') return redir(308, '/ok');
    if (p === '/rel') return redir(302, 'nf');
    if (p === '/noloc') return redir(301, null);
    if (p === '/badloc') return redir(301, 'http://[bad');
    if (p === '/todata') return redir(301, 'data:text/plain,hi');
    if (p === '/toftp') return redir(301, 'ftp://example.invalid/x');
    if (p === '/loop') return redir(302, '/loop');
    if (p === '/caf%C3%A9') { res.writeHead(200, { 'x-method': req.method }); return res.end('utf8'); }
    if (p === '/utf8loc') return redir(302, Buffer.from('/caf\u00e9', 'utf8').toString('latin1'));
    if (p === '/tabloc') return redir(302, '/ok\t');
    if (p === '/sploc') return redir(302, '/ok ');
    if (p === '/creds') return redir(302, `http://u:p@${req.headers.host}/ok`);
    if (p === '/slowbody') { res.writeHead(302, { location: '/ok' }); const iv = setInterval(() => res.write('.'), 50); res.on('close', () => clearInterval(iv)); return; }
    res.writeHead(404); return res.end();
  });
  return new Promise((resolve) => srv.listen(0, '127.0.0.1', () => resolve({ srv, base: `http://127.0.0.1:${srv.address().port}`, log })));
}

const SAME_AS_FETCH = [
  '/chain6nf/0', '/chain6ok/0', '/chain19nf/0', '/chain20nf/0', '/chain20ok/0', '/chain21nf/0', '/chain21ok/0',
  '/s300', '/s304', '/s301', '/s303', '/s307', '/s308', '/rel', '/noloc', '/badloc', '/todata', '/toftp', '/loop',
  '/utf8loc', '/creds', '/slowbody', '/tabloc', '/sploc',
];

async function outcome(fn, url, method, log) {
  log.length = 0;
  try {
    const r = await fn(url, { method, redirect: 'follow', signal: AbortSignal.timeout(2000) });
    await r.arrayBuffer().catch(() => {});
    return { status: r.status, xMethod: r.headers.get('x-method'), requests: [...log] };
  } catch (e) {
    return { error: `${e.name}: ${e.message}`, requests: [...log] };
  }
}

test('guardedFetch follows redirects as fetch does: statuses, limit of 20, non-http targets, non-ASCII Location, credentials, redirect bodies, Location whitespace', async () => {
  const { srv, base, log } = await startServer();
  const native = globalThis.fetch;
  try {
    for (const path of SAME_AS_FETCH) {
      // /slowbody: GET only. Its HEAD response never sends headers, so both sides would only time out.
      for (const method of path === '/slowbody' ? ['GET'] : ['HEAD', 'GET']) {
        const want = await outcome((u, i) => native(u, i), base + path, method, log);
        const got = await outcome(guardedFetch, base + path, method, log);
        assert.deepEqual(got, want, `${method} ${path}`);
      }
    }
  } finally {
    srv.close();
  }
});
