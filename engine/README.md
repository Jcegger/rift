# engine/: the rebuild (started 2 Dec 2026)

A new game engine beside the old one (`lib/match.mjs`, `lib/turn.mjs`, `lib/fight.mjs`, which stay as the baseline until this
one beats them). Plan and reasons: the 2 Dec "Decided" lines in `HANDOVER.md`; the old model's misses:
`docs/model-calibration.md` "2 Dec" and `notes/miss-trace-2026-12-02/`.

## Why

The old model has one pattern in its misses: proactive decks are overrated (Viktor 23 of 24 against Diana in the model, 9 of
18 in real play since the bans) and reactive ones underrated. Its opponent never really reacts: reactions exist only inside
fights, nobody holds runes on the other player's turn, and a match, a turn and a fight are three states mapped back and
forth. This engine has one state and gives both players priority wherever the rules do.

## Design

- **One state** (`state.mjs`): a plain JSON object with a seeded RNG inside it, so a game saves, resumes and replays from
  its seed. `viewFor(state, side)` is all a player ever sees: public zones, its own hand, the other's counts.
- **The engine is the referee.** `turn.mjs` `options(state, side)` lists every legal move; a player is
  `{ choose({ view, kind, options }) → option id }` (sync or async) and `ask` accepts only an offered id. A random
  player, a heuristic and a Claude agent therefore play the same game and can't make an illegal move.
- **Rules by number.** Each behaviour cites its § from `docs/rules.md` / `docs/rules-full.md`; each test pins one.
- **Reused, not rewritten:** card reading (`lib/cardtext.mjs` `compile`), the catalog (`scripts/state.mjs`), the data and
  the frozen calibration inputs (`lib/calibrate.mjs`).

## Phases

| | | state |
|---|---|---|
| 1 | state, setup, mulligan, the six phases, paying, move and play of units and gear, scoring (Hold, Conquer, the eighth-point gate), burn out, cleanup, the hidden view, a random player | done 2 Dec |
| 2 | chain, priority, showdowns, combat (§330–348, §461–468): reactions on the opponent's turn and holding runes become real choices | done 2 Dec |
| 3 | card effects: an executor over `compile()`; a game refuses to start when a card in either list has an op it can't run | in three slices, below |
| 4 | players: heuristic and a `claude -p` agent (capped), with a shared playbook per legend | heuristic and agent done 3 Dec |
| 5 | the deciding test: agent Viktor against Diana and Ornn, 10 games each | Viktor–Diana 10–0 (3 Dec), then 8–2 over 10 clean games under the fixed code (5 Dec; between the bars, no verdict). Viktor–Ornn 6–4 over 10 (5 Dec): meets the bar, but Ornn made about 1 play a game on Viktor's turn, so it says little about reactive play. **Viktor–Diana with Diana on Sonnet (Viktor still Haiku): 6–4 over 10 (5 Dec): meets the bar**, at the threshold; Diana's side cost about $5.10 for 10 games (Haiku: about $0.03 a game). **Sonnet both sides: Viktor 10–0.** Heuristic against heuristic, 100 games: Viktor 56–44 Diana (real 9–9), 68–32 Ornn (real 7–10): the agents, not the engine, make the 80–100% (`notes/phase5-2026-12-03/viktor-lean-trace.md`) |

Phase 5's bar: agent Viktor wins 6 of 10 or fewer in each pairing (real play: about 50% and 36%; the old model: 96%).
If the agents also give him 9 or more, missing reactive play isn't the cause.

## Phase 2 in three slices (each ends with tests and a commit)

1. **Showdowns:** a move into a battlefield holding enemy units opens one (§342–348, §190.3.a.1). The player who applied
   Contested gets focus first (§345); players alternate play or pass, and everyone passing in sequence closes it. A
   non-combat showdown closes with control to the one player left there (§348.2.a). **Done 2 Dec:** Contested and the
   staging steps of cleanup (§323.5–323.13), `settle` (the turn player picks among staged showdowns), the focus loop,
   group moves (§144.3), and showdown plays limited to Action/Reaction permanents and [Ambush] (they resolve at once,
   §337.2, so no chain is needed yet).
2. **Combat:** staged in cleanup at a Contested battlefield with both sides present (§323.8, §462); attacker and defender
   designations (§466.2.c); damage assigned attacker first (§467.2.c: lethal before moving on, no overkill, Tank and Backline);
   resolution (§468): deaths, heal, recall attackers if a defender stands, No Result, control. Reuse nothing from
   `lib/fight.mjs`; compare its answers against `lib/fight.test.mjs`'s cases as a cross-check. **Done 2 Dec:** moves into
   enemy units open a combat (the mover attacks, §466.2.c); the turn player picks among staged combats (§463.1); a
   showdown that gains a second side becomes a combat showdown (§323.13); damage assigned in tiers (Tank, the rest,
   Backline), the assigning player picks within a tier; Assault and Shield read from the card; the Combat Cleanup kills,
   heals all, recalls attackers if defenders stand (§468.1); then result and control (§468.3–468.5). Four real-card
   fights from `lib/fight.test.mjs` agree.
3. **The chain:** Reaction and Action cards in response, last in first out (§330–340, HOT FEPR); Add abilities resolve at
   once (§337.2); a spell resolves from the chain. Test with a few synthetic spells; real card effects are phase 3.
   This slice is what makes holding runes on the opponent's turn a real choice. **Done 2 Dec:** `s.chain` (newest last; the
   turn is Closed while it has items, §309); timing by state (Neutral Open: any card on your own turn; Showdown Open: Action or
   Reaction; Closed: Reaction only, to either player); `runChain` does Finalize/Execute/Pass/Resolve: priority to the newest
   item's controller after each addition and each resolution (§337.4, §340.4), all passing in sequence resolves the newest
   (§339.1), its cleanup runs before the chain goes on (§321.1); a Reaction permanent played into a chain resolves at once
   (§337.2); control doesn't lapse and nothing stages into a showdown while Closed (§323.5, §323.11–13); a chain closing in a
   showdown passes focus (§346). Spells target as they're played (§355, never themselves, §355.9.c), can't be played without
   a legal target (§358.1), and mistarget when the target is gone (§359.3.e); counters clear to the trash without refund (§426).
   Synthetic ops (`engine/effects.mjs`: damage, recall, counter, draw) carried as `card.fx`; a catalog spell has none, so
   real-card games are unchanged until phase 3.

## Phase 3 in three slices (each ends with tests, `node engine/coverage.mjs` and a commit)

Census of the pool (`compile()` over 1,423 cards): 104 ops, 75 triggers, 81 statics; spells are 330 `spell` abilities, then
233 activated, 173 `play`, 39 `attack`, 33 `conquer`. The old executor is `lib/turn.mjs` (2,350 lines); this one is built by
slice so each op is pinned by a § number, and `unrunnable(card)` names every card the engine can't run yet.

1. **Spells (done 2 Dec): 31 of 271 real spells run.** Not `compile()`: it drops what the old solver didn't need ("Deal 3 to
   a unit. If this kills it, draw 1." compiled to damage plus an unconditional draw; "Kill an enemy Chaos unit or gear" to "kill
   a unit"). `engine/read.mjs` reads a spell itself, strictly: every sentence must match one of a few anchored shapes in full
   (deal, kill, stun, buff, ready, exhaust, heal, recall, return, give ±N M this turn [to a minimum of 1 M], draw, counter a
   spell, each with a target phrase), or the card is unrunnable and the sentence is the reason. `engine/effects.mjs` turns the
   reading into a plan: one slot per chosen target, chosen as the spell is played (§355), re-checked as it resolves (§359.3.e);
   `resolve` is async so an effect may ask (`optional`, unused so far). Units gain `stun`, `buff` and `mods` (`engine/units.mjs`:
   Might and keyword grants that end with the turn or the combat; a Stunned unit adds no combat damage, §424.1.b).
   `node engine/coverage.mjs Spell -v` lists every spell it can't run, with the sentence that stops it. Next blockers, by count:
   [Repeat] 11, "Choose a unit." 8 (a choice that later sentences refer to), the fight sentence 7, modal "Choose one" 7,
   "Kill a gear." 5, Look at the top N cards 3+3, Move 3, "Give it [Temporary]" 3.
2. **Permanents (first cut done 2 Dec): 40 of 749 real units run.** `readPermanent` in `engine/read.mjs` is as strict as the
   spell reader: a sentence is a keyword line of keywords the engine runs (Reaction, Action, Ambush, Tank, Backline, Assault,
   Shield, Temporary), "I enter ready." (§369.3: replaces entering exhausted), or "When you play me, <a spell sentence>"; anything
   else is the reason the card isn't played, and **a unit or gear the engine can't read in full is no longer offered**. A play
   trigger is a chain item (`trigger: true`, no card to bin) put on after the unit is on the board (§383.3): `s.pending`, then
   `flushTriggers` in `turn.mjs`, where the controller chooses its target (§355.5.b) and one with no legal target never goes
   on (§355.8). A chain opened by a trigger doesn't pass focus when it closes (§346.1: `act` returns it). A trigger isn't a
   spell, so "counter a spell" can't pick it. **Then (2 Dec) Accelerate, Deflect and Ganking:** 52 of 749 units run. Accelerate is a second play option (+[1][C], enters ready, §805); Deflect
   N adds N any-domain Power for each choice by an opponent's spell or trigger, part of the cost (§809, §356.2.a.2; `payPlan`'s `x`);
   Ganking adds battlefield-to-battlefield moves (§810). **Then (2 Dec) Hidden (§811):** Hide is an option (`hide:<card>:<bf>`: [A] = one Power, own turn, chain empty, a battlefield you control with no facedown card, no chain); the card sits in `bfs[i].down[side]` (private in `viewFor`, nameless in the log) and is lost with the battlefield (§107.3.d, cleanup); from the next turn `fd:<id>` plays it for [0] as a Reaction, a unit to that battlefield, a spell or play trigger choosing only units there (`from` on the chain item, re-checked on resolution, §811.1.d.2–3; a spec "in a base" is exempt). 54 of 749 units run (Pakaa Cub, Blastcone Fae joined; the other Hidden cards still wait on their own sentences; no gear hides yet). Not done: "played from facedown" conditions (Elnuk Herd, Evelynn, Teemo), Show Off, Hidden reveal rules (Noxus Saboteur). **Then (2 Dec) activated abilities and [Add] (§377, §430):** `readAbility` reads "COST: EFFECT" on units, gear and legends
   (a legend is now read like a permanent, abilities only): cost = Energy and one domain's Power (or {A}), {T}, "Kill this"; timing tag
   before the cost ("[Reaction][>]") or after the colon ("[Reaction] —"); effect = "[Add] …" or a spell sentence. An untagged
   ability is its controller's turn, Neutral Open only (§310.1.a, §381.1); [Action] adds showdowns on any turn, [Reaction] closed
   states (§806.1.c.2, §813.1.c.2). A used ability is a chain item with no card (`ability: true`, §377.3.a.1): the opponent may
   respond, "counter a spell" can't choose it, and its chain passes focus as usual (§346.1 spares only triggers and Adds).
   **Adds are used only inside a payment** (`payWays` in `turn.mjs`, §357.1.a, §430.3, §445.2.c): every option that costs
   something is offered once per way to pay it, runes alone and with each set of the side's usable Add sources in which every
   source pays something (`@<ids>` in the option id, "(using …)" in its label). So the pool never holds anything past a payment and
   §167's emptying never loses anything. Restricted Adds pay only what they say (rulings 9.3): Scorn of the Moon's Energy only in a
   showdown, Fire Below the Mountain's Power only for gear, Daughter of the Void's only for spells. An object's {T} can't pay for
   its own {T} ability. Gear play triggers ("When you play this, …") run. Not done: an Add with a cost beyond {T}, Adds paying a
   Hide or a trigger's Deflect tax (runes only there), [Legion] on abilities, Equip (gear step). **Then (2 Dec) tokens (§185–187):** a clause
   "play N [ready] N M <Recruit|Mech|Bird|Sprite|Sand Soldier|Tentacle> unit token(s) [with [kw]] [to/at/into/in your base | here]"
   and "play N Gold gear token(s) exhausted". A token is a card object with `token: true`, built from §187 (tags; Sprite's
   [Temporary] and Bird's [Deflect] are part of the token). Units enter exhausted unless "ready" (§185.2.d); with no place named,
   each goes where its controller picks, base or a battlefield they control (§355.2.a, `token-at`); a hidden card's go to its
   battlefield (FAQ); "here" is the source's location. A token leaving the board ceases to exist (§186.1: `toTrash` in
   `units.mjs`, and `bounce`). Gold (§187.5) is an Add source whose cost kills it. Not done: "there", "to a battlefield", Bomb
   gear tokens, replacement effects on tokens (Zilean), Mech-instead effects. **Then (2 Dec) moves (§451):** a clause "Move T [and ready it]" or "Move T to its/their base", T a chosen unit or a group ("up to N" / "any number of" friendly units, one slot, every non-empty set offered; choosing none does nothing so it isn't offered). The destination is chosen as the spell is played with the target, not a target itself (FAQ, "Spells with Multiple Targets"): it is any location but the unit's own, base meaning its owner's. An effect move doesn't exhaust (§144.2 is the Standard Move's cost) and goes anywhere (§451.1; rulings "Sivir, Mercenary's double conquest" and "Charm on a unit in base"); arriving applies Contested (§190.3.a.1), so the mover attacks. "and ready it" happens even when the move is negated (FAQ, Ride the Wind). "A battlefield" in "friendly units at a battlefield" is a location class (§355.5.a), not one battlefield. Charm, Flash, Ride the Wind, Emperor's Divide and The Syren run. Not done: move conditions ("that moved this turn", Siren's Song), "to that battlefield" chains (Moonfall, Resonating Strike), "when I move" triggers, "can't move" statics (Vilemaw's Lair, Gravity Field costs). **Then (2 Dec) "you may" and the additional cost:** a sentence or trigger body "You may <clauses>" or "You may pay [eN] to <clauses>" (§383.3.a) is decided as it resolves (`optional` ask; targets were chosen when it triggered, §355.5.b); the first effect carries `optional`/`payE`, the rest of "..., then ..." is `chained` and goes with it; a payment the side can't make (runes only, no Adds mid-resolution) isn't asked. "You may pay [eN]/{D} as an additional cost to play me." with "When you play me, if you paid the additional cost, ..." (§363.2): a second way to play (`:extra`), and the trigger, an intervening if, never goes on the chain unpaid; one symbol in the card's own domain only. Clockwork Keeper runs. Not done: "If you do" as its own sentence (Jayce), Gust Monk (banish from a trash), "you and each opponent may", attack/conquer/"or" triggers (Kennen, Concert Poster, Treasure Hoard: the "may" is read, the trigger is the blocker). **Then (2 Dec) Deathknell and own-event triggers:** "[Deathknell][>] <effect>" on a unit (§808): `kill()` puts it on the pending list before the card reaches the trash, from where it died (§808.1.d.2–3), so a kill and lethal damage both trigger it, a bounce doesn't (§383.2.c.3.a). "When I attack|conquer|hold, <effect>" and "When you play me or I attack, <effect>" (`plan.on`): `ownEvent` in `turn.mjs` queues each such unit of the side at the battlefield when combat begins (attack), when `score` conquers (also when the Final Point rule turns the point into a draw, §471.1) or holds. A showdown, a combat and the main phase's start now run the chain after they close, so these triggers resolve before the next choice. Not done: gear Deathknell (Sprite Fountain's "Repeat"), "when I die in combat", "When you conquer here" (gear, battlefields: Concert Poster, Treasure Hoard), "when I move", replacement effects on dying (§383.2.c.3.a). "Enemy units" with no "all" reads as all of them (Thousand-Tailed Watcher). **Then (2 Dec) dies-watchers:** "When another [non-Recruit] unit you control dies, <effect>" (`plan.watch`; Viktor, Leader): `kill()` queues it for each friendly unit still on the board, but not one that has lethal damage too, since it dies in the same cleanup (§383.2.c.2). Not done: other watchers ("another friendly unit" with "me" as the target, gear that dies: Spectral Centaur, Battlefield Armorer). **Then (2 Dec) Deploy and "When you conquer here":** [Deploy] on gear (§830): played to any battlefield and only to one (`gear.at`), "When an opponent holds here, kill this" is a trigger on the chain (`killThis`), and it is never recalled (the engine plays no other gear to a battlefield). "When you play this or when you conquer here, <effect>" on gear and "When you conquer here, <effect>" on a battlefield (`readBattlefield`; its controller is the side that conquered) queue in `ownEvent`. Concert Poster and Treasure Hoard run (Viktor #3 5 of 23). Not done: gear Equip/Quick-Draw, Dockside Lock-Up (banish a unit here), The Good Stuff (discard then draw), moving Deploy gear (§830.1.b.2). **Then (2 Dec) edicts:** "Each player kills one of their units|gear" (`edict`; Cull the Weak, Acceptable Losses): each side chooses as it resolves, the controller first, a side with none skips; not a target. **Then (2 Dec) Equipment:** `[Equip] <cost>` (§818: an untagged activated ability, so main phase only, the unit a target) and `[Quick-Draw]` (§819: Reaction, attaches on play by its own trigger). An attached gear has `g.on` (unit id); its Might Bonus `mb` and the keywords in its effect text `xb` (Shield, Tank, Assault, Deflect, Ganking, Backline only; other text makes the card unrunnable) are lasting mods on the unit tagged with the gear's id (`attach`/`detachGear` in `units.mjs`). Attached, its printed text is inactive (no Equip, §718.2). A unit that leaves drops its gear where it stood and a cleanup recalls it from a battlefield (§459.1, Deploy excepted); gear that dies takes its bonus off. **Then (3 Dec) dig:** "look at the top N cards of your Main Deck. You may reveal <a gear | a unit or gear within Energy and Power> from among them and draw it. Recycle the rest." reads as one effect (`readDig`); the pick is asked as it resolves (§383.3.a.3), the rest go to the bottom in a random order (§417.5); on hold too (Ornn, Blacksmith). **Then (3 Dec) discard and move:** "discard N" (the owner picks from hand, as it resolves), "When I move" (Standard Move and effect moves, `onMoved`), gear "When you hold here" with "return this to its owner's hand". **Then (3 Dec) reveal:** "When I <attack|conquer|hold|move>, reveal the top card of your Main Deck. If it's a <type>, draw it. Otherwise, recycle it." (Apprentice Smith); "When I defend" / "When you defend here" now trigger when a combat begins (Ravenbloom Conservatory reads). **Then (3 Dec) "Choose a unit.":** a sentence "Choose a <unit phrase>" is a target chosen as the spell is played (`op: choose`, one slot); "it"/"them" in later sentences refer to the last slot chosen (`REF` in `read.mjs`, no new slot); "its controller draws N" uses it. "without [Kw]" is a target filter. A granted [Temporary] now dies at the Beginning Phase (was printed text only). Not done: Equip costs reduced by Might (Hextech Gauntlets), multi-domain Equip costs, Weaponmaster, equipment with other effect text. **Next in this slice, by count:** Weaponmaster 20, Hunt 15, Vision 12, Disarm 12; then attack/defend/conquer/hold triggers, activated abilities (incl. Add),
   Deathknell, Equip and gear, tokens, Legion; "you may" as a trigger's first words (§383.3.a, decided at finalization).
3. **Statics and the rest:** auras, cost reducers, legends, real cost symbols, conditions and modes, then the startup gate
   (a game refuses to start on a card with an op it can't run) over every list in the pool.

Run phase 2 on Opus (`/model opus`): the priority and focus ordering is where a quiet mistake would rebuild the old
model's blind spot. Phase 3 is repetitive and well tested, so the default `opusplan` is enough. Phase 4's player design
(the heuristic's hold-up and reaction policy, the agent harness and prompt) also goes on Opus: a heuristic that never holds
runes would rebuild the old model's bias. Its wiring, tests and repeat runs go back to `opusplan`. Phase 4 is system work
for every legend; only the playbook is per legend, and card coverage stays on Viktor #1, Diana #1 and Ornn #1 until phase 5.

## The target (decided 2 Dec): work the cards phase 5 needs, in the order it needs them

The pool-wide counts ("Hunt 15, Vision 12") are not the worklist: Viktor, Diana and Ornn's top 3 lists each (frozen: legal lists
to 30 Nov, `engine/target-lists.json`) need about 100 specific cards, and the next keywords by pool count (Weaponmaster, Hunt,
Vision, Disarm) are in none of them. `node engine/target.mjs` prints how many cards of each list run, then what blocks the rest by
mechanic (legends and battlefields included); `-v` names each card. **That output is the worklist**; `coverage.mjs` is the pool view.
Order of building: activated abilities and [Add] (all three legends; done 2 Dec: Diana's and Ornn's legends run, Viktor's waits on tokens), tokens (Viktor; done 2 Dec: Herald and Vanguard Armory run), moves (Diana), "you may" and linked
instructions, Deathknell and more triggers, gear (Equip, Quick-Draw, Deploy; Ornn), Repeat/Predict/conditional counters, then the
one-off cards as `engine/cards/<name>.mjs` handlers (a whole card or nothing, each with its own test). When one Viktor list and one
Diana list run, play 50 random games between them to catch engine faults (not a verdict).

**The gate (done 2 Dec):** `newGame` throws, naming the cards, when either list has a card `unrunnableIn` (`state.mjs`) lists:
the legend and battlefields are cards too: a legend is read like a permanent (its abilities); a battlefield with text has no plan yet. `{ allowPartial: true }` lets a test through.
Real lists are refused until their cards run, so a game can never be played as a different deck.

## Phase 4: players

**The heuristic (done 3 Dec), `engine/players/heuristic.mjs`.** It sees only `viewFor` and the offered ids, like any player. The view
now carries card codes (hand, units, gear, chain, legend, own champion) and who attacks in a combat, all public or its own. It
rebuilds a small board from the view and plays each option on a copy. A spell's or a trigger's effects come from the card's own
`planOf` plan, so it reads cards exactly as the engine runs them. It scores the result: unit value (Might, plus combat keywords),
points, control, cards in hand, and how a showdown or combat open at a battlefield would end (§467.2.c assignment, §468 recall
and control). The weights are tuning, not data (`W`).
- **Holding up:** on its own turn, a play that would leave fewer ready runes than its best reactive card's Energy costs that card's
  expected value (`holdUse`). On the opponent's turn the same evaluator decides counters, combat tricks, Quick-Draw gear and Ambush,
  and a play must beat passing by `react`.
- **Moves:** an attack goes in when the units kill every defender with one left standing, plus a margin when the defender has runes
  up and cards. An empty battlefield gets the smallest unit. A held battlefield is defended up to what the opponent has in base.
  While the opponent holds a battlefield, spare units wait in base (attacks come from base, §144.4), and surplus defenders go back.
- Not modelled: gear other than Equipment's Might, "this turn" effects outside a showdown (a flat `generic` value), the opponent's
  likely hand, and two-turn plans beyond staging. Temporary effects used before an attack on its own turn are undervalued.
- Tests: `engine/players/heuristic.test.mjs` (each rule, plus 40 games against random: it must win 36 or more). Games between the
  phase 5 lists: `node engine/play.mjs` (below). 3 Dec, 20 games a pairing, heuristic against heuristic: Viktor 12–8 Diana,
  Viktor 15–5 Ornn, Diana 12–8 Ornn. Against random it won 116 of 120. No crash and no bad answer in any of them. That isn't a
  verdict: phase 5 is agents.

**The agent (done 3 Dec), `engine/players/agent.mjs`.** `claude -p` on the subscription (Pro, OAuth), never the API: it
refuses to start if `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, Bedrock, Vertex or Foundry is set, and strips them from the
child's environment. Each call runs Haiku in an empty scratch folder with `--tools ""`, `--setting-sources ""`, `--strict-mcp-config`
and `--no-session-persistence`, so no CLAUDE.md, hook or MCP server loads, plus a `--max-budget-usd` per call. The system prompt is
a rules summary plus the legend's playbook (`engine/playbooks/<legend>.md`; Viktor, Diana and Ornn only), the same every call. The
user message is the view as text and the numbered options, and the answer is `{choice, why}` (`--json-schema`). Only `main`,
`showdown`, `chain`, `trigger-target` and the mulligan, with 2 or more options, go to Claude; the rest go to the heuristic. So do
calls past `maxCalls` (120) or `maxUsd`, a timeout, and an unreadable answer, all counted in `player.meter`.
Tests: `engine/players/agent.test.mjs` with a stand-in `claude` (no real calls).
- **First game (3 Dec):** agent Viktor against heuristic Diana, `node engine/play.mjs --pair Viktor-Diana --a agent --why`. Viktor won
  8–3 in 11 turns: 44 calls (21 main, 11 chain, 8 showdown, 3 trigger-target, 1 mulligan) and no fallbacks. 4.3 minutes in calls
  (about 6 s each); tokens: cache read 74k, cache write 77k, output 40k (the output is most of it, about 900 a call). Estimated
  $0.036 (the API-equivalent figure the CLI reports; a subscription isn't billed per call). The reasons read as sensible play
  (hiding removal at a held battlefield, Stupefy then Bellows Breath to clear a defender), with two odd picks: Hidden Blade on
  its own Bird, and Kennen's stun on its own Recruit.
- **Phase 5, first pairing (3 Dec): agent Viktor 10, agent Diana 0**; details and full logs in `notes/phase5-2026-12-03/`. Planned: 10 games each of agent Viktor against agent Diana and agent Ornn, so about 40 agents' games' worth of
  calls (both sides are agents).
  Both pairings are run (5 Dec, Haiku both sides): Viktor 8-2 against Diana (fails the bar), 6-4 against Ornn (meets it); `notes/phase5-2026-12-03/issues.md` has the audits.
  Diana on Sonnet (`--model-b sonnet`, 5 Dec): Viktor 6-4, so the bar is met in both pairings; the Haiku agent was likely part of why Viktor won 8 of 10. Still open: 6 of 10 is at the
  threshold and above real play's 50%, and the Ornn pass is with a Haiku Ornn that rarely reacts.

## Limits so far (so the next slice knows where to start)

- A spell is played only when `engine/read.mjs` reads every sentence of it. Gear targets, "choose X, then …it…", two-target
  effects (Challenge), modes, conditions ("if it dies", "if you do"), Move, tokens, [Repeat], [Flow], [Temporary] and look-at-the-deck
  effects are slices 2–3. Costs: power is paid in the first domain; a two-domain card's symbols aren't read yet (slice 3).
- Hidden is done (see slice 2); not read: "played from facedown" conditions, Show Off, hidden gear.
- `data/errata.json` can lose the brackets on a keyword: Disintegrate's errata text reads "Action (…)" with no `[Action]`, so
  `timing()` finds no timing for it. One card today, and the strict reader refuses it anyway ("If this kills it, do this: …").
- Statics are not read: cost reducers, "can't be chosen", damage prevention, [Deflect], untargetable. A spell can target a unit
  its text should protect until slice 3.
- A player whose only option is a pass isn't asked (`ask`); it counts as their pass.
- A target is matched by its unit id. A unit that bounces gets a new id with its new card (§359.3.e.4), so an old target goes
  stale, as it should; nothing returns a unit from the trash yet.
- Triggered abilities beyond "when you play me/this" (a chain they open keeps focus, §346.1), legend triggers and statics, Gold,
  [Quick-Draw] and granted timing (Kai'Sa, Jarvan) are still to come. Activated abilities and Add are done (slice 2).
- The Temporary check reads the printed keyword only (a token's [Temporary] is part of its card text, so it counts).

## Run

`node engine/engine.test.mjs` and `node engine/players/heuristic.test.mjs` (both in `scripts/check.mjs`, section "The engine"); `node engine/coverage.mjs [Spell|Unit|Gear|Legend] [-v]`;
`node engine/play.mjs [--a heuristic|random] [--b …] [--games N] [--pair Viktor-Diana] [--log]` (games between the phase 5 lists).
