# How to check that an AI agent's logs are intact: a guide for auditors and insurers

Headless Oracle · https://headlessoracle.com/auditors

Compare the log with something that the operator doesn't control: receipts from an outside witness, or hashes of the log that you were sent at the time. On its own the file can't tell you whether it reads today as it did on the day, because the company that runs the agent keeps it. If you were given a log ID, [one command](https://headlessoracle.com/auditors#log-id) checks the log. If not, [this is what to ask for](https://headlessoracle.com/auditors#ask-for). Below that: how a check fits AIUC-1, SOC 2 and the EU AI Act, and what it doesn't show. The most important limit first: no check of a log shows an action, or a whole run, that was never logged. [Compare the numbers with a second source](https://headlessoracle.com/auditors#never-logged).

## 1. If you were given a log ID: one command

A log ID is what the operator's `chirindo witness` command prints when it starts. It names one log for good. Headless Oracle's Witness, a third party between you and the operator, has signed receipts for that log as it grew. Put the log and the file `agent.log.witness`, both from the operator, in one folder and run this, with Node 20 or later:

```sh
npx -y @headlessoracle/chirindo witness check agent.log --id <log ID>
```

```
UNCHANGED through entry 3 of 5. 2 entries NOT COVERED: nobody outside vouches for them.
Entries 1 to 3 were on record by 2026-12-23T14:15:34.144Z. 3 receipts.
One history: each of its receipts names the one before it by its hash, and the witness checked before signing that it extends it.
Bitcoin: not yet. The witness ties its receipts to Bitcoin every few minutes and a block confirms them some hours later.
```

That is what a test run on 23 December 2026 printed for a log of five entries. "What the witness saw" is short for this: Witness got the number of entries and one hash over them, never the entries, and the hash of the entries you were given is the same.

The command gets the receipts from Witness itself. `agent.log.witness` is needed because the public receipts don't let anybody guess at the entries. A doctored one can't make a changed entry read as unchanged: what comes with the log can make the answer worse, not better. Give the ID that you were sent on the first day, not one that comes with the log.

You don't have to compare numbers to notice a cut-off end. If Witness signed for more entries than you were given, the answer is `SHORTER`, with exit code 11, and says for how many. If the log was split into several files, name all of them, oldest first. If one is missing, the answer is `SHORTER` too, and names the entries that aren't there, as far as it can tell. In the wrong order, the answer is `NOT CHECKED` and gives the right one, as far as the entries have receipts. While the newest file has no receipt yet, a missing one can also make an honest log read `CHANGED`, and the answer then says that a file may be missing. So first ask whether you have all the files.

You can ask about a part. `--through 200` looks only at entries 1 to 200, and what Witness signed for after that doesn't count. Entries that got their receipt together can only be compared together: if your number falls in the middle of such a group, the exit code is 5, and the answer says up to which entry the next receipt goes. `--from 501` is for when you have only the newer files: it doesn't count then that entries 1 to 500 aren't given. Older entries that you do give are still compared. If a command that the operator sent you has one of these in it, leave it out: that is for you to decide. If it has `--witness` in it, the receipts come from somebody that the operator named, and not from us.

## 2. What the answers and exit codes mean

| Exit code | Answer | What it means for you |
|---|---|---|
| 0 | `UNCHANGED` | Every entry in the files is what Witness saw, and Witness signed for no more under that ID. The answer says by when. If you asked with `--from` or `--through`, what is missing outside of that part didn't count. It doesn't say that everything was logged. |
| 5 | `UNCHANGED through` an entry, `NOT CONFIRMED`, `NOT ERASED AS ANNOUNCED` or `NOT CHECKED` | Some entries have no receipt yet. Nothing vouches for those: treat them as the operator's word. Or the log says that it goes on from an earlier one, and nothing confirms that: see [below](https://headlessoracle.com/auditors#successor). Or an entry was announced as erased, and its content is still there: the operator can take it out at any time, and the announcement would then look older than the erasure. Or you asked with `--through` for a number in the middle of a group that got one receipt, or with `--from` or `--through` for entries that aren't in the files. |
| 7 | `UNCHANGED`, Witness not asked | The check ran offline, on the receipts that the operator kept. It would not show that the newest ones were left out, or that our signing key was replaced since. |
| 8 | `UNCHANGED`, Bitcoin proof overdue | The receipt for these entries is older than 48 hours and still has no Bitcoin proof. Ask us why. If you checked with `--offline`, the operator's file may only be older than the proof: ask them for it as it is now. It isn't a finding against the log. |
| 10 | `CHANGED` | An entry was edited, removed, added or moved after Witness saw it, or `agent.log.witness` doesn't belong to these entries. The same can show when a file of the log is missing or in the wrong place. So first ask whether you have all the files. The answer names the first entry, or span, that no longer fits, and says nothing for the entries after it. If you have all of them, in the right order, the operator has to explain it. They may have changed nothing: perhaps [somebody else had the log's key](https://headlessoracle.com/auditors#key) and got ahead of them, or their log was rotated by [copying and emptying it](https://headlessoracle.com/witness#rotation), which can lose lines without a word. If an entry was erased since your copy was made, the answer says so: ask for the log as it is now. An erased entry that no later entry announces counts as changed too, and so do entries added after the log was closed. An erasure that was stopped in the middle of an entry can look the same, and the answer says so: the operator then erases it again. |
| 11 | `SHORTER` | Witness signed for entries that are not in the files you gave. The first line says for how many, or which. Your copy may be older than the last receipt, entries may have been taken out, at the end or elsewhere, a file of the log may be missing, or [somebody else used the log's key](https://headlessoracle.com/auditors#key). Ask the operator for the rest. If they have no more than this, the answer says what to ask next. If the first line says that `where these entries begin isn't certain`, they are either only the newer ones, or all that there are with something wrong. It gives both readings, and nothing signed tells which is right: ask for all the files. |
| 12 | `ERASED` | The operator, or somebody else with the log's key, took out what some entries said. The answer names them, the reason they gave if there is one, and, if receipts show it, the two between which the announcement came on record. The content can have gone at any time after that. The other entries were compared, and are what Witness saw as far as the answer says. Ask why, and see [below](https://headlessoracle.com/auditors#erased). |
| 6 | `NOT CHECKED` | `agent.log.witness` is missing, belongs to another log, or ends before entries that you were given and that Witness signed for. The answer says which entries could not be compared: treat those as unproven. Ask the operator for the file as it is now. If they have no more than this, [somebody else may have used the log's key](https://headlessoracle.com/auditors#key), and the answer says what to ask next. |
| 9 | `QUIET` | Only when you ask with `--max-age`: no receipt came for longer than you allow, or Witness holds none for that log ID. An operator's program that stopped and an agent that had nothing to do look the same. So does a program that got no receipt, because a free limit was used up until 00:00 UTC or Witness couldn't be reached. See [below](https://headlessoracle.com/auditors#quiet). |
| 3 | `NOT CHECKED` | Witness, or with `--bitcoin` a block explorer, couldn't be reached. Or Witness asked to wait too long, or didn't say whether its signing key was replaced. Try again later. |
| 4 | `NOT CHECKED`, and the fault | A file, a receipt or a key can't be used, for example a packed file that is damaged, a receipt is missing, Witness left one out or contradicts itself, or what the log says of an earlier one is false. Or the Bitcoin block doesn't fit the receipt. Or the log that you named with `--before` isn't one that this log goes on from. Or, with `--max-age`, the newest receipt is dated later than your computer's clock: set the clock. Ask whoever the first line names. A file over a limit ends here too, so that a stranger's file can't keep you busy: more than three million entries, an `agent.log.witness` over 256 MB or a million lines, a packed log that unpacks to more than 1 GB, or a single line that is too long (64 MB in the log, 1 MB in `agent.log.witness`). It is compared up to there, and `--no-limits` reads all of it. |
| 2 | `NOT CHECKED`, or no answer | You named the log's files in the wrong order: the answer gives the right one. Or Witness holds no receipt for that log ID: compare the ID with the message you were sent, and if it is right, nothing vouches for the log. Or the command wasn't given in the right form. |

If several apply, the first of these counts, and the first line is about it: 10, 11, 12, 2, 4, 6, 3, 9, 5, 8, 7, 0. The others follow after `Apart from that`. `NOT CHECKED` is no verdict on the entries that couldn't be compared. Read the line all the same: `A FALSE CLAIM` in it is something the operator has to explain.

### If entries were erased

An operator can take out what an entry said, for example because a customer asked for their name to be erased. Every other entry can still be checked, and how long the erased one was stays visible. A test log of 40 entries, which got a receipt about every three minutes and whose entry 12 was erased, gave this answer on 24 December 2026. Entry 41 is the one that announces it. The third and fourth lines of the answer are explained [further down](https://headlessoracle.com/auditors#limits), under "Before an entry's first receipt":

```
ERASED: the log's owner removed what entry 12 said. The other entries, 1 to 41, are what the witness saw.
Entries 1 to 41 were on record by 2026-12-24T06:59:47.651Z. 5 receipts.
Entries 2 to 14 were first seen together on 2026-12-24T06:50:53.962Z, 2 minutes after the receipt before (2026-12-24T06:47:56.515Z). A change to them in between wouldn't show.
Entries 28 to 40 were first seen together on 2026-12-24T06:56:48.760Z, 2 minutes after the receipt before (2026-12-24T06:53:50.390Z). A change to them in between wouldn't show.
Entry 12 erased (request): announced in entry 41, which was on record by 2026-12-24T06:59:47.651Z and not yet at 2026-12-24T06:56:48.760Z. That dates the announcement: the content can have gone at any time after it.
What an erased entry said can't be checked any more; that some entry stood there by then can. Whoever holds a receipt for it with the entry in it, or an older copy of the log and its proof file, can still show what it said. An erasure is signed with the log's key: it is the word of whoever holds that key.
One history: each of its receipts names the one before it by its hash, and the witness checked before signing that it extends it.
Bitcoin: not yet. The witness ties its receipts to Bitcoin every few minutes and a block confirms them some hours later.
```

An operator could also erase what they would rather not show. The check can't tell, so ask for the reason in writing, and whether anybody still holds the entry. Whoever has a receipt with that entry in it, or an older copy of the log with its `agent.log.witness`, can still show what it said. So keep the copies that you were given. We don't say that erasing an entry this way satisfies any law.

### To notice that a log went quiet

If the log simply stops, a check finds nothing wrong with it. While the cover or the audit period runs, let a timer of your own ask for the age of the newest receipt. The log ID is enough, and you don't need the log:

```sh
npx -y @headlessoracle/chirindo witness check --id <log ID> --max-age 24h
```

```
QUIET: no new entry was put on record for 19 minutes: the newest receipt is from 2026-12-24T06:59:47.651Z. Either nothing was logged, or the program that gets the receipts stopped, or it got none: a free limit was used up, or the witness couldn't be reached.
This is the witness's answer: if it had left out a newer receipt, it would look the same.
The newest receipt covers entries 1 to 41. No log was given, so nothing was compared.
```

That is from a test log that had been left alone, with `15m` allowed in place of `24h`. Exit code 0 means that a receipt came within that time, 3 that Witness couldn't be asked. Agree with the operator that something writes an entry at least once a day. Otherwise a quiet day says nothing. How soon you notice depends on your numbers: asked every six hours, with 24 hours allowed, it can take 30. Where an agent handles money, agree on an entry every 15 minutes and ask with `--max-age 1h`. We send no alerts.

### If the log goes on in another one

A log can end and go on in a new one, for example because its key was lost. The new log's first entry then names the old one, and the old log's last entry names the new one if the operator still had a key to sign it. A line that begins with `Closed with entry` can stand under exit code 0: the old log is fine, but it isn't the whole story. Ask for the new log and check the two together:

```sh
npx -y @headlessoracle/chirindo witness check agent-2.log --id <new log ID> --before agent.log
```

What is wrong with the old log then counts in full. The first line says which log it is about: `in the log before this one`, or `in a log further back`. A log that this one doesn't go on from ends in exit code 4. If the old log has several files, put `--before` in front of each, oldest first. Whether the new log really goes on from the old one is a question of its own, and the answer has a sentence for it:

- `Confirmed by the old log's last entry`: whoever holds the old log's **recovery key** says so. That is a second key, made when the log began and meant to be kept where no agent can read it. If the old log's own key was lost or stolen, the exit code is never 0, not even then: that last entry can have no receipt, so it stays 5 after a lost key, and usually 6 when somebody got ahead with it. Go by the sentence and by what the answer says of the entries.
- `NOT CONFIRMED`: the old log's recovery key didn't sign, or there is none, or you didn't get the old log. Whoever had a copy of the old log's key could have done this. Ask the operator, and not at an address that you have only from the log.
- `A FALSE CLAIM`: the old log, or what Witness holds for it, says otherwise.

### If somebody else had the log's key

A log's key lies in a folder beside it, `.witness`. Whoever can read that folder, an agent included, has the key. They can't change an entry that has its receipt without a check showing it. But they can write a false next entry and have Witness sign for it before the operator does. Witness knows an operator only by the key, so it can't tell them apart.

- **The false entry is in the log you were given.** It reads `UNCHANGED`, because Witness did see it. In a log that several agents share, nothing shows who wrote an entry either.
- **The operator's own log no longer fits.** Witness refuses their version from then on. A check under the old ID reads `CHANGED`, `SHORTER` or `NOT CHECKED`, with exit code 10, 11 or 6. The earlier entries still fit their receipts.

The second case looks the same as a log that the operator changed. It is for them to show what happened: when they noticed it, whom they told, and what the bank's and the customer's records say. Their program stops and says `FORKED`, and they go on in a new log, made with `chirindo witness successor --overtaken`. Ask for that one, and check it with the old one as `--before`: the old log still reads as above, and the answer says whether its recovery key confirms the new one. Two things help, both before anything happens: the key where agents can't read it, and a [recovery key](https://headlessoracle.com/witness#recovery-key) from the first day.

## 3. What to ask the operator for

### When the cover or the audit period starts

- The log ID, in a message that leaves a date with you. Keep it yourself. A log started again under a new ID starts with no receipts, and only the old ID shows that there was another.
- What the log is for: which agent, which actions, since when, and whether there was an earlier log. And who else counts those actions or runs, so that you can compare later.
- Whether several agents write to the same log. Its receipts don't show which of them wrote an entry. Each needs a log of its own if that matters.
- Whether the agents can read the log's key, and whether there is a recovery key, kept elsewhere. It can only be made at the log's first use. [Why that matters](https://headlessoracle.com/auditors#key).
- How often an entry is written at the least, so that you can [notice when the log goes quiet](https://headlessoracle.com/auditors#quiet).
- How [personal data is kept out of it](https://headlessoracle.com/witness#personal-data). An entry can be erased later, but then nobody can check any more what it said.

### After a claim or a dispute

- All files of the log and `agent.log.witness`, as they are now.
- For every entry that was erased: when, why, and who still holds a copy or a receipt of it.
- **A count from a second source,** for the same period: the payment provider's list of refunds, or the scheduler's list of runs. Compare it with the entries. An action or a run that was never logged shows in no check of the log.
- The records that others keep: the bank's or payment provider's statement, the customer's own messages. A log shows what the agent wrote down, not what happened.
- For one action only: [that entry with its own receipt](https://headlessoracle.com/witness#one-entry), when the rest of the log is private.

### If they don't use a witness

You can still get most of this. Ask them to send you, every day or at least after every payment that matters, the number of entries and a SHA-256 hash of the log. Keep the messages. When you get the log, work out the same hash over that many entries: [the two commands are here](https://headlessoracle.com/prove-agent-log#yourself). Ask also for any timestamps from an independent authority. They show that a version existed by a date, but not that it was the only one.

## 4. How this fits AIUC-1, SOC 2 and the EU AI Act

| Rule book | What it asks | What a check against outside receipts gives you |
|---|---|---|
| **AIUC-1, control E015** (log model activity) | The control is mandatory. Its item E015.4, log integrity protection, stands under "May include", so it is optional. The [standard's page](https://standard.aiuc-1.com/accountability/log-model-activity) speaks of logs that are "tamper-evident and independently verifiable", in which "gaps, omissions, and reordering are detectable". As evidence it accepts, for example, write-once storage, hashes of the entries, append-only database settings or the features of a log platform. | Evidence that may support E015.4: changed, missing and moved entries show, and you verify it yourself. An outside witness is not required, and a customer can meet the item without one. |
| **SOC 2** | When an auditor relies on information that the client's own system produced, they need evidence that it is complete and accurate, as [an audit firm's guide of April 2026](https://forvismazars.us/forsights/2026/04/ipe-readiness-in-soc-examinations) explains with reference to the AICPA's and PCAOB's standards. | Evidence on one part of that: the entries up to a number are the ones that were there at a time, and none was taken out since without the check showing it. It doesn't show that every action was logged. That guide doesn't name an outside witness, and we don't say that SOC 2 asks for one. |
| **EU AI Act** | [Article 12](https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-12): high-risk systems must be able to record events automatically. [Article 26(6)](https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-26): those who use them keep the logs for at least six months. For the systems in Annex III this applies [from 2 December 2027](https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-113). Neither passage asks for tamper-evidence. | More than those two passages ask: a way to see that the logs which were kept are still the ones that were written. |

We read these pages on 23 December 2026, some of them as copies stored in the weeks before. AIUC-1 is updated every quarter, with the next version announced for 15 January 2027, so check the version that applies. We don't claim that any of these bodies has reviewed or endorsed Witness, and a check makes nobody compliant or certified. For an insurance claim, your own policy wording decides what counts.

### A sentence for your working papers

"On [date] we compared log [log ID] with the receipts that Headless Oracle's Witness holds for it. The hash of entries 1 to [N] is the one that Witness signed for by [time], and it had signed for no more entries under that ID. [M] later entries had no receipt or could not be compared. [K] entries had been erased by the operator. The check doesn't show that the entries are true, or that every action was logged."

## 5. What a receipt is, and what it is not

A witness receipt is Headless Oracle's signed statement of what it was shown and when: at `received_at`, a checkpoint, which is a number of entries and one hash over them, signed with that log's key. It is only as reliable as Headless Oracle and its signing key, except that once it is tied to Bitcoin it is also shown to have existed by then. It does not prove that the records are true, who controls the log's key, or that the records were written at the times they carry. Its field `checkpoint_ts` is the operator's own clock, which we don't check.

- **What was never logged.** If an agent acted without writing an entry, or a whole run left no log, the log still reads `UNCHANGED`. Witness sees numbers and hashes, not agents. The only way to notice is a second count that the operator's agent didn't write: the payment provider's list of refunds, or the scheduler's list of runs.
- **Before an entry's first receipt.** Changes made before an entry was covered don't show. The time in an entry is its writer's word, and the time of the receipt is ours: in the gap between the two it could have been changed. If one receipt was the first for many entries, also late in a log, the answer names the largest such group, and the one that came longest after the receipt before it. [Above](https://headlessoracle.com/auditors#erased) they are entries 2 to 14 and entries 28 to 40, each first seen together two minutes after the receipt before. That isn't a finding. A busy log gets a receipt only every three minutes, and the gap is longer when the operator's program stood still or a free limit was used up. It does mean that a change to those entries in between wouldn't show, so ask about a gap of hours or days. Other groups aren't named.
- **After the last receipt.** Later entries can still be changed or cut off without a trace. A receipt is no sign that the log is still being written.
- **One history for each log made with `chirindo witness`, by our rule.** Witness signs a new receipt for such a log only if the log extends the last version it signed for that ID, and each receipt names the one before it. So an operator can't show you one version and somebody else another, each with receipts under the same ID. It is Witness that has to keep this rule. Two receipts that contradict each other prove that it didn't, so keep the ones you get. The rule doesn't hold for [a log written by the gate](https://headlessoracle.com/auditors#gate).
- **Another log.** A log that the operator never shows you, or one started again under a new ID, isn't covered by the ID you hold.
- **Independent of the operator, not of us.** Headless Oracle runs Witness and also makes the command. For a log that matters, ask for two keepers that have nothing to do with each other.
- **The list of receipts isn't signed as a whole.** If Witness left the newest receipt out of its list, that would show only if the operator's file holds it. A missing earlier one shows, because the next receipt names it.

The full list is in the [Witness spec](https://api.headlessoracle.com/v1/witness/spec), under `honest_limits`, and in section 12 of [the format](https://github.com/LembaGang/chirindo/blob/main/docs/spec/witness-log-1.md).

## 6. Behind the command: get the receipts yourself

The command is open source, and you don't have to use it. A log ID has two parts, written `kid/session_id`. Ask Witness for every receipt it holds for that pair. The query is public and needs no account.

```sh
curl -sS 'https://api.headlessoracle.com/v1/witness/checkpoints?kid=<kid>&session_id=<session_id>'
```

The answer is `{ "kid", "session_id", "receipts": [...], "next_after" }`: at most 500 receipts ordered by count. If `next_after` is present, ask again with `&after=` set to it, and keep going until it is absent. A pair that Witness has never seen returns an empty list, not an error. If it answers 429 or 503, wait and ask again. When it knows how long, it says so in `Retry-After`.

To try it on the demo log from the homepage:

```sh
curl -sS 'https://api.headlessoracle.com/v1/witness/checkpoints?kid=jz-7FYorYzzTy10kk3T1z8pWn2Ln8JBBhcdweor1xjo&session_id=demo-purchasing-agent-76f75512-dfca-4385-8ad0-16117144c933'
```

### Check a receipt's signature

A receipt is signed with Ed25519 over all its fields except `signature`, keys sorted, as JSON with no whitespace. The signature is lowercase hex. The field `public_key_id` names the key. Receipts for logs whose `session_id` starts with `wl1-`, which is what `chirindo witness` writes, are signed with a key that is used for nothing else, `witness_2026_v1`. All others, such as the demo log's, are signed with `key_2026_v1`. Both are listed at [api.headlessoracle.com/v1/witness/keys](https://api.headlessoracle.com/v1/witness/keys). The command has the first one built in. If you check by hand, write the key down when you first use it, and don't take one from the operator.

How the entries become the hash in a receipt is written out in [the format, witness-log/1](https://github.com/LembaGang/chirindo/blob/main/docs/spec/witness-log-1.md), with test values. An entry is a line without its line break: blank lines, and one carriage return at the end of a line, aren't part of any entry. So a check says nothing about those, and entry 12 isn't always line 12. There is also [a short checker in Python](https://github.com/LembaGang/chirindo/tree/main/examples/witness-verify-python) for one entry's receipt, which was written from the format and shares no code with the command.

## 7. A log written by the Chirindo gate

The Chirindo gate sits in front of an agent's tools and writes its own log. Each entry is signed with the operator's key, carries the hash of the one before, and holds the `kid` and `session_id` to ask Witness for. If the operator starts it with `--witness`, checkpoints go to Witness every so many entries.

1. Ask for the complete session log, then fetch its receipts from Witness yourself, as above. A receipt file supplied by the operator relies on the operator; a query to `api.headlessoracle.com` does not. For such a log Witness signs every version it is sent, and marks only a second one with the same number of entries, with `"fork":"true"`. So compare the log with every receipt in the list, not only with the newest.
2. Run the open-source verifier offline. A log cut short or rewritten anywhere up to the last witnessed checkpoint fails, and the check names the lowest failing count.
3. Compare each `received_at` with the entries' times. That gap is the window in which history could have been rewritten before anyone witnessed it.

For such a log, the entry at a receipt's `count` must hash to its `last_entry_hash`, and `checkpoint_sha256` is the SHA-256 of the signed checkpoint.

- [In your browser](https://headlessoracle.com/verify): paste or drop a bundle of entries, checkpoint, operator key and witness receipt. Nothing is uploaded; the checks run on your machine.
- Offline: [@headlessoracle/receipt-verify](https://www.npmjs.com/package/@headlessoracle/receipt-verify) checks the log's signatures and links; `chirindo verify` from the [Chirindo repository](https://github.com/LembaGang/chirindo) checks the log against witness receipts.
- [Test kit: five tampering cases and an untouched control, chain alone against witnessed](https://github.com/LembaGang/chirindo/tree/main/examples/e015-4-kit). Run it before you rely on the tools. It prints what it expected for each case and what it got. Its witness is a local stand-in, so it shows how the check works and not that ours is independent.

## 8. Questions

Write to Mike Msebenzi, founder: mike@headlessoracle.com. What Witness is and how its plans work: [Chirindo Witness](https://headlessoracle.com/witness). The ways to keep a log honest, compared: [how to prove what an AI agent did, and that its log wasn't changed](https://headlessoracle.com/prove-agent-log).
