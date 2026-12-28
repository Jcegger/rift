# Handover

Where the last session stopped. Rewrite it at the end of a session; git is the log. The deck brief (live list, plan,
what to watch, ready swaps, rules corrections) is `notes/handover.md`. The cross-project list is one line per thread in
`~/projects/dotclaude/HUB.md`.

**Updated:** 2026-12-21 (daily refresh and kobo sheets green again after 13 red refresh runs; 99c2a5a, manual run 50727624964; site field report fresh 21 Dec)

## State

- **Daily refresh: red 14-20 Dec, fixed 21 Dec** (99c2a5a; manual refresh 50727624964 and kobo sheets 50727625097 green;
  issue #33 closed; jayegger.com field report updated 21 Dec). Three upstream shape changes:
  - RiftLite's matrix page stopped rendering aria-labels; cells are compact arrays in the Next.js page data
    (`parseFlightMatrix`). **Lost:** RiftLite no longer embeds match records, so `data/matches.json` and
    `data/riftlite-decks.json` stop growing (calibrate's `--real-since` sample freezes). Getting them back would mean
    RiftLite's per-pair API (`/api/community/matrix/pair`, about 2,000 requests): ask Jay before doing that.
  - Riot's spoiled **Legacy** set (LGC-) is in dotgg, not yet Riot's gallery; its alt-art runes were in Pro-Play Summit
    lists. The catalog aliases same-name reprints from a set with no catalog cards. Legacy's new cards stay "unknown"
    until the gallery adds the set (6 codes today, within the check's limit).
  - **Tier list is now riftbound.gg's automatic one** (dotgg `getmetasnapshot`): S-D on 30 days of results, only
    legends with enough data (18 of 56 on 21 Dec), stored 0-4 with the letter in `label`; the app and Muse print
    "Tier A". check.mjs floor 10 graded legends. **Jay to confirm** he's fine with letters and the shorter list.
  - Kobo sheets: unquoted ": " in three Nexus Night sheet subtitles (CI pandoc rejects it). Quote subtitles with colons.
  - Still not looked at: `lib/cardtext.test.mjs` failing on master (report-only).
- Main deck: **Sivir Is Trying Her Best**, **not locked since 5 Dec** (Jay: "it's not locked atm bc we want to try to fix it with the model"; the list is still the 28 Nov one: −3 Ride the Wind, +2 Switcheroo, +1 Ezreal). Audited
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

**Paused 2026-12-28: Jay is taking a Riftbound break.** Nothing below is due, and dates in it have passed. The daily refresh still runs and still feeds the site's field report.
When he's back, ask how the 11 Dec Nexus Night went (nothing is recorded here), then choose between a deck and the engine.

**Fri 11 Dec, Nexus Night (Sip & Play, Bo3): Lillia, Bashful Bloom (Jay's pick of Evelynn / Rek'Sai / Lillia, 9 Dec).** Deck in the app:
**Lillia net deck (China RO, 9 Dec)** = China Regional Open 2nd of 2,047 (`decklab/lillia-net.deck.txt`, worksheet
`decklab/lillia-net.md`, gates 1-4 quoted) with two flex swaps (-Tomb-Raider Barbara +Twilight Shroud, -Back Off +Brutalizer).
Sheet `guides/lillia-nexus-night-sheet.md` (+PDF, on the reMarkable and Kobo lists). To buy: 9 cards, about $19 (3 Sprite
Fountain, 3 Mask of Foresight, 1 Lillia Fae Fawn, 1 En Garde, 1 Defy). Open: 2 vs 1 Lillia, Fae Fawn (the list and every
net deck run 2; the rules check wants 1); the sheet's in/out swaps are judgment, no sideboard data exists in the feed;
Brutalizer's feed text is cost-only (+2 Might the turn attached is our reader's). Fallback: Evelynn net deck. Tue 8 Dec
Nexus Night was skipped. After Friday: `rift journal` every game, review with `play-advice`. Karthussy Goat's Piltover Lillia
list was read and not taken (no result behind it).

**Goal (Jay, 5 Dec): a Sivir deck that goes 3-0, or 2-1 consistently, at Sip & Play's Nexus Night; Claude makes the calls ("make decisions on your own").** Plan: `~/.claude/plans/` copy not kept; summary here.
- **Tue 8 Dec: Jay plays Evelynn (6 Dec, his call: "she's popular enough i can just net deck her").** Deck **Evelynn — Manila net deck (Elijah)** (Manila 2nd of 513, card for card; flex test found nothing, `decklab/evelynn-net.md`), sheet `guides/evelynn-nexus-night-sheet.md` (reMarkable/Kobo). Needs a 3rd Rengar, Trophy Hunter (owns 2). Sivir (8 Dec) is the fallback; the Sivir goal (unpopular legend) is paused, not dropped.
- **Horizon 1, Tue 8 Dec (Bo3): the fix (Jay: "actually fix it. think harder").** Deck in the app, **Sivir Is Trying Her Best (8 Dec)**: the original with −1 Existential Dread +1 Ember Monk (Pyke and Gutter Guardian tried 5–6 Dec and dropped: within noise, Jay prefers Nidalee; full audit found nothing that holds at 480 games); sideboard −Ravenbloom Prefect +Existential Dread. The old list stays as the benchmark. Why and the numbers: `decklab/sivir-pyke.md` (the Manila-port rebuild was tested and rejected: it loses Evelynn's draw engine). Sheet `guides/sivir-nexus-night-sheet.md` updated (PDF built). Not yet updated for the new deck: `guides/sivir-one-army.md` and its build sheet (they describe the old list). After Tuesday: log every game (turn-3 board, Sivir on at the close) and read it with `play-advice`.
- **Horizon 2, from 9 Dec:** turn the engine into a Sivir test bench with heuristic players (realistic in the one pairing checked: Viktor-Diana 56-44 against real 9-9; agents skew to the proactive side, Sonnet/Sonnet Viktor 10-0). Retarget `engine/target.mjs` to Sivir plus the locals: Jay's list first (14 cards missing: Battle Mistress, Amateur Recital, Sigil of the Storm, Faefolk, Nidalee, Rengar, Rampage, Ember Monk, Edge of Night, Sivir, Ezreal, Existential Dread, Evelynn, Innovator), then Evelynn and Vex lists, then LeBlanc, Rengar, Yi, Kai'Sa (about 100 cards in all); a realism gate per pairing against real results; then an A/B harness (two versions of Jay's list, same seeds, hundreds of heuristic games).
- The Viktor work is parked: `notes/phase5-2026-12-03/viktor-lean-trace.md`.

1. **Rebuild the model in `engine/`** (`engine/README.md`; **the plan for the rest is `engine/plan-tail.md`**). Until it passes its bar the notes
   below describe the old engine, which stays the baseline. State: phases 1–2 and phase 3 slices 1–2 done; a game refuses a list with a card it
   can't run (`node engine/target.mjs`, `-v` for reasons; lists frozen in `engine/target-lists.json`). **Viktor #1 (22/22), Viktor #2 (27/27), all three Diana lists and Ornn #1 (21/21) run in full** (stages 2 and 3 for the first lists done 3 Dec). 72 random-player games
   across Viktor #1, Diana #1 and Ornn #1 (24 per pairing) finish with no crash (about 17–21 turns; the win splits mean nothing with random players). Left: Viktor #3 19/23
   (Forge of the Future, Dockside Lock-Up, Card Sharp, Jayce), Ornn #2 17/24 (Svellsongur, Ornn Forge God, World Atlas, Shurelya's Requiem, Forgotten Signpost, Altar of Blood),
   Ornn #3 20/24 (Time Warp, Invigorating Bloom, Lonely Poro, Shurelya's Requiem).
   Done 3 Dec, on top of earlier work (activated abilities, Add, tokens, moves, "you may", Deathknell, triggers, dig, Flow, Hidden, Empower, conditional
   Might statics, delayed "this turn" triggers, linked targets, [Repeat], Temporary gear…): Star-Crossed (two linked bounces), Switcheroo (swap Might,
   +d/-d), Siren's Song (`u.movedT`, set in `onMoved`), a chosen-battlefield target (`kind: "bf"`; Moonfall, Resonating Strike), Tideturner (`swapPlaces`),
   Hard Bargain (counter unless its controller pays), [Predict] 1 (Eclipse; Predict N>1 still unread: it needs an order), "When a showdown begins here"
   (Diana, Lunari, hooked in `showdown()`), play-a-spell|gear watchers and "me" as a target (Ravenbloom Student, Pit Crew), Seat of Power, Targon's Peak
   (`s.atEnd`, run by `endStep` before `endTurn`), Retreat / Offer (owner of the chosen object gets something), Frigid Jewel (`s.drawn`), Gust Monk
   (banish a card from any trash), Hwei (`ifDisc`), Vex Apathetic (`subject`, `noMove`), Fizz (`playFromTrash`; the spell is Recycled, a countered one isn't yet), then [Vision] (a play-trigger Predict), Patched Porobot (`ifGear`), Bedeviling Stranger (`ifUnitsAt`,
   `linkBf: "at"`), Abandoned Hall (a battlefield's `anyPlayer` watcher), Vex Cheerless (`costFor` in turn.mjs: a spell cost layer, §356.4).
   Ornn #1 added: Aspiring Engineer, Defy and Not So Fast (counters with cost/choice limits), Mask of Foresight (`alone` watcher), Brutalizer and Guardian Angel (gear grants: `freshMight`, `shield`), Ornn's Forge (gear discount in `costFor`, `s.gearPlayed`), Veiled Temple (`detach`).
   **Phase 5 state (5 Dec), notes in `notes/phase5-2026-12-03/` (README, and `issues.md`, the running list of problems to correct):** fixes of 4 Dec held (42ce5a1, 5a45273: "you" / "the opponent" in the prompt; interchangeable units merge; a flooded turn collapses each spell's target variants to one line and the heuristic picks only targets). Across the reruns of 4-5 Dec: 0 fallbacks, 0 bad answers, 0 crashes, 0 side-confusion lines, floods up to 5,754 options all answered by the agent. **Results (Haiku both sides, same seeds, all clean agent games): Viktor-Diana 8-2 over 10** (Viktor 8-2, 8-4, 8-6, 8-4, 8-2, 8-6, 8-3, 8-1; Diana 8-7, 8-2): between the bars (6 or fewer = missing reactive play was the cause, 9+ = it wasn't), no verdict; Diana's two wins came in the games where she reacted most (12 plays on Viktor's turn). **Viktor-Ornn 6-4 over 10** (Viktor 8-3, 9-0, 8-7, 8-3, 8-4, 8-7; Ornn 9-7, 8-6, 8-7, 8-4): this **meets the bar** (6 or fewer), but Ornn plays as a proactive gear deck (about 1 play a game on Viktor's turn), so it says little about reactive play; its wins come from holding objectives. Logs: `viktor-diana-rerun-g3-4.txt`, `-g4-5`, `-g6-7`, `-g8-9`, `-g2`; `viktor-ornn-g0-1`, `-g2-3`, `-g4-5`, `-g6-7`, `-g8-9`. `--games` is an exclusive end index (`--start 3 --games 5` runs games 3 and 4). Each pair of games is about 15 minutes on the personal Pro login. **Diana on Sonnet (5 Dec, `--model-b sonnet`, Viktor still Haiku): Viktor 6-4 over 10, the bar is met**, at the threshold (Viktor 8-6, 9-5, 9-4, 8-4, 8-5, 8-5; Diana 8-5, 9-7, 8-5, 8-7); Diana made 8 to 12 plays a batch on Viktor's turn. Diana's side cost about $5.10 for the 10 games (Haiku about $0.03 a game). So both pairings now meet the bar, but each with a caveat: 6 of 10 is above real play's 50% / 36%, and the Ornn pass is a Haiku Ornn that rarely reacts. **Next (Jay decides):** read this as phase 5 passed with caveats, or tighten it (Sonnet Ornn; Sonnet for both sides; more games for the interval). Then the plan's next stage, and only then the model's calibration against real results and any Sivir list question. Diana-Ornn waits. Possible later: skip asking Diana when the chain holds only her own spell (19 wasted passes in 2 games).
   **Phase 4's heuristic player is done (3 Dec, `engine/players/heuristic.mjs`, README "Phase 4")**: it holds runes for its best reactive card, reacts on the opponent's turn through the same evaluator, and stages attacks from base; tested rule by rule, and it beats random 116 of 120; `node engine/play.mjs` runs the phase 5 lists. **The agent player is done too (3 Dec, `engine/players/agent.mjs`, README "Phase 4")**: subscription only (it refuses an API key), Haiku, capped, playbooks for the three legends. First game: agent Viktor beat heuristic Diana 8–3, 44 calls, 4.3 min, about 190k tokens (mostly output), est. $0.036, no fallbacks. **Phase 5, Viktor against Diana (3 Dec): Viktor 10, Diana 0**, both sides agents (`notes/phase5-2026-12-03/`). The bar was 6 or fewer; at 9+ the plan reads it as "missing reactive play isn't the cause". Diana's agent did react (26 plays on Viktor's turn, sound passes). Open: 5 Viktor calls hit the per-call budget (runaway cache writes, cause unknown), and the playbook may make Diana too passive (47 Main Phase passes). **Next: Jay decides** between the Ornn pairing, a Diana-on-Sonnet control run, or accepting the reading and looking at the engine and lists instead. Card coverage stays on the three phase 5 lists until phase 5 passes (Jay, 3 Dec); the other lists can wait. **XP is built** (Jay, 3 Dec: "let's get xp built"; cards with an XP option can still be played without it): `p.xp`, "Gain N XP", [Hunt N], "spend N XP as an additional cost", "When it wins a combat", Scuttle Crab's hand and facedown
   reveal (`s.known`, `s.lookDown`, in `viewFor`). **Not built: [Level N]** ("while you have N XP" abilities; Mosstomper, Honeyfruit, 40 or so cards, none in the frozen lists yet). Known gaps: Facebreaker's second target isn't re-checked at resolution; Rockfall Path's token and
   facedown guards are untested; a Temporary unit's Deathknell doesn't fire at the Beginning Phase (units use splice, not `kill`); a repeat cost in
   another domain than the card's is paid wrong. Run on `opusplan`; the steps are repetitive and well tested.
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
   - ~~No list changes before 5–10 logged games with the locked list~~ (Jay, 28 Nov). **Superseded 5 Dec:** not locked; Jay wants to try improving the list through the model, so list changes wait on the model passing its bar, not on game counts.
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

- 2026-12-03: change one thing per control run (playbook or model, not both): the Diana control kept Haiku and only dropped "don't overcommit". Why: otherwise a result can't be pinned on either.
- 2026-12-03: agent games run on the personal Pro subscription, never the API (`agent.mjs` refuses to start with an API key in the environment); phase 5 runs one pairing at a time, checking `/usage` between. Why: Jay's call; a Pro window is small and a game is 20-50 calls.
- 2026-12-03: card coverage stays on Viktor #1, Diana #1 and Ornn #1 until phase 5 is settled; no all-legend card work. Why: phase 5 decides whether reactive play was the cause.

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
- 2026-12-05: the Sivir list is **not locked** (Jay: "we want to try to fix it with the model"). Still no list verdict from the model until it passes its bar; phase 5 is the way there.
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
- Lillia over Evelynn and Rek'Sai for 11 Dec: best top-8 rate (15% vs 9-10%) and no lopsided regular matchup but Evelynn (9 Dec).
- China RO list as the base though some China events may be Bo1: best US Lillia finish is 9th of 27, so no US list to prefer (9 Dec).
- Errata overlay wins over the feed's "Do this N times" text until Riot says otherwise (9 Dec).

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
- Reading "Do this N times" as N plain instructions: it is a reflexive trigger (no targets on cast, Deflect per instance), a different card.
- Karthussy Goat's Piltover Lillia list: no result attached, 3 Life from Stone and Unchecked Power are not winners' cards (lifts inside noise).
- `rift try` for Lillia: its engine section is built around Evelynn's cards; says nothing about Sprites.
