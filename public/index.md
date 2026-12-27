# Headless Oracle

## Chirindo Witness

Agent logs your auditor can check without trusting you.

An independent third party for your AI agent's audit log. While one command runs beside the log, each new entry gets a signed receipt from us: normally within seconds, or within about three minutes when the log is busy. The receipts cover what each entry says and its number, so if one is later changed, removed or moved, a check of the whole log shows it.

A customer, an insurer or an auditor gets the receipts straight from us, not from you. Receipts are tied to the Bitcoin blockchain some hours later, and the log itself is never sent.

Beside any log with one entry per line:

```sh
npx -y @headlessoracle/chirindo witness agent.log --follow
```

Free, with no account, for any number of entries: up to 600 new checkpoints a UTC day for each log key, 1,200 for each network address and 5,000 for all free users together. Over a limit, new entries wait for a later receipt, at the earliest after 00:00 UTC, and others can use up the shared limit. Paid plans get their own key and quota.

- [Start free](https://headlessoracle.com/witness#start)
- [Evidence Starter, $49/month](https://headlessoracle.com/pricing#witness)
- [Verify a receipt in your browser](https://headlessoracle.com/verify).

## The problem

An agent's log is kept by the team that runs the agent. Signing each entry and chaining the hashes catches an edit in the middle, but not the last entries being cut off, and not a history rewritten and re-signed by whoever holds the key. A customer, insurer or auditor who is handed the file can't tell what it looked like before, unless somebody outside the team kept something to compare it with. You can arrange that yourself with two commands and an email. Witness does it for each new entry while it runs, and in the same way for everyone who has to check.

[How to prove what an AI agent did, and that its log wasn't changed: seven ways compared, doing it yourself first](https://headlessoracle.com/prove-agent-log)

## How it works

This is the Chirindo gate, which writes a signed log of an agent's tool calls. For a log you already have, one command gets receipts that cover each new entry: [how that works](https://headlessoracle.com/witness#how).

1. **Every tool call becomes a signed entry.** The Chirindo gate sits in front of your MCP server. Each call it allows or denies is written as an entry signed with your key, carrying the hash of the entry before it. Change one in the middle and the signature and the next link no longer match.
2. **Checkpoints go to Witness.** Every so often the gate signs a checkpoint, the entry count and the hash at the head of the log, and sends it to Witness. Witness keeps it and signs a receipt with the time it received it. Only the checkpoint is sent, with your public key and, as with any request, your network address: never arguments, results or records.
3. **Anyone compares, offline.** An auditor checks the log against the witness receipts with open-source tools. A log shorter than a witnessed count, or different from what Witness saw at that count, fails, and the check names the count where it fails.

### What a witness receipt is, and what it is not

A witness receipt is Headless Oracle's signed statement of what it was shown and when: at `received_at`, a checkpoint signed by the key with that thumbprint. It is only as reliable as Headless Oracle and its signing key, except that once it is tied to Bitcoin it is also shown to have existed by then. It does not prove that the records are true, who controls the key, or that the records were written at the times they carry.

- An action, or a whole run, that was never logged doesn't show. Compare the numbers with a second source, such as your payment provider's list or your scheduler's.
- Entries after the last witnessed checkpoint can still be cut off or rewritten without detection.
- A history rewritten before it was first witnessed is not detected. The gap between an entry's time and `received_at` is that exposure window.
- A session the operator never presents, or one restarted under a new key or session ID, starts with no receipts.
- Witness is independent of the operator, not of Headless Oracle, which also publishes the gate.

What applies to Witness itself is in the [Witness spec](https://api.headlessoracle.com/v1/witness/spec), under `honest_limits`. What applies to logs, their files and rotation is in [the README](https://github.com/LembaGang/chirindo#running-it).

## Start in a minute

For any log with one entry per line, each with a time or a number that never starts again, run `npx -y @headlessoracle/chirindo witness agent.log --follow`. It prints a log ID: give it, today, to whoever may need to check the log one day. If there is ever a question, hand over the log together with the file `agent.log.witness` that the command keeps beside it. [More ways to start, and what your auditor runs](https://headlessoracle.com/witness#start).

### Or send one checkpoint by hand

Witness accepts only a checkpoint signed with an Ed25519 key, so the request reads its body from a file. This script makes a key and a one-entry checkpoint and writes `checkpoint.json`. It needs Node 20 or later and nothing else.

`checkpoint.mjs`:

```js
import { generateKeyPairSync, sign, createHash } from "node:crypto"; import { writeFileSync } from "node:fs";
const { privateKey, publicKey } = generateKeyPairSync("ed25519"), x = publicKey.export({ format: "jwk" }).x;
const sha = (s, enc) => createHash("sha256").update(s).digest(enc), kid = sha(`{"crv":"Ed25519","kty":"OKP","x":"${x}"}`, "base64url");
const cp = { count: 1, kid, last_entry_hash: "sha256:" + sha("first entry", "hex"), session_id: "try-" + Date.now(), ts: new Date().toISOString(), type: "checkpoint", v: "evidence.action/1" };
cp.sig = sign(null, Buffer.from(JSON.stringify(cp)), privateKey).toString("base64url");
writeFileSync("checkpoint.json", JSON.stringify({ checkpoint: cp, public_key_jwk: { kty: "OKP", crv: "Ed25519", x } }));
```

```sh
node checkpoint.mjs
curl -sS https://api.headlessoracle.com/v1/witness/checkpoints \
  -H 'Content-Type: application/json' \
  --data-binary @checkpoint.json
```

Witness answers `201` with a receipt signed by Headless Oracle. The checkpoint's keys are written in sorted order, so `JSON.stringify` gives the exact bytes the spec signs. With the gate, the count and the head hash come from your log; here they stand in for one placeholder entry. It is free: up to 600 new checkpoints a UTC day for each log key, 1,200 for each network address and 5,000 for all free users together.

### Put the gate in front of your MCP server

```sh
npx -y @headlessoracle/chirindo init
npx -y @headlessoracle/chirindo proxy --policy policy.json --server-label my-server --checkpoint-every 50 --witness https://api.headlessoracle.com -- <your MCP server command>
npx -y @headlessoracle/chirindo verify .gate/sessions/<session-id>.jsonl --key .gate/identity.json
```

`init` makes the signing key. The second line is the command your MCP client launches in place of your server; `policy.json` lists the tools to deny, and `{"deny": []}` records everything and blocks nothing. A checkpoint goes to Witness after every 50 entries, and one more when the gate ends normally. `verify` checks every signature and link offline.

The `chirindo witness` command needs Chirindo's npm release 0.8.0 or later. `npx -y @headlessoracle/chirindo --version` shows which one you get. The gate commands that send checkpoints to Witness (`chirindo checkpoint`, `proxy --checkpoint-every`) have been on npm since release 0.5.0 of 2026-10-08. The source is in the [Chirindo repository](https://github.com/LembaGang/chirindo). (Updated on 2026-12-23. First published 2026-10-04, this line said that the gate commands were not yet in the npm release of that day, 0.4.0, which was accurate then.)

## For auditors and insurers

With a log ID, one command does the check: [what to ask for, and what each answer means](https://headlessoracle.com/auditors). For a log written by the gate:

1. Ask for the complete session log, then fetch its receipts from Witness yourself. A receipt file supplied by the operator relies on the operator; a query to `api.headlessoracle.com` does not.
2. Run the open-source verifier offline. A log cut short or rewritten anywhere up to the last witnessed checkpoint fails, and the check names the lowest failing count.
3. Compare each `received_at` with the entries' times. That gap is the window in which history could have been rewritten before anyone witnessed it.

[Test kit: five tampering cases and an untouched control, chain alone against witnessed](https://github.com/LembaGang/chirindo/tree/main/examples/e015-4-kit)

[How to check that an AI agent's logs are intact: what to ask for, what each answer means, and how it fits AIUC-1, SOC 2 and the EU AI Act](https://headlessoracle.com/auditors)

## Pricing

| Plan | Price | What you get |
|---|---|---|
| Free | $0 | No account, any number of entries: up to 600 new checkpoints a UTC day for each log key, 1,200 for each network address and 5,000 for all free users together |
| Evidence Starter | $49/month | Your own Witness key, up to 1,000 new checkpoints a UTC day |
| Evidence | $199/month | Your own Witness key, up to 3,000 new checkpoints a UTC day |
| Evidence pilot | $4,900 fixed | For a team in its audit window, scope agreed by conversation |
| Annual programmes | $60,000 or $150,000 a year | By invoice, after a conversation |

Checking receipts is always free. [All plans and terms](https://headlessoracle.com/pricing)

## Check our work

- **Source:** [github.com/LembaGang/chirindo](https://github.com/LembaGang/chirindo), the gate and the witness client. [github.com/LembaGang/receipt-verify](https://github.com/LembaGang/receipt-verify), the verifier. Both Apache-2.0.
- **Signed commits:** Every commit in receipt-verify is SSH-signed. `sh tools/verify-history.sh` checks the whole history against the key in `SIGNING_KEYS`, fingerprint `SHA256:KFZr0BiXIrvl/hsri0vzciGsj+suWiBqHYBwdnnyJXg`. Chirindo commits from 24 July to 10 December 2026 are signed with the same key. From 11 December our AI agents commit too: some of their commits carry another key, some are unsigned, and GitHub signs the merges.
- **Packages:** [@headlessoracle/chirindo](https://www.npmjs.com/package/@headlessoracle/chirindo) and [@headlessoracle/receipt-verify](https://www.npmjs.com/package/@headlessoracle/receipt-verify) on npm.
- **Specification:** The [Witness spec](https://api.headlessoracle.com/v1/witness/spec) is machine-readable: request format, every check in order, receipt format, signing and its limits.
- **Standards:** Headless Oracle co-authors the IETF draft family defining environmental constraints for Verifiable Intent.
- **Who:** [Mike Msebenzi, founder](https://headlessoracle.com/about). mike@headlessoracle.com

## For agents

- llms.txt: [https://headlessoracle.com/llms.txt](https://headlessoracle.com/llms.txt)
- OpenAPI: [https://headlessoracle.com/openapi.json](https://headlessoracle.com/openapi.json)
- Pricing (JSON): [https://headlessoracle.com/v5/pricing](https://headlessoracle.com/v5/pricing)
- MCP: [https://headlessoracle.com/mcp](https://headlessoracle.com/mcp)
- x402: [https://headlessoracle.com/.well-known/x402.json](https://headlessoracle.com/.well-known/x402.json)
- Witness spec: [https://api.headlessoracle.com/v1/witness/spec](https://api.headlessoracle.com/v1/witness/spec)

## Also from Headless Oracle

Signed market-state receipts for 28 venues: whether an exchange is open, closed or halted, signed with Ed25519, for agents that trade. [Market-state docs](https://headlessoracle.com/docs)

## Site

- [Home](https://headlessoracle.com/)
- [Chirindo Witness](https://headlessoracle.com/witness)
- [Verify](https://headlessoracle.com/verify)
- [For auditors](https://headlessoracle.com/auditors)
- [Pricing](https://headlessoracle.com/pricing)
- [Docs](https://headlessoracle.com/docs)
- [Terms](https://headlessoracle.com/terms)
- [Privacy](https://headlessoracle.com/privacy)
- [Refund](https://headlessoracle.com/refund)
