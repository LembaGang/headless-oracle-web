#!/usr/bin/env node
/**
 * check-live-links.mjs: publish gate: every URL the live discovery files advertise
 * must resolve to something real.
 *
 * WHY THIS EXISTS: without a top-level 404.html, Pages serves the homepage with 200 for
 * any path it has no file for, so a dead link looked alive to every crawler and agent.
 * public/404.html ends that, which turns every such link into a hard 404. This gate
 * reads the LIVE sitemap.xml, llms.txt, llms-full.txt, AGENTS.md, SKILL.md and
 * api-catalog (served by the worker, not this repository) and refuses a deploy while any
 * URL in them is broken, so the worker's fixes must ship first.
 *
 * Each first-party URL gets exactly one rule, decided before it is fetched:
 *   anchor  API endpoints (api.headlessoracle.com, /v5/, /v1/, /mcp, /oauth/, and every
 *           api-catalog anchor). They answer 4xx without a key or a body, so any status
 *           passes as long as the worker answered: the final response is not text/html
 *           and does not carry the homepage canonical tag.
 *   page    everything else on headlessoracle.com: final status 200, and not the
 *           homepage unless the final path is /.
 * A URL with a template (`{`, or `:` in an api-catalog anchor path) is skipped and listed.
 * A page that fails live passes as `(fixed by this deploy)` only when allowDistFixes is
 * set and dist/ has a file for it, or dist/_redirects maps it to one.
 * Other URLs must answer 200, or 200 through the host's public API (npm, PyPI, GitHub),
 * which covers hosts that refuse scripted page fetches.
 *
 * Then every href in the built dist/**\/*.html (W4): a same-origin link must resolve to a
 * file in dist/ (or a dist/_redirects target), with its #fragment present as an id, or be
 * a worker route, or answer 200 live as something other than the homepage. A link to any
 * other host is fetched (HEAD, then GET, 15 s timeout) and reported; it fails the gate
 * only on 404 or 410 (confirmed through the host's API where there is one).
 *
 * Two addresses are never requested by this gate, in any spelling (DENY below): every request
 * goes through guardedFetch, which refuses them before any request and checks each redirect hop.
 * A direct link to one, an address in a discovery file, or an outside link that redirects to one
 * prints DENIED and does not fail the gate; a same-origin or sitemap address that redirects to one
 * is reported as a failed fetch (FAIL), and a discovery-file address whose API lookup redirects to
 * one as an ERROR (nothing is requested on any of these paths). For every other address
 * guardedFetch follows redirects as Node's fetch does, as the tests in check-live-links.test.mjs
 * compare case by case.
 *
 * Then sitemap drift (W5): every built page without `noindex` must be in the live
 * sitemap.xml, and every sitemap URL must be indexable (in dist/ without `noindex`, or
 * 200 live without a noindex meta or X-Robots-Tag). Drift recorded in
 * scripts/sitemap-drift-baseline.json prints KNOWN and does not fail; any other drift fails.
 *
 * Exit codes:
 *   0  PASS   : every URL resolves
 *   1  FAIL   : every failing URL is listed
 *   2  a source file could not be fetched or parsed, or a URL fetch errored
 *
 * Usage:
 *   node scripts/check-live-links.mjs
 * Import: `runLiveLinks({ allowDistFixes })` returns { code, lines } without side effects.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const EXIT_PASS = 0;
const EXIT_FAIL = 1;
const EXIT_ERROR = 2;

const ORIGIN = 'https://headlessoracle.com';
const CANONICAL = '<link rel="canonical" href="https://headlessoracle.com/">';
const TEXT_SOURCES = ['/llms.txt', '/llms-full.txt', '/AGENTS.md', '/SKILL.md'];
const MAX_REDIRECTS = 5;
const CONCURRENCY = 8;
const TIMEOUT_MS = 20000;
const UA = 'headless-oracle-web check-live-links (+https://headlessoracle.com)';

class SourceError extends Error {}

/**
 * Addresses this gate never requests (deny list, added 2026-12-01). Each entry is a path on
 * github.com, www.github.com or api.github.com (the API's /repos/ form included), compared
 * lowercased, percent-decoded, with repeated and trailing slashes removed, with any suffix, query
 * or fragment, the issue number with or without leading zeros. GitHub's /repositories/<id>/ form
 * is not listed (the ids are not known here).
 */
const DENY = [
  /^(?:\/repos)?\/agentsystems\/agentsystems-notary\/issues\/0*40(?:\D.*)?$/,
  /^(?:\/repos)?\/datadog\/documentation\/issues\/0*41891(?:\D.*)?$/,
];

export function isDenied(raw) {
  let u;
  try { u = new URL(raw); } catch { return false; }
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (!['github.com', 'www.github.com', 'api.github.com'].includes(host)) return false;
  let p = u.pathname;
  try { p = decodeURIComponent(p); } catch { /* malformed escape: compare it as written */ }
  p = p.toLowerCase().replace(/\/{2,}/g, '/').replace(/\/+$/, '');
  return DENY.some((re) => re.test(p));
}

export class DeniedError extends Error {}

/**
 * fetch, except that a denied address is never requested, directly or on a redirect hop. With
 * redirect 'manual' it is one fetch. With redirect 'follow' (fetch's default) it follows redirects
 * by hand the way Node's fetch (undici) does: only 301, 302, 303, 307 and 308 with a Location
 * header; a Location holding bytes outside 0x20 to 0x7E read as UTF-8; a Location that does not
 * parse, or whose scheme is not http or https, or that carries a user name or password, and a 21st
 * redirect, are network errors thrown as fetch throws them (TypeError "fetch failed"); a redirect's
 * body is not read. This gate sends only GET and HEAD without a body, so a 303 changes nothing.
 * A Location value that starts or ends with a tab or space, or holds CR, LF or NUL, is an error,
 * as in fetch.
 */
const FOLLOWED = new Set([301, 302, 303, 307, 308]);
const FETCH_REDIRECT_LIMIT = 20;

export async function guardedFetch(url, init = {}) {
  const follow = (init.redirect ?? 'follow') === 'follow';
  let current = String(url);
  for (let count = 0; ; count++) {
    if (isDenied(current)) throw new DeniedError(current);
    const res = await fetch(current, { ...init, redirect: 'manual' });
    if (!follow) return res;
    let location = res.headers.get('location');
    if (!FOLLOWED.has(res.status) || location === null) return res;
    // As undici does: a Location value starting or ending with a tab or space, or holding CR, LF or
    // NUL, is not a valid header value; fetch fails on it.
    if (/^[\t ]|[\t ]$|[\r\n\0]/.test(location)) throw new TypeError('fetch failed', { cause: new Error('invalid Location header value') });
    // As undici does: a Location holding bytes outside 0x20-0x7E is read as UTF-8.
    if (/[^\x20-\x7e]/.test(location)) location = Buffer.from(location, 'latin1').toString('utf8');
    let next;
    try { next = new URL(location, current); } catch (e) { throw new TypeError('fetch failed', { cause: e }); }
    if (next.protocol !== 'http:' && next.protocol !== 'https:') throw new TypeError('fetch failed', { cause: new Error('URL scheme must be a HTTP(S) scheme') });
    if (count >= FETCH_REDIRECT_LIMIT) throw new TypeError('fetch failed', { cause: new Error('redirect count exceeded') });
    if (next.username || next.password) throw new TypeError('fetch failed', { cause: new Error('cross origin not allowed for request mode "cors"') });
    // As undici does: the redirect's body is not waited for.
    await res.body?.cancel().catch(() => {});
    current = next.href;
  }
}

/** Follows up to MAX_REDIRECTS redirects by hand so the count is enforced. */
async function get(url) {
  let current = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await guardedFetch(current, {
      redirect: 'manual',
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const location = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && location) {
      await res.arrayBuffer();
      current = new URL(location, current).href;
      continue;
    }
    return { status: res.status, url: current, type: res.headers.get('content-type') || '', body: await res.text() };
  }
  return { status: 'too-many-redirects', url: current, type: '', body: '' };
}

async function source(path) {
  try {
    const r = await get(ORIGIN + path);
    if (r.status !== 200) throw new SourceError(`${path} answered ${r.status}`);
    return r.body;
  } catch (e) {
    throw e instanceof SourceError ? e : new SourceError(`${path} fetch failed (${e.message})`);
  }
}

function urlsInText(text) {
  return [...text.matchAll(/https?:\/\/[^\s<>()[\]"'`]+/g)].map((m) => m[0].replace(/[.,;:!?*]+$/, ''));
}

function isFirstParty(u) {
  return u.hostname === 'headlessoracle.com' || u.hostname === 'api.headlessoracle.com';
}

function isAnchorUrl(u) {
  if (u.hostname === 'api.headlessoracle.com') return true;
  return u.hostname === 'headlessoracle.com' && /^\/(v5\/|v1\/|mcp|oauth\/)/.test(u.pathname);
}

function distHasFile(dist, pathname) {
  const p = decodeURIComponent(pathname).replace(/\/+$/, '');
  if (p === '') return existsSync(join(dist, 'index.html'));
  return [join(dist, p), join(dist, p + '.html'), join(dist, p, 'index.html')].some((f) => existsSync(f) && statSync(f).isFile());
}

function distRedirects(dist) {
  const file = join(dist, '_redirects');
  if (!existsSync(file)) return new Map();
  const map = new Map();
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const [from, to] = line.trim().split(/\s+/);
    if (from && to && !from.startsWith('#')) map.set(from, new URL(to, ORIGIN).pathname);
  }
  return map;
}

function fixedByDeploy(dist, redirects, pathname) {
  if (distHasFile(dist, pathname)) return true;
  const to = redirects.get(pathname);
  return to !== undefined && distHasFile(dist, to);
}

async function checkOne(item, ctx) {
  const { url, rule } = item;
  let r;
  try {
    r = await get(url);
  } catch (e) {
    if (e instanceof DeniedError) return { level: 'DENIED', line: `DENIED  ${rule} ${url} redirects to ${e.message} (never requested)` };
    return { level: 'ERROR', line: `ERROR ${rule.padEnd(7)} ${url} fetch failed (${e.message})` };
  }
  const final = r.url !== url ? ` -> ${r.url}` : '';
  const homepage = r.body.includes(CANONICAL) && new URL(r.url).pathname !== '/';

  if (rule === 'anchor') {
    const ok = !r.type.toLowerCase().startsWith('text/html') && !r.body.includes(CANONICAL);
    return ok
      ? { level: 'PASS', line: `PASS  anchor  ${url} ${r.status} ${r.type.split(';')[0]}${final}` }
      : { level: 'FAIL', line: `FAIL  anchor  ${url} ${r.status} ${r.type.split(';')[0]}${final} (not answered by the worker)` };
  }

  if (rule === 'page') {
    if (r.status === 200 && !homepage) return { level: 'PASS', line: `PASS  page    ${url} 200${final}` };
    const why = homepage ? `${r.status} serves the homepage` : `${r.status}`;
    if (ctx.allowDistFixes && fixedByDeploy(ctx.dist, ctx.redirects, new URL(url).pathname)) {
      return { level: 'PASS', line: `PASS  page    ${url} ${why}${final} (fixed by this deploy)` };
    }
    return { level: 'FAIL', line: `FAIL  page    ${url} ${why}${final}` };
  }

  // 'target' (api-catalog relation href) and 'other' both need a final 200.
  if (r.status === 200) return { level: 'PASS', line: `PASS  ${rule.padEnd(7)} ${url} 200${final}` };
  if (rule === 'other') {
    const api = apiUrlFor(new URL(url));
    if (api) {
      try {
        const a = await get(api);
        if (a.status === 200) return { level: 'PASS', line: `PASS  other   ${url} ${r.status}, 200 (via API)` };
        return { level: 'FAIL', line: `FAIL  other   ${url} ${r.status}; API ${api} ${a.status}` };
      } catch (e) {
        return { level: 'ERROR', line: `ERROR other   ${url} ${r.status}; API ${api} fetch failed (${e.message})` };
      }
    }
  }
  return { level: 'FAIL', line: `FAIL  ${rule.padEnd(7)} ${url} ${r.status}${final}` };
}

/** The host's public API for a package, project, repository or pull request page. */
function apiUrlFor(u) {
  const parts = u.pathname.split('/').filter(Boolean);
  if (u.hostname === 'www.npmjs.com' || u.hostname === 'npmjs.com') {
    if (parts[0] !== 'package' || parts.length < 2) return null;
    const name = parts[1].startsWith('@') && parts[2] ? `${parts[1]}%2F${parts[2]}` : parts[1];
    return `https://registry.npmjs.org/${name}`;
  }
  if (u.hostname === 'pypi.org' && parts[0] === 'project' && parts[1]) return `https://pypi.org/pypi/${parts[1]}/json`;
  if (u.hostname === 'github.com' && parts.length >= 2) {
    const repo = `https://api.github.com/repos/${parts[0]}/${parts[1].replace(/\.git$/, '')}`;
    if (parts[2] === 'pull' && /^\d+$/.test(parts[3] || '')) return `${repo}/pulls/${parts[3]}`;
    return repo;
  }
  return null;
}

async function pool(items, worker) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await worker(items[i]);
      }
    }),
  );
  return out;
}

export async function runLiveLinks({ allowDistFixes = true } = {}) {
  const dist = resolve('dist');
  const items = new Map();
  const skipped = [];
  const denied = new Set();
  const add = (url, rule) => (isDenied(url) ? denied.add(url) : items.set(`${rule} ${url}`, { url, rule }));

  let sitemap, catalog;
  const texts = [];
  try {
    sitemap = await source('/sitemap.xml');
    for (const p of TEXT_SOURCES) texts.push(await source(p));
    const raw = await source('/.well-known/api-catalog');
    try {
      catalog = JSON.parse(raw);
    } catch (e) {
      throw new SourceError(`/.well-known/api-catalog is not JSON (${e.message})`);
    }
    if (!Array.isArray(catalog.linkset)) throw new SourceError('/.well-known/api-catalog has no linkset[]');
  } catch (e) {
    if (e instanceof SourceError) return { code: EXIT_ERROR, lines: [`ERROR ${e.message}`] };
    throw e;
  }

  const locs = [...sitemap.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
  if (locs.length === 0) return { code: EXIT_ERROR, lines: ['ERROR /sitemap.xml has no <loc> entries'] };

  const classify = (raw) => {
    if (raw.includes('{')) return skipped.push(raw);
    let u;
    try {
      u = new URL(raw);
    } catch {
      return skipped.push(raw);
    }
    if (!isFirstParty(u)) return add(raw, 'other');
    // The bare API origin is named in prose as a base URL ("use https://api.headlessoracle.com
    // for /v1/witness/*"), not as a resource; it has no document of its own.
    if (u.hostname === 'api.headlessoracle.com' && u.pathname === '/' && !u.search) return skipped.push(`${raw} (API base URL)`);
    add(raw, isAnchorUrl(u) ? 'anchor' : 'page');
  };
  for (const loc of locs) classify(loc);
  for (const text of texts) for (const u of urlsInText(text)) classify(u);
  for (const entry of catalog.linkset) {
    for (const [rel, value] of Object.entries(entry)) {
      if (rel === 'anchor') continue;
      for (const link of Array.isArray(value) ? value : []) if (link?.href) add(new URL(link.href, ORIGIN).href, 'target');
    }
    const anchor = entry.anchor;
    if (typeof anchor !== 'string') continue;
    const afterHost = anchor.replace(/^https?:\/\/[^/]+/, '');
    if (anchor.includes('{') || afterHost.includes(':')) skipped.push(anchor);
    else add(anchor, 'anchor');
  }

  const ctx = { allowDistFixes, dist, redirects: distRedirects(dist) };
  const list = [...items.values()].sort((a, b) => a.url.localeCompare(b.url) || a.rule.localeCompare(b.rule));
  const results = await pool(list, (item) => checkOne(item, ctx));

  const lines = results.map((r) => r.line);
  const uniqSkipped = [...new Set(skipped)];
  for (const s of uniqSkipped) lines.push(`SKIPPED template ${s}`);
  for (const d of denied) lines.push(`DENIED  ${d} (in a discovery file; never requested)`);
  const count = (lvl) => results.filter((r) => r.level === lvl).length;
  const fixed = results.filter((r) => r.line.endsWith('(fixed by this deploy)')).length;
  lines.push(
    `SUMMARY ${results.length} checked: ${count('PASS')} pass (${fixed} fixed by this deploy), ${count('FAIL')} fail, ` +
      `${count('ERROR')} error; ${uniqSkipped.length} skipped template(s); sources: sitemap ${locs.length} locs, ` +
      `${TEXT_SOURCES.join(' ')}, api-catalog ${catalog.linkset.length} anchors; allowDistFixes=${allowDistFixes}${denied.size ? `; ${denied.size} denied (never requested)` : ''}`,
  );
  // Links inside the built pages (W4). Dead links on /blog shipped for months because only
  // the discovery files were checked; every href a reader can click is checked now too.
  const page = await checkPageLinks(dist, ctx.redirects);
  lines.push(...page.lines);

  // Sitemap drift (W5). The worker serves sitemap.xml, so a page added here does not reach
  // it unless someone remembers; this names every page in either set but not the other.
  const drift = await checkSitemapDrift(dist, locs);
  lines.push(...drift.lines);

  const pageFail = page.fail > 0 || drift.fail > 0;
  const code = count('ERROR') ? EXIT_ERROR : count('FAIL') || pageFail ? EXIT_FAIL : EXIT_PASS;
  return { code, lines };
}

/**
 * Sitemap URLs known not to be indexable, handed to the worker (it owns sitemap.xml). Listed
 * here, each still prints on every run but does not fail it. A public page MISSING from the
 * sitemap is never exempt (2026-11-10): the baseline once exempted 15, /evidence among them,
 * and the deploy passed with them missing. A non-empty missing_from_sitemap now fails the run.
 */
const DRIFT_BASELINE = 'scripts/sitemap-drift-baseline.json';

function noindex(html) {
  return /<meta\b[^>]*\bname=["']robots["'][^>]*\bcontent=["'][^"']*noindex/i.test(html);
}

/** One spelling per page: no trailing slash except the root. */
function pageKey(pathname) {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
}

export async function checkSitemapDrift(dist, locs) {
  const lines = [];
  const baselineFile = resolve(DRIFT_BASELINE);
  const baseline = existsSync(baselineFile) ? JSON.parse(readFileSync(baselineFile, 'utf8')) : {};
  const known = {
    missing: new Set(),
    notIndexable: new Set(baseline.not_indexable_in_sitemap || []),
  };
  const staleExemptions = baseline.missing_from_sitemap || [];

  // Every indexable built page. 404.html is noindex, so it drops out on its own.
  const built = new Map();
  for (const file of htmlFiles(dist)) {
    built.set(pageKey(servedPath(dist, file)), noindex(readFileSync(file, 'utf8')));
  }
  const inSitemap = new Set(locs.map((l) => pageKey(new URL(l).pathname)));

  const missing = [...built].filter(([p, ni]) => !ni && !inSitemap.has(p)).map(([p]) => p).sort();

  // Every sitemap URL must be indexable: from dist/ where it is built, else live.
  const notIndexable = [];
  for (const p of [...inSitemap].sort()) {
    if (built.has(p)) {
      if (built.get(p)) notIndexable.push(`${p} (noindex in dist)`);
      continue;
    }
    try {
      const res = await guardedFetch(ORIGIN + p, { redirect: 'follow', headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      const body = await res.text();
      const robots = res.headers.get('x-robots-tag') || '';
      if (res.status !== 200) notIndexable.push(`${p} (live ${res.status})`);
      else if (/noindex/i.test(robots) || noindex(body)) notIndexable.push(`${p} (noindex live)`);
    } catch (e) {
      notIndexable.push(`${p} (fetch failed: ${e.message})`);
    }
  }

  let fail = 0;
  const report = (label, list, knownSet) => {
    for (const item of list) {
      const key = item.split(' (')[0];
      if (knownSet.has(key)) lines.push(`KNOWN ${label} ${item} (in ${DRIFT_BASELINE}; for the worker)`);
      else {
        lines.push(`FAIL  ${label} ${item}`);
        fail++;
      }
    }
    for (const key of knownSet) {
      if (!list.some((i) => i.split(' (')[0] === key)) lines.push(`RESOLVED ${label} ${key}: remove it from ${DRIFT_BASELINE}`);
    }
  };
  report('sitemap-missing', missing, known.missing);
  if (staleExemptions.length) {
    lines.push(`FAIL  ${DRIFT_BASELINE} lists missing_from_sitemap (${staleExemptions.join(' ')}); a missing public page is never exempt: add it to the worker's sitemap and empty that list`);
    fail++;
  }
  report('sitemap-not-indexable', notIndexable, known.notIndexable);
  lines.push(
    `SITEMAP-DRIFT ${[...built.values()].filter((ni) => !ni).length} indexable built pages, ${inSitemap.size} sitemap URLs; ` +
      `missing from sitemap: ${missing.length ? missing.join(' ') : 'none'}; ` +
      `in sitemap but not indexable: ${notIndexable.length ? notIndexable.map((i) => i.split(' (')[0]).join(' ') : 'none'}; ${fail} new`,
  );
  return { fail, lines };
}

/**
 * Paths the worker answers on headlessoracle.com without a page in dist/ (it sits in front
 * of Pages). A same-origin link to one of these passes without a fetch.
 */
const WORKER_ROUTE = /^\/(?:v\d+\/|mcp(?:\/|$)|oauth\/|\.well-known\/|openapi\.json$|llms\.txt$|llms-full\.txt$|AGENTS\.md$|SKILL\.md$|sitemap\.xml$|mics\.json$)/;
const EXTERNAL_TIMEOUT_MS = 15000;

function htmlFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...htmlFiles(p));
    else if (entry.name.endsWith('.html')) out.push(p);
  }
  return out;
}

/** The URL path a built file is served at: dist/a.html -> /a, dist/a/index.html -> /a/. */
function servedPath(dist, file) {
  const rel = relative(dist, file).split(sep).join('/');
  if (rel === 'index.html') return '/';
  if (rel.endsWith('/index.html')) return '/' + rel.slice(0, -'index.html'.length);
  return '/' + rel.replace(/\.html$/, '');
}

function distFileFor(dist, pathname) {
  const p = decodeURIComponent(pathname).replace(/\/+$/, '');
  const c = p === '' ? [join(dist, 'index.html')] : [join(dist, p), join(dist, p + '.html'), join(dist, p, 'index.html')];
  return c.find((f) => existsSync(f) && statSync(f).isFile()) || null;
}

function idsIn(html) {
  return new Set([...html.matchAll(/\b(?:id|name)\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1]));
}

/** HEAD, then GET when HEAD is refused or unhelpful; status only. */
async function probe(url) {
  const opts = (method) => ({ method, redirect: 'follow', headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(EXTERNAL_TIMEOUT_MS) });
  try {
    const h = await guardedFetch(url, opts('HEAD'));
    if (h.status < 400) return { status: h.status };
  } catch (e) { if (e instanceof DeniedError) throw e; /* some hosts refuse HEAD; GET decides */ }
  const g = await guardedFetch(url, opts('GET'));
  await g.arrayBuffer().catch(() => {});
  return { status: g.status };
}

export async function checkPageLinks(dist, redirects) {
  const lines = [];
  const files = htmlFiles(dist);
  const internal = new Map(); // url -> [pages]
  const external = new Map();
  const deniedLinks = new Map();
  let fail = 0;
  for (const file of files) {
    const html = readFileSync(file, 'utf8');
    const base = ORIGIN + servedPath(dist, file);
    for (const m of html.matchAll(/<(?:a|link)\b[^>]*?\bhref\s*=\s*["']([^"']*)["'][^>]*>/gi)) {
      // preconnect / dns-prefetch name an origin to warm up, not a document.
      if (/^<link\b/i.test(m[0]) && /\brel\s*=\s*["'](?:preconnect|dns-prefetch)["']/i.test(m[0])) continue;
      const raw = m[1].trim();
      if (!raw || /^(mailto:|tel:|javascript:|data:)/i.test(raw) || raw.includes('{') || raw.includes('<')) continue;
      let u;
      try { u = new URL(raw, base); } catch { lines.push(`FAIL  href    ${raw} on ${servedPath(dist, file)} (unparseable)`); fail++; continue; }
      if (!/^https?:$/.test(u.protocol)) { lines.push(`FAIL  href    ${raw} on ${servedPath(dist, file)} (scheme ${u.protocol})`); fail++; continue; }
      if (isDenied(u.href)) {
        const k = u.href.split('#')[0];
        if (!deniedLinks.has(k)) deniedLinks.set(k, new Set());
        deniedLinks.get(k).add(servedPath(dist, file));
        continue;
      }
      const map = u.hostname === 'headlessoracle.com' ? internal : external;
      const key = u.hostname === 'headlessoracle.com' ? u.pathname + u.hash : u.href.split('#')[0];
      if (!map.has(key)) map.set(key, new Set());
      map.get(key).add(servedPath(dist, file));
    }
  }

  // Same origin: the file must be in dist/ (or redirected to one), or be a worker route,
  // or answer 200 live as something other than the homepage. A #fragment must exist.
  const live = [];
  for (const [key, pages] of internal) {
    const [pathname, frag] = [key.split('#')[0] || '/', key.includes('#') ? decodeURIComponent(key.split('#')[1]) : ''];
    const where = [...pages].slice(0, 3).join(', ') + (pages.size > 3 ? ` +${pages.size - 3}` : '');
    let file = distFileFor(dist, pathname);
    if (!file && redirects.has(pathname)) file = distFileFor(dist, redirects.get(pathname));
    if (file) {
      if (frag && !idsIn(readFileSync(file, 'utf8')).has(frag)) {
        lines.push(`FAIL  page-link ${key} (no id "${frag}" in ${relative(dist, file)}) on ${where}`);
        fail++;
      }
      continue;
    }
    if (WORKER_ROUTE.test(pathname)) continue;
    live.push({ key, pathname, where });
  }
  const liveResults = await pool(live, async ({ key, pathname, where }) => {
    try {
      const r = await get(ORIGIN + pathname);
      const homepage = r.body.includes(CANONICAL) && new URL(r.url).pathname !== '/';
      if (r.status === 200 && !homepage) return `PASS  page-link ${key} 200 live (not in dist; served by the worker)`;
      return `FAIL  page-link ${key} ${homepage ? r.status + ' serves the homepage' : r.status} (not in dist) on ${where}`;
    } catch (e) {
      return `FAIL  page-link ${key} fetch failed (${e.message}) on ${where}`;
    }
  });
  for (const l of liveResults) { lines.push(l); if (l.startsWith('FAIL')) fail++; }

  // Other hosts: reported; only a 404 or 410 fails the gate (a timeout or a bot wall does not).
  const ext = [...external.entries()].map(([url, pages]) => ({ url, where: [...pages].slice(0, 3).join(', ') }));
  const extResults = await pool(ext, async ({ url, where }) => {
    try {
      const { status } = await probe(url);
      if (status >= 400) {
        const api = apiUrlFor(new URL(url));
        if (api) {
          const a = await get(api);
          if (a.status === 200) return { fail: false, line: `PASS  external ${url} ${status}, 200 (via API)` };
        }
        if (status === 404 || status === 410) return { fail: true, line: `FAIL  external ${url} ${status} on ${where}` };
      }
      return { fail: false, line: `${status < 400 ? 'PASS ' : 'NOTE '} external ${url} ${status}` };
    } catch (e) {
      if (e instanceof DeniedError) return { fail: false, line: `DENIED  external ${url} redirects to ${e.message} (never requested)` };
      return { fail: false, line: `NOTE  external ${url} not reachable from here (${e.name === 'TimeoutError' ? 'timeout' : e.message})` };
    }
  });
  for (const r of extResults) { lines.push(r.line); if (r.fail) fail++; }
  for (const [d, pages] of deniedLinks) lines.push(`DENIED  external ${d} on ${[...pages].slice(0, 3).join(', ')} (never requested)`);

  lines.push(`PAGE-LINKS ${files.length} built pages: ${internal.size} same-origin targets (${live.length} not in dist, checked live), ` +
    `${external.size} external${deniedLinks.size ? `, ${deniedLinks.size} denied (never requested)` : ''}; ${fail} fail`);
  return { fail, lines };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const { code, lines } = await runLiveLinks();
    lines.forEach((l) => console.log(l));
    process.exitCode = code;
  } catch (e) {
    console.log(`ERROR unhandled: ${e.stack || e.message}`);
    process.exitCode = EXIT_ERROR;
  }
}
