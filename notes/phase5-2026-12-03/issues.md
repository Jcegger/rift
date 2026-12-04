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
