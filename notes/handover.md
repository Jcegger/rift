# Deck brief: Sivir Is Trying Her Best (as of 3 November 2026; checked 21 November)

**21 Nov audit, read first.** (1) The 23 Nov bans gut the top three archetypes (Riven, Kai'Sa, Kennen; 43% of the
field runs a banned card); this list is untouched, but every matchup note below predates them. (2) From 28 Oct to 21
Nov the tools didn't see Switcheroo as an answer (Riot reworded it), so answer numbers from that window are low:
"an answer usable on their turn by t3" is 22% on the play and 26% on the draw, not 5% and 11%. (3) The sims now count Innovator's Gold. (4) Rengar can't
Ambush onto an emptied B (corrected below). (5) **Post-ban read: `decklab/sivir-postban.md`** (forecast, 21 Nov): hold the list; watch
Defy decks (10 of your spells are Defy-able) and gear decks rising; two candidates with triggers, decided after the
first post-ban weekend.

Where the work stands, for the next session. Read this first, then the games table and the last log entries at the
end of `decklab/sivir-ready.md`. The guide (`guides/sivir-one-army.md`) is current and is the full reference.

## Status

- **Not locked since 5 Dec** (Jay: "we want to try to fix it with the model"; was "locked for testing" from 1 Nov). Change the list only from game results, never from new theory.
- **Record so far: 1–1.**
  - W vs Pyke, Bloodharbor Ripper (went first; Sigil vs Void Gate; held both battlefields, 5 → 7, they conceded turn 13).
  - L 7–8 vs Lillia, Bashful Bloom (Jay went for both battlefields with Rengar + Boots: "too aggressive with resources").
  - Logged in the app's journal (`scripts/rift journal "Trying Her Best"`) and in the worksheet's games table.
- **Jay's goal:** 2-1 at Nexus Night (Sip & Play), playing Sivir and doing something interesting.
- **Nidalee, Cat Form ×3** arrives Tue 3 Nov from someone at Sip & Play; proxied until then. Everything else is owned.

## The deck

In the app as **`Sivir Is Trying Her Best`** (Battle Mistress, Body/Chaos). Read it live with
`scripts/rift export "Trying Her Best"`; Jay edits in the app between sessions, so never trust a cached copy.

- **Units (23):** Sivir (Champion Zone) · Irresistible Faefolk ×3 · Evelynn, Entrancing · Bedeviling Stranger ×2 ·
  Tideturner ×2 · Reckless Innovator ×3 · Ezreal, Prodigy ×3 · Nidalee, Cat Form ×3 · Ember Monk · Vex, Apathetic ×2 ·
  Rengar, Trophy Hunter ×2
- **Spells (15):** Punch First ×3 · Switcheroo ×3 · Gust ×2 · Rebuke ×2 · Star-Crossed ×2 · Rampage ×2 ·
  Existential Dread
- **Frozen 27 Nov 2026 for testing** (−3 Ride the Wind: +2 Switcheroo, +1 Ezreal). Change only when a logged game trips a
  watch item: Charm on a base unit (Yi, Irelia, Lillia); no readier when a double conquest was there; Kai'Sa killing
  Sivir before she swings (then try Hallowed Tomb for Recital); Ezreal's discard costing a trap card. 5–10 logged games
  before the next change; post-ban `rift lifts` after the 29–30 Nov weekend is the next real-data check. Same weekend:
  re-run `rift meta <legend> --since 2026-11-23` for the 12 legends in `guides/sivir-one-army-matchups.md` (written 28 Nov
  from 29 Oct–28 Nov lists) and update the percentages there and in the guide's §9 note.
- **Gear (2):** Boots of Swiftness (+2 Might and **Ganking**) · Edge of Night
- **Runes:** 6 Body / 6 Chaos (checked after every change; colour misses t3 about 6% / 3%).
- **Battlefields (picked before the seat is known):** game 1 **Sigil of the Storm** · after a loss (Jay picks the seat,
  goes first) **Amateur Recital** · after a win (they pick, usually first) **Forbidding Waste**.
- **Sideboard (10):** Ruin Runner ×2 · Graves ×2 · Ravenbloom Prefect (Jay: must stay) · Acceptable Losses ·
  An Offer You Can't Refuse · Sabotage · Unyielding Spirit ×2.
- **Old decks:** v1 "Sivir is trying her best" was deleted from the app 1 Nov. Its guide (`guides/sivir-trying-her-best.md`),
  `guides/sivir-v2.md` and `guides/sivir-two-fights.md` were deleted 28 Nov (Jay); they're in git history.

## The plan: A is a trap

Hold one battlefield (A) with two units and a face-down card, make attacking it a mistake, pull their units into it,
and close by walking into the battlefield they left empty (B). A hold at 7 wins on its own. **One hold is enough:**
going for both battlefields is right only when the terminal scan says it wins that turn (game 2's lesson).

- **Closing turn (start on 6 holding A):** the hold makes 7 → Faefolk walks into A and pulls B's defender in (it
  attacks; they have focus first) → a face-down Stranger bounces it or Existential Dread stuns it → Sivir with
  Accelerate walks into the empty B → 8. Backups: a holder wearing Boots walks A → B (Ganking; their Vex only stuns
  units played that turn). **Not Rengar** (corrected 21 Nov): his Ambush reaches a battlefield
  with your units or with enemy units, and the emptied B has neither, so he can only come down at base, exhausted
  (§355.2.a, §822.1.b, §822.1.d, §822.3). He's a B option only while their unit is still there.
- **Recital (after a loss):** every hold sends their lone B defender home; walk in and conquer: two points a turn.
- **The kill zone (Jay):** on your turn, Ember Monk into A, Faefolk pulls their unit (best: their Vex) into A, flip a
  face-down card (Monk +2), it dies, the kill readies the legend for a Gold.
- **Star-Crossed rebuy (Jay):** return your own Ezreal (draw 2 again), Innovator or Faefolk with their unit.
- **By archetype (guide §9, agreed 3 Nov):** default slow, one hold; **race Baron decks (before he lands) and Ramp.**
- **Never an Aurora deck; no Calm, no Kennen; cost and ownership are never arguments** (standing rules).

## What to watch (log per game)

**After Nexus Night, 3 Nov (2–1 in matches; games 5–4):** Jay's two takeaways: **don't spend too much Power early**, and
**Innovator is better as Gold early, draw later.** Over-committing has cost three games (Lillia, Evelynn, Draven game 2).
Jay is happy with the list. It is not locked since 5 Dec: he wants to try improving it through the model.

1. **Card draw (the big one):** any turn with no useful card, which turn, and whether Innovator survived.
2. **Units by turn 3,** after a proper mulligan (≤1 unit in the opening 4 → send back two spells).
3. **Power use:** the list prints 26 Power against the field's ~19 (20 cards cost Power, against ~15), and every
   hide costs one more. Power usually means a recycled rune, so less Energy next turn.
4. **Over-extending** past one hold.
5. The four failure types (couldn't reach 6 · couldn't open a battlefield · missed the second conquest · Sivir got
   answered), whether the trap fired, and whether Recital was claimed.

## Ready swaps, only if the logs call for them

- **Card draw or Power keeps biting:** done 27 Nov (Ezreal #3 took the last Ride the Wind). Next in line: Kinkou
  Initiate or The Good Stuff for an Existential Dread, through `rift search --hold-up 1` first.
- **Power still tight after that:** one Rebuke (it won Ekko game 1 on 3 Nov, so the bar to cut it is higher now), but it's the answer to their Vex (local Vex and Diana run her), so
  last.
- **Dead: Star Spring is banned from 23 Nov 2026** (in the ban list with Emperor's Dais). Kept for the record.
  Was parked (3 Nov; the Faefolk research). *"The first time a player plays a non-token unit here each turn, they may
  move another unit they control here to its base."* Faefolk walks in and pulls, an Ambush Nidalee or Rengar lands there, and
  Faefolk goes home, safe, to pull again next turn: the opener players call the most toxic in the game. The pieces are in
  the deck (Nidalee ×3, Rengar ×2). Against it: it costs a battlefield slot, and it serves whoever plays a unit there, Rengar
  (10+ Ambush) above all. Test only if results call for a battlefield change.
- **Faefolk's other uses** are in the guide's Faefolk entry: the early tempo play, Forbidding Waste, the hidden pull
  (face-down Tideturner swaps a base Faefolk into A), reuse.
- **Parked ideas Jay liked:** Evelynn, In Control (a point per hold with a face-down card at A, as a bonus, not the
  plan); Bandle Tree as a battlefield if the one face-down slot at A keeps clogging.
- **Considered and rejected (don't re-propose without evidence):** Hard Bargain main (narrow), Baron Nashor (no way
  to pay 10E; its Pit gates our own 8th-point conquest), Rampage up / Switcheroo down, Teemo, Yone, Yasuo, Fizz and
  Staunch back, Tideturner ×3 over Stranger, a 9-card one-camp rebuild (overreach: change only what feedback names).

## Open items

1. **Judge question before an event:** does a Baron Pit gate the 8th-point conquest (the repo's own reading)? (The
   Stranger question is settled, 3 Nov: face down it bounces only at its own battlefield, §811.1.d.3. From hand it
   reaches any battlefield, but at main-phase speed.)
2. **Card data drops equipment keywords:** `data/cards.json` misses a keyword printed in the bonus strip (Boots of
   Swiftness' Ganking, confirmed from the card image; Edge of Night's strip is flavour only). Fix the builder
   (`scripts/build-*.mjs`), never the JSON, and re-check the other 40 equipment.
3. Older ideas, untouched: Whirlwind against Baron (rules check first: its text doesn't say "choose"); Challenge vs
   Rampage; "sea monkey / empowered guy" (a card Jay named; unknown, ask).

## How to change the deck (it's a live app)

The write itself (bench, back up, merge, write back, confirm) is the `deck-write` skill. Then update, in the same go: the guide
(§1 list, §6 card entries, §8/§9 tables), `guides/sivir-one-army-sheet.md`, `guides/sivir-build-sheet.md` (regenerate
from the live deck and verify it matches), `node scripts/build-guides.mjs`, `scripts/build-journal`, `scripts/check.mjs`,
commit and push, then `rmsync push`. Log every change in `decklab/sivir-ready.md`.

**Game log:** the app's journal entry is `{id, at, deck, opp, res}` in the row's `journal` (the app's own format), plus a
row in the worksheet's games table.

## Corrections to remember (each was said wrong at least once)

- **"When enemy units die, ready me" is the legend's (Battle Mistress) text, not Sivir's.** A kill readies the legend
  for a Gold; it never readies Sivir.
- **Kai'Sa kills a 6-Might Sivir with two cards:** Smoke Screen (−4, 97%) then Hextech Ray (3). Close with Unyielding
  Spirit in hand.
- **Rengar's Thrill of the Hunt (94%) replays a pulled unit into the emptied B and conquers it** on your turn.
- **The pull starts a fight at once, and they have focus first** (§323.12, §466.2.c.1.a). A surviving defender sends
  their unit to *their* base (§468.1.a.2), so B stays empty either way.
- **Vex, Apathetic stuns any unit the opponent plays while she's at a battlefield**, anywhere.
- **Ride the Wind is an Action, so it plays in their showdowns too:** it belongs in both camps (it reinforces A and
  can make Stranger's count of 4). It can't answer a spell on the chain (that takes a Reaction).
- **Battlefields are placed before turn order;** the previous game's loser picks the seat after seeing both.
- **Baron Nashor can't be chosen:** nothing in the deck pulls, bounces or kills him. Win by holding at 7.
- **A card played from face down ignores its whole cost** (§811.1.b). Hiding it costs one Power of any colour (Gold
  pays it).
- **A face-down Stranger bounces only at its own battlefield** (§811.1.d.3; the unit it returns is a target). From hand
  it can choose any battlefield, at main-phase speed, and in base it doesn't count toward the 4.
- **Existential Dread is Defy-able** (1E 1P). Defy counters ≤4 Energy and ≤1 Power.
- **Ezreal's discount on Sivir:** take the Energy, not the rune, or her 2 Power isn't spent (§445.1.b).
- **The test bench is blind to** pulls, bounces, face-down swaps, Ember Monk's trigger, Boots' Ganking, battlefields
  and gear draw. Read it for shape, not verdicts.
- **Hold-trigger battlefields serve whoever holds them:** fine for this deck now that it holds, risky in a blind pick.

## Where things are

- `guides/sivir-one-army.md`: the full guide ("Sivir Is Trying Her Best — The Trap"); its §9 table feeds the matchup card.
- `guides/sivir-one-army-sheet.md`: the table sheet. `guides/sivir-build-sheet.md`: the sleeving checklist (tablet: `update`).
- On the reMarkable: `/riftbound/table` (sheet, matchup card, build sheet), `/riftbound/reading` (guide).
- `decklab/sivir-ready.md`: the worksheet: every change with its reasoning, the bench numbers, and the games table.
- `decklab/sivir-matchups.md`: card reads for every S-to-B legend (older lists; use the reads, not the verdicts).
