// Tests for scripts/check-claims.mjs (L-03, R438): the three binary proofs of the prompt
// (the filled register passes; a claim checked 31 days ago fails; a changed dependency
// without a fresh checked_on fails), the git path of the dependency rule, and the reading
// of a page into sentences and claim markers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { detect, pageBlocks, sentences } from './claims-lib.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = join(ROOT, 'scripts', 'check-claims.mjs');
const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });

// The newest checked_on in the register: "today" for the tests, so they hold on any later day.
function newestCheck(dir = join(ROOT, 'claims')) {
  let newest = '0000-00-00';
  for (const f of ['evidence-for-justt.yml', 'scorecard-agent-log-tampering.yml', 'evidence.yml']) {
    for (const c of YAML.parse(readFileSync(join(dir, f), 'utf8')).claims) {
      if (c.checked_on && String(c.checked_on) > newest) newest = String(c.checked_on);
    }
  }
  return newest;
}
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

// A copy of claims/ with one claim's fields changed.
function claimsWith(file, id, change) {
  const dir = mkdtempSync(join(tmpdir(), 'claims-'));
  cpSync(join(ROOT, 'claims'), dir, { recursive: true });
  const path = join(dir, file);
  const reg = YAML.parse(readFileSync(path, 'utf8'));
  const c = reg.claims.find((x) => x.id === id);
  assert.ok(c, `${id} is in ${file}`);
  Object.assign(c, change);
  writeFileSync(path, YAML.stringify(reg, { lineWidth: 0 }));
  return dir;
}

const TODAY = newestCheck();

test('proof 1: the filled register passes', () => {
  const r = run('--today', TODAY);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^PASS {2}claims: 9 page\(s\), \d+ claim\(s\)/m);
});

test('proof 2: a claim checked 31 days ago fails, and 30 days ago still passes', () => {
  const old = claimsWith('evidence-for-justt.yml', 'justt-024', { checked_on: addDays(TODAY, -31) });
  try {
    const r = run('--today', TODAY, '--claims', old);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /FAIL {2}claims\/evidence-for-justt\.yml justt-024: checked_on \S+ is 31 days before today \(limit 30\)/);
  } finally { rmSync(old, { recursive: true, force: true }); }
  const edge = claimsWith('evidence-for-justt.yml', 'justt-024', { checked_on: addDays(TODAY, -30) });
  try {
    assert.equal(run('--today', TODAY, '--claims', edge).status, 0);
  } finally { rmSync(edge, { recursive: true, force: true }); }
});

test('proof 3: a dependency changed in the push fails a claim checked before the push', () => {
  // ev-001 depends on public/evidence/examples/; the push is dated the day after its check.
  const push = addDays(TODAY, 1);
  const r = run('--today', push, '--push-date', push, '--changed', 'public/evidence/examples/we-4-1/we-4-1.json');
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stdout, /FAIL {2}claims\/evidence\.yml ev-001: depends on public\/evidence\/examples\/we-4-1\/we-4-1\.json, which this push changed/);
  // Re-checked on the push date: passes again for that claim.
  const fresh = claimsWith('evidence.yml', 'ev-001', { checked_on: push });
  try {
    const r2 = run('--today', push, '--push-date', push, '--changed', 'public/evidence/examples/we-4-1/we-4-1.json', '--claims', fresh);
    assert.doesNotMatch(r2.stdout, /ev-001: depends on/);
  } finally { rmSync(fresh, { recursive: true, force: true }); }
  // A file no claim depends on changes nothing.
  assert.equal(run('--today', push, '--push-date', push, '--changed', 'README-not-a-dependency.md').status, 0);
});

test('a package named in depends_on is caught when the push changes it', () => {
  const push = addDays(TODAY, 1);
  const r = run('--today', push, '--push-date', push, '--changed', 'package-lock.json,package:@headlessoracle/chirindo');
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stdout, /justt-024: depends on package:@headlessoracle\/chirindo/);
});

test('the git path: --base lists the push\'s files, and its date is the head commit\'s', () => {
  const dir = mkdtempSync(join(tmpdir(), 'claims-git-'));
  const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' });
  try {
    mkdirSync(join(dir, 'claims'));
    mkdirSync(join(dir, 'evidence', 'for'), { recursive: true });
    writeFileSync(join(dir, 'claims', 'config.yml'), 'max_age_days: 30\nrequired_pages:\n  - evidence/**/*.html\n');
    writeFileSync(join(dir, 'evidence', 'for', 'acme.html'), '<html><body><p>Prepared for the Acme team. Acme pays 5 USD.</p></body></html>');
    writeFileSync(join(dir, 'price.txt'), '5\n');
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ dependencies: { 'acme-sdk': '1.0.0', other: '2.0.0' } }));
    writeFileSync(join(dir, 'claims', 'acme.yml'), YAML.stringify({
      page: 'evidence/for/acme.html', names: ['Acme'], claims: [
        { id: 'a-3', sentence: 'Acme pays 5 USD.', status: 'SOURCED', source: 'sdk', depends_on: ['package:acme-sdk'], checked_on: '2026-12-01' },
        { id: 'a-4', sentence: 'Acme pays 5 USD.', status: 'SOURCED', source: 'sdk', depends_on: ['package:other'], checked_on: '2026-12-01' },
        { id: 'a-1', sentence: 'Prepared for the Acme team.', status: 'SOURCED', source: 'x', depends_on: [], checked_on: '2026-12-01' },
        { id: 'a-2', sentence: 'Acme pays 5 USD.', status: 'SOURCED', source: 'price.txt', depends_on: ['price.txt'], checked_on: '2026-12-01' },
      ],
    }));
    git('init', '-q');
    git('-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-q', '--allow-empty', '-m', 'empty');
    git('add', '.');
    const env = { ...process.env, GIT_COMMITTER_DATE: '2026-12-02T10:00:00Z', GIT_AUTHOR_DATE: '2026-12-02T10:00:00Z' };
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-q', '-m', 'one'], { cwd: dir, env });
    writeFileSync(join(dir, 'price.txt'), '6\n');
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ dependencies: { 'acme-sdk': '1.1.0', other: '2.0.0' } }));
    git('add', '.');
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-q', '-m', 'two'], { cwd: dir, env });
    const r = run('--root', dir, '--today', '2026-12-02', '--base', 'HEAD~1', '--head', 'HEAD');
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /a-2: depends on price\.txt, which this push changed \(2026-12-02\), but was last checked on 2026-12-01/);
    assert.doesNotMatch(r.stdout, /a-1: depends/);
    assert.match(r.stdout, /a-3: depends on package:acme-sdk, which this push changed/);
    assert.doesNotMatch(r.stdout, /a-4: depends/);
    // An all-zero base (a branch's first push) reads as the head's parent.
    assert.equal(run('--root', dir, '--today', '2026-12-02', '--base', '0'.repeat(40)).status, 1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('markers: an unregistered sentence naming the company, a changed sentence, and data-claim', () => {
  const dir = mkdtempSync(join(tmpdir(), 'claims-mark-'));
  try {
    mkdirSync(join(dir, 'claims'));
    mkdirSync(join(dir, 'evidence', 'for'), { recursive: true });
    writeFileSync(join(dir, 'claims', 'config.yml'), 'max_age_days: 30\nrequired_pages:\n  - evidence/**/*.html\n');
    writeFileSync(join(dir, 'evidence', 'for', 'acme.html'), '<p>Prepared for the Acme team. Acme agreed to it.</p><p data-claim="a-9">Ours is fast.</p><p>The tool says "it never fails at all".</p>');
    writeFileSync(join(dir, 'evidence', 'for', 'beta.html'), '<p>No register.</p>');
    writeFileSync(join(dir, 'claims', 'acme.yml'), YAML.stringify({
      page: 'evidence/for/acme.html', names: ['Acme'], quoted: true, claims: [
        { id: 'a-1', sentence: 'Prepared for the Acme team.', status: 'UNSOURCED', source: null, depends_on: [], checked_on: null },
        { id: 'a-2', sentence: 'Acme approved the page.', status: 'UNSOURCED', source: null, depends_on: [], checked_on: null },
      ],
    }));
    const r = run('--root', dir, '--today', '2026-12-02');
    assert.equal(r.status, 1);
    assert.match(r.stdout, /naming Acme with no entry: "Acme agreed to it\."/);
    assert.match(r.stdout, /a-2: the sentence is no longer on evidence\/for\/acme\.html word for word/);
    assert.match(r.stdout, /marks data-claim="a-9", which has no entry/);
    assert.match(r.stdout, /quoting a source with no entry: "The tool says "it never fails at all"\."/);
    assert.match(r.stdout, /evidence\/for\/beta\.html is a counterparty-facing page with no register/);
    assert.match(r.stdout, /UNSOURCED 2 claim\(s\)/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('reading a page: blocks, sentences and quotations', () => {
  const blocks = pageBlocks('<head><title>x</title></head><p>One <a href="#">link</a> here. Two&nbsp;&amp; three.</p><script>var a = "no";</script><li>e.g. this. And "a quote. Still quoted." Then.</li>');
  assert.deepEqual(blocks, ['One link here. Two & three.', 'e.g. this. And "a quote. Still quoted." Then.']);
  assert.deepEqual(sentences(blocks[0]), ['One link here.', 'Two & three.']);
  assert.deepEqual(sentences(blocks[1]), ['e.g. this.', 'And "a quote. Still quoted."', 'Then.']);
  assert.deepEqual(detect(blocks, { names: ['Two'], quoted: true }).map((d) => d.why), ['naming Two', 'quoting a source']);
  // A name inside a longer word is not a match.
  assert.equal(detect(['Justtify this.'], { names: ['Justt'] }).length, 0);
});
