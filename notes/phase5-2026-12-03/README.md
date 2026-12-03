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
