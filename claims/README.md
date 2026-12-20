# claims/: the fact-check register for counterparty-facing pages

Queue row L-03, rule R438: a counterparty-facing page is fact-checked on every release.
A page prepared for Justt carried three wrong or overstated statements for about a month,
and nothing re-read it when the software it described moved on. This folder and
`scripts/check-claims.mjs` make that re-reading part of the build.

## What is here

- `config.yml`: which pages must have a register (`required_pages`) and how old a check may
  be (`max_age_days`, 30). A new page under `evidence/` or `scorecard/`, such as a page
  prepared for a new company at `evidence/for/<company>.html`, fails the check until its
  register exists.
- one `<page>.yml` per page: the page's claims.

## A register

```yaml
page: evidence/for/justt.html   # the page, as a path in this repository
names: [Justt]                  # the counterparties the page talks about
quoted: true                    # also treat every sentence that quotes a source as a claim
claims:
  - id: justt-024               # unique across all registers
    sentence: In Chirindo 0.7.0, the latest npm release as of 2026-12-03, ...
    status: SOURCED             # SOURCED or UNSOURCED
    source: npm registry ...; LembaGang/chirindo@v0.7.0 src/purchase/check.ts lines 65-66
    depends_on:                 # what, changed in this repository, makes the claim need a re-check
      - package:@headlessoracle/chirindo
    external:                   # what lives outside this repository (another repo, a live
      - github:LembaGang/chirindo   # endpoint, a third-party page); only the age limit covers it
    checked_on: 2026-12-20      # the day the sentence was last checked against `source`
    note: Scope checked: ...    # optional: what was and was not checked
```

- `sentence` is copied word for word from the page's visible text (tags removed, entities
  decoded, runs of white space made one space). It must sit inside one paragraph, cell or
  list item.
- `depends_on` holds repository paths: a file, a directory ending in `/`, or a glob with
  `*` and `**`. `package:<name>` matches when the push changes that package in
  `package.json` or `package-lock.json`.
- A claim is `SOURCED` only when someone opened `source` and checked the sentence against it
  on `checked_on`. A claim nobody has checked is `UNSOURCED` with `checked_on: null`; give
  its `source` when it is known.

## How a sentence becomes a claim (the claim markers)

The check reads each listed page and treats these as claims that must be registered:

1. any element carrying `data-claim="<id>"`: `<id>` must be a claim in the page's register;
2. any sentence that names one of the register's `names` (a whole word, case as written);
3. when `quoted: true`, any sentence that quotes a passage of three words or more.

A marked sentence is registered when some claim's `sentence` contains it word for word.
Markers 2 and 3 need no change to the page, so a new sentence about a counterparty, or a new
quotation of one, cannot reach a release unregistered. Marker 1 is for a claim that names no
counterparty and quotes nothing (a price, a version, a behaviour of our own software); the
pages do not use it yet, and the generated evidence pages would need
`scripts/make-evidence-pages.mjs` to write it. Until then such claims are registered by hand,
as the Chirindo and price claims are.

## What fails the check

`node scripts/check-claims.mjs` exits 1 and lists every failure when:

- a page `config.yml` requires has no register, or a register names a missing page;
- a claim marker has no entry;
- a registered `sentence` is no longer on its page word for word (the page changed, so the
  claim must be re-checked and the register updated);
- a `SOURCED` claim was checked more than 30 days ago;
- the push changes something in a claim's `depends_on`, and the claim was checked before the
  push date (the head commit's date, UTC). Re-check the claim and set `checked_on` in the
  same push;
- an entry is malformed (no id, a duplicate id, a bad or future date, a path that matches no
  file).

`UNSOURCED` claims never fail it. Every run prints how many there are
(`--list-unsourced` lists them), so the debt stays visible.

## Where it runs

- `.github/workflows/claims.yml`, on every pull request and every push to `main`, with the
  push's diff. It has no schedule: it runs only when someone changes something.
- `npm run deploy`, as `npm run check:claims` (no diff; markers, sentences and ages), so a
  release cannot go out with a stale or unregistered claim.
- `npm test` runs `scripts/check-claims.test.mjs`.

## Re-checking a claim

Open the source, compare the sentence, then set `status: SOURCED`, `source` (what you
opened, with a line, commit or date) and `checked_on` (today). If the sentence is wrong, the
page changes first; then the register follows the page. When a page gains a sentence the
check does not know, `node scripts/check-claims.mjs --detected <page>` prints it as a stub
to paste into the register.
