#!/usr/bin/env node
/**
 * check-claims.mjs: the fact-check gate for counterparty-facing pages (L-03, rule R438).
 *
 * WHY THIS EXISTS: a page prepared for Justt carried three wrong or overstated statements
 * for about a month (R438), and nothing re-read it when the software it described moved.
 * One wrong statement in front of a counterparty costs the relationship. This script makes
 * every such statement a registered claim with a source and the date it was last checked,
 * and fails when a claim is stale, when something it depends on changed after it was
 * checked, or when a page carries a claim nobody registered. claims/README.md is the manual.
 *
 * THE REGISTER: claims/<page>.yml, one file per counterparty-facing page; claims/config.yml
 * names the pages that must have one and the age limit (30 days).
 *
 * CLAIM MARKERS on a page (claims-lib.mjs):
 *   1. any element with data-claim="<id>" in the page's HTML: <id> must be registered;
 *   2. any sentence of the page's visible text that names one of the register's `names`;
 *   3. when the register sets `quoted: true`, any sentence that quotes a passage of three
 *      words or more.
 * A marked sentence is registered when some claim's `sentence` contains it word for word.
 *
 * FAILURES (exit 1), each listed:
 *   - a page claims/config.yml requires has no register; a register names no page;
 *   - a claim marker with no register entry;
 *   - a registered sentence that is no longer on its page word for word (it changed or
 *     disappeared: re-check it and update the register);
 *   - a SOURCED claim whose checked_on is more than max_age_days before today;
 *   - a SOURCED claim with a depends_on entry that the push changed (a repository path, or
 *     `package:<name>` when package.json or package-lock.json changed that package), and
 *     whose checked_on is earlier than the push date (the head commit's date, UTC);
 *   - a malformed entry (missing field, bad or future date, duplicate id, missing path).
 * UNSOURCED claims (status UNSOURCED, checked_on null) do not fail the check. They are
 * counted on every run (--list-unsourced lists them), so the debt is never silent.
 * `external` entries (another repository, a live endpoint, a third-party page) are kept for
 * the person re-checking; a push to this repository cannot show that they changed, so only
 * the age limit covers them.
 *
 * Exit codes: 0 every check holds; 1 one or more failures (each listed); 2 cannot run.
 *
 * Usage:
 *   node scripts/check-claims.mjs                        # pages, markers, sentences, age
 *   node scripts/check-claims.mjs --base <sha> [--head <sha>]
 *                                                        # + what the push changed
 *   node scripts/check-claims.mjs --changed a,b,package:x --push-date 2026-12-20
 *                                                        # name the changes yourself
 *   node scripts/check-claims.mjs --today 2026-12-20     # pin "today" (tests, reruns)
 *   node scripts/check-claims.mjs --list-unsourced       # list every UNSOURCED claim
 *   node scripts/check-claims.mjs --detected <page>      # print the page's unregistered
 *                                                        # marked sentences as stubs
 *   node scripts/check-claims.mjs --root <dir>           # check another tree (tests)
 *   node scripts/check-claims.mjs --claims <dir>         # read the registers from <dir>
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { detect, escRe, normalize, pageBlocks } from './claims-lib.mjs';

// ---- arguments -------------------------------------------------------------------------

const argv = process.argv.slice(2);
function cannot(why) { process.stderr.write(`check-claims: cannot run: ${why}\n`); process.exit(2); }
const opt = (name) => {
  const i = argv.indexOf(name);
  if (i === -1) return undefined;
  const v = argv[i + 1];
  if (v === undefined || v.startsWith('--')) cannot(`${name} needs a value`);
  return v;
};

const ROOT = resolve(opt('--root') ?? join(dirname(fileURLToPath(import.meta.url)), '..'));
const CLAIMS = resolve(opt('--claims') ?? join(ROOT, 'claims'));
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const utcDay = (d) => d.toISOString().slice(0, 10);
const TODAY = opt('--today') ?? utcDay(new Date());
if (!DATE_RE.test(TODAY)) cannot(`--today ${TODAY} is not YYYY-MM-DD`);
const DETECT = opt('--detected');
const LIST_UNSOURCED = argv.includes('--list-unsourced');

// ---- helpers ---------------------------------------------------------------------------

const failures = [];
const notes = [];
const fail = (where, why) => failures.push(`${where}: ${why}`);
const clip = (s, n = 120) => (s.length > n ? `${s.slice(0, n)}…` : s);

function readYaml(path) {
  try {
    return YAML.parse(readFileSync(path, 'utf8'), { strict: true, uniqueKeys: true });
  } catch (e) {
    fail(relative(ROOT, path), `not valid YAML: ${e.message.split('\n')[0]}`);
    return null;
  }
}

/** A repository path pattern: a file, a directory ending in /, or a glob with * and **. */
function pathMatcher(pattern) {
  if (pattern.endsWith('/')) return (f) => f.startsWith(pattern);
  if (!/[*?]/.test(pattern)) return (f) => f === pattern;
  const re = new RegExp('^' + pattern.split(/(\*\*\/?|\*|\?)/).map((p) => (
    p === '**/' ? '(?:.*/)?' : p === '**' ? '.*' : p === '*' ? '[^/]*' : p === '?' ? '[^/]' : escRe(p)
  )).join('') + '$');
  return (f) => re.test(f);
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(relative(ROOT, p).split(sep).join('/'));
  }
  return out;
}

const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 }).trim();

// ---- configuration and registers -------------------------------------------------------

if (!existsSync(CLAIMS)) cannot(`${CLAIMS} does not exist`);
const config = readYaml(join(CLAIMS, 'config.yml'));
if (!config) cannot('claims/config.yml cannot be read');
const MAX_AGE = config.max_age_days;
if (!Number.isInteger(MAX_AGE) || MAX_AGE < 1) cannot('claims/config.yml max_age_days must be a whole number of days');
const required = (config.required_pages ?? []).map(String);
if (!required.length) cannot('claims/config.yml required_pages is empty');

const registers = readdirSync(CLAIMS)
  .filter((f) => f.endsWith('.yml') && f !== 'config.yml')
  .sort()
  .map((f) => ({ file: `claims/${f}`, data: readYaml(join(CLAIMS, f)) }))
  .filter((r) => r.data);

const allFiles = walk(ROOT);
const requiredPages = allFiles
  .filter((f) => f.endsWith('.html') && !f.startsWith('public/'))
  .filter((f) => required.some((p) => pathMatcher(p)(f)));

// ---- what the push changed -------------------------------------------------------------

/** The packages whose entry differs between two commits: a dependency range in
 *  package.json, or any field of a node_modules/<name> entry in package-lock.json. */
function packagesChanged(from, to) {
  const json = (rev, file) => {
    try { return JSON.parse(git('show', `${rev}:${file}`)); } catch { return {}; }
  };
  const names = new Set();
  const differ = (a = {}, b = {}, nameOf) => {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) { const n = nameOf(k); if (n) names.add(n); }
    }
  };
  const [pa, pb] = [json(from, 'package.json'), json(to, 'package.json')];
  for (const field of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) differ(pa[field], pb[field], (k) => k);
  const [la, lb] = [json(from, 'package-lock.json'), json(to, 'package-lock.json')];
  differ(la.packages, lb.packages, (k) => (k.includes('node_modules/') ? k.slice(k.lastIndexOf('node_modules/') + 13) : null));
  return [...names].sort();
}

let changed = null; // repository paths
let changedPackages = []; // package names whose entry in package.json / package-lock.json changed
let pushDate = opt('--push-date');
if (opt('--changed') !== undefined) {
  const items = opt('--changed').split(',').map((s) => s.trim()).filter(Boolean);
  changed = items.filter((s) => !s.startsWith('package:'));
  changedPackages = items.filter((s) => s.startsWith('package:')).map((s) => s.slice(8));
} else if (opt('--base') !== undefined) {
  let base = opt('--base');
  const head = opt('--head') ?? 'HEAD';
  try {
    if (/^0+$/.test(base)) base = git('rev-parse', `${head}^`); // a branch's first push: its last commit
    changed = git('diff', '--name-only', `${base}...${head}`).split('\n').filter(Boolean);
    if (changed.some((f) => f === 'package.json' || f === 'package-lock.json')) {
      changedPackages = packagesChanged(git('merge-base', base, head), head);
    }
    pushDate ??= utcDay(new Date(git('log', '-1', '--format=%cI', head)));
  } catch (e) {
    cannot(`git could not list the files changed from ${base} to ${head}: ${e.message.split('\n')[0]}`);
  }
}
if (changed && !pushDate) pushDate = TODAY;
if (pushDate && !DATE_RE.test(pushDate)) cannot(`push date ${pushDate} is not YYYY-MM-DD`);

// ---- the checks ------------------------------------------------------------------------

let total = 0;
let sourced = 0;
const unsourced = [];
const perPage = [];
const seenPages = new Set();
const seenIds = new Map();

for (const { file, data } of registers) {
  const page = String(data.page ?? '');
  if (!page) { fail(file, 'names no page'); continue; }
  if (seenPages.has(page)) fail(file, `a second register for ${page}`);
  seenPages.add(page);
  const pagePath = join(ROOT, page);
  if (!existsSync(pagePath)) { fail(file, `names ${page}, which does not exist`); continue; }
  if (!Array.isArray(data.claims)) { fail(file, 'claims must be a list'); continue; }
  const html = readFileSync(pagePath, 'utf8');
  const blocks = pageBlocks(html);
  const registered = [];
  let pageUnsourced = 0;

  for (const [i, c] of data.claims.entries()) {
    const id = c?.id != null ? String(c.id) : null;
    const where = `${file} ${id ?? `claims[${i}]`}`;
    if (!id) { fail(where, 'has no id'); continue; }
    if (seenIds.has(id)) fail(where, `id is also used in ${seenIds.get(id)}`);
    seenIds.set(id, file);
    total += 1;
    const sentence = normalize(c.sentence ?? '');
    if (!sentence) { fail(where, 'has no sentence'); continue; }
    registered.push({ id, sentence });
    if (!blocks.some((b) => b.includes(sentence))) {
      fail(where, `the sentence is no longer on ${page} word for word; re-check the claim and update the register: "${clip(sentence)}"`);
    }

    const deps = (c.depends_on ?? []).map(String);
    for (const d of deps) {
      if (d.startsWith('package:')) continue;
      if (d.startsWith('/') || d.split('/').includes('..')) fail(where, `depends_on ${d} must be a path inside the repository`);
      else if (!allFiles.some((f) => pathMatcher(d)(f))) fail(where, `depends_on ${d} matches no file in the repository`);
    }
    const hit = changed
      ? [
        ...changed.filter((f) => deps.some((d) => !d.startsWith('package:') && pathMatcher(d)(f))),
        ...changedPackages.filter((p) => deps.includes(`package:${p}`)).map((p) => `package:${p}`),
      ]
      : [];

    const status = String(c.status ?? '');
    if (status === 'UNSOURCED') {
      if (c.checked_on != null) fail(where, 'an UNSOURCED claim has checked_on: null (it has not been checked)');
      unsourced.push({ id, file, sentence });
      pageUnsourced += 1;
      if (hit.length) notes.push(`${where}: UNSOURCED, and ${hit.join(', ')} changed in this push`);
      continue;
    }
    if (status !== 'SOURCED') { fail(where, `status must be SOURCED or UNSOURCED, not ${JSON.stringify(c.status ?? null)}`); continue; }
    if (!c.source || !String(c.source).trim()) fail(where, 'a SOURCED claim needs a source');
    const checked = c.checked_on instanceof Date ? utcDay(c.checked_on) : c.checked_on;
    if (typeof checked !== 'string' || !DATE_RE.test(checked)) { fail(where, 'checked_on must be a date (YYYY-MM-DD)'); continue; }
    sourced += 1;
    const age = daysBetween(checked, TODAY);
    if (age < 0) fail(where, `checked_on ${checked} is after today (${TODAY})`);
    else if (age > MAX_AGE) fail(where, `checked_on ${checked} is ${age} days before today (limit ${MAX_AGE}); re-check the claim against its source and set checked_on`);
    if (hit.length && checked < pushDate) {
      fail(where, `depends on ${hit.join(', ')}, which this push changed (${pushDate}), but was last checked on ${checked}; re-check the claim and set checked_on`);
    }
  }
  perPage.push(`${page} ${data.claims.length} (${pageUnsourced} UNSOURCED)`);

  // Claim markers.
  const ids = new Set(registered.map((r) => r.id));
  for (const m of html.matchAll(/\bdata-claim\s*=\s*["']([^"']*)["']/g)) {
    if (!ids.has(m[1])) fail(file, `${page} marks data-claim="${m[1]}", which has no entry`);
  }
  const missing = detect(blocks, { names: (data.names ?? []).map(String), quoted: data.quoted === true })
    .filter(({ sentence }) => !registered.some((r) => r.sentence.includes(sentence)));
  if (DETECT === page) {
    for (const { sentence } of missing) {
      process.stdout.write(`  - id: TODO\n    sentence: ${JSON.stringify(sentence)}\n    status: UNSOURCED\n    source: null\n    depends_on: []\n    checked_on: null\n`);
    }
  }
  for (const { sentence, why } of missing) fail(file, `${page} has a sentence ${why} with no entry: "${clip(sentence)}"`);
}

for (const p of requiredPages) {
  if (!seenPages.has(p)) fail('claims/config.yml', `${p} is a counterparty-facing page with no register in claims/`);
}
if (DETECT !== undefined) process.exit(0);

// ---- report ----------------------------------------------------------------------------

for (const n of notes) process.stdout.write(`note  ${n}\n`);
for (const p of perPage) process.stdout.write(`page  ${p}\n`);
if (unsourced.length) {
  process.stdout.write(`UNSOURCED ${unsourced.length} claim(s): not a failure, still to be checked against a source${LIST_UNSOURCED ? ':' : ' (--list-unsourced lists them)'}\n`);
  if (LIST_UNSOURCED) for (const u of unsourced) process.stdout.write(`  ${u.id}: ${clip(u.sentence, 100)}\n`);
}
const scope = changed
  ? `; push of ${pushDate} changed ${changed.length} file(s)${changedPackages.length ? ` and package(s) ${changedPackages.join(', ')}` : ''}`
  : '; no push given, so the dependency rule did not run';
const summary = `${seenPages.size} page(s), ${total} claim(s): ${sourced} SOURCED, ${unsourced.length} UNSOURCED; today ${TODAY}${scope}`;
if (failures.length) {
  for (const f of failures) process.stdout.write(`FAIL  ${f}\n`);
  process.stdout.write(`FAIL  claims: ${failures.length} failure(s); ${summary}\n`);
  process.exit(1);
}
process.stdout.write(`PASS  claims: ${summary}\n`);
