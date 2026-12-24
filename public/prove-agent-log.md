# How to prove what an AI agent did, and that its log wasn't changed

Headless Oracle · https://headlessoracle.com/prove-agent-log

Published 22 December 2026, last changed 24 December 2026, by Headless Oracle, which makes and runs Witness, one of the ways below.

Keep an audit log with one entry for each thing the agent does and, as it grows, give a third party outside your company its fingerprint: how many entries there are, and one hash over all of them. Anyone who gets the log later can work out the fingerprint again, and if an entry up to that number was changed, removed, added or moved since, it no longer matches.

You can do this yourself with [two commands and an email](https://headlessoracle.com/prove-agent-log#yourself), and for many disputes that is enough. A witness service does it with [one command](https://headlessoracle.com/prove-agent-log#now) that keeps running. This page shows both, what the other ways add, when each is enough, and what none of them can show.

Know one limit first. All of this shows whether what was written has changed. An action, or a whole run, that was never written down shows in none of it. For that you need [a second count](https://headlessoracle.com/prove-agent-log#never-logged) that the agent doesn't write, such as the payment provider's list.

## Why the log alone isn't enough

Your agent's records are kept by you. A customer, an insurer or an auditor has only your word that they read today as they did on the day.

A signature on each entry, or a hash chain, in which each entry carries the hash of the one before, is a good start. It shows an edit by somebody who doesn't have your key. But two changes leave a log that still checks out:

- **The key holder rewrites it.** Whoever holds the key can change an entry and sign everything after it again.
- **The end is cut off.** The entries that are left are still a complete chain.

Both show only against something that you don't control. That is what "tamper-evident" has to mean for an outsider: the log can still be changed, but the change shows in a check that you can't influence.

## Do it yourself: two commands and an email

1. **Write one entry per line, and only ever add.** Write what the agent decided before it acts, and the result after: which agent, the amount, the reason, who approved it, and the reference from the bank or payment provider. Leave out names and addresses: [an entry is hard to take back](https://headlessoracle.com/prove-agent-log#erase).
2. **Take the fingerprint.** The first command counts the entries. Put that number in place of `3` in the second. On a Mac, use `shasum -a 256` for `sha256sum`.

```sh
wc -l < agent.log
head -n 3 agent.log | sha256sum
```

3. **Send the number and the hash to whoever may need to check the log one day.** An email will do, because it leaves a date and a copy on their side. Do it again every day, or after every payment that matters.
4. **If you want an independent date as well,** have a timestamp authority sign the fingerprint. [FreeTSA](https://freetsa.org/) does that free with the standard tool `openssl`, and [OpenTimestamps](https://petertodd.org/2016/opentimestamps-announcement) does it free through Bitcoin, some hours later.
5. **When there is a question, hand over the whole log.** They run the second command with the number from your email and compare the two hashes. If the log was split into several files, join them first, oldest first.

Know its limits before you need it:

- Entries after the last fingerprint you sent aren't covered.
- It rests on the email. If they no longer have it, it is your copy against their memory.
- A timestamp shows that one version of the log existed by that time. It doesn't show that it was the only version: two versions can both be stamped.
- They need the whole log up to that number, other customers' entries included, even if the question is about one entry. A log for each customer avoids that.

## The ways to keep proof, and when each is enough

| The way | What it takes | Enough when | What it can't show by itself |
|---|---|---|---|
| **Locked storage in your own account** | A storage setting. Amazon S3 Object Lock in compliance mode, for example, [stops every user, the root user included](https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lock.html), from deleting or overwriting a locked copy. | Nobody outside your company has to rely on the log. | What was written, and when, to somebody who doesn't take your word for it. The account is yours. |
| **Your own fingerprint, sent to the other side** | The two commands above and an email, every day or after each payment that matters. | You have a few customers or one insurer, and they keep what you send. | Entries after the last email, or anything at all once the email is lost. |
| **A timestamp from an independent authority** | A command or two more. It follows a standard, RFC 3161, or uses Bitcoin (OpenTimestamps). Free ones need no account. | The question is whether this version existed by that day. | That there was no other version. You hold the stamps, so you choose which to show. |
| **A public transparency log, such as Rekor** | Some code. The Sigstore project runs a public [Rekor](https://docs.sigstore.dev/logging/overview/). It is built for software signing, so you work out yourself how your entries are numbered and found again. | You have developers, and the other side can follow what they built. | That an entry is missing, unless you number them. What you add is public and [can't be changed or removed later](https://docs.sigstore.dev/about/security/), so send only hashes. |
| **A receipt service for single entries** | Sending each entry, or its hash, to a company that signs it with a time. | You need to prove one entry, not the whole log. | That another entry was taken out. Ask whether the receipts are numbered. |
| **An outside witness for the whole log** | One command beside the log. The witness signs the number of entries and one hash over all of them, again and again, and keeps the list. | Several customers, insurers or auditors may need to check, and nobody should depend on an old email. | Entries that have no receipt yet. You also rely on one company and its key. |
| **Two keepers that have nothing to do with each other** | Two of the outside ways above, for the same log, and two checks. | The log really matters: large sums, a likely claim. | The same as each of them alone. But neither can fail, be leaned on or disappear and take your evidence with it. |

None of them shows that an entry is true, or that everything the agent did was written down.

What this page says about S3 Object Lock and Rekor is from their own documentation, read on 22 December 2026, about FreeTSA from its home page, read on 23 December 2026, and about OpenTimestamps from its author's announcement of 2016, read on 23 December 2026.

## What an outside keeper adds to a record of your own

A record that you build yourself can settle a dispute, and you can have it dated by others, as shown above. What an outside keeper adds is a history that somebody neutral has kept since the first day, in the same form for every company.

That matters to the other side. A customer or insurer who deals with ten companies would otherwise have ten home-made methods to learn and ten sets of emails to keep. With a witness they keep one ID for each log and run one command, the same one every time, and the history comes from the witness and not from the company they are checking.

## A worked example: a customer disputes a refund

An AI agent handles refunds for a shop, which keeps a log for each customer. A customer says that it approved 98.00 and paid 49.00. This is that customer's log on 23 December, one entry per line:

```
{"at":"2026-12-23T14:15:25Z","order":"A-1042","step":"refund requested","text":"The lamp arrived broken"}
{"at":"2026-12-23T14:15:32Z","order":"A-1042","step":"refund approved","amount":"98.00","currency":"USD","reason":"both items"}
{"at":"2026-12-23T14:15:34Z","order":"A-1042","step":"refund sent","amount":"49.00","currency":"USD","reference":"re_7Q2"}
```

That evening the shop emails its fingerprint, as on every other day:

```
3 entries, eef20160bd908cbb971fb086eed3bab27c49f8efee1fec03919e29705579a5b7
```

Later, somebody at the shop edits the second entry so that it says 49.00 and "one of two items". The log looks right. But the customer runs the command on the copy they are given, and gets another hash than the one in the email:

```sh
$ head -n 3 agent.log | sha256sum
f42d1871826402d45ee333584341ddf59c38d288c19fa3db29f453da0e0393ea  -
```

So the log was changed after 23 December. If the shop had left it alone, the hashes would match, and its own log would show that 98.00 was approved and 49.00 was sent. The record helps whoever is right.

With Witness running beside the log, the customer was given the log's ID on the first day, and no daily email is needed. The same check prints:

```
CHANGED: Entry 1 fits the receipt of 2026-12-23T14:15:25.389Z. Something in entry 2 was changed, removed, added or moved after 2026-12-23T14:15:32.139Z. Or the proof file doesn't belong to these entries. Either way the owner has to explain it.
Whoever holds a receipt for that entry, with the entry in it, can show what it said: chirindo witness verify <receipt>.
```

So the customer knows which entry it is about, and after when it no longer fits. To show what it said before, they need the entry itself. The shop can send it on the day, [with its own receipt](https://headlessoracle.com/witness#one-entry), and then they can show it later.

The log is one part of the evidence. This is what answers each question in the dispute:

| The question | What answers it |
|---|---|
| Was the entry changed since the day? | The fingerprint or the outside receipts. |
| What did the entry say on the day? | An unchanged copy of the log, or the entry with its own receipt. |
| Was an entry taken out? | The number of entries in the fingerprint or the receipts. |
| What did the agent tell the customer? | The message itself: the customer's copy, or an entry written at the time. |
| Did the agent do something that it didn't log? | A second count: the payment provider's list of refunds, or the scheduler's list of runs, compared with the entries. |
| Did the money arrive? | The bank's or payment provider's own record, not yours. |
| Was 98.00 the right amount? | The shop's refund terms, and a person to apply them. |

## With one command: Witness

Headless Oracle, which publishes this page, makes and runs Witness, an outside witness for the whole log. It is free for any number of entries, with no account, within [daily limits](https://headlessoracle.com/witness#limits) on the number of receipts, one of which all free users share. You need Node 20 or later and a log with one entry per line. We have tested it on Linux, and not yet on Windows or a Mac.

```sh
npx -y @headlessoracle/chirindo witness agent.log --follow
```

```
"agent.log" wasn't there, so it was made. Is that the right name?
This log has no recovery key, and it can only get one at its first use, which is now: begin again under another name with --recovery-key <a file in another place>, before you give out the ID. Without one nobody can prove which log goes on from this one if its key is stolen or lost.
Log ID: zEq9qzp-D7maE7CUcDUWonTHsIn73798x-CNX2yIig4/wl1-WsI8O_LkhDItQmHXd_FR4B3WsRfYF6Ek-2dMQlXLGbU
Give this ID to whoever may need to check the log (customer, insurer, auditor) today.
Keep "agent.log.witness" with the log, and hand both over together. Whoever has them checks with:
  npx -y @headlessoracle/chirindo witness check agent.log --id zEq9qzp-D7maE7CUcDUWonTHsIn73798x-CNX2yIig4/wl1-WsI8O_LkhDItQmHXd_FR4B3WsRfYF6Ek-2dMQlXLGbU
Back up the folder ".witness/agent.log": it holds the log's keys. Without it this record ends.
Watching "agent.log". Every new entry gets a receipt. Stop with Ctrl+C.
entry 1: receipt signed 2026-12-23T14:15:25.389Z
entry 2: receipt signed 2026-12-23T14:15:32.139Z
entry 3: receipt signed 2026-12-23T14:15:34.144Z
```

That is what it printed for the example above, in a test on 23 December 2026 against a copy of the service. The live Witness doesn't know that log ID.

It prints the log's ID. The second line is about a [recovery key](https://headlessoracle.com/witness#recovery-key), for the day when the log's own key is stolen or lost. It can only be made at the log's first use. While the command runs, each new entry gets a signed receipt: normally within seconds, or within about three minutes when the log is busy. The entries stay on your machine. Beside the log it keeps a file, `agent.log.witness`, with the receipts and what a checker needs to compare them with the entries.

Witness signs a new receipt only if the log extends the version it signed before. So nobody, the owner included, gets a second version of the same log signed under the same ID. That is a rule that Witness has to keep. Each receipt names the one before it, so two that contradict each other would prove that it didn't. For an agent that calls tools, a step that must wait for its receipt, or a table in Postgres, see [the ways to start](https://headlessoracle.com/witness#start). To know what else there is, see [this comparison of nine log tools and services](https://headlessoracle.com/scorecard/agent-log-tampering), ours included.

## What to hand over, and when

**On the first day: the log ID.** Send it to the customer, insurer or auditor in a way that leaves a date on their side, such as an email. Say which log it is and when it started. Without the ID, you could start the log again under a new one and nobody would know.

**When there is a question: the log and `agent.log.witness`, together.** If the log was split into several files, hand over all of them. If the older ones are gone, the newer ones can still be checked once the newest has its receipt, and the answer says which entries are missing. If the question is about one entry and the rest is private, hand over [that entry with its own receipt](https://headlessoracle.com/witness#one-entry).

## How the other side checks it

They put the files in one folder and run this, with the ID they were given on the first day:

```sh
npx -y @headlessoracle/chirindo witness check agent.log --id <log ID>
```

```
UNCHANGED: entries 1 to 3 are what the witness saw.
Entries 1 to 3 were on record by 2026-12-23T14:15:34.144Z. 3 receipts.
One history: each of its receipts names the one before it by its hash, and the witness checked before signing that it extends it.
Bitcoin: not yet. The witness ties its receipts to Bitcoin every few minutes and a block confirms them some hours later.
```

The command asks Witness for the receipts itself. A wrong or doctored `agent.log.witness` can make the answer worse, not better: it can't make a changed entry read as unchanged. The answer begins with one of these:

- `UNCHANGED`: the entries up to the number it gives are what Witness saw. It says how many later ones have no receipt yet.
- `CHANGED`: an entry was edited, removed, added or moved after Witness saw it, or `agent.log.witness` belongs to other entries. The same can show when a file of a log in several files is missing or in the wrong place, so first ask whether you have all of them. The answer names the first span that no longer fits, and says nothing for the entries after it.
- `SHORTER`: Witness signed for entries that are not in the files, and the answer says for how many, or which. The copy is older than the last receipt, or entries were taken out, or a file of the log is missing, or [somebody else used the log's key](https://headlessoracle.com/auditors#key). It is also the answer when nothing certain shows where the entries given begin. Ask the owner for the rest.
- `ERASED`: the log's owner took out what some entries said. The answer names them, and the others were compared as usual.
- `NOT CHECKED`: something couldn't be read, asked or compared, for example because the files were named in the wrong order. That is no verdict on those entries. Read the line all the same: `A FALSE CLAIM` in it is something the owner has to explain.

Scripts can go by [the exit codes](https://headlessoracle.com/auditors#exit-codes). Witness also ties its receipts to the Bitcoin blockchain some hours later, which shows that they existed by then, whoever holds our key now. If our service is ever gone, the log can still be checked from [the file you keep](https://headlessoracle.com/witness#gone).

## If an entry has to be erased, or the log goes quiet

**Erasing.** A customer may ask you to erase their name. With a fingerprint of your own, no earlier hash that covers the entry fits any more, and nothing shows whether that was the only change. With Witness you can [take out what one entry said](https://headlessoracle.com/witness#erase), and every other entry can still be checked. The check then begins like this, with exit code 12:

```
ERASED: the log's owner removed what entry 12 said. The other entries, 1 to 41, are what the witness saw.
```

It also says between which two receipts the announcement of it came on record. The content can have gone at any time after that. Whoever already has an older copy of the log, or a receipt with that entry in it, can still show what it said, and how long the entry was stays visible. It is better to [keep personal details in a place of their own](https://headlessoracle.com/witness#personal-data) and only a hash of them in the log. Then you can delete them there, and the log still reads `UNCHANGED`. We don't say that this satisfies any law.

**Noticing silence.** A log that simply stops still checks out. If you send fingerprints by email, the other side notices when the emails stop. With Witness they can let a timer ask how old the newest receipt is, with the log ID alone:

```sh
npx -y @headlessoracle/chirindo witness check --id <log ID> --max-age 24h
```

Exit code 9 and the word `QUIET` mean that no receipt came for longer than that. A program that stopped, one that got no receipt because a free limit was used up, and an agent that had nothing to do look the same. So let something [write an entry once a day](https://headlessoracle.com/witness#quiet), or every 15 minutes with `--max-age 1h` where the agent handles money.

## What none of this proves

- That everything was logged. If the agent acted without writing an entry, or a whole run left no log, the log still checks out. Count in a second place and compare: the payment provider's list of refunds, or the scheduler's list of runs.
- That an entry is true. The times and names in it are its writer's word.
- That nothing changed before an entry was covered, by your email or by a receipt.
- That there is no second log. This is why the ID, or the first fingerprint, goes out on the first day.
- Which of several agents wrote an entry, if they share a log. Give each agent a log of its own when that matters, and keep the log's key where they can't read it: whoever has it can [get a false entry on record](https://headlessoracle.com/auditors#key).
- Why an entry was erased, or what it said. That is the owner's word.
- That the outside party is honest. A witness is one company with one key, ours included, and ours is small and new. For a log that matters, use two keepers that have nothing to do with each other.

Proof of this kind may support an audit, a claim or a dispute. What it is worth there is for the auditor, the insurer or the court to say.

## Questions

### How can I prove that my AI agent didn't change its records?

Give somebody outside your company the number of entries and a hash of the log while it is being written, and keep doing so. When they later get the log, they work out the same hash. If it matches, nothing up to that number was changed, removed or moved since they got the hash.

### A customer disputes a refund that our AI agent made. What do we need?

The log with the agent's decision and the refund, something outside your control that shows the log hasn't changed since that day, and the payment provider's own record of the money. The first two show what was decided. Only the third shows what was paid.

### What should we give an insurer or auditor after a claim?

All files of the log, the fingerprints or the log ID that they were given earlier, and the command to check it. Add the records that others keep, such as bank statements. Ask them what else they need, because which evidence they accept is for them to say.

### Isn't it enough to sign the log or use a hash chain?

Not for somebody who has to take your word for it. Whoever holds the key can change an entry and sign again, and a chain whose last entries were cut off still checks out. Both show only against something that you don't control.

### Do I need a service for this?

No. Two commands and an email are enough when the other side keeps the emails. A service saves both sides the keeping, covers each entry soon after it is written, and gives everyone the same way to check.

### Can I prove that a log I already have wasn't changed?

Only from the first outside proof on. A fingerprint or receipt taken today shows what the log says today. It says nothing about changes made before.

### Does the outside party get to read the log?

It doesn't have to, because a hash is enough. Witness gets a count, one hash, an ID, a time, a public key and a signature, a few more hashes that show that the log only grew, and, as with any request, your network address.

### What about personal data in the log?

Keep it out if you can. Keep the details elsewhere and put only a hash of them with a random value into the log, as [this recipe](https://headlessoracle.com/witness#personal-data) shows. Then you can delete them there and the log stays as it is. With Witness you can also erase an entry later. Every other entry can still be checked, and the check names the erased one, but copies that somebody already has aren't reached. We don't say that this satisfies any law.

### Does an unchanged log prove that the agent did what it says?

No. It shows that the entries are the ones that were there when they were covered. Whether an entry is true needs other evidence, such as a bank record or the other party's own log. So does whether something was left out: compare the number of refunds, or of runs, with a list that the agent doesn't write.

## Read more

- [Witness: how it works, the commands and the limits](https://headlessoracle.com/witness)
- [For auditors and insurers: how to check that an AI agent's logs are intact](https://headlessoracle.com/auditors)
- [The format, witness-log/1](https://github.com/LembaGang/chirindo/blob/main/docs/spec/witness-log-1.md), if you want to build your own checker
