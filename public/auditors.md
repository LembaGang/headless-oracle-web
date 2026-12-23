# How to check that an AI agent's logs are intact: a guide for auditors and insurers

Headless Oracle · https://headlessoracle.com/auditors

An AI agent's audit log is kept by the company that runs the agent. On its own, the file can't tell you whether it reads today as it did on the day. You need something to compare it with that the operator doesn't control. This page says what to ask for, how to check it yourself, how it fits AIUC-1, SOC 2 and the EU AI Act, and what the answer doesn't show.

## 1. If you were given a log ID: one command

A log ID is what the operator's `chirindo witness` command prints when it starts. It names one log for good. Headless Oracle's Witness, a third party between you and the operator, has signed receipts for that log as it grew. Put the log and the file `agent.log.witness`, both from the operator, in one folder and run this, with Node 20 or later:

```sh
npx -y @headlessoracle/chirindo witness check agent.log --id <log ID>
```

```
UNCHANGED through entry 3 of 5. 2 entries NOT COVERED: nobody outside vouches for them.
Entries 1 to 3 were on record by 2026-12-23T08:00:12.740Z. 3 receipts.
One history: each of its receipts names the one before it by its hash, and the witness checked before signing that it extends it.
Bitcoin: not yet. The witness ties its receipts to Bitcoin every few minutes and a block confirms them some hours later.
```

That is what a test run on 23 December 2026 printed for a log of five entries. "What the witness saw" is short for this: Witness got the number of entries and one hash over them, never the entries, and the hash of the entries you were given is the same.

The command gets the receipts from Witness itself. `agent.log.witness` is needed because the public receipts don't let anybody guess at the entries. A doctored one can't make a changed entry read as unchanged. At most it keeps entries out of the comparison, and then the exit code is never 0. So compare the last entry number in the first lines with the end of the log. Give the ID that you were sent on the first day, not one that comes with the log.

If the log was split into several files, name all of them, oldest first. If you were given only the newer ones, the answer is about those entries alone and says that the earlier ones were not compared.

## 2. What the answers and exit codes mean

| Exit code | Answer | What it means for you |
|---|---|---|
| 0 | `UNCHANGED` | Every entry in the files is what Witness saw. The answer says by when. |
| 5 | `UNCHANGED` up to an entry | Some entries have no receipt yet, or were not in the files you gave. Nothing vouches for those: treat them as the operator's word. If the answer says that the record goes on to a later entry, Witness saw more than you could compare. Ask the operator for the log and `agent.log.witness` up to that entry. |
| 7 | `UNCHANGED`, Witness not asked | The check ran offline, on the receipts that the operator kept. It would not show that the newest ones were left out, or that our signing key was replaced since. |
| 8 | `UNCHANGED`, Bitcoin proof overdue | A receipt is older than 48 hours and still has no Bitcoin proof. Ask us why. It isn't a finding against the log. |
| 10 | `CHANGED` | An entry was edited, removed, added or moved after Witness saw it, or the operator signed a wrong key for reading the log. The answer names the entry, or the span where it is. Both are for the operator to answer. |
| 11 | `SHORTER` | Witness saw more entries than you were given. Either your copy is older than the last receipt, or the end was cut off, or the log went on elsewhere under the same ID. Ask for a fresh copy. If it is still shorter, ask where the missing entries are. |
| 6 | `NOT CHECKED`, or `UNCHANGED only through` an entry | `agent.log.witness` is missing, belongs to another log, or ends before entries that you were given and that Witness signed for. The answer says which entries could not be compared: treat those as unproven. Ask the operator for the whole file. |
| 3 | `NOT CHECKED` | Witness couldn't be reached. Try again later. |
| 4 | A fault, named in the first lines | A file, a receipt or a key can't be used, a receipt is missing, or Witness left one out or contradicts itself. If `UNCHANGED` stands below that, it is only about what could be compared. Ask whoever the first lines name. |
| 2 | `NOT CHECKED`, or no answer | Witness holds no receipt for that log ID, or the command wasn't given in the right form. Compare the ID with the message you were sent. If it is right, nothing vouches for the log. |

If several apply, the most serious one counts, in this order: 10, 11, 4, 6, 3, 5, 8, 7, 0. `NOT CHECKED` never says anything about the log.

## 3. What to ask the operator for

### When the cover or the audit period starts

- The log ID, in a message that leaves a date with you. Keep it yourself. A log started again under a new ID starts with no receipts, and only the old ID shows that there was another.
- What the log is for: which agent, which actions, since when, and whether there was an earlier log.
- Whether several agents write to the same log. Its receipts don't show which of them wrote an entry. Each needs a log of its own if that matters.
- How personal data is kept out of it, since [an entry can't be erased later](https://headlessoracle.com/witness#personal-data) without the log reading `CHANGED`.

### After a claim or a dispute

- All files of the log and `agent.log.witness`, as they are now.
- The records that others keep: the bank's or payment provider's statement, the customer's own messages. A log shows what the agent wrote down, not what happened.
- For one action only: [that entry with its own receipt](https://headlessoracle.com/witness#one-entry), when the rest of the log is private.

### If they don't use a witness

You can still get most of this. Ask them to send you, every day or at least after every payment that matters, the number of entries and a SHA-256 hash of the log. Keep the messages. When you get the log, work out the same hash over that many entries: [the two commands are here](https://headlessoracle.com/prove-agent-log#yourself). Ask also for any timestamps from an independent authority. They show that a version existed by a date, but not that it was the only one.

## 4. How this fits AIUC-1, SOC 2 and the EU AI Act

| Rule book | What it asks | What a check against outside receipts gives you |
|---|---|---|
| **AIUC-1, control E015** (log model activity) | The control is mandatory. Its item E015.4, log integrity protection, stands under "May include", so it is optional. The [standard's page](https://standard.aiuc-1.com/accountability/log-model-activity) speaks of logs that are "tamper-evident and independently verifiable", in which "gaps, omissions, and reordering are detectable". As evidence it accepts, for example, write-once storage, hashes of the entries, append-only database settings or the features of a log platform. | Evidence that may support E015.4: changed, missing and moved entries show, and you verify it yourself. An outside witness is not required, and a customer can meet the item without one. |
| **SOC 2** | When an auditor relies on information that the client's own system produced, they need evidence that it is complete and accurate, as [an audit firm's guide of April 2026](https://forvismazars.us/forsights/2026/04/ipe-readiness-in-soc-examinations) explains with reference to the AICPA's and PCAOB's standards. | Evidence on one part of that: the entries up to a number are the ones that were there at a time, and none was taken out since. It doesn't show that every action was logged. That guide doesn't name an outside witness, and we don't say that SOC 2 asks for one. |
| **EU AI Act** | [Article 12](https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-12): high-risk systems must be able to record events automatically. [Article 26(6)](https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-26): those who use them keep the logs for at least six months. For the systems in Annex III this applies [from 2 December 2027](https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-113). Neither passage asks for tamper-evidence. | More than those two passages ask: a way to see that the logs which were kept are still the ones that were written. |

We read these pages on 23 December 2026, some of them as copies stored in the weeks before. AIUC-1 is updated every quarter, with the next version announced for 15 January 2027, so check the version that applies. We don't claim that any of these bodies has reviewed or endorsed Witness, and a check makes nobody compliant or certified. For an insurance claim, your own policy wording decides what counts.

### A sentence for your working papers

"On [date] we compared log [log ID] with the receipts that Headless Oracle's Witness holds for it. The hash of entries 1 to [N] is the one that Witness signed for by [time]. [M] later entries had no receipt or could not be compared. The check doesn't show that the entries are true, or that every action was logged."

## 5. What a receipt is, and what it is not

A witness receipt is Headless Oracle's signed statement of what it was shown and when: at `received_at`, a checkpoint, which is a number of entries and one hash over them, signed with that log's key. It is only as reliable as Headless Oracle and its signing key, except that once it is tied to Bitcoin it is also shown to have existed by then. It does not prove that the records are true, who controls the log's key, or that the records were written at the times they carry.

- **Before the first receipt.** Changes made before an entry was covered don't show. Compare the time in an entry with the time of its receipt: that gap is when it could have been changed. If a log's first receipt covers many entries at once, the answer says so.
- **After the last receipt.** Later entries can still be changed or cut off without a trace.
- **One history, by our rule.** Witness signs a new receipt for a log only if the log extends the last version it signed for that ID, and each receipt names the one before it. So an operator can't show you one version and somebody else another, each with receipts under the same ID. It is Witness that has to keep this rule. Two receipts that contradict each other prove that it didn't, so keep the ones you get.
- **Another log.** A log that the operator never shows you, or one started again under a new ID, isn't covered by the ID you hold.
- **Independent of the operator, not of us.** Headless Oracle runs Witness and also makes the command. For a log that matters, ask for two keepers that have nothing to do with each other.
- **The list of receipts isn't signed as a whole.** If Witness left the newest receipt out of its list, that would show only if the operator's file holds it. A missing earlier one shows, because the next receipt names it.

The full list is in the [Witness spec](https://api.headlessoracle.com/v1/witness/spec), under `honest_limits`, and in section 12 of [the format](https://github.com/LembaGang/chirindo/blob/main/docs/spec/witness-log-1.md).

## 6. Behind the command: get the receipts yourself

The command is open source, and you don't have to use it. A log ID has two parts, written `kid/session_id`. Ask Witness for every receipt it holds for that pair. The query is public and needs no account.

```sh
curl -sS 'https://api.headlessoracle.com/v1/witness/checkpoints?kid=<kid>&session_id=<session_id>'
```

The answer is `{ "kid", "session_id", "receipts": [...], "next_after" }`: at most 500 receipts ordered by count. If `next_after` is present, ask again with `&after=` set to it, and keep going until it is absent. A pair that Witness has never seen returns an empty list, not an error. If it answers 429 or 503, wait as long as it says and ask again.

To try it on the demo log from the homepage:

```sh
curl -sS 'https://api.headlessoracle.com/v1/witness/checkpoints?kid=jz-7FYorYzzTy10kk3T1z8pWn2Ln8JBBhcdweor1xjo&session_id=demo-purchasing-agent-76f75512-dfca-4385-8ad0-16117144c933'
```

### Check a receipt's signature

A receipt is signed with Ed25519 over all its fields except `signature`, keys sorted, as JSON with no whitespace. The signature is lowercase hex. The field `public_key_id` names the key. Receipts for logs whose `session_id` starts with `wl1-`, which is what `chirindo witness` writes, are signed with a key that is used for nothing else, `witness_2026_v1`. All others, such as the demo log's, are signed with `key_2026_v1`. Both are listed at [api.headlessoracle.com/v1/witness/keys](https://api.headlessoracle.com/v1/witness/keys). Write the key down when you first use it, and don't take one from the operator.

How the entries become the hash in a receipt is written out in [the format, witness-log/1](https://github.com/LembaGang/chirindo/blob/main/docs/spec/witness-log-1.md), with test values. There is also [a short checker in Python](https://github.com/LembaGang/chirindo/tree/main/examples/witness-verify-python) for one entry's receipt, which was written from the format and shares no code with the command.

## 7. A log written by the Chirindo gate

The Chirindo gate sits in front of an agent's tools and writes its own log. Each entry is signed with the operator's key, carries the hash of the one before, and holds the `kid` and `session_id` to ask Witness for. Checkpoints go to Witness every so many entries.

1. Ask for the complete session log, then fetch its receipts from Witness yourself, as above. A receipt file supplied by the operator relies on the operator; a query to `api.headlessoracle.com` does not.
2. Run the open-source verifier offline. A log cut short or rewritten anywhere up to the last witnessed checkpoint fails, and the check names the lowest failing count.
3. Compare each `received_at` with the entries' times. That gap is the window in which history could have been rewritten before anyone witnessed it.

For such a log, the entry at a receipt's `count` must hash to its `last_entry_hash`, and `checkpoint_sha256` is the SHA-256 of the signed checkpoint.

- [In your browser](https://headlessoracle.com/verify): paste or drop a bundle of entries, checkpoint, operator key and witness receipt. Nothing is uploaded; the checks run on your machine.
- Offline: [@headlessoracle/receipt-verify](https://www.npmjs.com/package/@headlessoracle/receipt-verify) checks the log's signatures and links; `chirindo verify` from the [Chirindo repository](https://github.com/LembaGang/chirindo) checks the log against witness receipts.
- [Test kit: five tampering cases and an untouched control, chain alone against witnessed](https://github.com/LembaGang/chirindo/tree/main/examples/e015-4-kit). Run it before you rely on the tools. It prints what it expected for each case and what it got. Its witness is a local stand-in, so it shows how the check works and not that ours is independent.

## 8. Questions

Write to Mike Msebenzi, founder: mike@headlessoracle.com. What Witness is and how its plans work: [Chirindo Witness](https://headlessoracle.com/witness). The ways to keep a log honest, compared: [how to prove what an AI agent did, and that its log wasn't changed](https://headlessoracle.com/prove-agent-log).
