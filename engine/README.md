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
| 3 | card effects: an executor over `compile()`; a game refuses to start when a card in either list has an op it can't run | |
| 4 | players: heuristic and a `claude -p` agent (capped), with a shared playbook per legend | |
| 5 | the deciding test: agent Viktor against Diana and Ornn, 10 games each | |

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

Run phase 2 on Opus (`/model opus`): the priority and focus ordering is where a quiet mistake would rebuild the old
model's blind spot. Phases 3 and 4 are repetitive and well tested, so the default `opusplan` is enough.

## Limits so far (so the next slice knows where to start)

- Spells are played only when they carry a synthetic `fx` (`engine/effects.mjs`); phase 3 replaces `fxOf` with an executor
  over `compile()`, and then every catalog spell is offered. Activated abilities (including Add abilities, which resolve at
  once, §337.2, and may be used while paying, §357.1.a), triggered abilities (a chain they open keeps focus, §346.1), legend
  abilities, Hidden, Accelerate, Gold, [Quick-Draw] and granted timing (Kai'Sa, Jarvan) are phase 3.
- A player whose only option is a pass isn't asked (`ask`); it counts as their pass.
- A target is matched by its unit id. A unit that leaves the board and comes back would keep its id, though by §359.3.e.4 it's
  a new object; nothing returns a unit from a non-board zone before phase 3, which must give it a fresh id.
- Power is paid in the card's first domain (or any, for a domainless card); a two-domain card's symbols aren't read yet.
  Phase 3 reads the real cost symbols.
- The Temporary check reads the printed keyword only (tokens come with phase 3).
- Might is printed Might plus printed [Assault]/[Shield]; buffs, granted keywords, "I don't deal combat damage", damage
  prevention and combat triggers are phase 3. Recall-on-a-standing-defender is tested with 0-Might units, the only way it
  happens without effects.

## Run

`node engine/engine.test.mjs` (also in `scripts/check.mjs`, section "The engine").
