#!/usr/bin/env node
/**
 * check-prices.mjs — publish gate for price drift between the built pricing page
 * and the live pricing API.
 *
 * WHY THIS EXISTS: every price on pricing.html is a literal in the markup (agents and
 * crawlers read HTML, so injecting them at runtime is not an option). Literals drift.
 * The worker is the single source of truth for what a plan actually costs; this script
 * refuses to let a page ship that disagrees with it.
 *
 * The API serves its offerings in two shapes and this reads both:
 *   api.tiers[]            {id, price_usd|price_usdc, price_label, calls_per_day}
 *   api.referee.services[] {plan, name, usd, cycle}   — plus referee.neutrality and
 *                                                       referee.introductory_until
 *
 * Three states, three exit codes:
 *   0  MATCH                          — every plan the API knows agrees with the page
 *   1  MISMATCH <field> page=<a> api=<b>  — first disagreement, named
 *   3  REFEREE_SECTION_ABSENT_FROM_API — the four paid services are on the page but
 *                                        the API carries no referee.services[] block.
 *                                        Not a mismatch. Still blocks publish: shipping
 *                                        a page that advertises services the API cannot
 *                                        sell is the worse failure. The gate opens by
 *                                        itself once the worker deploys. A referee
 *                                        block that is PRESENT but missing one of the
 *                                        four is a mismatch, not an absence.
 *   2  usage / fetch / parse error
 *
 * Usage:
 *   node scripts/check-prices.mjs [--page=dist/pricing.html] [--api=https://headlessoracle.com/v5/pricing]
 *     [--offer-pages=dist/index.html,dist/pricing.html,dist/witness.html]   JSON-LD Offers held to the API too
 *     [--plan-rows=dist/pricing.md:complete,dist/docs.md,dist/docs.html]     "Plan id" tables held to the API too
 *     [--market-pages=dist/pricing/market-state.html]   market-state cards held to the API too (B-482)
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const DEFAULT_PAGE = 'dist/pricing.html';
const DEFAULT_API = 'https://headlessoracle.com/v5/pricing';

const EXIT_MATCH = 0;
const EXIT_MISMATCH = 1;
const EXIT_ERROR = 2;
const EXIT_REFEREE_ABSENT = 3;

/**
 * The four paid services /pricing sells (B-482, plan of 11 Nov 2026): grading and the
 * outside checkpoint. Absence of any of these from the page is a page defect. The
 * dispute packages (dispute, dispute_note) are not sold from the page; the worker still
 * lists them in referee.services[], and their absence from the page is not a mismatch.
 */
const REFEREE_PLANS = [
  'conformance_entry',
  'regrade',
  'custody_90d',
  'custody_1y',
];

/** Byte-exact neutrality rule. Paraphrase is a defect, not a style choice. */
const NEUTRALITY_RULE =
  'A paid entry buys the run and the published record, never the verdict. Every entry ' +
  'carries an Interests section: Headless Oracle wrote the test, makes Chirindo, one of the tools that can be tested, and runs a witness service; ' +
  'independence is not claimed; recomputability from pinned bytes is claimed; the text ' +
  'and the implementation are scored separately; a finding stands until its author ' +
  'corrects the record, and the correction is published beside it. Verification of any ' +
  'receipt is free, always.';

/**
 * Report a terminal state and unwind. Deliberately NOT process.exit(): calling it while
 * undici still holds a keep-alive socket trips a libuv assertion on Windows and the
 * shell sees 127 instead of the gate's own code. main() sets process.exitCode and lets
 * the event loop drain.
 */
class Gate extends Error {
  constructor(code, lines) {
    super(Array.isArray(lines) ? lines[0] : lines);
    this.code = code;
    this.lines = Array.isArray(lines) ? lines : [lines];
  }
}

function fail(code, lines) {
  throw new Gate(code, lines);
}

function arg(name, fallback) {
  const hit = process.argv.slice(2).find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}

/**
 * Walk forward from the opening tag of a data-price-item element and return its full
 * outerHTML, counting nested <div> depth. Regex alone cannot find the close.
 */
function sliceElement(html, openIdx) {
  const tagEnd = html.indexOf('>', openIdx);
  if (tagEnd === -1) return null;
  let depth = 1;
  const re = /<(\/?)div\b/gi;
  re.lastIndex = tagEnd + 1;
  let m;
  while ((m = re.exec(html)) !== null) {
    depth += m[1] === '/' ? -1 : 1;
    if (depth === 0) return html.slice(openIdx, m.index);
  }
  return null;
}

function attr(tag, name) {
  const m = tag.match(new RegExp(`\\b${name}="([^"]*)"`));
  return m ? m[1] : null;
}

/** Normalise "$2,500" / "2500" / "0.001" to a Number. */
function money(s) {
  if (s === null || s === undefined) return null;
  const n = Number(String(s).replace(/[$,]/g, ''));
  return Number.isFinite(n) ? n : null;
}

function parsePage(html) {
  const items = [];
  const openRe = /<div\b[^>]*\bdata-price-item\b[^>]*>/gi;
  let m;
  while ((m = openRe.exec(html)) !== null) {
    const openTag = m[0];
    const block = sliceElement(html, m.index);
    if (block === null) {
      fail(EXIT_ERROR, `ERROR unclosed data-price-item element for plan=${attr(openTag, 'data-plan')}`);
    }
    // Every "$N" the reader actually sees inside this card.
    const visible = (block.match(/\$[\d,]+(?:\.\d+)?/g) || []).map(money);
    items.push({
      plan: attr(openTag, 'data-plan'),
      price: money(attr(openTag, 'data-price-usd')),
      cycle: attr(openTag, 'data-cycle'),
      callsPerDay: attr(openTag, 'data-calls-per-day'),
      introductoryUntil: attr(openTag, 'data-introductory-until'),
      visible,
    });
  }
  return items;
}

/** Derive the billing cycle from the API's price_label. */
function apiCycle(tier) {
  const label = String(tier.price_label || '').toLowerCase();
  if (/one-?time/.test(label)) return 'one-time';
  if (/request/.test(label)) return 'request';
  if (/month/.test(label)) return 'month';
  if (money(tier.price_usd) === 0) return 'free';
  return 'unknown';
}

function apiPrice(tier) {
  if (tier.price_usd !== undefined && tier.price_usd !== null) return money(tier.price_usd);
  if (tier.price_usdc !== undefined && tier.price_usdc !== null) return money(tier.price_usdc);
  return null;
}

/**
 * The referee services do not ship as tiers. The worker serves them under
 * `referee.services[]` as {plan, name, usd, cycle}, where `usd` is a decimal string
 * ("2500.00") and `cycle` is null for a one-time charge or {interval, frequency} for a
 * subscription. Normalise them onto the same {price, cycle} shape the tier comparison
 * already uses, so every existing check applies to the six unchanged.
 *
 * A frequency other than 1 is deliberately NOT flattened to the bare interval: an API
 * billing every 3 months yields "3-month", which will not match a page saying "month".
 * That is a real disagreement and should be loud.
 */
function refereeCycle(service) {
  if (service.cycle === null || service.cycle === undefined) return 'one-time';
  const { interval, frequency } = service.cycle;
  if (frequency === undefined || frequency === null || Number(frequency) === 1) {
    return String(interval);
  }
  return `${frequency}-${interval}`;
}

/** Unified plan -> {price, cycle, source} map across tiers[] and referee.services[]. */
function buildApiPlans(api, refereeBlock) {
  const byPlan = new Map();
  for (const tier of api.tiers) {
    byPlan.set(tier.id, { price: apiPrice(tier), cycle: apiCycle(tier), source: 'tiers' });
  }
  if (refereeBlock) {
    for (const service of refereeBlock.services) {
      byPlan.set(service.plan, {
        price: money(service.usd),
        cycle: refereeCycle(service),
        source: 'referee.services',
      });
    }
  }
  return byPlan;
}

async function main() {
  const pagePath = resolve(arg('page', DEFAULT_PAGE));
  const apiUrl = arg('api', DEFAULT_API);
  const offerPages = arg('offer-pages', DEFAULT_OFFER_PAGES.join(',')).split(',').filter(Boolean);
  const planRowFiles = arg('plan-rows', DEFAULT_PLAN_ROW_FILES.join(',')).split(',').filter(Boolean);
  const marketPages = arg('market-pages', DEFAULT_MARKET_PAGES.join(',')).split(',').filter(Boolean);

  let html;
  try {
    html = readFileSync(pagePath, 'utf8');
  } catch (e) {
    fail(EXIT_ERROR, `ERROR cannot read built page ${pagePath} — run \`npm run build\` first (${e.code})`);
  }

  let api;
  try {
    const res = await fetch(apiUrl, { headers: { accept: 'application/json' } });
    if (!res.ok) fail(EXIT_ERROR, `ERROR ${apiUrl} returned HTTP ${res.status}`);
    api = await res.json();
  } catch (e) {
    if (e instanceof Gate) throw e;
    fail(EXIT_ERROR, `ERROR cannot fetch ${apiUrl} — ${e.message}`);
  }

  const tiers = Array.isArray(api.tiers) ? api.tiers : [];
  if (tiers.length === 0) fail(EXIT_ERROR, `ERROR ${apiUrl} carried no tiers`);

  // The referee block is optional by design: its absence is state 3, not an error.
  const refereeBlock =
    api.referee && Array.isArray(api.referee.services) && api.referee.services.length > 0
      ? api.referee
      : null;

  const pageItems = parsePage(html);
  if (pageItems.length === 0) {
    fail(EXIT_ERROR, `ERROR no data-price-item elements found in ${pagePath}`);
  }

  // --- Page integrity: the things a price check alone would not notice ---------------

  if (/\bpri_/.test(html)) {
    const bad = (html.match(/\bpri_[A-Za-z0-9_]*/) || [])[0];
    fail(EXIT_MISMATCH, `MISMATCH price_id_leaked page=${bad} api=<worker holds price ids, page must not>`);
  }

  // The rule is checked against two independent authorities: the constant above (which
  // catches the API and the page drifting together) and the worker's own
  // referee.neutrality (which catches the page and the constant drifting together).
  // Either direction is a mismatch.
  if (!html.includes(NEUTRALITY_RULE)) {
    fail(EXIT_MISMATCH, 'MISMATCH neutrality_rule page=<altered or absent> api=<canonical constant>');
  }

  if (refereeBlock) {
    if (typeof refereeBlock.neutrality !== 'string' || refereeBlock.neutrality.length === 0) {
      fail(EXIT_MISMATCH, 'MISMATCH neutrality_rule page=<present> api=<referee.neutrality missing>');
    }
    if (refereeBlock.neutrality !== NEUTRALITY_RULE) {
      fail(
        EXIT_MISMATCH,
        `MISMATCH neutrality_rule page=<canonical constant> api=<differs from constant, ${refereeBlock.neutrality.length} chars>`,
      );
    }
    if (!html.includes(refereeBlock.neutrality)) {
      fail(EXIT_MISMATCH, 'MISMATCH neutrality_rule page=<does not carry api referee.neutrality> api=<referee.neutrality>');
    }
  }

  for (const plan of REFEREE_PLANS) {
    if (!pageItems.some((i) => i.plan === plan)) {
      fail(EXIT_MISMATCH, `MISMATCH referee_service_missing page=<absent> api=${plan}`);
    }
  }

  // --- Introductory window ------------------------------------------------------------
  // The introductory window was dropped at the end of 2026; the prices stayed. The worker
  // sends introductory_until: null and the page carries no date. If either side ever gives
  // a date again, the other must give the same one.

  if (refereeBlock) {
    const apiUntil = refereeBlock.introductory_until ?? null;
    for (const item of pageItems.filter((i) => REFEREE_PLANS.includes(i.plan))) {
      if ((item.introductoryUntil ?? null) !== apiUntil) {
        fail(
          EXIT_MISMATCH,
          `MISMATCH introductory_until page=${item.introductoryUntil || '<missing>'} api=${apiUntil} (plan ${item.plan})`,
        );
      }
    }
  }

  // --- The visible figure must agree with the machine-readable attribute -------------
  // Without this, someone edits the big "$99" and leaves data-price-usd="99", and the
  // check stays green while the page lies.

  for (const item of pageItems) {
    if (item.price === null) {
      fail(EXIT_MISMATCH, `MISMATCH ${item.plan}.data-price-usd page=<missing> api=<required>`);
    }
    if (item.price > 0 && !item.visible.includes(item.price)) {
      fail(
        EXIT_MISMATCH,
        `MISMATCH ${item.plan}.visible_price page=${JSON.stringify(item.visible)} api=${item.price} (attribute and printed figure disagree)`,
      );
    }
  }

  // --- Page vs API ------------------------------------------------------------------

  const apiByPlan = buildApiPlans(api, refereeBlock);
  const tierById = new Map(tiers.map((t) => [t.id, t]));
  const absentFromApi = [];

  for (const item of pageItems) {
    const offering = apiByPlan.get(item.plan);
    if (!offering) {
      absentFromApi.push(item.plan);
      continue;
    }
    if (offering.price !== item.price) {
      fail(EXIT_MISMATCH, `MISMATCH ${item.plan}.price page=${item.price} api=${offering.price}`);
    }
    if (offering.cycle !== item.cycle) {
      fail(EXIT_MISMATCH, `MISMATCH ${item.plan}.cycle page=${item.cycle} api=${offering.cycle}`);
    }
    // B-113: the allowance is a literal on the page; the worker derives it from one
    // constant. This is what stops the two drifting apart. Tier-only — referee services
    // carry no per-day allowance.
    const tier = tierById.get(item.plan);
    if (tier && item.callsPerDay !== null && tier.calls_per_day !== undefined && tier.calls_per_day !== null) {
      if (Number(item.callsPerDay) !== Number(tier.calls_per_day)) {
        fail(
          EXIT_MISMATCH,
          `MISMATCH ${item.plan}.calls_per_day page=${item.callsPerDay} api=${tier.calls_per_day}`,
        );
      }
    }
  }

  // A referee block that is present but incomplete is a disagreement, not an absence.
  // Only a wholly absent referee block is state 3.
  if (refereeBlock) {
    const missing = absentFromApi.filter((p) => REFEREE_PLANS.includes(p));
    if (missing.length > 0) {
      fail(
        EXIT_MISMATCH,
        `MISMATCH referee_service_missing_from_api page=${missing[0]} api=<referee.services present but does not offer it>`,
      );
    }
  }

  const unexpectedAbsent = absentFromApi.filter((p) => !REFEREE_PLANS.includes(p));
  if (unexpectedAbsent.length > 0) {
    fail(EXIT_MISMATCH, `MISMATCH unknown_plan page=${unexpectedAbsent[0]} api=<not offered>`);
  }

  const checked = pageItems.filter((i) => apiByPlan.has(i.plan)).map((i) => i.plan);

  // --- JSON-LD offers on the other pages -----------------------------------------------
  const offerLines = checkOfferPages(offerPages, tiers);

  // --- "Plan id" tables in the Markdown twins and /docs (W5) ---------------------------
  const rowLines = checkPlanRows(planRowFiles, { tiers, refereeBlock, apiByPlan, pageItems });

  // --- B-482: the market-state plans have their own page --------------------------------
  const marketLines = checkMarketPages(marketPages, apiByPlan, tierById);

  if (absentFromApi.length > 0) {
    return {
      code: EXIT_REFEREE_ABSENT,
      lines: [
        `REFEREE_SECTION_ABSENT_FROM_API missing=${absentFromApi.join(',')}`,
        `  ${checked.length} API plans checked and in agreement: ${checked.join(', ')}`,
        `  The four paid services are on the page and priced, but ${apiUrl} carries`,
        '  no referee.services[] block. Publish stays blocked until the worker deploy',
        '  lands, so that the page and the API go live together.',
      ],
    };
  }

  return {
    code: EXIT_MATCH,
    lines: [
      `MATCH ${checked.length} plans agree between ${pagePath} and ${apiUrl}`,
      `  ${checked.join(', ')}`,
      ...offerLines,
      ...rowLines,
      ...marketLines,
    ],
  };
}

/**
 * Files carrying a table with a "Plan id" column (W5: the Markdown twins and the Witness
 * quickstart in /docs). Every body row of such a table must name a plan the API offers,
 * in backticks (Markdown) or <code> (HTML), and every figure in the row must be the API's:
 * each "$N", the billing cycle, "N new checkpoints" against checkpoints_per_day, "N calls/day"
 * against calls_per_day and "N calls" against calls. `:complete` also requires a row for
 * every data-price-item plan on the pricing page, the neutrality rule verbatim, and the
 * introductory date wherever a listed plan has one. A listed file with no such table fails.
 */
const DEFAULT_PLAN_ROW_FILES = ['dist/pricing.md:complete', 'dist/docs.md', 'dist/docs.html', 'dist/pricing/market-state.md'];

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function longDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** { tables, rows: [{ text, ids }] } for every table whose header has a "Plan id" column. */
function planRows(src, isHtml) {
  const rows = [];
  let tables = 0;
  if (isHtml) {
    for (const t of src.matchAll(/<table\b[\s\S]*?<\/table>/gi)) {
      const ths = [...t[0].matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map((m) => pageText(m[1]).trim());
      if (!ths.includes('Plan id')) continue;
      tables++;
      for (const tr of t[0].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
        if (/<th\b/i.test(tr[1])) continue;
        rows.push({ text: pageText(tr[1]).trim(), ids: [...tr[1].matchAll(/<code>([^<]+)<\/code>/g)].map((m) => m[1]) });
      }
    }
    return { tables, rows };
  }
  let inTable = false;
  const lines = src.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith('|')) {
      inTable = false;
      continue;
    }
    if (!inTable) {
      const cells = line.split('|').slice(1, -1).map((c) => c.trim());
      inTable = cells.includes('Plan id') && /^\|[\s|:-]+\|$/.test((lines[i + 1] || '').trim());
      if (inTable) {
        tables++;
        i++; // the |---| separator
      }
      continue;
    }
    rows.push({ text: line, ids: [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1]) });
  }
  return { tables, rows };
}

function checkPlanRows(specs, { tiers, refereeBlock, apiByPlan, pageItems }) {
  const lines = [];
  const services = refereeBlock ? refereeBlock.services : [];
  for (const spec of specs) {
    const [file, mode] = spec.split(':');
    let src;
    try {
      src = readFileSync(resolve(file), 'utf8');
    } catch (e) {
      fail(EXIT_ERROR, `ERROR cannot read ${file} for its plan rows (${e.code})`);
    }
    const { tables, rows } = planRows(src, file.endsWith('.html'));
    if (tables === 0 || rows.length === 0) {
      fail(EXIT_MISMATCH, `MISMATCH plan_rows page=${file}:<no "Plan id" table> api=<at least one expected>`);
    }
    const named = [];
    const until = new Set();
    for (const row of rows) {
      const id = row.ids.find((x) => apiByPlan.has(x) || tiers.some((t) => t.id === x || t.plan === x));
      if (!id) {
        fail(EXIT_MISMATCH, `MISMATCH plan_row_id page=${file}:"${row.text.slice(0, 60)}" api=<no plan with id ${row.ids[0] ?? '<none>'}>`);
      }
      named.push(id);
      // A checkout plan (custody_90d) and its tier (evidence_starter) are one offering.
      const tier = tiers.find((t) => t.id === id) || tiers.find((t) => t.plan === id);
      const service = services.find((s) => s.plan === id);
      const offering = apiByPlan.get(id);
      const price = offering ? offering.price : apiPrice(tier);
      const cycle = offering ? offering.cycle : tier.interval || (price === 0 ? 'free' : 'unknown');
      const text = row.text.replace(/&nbsp;|&#160;/g, ' ');

      const shown = (text.match(/\$[\d,]+(?:\.\d+)?/g) || []).map(money);
      if (!shown.includes(price) || shown.some((v) => v !== price)) {
        fail(EXIT_MISMATCH, `MISMATCH ${id}.row_price page=${file}:${JSON.stringify(shown)} api=${price}`);
      }
      const cycleRe = { month: /\/\s*month\b/, 'one-time': /\bone-time\b/, request: /\/\s*request\b/ }[cycle];
      if (price > 0 && cycleRe && !cycleRe.test(text)) {
        fail(EXIT_MISMATCH, `MISMATCH ${id}.row_cycle page=${file}:<no ${cycle}> api=${cycle}`);
      }
      const figure = (re) => {
        const m = text.match(re);
        return m ? money(m[1]) : null;
      };
      const quotas = [
        ['checkpoints_per_day', /(\d[\d,]*) new checkpoints/],
        ['calls_per_day', /(\d[\d,]*) (?:API )?calls\/day/],
        ['calls', /(\d[\d,]*) (?:API )?calls\b(?!\/)/],
      ];
      for (const [field, re] of quotas) {
        if (typeof tier?.[field] !== 'number') continue;
        // The free row may state no figure at all and name where the current ones are.
        if (price === 0 && field === 'checkpoints_per_day' && !/\d{3}/.test(text.replace(/\(https?:[^)]*\)/g, '')) && /daily limits/.test(text) && /current figures/.test(text)) continue;
        if (figure(re) !== tier[field]) fail(EXIT_MISMATCH, `MISMATCH ${id}.row_${field} page=${file}:${figure(re)} api=${tier[field]}`);
      }
      const u = tier?.introductory_until || (service && refereeBlock.introductory_until);
      if (u) until.add(u);
    }
    if (mode === 'complete') {
      const missing = pageItems.map((i) => i.plan).filter((p) => !named.includes(p));
      if (missing.length) {
        fail(EXIT_MISMATCH, `MISMATCH plan_rows_incomplete page=${file}:<no row for ${missing.join(',')}> api=<on the pricing page>`);
      }
      if (!src.includes(NEUTRALITY_RULE)) {
        fail(EXIT_MISMATCH, `MISMATCH neutrality_rule page=${file}:<altered or absent> api=<canonical constant>`);
      }
      for (const d of until) {
        if (!src.includes(`until ${longDate(d)}`)) {
          fail(EXIT_MISMATCH, `MISMATCH introductory_until page=${file}:<no "until ${longDate(d)}"> api=${d}`);
        }
      }
    }
    lines.push(`  plan rows agree in ${file}: ${named.join(', ')}`);
  }
  return lines;
}

/**
 * Pages whose JSON-LD Offers are held to the API. Agents and answer engines read these
 * prices without ever opening /pricing, so a stale literal there misleads exactly them.
 * Every Offer must carry a `sku` naming an API tier id; a listed page with no Offers fails.
 */
const DEFAULT_OFFER_PAGES = ['dist/index.html', 'dist/pricing.html', 'dist/witness.html'];

function jsonLdBlocks(html, page) {
  const out = [];
  for (const m of html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      out.push(JSON.parse(m[1]));
    } catch (e) {
      fail(EXIT_MISMATCH, `MISMATCH jsonld_unparseable page=${page} api=<n/a> (${e.message})`);
    }
  }
  return out;
}

function collectOffers(node, out) {
  if (Array.isArray(node)) node.forEach((n) => collectOffers(n, out));
  else if (node && typeof node === 'object') {
    if (node['@type'] === 'Offer') out.push(node);
    Object.values(node).forEach((v) => collectOffers(v, out));
  }
  return out;
}

/** What a reader sees: no scripts, styles, comments or tags; entities left as written. */
function pageText(html) {
  return html
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ');
}

function checkOfferPages(pages, tiers) {
  const lines = [];
  const tierById = new Map(tiers.map((t) => [t.id, t]));
  for (const page of pages) {
    let html;
    try {
      html = readFileSync(resolve(page), 'utf8');
    } catch (e) {
      fail(EXIT_ERROR, `ERROR cannot read ${page} for its JSON-LD offers (${e.code})`);
    }
    const offers = collectOffers(jsonLdBlocks(html, page), []);
    if (offers.length === 0) fail(EXIT_MISMATCH, `MISMATCH jsonld_offers page=${page}:<none> api=<at least one Offer expected>`);
    const text = pageText(html);
    for (const o of offers) {
      const tier = tierById.get(o.sku);
      if (!tier) fail(EXIT_MISMATCH, `MISMATCH jsonld_offer_sku page=${page}:${o.sku ?? '<missing>'} api=<no tier with that id>`);
      const price = money(o.price);
      if (price !== apiPrice(tier)) fail(EXIT_MISMATCH, `MISMATCH ${o.sku}.jsonld_price page=${page}:${o.price} api=${apiPrice(tier)}`);
      if (o.priceCurrency !== 'USD') fail(EXIT_MISMATCH, `MISMATCH ${o.sku}.jsonld_currency page=${page}:${o.priceCurrency} api=USD`);
      if ((o.priceValidUntil ?? null) !== (tier.introductory_until ?? null)) {
        fail(EXIT_MISMATCH, `MISMATCH ${o.sku}.jsonld_priceValidUntil page=${page}:${o.priceValidUntil ?? '<none>'} api=${tier.introductory_until ?? '<none>'}`);
      }
      // A daily checkpoint figure in the offer must be the API's.
      const n = String(o.description || '').match(/(?:pool of|up to) (\d[\d,]*)/);
      // Between two deploys of the service the free offer states no figure at all and names
      // where the current ones are.
      const pointed = price === 0 && !/\d{3}/.test(o.description) && o.description.includes(`current figures: ${DEFAULT_API}`);
      if (tier.checkpoints_per_day !== undefined && !pointed && (!n || money(n[1]) !== tier.checkpoints_per_day)) {
        fail(EXIT_MISMATCH, `MISMATCH ${o.sku}.jsonld_checkpoints_per_day page=${page}:${n ? n[1] : '<none>'} api=${tier.checkpoints_per_day}`);
      }
      // A paid monthly offer must also be what the page shows a human.
      // Tags between the figure and the cycle ("$49</p><p>/month") read as a space.
      if (price > 0 && tier.interval === 'month' && !new RegExp(`\\$${price}\\s*/\\s*month\\b`).test(text)) {
        fail(EXIT_MISMATCH, `MISMATCH ${o.sku}.visible_price page=${page}:<no "$${price}/month" in the text> api=${price}`);
      }
    }
    lines.push(`  JSON-LD offers agree on ${page}: ${offers.map((o) => `${o.sku}=${o.price}`).join(', ')}`);
  }
  return lines;
}

/**
 * B-482: pages that sell the market-state plans apart from /pricing. Every data-price-item
 * card on them is held to the API as a card on /pricing is: the printed figure, the price,
 * the cycle and the daily allowance. A listed page with no cards fails.
 */
const DEFAULT_MARKET_PAGES = ['dist/pricing/market-state.html'];

function checkMarketPages(pages, apiByPlan, tierById) {
  const lines = [];
  for (const page of pages) {
    let html;
    try {
      html = readFileSync(resolve(page), 'utf8');
    } catch (e) {
      fail(EXIT_ERROR, `ERROR cannot read ${page} for its plan cards (${e.code})`);
    }
    if (/\bpri_/.test(html)) fail(EXIT_MISMATCH, `MISMATCH price_id_leaked page=${page} api=<worker holds price ids, page must not>`);
    const items = parsePage(html);
    if (items.length === 0) fail(EXIT_MISMATCH, `MISMATCH market_cards page=${page}:<none> api=<at least one expected>`);
    for (const item of items) {
      const offering = apiByPlan.get(item.plan);
      if (!offering) fail(EXIT_MISMATCH, `MISMATCH unknown_plan page=${page}:${item.plan} api=<not offered>`);
      if (item.price === null || (item.price > 0 && !item.visible.includes(item.price))) {
        fail(EXIT_MISMATCH, `MISMATCH ${item.plan}.visible_price page=${page}:${JSON.stringify(item.visible)} api=${item.price}`);
      }
      if (offering.price !== item.price) fail(EXIT_MISMATCH, `MISMATCH ${item.plan}.price page=${page}:${item.price} api=${offering.price}`);
      if (offering.cycle !== item.cycle) fail(EXIT_MISMATCH, `MISMATCH ${item.plan}.cycle page=${page}:${item.cycle} api=${offering.cycle}`);
      const tier = tierById.get(item.plan);
      if (tier && item.callsPerDay !== null && typeof tier.calls_per_day === 'number' && Number(item.callsPerDay) !== tier.calls_per_day) {
        fail(EXIT_MISMATCH, `MISMATCH ${item.plan}.calls_per_day page=${page}:${item.callsPerDay} api=${tier.calls_per_day}`);
      }
    }
    lines.push(`  market-state cards agree on ${page}: ${items.map((i) => i.plan).join(', ')}`);
  }
  return lines;
}

try {
  const { code, lines } = await main();
  lines.forEach((l) => console.log(l));
  process.exitCode = code;
} catch (e) {
  if (e instanceof Gate) {
    e.lines.forEach((l) => console.log(l));
    process.exitCode = e.code;
  } else {
    console.log(`ERROR unhandled — ${e.stack || e.message}`);
    process.exitCode = EXIT_ERROR;
  }
}
