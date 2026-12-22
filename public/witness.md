# Chirindo Witness

Headless Oracle · https://headlessoracle.com/witness

Agent logs your auditor can check without trusting you.

Every entry in your agent's log gets a receipt signed by us, an outside witness, within seconds, or within about three minutes when the log is busy. The receipt commits to what the entry says and to its number in the log, so if an entry is later changed, removed or moved, a check shows it.

```sh
npx -y @headlessoracle/chirindo witness agent.log --follow
```

- Your auditor can fetch the receipts straight from us, not from you.
- Receipts are tied to the Bitcoin blockchain some hours later, which shows that they existed by then.
- The whole log can be checked on your own machine, even if our service is gone.
- Only a hash, a count and what signs them are sent. The log stays with you.

Free, with no account, for any number of entries: up to 600 new checkpoints a UTC day for each log key, within 5,000 a day for all free users together. Paid plans get their own key and quota.

- [Start free](https://headlessoracle.com/witness#start)
- [Evidence Starter, $49/month](https://headlessoracle.com/pricing#witness)

## How it works

1. **Your agent writes its log, as now.** Any file with one entry per line will do, as long as entries are only added. A Postgres table works through an export.
2. **Each entry gets a receipt.** The command runs beside the log. It makes one hash over all entries so far, signs it and sends it to Witness, which signs a receipt with the time. One receipt covers every entry up to then, and each entry gets its own from it: this entry, with this number, in this log.
3. **Anyone with the log ID checks it.** They compare a copy of the log with the receipts, which they fetch from Witness themselves. Checking is free and the tools are open source.

### What is sent

Your entries never leave your machine. Witness gets a count, one hash, an ID, a time, a public key and a signature, and, as with any request, your network address.

### What a receipt shows, and what it doesn't

A receipt is Headless Oracle's signed statement of what it was shown and when. It is only as reliable as Headless Oracle and its signing key, except that once it is tied to Bitcoin it is also shown to have existed by then.

It does not show that an entry is true, or who holds the log's key. It does not show what was never written to the log, or changes made before an entry had its receipt.

- **A busy log waits.** One log asks for at most 40 receipts at once and then one every three minutes. Every entry still gets covered, but it can wait about three minutes, or longer if Witness can't be reached. The command says which entries are still waiting.
- **The free allowance has a limit.** It is 600 new checkpoints a UTC day for each log key, more than the command asks for one log. All free users together have a safety limit of 5,000 a UTC day. About ten very busy logs, or somebody using many keys, could use it up for the day. Then new free checkpoints are refused until 00:00 UTC. Your entries are still written, and the next receipt covers them. A paid plan has its own quota.
- **Bitcoin follows later.** It usually takes some hours. Until then a receipt rests on our word.
- **A log can be started again under a new ID.** Such a log starts with no receipts. So give the log ID to whoever may check the log on the first day.
- **One entry's receipt covers that entry.** It can't show that Witness never signed another version of the log. Checking the whole log compares it with every receipt Witness lists. It can't show a receipt that Witness left out of its list.
- **Whoever has the log ID** can read how many entries the log had and when, but not the entries.
- **Witness is one company with one key,** and the same company makes the command. For a log that matters, use two keepers that have nothing to do with each other. Then neither can be leaned on, fail or disappear alone.

The full list is in the [Witness spec](https://api.headlessoracle.com/v1/witness/spec), under `honest_limits`.

## Start in a minute

You need Node 20 or later. There is no account and no key to set up.

```sh
npx -y @headlessoracle/chirindo witness agent.log --follow
```

It watches the log and gets a receipt for each new entry. It also prints a **log ID**. Give that ID, today, to whoever may need to check the log one day: a customer, an insurer, an auditor.

### If your agent calls tools (MCP)

The command for a stdio MCP server:

```sh
npx -y @headlessoracle/chirindo witness mcp agent.log
```

The agent gets four tools: `record_action`, `check_log`, `get_receipt` and `get_log_id`.

### Before a step that must not go unrecorded

```sh
npx -y @headlessoracle/chirindo witness record agent.log '{"refund":"R-1042","amount":"49.00"}'
```

Exit code 0 means that the entry has its receipt, so the refund can go out. Exit code 5 means that the entry is in the log but has no receipt yet, so don't record it again. From Node, and for a table in Postgres, see [the Chirindo README](https://github.com/LembaGang/chirindo#a-receipt-for-every-action).

### What your auditor runs

```sh
npx -y @headlessoracle/chirindo witness check agent.log --id <log ID>
```

They need a copy of the log and its log ID. The command asks Witness for the receipts itself, so nothing in the check comes from you except the log. `UNCHANGED` means that every entry that has a receipt is what Witness saw. It also says how many later entries have none yet. `CHANGED` means that an entry was edited, removed, added or moved, or an older file of a rotated log is missing. Give the command every file, oldest first. `SHORTER` means that entries are missing, or that the copy is older than the last receipt. `NOT CHECKED` says nothing about the log.

Add `--bitcoin` to compare them with the Bitcoin block as well. Entries from the last hours have no Bitcoin proof yet, so the Bitcoin line can read `NOT CHECKED`, or say that it confirms only the entries up to a number. That isn't a finding against the log.

### If our service is ever gone

The whole log can still be checked, from a file you keep. While the command runs, it saves the Bitcoin proofs beside your log. Put the receipts and proofs in one file, and the whole log can be checked on your own machine without us.

```sh
npx -y @headlessoracle/chirindo witness evidence agent.log --out agent.evidence
npx -y @headlessoracle/chirindo witness check agent.log --id <log ID> --receipts agent.evidence --offline --bitcoin
```

This is weaker in one way: a receipt that was left out of the file would not show. While Witness can be reached, check with it. Entries from the last hours have a receipt but no Bitcoin proof yet. The Bitcoin line then says up to which entry it confirms, or `NOT CHECKED` if the file holds no proof yet. `--bitcoin` asks two public block explorers about the block.

## The other way: a gate that writes the log

The Chirindo gate sits in front of your MCP server. It allows or denies each tool call and writes it as an entry signed with your key, carrying the hash of the entry before it. Every so often it sends Witness a checkpoint, the entry count and the hash at the head of the log, and gets a receipt back. Entries after the last checkpoint are not covered until the next one.

```sh
npx -y @headlessoracle/chirindo init
npx -y @headlessoracle/chirindo proxy --policy policy.json --server-label my-server --checkpoint-every 50 --witness https://api.headlessoracle.com -- <your MCP server command>
npx -y @headlessoracle/chirindo verify .gate/sessions/<session-id>.jsonl --key .gate/identity.json
```

`init` makes the signing key. The second line is the command your MCP client launches in place of your server; `policy.json` lists the tools to deny, and `{"deny": []}` records everything and blocks nothing. `verify` checks every signature and link offline; [the page for auditors](https://headlessoracle.com/auditors) shows how to check the log against the receipts too.

To send one checkpoint by hand, with nothing but Node and curl, see [the docs](https://headlessoracle.com/docs#witness-first-checkpoint).

## Read more, and test it

- [How to prove an AI agent's log wasn't changed: the options and what each one gives you](https://headlessoracle.com/prove-agent-log)
- [For auditors and insurers: checking a log without relying on the operator](https://headlessoracle.com/auditors)
- [The format, witness-log/1](https://github.com/LembaGang/chirindo/blob/main/docs/spec/witness-log-1.md): how a log becomes one hash, what an entry's receipt holds, and how receipts are tied to Bitcoin
- [Test kit: five tampering cases and an untouched control, chain alone against witnessed](https://github.com/LembaGang/chirindo/tree/main/examples/e015-4-kit)
- [Agent log tampering: what nine log tools' documents say, ours included](https://headlessoracle.com/scorecard/agent-log-tampering)
- The [Witness spec](https://api.headlessoracle.com/v1/witness/spec) is machine-readable: request format, every check in order, receipt format, signing and its limits.
- For a log written by the gate: [check it against its witness receipt in your browser](https://headlessoracle.com/verify), or offline with [@headlessoracle/receipt-verify](https://www.npmjs.com/package/@headlessoracle/receipt-verify) and `chirindo verify`.

## Plans

| Plan | Price | What you get |
|---|---|---|
| Free | $0 | No account, any number of entries: up to 600 new checkpoints a UTC day for each log key, within 5,000 a day for all free users together |
| Evidence Starter | $49/month | Your own Witness key, up to 1,000 new checkpoints a UTC day |
| Evidence | $199/month | Your own Witness key, up to 3,000 new checkpoints a UTC day |
| Evidence pilot | $4,900 fixed | For a team in its audit window, scope agreed by conversation |
| Annual programmes | $60,000 or $150,000 a year | By invoice, after a conversation |

Evidence Starter and Evidence prices are introductory until 31 December 2026. Checking receipts is always free. [All plans and terms](https://headlessoracle.com/pricing#witness)

## Questions

### How does an auditor check my agent's log?

They get a copy of the log from you and the receipts from Witness itself. One command compares the two. It says whether every entry that has a receipt is what Witness saw, and how many later entries have none yet.

### What is sent to Witness?

Your entries never leave your machine. Witness gets a count, one hash, an ID, a time, a public key and a signature, and, as with any request, your network address.

### Can the log still be checked if the service is gone?

Yes, from a file you keep. It holds the receipts and the Bitcoin proofs saved so far, and the whole log can be checked with it on your own machine. A receipt that was left out of the file would not show.

### What does it cost?

Free, with no account, for any number of entries: up to 600 new checkpoints a UTC day for each log key, within 5,000 a day for all free users together. Paid plans get their own key and quota.
