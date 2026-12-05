# Why agent Viktor beats Diana 80%+ (5 Dec): rules checks, baselines, what it points at

Plan: steps 2-4 of "Why does engine Viktor beat Diana 80%+". Numbers come from the logs in this folder
(`node notes/phase5-2026-12-03/trace.mjs`) and from `node engine/play.mjs --pair X-Y --games 100` (heuristic against heuristic, seeds 500+, seats alternate).

## Rules checks (rules-question: handbook, then verbatim, FAQ, rulings)

| Engine behaviour | Verdict | Standing on |
|---|---|---|
| Herald's Recruit played **straight to a battlefield** Viktor controls (174 of 249 Recruits in 63 games) | **Legal.** A played unit chooses its location: "Valid locations include the controller's Base or a Battlefield the controller controls". A token is played like any unit (Zilean FAQ: "you play a 0 [M] Reflection token") | §355.2.a (`docs/rules-full.md` line 1079); not changed by any FAQ or ruling found |
| The Recruit **enters exhausted** | Legal: default for units; Herald's text doesn't say ready | §143.4, §184.1 |
| **Sprite Fountain's Sprite enters ready** and may move and conquer the turn it appears (111 of 111 Sprites) | **Legal.** The card says "play a ready 3 M Sprite unit token" and §184.1 lets an effect state a token enters ready | §184.1, card text (`scripts/rift cards "Sprite Fountain"`) |
| Herald's Recruit costs [e1] and exhausts the legend each turn | As printed | card text |

Not yet checked (not load-bearing for the lean so far): Deflect on Vex, hiding a card at a battlefield for 1 rune and playing it free, the eighth-point gate.
**No rules misread found in the three things the 2 Dec trace suspected.**

## What the trace shows (63 finished games, Viktor is A)

- Per game Viktor scores 4.6 holds + 3.0 conquers; Diana/Ornn 2.3 holds + 2.2 conquers. He wins the board and holds it.
- Viktor won 50 of 63 across all agent runs (Diana: Haiku 8-2, Haiku-Sonnet 6-4, Sonnet/Sonnet 10-0; Ornn Haiku 6-4).

## Heuristic against heuristic, 100 games each (the engine with no agent in it)

| Pairing | Viktor / first-named wins | Real play (`data/matches.json`, since 23 Nov) | Agent runs |
|---|---|---|---|
| Viktor-Diana | **56-44** (14.7 turns; Diana makes 388 plays on Viktor's turn, Viktor 141) | Viktor 9-9 | Haiku 8-2; Sonnet/Sonnet 10-0 |
| Viktor-Ornn | 68-32 (Ornn 29 reactions) | Viktor 7-10 | Haiku 6-4 |
| Diana-Ornn | 50-50 | n/a here | not run |

## Reading (a correction)

The plan's context said "heuristic players give Viktor 60% / 75%, so the lean sits in the engine". The 100-game runs say otherwise: **with heuristic players the engine gives Viktor 56% against Diana, inside the noise of the real 50%.** What breaks the match-up is the agents: agent Viktor 8-2 (Haiku) to 10-0 (Sonnet both sides), against the heuristic's 56%. So the cause is in how the agents play (agent Viktor much stronger than the heuristic Viktor, agent Diana weaker than the heuristic Diana, who reacts about 3.9 times a game), not in the card reading or the lists. Viktor-Ornn is different: the heuristics already give 68%, above real play, so that pairing may still hold an engine or list lean.

## Parked (5 Dec)

Jay moved the goal to the Sivir deck for Nexus Night; the engine's next job is a Sivir test bench with heuristic players (HANDOVER Next item 1). The decomposition below is not run.

## Next (decomposition, if this is picked up)

1. Agent Viktor against **heuristic** Diana, then heuristic Viktor against **agent** Diana (Sonnet, 6 games each): which side's agent makes the gap.
2. If agent Diana is the weak side: look at what she does with her Energy on Viktor's turns against what the heuristic does (the heuristic holds runes for its best reactive card), and fix the playbook or the prompt.
3. Viktor-Ornn: find why the heuristic gives 68% (Ornn 29 reactions a hundred games).
