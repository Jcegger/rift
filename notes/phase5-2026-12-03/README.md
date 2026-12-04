# Phase 5, first pairing: agent Viktor against agent Diana (3 Dec)

`node engine/play.mjs --pair Viktor-Diana --a agent --b agent --games 10` (game 0 alone, then `--start 1 --watch` for games 1-9,
same seeds). Lists: each legend's #1 in `engine/target-lists.json`. Both players are `engine/players/agent.mjs` (Haiku, the
subscription, a playbook each), with the heuristic for mechanical choices.

**Result: Viktor 10, Diana 0.** First player alternated, and Viktor won from both seats. Scores: 9-2, 8-3, 8-1, 9-2, 8-4, 8-0, 8-1, 8-2,
8-3, 9-2; 11-16 turns. The bar (`engine/README.md`) was Viktor at 6 of 10 or fewer. At 9 or more, the plan reads it as "missing
reactive play isn't the cause". Real play: about 50%. The old model: 96%.

Diana's agent did react: 26 plays on Viktor's turn across games 1-9 (Hard Bargain, Eclipse, Stupefy, Siren's Song, Star-Crossed, Ride
the Wind, Retreat, Tideturner from facedown, often paid with her legend's showdown Energy), and her passes give sound reasons
(`viktor-diana-games1-9.txt`, lines with `B Diana agent`). She also passed her own Main Phase 47 times; the playbook tells her not
to overcommit, which may make her too passive.

Not clean: 5 of Viktor's calls (games 1 and 3) hit the per-call `--max-budget-usd` (0.10) and went to the heuristic. Those games
show cache writes of 118k and 283k and estimates of $1.06 and $0.19, against about $0.03 for a normal game. Cause not yet found.

Use: about 520 calls, 55 minutes, no crash, no bad answer. Estimated $1.6 at API prices, $1.2 of it from those few runaway calls.

## Control run: Diana's playbook without "don't overcommit" (3 Dec, later)

`viktor-diana-control-active-diana.txt`; same command, same seeds, Haiku both sides; only `engine/playbooks/diana.md`'s Plan line changed
(old text in git: 01ae74c). **Viktor 8, Diana 2** (was 10-0). Scores were closer: 8-1, 8-3, 3-8, 8-6, 8-2, 8-3, 8-7, 7-8, 8-7, 8-3.
Diana now passes her Main Phase 34 times against 113 plays (was 47 against 56). 14.1 turns on average, 0 crashes, 0 bad answers.
Bar: 6 or fewer passes; 9 or more means missing reactive play isn't the cause. **8 is between the two, so it is not a verdict.**
Not clean: Viktor's agent sometimes read the prompt's "A" as itself and aimed at its own units ("A is me", 7 lines); 11 asks went to the
heuristic for "too many options" (8 of them in game 3), so more than 80 distinct labels still happen after the dedupe.

Budget hits (first run): cause found. Bellows Breath with [Repeat] offered up to 15,353 near-identical options (6,558 with one label), so
the prompt ran to 2.7M characters. The agent now shows each label once and hands over past 80 distinct labels (`MAX_OPTIONS`, tested). The
engine still generates the combinations; that is the real fix.
