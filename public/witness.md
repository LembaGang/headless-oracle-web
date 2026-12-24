# Chirindo Witness

Headless Oracle · https://headlessoracle.com/witness

Agent logs your auditor can check without trusting you.

Witness is an independent third party for your AI agent's audit log. While one command runs beside the log, each new entry gets a signed receipt from us: normally within seconds, or within about three minutes when the log is busy. The receipts cover what each entry says and its number, so if one is later changed, removed or moved, a check of the whole log shows it.

```sh
npx -y @headlessoracle/chirindo witness agent.log --follow
```

- A customer, an insurer or an auditor gets the receipts straight from us, not from you.
- Receipts are tied to the Bitcoin blockchain some hours later, which shows that they existed by then.
- The whole log can be checked on the checker's own machine, and from the file you keep even if our service is gone.
- The log stays with you. We get hashes, a count, an ID, a time and what signs them, and, as with any request, your network address.
- Witness only knows what is in the log. An action, or a whole run, that was never logged doesn't show. [Compare the numbers with a second source](https://headlessoracle.com/witness#never-logged), such as your payment provider's list.

Free, with no account, for any number of entries: up to 600 new checkpoints a UTC day for each log key, 1,200 for each network address and 5,000 for all free users together. One checkpoint covers any number of entries. Over a limit, new entries wait for a later receipt, at the earliest after 00:00 UTC, and others can use up the shared limit. Paid plans get their own key and quota.

- [Start free](https://headlessoracle.com/witness#start)
- [Evidence Starter, $49/month](https://headlessoracle.com/pricing#witness)

## How it works

1. **Your agent writes its log, as now.** Any file with one entry per line will do, as long as entries are only added. Blank lines aren't entries. A Postgres table works through an export.
2. **Each entry gets a receipt.** The command runs beside the log. It makes one hash over all entries so far, signs it and sends it to Witness, which signs a receipt with the time. One receipt covers every entry up to then, and each entry gets its own from it: this entry, with this number, in this log.
3. **Anyone with the log ID checks it.** They compare the log with the receipts, which the command fetches from Witness itself. Checking is free and the tools are open source.

### What is sent

Your entries never leave your machine. Witness gets a count, one hash, an ID, a time, a public key and a signature, a few more hashes that show that the log only grew, and, as with any request, your network address.

### What a receipt shows, and what it doesn't

A receipt is Headless Oracle's signed statement of what it was shown and when. It is only as reliable as Headless Oracle and its signing key, except that once it is tied to Bitcoin it is also shown to have existed by then.

It does not show that an entry is true, or who holds the log's key. Times and names inside an entry are its writer's word; only the time of the receipt is ours. It does not show changes made before an entry had its receipt. It is no sign that the log is still being written, but anyone with the log ID can [ask how old the newest one is](https://headlessoracle.com/witness#quiet).

- **It can't see what was never logged.** If an agent acts without writing an entry, or a whole run leaves no log, nothing here shows it: the log still reads `UNCHANGED`. So count in a second place, and compare: the refunds in the log with your payment provider's list of refunds, or the runs in the log with your scheduler's.
- **One history for each log made with `chirindo witness`.** Witness signs a new receipt for such a log only if the log extends the last version it signed for that ID, and each receipt names the one before it. So the owner can't have one version signed for a customer and another for an insurer under the same ID. It is Witness that has to keep this rule. One receipt alone can't show that Witness broke it. Two receipts that contradict each other would. A check of the whole log compares it with every receipt that Witness lists or `agent.log.witness` holds. If the newest one were left out of both, that would not show. For a log written by [the gate](https://headlessoracle.com/witness#gate) Witness doesn't keep this rule: it signs every version it is sent, and marks only a second one with the same number of entries. So compare such a log with every receipt that Witness lists.
- **A busy log waits.** One log asks for at most 40 receipts at once and then one every three minutes. With [a plan's key](https://headlessoracle.com/witness#pricing) it is a fifth of the day's quota at once, and the rest spread over the day. Every entry still gets covered, but it can wait about three minutes, or longer if the command isn't running, Witness can't be reached or a daily limit is used up. The command says which entries are still waiting. A change made while an entry waits doesn't show, and a check names the largest group of entries that was [first seen together](https://headlessoracle.com/auditors#limits), and the one that came longest after the receipt before it.
- **Free use has daily limits, and others can use up the shared ones.** For each UTC day they are 600 new checkpoints for each log key, more than the command asks for one log, and 1,200 for each network address, with at most 30 logs that Witness hasn't seen before. An address is an IPv4 address or an IPv6 /64, so one office may share it. The IPv6 networks around it have limits too: 1,500 for a /56, and 1,800 with at most 60 new logs for a /48. All free users together have 5,000: at most 2,500 for logs first seen that day, and at most 3,500 for those first seen within 7 days, that day included, so that older logs keep a part. Somebody with several logs and addresses can still use all of it up. Over a limit, new free checkpoints are refused until 00:00 UTC. Your entries are still written, and the next receipt covers them, but a change made before that doesn't show. One address may also send only about 60 requests a minute, so several busy logs behind one address may have to wait. A paid plan has a quota of its own, and free use doesn't count against it. If your cover must not have gaps because of the free limits, you need one. It doesn't help when Witness itself is down or its store is full: then nobody gets a new receipt, and your entries wait.
- **Bitcoin follows later.** It usually takes some hours. Until then a receipt rests on our word.
- **A log can be started again under a new ID.** Such a log starts with no receipts. So give the log ID to whoever may check the log on the first day.
- **It doesn't show which agent wrote an entry.** All programs that write one log share its key. If that matters, give each agent a log of its own.
- **Whoever has the log's key can get ahead of you.** They can't change an entry that has its receipt without a check showing it. But they can have Witness sign for a false next entry before you do. Witness can't tell them from you, and refuses your version from then on. You then go on [in a new log](https://headlessoracle.com/auditors#key). So keep the folder `.witness` where agents can't read it, and make a [recovery key](https://headlessoracle.com/witness#recovery-key) at the start.
- **Erasing an entry always shows.** You can [take out what an entry said](https://headlessoracle.com/witness#erase), and every other entry can still be checked. A check of the log then says `ERASED` and names the entry. It can't reach copies that somebody already has, so [keep personal details out of the log](https://headlessoracle.com/witness#personal-data) from the start.
- **The log ID opens the list of receipts.** Whoever has it can read how many entries the log had, when, and how often it got a receipt, and can go on watching. The ID is also in every receipt. They can't read an entry, or confirm a guess at one. Whoever has the file `agent.log.witness` can test guesses at the entries it covers, so treat it like the log.
- **Witness is one company,** and the same company makes the command. For a log that matters, use two keepers that have nothing to do with each other. Then neither can be leaned on, fail or disappear alone.

The full list is in the [Witness spec](https://api.headlessoracle.com/v1/witness/spec), under `honest_limits`.

## Start in a minute

You need Node 20 or later. There is no account and no key to set up. We have tested it on Linux, and not yet on Windows or a Mac.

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

This is what a build of 0.8.0 printed on 23 December 2026 against a test copy of the service, so the live Witness doesn't know the log IDs on this page. The three entries are those of [this example](https://headlessoracle.com/prove-agent-log#example). The second line is about the [recovery key](https://headlessoracle.com/witness#recovery-key), which can only be made at a log's first use: if the log matters, take the next step first. If your log has entries already, it says first that nothing vouches for them so far.

It watches the log and gets a receipt for each new entry. Beside the log it keeps a file, `agent.log.witness`, with the receipts and what a checker needs to compare them with the entries.

### Give out the log ID on the first day, and make a recovery key

To get the log's ID before the first entry is written, ask for it. `--recovery-key` makes a recovery key too, in a file that must not be in the log's folder:

```sh
npx -y @headlessoracle/chirindo witness id agent.log --recovery-key /media/usb/agent.recovery
```

Send that ID, today, to whoever may need to check the log one day: a customer, an insurer, an auditor. An email will do, because it leaves a date on their side.

The **recovery key** is for the day when the log's own key is stolen or lost. Then only it can confirm to a checker which new log goes on from this one. Keep the file where no agent can read it, on a USB stick for example. It can only be made now, at the log's first use. Without `--recovery-key` everything else works the same.

### If your agent calls tools (MCP)

```sh
npx -y @headlessoracle/chirindo witness mcp /full/path/to/agent.log
```

The agent gets five tools: `record_action`, `check_log`, `get_receipt`, `get_log_id` and `make_evidence`.

### Before a step that must not go unrecorded

```sh
npx -y @headlessoracle/chirindo witness record agent.log '{"refund":"R-1042","amount":"49.00"}'
```

Exit code 0 means that the entry has its receipt, so the refund can go out. Exit code 5 means that the entry is in the log but has no receipt yet, so don't record it again. `NOT RECORDED` in an answer means that it isn't in the log, for example because the log has ended: then the answer begins with `CLOSED` and names the new one. After exit code 5 the next `record` covers the entry, or a `--follow` that runs beside it. If neither comes, run `npx -y @headlessoracle/chirindo witness agent.log` a few minutes later, because `record` leaves nothing running. After 40 receipts in a short time exit code 5 is the usual answer, and it comes at once. From Node, and for a table in Postgres, new or already there, see [the Chirindo README](https://github.com/LembaGang/chirindo#a-receipt-for-every-action). To check a table, export it again: the file from an earlier export wouldn't show an edit in the table.

### Keep it running

An agent that uses the MCP server, or code that uses the Node library, gets its receipts without `--follow` for as long as it runs. For `--follow` there is [a ready systemd unit and a container recipe](https://github.com/LembaGang/chirindo/tree/main/examples/keep-running). A second `--follow` on the same log waits, and takes over when the first one stops.

Keep three things on a disk that lasts: the log, `agent.log.witness`, and the folder `.witness`. The folder holds the log's private key. Back it up and never hand it over. On Linux only the user who runs the command, and root, can read it. An agent that starts the MCP server or uses the library normally runs as the same user, and could read the key.

If you can, run `--follow` as another user than your agents, in a folder that they can't open. That user needs to be able to read the log, and nothing more:

```sh
mkdir -m 700 ~/witness && cd ~/witness
ln -s /var/log/agent/agent.log agent.log
npx -y @headlessoracle/chirindo witness agent.log --follow
```

The key and `agent.log.witness` are then in that folder, and the log stays where it was. If the log was rotated while the command wasn't running, name the older file: `--rotated /var/log/agent/agent.log.1`. In this set-up older files aren't found by themselves: name them with `--rotated` for [`erase`](https://headlessoracle.com/witness#erase) too, and add them by hand to the command for the checker. And only root can use `erase`, `record` and `successor` there, because that user may not write the log. Every file stays with the user it belongs to. A copy on another machine works too, if each line is sent there as it is written: followed there, it gets its receipts there. An agent can still write what it likes into its log, or stop writing.

Without the folder the log can't go on under the same ID, unless you let the keys come from a secret of your own, as the README explains for containers. If it is lost, this goes on in a new log that names the old one: `npx -y @headlessoracle/chirindo witness successor --lost-key agent.log agent-2.log --recovery-key <its file>`. If the old log has no recovery key, give the option all the same, with a new file in another place. A check still says that nothing confirms the new log, but the new log then has a key for its own end.

### If the log is split into several files

Rotate by renaming the file, not by copying and emptying it. Copying and emptying can lose lines without a word, and a check of all the files can then read `CHANGED` though nobody changed anything. While the command runs, it reads the renamed file to its end and goes on with the new one. If the log was rotated while it wasn't running, and it isn't certain which files belong to it, the command stops, sends nothing and asks. It prints a command for each way it can have been: run the one that is true, because a wrong answer can't be taken back. A checker names all the files, oldest first, and `npx -y @headlessoracle/chirindo witness evidence agent.log` prints the command with all of them. Named in the wrong order, the check says so and gives the right one, as far as the entries have receipts. If a file is missing, it says which entries aren't there, as far as it can tell. For a log that was split after entry 500 and got a receipt about every three minutes, a check with only the newer file printed this on 24 December 2026, with exit code 11:

```
SHORTER: entries 501 to 900 are unchanged. Entries 1 to 500 are not in the files you gave.
Ask for the older files too, and name all of them, oldest first.
Entries 501 to 900 were on record by 2026-12-24T06:59:45.153Z. 5 receipts.
Entries 501 to 700 were first seen together on 2026-12-24T06:56:48.319Z, 2 minutes after the receipt before (2026-12-24T06:53:51.313Z). A change to them in between wouldn't show.
One history: each of its receipts names the one before it by its hash, and the witness checked before signing that it extends it.
Bitcoin: not yet. The witness ties its receipts to Bitcoin every few minutes and a block confirms them some hours later.
```

### Personal data: keep it out of the log

A customer may ask you to erase their name. You can [erase an entry](https://headlessoracle.com/witness#erase), but every check says so from then on. If you plan ahead, you don't need that: keep the details in your own database, together with a random value, and put only a hash of the two into the log:

```js
import { createHash, randomBytes } from "node:crypto";
const details = JSON.stringify({ name: "Jane Doe", street: "1 Example Road" });
const salt = randomBytes(32).toString("hex");
const details_sha256 = createHash("sha256").update(salt + details).digest("hex");
console.log("in your database:", { id: "c-81", salt, details });
console.log("in the log:", JSON.stringify({ step: "refund approved", amount: "49.00", details_sha256 }));
```

If there is a dispute, you show the details and the random value, and anybody can work out the hash and find it in the log. If the customer asks to be erased, delete both. The log stays as it is and still reads `UNCHANGED`, and what is left in it says nothing about them, as long as nothing else in the entry does. Use a new random value for each entry. Without one, a name could be guessed from its hash. Backups and copies of the database keep what they have. We don't say that this satisfies any law: ask whoever advises you on data protection. [A small script](https://github.com/LembaGang/chirindo/tree/main/examples/witness-details) does the same with a file in place of the database.

### If an entry has to go: erasing it

You can take the content of a single entry out of your log, for example a customer's name or a password that was logged by mistake. Every other entry can still be checked against the receipts. Stop `--follow`, or whatever else gets this log's receipts. The program that writes the log can go on. Then run:

```sh
npx -y @headlessoracle/chirindo witness erase agent.log 12
npx -y @headlessoracle/chirindo witness erase agent.log 12 --reason request --yes
```

The first line only shows what would go, and ends with exit code 2. The second does it, also in older files of the log that stand beside it, and there is no way back. The reason is one of `request`, `retention`, `mistake` and `other`, and can be left out. First a new entry at the end of the log, signed with the log's key, announces it. Then the entry is written over where it stands, with `{"erased":true}` and spaces, so how long it was stays visible. If this is stopped halfway, run the same command again. For a log of 40 entries whose entry 12 held a customer's name, and which got a receipt about every three minutes, a check printed this afterwards, with exit code 12, in a test on 24 December 2026 against a copy of the service:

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

So the log never passes for an untouched one. If something else was changed as well, the answer is `CHANGED` and names the erased entry too. Know this before you count on it:

- **It can't reach copies.** Whoever already has an older copy of the log with its `agent.log.witness`, or a receipt with that entry in it, can still show what it said. That includes your own backups. Whoever has only the older `agent.log.witness` can still test guesses at the entry.
- **The reason is your word.** A check shows that an entry was erased, and between which two receipts the announcement came on record. The content can have gone at any time after that. While it is announced and still there, a check says `NOT ERASED AS ANNOUNCED`, with exit code 5. A check can't show what the entry said, or whether the reason is true.
- **It needs the log's private folder** and a user who may write the log's files, and the entry must have its receipt already. The lines that announce an erasure, or that end one log and open the next, can't be erased.
- **If the log's keys come from a secret of your own,** whoever has that secret can still test guesses. [The README says what to do then](https://github.com/LembaGang/chirindo#taking-an-entrys-content-out).

We don't say that this satisfies any law. It is better to keep such details out of the log from the start, as above.

### What to hand over when there is a question

Hand over the log and `agent.log.witness`, together. The checker puts them in one folder and runs this, with the ID they were given on the first day:

```sh
npx -y @headlessoracle/chirindo witness check agent.log --id <log ID>
```

```
UNCHANGED through entry 3 of 5. 2 entries NOT COVERED: nobody outside vouches for them.
Entries 1 to 3 were on record by 2026-12-23T14:15:34.144Z. 3 receipts.
One history: each of its receipts names the one before it by its hash, and the witness checked before signing that it extends it.
Bitcoin: not yet. The witness ties its receipts to Bitcoin every few minutes and a block confirms them some hours later.
```

Here the command that gets the receipts was stopped after the third entry. The check finds `agent.log.witness` by itself and asks Witness for the receipts. What is handed over with a log can make the answer worse, not better: a doctored file can't make a changed entry read as unchanged. The answer begins with one of these:

- `UNCHANGED`: the entries up to the number it gives are what Witness saw. It says how many later ones are not covered. If a `but` follows, read on: nothing confirms where the log comes from, or an entry was announced as erased and is still there.
- `CHANGED`: an entry was edited, removed, added or moved after Witness saw it, or `agent.log.witness` belongs to other entries. The same can show when a file of a log in several files is missing or in the wrong place, so first ask whether you have all of them. The answer names the first span that no longer fits, and says nothing for the entries after it.
- `SHORTER`: Witness signed for entries that are not in the files, and the answer says for how many, or which. The copy is older than the last receipt, or entries were taken out, or a file of the log is missing, or [somebody else used the log's key](https://headlessoracle.com/auditors#key). It is also the answer when nothing certain shows where the entries given begin. Ask the owner for the rest.
- `ERASED`: the log's owner took out what some entries said. The answer counts and names them, and the others were compared as usual.
- `NOT CHECKED`: something couldn't be read, asked or compared, and the answer says what. Without `agent.log.witness`, for example, the entries can't be compared. That is no verdict on those entries. Read the line all the same: `A FALSE CLAIM` in it is something the owner has to explain.

Scripts can go by [the exit code](https://headlessoracle.com/auditors#exit-codes). `--through 200` looks only at entries 1 to 200. `--from 501` is for whoever has only the newer files: it doesn't count then that entries 1 to 500 aren't given. The page for auditors also says what it means when [a log goes on in another](https://headlessoracle.com/auditors#successor). Add `--bitcoin` to compare the receipts with the Bitcoin block they are tied to. A receipt from the last hours has no Bitcoin proof yet, and the answer says so. That isn't a finding against the log.

### To notice that the receipts stopped

If a log simply stops, a check finds nothing wrong with it. So whoever relies on the log can ask how old the newest receipt is, with the log ID alone. Let a timer of your own run this, every six hours for example:

```sh
npx -y @headlessoracle/chirindo witness check --id <log ID> --max-age 24h
```

```
QUIET: no new entry was put on record for 19 minutes: the newest receipt is from 2026-12-24T06:59:47.651Z. Either nothing was logged, or the program that gets the receipts stopped, or it got none: a free limit was used up, or the witness couldn't be reached.
This is the witness's answer: if it had left out a newer receipt, it would look the same.
The newest receipt covers entries 1 to 41. No log was given, so nothing was compared.
```

That is from a test log that had been left alone, with `15m` allowed in place of `24h`. Exit code 9 means that no receipt came for longer than you allow, 0 that one did, and 3 that Witness couldn't be asked. A program that stopped and an agent that had nothing to do look the same here. So does a program that got no receipt, because a free limit was used up until 00:00 UTC or Witness couldn't be reached. So let something write an entry now and then, once a day for example. How soon silence shows is up to you: with these numbers it can take 30 hours. If an agent handles money, let it write an entry every 15 minutes, and ask every 15 minutes with `--max-age 1h`:

```sh
npx -y @headlessoracle/chirindo witness record agent.log '{"heartbeat":true}'
```

We send no alerts. The README has [a line for cron that sends you a mail](https://github.com/LembaGang/chirindo#noticing-that-the-receipts-stopped).

### To show one entry and not the others

```sh
npx -y @headlessoracle/chirindo witness receipt agent.log 2 --out entry-2.json
npx -y @headlessoracle/chirindo witness verify entry-2.json
```

```
VALID: this entry was number 2 in log zEq9qzp-D7maE7CUcDUWonTHsIn73798x-CNX2yIig4/wl1-WsI8O_LkhDItQmHXd_FR4B3WsRfYF6Ek-2dMQlXLGbU. The witness signed for it on 2026-12-23T14:15:32.139Z.
The entry, in its writer's words: '{"at":"2026-12-23T14:15:32Z","order":"A-1042","step":"refund approved","amount":"98.00","currency":"USD","reason":"both items"}'
Compare the log ID with the one you were given: anybody can start a log.
It holds no Bitcoin block yet, so it rests on the witness's signature.
Before signing, the witness checked that these 2 entries extend the 1 it had signed for before: one history, for whoever trusts the witness. A second version signed against that rule would show when the whole log is checked: chirindo witness check <log> --id <log ID>.
```

The file holds that one entry, its number and its receipt. The other entries stay with you. To leave out the entry's text as well, add `--sealed` to the first command. Such a receipt shows that some entry had this number by then, and not what it says: `verify` answers `SEALED`, with exit code 5. `VALID` says when the entry was there, not that it is true. Anybody can start a log, so whoever gets the file should compare the log ID in it with the one they were given on the first day.

### If our service is ever gone

The log can still be checked, from `agent.log.witness`. While the command runs, it adds the receipts to that file and, every few hours, a Bitcoin proof that covers every entry up to its number. `npx -y @headlessoracle/chirindo witness evidence agent.log` adds the newest one. This check needs only the log, that file and the ID, and with `--bitcoin` it asks two public block explorers:

```sh
npx -y @headlessoracle/chirindo witness check agent.log --id <log ID> --offline --bitcoin
```

This is weaker in two ways: it would not show that the owner left out the newest receipts, or that our signing key was replaced since. That is why it never ends with 0. When it finds no fault and every entry has its receipt, it ends with 7, or with 8 if the file holds no Bitcoin proof for the newest receipt and that is older than 48 hours. While Witness can be reached, check with it.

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

With a plan, put its key into the environment of whatever asks for the receipts, which is `--follow`, `record`, the MCP server or your own program: `CHIRINDO_WITNESS_ACCOUNT_KEY=ho_live_...`. There is nothing else to set. Without it the free limits apply.

Evidence Starter and Evidence prices are introductory until 31 December 2026. Checking receipts is always free. [All plans and terms](https://headlessoracle.com/pricing#witness)

## Questions

### How does an auditor check my agent's log?

You hand over the log and the small file that the command keeps beside it. One command compares them with the receipts, which it gets from Witness itself. It says whether every entry that has a receipt is what Witness saw, how many later entries have none yet, and whether Witness signed for more than your copy holds.

### What is sent to Witness?

Your entries never leave your machine. Witness gets a count, one hash, an ID, a time, a public key and a signature, a few more hashes that show that the log only grew, and, as with any request, your network address.

### Can the log still be checked if the service is gone?

Yes, from the file that the command keeps beside the log. It holds the receipts and the Bitcoin proofs saved so far, and the whole log can be checked with it on anybody's own machine. If the newest receipts were left out of the file, that would not show.

### Can I erase an entry later?

Yes. You can take out what one entry said, and every other entry can still be checked. A check of the log then begins with ERASED and names the entry, so it never passes for an untouched log. How long the entry was stays visible. Whoever already has an older copy of the log, or a receipt with that entry in it, can still show what it said. It is better to keep personal details in a file of their own and to put only a hash of them, made with a random value, into the log. We don't say that this satisfies any law.

### What does it cost?

Free, with no account, for any number of entries: up to 600 new checkpoints a UTC day for each log key, 1,200 for each network address and 5,000 for all free users together. One checkpoint covers any number of entries. Others can use up the shared limit. Paid plans get their own key and quota.
