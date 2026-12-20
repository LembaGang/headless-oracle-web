/**
 * claims-lib.mjs: how check-claims.mjs reads a page. Its visible text, split into blocks
 * and sentences, and the sentences that count as claim markers (see claims/README.md).
 * Kept apart from the command so that its tests and helpers can import it.
 */

// ---- page text----------------------------------------------------------------------

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', mdash: '—',
  ndash: '–', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', rarr: '→',
  larr: '←', times: '×', sect: '§', copy: '©', le: '≤', ge: '≥', minus: '−', shy: '',
};
const BLOCK = 'p|div|li|ul|ol|h[1-6]|tr|td|th|table|thead|tbody|section|article|header|footer|nav|main|br|hr|pre|blockquote|dt|dd|dl|figure|figcaption|summary|details|caption|aside|form|label|button|option|select';

/**
 * The visible text of a page, one string per block (paragraph, cell, list item, heading),
 * with tags removed, entities decoded and runs of white space made one space. Inline
 * markup (links, code, emphasis) does not split a sentence.
 */
export function pageBlocks(html) {
  const s = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<head\b[\s\S]*?<\/head>/i, ' ')
    .replace(new RegExp(`<\\/?(?:${BLOCK})\\b[^>]*>`, 'gi'), '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
      if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? m;
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return String.fromCodePoint(n);
    });
  return s.split('\n').map(normalize).filter(Boolean);
}
export const normalize = (t) => String(t).replace(/\s+/g, ' ').trim();

// Abbreviations after which a full stop does not end a sentence.
const NO_BREAK = /(?:\b(?:e\.g|i\.e|etc|vs|cf|Inc|Ltd|Co|No|Mr|Ms|Dr|St|approx|incl)|\b[A-Z])\.$/;

// True while a double quotation opened in `s` is not yet closed.
const insideQuote = (s) => (s.match(/"/g) ?? []).length % 2 === 1
  || (s.match(/“/g) ?? []).length > (s.match(/”/g) ?? []).length;

/** The sentences of one block. A sentence ends at . ! or ? (with any closing quote or
 *  bracket) followed by a space and a capital letter, digit, quote or bracket, and never
 *  inside a quotation: a quoted passage stays whole inside the sentence that quotes it. */
export function sentences(block) {
  const out = [];
  let start = 0;
  const re = /[.!?]["”’)\]]*\s+(?=[A-Z0-9"“‘(\[])/g;
  let m;
  while ((m = re.exec(block))) {
    const end = m.index + m[0].trimEnd().length;
    const piece = block.slice(start, end);
    if (NO_BREAK.test(block.slice(start, m.index + 1))) continue;
    if (insideQuote(piece)) continue;
    out.push(piece.trim());
    start = m.index + m[0].length;
  }
  const rest = block.slice(start).trim();
  if (rest) out.push(rest);
  return out;
}

// A quoted passage of three words or more: a sentence that quotes a source.
export const QUOTED = /"[^"]*?[^"\s]+\s+[^"\s]+\s+[^"\s]+[^"]*"|“[^”]*?[^”\s]+\s+[^”\s]+\s+[^”\s]+[^”]*”/;
export const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const nameRe = (names) => new RegExp(`(?<![\\p{L}\\p{N}_-])(?:${names.map(escRe).join('|')})(?![\\p{L}\\p{N}_-])`, 'u');


/**
 * The marked sentences of a page: every sentence that names one of `names` (as a whole
 * word) or, when `quoted` is true, quotes a passage of three words or more. Each sentence
 * is returned once, in page order.
 */
export function detect(blocks, { names = [], quoted = false } = {}) {
  const re = names.length ? nameRe(names) : null;
  const out = [];
  const seen = new Set();
  for (const b of blocks) {
    for (const s of sentences(b)) {
      if (seen.has(s)) continue;
      const why = re && re.test(s) ? `naming ${s.match(re)[0]}` : quoted && QUOTED.test(s) ? 'quoting a source' : null;
      if (why) { seen.add(s); out.push({ sentence: s, why }); }
    }
  }
  return out;
}
