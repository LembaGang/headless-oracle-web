# How to prove an AI agent's log wasn't changed

Headless Oracle · https://headlessoracle.com/prove-agent-log

Published 22 December 2026 by Headless Oracle, which makes and runs Witness, one of the options below.

Have somebody outside your company sign a receipt for each entry as it is written, covering what the entry says and its number in the log, and give the log's ID to whoever may check it on the first day. Later they compare your log with those receipts themselves, and an entry that was changed, removed or moved after its receipt shows.

If nobody outside your company ever has to trust the log, you need less: locked storage in a separate account is enough.

## Why your own signature or a hash chain isn't enough

In a hash chain, each entry carries a fingerprint of the one before it. If somebody without your key edits an entry, the chain breaks. That is worth having, and it is where most logs should start.

But two changes leave a chain that still checks out:

- **The key holder rewrites it.** Whoever holds the signing key can change an entry and sign the whole log again.
- **The end is cut off.** The entries that are left are still a valid chain.

Both show only against something that the log's owner doesn't control: a receipt, a count or a copy held by somebody else.

## The options, and what each one gives you

| Option | What you get | What to know |
|---|---|---|
| **Locked storage in another account you control** | Copies of the log that can't be overwritten or deleted while the lock lasts. Amazon S3 Object Lock in compliance mode, for example, [stops every user, the root user included](https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lock.html). | Enough when nobody outside your company has to trust you. Somebody outside still takes your word for what was written and when, because the account is yours. AWS says that in this mode a locked object can go early only if the whole account is deleted. |
| **A public transparency log, such as Rekor** | An append-only log that somebody else runs and anybody can check. The Sigstore project runs a public [Rekor](https://docs.sigstore.dev/logging/overview/). | What you add is public, and [can't be changed or removed later](https://docs.sigstore.dev/about/security/), so send only hashes. Rekor is built for software signing, so you work out yourself how your entries are numbered and found again. |
| **An outside receipt service** | A signed receipt, with a time, for each entry you send. | Simple, and good for proving one entry. Ask whether the receipts are numbered: a receipt for one entry by itself doesn't show that another is missing. You rely on that company and its key. |
| **An outside witness with numbered entries** | A signed receipt for the whole log so far: how many entries, and one hash over all of them. Each entry's receipt holds its number. | Shows missing and moved entries as well as changed ones. An entry is covered only once it has its receipt. You rely on that company and its key, and less so once its receipts are tied to something nobody controls, such as Bitcoin. |
| **Two keepers that have nothing to do with each other** | Two of the outside options above, from separate companies, for the same log. | For a log that matters. Neither company can be leaned on, fail or disappear and take your evidence with it. It is two services to run and two checks to make. |

What this page says about S3 Object Lock and Rekor is from their own documentation, read on 22 December 2026.

Our own service, Witness, is of the fourth kind. It isn't the only outside check there is. [This comparison of nine log tools and services](https://headlessoracle.com/scorecard/agent-log-tampering), ours included, says what each one's own documents say about five ways of changing a log.

## Do it now

Headless Oracle, which publishes this page, makes and runs Witness, the service used here. It is free for any number of entries, with no account. You need Node 20 or later and a log with one entry per line.

```sh
npx -y @headlessoracle/chirindo witness agent.log --follow
```

It prints a log ID and gives each new entry a receipt, within seconds, or within about three minutes when the log is busy. The log stays on your machine. For an agent that calls tools, a step that must wait for its receipt, or a table in Postgres, see [the ways to start](https://headlessoracle.com/witness#start).

## What to hand over on day one

- **The log ID.** Send it to the customer, insurer or auditor who may need to check the log one day, in a way that leaves a date on their side, such as an email. Without it, you could start the log again under a new ID and nobody would know.
- **How to check it.** One line is enough: the command below.
- **Which log it is.** Say what the agent writes to it, and when it started.

## How the auditor checks it

They get a copy of the log from you, and run this with the ID they were given on day one:

```sh
npx -y @headlessoracle/chirindo witness check agent.log --id <log ID>
```

The command fetches the receipts from Witness itself, so the only thing that comes from you is the log. It answers with one of these:

- `UNCHANGED`: every entry that has a receipt is what Witness saw. It also says how many later entries have none yet.
- `CHANGED`: an entry was edited, removed, added or moved, or an older file of a rotated log is missing. Give the command every file, oldest first.
- `SHORTER`: entries are missing, or the copy is older than the last receipt. Check a fresh copy.
- `NOT CHECKED`: the check couldn't be made. It says nothing about the log.

Witness ties its receipts to the Bitcoin blockchain some hours after it signs them. Add `--bitcoin` to compare them with the block. That shows that a receipt existed by then, whoever holds our key now. Entries from the last hours have no Bitcoin proof yet, so the Bitcoin line can read `NOT CHECKED`, or say that it confirms only the entries up to a number. That isn't a finding against the log. If our service is ever gone, the log can still be checked from [a file you keep](https://headlessoracle.com/witness#gone).

## What it doesn't prove

- That an entry is true.
- That everything the agent did was written to the log.
- That nothing changed before an entry had its receipt. With Witness, one log gets at most 40 receipts at once and then one every three minutes, so on a busy log an entry can wait about three minutes. It can be longer if Witness can't be reached or the day's free limit is used up.
- That there is no second log. This is why the ID is handed over on day one.
- That the outside party is honest. A witness is one company with one key, ours included. For a log that matters, use two keepers that have nothing to do with each other.

Receipts are evidence that may support an audit, a claim or a dispute. What they are worth there is for the auditor, the insurer or the court to say.

## Questions

### Does signing my agent's log prove that it wasn't changed?

Not to somebody who has to take your word for it. A signature shows that whoever holds the key signed this version. If you hold the key, you can change an entry and sign again, so the checker needs something you don't control, such as a receipt from an outside party.

### What if the last entries of the log are deleted?

The entries that are left still look like a complete log. The cut shows only against an outside record of how many entries there were. A receipt that holds the entry's number gives that.

### Can I prove that a log I already have wasn't changed?

Only from its first outside receipt on. A receipt taken today shows what the log said today. It says nothing about changes made before.

### Does the outside party get to read my agent's log?

It doesn't have to. A hash of the log is enough for a receipt. Witness gets a count, one hash, an ID, a time, a public key and a signature, and, as with any request, your network address.

### Does an unchanged log prove that the agent did what it says?

No. It shows that the entries are the ones that were there when they got their receipts. Whether an entry is true, and whether something was left out, needs other evidence, such as a bank record or the other party's own log.

## Read more

- [Witness: how it works, the commands and the limits](https://headlessoracle.com/witness)
- [For auditors and insurers: checking a log without relying on the operator](https://headlessoracle.com/auditors)
- [The format, witness-log/1](https://github.com/LembaGang/chirindo/blob/main/docs/spec/witness-log-1.md), if you want to build your own checker
