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
| 2 | chain, priority, showdowns, combat (§330–348, §461–468): reactions on the opponent's turn and holding runes become real choices | slices 1–2 done 2 Dec; slice 3 (the chain) next |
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
   This slice is what makes holding runes on the opponent's turn a real choice.

Run phase 2 on Opus (`/model opus`): the priority and focus ordering is where a quiet mistake would rebuild the old
model's blind spot. Phases 3 and 4 are repetitive and well tested, so the default `opusplan` is enough.

## Limits so far (so the next slice knows where to start)

- Showdown plays are permanents only: card-level [Action]/[Reaction] and [Ambush]. Spells and activated abilities wait for the
  chain (slice 3); [Quick-Draw] and granted timing (Kai'Sa, Jarvan) for phase 3.
- Only units and gear are played; spells, legend abilities, Hidden, Accelerate and Gold come with phases 2 and 3.
- Power is paid in the card's first domain (or any, for a domainless card); a two-domain card's symbols aren't read yet.
  Phase 3 reads the real cost symbols.
- The Temporary check reads the printed keyword only (tokens come with phase 3).
- Might is printed Might plus printed [Assault]/[Shield]; buffs, granted keywords, "I don't deal combat damage", damage
  prevention and combat triggers are phase 3. Recall-on-a-standing-defender is tested with 0-Might units, the only way it
  happens without effects.

## Run

`node engine/engine.test.mjs` (also in `scripts/check.mjs`, section "The engine").
