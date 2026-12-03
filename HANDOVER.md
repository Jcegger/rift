# Handover

Where the last session stopped. Rewrite it at the end of a session; git is the log. The deck brief (live list, plan,
what to watch, ready swaps, rules corrections) is `notes/handover.md`. The cross-project list is one line per thread in
`~/projects/dotclaude/HUB.md`.

**Updated:** 2026-12-03 (engine: **Viktor #1 is complete (22 of 22 run), plan stage 1 done**: [Repeat] (§820: optional additional cost, instructions run twice with both sets of targets chosen up front, `repeated(plan)`; the repeat cost is paid in the card's own domain), "up to N units at the same location" (Bellows Breath), "I enter ready if you have N or more other units in your base" (Xin Zhao); Viktor #2 24/27; before that: battlefield statics done (`plan.bfMight` in `refreshStatics`: Forbidding Waste, Trifarian War Camp; `plan.noPlay`: Rockfall Path, guarded for hand, token and facedown plays, only the hand case is tested); before that: plan stage 1 started: Sprite Fountain runs (printed [Temporary] gear now dies at its controller's Beginning Phase, `killGear` runs a gear's Deathknell, "Repeat this gear's play effect" = the play effect as a Deathknell; Beginning-Phase triggers flushed after `startTurn` in `playGame`); fixed: `hasKw`/`kwValue` read only keyword lines, so "play a token with [Temporary]" in a sentence no longer makes the card Temporary; before that: long-tail plan written, `engine/plan-tail.md` (finish one list per legend: Viktor #1 first, 6 cards; then Diana #1, Ornn #1); before that: linked targets ("a friendly unit and an enemy unit at the same battlefield", `sameBf`; Facebreaker) and a gear as a target ("a gear" / "up to one gear", may be none; Salvage) done; not rechecked at resolution: that the second Facebreaker target is still at the first's battlefield; before that: delayed "this turn" triggers done (`s.delayed`, `trigger()` in units.mjs; "When it dies this turn, <clause>" and "When any unit takes damage this turn, kill it": Deadly Flourish, Imperial Decree run; Grim Resolve needs XP, not done); before that: "each of up to two units" (Singularity) and "Ready … and give them +N M this turn" (Raucous Anthem) done; left: delayed "this turn" effects (Imperial Decree, Deadly Flourish, Grim Resolve), gear as a target (Salvage), two linked targets (Facebreaker), then the long tail; before that: "If it was an enemy|a friendly unit, <clause>" done (`ifWas`; Blood Money runs, Viktor #2 16/27); before that: Kennen runs: "While there's a stunned enemy unit here, I have +N M" is a conditional Might (`refreshStatics`, kept on the unit as `cm`, refreshed in cleanup and after each effect), Viktor #1 14/22, #2 15/27; before that: Empower/Empowered/Disempower done: Escaped Grayback ("Kill a friendly unit" as a cost choice, +2 M while Empowered) and Lacerate run, Viktor #2 14 of 27; then: "an enemy unit here" targets and "[Stun]" (Vi, Peacekeeper runs; Viktor 13/12/10); fixed: "When I attack/defend" triggers now go on the chain as the combat showdown opens, not after combat; before: Flow (play a spell from the trash for its Flow cost, banished after), "its base M becomes N this turn", "can't be chosen by enemy spells and abilities" done: Dragon Form, Twilight Shroud run, Viktor 13/11/9, Ornn #1 9; before: "Choose a unit." with "it" and "Its controller draws N", "without [Kw]", granted [Temporary] now dies at the Beginning Phase (Shadow's Call, Hidden Blade; Viktor 13/11/8); before: defend trigger (units and battlefields), Ravenbloom Conservatory; `target.mjs` now counts battlefields through `unrunnable` (Viktor 11/9/6, Diana 8/5/9, Ornn 8/8/9); before: reveal the top card (Apprentice Smith; Ornn #2 8/24); before: discard, "When I move" and gear "When you hold here" done (Traveling Merchant, The Good Stuff; Viktor 10/9/6, Diana 7/5/8, Ornn 8/7/9); before: "look at the top N, reveal, draw, recycle the rest" done (Ornn, Blacksmith; Trifarian Captain; Viktor 10/9/6, Diana 6/5/6, Ornn 8/7/9 of ~24); before: Equip and Quick-Draw done (Viktor 9/9/6, Ornn 7/7/8 of ~24); before: "Each player kills one" done (Viktor 8/8/6, Diana 6/5/6 of ~24); before: Deploy gear and "When you conquer here" done (Concert Poster, Treasure Hoard run; Viktor #3 5/23); before: Viktor, Leader's dies-watcher done, Viktor 7/7/4; before: Deathknell and own-event triggers (attack/conquer/hold) done, Viktor 6/6/3 of ~24; before: "you may" and additional cost done, Clockwork Keeper runs, Ornn 5/5/6 of ~24; the other "may" cards wait on triggers; before: moves done; before: activated abilities and [Add] done (36f7f72), tokens done (34f8212): Diana's and Ornn's legends and Viktor's Herald run, target lists now Viktor 2–3, Diana 3–5, Ornn 3–4 cards; before: worklist now the Viktor/Diana/Ornn target (`engine/target.mjs`) and a start gate; before: phase 3 slice 2, Hidden added (Hide, facedown zone, play from facedown); before:  permanents read strictly, 52 of 749 units run (Accelerate, Deflect, Ganking), play triggers on the chain; before that: engine phase 3 slice 1: spells read strictly, 31 of 271 run; before that: rebuild started: `engine/` phase 1 done, one state and a rules-pinned turn loop; Viktor trace: first three turns legal, no misread; calibration now replays exactly: `--until`/`--legend-set`; Main 4 and the defender's legend Energy tried, neither moves r; miss trace started, `notes/miss-trace-2026-12-02/`; Sivir list still locked)

## State

- **Daily refresh: red 25–30 Nov, green again 30 Nov** (6643f37, run 46450879522: 11 of 11, all checks pass, site
  report pushed, issue #31 closed). Found by dotclaude's new status digest, not by us. Three checks, all new data:
  synergy share over 1 (off-domain public lists; builder now counts both sides over the same lists); promo printings
  under their own set code (KDA, T1A/T1S, W26, RC) read as unknown: `cards.json` now carries `aliases` from dotgg and
  build-decks resolves through it (21 unknown codes → 4 tokens); the no-record marker check now uses a fixture when
  every live row has a record. 25–27 Nov came back thin (18, 79, 90 decks against ~250–300 a day): the `backfill_since=2026-11-25` run (46455367441,
  green) recovered none: every domain walk hits the feed's 26-page end at 26–28 Nov. Those days stay thin; Thanksgiving
  (26 Nov) may account for part of it. The bot's commit said "undefined decks" (summary step, cosmetic).
  `lib/cardtext.test.mjs` fails on master (report-only step); not looked at yet.
- Main deck: **Sivir Is Trying Her Best**, **locked 28 Nov** (−3 Ride the Wind: +2 Switcheroo, +1 Ezreal). Audited
  27–28 Nov (`decklab/sivir-tune.md` "Audit, 27–28 Nov"): against the 26 Nov list it gains beyond noise on the field
  (69→75%), Yi (69→76%), Kai'Sa (47→54%) and Evelynn (61→71%); closing from 7 dips 35→32%, within noise. Everything is
  owned (Nidalee ×3 added 28 Nov). Watch items in `notes/handover.md`. Journal: 0–2 against Master Yi, logged 25 Nov.
- **Guides (28 Nov):** `guides/sivir-one-army.md` (now with sequencing, six opening hands, §13 two annotated model games),
  the new `guides/sivir-one-army-matchups.md` (12 chapters, counts from 29 Oct–28 Nov lists), both sheets. On the
  reMarkable and the Kobo. The old v1, v2 and Two Fights guides were deleted (ae2897a; in git history).
- **What the model is for** (settled with Jay, 25 Nov; `docs/model-calibration.md` top section):
  - Simulating whole games won't predict real win rates well enough to judge one-card swaps.
  - **Real data comes first for list and swap verdicts:** `rift lifts --legend <L> --deck "<deck>"` (good finishes'
    card choices, with intervals); the `deck-build` skill reads it first.
  - **The model is for mechanisms:** exact card reading, closing turns, speed, stuck cards, ranking inside the model.
  - Its own bar is directional: r against RiftAtlas tournaments with the interval above 0, and no legend 20+ points off.
    Not met yet: r 0.19 this format, 0.33 all events (`docs/calibration-model.json`, before Flow).
- **Real sources** (`docs/model-calibration.md` "Real sources disagree"):
  - RiftAtlas tournaments (`data/field.json`): the model's population, and the main reference.
  - RiftLite: online players on their own decks. It barely agrees with RiftAtlas (r 0.04–0.19). Before the bans, 2 of 83
    RiftLite Riven decks ran Broken Blade, against 91% of tournament lists.
  - `data/matches.json` archives every RiftLite match daily, past its 7,000-match window. `lib/realfit.mjs` fits a
    post-ban column with intervals and a noise ceiling (0.92 now).
  - Calibrate takes `--real-since`, `--decks riftlite`, `--save` / `--model-from`. A saved column compares again with new
    data in seconds.
- **Reading:** 963/963 cards, 58/58 legends. Since 25 Nov it also reads:
  - Mordekaiser, Dominating; Irelia, Fervent;
  - the trash class: Fizz, Glasc Mixologist, Spectral Matron, Gust Monk, Aspiring Engineer, Guerilla Warfare;
  - Immortal Phoenix (spell kills attributed by §429.5.c); Rumble, Hotheaded;
  - **[Flow]** (17 cards), with Kennen's Flow grant;
  - "…and draw it" (Lightning Rush, until then never cast);
  - "up to N" targets.

  Turn tests up to 219. `rift cards --suspects` lists where the next misread may hide. `check.mjs` fails on a card
  named twice in `lib/cardtext-overrides.mjs`.
- How a card is done: `rift cards "<name>"`, an override in `lib/cardtext-overrides.mjs` or grammar in
  `lib/cardtext.mjs`, an op in ENGINE_OPS and RUN_OPS + an applyOp case, a closing-turn test with its no-win twin. The
  rules premise goes through `rules-question` before it's coded.
- **Sivir from scratch (26–27 Nov), `decklab/sivir-scratch.md`:** the gates went through 2a–5 with Jay (a Body/Chaos
  fight deck: 2-Power tricks, Fizz recasts, kills, Sivir's double conquest). Drafts v1 and v2 are in `decklab/`. In the
  model, v2 wins 46–57% against Trying Her Best's 66–70%, so it's **shelved by gate 4's rule** unless real games say
  otherwise. None of its ideas improved Trying Her Best in the model (Sabotage neutral; On the Hunt for Ride the Wind
  worse). Gate 6 (Jay's card-by-card read) never happened. **Jay, 27 Nov: "fix the model and we can work off the my
  existing deck, which we know isn't bad!"** Trying Her Best is the deck to improve.
- **Building a deck (26 Nov):** `deck-brew` (from scratch; gates: field, identity picked then restated, worth doing,
  tiers and yardstick, jobs, the draft is the identity) and `deck-netdeck` (legend, list, its identity, flex only).
  The worksheet is `decklab/_brew-template.md`, with a ```identity block. Tools: `--file <draft>.deck.txt` on every
  deck command, `rift pool <legend> [--job]`, `rift identity [--id] [--anchor net]` (README "Building from scratch").
  Not yet run with Jay: the first real brew is the test. `identity` can't see "4+ units here"-style conditions.
- Rules, play advice, deck proposals and deck writes go through the `rules-question`, `play-advice`, `deck-build` and
  `deck-write` skills. rift commits and pushes finished work once `scripts/check.mjs` passes.

## Next

1. **Rebuild the model in `engine/`** (phases 1–2, phase 3 slice 1 and slice 2's first cut done 2 Dec; `engine/README.md`). Until it
   passes its bar the notes below describe the old engine, which stays the baseline. **Slice 1 (spells):** the engine reads a spell
   itself and strictly (`engine/read.mjs`: every sentence must match an anchored shape in full, else the card isn't run and the
   sentence is the reason), because `compile()` drops conditions and filters. 31 of 271 real spells run (`node engine/coverage.mjs
   Spell -v`). **Slice 2, first cut (permanents):** `readPermanent` reads keyword lines (Reaction, Action, Ambush, Tank, Backline,
   Assault, Shield, Temporary), "I enter ready." and "When you play me, <spell sentence>"; 40 of 749 units run, and a unit or gear
   it can't read is no longer offered. A play trigger is a chain item (`s.pending` → `flushTriggers`, target chosen when it
   triggers, §355.5.b/§383.3; keeps focus, §346.1). Accelerate, Deflect and Ganking done (52 of 749 units run). **Process change (2 Dec, Jay asked whether the process was still best): the worklist is now `node engine/target.mjs` (the cards of Viktor, Diana and Ornn's top 3 lists, frozen in `engine/target-lists.json`; 0–4 of ~22 cards run per list), not the pool-wide counts, and `newGame` refuses a list with any card it can't run (`allowPartial` for tests). Order: activated abilities and [Add], tokens, moves, "you may" and linked instructions, Deathknell and triggers, gear, Repeat/Predict, one-off handlers; see `engine/README.md` "The target". The Weaponmaster/Hunt/Vision/Disarm keywords below are NOT next.** **Hidden done (§811, 54 of 749 units run):** Hide and play-from-facedown are options, with the targeting restriction to the hidden battlefield; see `engine/README.md`. **Activated abilities and [Add] done (2 Dec, 36f7f72):** abilities on units, gear and legends; Adds are used only inside a payment, each way to pay offered as its own option; restricted Adds per rulings 9.3. **Tokens done (2 Dec, 34f8212):** unit and Gold tokens; a token leaving the board ceases to exist. Details in `engine/README.md` slice 2. **Moves done (2 Dec):** Charm, Ride the Wind, Flash, Emperor's Divide and The Syren run (Diana lists 4–6 of ~24 cards); destination chosen as the spell is played, groups ("up to N", "any number of"), see `engine/README.md` slice 2. **"You may" and the additional cost done (2 Dec; `engine/README.md`):** Clockwork Keeper runs. **Deathknell and own-event triggers done (2 Dec):** Viktor 6/6/3, Diana 6/4/6, Ornn 5/5/6 of ~24. **Dies-watchers done (Viktor, Leader; Viktor 7/7/4).** **Deploy and "When you conquer here" done (Concert Poster, Treasure Hoard).** **Dig done (3 Dec):** "look at the top N … reveal a gear / unit or gear within cost and draw it, recycle the rest" (`readDig`; rest to the bottom in random order, §417.5; also on hold). **Done 3 Dec after dig:** discard, "When I move", gear "hold here", reveal the top card, defend triggers (units, battlefields), "Choose a unit." + "it"/"its controller", "without [Kw]", granted [Temporary]. **Flow done (3 Dec, later):** Dragon Form, Twilight Shroud; Vi, Peacekeeper. **Empower done (3 Dec, later; Grayback, Lacerate).** **Kennen done.** **Next:** re-run `node engine/target.mjs`; what blocks is "If you do", then one-offs (Facebreaker, Star-Crossed, Raucous Anthem, Salvage, Blood Money, Imperial Decree). Viktor 13/11/8, Diana 8/5/9, Ornn 8/8/9 of ~24. The old by-count list (Weaponmaster 20, Hunt 15, Vision 12, Disarm 12; then attack/defend/conquer/hold triggers, activated abilities and Add, Deathknell, Equip and gear
   (all 140 gear blocked), tokens, "you may" triggers) is the pool view, not the order. Same strict rule: read the sentence in full or don't run the card. Run on
   Steps 1–2 (abilities, Add, tokens) were done on Opus; the remaining steps are repetitive and well tested, so `opusplan` is enough. Upstream quirk: `data/errata.json` drops the brackets on Disintegrate's `[Action]`.
   **Make the model good enough to build from** (Jay, 30 Nov: "i'd like to be able to build from the model; we spent a lot
   of resources on it"). The 30 Nov calibration (model r 0.05 / −0.06 post-ban, `docs/model-calibration.md` "30 Nov")
   led to three state-loss bugs, all where `lib/match.mjs` maps the turn solver's end state back onto the board:
   - printed [Temporary] units and gear never died (Viktor's and Lillia's Sprites, Sprite Fountain, Reflections);
   - buffs (§702) lasted one turn (not passed into the solver, not read back);
   - a granted [Temporary] (Shadow's Call, Last Stand) was dropped.
   Each has a match test that fails without the fix. Plus `calibrate --legal` (lists with no banned card: the 30 Nov run
   played Riven's Broken Blade lists as every legend's opponent).
   **Recalibrated 30 Nov evening** (`docs/model-calibration.md` "30 Nov, evening"; column saved): no gain, r −0.17
   (RiftLite fitted) and −0.14 (RiftAtlas post-ban). The model is too extreme (20–82% vs real 32–66%): proactive legends
   overrated (Viktor, Mordekaiser, Volibear, Rengar), reactive ones underrated (Ornn, Diana, Irelia, Lillia, Azir).
   Card-reading fixes no longer move it. **2 Dec (`docs/model-calibration.md` "2 Dec", `notes/miss-trace-2026-12-02/README.md`):**
   a calibration re-run isn't the same model unless the inputs are frozen (the daily refresh adds lists), so every change
   is now compared on the frozen 30 Nov inputs against `docs/calibration-model-step1.json` (the code at 09394bd; run the
   command in "2 Dec"). Main 4 off and the defender's Scorn of the Moon Energy (09394bd) each moved no legend more than
   2.9 points and left r at −0.11 (fitted −0.16). Discard choice and list choice don't explain the extremes either (Viktor
   72–82% with every top-5 list against 52% real; Diana 18–39% against 51%). **Viktor's first three turns are read (2 Dec): no misread**
   (the Recruit is paid and enters exhausted, the extra rune is §487.7, a ready Sprite may conquer at once; RiftLite's archive
   has no turn data, so his real pace can't be compared; `notes/miss-trace-2026-12-02/README.md`). **Next:** his turns 5 onward,
   then Mordekaiser and Volibear's first turns, then the reactive side with hold-up. Leads: one careful pass over the rest of the solver→match mapping (granted
   keywords other than Temporary, copy effects on existing units), and trace the overrated legends (Mordekaiser, Volibear)
   and `match.mjs` "Main 4" (every ready unit sent to defend). Ornn/Irelia's low numbers were traced 25 Nov
   (`notes/miss-trace-2026-11-25.md`): the model never holds runes for reactions; that's policy and waits on the bar.
2. **Sivir:**
   - `rift lifts` can't run any more: 10 placed lists and 4 good finishes left in the 60-day archive (30 Nov). The Sabotage
     signal (+1.53) was from lists that have aged out. Lifts come back only with new Sivir results.
   - Matchup file re-counted from post-ban lists (261cf8b): 107 shares changed. Read the drops that touch advice: Kennen's
     Up from the Deep 58% to 20% (chapter 4's "engine" line), Vex's Mutated Mouser 51% to 17% (chapter 6's holders).
   - No list changes before 5–10 logged games with the locked list (Jay, 28 Nov: "we'll just keep it locked in").
   - Jay's pasted Battle Mistress list (25 Nov) is parked at his word; it goes through `deck-build` when he asks.
3. **Archetypes:** Riven and Irelia re-read from post-ban lists and off `KNOWN_MISSES` (6792357). Renata stays on it: 8
   lists since the bans, 1 vouched. Re-read her at 10+ placed legal lists.
4. **Reading gaps left:**
   - Flow inside a fight (the fight solver casts from hand only), and the opponent's Flow.
   - Kennen's [Burn] (mills our own deck, whose order the solver doesn't know).
   - Kharox (their trash, tracked only in part).
   - Killing our own Immortal Phoenix with a spell (the FAQ says it may return).
   - Thrill of the Hunt and Deathgrip from base (they need the attacker's base passed into fights).
5. **Check on the devices:**
   - The Kobo's "Riftbound" reading collection and "Questions" sheet (kobo HANDOVER item 0).
   - Open rift.jayegger.com's tweak bench once: it loads `lib/cardtext.mjs` in the browser.
6. **Jay reads `notes/how-claude-reads-riftbound.md`** and marks what's wrong.
7. **Refresh timing:** GitHub fires scheduled runs 4–10 hours late and sometimes skips one. If that matters, start the
   refresh from a scheduled cloud agent and keep one GitHub cron as a backup.
8. Log each new game in the app's journal and the worksheet's games table (`decklab/sivir-ready.md`).

## Decided

- 2026-12-02: the engine's agent players run `claude -p` on the personal login, Haiku for players and Sonnet for the
  referee-side checks, with a hard `--max-budget-usd` per game, and the first agent game stops to show Jay its real cost,
  time and call count before any batch. Why: rift is personal, and cost is conversation length times calls.
- 2026-12-02: build the engine's phases one careful builder at a time; agents come in at phase 4, once there is an engine
  for them to play on. Why: phases 2 and 3 are rules and tests, which agents can't speed up.
- 2026-12-02: rebuild the model as `engine/` (Jay: "working from scratch"): one game state, both players get priority
  (chain, showdowns, combat from the handbook), players pluggable (random, heuristic, a capped `claude -p` agent on the
  personal login, a shared playbook per legend). Why: the misses track proactive against reactive (Viktor 23/24 against
  Diana in the model, 9/18 real), the old opponent never reacts outside fights, and card-reading fixes stopped moving r.
  The old engine stays as the baseline. Phase 5 decides: agent Viktor at 6 of 10 or fewer against Diana and Ornn, or
  reactive play isn't the cause. Plan: `engine/README.md`.
- 2026-12-02: model changes are compared on frozen inputs (`calibrate --until D --legend-set <saved.json>`), against
  `docs/calibration-model-step1.json`. Why: the same command on live data moved r by about 0.2 in two days.
- 2026-12-02: a defending Diana gets her legend's showdown Energy in our fights (09394bd; §430.3, §445.2.c). Why: a
  misread; kept though it moves nothing (reading fixes stand whatever the numbers do).
- 2026-12-02: no Sivir list verdict from the model, and the list stays locked, until the model's top and bottom are
  explained. Why: a 20-point error on whole legends rules out one-card swaps. Real data backed only the Ride the Wind cut
  (−1.27 a copy, now aged out of the archive); the Switcheroo ×3, Ezreal #3, Recital-over-Tomb and v2-shelved calls were
  model-only, on runs from before the 30 Nov fixes.

- 2026-11-30: post-ban calibrations use `--legal`. Why: a banned list as an opponent skews every legend's column.
- 2026-11-30: the goal is a model good enough to build decks from (Jay); until it meets the bar, verdicts stay on real data.
- 2026-11-30: promo printings under their own set code resolve through `cards.json` `aliases` (from dotgg's
  "<card> (<promo>)" names), not hand entries in `extras.json`. Why: a new promo set then needs no hand edit.
- 2026-11-25: the model's job is mechanisms; list and swap verdicts start from real data (`rift lifts`). The model's
  bar is directional against tournaments. Why: whole-game sims can't resolve one-card swaps, and the real sources
  disagree with each other.
- 2026-11-25: RiftAtlas tournaments are the main real reference; RiftLite is second. Why: RiftLite's decks aren't the
  tournament lists the model plays.
- 2026-11-25: misreads are fixed whatever the numbers do; play-policy changes need a trace that shows a clear, general
  mistake, and a calibration that doesn't get worse.
- 2026-11-25: hold-up, `--hidden` and `--caution` stay opt-in. `--hidden` lifts the reactive decks but also Volibear
  and Mordekaiser, which are already too high.
- 2026-11-25: a swap result at 240 games is noise (±0.6 margin).

- 2026-11-28: the list is locked; no more tinkering until real games (Jay). Why: every measured matchup gained beyond
  noise, and the model's fit to real results is moderate.
- 2026-11-28: valueOf counts their units in hand (+0.3 against −0.4 on board), so a bounce isn't scored as a kill
  (test 222; calibration within noise, r 0.22).
- 2026-11-28: against Master Yi and Kai'Sa, Forbidding Waste in game 1 (legends are visible before the pick, §111,
  §488.5); Sigil after a win, Recital after a loss.

## Rejected

- 2026-12-02: Main 4 off as the default (`--no-defend-all`): largest move 2.9 points, r and mean error unchanged.
- 2026-12-02: blaming the solver's discard choice (Diana discards about 1 card a game, spread over her list) and the
  best-placed-list choice (Viktor stays above 70%, Diana below 40% with every top-5 list). Both leave the extremes alone.
- 2026-11-25: `--equip W` (a value per attached Equipment). Ornn already attaches about 86%; with it he won 3 of 20,
  without it 5.
- 2026-11-25: chasing r with play-policy tweaks; none passed the bar.
- 2026-11-28: ChatGPT's 1 Ride the Wind / 2 Switcheroo / 3 Ezreal. Untested (Jay stopped the run); its worry rested on
  Hidden congestion, and Switcheroo can be cast face up. Real data leans against Ride the Wind (−1.27 per copy).
- 2026-11-27: Hallowed Tomb for Amateur Recital. It tied in the model (73 vs 75% field, 55% both vs Kai'Sa); try it at the
  table only if Kai'Sa keeps killing Sivir.
- 2026-11-25: blaming Reckless Innovator's reading. Its text is read right; it wins in the model because the cards it's
  compared against are broken there.
