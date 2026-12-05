# Phase 5 issues to correct (running list)

Add a line each time a run shows a problem that isn't the question being tested. Mark fixed with the commit.

| # | Found | Issue | State |
|---|---|---|---|
| 1 | 3 Dec control run | Agent read "A" in the log and labels as itself ("A is me", 7 lines) | **Fixed 42ce5a1** (`seen()` in `agent.mjs`). Rerun 4 Dec, games 0-1 and part of 2: 0 lines. |
| 2 | 3 Dec control run | Bellows Breath [Repeat] offered up to 15,353 options | **Partly fixed 42ce5a1:** interchangeable units merge (5v5 identical units: 248, not about 30,000). Not the whole cause of issue 3. |
| 3 | 4 Dec rerun | "too many options" (over 80 distinct labels) sends Viktor's turn to the heuristic: 3 times in game 0, **14 in game 1** (Diana: 0). Those turns aren't agent play, so the result can't be read cleanly. Cause unknown: a free run with random picks never builds a wide board, so it didn't reproduce. | **Open.** `agent.mjs` now logs each flood (turn, decision, counts, top cards by option count) and `play.mjs` prints it as `flood:`. The next real run names the card. Candidates: Wages of Pain / Stupefy / Hidden Blade target lists on a wide token board (units differing by damage or exhausted state don't merge), Bellows Breath. |
| 4 | 4 Dec rerun | The heuristic stands in for Viktor on flooded turns, so Viktor's win rate is part agent, part heuristic. | Goes away with 3. |
| 5 | 3 Dec | Rule: an agent run is about an hour of subscription time; check `/usage` first. A stopped run leaves its partial log. | Note. |

## 4 Dec rerun, stopped after 2 games and part of a third (`viktor-diana-rerun-fixed-prompt.txt`)

Same command, same seeds, the two fixes above. Game 0 Viktor 8-3 (13 turns), game 1 Viktor 8-6 (16 turns). Not a verdict: two games, and Viktor's side
was partly the heuristic (issue 3). Stopped by Jay and Claude to fix the floods before spending more.

## 4 Dec audit of the rerun and probe logs

- Side confusion ("A is me" and the like): 0 lines in both logs. 0 bad answers, 0 crashes, no timeouts.
- Spells aimed at the player's own units (5): all deliberate and sound (Hidden Blade on a Temporary Sprite that dies anyway, Wages of Pain on its own
  Dredger for the Bird, Stupefy on its own Fizz, Star-Crossed saving Diana). None is the old bug.
- Clean agent games so far: only the 2 probe games (`viktor-diana-flood-probe.txt`: Viktor 8-2, 8-4). The rerun's games 0 and 1 had 3 and 14 heuristic turns for Viktor.
- **Diana reacts little:** 2 plays on Viktor's turn in 2 games (T2 and T6 of game 1); her chain and showdown plays are mostly on her own turn. The 3 Dec
  run had 26 in 9 games. Watch it over the full 10: it's the thing the test is about. Viktor's 11 are mostly Hidden cards played from facedown on her turn.
- Flood (issue 3) did not reproduce in the probe: it depends on the line of play. The logging stays on; the full run will name it if it recurs.

## 4 Dec batch 1: games 2-3 (`viktor-diana-batch-g2-3.txt`): Viktor 8-3 (13 turns), 8-3 (10 turns)

- Audit: 0 side confusion, 0 errors, 0 own-unit targeting; game 3 T7-T9 read line by line, reasons match the board.
- **Issue 3 named: Bellows Breath.** Game 3, Viktor: T8 122 options (110 Bellows), T10 247 and 545 (118 and 268 distinct Bellows labels). The labels are really
  different (up to 3 units at one location, 10 or so units out), so the interchangeable-unit merge can't remove them. 3 of Viktor's ~31 decisions went to the heuristic.
  Fix options, not yet chosen: (a) raise `MAX_OPTIONS` (about 300 is still a short prompt, but near-identical lines may confuse Haiku); (b) show the agent the top
  ~40 by the heuristic's own score plus every other card's best play; (c) two steps: agent picks the card and Repeat, the heuristic picks the targets.
- Diana: many "Pass priority" calls on her own spells (19 in 2 games): wasted calls, not wrong play. Could skip asking when the chain holds only her own spell.
- Running tally (games 0-3 of this rerun; only probe games 0-1 and batch 1's game 2 were fully agent on both sides): Viktor 4, Diana 0.

## 4 Dec batch 2: games 4-5 (`viktor-diana-batch-g4-5.txt`): Viktor 8-2 (11 turns), **Diana 8-7** (17 turns, her first win)

- Audit: 0 side confusion, 0 errors; 1 own-unit spell (Hidden Blade on Viktor's own crippled Captain, a sound sacrifice).
- Diana reacts: 10 plays on Viktor's turns in this batch (against 2 in the probe, 7 in batch 1), e.g. Hard Bargain countering Bellows Breath while Viktor was tapped out.
- **The flood decided game 5's story.** Viktor flooded 4 times in game 4 and 3 in game 5 (all Bellows Breath: 81 to 581 labels). Game 5, T6, a flooded turn: the
  heuristic played Xin Zhao, then Bellows Breath with Repeat into Diana's 5 open runes; she countered it with Hard Bargain and kept her units. An agent Viktor might not
  have walked into that. So games 3, 4 and 5 are contaminated (3, 4 and 3 heuristic turns for Viktor).
- **Fix (issue 3): chosen 4 Dec, option (c).** Past 80 distinct labels, a spell's target variants (over 6 of them) collapse to one line ("Play Bellows Breath (148 target
  choices; the referee picks the best targets)"); the agent chooses the spell and when, the heuristic picks the targets from that spell's options. Test added. The
  agent can no longer pick Bellows' targets itself: that is the price, and it is small next to the heuristic choosing the whole turn.
- Clean agent games so far: probe games 0-1 and batch 1's game 2: Viktor 3, Diana 0. Games 3, 4 and 5 get rerun with the fix.

## 5 Dec: reruns of games 2-9 (Viktor-Diana) and the Ornn pairing (10 games)

- **Issue 3 fixed in practice.** 0 fallbacks in all 36 agent calls' logs (18 games), 0 bad answers, 0 crashes, 0 "A is me" lines. Floods are all Bellows Breath (up to 5,754
  options) and each is grouped to 3-29 lines and answered by the agent. Issue 4 goes away with it.
- Viktor-Diana, 10 clean games: Viktor 8-2 (`viktor-diana-rerun-g2.txt`, `-g3-4`, `-g4-5`, `-g6-7`, `-g8-9` plus the two probe games). Between the bars: no verdict.
  Diana's reactions per game ran 2 to 12 plays on Viktor's turn; her two wins were the games with the most.
- Viktor-Ornn, 10 games: Viktor 6-4 (`viktor-ornn-g0-1.txt` to `-g8-9`). Ornn made about 1 play a game on Viktor's turn (3 in games 8-9): it plays as a gear deck that holds
  objectives, so this pairing doesn't test reactive play.
- Own-unit spells: all audited, all deliberate (Retreat, Flash, Ride the Wind, Star-Crossed, gear attaches, Shadow's Call on a token for the draw, Facebreaker's own-Recruit
  second target). Weak spots, not bugs: Viktor's Veiled Temple picks give vague reasons ("effect's direction is unclear"); Ornn once re-equipped Sterak's Gage onto a unit
  that already had Brutalizer; Diana's Stupefy on her own Vex (-1 Might for a draw).
- `--games` is an exclusive end index (`g < N` in `play.mjs`); the 4 Dec handover command ran one game, not two.
- **Bar check (5 Dec):** the bar is 6 or fewer of 10 in each pairing. Viktor-Ornn 6-4 meets it (with the caveat above: Ornn rarely reacts); Viktor-Diana 8-2 does not. Phase 5 is half passed.

## 5 Dec: Diana on Sonnet, Viktor on Haiku (`viktor-diana-sonnet-diana-g0-1.txt` to `-g8-9`, same seeds and lists)

- **Viktor 6-4 over 10** (Viktor 8-6, 9-5, 9-4, 8-4, 8-5, 8-5; Diana 8-5, 9-7, 8-5, 8-7). Haiku Diana: Viktor 8-2. Meets the bar (6 or fewer), at the threshold.
- Audit of all five batches: 0 fallbacks, 0 bad answers, 0 crashes, 0 "A is me" lines; floods up to 2,819 options, all handled; own-unit spells all deliberate (Retreat, Flash, Gust,
  Ride the Wind, Star-Crossed, Frigid Jewel on her own units; Viktor's Shadow's Call, Kennen, Facebreaker's own-Recruit target).
- Diana's plays on Viktor's turn per batch: 12, 8, 10, 10, 8 (Haiku Diana: 2 to 12), against Viktor's 2 to 8: Sonnet reacts steadily where Haiku was patchy.
- **Cost:** Diana's side about $5.10 for the 10 games (meter estimate, subscription, not billed), $0.32 to $0.83 a game; Viktor's Haiku side about $0.33 for all 10.
- **Reading:** the Haiku agent was likely part of the limit. Not settled: 6 of 10 is at the threshold, the real rate is about 50% (the interval around 6 of 10 is wide), and Viktor is still Haiku.
