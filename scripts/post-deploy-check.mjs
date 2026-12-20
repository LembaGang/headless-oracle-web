#!/usr/bin/env node
/**
 * post-deploy-check.mjs: after `wrangler pages deploy`, ask the live site whether it
 * now serves this build. Used by .github/workflows/deploy.yml; runnable by hand too.
 *
 * WHAT IT CHECKS, against BASE (default https://headlessoracle.com):
 *   - the home page, and every page whose source changed in this deploy (at most 10,
 *     from CHANGED_FILES, leaving out paths the API worker serves in front of Pages):
 *     final status 200 after redirects, and the body carries the
 *     built page's own <title>. The body is also compared byte for byte with dist/;
 *     a difference is reported as a NOTE, not a failure, because Cloudflare zone
 *     features (email obfuscation, analytics) may rewrite served HTML.
 *   - /index.md: byte-identical to dist/index.md. Nothing rewrites markdown, so this
 *     one is exact and fails on any difference.
 * Which deployment production points at is checked separately, through the Pages API,
 * in the workflow; this script only reads public URLs and needs no credential.
 *
 * Inputs (environment):
 *   BASE           site origin, default https://headlessoracle.com
 *   DIST           build directory, default dist
 *   CHANGED_FILES  repository paths changed by this deploy, separated by whitespace
 *   TRIES          attempts per URL, 10 s apart, default 12 (two minutes)
 *
 * Exit codes: 0 every check passed; 1 at least one failed (each is listed).
 */

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const BASE = (process.env.BASE || 'https://headlessoracle.com').replace(/\/+$/, '');
const DIST = process.env.DIST || 'dist';
const TRIES = Math.max(1, parseInt(process.env.TRIES || '12', 10) || 12);
const WAIT_MS = parseInt(process.env.WAIT_MS || '10000', 10);
const MAX_CHANGED = 10;
// Paths the API worker answers on headlessoracle.com in front of Pages (routes in
// headless-oracle-v5 wrangler.toml), so the live page there is not this build's file.
const WORKER_SHADOWED = ['docs/integrations/', 'docs/specifications/'];

const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** dist-relative .html path -> URL path the site serves it at. */
export function urlPathFor(distPath) {
	if (distPath === 'index.html') return '/';
	if (distPath.endsWith('/index.html')) return `/${distPath.slice(0, -'index.html'.length)}`;
	return `/${distPath.slice(0, -'.html'.length)}`;
}

/** Changed repository paths -> dist-relative pages to check (home page always first). */
export function pagesFor(changedFiles, dist = DIST) {
	const pages = ['index.html'];
	for (const raw of changedFiles) {
		const f = raw.trim().replace(/^public\//, '');
		if (!f.endsWith('.html') || f === '404.html' || pages.includes(f)) continue;
		if (WORKER_SHADOWED.some((prefix) => f.startsWith(prefix))) continue;
		if (!existsSync(join(dist, f))) continue;
		if (pages.length > MAX_CHANGED) break;
		pages.push(f);
	}
	return pages;
}

function titleOf(html) {
	const m = /<title>([\s\S]*?)<\/title>/i.exec(html);
	return m ? m[1].trim() : null;
}

async function fetchBytes(url) {
	try {
		const res = await fetch(url, { redirect: 'follow', headers: { 'cache-control': 'no-cache' }, signal: AbortSignal.timeout(20000) });
		return { status: res.status, body: Buffer.from(await res.arrayBuffer()) };
	} catch (e) {
		return { status: 0, body: Buffer.alloc(0), error: e instanceof Error ? e.message : String(e) };
	}
}

async function checkPage(distPath) {
	const built = readFileSync(join(DIST, distPath));
	const title = titleOf(built.toString('utf8'));
	const url = `${BASE}${urlPathFor(distPath)}`;
	let last = null;
	for (let i = 1; i <= TRIES; i++) {
		last = await fetchBytes(url);
		const text = last.body.toString('utf8');
		if (last.status === 200 && (!title || text.includes(title))) {
			const same = sha(last.body) === sha(built);
			return {
				ok: true,
				line: `PASS  ${url} 200, title present${same ? ', byte-identical to the build' : ''}`,
				note: same ? null : `NOTE  ${url} differs from dist/${distPath} byte for byte (title matches; zone rewrites are the usual cause)`,
			};
		}
		if (i < TRIES) await sleep(WAIT_MS);
	}
	const why = last.status !== 200 ? `status ${last.status}${last.error ? ` (${last.error})` : ''}` : `200 but the built title "${title}" is not in the body`;
	return { ok: false, line: `FAIL  ${url} ${why} after ${TRIES} tries` };
}

async function checkMarkdown() {
	const file = join(DIST, 'index.md');
	if (!existsSync(file)) return { ok: false, line: `FAIL  ${file} is missing from the build` };
	const want = sha(readFileSync(file));
	const url = `${BASE}/index.md`;
	let last = null;
	for (let i = 1; i <= TRIES; i++) {
		last = await fetchBytes(url);
		if (last.status === 200 && sha(last.body) === want) return { ok: true, line: `PASS  ${url} byte-identical to dist/index.md` };
		if (i < TRIES) await sleep(WAIT_MS);
	}
	return { ok: false, line: `FAIL  ${url} ${last.status === 200 ? 'differs from dist/index.md' : `status ${last.status}`} after ${TRIES} tries` };
}

async function main() {
	const changed = (process.env.CHANGED_FILES || '').split(/\s+/).filter(Boolean);
	const pages = pagesFor(changed);
	console.log(`post-deploy-check: ${BASE}; pages: ${pages.map(urlPathFor).join(' ')}`);
	const results = [];
	for (const p of pages) results.push(await checkPage(p));
	results.push(await checkMarkdown());
	for (const r of results) {
		console.log(r.line);
		if (r.note) console.log(r.note);
	}
	const failed = results.filter((r) => !r.ok).length;
	console.log(failed ? `post-deploy-check: ${failed} FAILED` : 'post-deploy-check: all passed');
	return failed ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await main();
