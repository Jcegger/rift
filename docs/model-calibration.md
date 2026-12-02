# How far the model games track real results

Run 24 Nov 2026 with `scripts/rift calibrate --legends 20` (open hands) and `--legends 20 --hidden` (lib/calibrate.mjs), solver policy, 150 nodes a Main Phase.
- **Real:** RiftLite's community matrix (data/winrates.json, refreshed 24 Nov: online games logged by its users, pooled).
- **Model:** lib/match.mjs games. Each legend's best list (placed first, then newest, since 2026-10-16) plays the other legends' top 3 lists, 4 rounds, both seats.
- Lists aren't filtered by the 23 Nov bans, to match RiftLite's mostly pre-ban window. Timeouts count for neither side.

**Summary:**

| | r (95%) | mean error | right side of 50% | model spread |
|---|---|---|---|---|
| open hands | 0.11 (−0.35 to 0.52) | 14.2 points | 9 of 20 | 16–81% |
| hidden hands | 0.04 (−0.41 to 0.48) | 13.8 points | 9 of 20 | 27–74% |

**What the model is for (Jay, 25 Nov, replacing the earlier bar).** Simulating whole games won't predict real win rates
closely enough to judge one-card swaps. Two reasons:
- the model would have to play like people (bluffs, holding up answers, matchup lines);
- the real numbers themselves are noisy and disagree with each other (below).

So the jobs are split:
- **Real data first for list and swap verdicts:** `rift lifts --legend <L> --deck "<deck>"`, which cards good finishes
  run more or less, with intervals (the `deck-build` skill).
- **The model for mechanisms:** card reading, closing turns ("can I win this turn, and how"), speed (points by turn 8),
  "this card never gets cast", and ranking changes inside the model. `try` / `search` numbers are quoted as mechanism
  checks, never as win-rate verdicts.
- **The model's own bar is directional:** r against tournament results (RiftAtlas) with its interval above 0, and no
  legend off by more than 20 points. Not met yet (below).
- **Misreads are fixed whatever the numbers do.** Play-policy changes need a trace that shows a clear, general mistake,
  and a calibration that doesn't get worse.

## 2 Dec: replaying a column, and what didn't move it

**A re-run of the same command is not the same model.** `calibrate` plays each legend's best-placed list, and
`data/decks.json` gains lists every day. Re-running the 30 Nov command on 2 Dec gave r 0.12 (fitted 0.08) instead of
−0.07 (fitted −0.16), with no code change. Two flags fix it (8e908ad): `--until D` ignores lists dated after D, and
`--legend-set <saved.json>` takes the saved column's legends. With both, the 30 Nov column reproduces exactly: 0 of 20
legend entries and 0 of 380 pairs differ. The games are seeded, so any difference after that comes from a code change.
The command:

```
scripts/rift calibrate --legends 20 --real-since 2026-11-23 --legal --until 2026-11-30 --legend-set docs/calibration-model.json --save docs/calibration-model-<name>.json
```

Compare per legend against `docs/calibration-model-step1.json` (the code at 09394bd). Don't use `--write` (it replaces
this file). Don't compare a live-input run with a saved column.

| Run (frozen inputs) | r (95%) | fitted r (95%) | mean error | spread |
|---|---|---|---|---|
| 30 Nov column | −0.11 (−0.53 to 0.35) | −0.16 (−0.28 to 0.03) | 16.5 | 20–80% |
| Step 1: the defender's Scorn of the Moon Energy (09394bd) | −0.11 | −0.16 | 16.5 | 20–80% |
| Step 2: Main 4 off (`--no-defend-all`) | −0.11 | −0.17 (−0.29 to 0.03) | 16.5 | 19–80% |

- **Step 1** is a real misread, now fixed: a Reaction Add works whenever its controller must pay (§430.3, §445.2.c), so
  the defending Diana has the legend's 1 Energy in our showdowns unless her own turn spent it. It moved 6 of 20
  legends by 0.9 points or less.
- **Step 2** moved no legend more than 2.9 points (Ornn +2.9, Lillia −2.9). Main 4 stays on.
- **The top and bottom don't move:** Viktor 80% (real 52%), Mordekaiser 69% (42%), Volibear 65% (29%); Diana 19% (51%),
  Ornn 23% (48%), Irelia 30% (56%).
- **List choice doesn't explain it either** (`notes/miss-trace-2026-12-02.md`): Viktor's top five lists win 72–82%,
  Diana's 18–39%, against the same field. The list picked does move a legend by 10–20 points, though; Diana's
  best-placed list is her worst in the model.

## 30 Nov: the first post-ban weekend

A fresh model column on current master (after Flow and the 27–28 Nov fixes), against post-ban real data:
`scripts/rift calibrate --legends 20 --save docs/calibration-model.json --real-since 2026-11-23` (4560 games, 0 solver
errors, 1454 s), then `--model-from docs/calibration-model.json --real-since 2026-11-23 --atlas-since 2026-11-23`.

| real source | legends | model r (95%) | mean error | right side of 50% |
|---|---|---|---|---|
| RiftLite since 23 Nov, fitted (4117 matches; Bradley–Terry, lib/realfit.mjs) | 20 | 0.05 (bootstrap −0.09 to 0.17) | | |
| RiftLite matrix | 20 | 0.04 (−0.41 to 0.48) | 15.4 points | 13 of 20 |
| RiftAtlas events since 23 Nov (data/field.json) | 16 | −0.06 (−0.54 to 0.45) | 15.1 points | 8 of 16 |
| RiftAtlas, field.json's default window | 18 | 0.24 (−0.25 to 0.64) | 14.0 points | 12 of 18 |

- **The bar isn't met.** No interval sits above 0, and seven legends miss by more than 20 points (model vs RiftLite
  fitted): Ornn 15% vs 49%, Irelia 32% vs 61%, Diana 24% vs 53%, Mordekaiser 70% vs 42%, Volibear 63% vs 36%,
  Viktor 77% vs 51%, Azir 30% vs 51%.
- **The real sources now agree with each other:** RiftLite vs RiftAtlas r 0.56 on post-ban events (0.58 on the wider
  window), against the disagreement of 25 Nov below. So the gap is the model's, not noise in the targets.
- **Next:** trace the biggest misses before any play-policy change (the rule above). A lead, not a finding: Irelia
  and Diana, both underrated, lean on fight tricks (Defiant Dance, Moonfall); Mordekaiser and Viktor are both
  overrated. Until then the model stays a mechanism tool, as decided 25 Nov.

## 30 Nov, evening: three state-loss fixes and legal lists don't move r

After 435cc25 (printed and granted [Temporary] now die, buffs persist) on the same data, `calibrate --legends 20
--real-since 2026-11-23`, with and without `--legal`, each then `--model-from … --atlas-since 2026-11-23`. 4560 games
each, 0 solver errors. The `--legal` column is saved as `docs/calibration-model.json`.

| real source | `--legal` | all lists | 30 Nov (before the fixes) |
|---|---|---|---|
| RiftLite matrix (20) | −0.15 (−0.55 to 0.32), error 16.7 | −0.14, error 15.8 | 0.04, error 15.4 |
| RiftLite fitted (20) | −0.17 (bootstrap −0.27 to −0.03) | −0.17 | 0.05 |
| RiftAtlas since 23 Nov (16) | −0.14 (−0.59 to 0.38), error 15.4 | −0.06, error 14.3 | −0.06, error 15.1 |
| RiftAtlas default window (18) | 0.18, error 14.1 | 0.24, error 13.2 | 0.24, error 14.0 |

- **No gain, a little worse on RiftLite.** The fixes are misreads, so they stay (the bar). `--legal` changes little:
  Riven 63% → 59%, Orianna 45% → 55%, the rest within a few points.
- **The model is too extreme, in a consistent direction.** Its spread is 20–82% against a real 32–66%.
  - Overrated: Viktor 80% (real 51), Mordekaiser 71 (42), Volibear 64 (36), Rengar 67 (56). Proactive boards.
  - Underrated: Ornn 20 (49), Diana 20 (53), Irelia 32 (61), Lillia 36 (66), Azir 30 (51), Pyke 31 (44).
  - Viktor went up, not down, despite his Sprites now dying (his 40-game trace margin fell 3.67 → 2.25; the
    calibration's mix of opponents differs).
- **Reading:** card-reading fixes have stopped moving the ranking. What's left looks like how the model *plays*: one side
  develops and attacks while the other never answers on the opponent's turn (25 Nov: runes are never held for
  reactions) and "Main 4" sends every ready unit to defend. The next work is that policy, measured against this column.

## 28 Nov audit: a bounce isn't a kill

The code review of 27 Nov's change found that −0.4 per enemy unit on the board, with nothing for their hand, scored a
bounce the same as a kill (lib/turn.test.mjs 222: the unfixed model cast Gust where Hextech Ray kills). Their units in
hand now count +0.3 each, so a bounce nets 0.1 and a kill 0.4. Same snapshot, default settings: legends vs RiftLite r
0.22 (−0.25 to 0.60), error 14.1, right side 10/20; vs RiftAtlas 0.14 (−0.42 to 0.63). That's within noise of 0.21 (the
original) and 0.23 (27 Nov), with 0 solver errors, so it stays. The swap test wasn't re-run for this fix.

## 27 Nov: kills count, and three battlefields played as text

The trace: in 40 games of Sivir Is Trying Her Best against Master Yi, the model's Yi cast Charm on 25 of 245 turns, and
always pulled a unit off a battlefield. It never moved a unit from our base into its lone +2 defender, the play that
beat Jay twice on 25 Nov. Two changes followed:
- **A policy change:** `lib/turn.mjs` `valueOf` gave +0.1 and +0.3 per own unit but nothing per enemy unit gone, so a
  kill was worth only its Might × 0.08. Enemy units now count −0.4 (test 220).
- **Reading fixes:** Forbidding Waste (a lone defender −2, in solver fights, through new `pos.bfNames`), and Amateur
  Recital and Hallowed Tomb (on a hold, in `lib/match.mjs`; tests 221 and the match tests).

Calibration on one data snapshot (decks and winrates at f72d20f031), default settings, before and after:

| | before | after |
|---|---|---|
| legends vs RiftLite (20) | r 0.21 (−0.26 to 0.60), error 14.0, right side 10/20 | **r 0.23** (−0.24 to 0.61), error 14.0, 10/20 |
| legends vs RiftAtlas (14) | r 0.16 (−0.40 to 0.64), error 12.7 | r 0.15 (−0.41 to 0.63), error 12.8 |
| swaps (64, `calibrate --swaps`) | r 0.40 (0.17 to 0.59), ρ 0.36 | **r 0.39** (0.16 to 0.58), ρ 0.37 |
| swap signs agreeing (clear swaps) | 33 of 48 | **36 of 48** |
| solver errors | 0 | 0 |

Per legend, the swap test moved most where it was wrong: Kai'Sa −0.42 → −0.09, Rengar −0.24 → +0.15, Vex 0.20 → 0.30,
Irelia 7/8 → 8/8. Nothing got worse beyond noise, so both changes stay (the 25 Nov rule).

## Real sources disagree (25 Nov)

The real side used to be RiftLite alone: online games logged by its users, on their own decks. Two findings changed that:
- **RiftLite's decks aren't the tournament lists the model plays.** Before the 23 Nov bans, 91% of tournament Riven lists
  ran Riven, Broken Blade; 2 of 83 RiftLite Riven decks did. Only 3–6% of RiftLite decks ran any card banned on 23 Nov,
  against 43% of the tournament field. So RiftLite's Riven didn't drop after the ban (48% → 49%): its players weren't on
  the banned card.
- **The second source, RiftAtlas tournament results** (`data/field.json`: each legend's per-event match win rate, pilots
  and rounds), is the same population as the model's lists. **It barely agrees with RiftLite.** r between the two is
  0.04 over 14 legends this format, 0.19 over 17 with every event since 31 Jul. Lillia, for example, is 69% on RiftLite
  and 43% at tournaments.

One model run (open hands, fixes 1–15, `docs/calibration-model.json`, compared again with `--model-from`):

| real side | legends | r (95%) | mean error | right side of 50% |
|---|---|---|---|---|
| RiftLite, latest 7,000 (pooled) | 20 | 0.33 (−0.13 to 0.68) | 13.3 | 11 of 20 |
| RiftLite since 23 Nov (pooled, 1,921 matches) | 20 | 0.15 (−0.31 to 0.56) | 14.0 | 10 of 20 |
| RiftLite since 23 Nov (fitted: Bradley–Terry, pre-ban prior) | 20 | 0.21 (0.02 to 0.33, bootstrap) | | |
| RiftAtlas since 23 Oct (this format) | 14 | 0.20 (−0.37 to 0.66) | 12.1 | 9 of 14 |
| RiftAtlas since 31 Jul (every event) | 17 | 0.35 (−0.16 to 0.71) | 12.3 | 12 of 17 |

The same five comparisons with the trash-class fixes in (Fizz, Glasc Mixologist, Spectral Matron, Gust Monk, Aspiring
Engineer, Guerilla Warfare, "up to N" targets; a fresh `docs/calibration-model.json`). Immortal Phoenix and Rumble came
after it. RiftLite whole window 0.31 (−0.16 to 0.66); since 23 Nov pooled 0.12, fitted 0.18 (−0.01 to 0.30); RiftAtlas
this format 0.19 (−0.38 to 0.65), every event 0.33 (−0.17 to 0.70). All within noise of the table: misreads fixed, the
numbers unmoved, as the bar expects.

- **What the data could show.** The fitted post-ban RiftLite column has a noise ceiling of 0.92, so a perfect model could
  score about that against it. RiftAtlas's legends spread about ±5.5 points with about ±3 of sampling noise: a ceiling
  near 0.83. The model's 0.2–0.35 is its own limit, not the data's.
- **Post-ban moves can't yet be told from noise.** The fit's τ hit its floor (0.10): at about 100 games a legend, no
  legend's move across the bans is clearer than sampling noise. Volibear's pooled 39% → 28% fits as 37% (25–43).
- **Growing:** `data/matches.json` keeps every RiftLite match past the page's window, about 650 a day. RiftAtlas has no
  post-ban events until the 29–30 Nov weekend. The bar's post-ban check uses both from then on.
- Thin RiftAtlas legends (under 100 pilot-rounds this format) are left out: Ornn, Ezreal, Sett, Pyke, Volibear, Fiora.

## 25 Nov runs (RiftLite data regenerated 25 Nov)

`calibrate --legends 20`, open hands, solver policy, 4560 games each:

| commit | flags | r (95%) | mean error | right side | model spread |
|---|---|---|---|---|---|
| c2e7a80 (before the 25 Nov fixes) | | 0.31 (−0.16 to 0.66) | 12.1 | 11 of 20 | 15–82% |
| ede1589 (fixes 1, 3–9) | | 0.30 (−0.17 to 0.65) | 12.3 | 11 of 20 | not recorded |
| 2bff612 (+ fix 2, face-down cards hidden) | | 0.30 (−0.16 to 0.66) | 12.4 | 12 of 20 | not recorded |
| 10e3ecf (hold-up branch: fixes 1–12) | | 0.30 (−0.16 to 0.66) | 12.5 | 12 of 20 | 13–80% |
| 10e3ecf | `--hold-up 0.5` | 0.31 (−0.15 to 0.66) | 12.7 | 11 of 20 | 16–82% |
| 10e3ecf | `--hold-up 1` | 0.26 (−0.21 to 0.63) | 12.7 | 11 of 20 | 18–79% |
| 0c7a3d9 (master: fixes 1–13) | | 0.30 (−0.16 to 0.66) | 12.2 | 12 of 20 | 16–80% |
| 0c7a3d9 | `--hidden --caution 0.5` | 0.25 (−0.22 to 0.62) | 11.7 | 10 of 20 | 29–75% |
| fb50976 (+ fixes 14–15: Mordekaiser, Dominating; Irelia, Fervent) | | 0.30 (−0.17 to 0.65) | 12.4 | 11 of 20 | 16–80% |
| 84f74a0 | `--hidden` | 0.24 (−0.23 to 0.61) | 12.3 | 9 of 20 | 28–75% |

- **24 Nov's r 0.11 → 0.31 is the data, not the fixes:** the pre-fix model scores the same as the fixed one on today's
  data. Over 20 legends the fixes neither help nor hurt; they are misreads, so they stay (the bar above).
- **Hold-up stays off** (default `holdUp: 0`, `--hold-up W` to try it). It isn't better, and it moves Irelia the wrong
  way (39% → 32%, real 61%) while Rengar climbs (55% → 69–72%, real 54%). Holding runes costs tempo the model's
  opponents don't punish for it.
- Ornn is still the biggest miss (13–18%, real 47%); fix 13 (Guardian Angel, Brutalizer, 50a0a34) came after these runs.
- **Fix 13 didn't move Ornn** (0c7a3d9: 16%, real 47%); master scores what 10e3ecf did.
- **Fixes 14–15 are inside the noise** (fb50976): Mordekaiser 55% → 57% (real 41), Irelia 40% → 41% (real 61).
  They're misreads, so they stay (the bar).
- **Hidden hands do the lifting, not caution** (84f74a0 `--hidden`): Ornn 28%, Diana 33%, Irelia 44%, about what
  `--hidden --caution 0.5` gave (29, 35, 43). Volibear (68%) and Mordekaiser (61%) rise as well, so r falls to 0.24, and it
  stays opt-in. With open hands each side plans around the other's real reactions, so the reactive decks' Defy and Not So
  Fast never catch anyone. Hiding hands lifts them, but it also lifts the proactive decks that are already too high.
- **`--equip W` (tried and dropped 25 Nov; the code was never merged): no gain.** It adds a value per Equipment attached in the
  model games. On the same 20 Ornn games, Ornn already attaches about 86% of the time (Guardian Angel 24 of 28,
  Brutalizer 42 of 46). With `--equip 0.5` he won 3 of 20 (5 without), margin at turn 8 −3.10 (−2.35). The earlier
  "6 of 10" came from a 6-game sample.
- **`--hidden --caution 0.5` stays opt-in**: r 0.30 → 0.25 and 12 → 10 on the right side, so it fails the bar, though
  the error (11.7) and the spread (29–75%, real 31–69%) are better. It moves every reactive deck the right way: Ornn
  16% → 29%, Diana 28% → 35%, Irelia 40% → 43% (real 47, 52, 61). Volibear (63% → 68%, real 35) and Mordekaiser
  (55% → 60%, real 41) go the wrong way. A lead for the hold-up work: guessing their hand cautiously helps the decks
  that answer on the opponent's turn.

Narrow swap run (`--swaps --only "Yordle;Rengar" --card "Reckless Innovator;Edge of Night;Ride the Wind;Nidalee, Cat
Form" --games 2000`, 9 swaps, 7 clear): r −0.76 at c2e7a80 (0 of 7 same sign); −0.77 at ede1589 (1 of 7); −0.58 with
fix 2 (0 of 7). Bar item 2 is far off.

## Open hands (the default)

| legend | model win % (95%) | games | real win % (95%) | games |
|---|---|---|---|---|
| Lillia | 81% (78%–85%) | 456 | 68% (62%–74%) | 236 |
| Irelia | 39% (34%–43%) | 456 | 61% (55%–67%) | 259 |
| Rek'Sai | 53% (49%–58%) | 452 +4 timeouts | 60% (55%–65%) | 320 |
| Vex | 50% (46%–55%) | 454 +2 timeouts | 58% (54%–62%) | 532 |
| Rengar | 69% (65%–73%) | 456 | 57% (51%–62%) | 292 |
| Diana | 26% (22%–31%) | 456 | 53% (48%–59%) | 285 |
| Sett | 42% (38%–47%) | 456 | 53% (48%–59%) | 323 |
| Kai'Sa | 55% (51%–60%) | 447 +9 timeouts | 53% (48%–58%) | 397 |
| Viktor | 65% (60%–69%) | 454 +2 timeouts | 53% (47%–59%) | 279 |
| Nasus | 44% (40%–49%) | 456 | 51% (46%–57%) | 320 |
| Orianna | 41% (36%–45%) | 456 | 50% (44%–56%) | 262 |
| Ornn | 16% (13%–19%) | 455 +1 timeouts | 49% (43%–54%) | 320 |
| Riven | 50% (46%–55%) | 456 | 48% (43%–53%) | 388 |
| Evelynn | 56% (51%–60%) | 454 +2 timeouts | 45% (40%–50%) | 409 |
| Fiora | 51% (46%–55%) | 455 +1 timeouts | 45% (38%–52%) | 216 |
| Pyke | 31% (27%–35%) | 452 +4 timeouts | 45% (39%–51%) | 243 |
| Mordekaiser | 58% (54%–63%) | 456 | 41% (36%–46%) | 385 |
| Ekko | 66% (62%–70%) | 456 | 35% (28%–43%) | 159 |
| Volibear | 63% (59%–67%) | 456 | 35% (28%–41%) | 205 |
| Ezreal | 42% (37%–46%) | 449 +7 timeouts | 31% (27%–36%) | 356 |

Per legend (20): Pearson r 0.11 (95%: -0.35 to 0.52), Spearman ρ 0.02, mean absolute error 14.2 points, the same side of 50% for 9 of 20.
Spread: the model's legend win rates run 16%–81%; RiftLite's 31%–68%.

Pairs with at least 30 RiftLite games (12; the row legend's win %):

| pair | model (95%) | games | real (95%) | games |
|---|---|---|---|---|
| Evelynn vs Kai'Sa | 43% (26%–63%) | 23 | 32% (20%–50%) | 33 |
| Evelynn vs Mordekaiser | 58% (39%–76%) | 24 | 78% (61%–89%) | 32 |
| Evelynn vs Vex | 58% (39%–76%) | 24 | 38% (24%–53%) | 40 |
| Ezreal vs Vex | 39% (22%–59%) | 23 | 36% (21%–53%) | 31 |
| Kai'Sa vs Riven | 42% (24%–61%) | 24 | 54% (41%–67%) | 52 |
| Kai'Sa vs Vex | 52% (33%–71%) | 23 | 45% (30%–62%) | 35 |
| Mordekaiser vs Vex | 46% (28%–65%) | 24 | 40% (26%–55%) | 40 |
| Orianna vs Riven | 21% (9%–40%) | 24 | 35% (21%–53%) | 31 |
| Ornn vs Vex | 8% (2%–26%) | 24 | 50% (33%–67%) | 30 |
| Rengar vs Vex | 88% (69%–96%) | 24 | 39% (26%–54%) | 43 |
| Riven vs Vex | 67% (47%–82%) | 24 | 29% (16%–45%) | 32 |
| Vex vs Viktor | 29% (15%–49%) | 24 | 46% (30%–60%) | 36 |

Pairs: the same side of 50% for 6 of 12; intervals overlap for 9 of 12.

4560 model games (solver errors: 0), 806 s. RiftLite: Latest 7,000, Radiance season, generated 2026-11-24.

## Hidden hands (`--hidden`)

| legend | model win % (95%) | games | real win % (95%) | games |
|---|---|---|---|---|
| Lillia | 74% (70%–78%) | 456 | 68% (62%–74%) | 236 |
| Irelia | 43% (38%–47%) | 456 | 61% (55%–67%) | 259 |
| Rek'Sai | 51% (47%–56%) | 454 +2 timeouts | 60% (55%–65%) | 320 |
| Vex | 55% (50%–60%) | 456 | 58% (54%–62%) | 532 |
| Rengar | 59% (55%–64%) | 456 | 57% (51%–62%) | 292 |
| Diana | 36% (31%–40%) | 456 | 53% (48%–59%) | 285 |
| Sett | 34% (30%–39%) | 456 | 53% (48%–59%) | 323 |
| Kai'Sa | 46% (42%–51%) | 456 | 53% (48%–58%) | 397 |
| Viktor | 72% (68%–76%) | 456 | 53% (47%–59%) | 279 |
| Nasus | 46% (41%–50%) | 456 | 51% (46%–57%) | 320 |
| Orianna | 35% (30%–39%) | 456 | 50% (44%–56%) | 262 |
| Ornn | 27% (23%–31%) | 456 | 49% (43%–54%) | 320 |
| Riven | 54% (50%–59%) | 456 | 48% (43%–53%) | 388 |
| Evelynn | 58% (53%–62%) | 456 | 45% (40%–50%) | 409 |
| Fiora | 47% (42%–51%) | 456 | 45% (38%–52%) | 216 |
| Pyke | 28% (24%–32%) | 456 | 45% (39%–51%) | 243 |
| Mordekaiser | 65% (61%–70%) | 455 +1 timeouts | 41% (36%–46%) | 385 |
| Ekko | 68% (63%–72%) | 456 | 35% (28%–43%) | 159 |
| Volibear | 65% (60%–69%) | 456 | 35% (28%–41%) | 205 |
| Ezreal | 38% (33%–42%) | 455 +1 timeouts | 31% (27%–36%) | 356 |

Per legend (20): Pearson r 0.04 (95%: -0.41 to 0.48), Spearman ρ 0.02, mean absolute error 13.8 points, the same side of 50% for 9 of 20.
Spread: the model's legend win rates run 27%–74%; RiftLite's 31%–68%.

Pairs with at least 30 RiftLite games (12; the row legend's win %):

| pair | model (95%) | games | real (95%) | games |
|---|---|---|---|---|
| Evelynn vs Kai'Sa | 46% (28%–65%) | 24 | 32% (20%–50%) | 33 |
| Evelynn vs Mordekaiser | 58% (39%–76%) | 24 | 78% (61%–89%) | 32 |
| Evelynn vs Vex | 54% (35%–72%) | 24 | 38% (24%–53%) | 40 |
| Ezreal vs Vex | 38% (21%–57%) | 24 | 36% (21%–53%) | 31 |
| Kai'Sa vs Riven | 29% (15%–49%) | 24 | 54% (41%–67%) | 52 |
| Kai'Sa vs Vex | 42% (24%–61%) | 24 | 45% (30%–62%) | 35 |
| Mordekaiser vs Vex | 42% (24%–61%) | 24 | 40% (26%–55%) | 40 |
| Orianna vs Riven | 33% (18%–53%) | 24 | 35% (21%–53%) | 31 |
| Ornn vs Vex | 13% (4%–31%) | 24 | 50% (33%–67%) | 30 |
| Rengar vs Vex | 63% (43%–79%) | 24 | 39% (26%–54%) | 43 |
| Riven vs Vex | 63% (43%–79%) | 24 | 29% (16%–45%) | 32 |
| Vex vs Viktor | 46% (28%–65%) | 24 | 46% (30%–60%) | 36 |

Pairs: the same side of 50% for 7 of 12; intervals overlap for 11 of 12.

4560 model games (solver errors: 0), 962 s. RiftLite: Latest 7,000, Radiance season, generated 2026-11-24.

## Swaps (does the model rank one-card changes the way good finishes do?)

Run 2026-11-24: `scripts/rift calibrate --swaps`. Per legend, the base is its typical good finish (the medoid good-finish list since 2026-10-16); a card's real lift is its mean copies in good finishes (lib/placing.mjs: top quarter of 32+, or a top 8) minus in the legend's other placed lists, ±95% by bootstrap; a swap's real effect is lift(in) − lift(out). Model: the paired margin by turn 8 over 240 games against the S/A field, the swap keeping the base's card order.

| legend | swap | real lift (95%) | model margin (95%) |
|---|---|---|---|
| Riven, The Exile | −1 Battle Preparations +1 Blitzcrank, Impassive | +0.23 (+0.08 to +0.37) | +0.27 (-0.33 to +0.88) |
| Riven, The Exile | −1 Reckless Innovator +1 Blitzcrank, Impassive | +0.21 (+0.06 to +0.36) | +0.07 (-0.52 to +0.66) |
| Riven, The Exile | −1 Star-Crossed +1 Blitzcrank, Impassive | +0.20 (+0.04 to +0.35) | +0.10 (-0.53 to +0.73) |
| Riven, The Exile | −1 Baron Nashor +1 Blitzcrank, Impassive | +0.20 (+0.02 to +0.35) | +0.03 (-0.61 to +0.67) |
| Riven, The Exile | −1 Blitzcrank, Impassive +1 Ki Burst | -0.28 (-0.44 to -0.13) | -0.41 (-1.03 to +0.21) |
| Riven, The Exile | −1 Gust +1 Ki Burst | -0.26 (-0.44 to -0.07) | -0.02 (-0.65 to +0.60) |
| Riven, The Exile | −1 Switcheroo +1 Ki Burst | -0.25 (-0.42 to -0.12) | -0.01 (-0.61 to +0.59) |
| Riven, The Exile | −1 Astral Heron +1 Ki Burst | -0.24 (-0.42 to -0.05) | -0.05 (-0.63 to +0.53) |
| Kai'Sa, Daughter of the Void | −1 Watchful Sentry +1 The Empyrean | +0.36 (-0.01 to +0.67) | -0.14 (-0.79 to +0.50) |
| Kai'Sa, Daughter of the Void | −1 Smoke Screen +1 The Empyrean | +0.33 (+0.12 to +0.52) | -0.01 (-0.66 to +0.63) |
| Kai'Sa, Daughter of the Void | −1 Plundering Poro +1 The Empyrean | +0.25 (-0.04 to +0.49) | -0.13 (-0.80 to +0.54) |
| Kai'Sa, Daughter of the Void | −1 Noxus Hopeful +1 The Empyrean | +0.24 (-0.01 to +0.45) | -0.18 (-0.80 to +0.44) |
| Kai'Sa, Daughter of the Void | −1 The Empyrean +1 Smoke Screen | -0.33 (-0.52 to -0.12) | -0.07 (-0.71 to +0.56) |
| Kai'Sa, Daughter of the Void | −1 Brynhir Thundersong +1 Smoke Screen | -0.33 (-0.49 to -0.16) | -0.05 (-0.68 to +0.57) |
| Kai'Sa, Daughter of the Void | −1 Bilgewater Tracker +1 Smoke Screen | -0.32 (-0.46 to -0.13) | -0.17 (-0.86 to +0.51) |
| Kai'Sa, Daughter of the Void | −1 Temporal Breach +1 Smoke Screen | -0.30 (-0.46 to -0.12) | +0.32 (-0.34 to +0.97) |
| Yordle, Heart of the Tempest | −1 Trifarian Captain +1 Edge of Night | +0.37 (+0.18 to +0.58) | +0.05 (-0.57 to +0.67) |
| Yordle, Heart of the Tempest | −1 Nocturne, Horrifying +1 Edge of Night | +0.35 (+0.16 to +0.59) | -0.13 (-0.79 to +0.52) |
| Yordle, Heart of the Tempest | −1 Reckless Innovator +1 Edge of Night | +0.33 (+0.10 to +0.55) | -0.12 (-0.72 to +0.48) |
| Yordle, Heart of the Tempest | −1 Ride the Wind +1 Edge of Night | +0.31 (-0.00 to +0.57) | +0.15 (-0.54 to +0.84) |
| Yordle, Heart of the Tempest | −1 Edge of Night +1 Reckless Innovator | -0.33 (-0.55 to -0.10) | +0.05 (-0.56 to +0.66) |
| Yordle, Heart of the Tempest | −1 Tideturner +1 Reckless Innovator | -0.25 (-0.48 to -0.01) | +0.09 (-0.57 to +0.75) |
| Yordle, Heart of the Tempest | −1 An Offer You Can't Refuse +1 Reckless Innovator | -0.22 (-0.46 to -0.02) | +0.40 (-0.22 to +1.02) |
| Yordle, Heart of the Tempest | −1 Gust +1 Reckless Innovator | -0.20 (-0.45 to +0.04) | +0.10 (-0.50 to +0.69) |
| Master Yi, Wuju Bladesman - Starter | −1 Sabotage +1 Pit Rookie | +0.51 (+0.19 to +0.87) | +0.33 (-0.31 to +0.97) |
| Master Yi, Wuju Bladesman - Starter | −1 En Garde +1 Pit Rookie | +0.50 (+0.10 to +0.93) | +0.25 (-0.43 to +0.92) |
| Master Yi, Wuju Bladesman - Starter | −1 Defy +1 Pit Rookie | +0.45 (+0.14 to +0.78) | +0.16 (-0.51 to +0.83) |
| Master Yi, Wuju Bladesman - Starter | −1 Onslaught +1 Pit Rookie | +0.43 (+0.09 to +0.78) | -0.01 (-0.64 to +0.62) |
| Master Yi, Wuju Bladesman - Starter | −1 Pit Rookie +1 Sabotage | -0.51 (-0.87 to -0.19) | -0.32 (-1.01 to +0.38) |
| Master Yi, Wuju Bladesman - Starter | −1 Tomb-Raider Barbara +1 Sabotage | -0.33 (-0.68 to -0.03) | -0.20 (-0.89 to +0.48) |
| Master Yi, Wuju Bladesman - Starter | −1 Scuttle Crab +1 Sabotage | -0.32 (-0.66 to +0.03) | -0.40 (-1.09 to +0.30) |
| Master Yi, Wuju Bladesman - Starter | −1 Charm +1 Sabotage | -0.30 (-0.56 to +0.00) | -0.07 (-0.78 to +0.64) |
| Vex, Gloomist | −1 Charm +1 Rebuke | +0.59 (+0.25 to +0.98) | -0.10 (-0.78 to +0.57) |
| Vex, Gloomist | −1 Zhonya's Hourglass +1 Rebuke | +0.42 (+0.06 to +0.78) | +0.21 (-0.49 to +0.92) |
| Vex, Gloomist | −1 Defy +1 Rebuke | +0.40 (+0.17 to +0.67) | +0.06 (-0.60 to +0.72) |
| Vex, Gloomist | −1 Back Off +1 Rebuke | +0.37 (-0.06 to +0.83) | -0.10 (-0.81 to +0.61) |
| Vex, Gloomist | −1 Boots of Swiftness +1 Mutated Mouser | -1.31 (-1.78 to -0.85) | -0.13 (-0.79 to +0.54) |
| Vex, Gloomist | −1 Steel Paws +1 Mutated Mouser | -1.29 (-1.91 to -0.74) | -0.05 (-0.75 to +0.64) |
| Vex, Gloomist | −1 Tornado Warrior +1 Mutated Mouser | -1.25 (-1.86 to -0.68) | -0.04 (-0.71 to +0.62) |
| Vex, Gloomist | −1 Astral Heron +1 Mutated Mouser | -1.23 (-1.78 to -0.72) | -0.01 (-0.69 to +0.67) |
| Rek'Sai, Void Burrower | −1 Imperial Decree +1 Vi, Peacekeeper | +0.46 (-0.03 to +0.98) | +0.26 (-0.31 to +0.83) |
| Rek'Sai, Void Burrower | −1 Hunting Dog +1 Vi, Peacekeeper | +0.43 (-0.00 to +0.84) | +0.13 (-0.46 to +0.71) |
| Rek'Sai, Void Burrower | −1 Noxus Hopeful +1 Vi, Peacekeeper | +0.31 (+0.04 to +0.59) | +0.04 (-0.52 to +0.60) |
| Rek'Sai, Void Burrower | −1 Long Sword +1 Vi, Peacekeeper | +0.25 (-0.14 to +0.63) | +0.12 (-0.45 to +0.69) |
| Rek'Sai, Void Burrower | −1 Concert Poster +1 Blood Rush | -0.84 (-1.55 to -0.08) | +0.05 (-0.45 to +0.56) |
| Rek'Sai, Void Burrower | −1 Shimmering Swimmer +1 Blood Rush | -0.70 (-1.50 to +0.15) | -0.18 (-0.75 to +0.38) |
| Rek'Sai, Void Burrower | −1 Bilgewater Tracker +1 Blood Rush | -0.60 (-1.33 to +0.06) | -0.01 (-0.59 to +0.56) |
| Rek'Sai, Void Burrower | −1 Rengar, Pouncing +1 Blood Rush | -0.52 (-1.23 to +0.19) | -0.23 (-0.80 to +0.35) |
| Rengar, Pridestalker | −1 Nidalee, Cat Form +1 Rampage | +0.37 (+0.06 to +0.69) | -0.17 (-0.74 to +0.39) |
| Rengar, Pridestalker | −1 Sabotage +1 Rampage | +0.36 (-0.00 to +0.71) | +0.04 (-0.46 to +0.54) |
| Rengar, Pridestalker | −1 Ferrous Forerunner +1 Rampage | +0.29 (+0.01 to +0.60) | -0.05 (-0.57 to +0.46) |
| Rengar, Pridestalker | −1 Grim Apothecary +1 Rampage | +0.29 (-0.03 to +0.61) | +0.02 (-0.51 to +0.55) |
| Rengar, Pridestalker | −1 Rampage +1 Darius, Trifarian | -0.42 (-0.71 to -0.12) | +0.12 (-0.44 to +0.69) |
| Rengar, Pridestalker | −1 Noxus Hopeful +1 Darius, Trifarian | -0.37 (-0.63 to -0.09) | +0.10 (-0.44 to +0.63) |
| Rengar, Pridestalker | −1 Pit Rookie +1 Darius, Trifarian | -0.32 (-0.54 to -0.03) | +0.03 (-0.55 to +0.61) |
| Rengar, Pridestalker | −1 Inferna +1 Darius, Trifarian | -0.31 (-0.53 to -0.11) | -0.05 (-0.60 to +0.50) |
| Irelia, Blade Dancer | −1 En Garde +1 Astral Heron | +1.33 (+0.58 to +1.97) | +0.23 (-0.46 to +0.91) |
| Irelia, Blade Dancer | −1 Charm +1 Astral Heron | +1.13 (+0.32 to +1.76) | +0.15 (-0.47 to +0.77) |
| Irelia, Blade Dancer | −1 Ride the Wind +1 Astral Heron | +1.06 (+0.36 to +1.63) | +0.06 (-0.64 to +0.76) |
| Irelia, Blade Dancer | −1 Gust +1 Astral Heron | +1.05 (+0.40 to +1.65) | -0.13 (-0.79 to +0.53) |
| Irelia, Blade Dancer | −1 Astral Heron +1 Battle Preparations | -1.49 (-2.18 to -0.70) | -0.32 (-1.00 to +0.37) |
| Irelia, Blade Dancer | −1 Switcheroo +1 Battle Preparations | -1.08 (-1.64 to -0.43) | -0.07 (-0.75 to +0.61) |
| Irelia, Blade Dancer | −1 Rebuke +1 Battle Preparations | -1.04 (-1.56 to -0.47) | +0.07 (-0.59 to +0.74) |
| Irelia, Blade Dancer | −1 Zhonya's Hourglass +1 Battle Preparations | -0.97 (-1.61 to -0.31) | +0.10 (-0.57 to +0.76) |

Across 64 swaps: Pearson r 0.31 (95%: 0.07 to 0.52), Spearman ρ 0.34.
Where the real lift's interval excludes 0 (48 swaps), the model has the same sign for 30; where both intervals exclude 0 (0), 0 agree.
- Riven, The Exile: same sign 8 of 8 clear swaps; r 0.70 over 8
- Kai'Sa, Daughter of the Void: same sign 3 of 5 clear swaps; r -0.36 over 8
- Yordle, Heart of the Tempest: same sign 1 of 6 clear swaps; r -0.51 over 8
- Master Yi, Wuju Bladesman - Starter: same sign 5 of 6 clear swaps; r 0.89 over 8
- Vex, Gloomist: same sign 6 of 7 clear swaps; r 0.34 over 8
- Rek'Sai, Void Burrower: same sign 1 of 2 clear swaps; r 0.71 over 8
- Rengar, Pridestalker: same sign 1 of 6 clear swaps; r -0.58 over 8
- Irelia, Blade Dancer: same sign 5 of 8 clear swaps; r 0.51 over 8

64 swaps, 17280 model games, 2945 s.
