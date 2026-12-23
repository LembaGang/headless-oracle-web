# Chirindo Witness

Headless Oracle · https://headlessoracle.com/witness

Agent logs your auditor can check without trusting you.

An independent third party for your AI agent's audit log. While one command runs beside the log, each new entry gets a signed receipt from us: normally within seconds, or within about three minutes when the log is busy. The receipts cover what each entry says and its number, so if one is later changed, removed or moved, a check of the whole log shows it.

```sh
npx -y @headlessoracle/chirindo witness agent.log --follow
```

- A customer, an insurer or an auditor gets the receipts straight from us, not from you.
- Receipts are tied to the Bitcoin blockchain some hours later, which shows that they existed by then.
- The whole log can be checked on the checker's own machine, even if our service is gone.
- Only a hash, a count and what signs them are sent. The log stays with you.

Free, with no account, for any number of entries: up to 600 new checkpoints a UTC day for each log key, 1,200 for each network address and 5,000 for all free users together. One checkpoint covers any number of entries. Paid plans get their own key and quota.

- [Start free](https://headlessoracle.com/witness#start)
- [Evidence Starter, $49/month](https://headlessoracle.com/pricing#witness)

## How it works

1. **Your agent writes its log, as now.** Any file with one entry per line will do, as long as entries are only added. A Postgres table works through an export.
2. **Each entry gets a receipt.** The command runs beside the log. It makes one hash over all entries so far, signs it and sends it to Witness, which signs a receipt with the time. One receipt covers every entry up to then, and each entry gets its own from it: this entry, with this number, in this log.
3. **Anyone with the log ID checks it.** They compare the log with the receipts, which the command fetches from Witness itself. Checking is free and the tools are open source.

### What is sent

Your entries never leave your machine. Witness gets a count, one hash, an ID, a time, a public key and a signature, a few more hashes that show that the log only grew, and, as with any request, your network address.

### What a receipt shows, and what it doesn't

A receipt is Headless Oracle's signed statement of what it was shown and when. It is only as reliable as Headless Oracle and its signing key, except that once it is tied to Bitcoin it is also shown to have existed by then.

It does not show that an entry is true, or who holds the log's key. It does not show what was never written to the log, or changes made before an entry had its receipt. It is no sign that the log is still being written.

- **One history for each log.** Witness signs a new receipt for a log only if the log extends the last version it signed for that ID, and each receipt names the one before it. So the owner can't have one version signed for a customer and another for an insurer. It is Witness that has to keep this rule. One receipt alone can't show that Witness broke it. Two receipts that contradict each other would. A check of the whole log compares it with every receipt that Witness lists, though not with one that it left out.
- **A busy log waits.** One log asks for at most 40 receipts at once and then one every three minutes. Every entry still gets covered, but it can wait about three minutes, or longer if the command isn't running, Witness can't be reached or a daily limit is used up. The command says which entries are still waiting.
- **Free use has daily limits.** They are 600 new checkpoints a UTC day for each log key, more than the command asks for one log, and 1,200 for each network address, with at most 30 logs a day that Witness hasn't seen before. All free users together have a safety limit of 5,000, of which at most 2,500 are for logs first seen that day. Over a limit, new free checkpoints are refused until 00:00 UTC. Your entries are still written, and the next receipt covers them. A paid plan has its own quota.
- **Bitcoin follows later.** It usually takes some hours. Until then a receipt rests on our word.
- **A log can be started again under a new ID.** Such a log starts with no receipts. So give the log ID to whoever may check the log on the first day.
- **It doesn't show which agent wrote an entry.** All programs that write one log share its key. If that matters, give each agent a log of its own.
- **Personal data can't be taken out later.** Erase a name from an entry, and the log reads `CHANGED` for ever. [Keep such details out of the log](https://headlessoracle.com/witness#personal-data) from the start.
- **The log ID opens the list of receipts.** Whoever has it can read how many entries the log had, when, and how often it got a receipt, and can go on watching. The ID is also in every receipt. They can't read an entry, or confirm a guess at one. Whoever has the file `agent.log.witness` can test guesses at the entries it covers, so treat it like the log.
- **Witness is one company,** and the same company makes the command. For a log that matters, use two keepers that have nothing to do with each other. Then neither can be leaned on, fail or disappear alone.

The full list is in the [Witness spec](https://api.headlessoracle.com/v1/witness/spec), under `honest_limits`.

## Start in a minute

You need Node 20 or later. There is no account and no key to set up.

```sh
npx -y @headlessoracle/chirindo witness agent.log --follow
```

```
[[OUTPUT: the first lines of witness agent.log --follow, with the log ID]]
```

It watches the log and gets a receipt for each new entry. Beside the log it keeps a file, `agent.log.witness`, with the receipts and what a checker needs to compare them with the entries.

### Give out the log ID on the first day

The command prints the log's ID. To get it before the first entry is written, ask for it:

```sh
npx -y @headlessoracle/chirindo witness id agent.log
```

Send that ID, today, to whoever may need to check the log one day: a customer, an insurer, an auditor. An email will do, because it leaves a date on their side.

### If your agent calls tools (MCP)

```sh
npx -y @headlessoracle/chirindo witness mcp /full/path/to/agent.log
```

The agent gets these tools: [[OUTPUT: the names of the tools, from tools/list]].

### Before a step that must not go unrecorded

```sh
npx -y @headlessoracle/chirindo witness record agent.log '{"refund":"R-1042","amount":"49.00"}'
```

Exit code 0 means that the entry has its receipt, so the refund can go out. Exit code 5 means that the entry is in the log but has no receipt yet, so don't record it again. From Node, and for a table in Postgres, new or already there, see [the Chirindo README](https://github.com/LembaGang/chirindo#a-receipt-for-every-action). To check a table, export it again: the file from an earlier export wouldn't show an edit in the table.

### Keep it running

An agent that uses the MCP server, or code that uses the Node library, gets its receipts without `--follow`. For `--follow` there is [a ready systemd unit and a container recipe](https://github.com/LembaGang/chirindo/tree/main/examples/keep-running). A second `--follow` on the same log waits, and takes over when the first one stops.

Keep three things on a disk that lasts: the log, `agent.log.witness`, and the folder `.witness`. The folder holds the log's private key. Back it up and never hand it over. Without it the log can't go on under the same ID, unless you let the keys come from a secret of your own, as the README explains for containers.

### If the log is split into several files

Rotate by renaming the file, not by copying and emptying it, which can lose lines. While the command runs, it reads the renamed file to its end and goes on with the new one. A checker names all the files, oldest first. If the older ones are gone, the newer ones can still be checked by themselves:

```
[[OUTPUT: witness check of only the newest file of a rotated log, entries 501 to 900]]
```

### Personal data: keep it out of the log

A customer may ask you to erase their name, and the log can't forget it without reading `CHANGED`. So keep the details in your own database, together with a random value, and put only a hash of the two into the log:

```js
import { createHash, randomBytes } from "node:crypto";
const details = JSON.stringify({ name: "Jane Doe", street: "1 Example Road" });
const salt = randomBytes(32).toString("hex");
const details_sha256 = createHash("sha256").update(salt + details).digest("hex");
console.log("in your database:", { id: "c-81", salt, details });
console.log("in the log:", JSON.stringify({ step: "refund approved", amount: "49.00", details_sha256 }));
```

If there is a dispute, you show the details and the random value, and anybody can work out the hash and find it in the log. If the customer asks to be erased, delete both. What is left in the log says nothing about them, as long as nothing else in the entry does. Use a new random value for each entry. Without one, a name could be guessed from its hash. Whether this meets the law that applies to you is a question for whoever advises you on data protection.

### What to hand over when there is a question

Hand over the log and `agent.log.witness`, together. The checker puts them in one folder and runs this, with the ID they were given on the first day:

```sh
npx -y @headlessoracle/chirindo witness check agent.log --id <log ID>
```

```
[[OUTPUT: witness check, unchanged, with some later entries not covered yet]]
```

The command finds `agent.log.witness` by itself and asks Witness for the receipts. A doctored file can't make a changed log read as unchanged.

- `UNCHANGED`: the entries up to the number it gives are what Witness saw. It says how many later ones are not covered.
- `CHANGED`: an entry was edited, removed, added or moved after Witness saw it.
- `SHORTER`: Witness saw more entries than are in this copy. The end was cut off, or the copy is older than the last receipt, or the log went on somewhere else under the same ID. Ask for a fresh copy first.
- `NOT CHECKED`: it says nothing about the log. Without `agent.log.witness`, for example, the entries can't be compared.

Each answer has [an exit code of its own](https://headlessoracle.com/auditors#exit-codes). Add `--bitcoin` to compare the receipts with the Bitcoin block they are tied to. A receipt from the last hours has no Bitcoin proof yet, and the answer says so. That isn't a finding against the log.

### To show one entry and not the others

```sh
npx -y @headlessoracle/chirindo witness receipt agent.log 2 --out entry-2.json
npx -y @headlessoracle/chirindo witness verify entry-2.json
```

```
[[OUTPUT: witness verify of a receipt that holds its entry]]
```

The file holds that one entry, its number and its receipt. The other entries stay with you. To leave out the entry's text as well: [[OUTPUT: the exact flag that seals a receipt]]. Whoever gets the file should compare the log ID in it with the one they were given on the first day.

### If our service is ever gone

The log can still be checked, from `agent.log.witness`. While the command runs, it adds the receipts to that file and, some hours later, their Bitcoin proofs. Then this check needs only the log, that file and the ID:

```sh
[[OUTPUT: the exact offline check command]]
```

This is weaker in one way: if the owner left out the newest receipts, that would not show. That is why it ends with an exit code of its own and never with 0. While Witness can be reached, check with it.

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

- [How to prove what an AI agent did, and that its log wasn't changed: seven ways compared, doing it yourself first](https://headlessoracle.com/prove-agent-log)
- [For auditors and insurers: how to check that an AI agent's logs are intact](https://headlessoracle.com/auditors)
- [The format, witness-log/1](https://github.com/LembaGang/chirindo/blob/main/docs/spec/witness-log-1.md): how a log becomes one hash, what an entry's receipt holds, and how receipts are tied to Bitcoin
- [Test kit: five tampering cases and an untouched control, chain alone against witnessed](https://github.com/LembaGang/chirindo/tree/main/examples/e015-4-kit)
- [Agent log tampering: what nine log tools' documents say, ours included](https://headlessoracle.com/scorecard/agent-log-tampering)
- The [Witness spec](https://api.headlessoracle.com/v1/witness/spec) is machine-readable: request format, every check in order, receipt format, signing and its limits.
- For a log written by the gate: [check it against its witness receipt in your browser](https://headlessoracle.com/verify), or offline with [@headlessoracle/receipt-verify](https://www.npmjs.com/package/@headlessoracle/receipt-verify) and `chirindo verify`.

## Plans

| Plan | Price | What you get |
|---|---|---|
| Free | $0 | No account, any number of entries: up to 600 new checkpoints a UTC day for each log key, 1,200 for each network address and 5,000 for all free users together |
| Evidence Starter | $49/month | Your own Witness key, up to 1,000 new checkpoints a UTC day |
| Evidence | $199/month | Your own Witness key, up to 3,000 new checkpoints a UTC day |
| Evidence pilot | $4,900 fixed | For a team in its audit window, scope agreed by conversation |
| Annual programmes | $60,000 or $150,000 a year | By invoice, after a conversation |

Evidence Starter and Evidence prices are introductory until 31 December 2026. Checking receipts is always free. [All plans and terms](https://headlessoracle.com/pricing#witness)

## Questions

### How does an auditor check my agent's log?

You hand over the log and the small file that the command keeps beside it. One command compares them with the receipts, which it gets from Witness itself. It says whether every entry that has a receipt is what Witness saw, and how many later entries have none yet.

### What is sent to Witness?

Your entries never leave your machine. Witness gets a count, one hash, an ID, a time, a public key and a signature, a few more hashes that show that the log only grew, and, as with any request, your network address.

### Can the log still be checked if the service is gone?

Yes, from the file that the command keeps beside the log. It holds the receipts and the Bitcoin proofs saved so far, and the whole log can be checked with it on anybody's own machine. If the newest receipts were left out of the file, that would not show.

### What does it cost?

Free, with no account, for any number of entries: up to 600 new checkpoints a UTC day for each log key, 1,200 for each network address and 5,000 for all free users together. One checkpoint covers any number of entries. Paid plans get their own key and quota.
