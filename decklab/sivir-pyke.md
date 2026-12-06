# Sivir Is Trying Her Best (Pyke): the 5 Dec fix

Jay, 5 Dec: "I just want you to actually fix it. Think harder." Goal: 3-0, or 2-1 consistently, at Sip & Play's Nexus Night (next: Tue 8 Dec, Bo3).
In the app as a new deck, **Sivir Is Trying Her Best (Pyke)** (id dshh40ld2a); the old list stays as the benchmark. Backup: `backups/state-pre-sivir-pyke-2026-12-05.json`.

## Anchor and evidence
- Sivir has 9 post-ban lists and no good finish, so card evidence comes from her colours' winners. **Evelynn (Agony's Embrace) is Body/Chaos like Sivir** and the most played legend post-ban; her lists won Riftbound Showdown Manila (1st and 2nd of 513, 30 Nov) and placed 3rd of 406 at Bologna (28 Nov).
- **Rejected: porting the Manila winner to Sivir** (`decklab/sivir-manila.deck.txt`, 18 card changes from Trying Her Best). Same deals in the model: units by turn 5 6.3 → 4.9, extra cards drawn 4.5 → 3.6, Sivir switched on (2+ Power, turns 4-8) 36% → 25%, Gold 4.1 → 3.1; against Evelynn 77% → 50% (margin −2.13, −3.23 to −1.04). That list's engine is Evelynn's legend (a draw for each face-down play), which Sivir doesn't have.
- So: keep Jay's engine, import only the winners' cards that don't lean on Evelynn's legend.

## Search (old model, `rift search`, paired games; a ranking inside the model, r about 0.3 against good finishes)
Single swaps, field (`decklab/sivir-winners-cands.json`, 240 games): nothing clears noise; best Nidalee → Gutter Guardian +0.40, Nidalee → Pyke +0.33, Dread → Ember Monk +0.32, Rebuke → Pyke +0.28; **Tideturner → Hold 'Em out early (−1.77)**, Rebuke → The Good Stuff out.
Packages (`decklab/sivir-winners-packages.json`): every one of the six leaned positive in all three runs.

| package | field (480 games) | Evelynn (240) | Vex (240) |
|---|---|---|---|
| **P5: −3 Nidalee +3 Pyke, −2 Tideturner +2 Gutter Guardian, −1 Dread +1 Ember Monk** | **+0.42 (−0.06 to +0.90)** | +0.33 (−0.42 to +1.07) | +0.56 (−0.15 to +1.27) |
| P6: −3 Nidalee +2 Gutter Guardian +1 Pyke, −1 Dread +1 Ember Monk | +0.33 (−0.14 to +0.79) | +0.39 (−0.30 to +1.09) | +0.56 (−0.21 to +1.33) |
| P1-P4 | +0.17 to +0.31 | −0.26 to +0.20 | +0.44 to +0.64 |

P5's mechanisms against Evelynn hold: units by turn 5 6.3 → 6.2, extra cards 4.5 → 4.5, Sivir on 36% → 32%, Gold 4.09 → 3.75 (slightly down: Pyke's Gold needs an enemy death at his battlefield).

## The changes (6, within the tuning budget)
| role | out | in | reason |
|---|---|---|---|
| 3-drop body | Nidalee, Cat Form ×3 | Pyke, Returned ×3 | Pyke is in 93% of Evelynn lists, lift +0.17 (−0.09 to +0.42); Nidalee 18%, +0.00. Hidden (hides at A), Backline, a Gold when an enemy dies at his battlefield: Gold is Rainbow Power for Sivir |
| Hidden 2-3 drop | Tideturner ×2 | Gutter Guardian ×2 | 85% of Evelynn lists, +0.18 (−0.13 to +0.49); Tideturner under 15%. Shows off a Hidden card to add a Power of any domain |
| combat / kill zone | Existential Dread | Ember Monk (2nd) | 2nd Monk for the kill zone; Dread to the sideboard for Rengar and Yi |
| sideboard | Ravenbloom Prefect | Existential Dread | Prefect's target (Ziggs) doesn't come to Sip & Play |

Confidence: moderate-low. The sign is the same in 18 of 18 package runs and the real data agrees, but no single interval clears 0. What would reverse it: Pyke and Gutter Guardian sitting dead in hand early (both 3E), or real games showing the trap closes less often without Tideturner's swap. Watch: log each game's turn-3 board and whether Sivir was switched on the closing turn.

## 6 Dec: Gutter Guardian back out (Jay: "does it make sense to stack energy adding + gold adding when we can already do that?")
He was right: with the 5 Dec package the deck made less Gold (4.09 → 3.75) and switched Sivir on less (36% → 32%), so the resource cards added nothing usable; Sivir needs 2 Power in one turn, which Innovator and the legend already reach. Gutter Guardian's slot, same deals, 480 games each (`decklab/sivir-gg-slot.json`):

| candidate | field | Evelynn | Vex | Master Yi | Kai'Sa |
|---|---|---|---|---|---|
| **−2 Gutter Guardian +2 Tideturner** | −0.03 (−0.45 to +0.39) | +0.04 | +0.06 | **+0.14** (−0.27 to +0.54) | **+0.16** (−0.30 to +0.62) |
| −1 Gutter Guardian −1 Innovator +2 Tideturner | −0.23 | +0.12 | +0.20 | +0.03 | +0.03 |
| −2 Gutter Guardian +1 Dread +1 Tideturner | −0.22 | −0.19 | −0.22 | −0.20 | −0.10 |
| −2 Gutter Guardian +2 Kinkou Initiate | −0.19 | −0.24 | −0.40 (out: shown worse) | −0.27 | +0.12 |

Applied: −2 Gutter Guardian +2 Tideturner (a tie or better everywhere; the cheaper Hidden 2-drop fits the trap). **The deck is now Trying Her Best with −3 Nidalee +3 Pyke and −1 Existential Dread +1 Ember Monk** (sideboard −Ravenbloom Prefect +Existential Dread). Backup: `backups/state-pre-sivir-pyke-tideturner-2026-12-06.json`.

## 6 Dec: one Nidalee back (Jay: "what if nidalee fits the trap idea more?")
His point holds on the rules: one face-down card per battlefield (§811.1.b), and the list had 7 Hidden cards (2 Stranger, 2 Tideturner, 3 Pyke) for A's one slot; Nidalee's Ambush (§822.1.b) lands on top of the face-down card and draws when she wins. Splits, 120 games each (`decklab/sivir-nidalee-split.json`; all within noise, the model does enforce one face-down per battlefield):

| split | field | Evelynn | Vex | Master Yi | Kai'Sa |
|---|---|---|---|---|---|
| **2 Pyke + 1 Nidalee** | +0.02 | +0.28 | −0.13 | −0.21 | +0.33 |
| 1 Pyke + 2 Nidalee | −0.14 | −0.02 | +0.21 | −0.46 | +0.17 |
| 3 Nidalee | −0.13 | −0.32 | +0.13 | −0.59 | +0.34 |

Applied 2 Pyke + 1 Nidalee on the card logic. **The deck vs the 5 Dec start: −2 Nidalee +2 Pyke, −1 Existential Dread +1 Ember Monk.** Backup: `backups/state-pre-sivir-pyke-nidalee-2026-12-06.json`. The app shows Nidalee owned 0 (the 3 Nov copies were a proxy / a pending trade).

## 6 Dec: full audit, pushed (Jay: "we dont HAVE TO play them hidden. really audit and push here")
Corrections to my first audit: Hidden is optional (any Hidden card plays from hand at its cost), so there's no "Hidden glut"; Power costs recycle runes, which the legend turns into Gold, so the Power load is engine, not a flaw (Jay's limit stays: don't over-spend early); and Switcheroo is not a cut: under **Kha'Zix** (Body/Chaos, 40 good finishes) it's **+0.39 (+0.19 to +0.59)**, the only lift in either pool that clears zero (Innovator +0.22, Gust +0.27; Pyke 0.00 there). Pool overlap: the deck shares a median 10 of its 19 non-champion card names with both Kha'Zix and Evelynn lists, so neither pool leads.

Eight swaps, 120 games each vs field and five locals (`decklab/sivir-audit-cands.json`): Rengar x2 -> Zed x2 out (shown worse vs field and Rengar); Rengar -> Zed (1), the Ember Monk swaps (Gust, Up from the Deep, Dread) and Boots -> Gust flat or negative; Nidalee -> Pyke a coin flip. **Rebuke -> Kinkou Initiate** led everywhere (+0.01 to +0.40), so it got 480 games (`decklab/sivir-kinkou.json`): **1 copy +0.06 field, −0.06 Vex, +0.02 Yi, −0.03 Evelynn; 2 copies no better**; extra cards drawn 5.0 -> 5.1. Noise. **No change.** The list is at a level the model can't separate further; Tuesday's logs decide the next change (watch: draw-starved turns, Rebuke's Vex answers, whether Pyke from hand pulls weight).

## 6 Dec: back to 3 Nidalee (Jay: "if we're between pyke and nidalee, i think i prefer nidalee")
Every Pyke/Nidalee result was within noise, so the pilot's preference decides. Deck renamed **Sivir Is Trying Her Best (8 Dec)**: the original list with −1 Existential Dread +1 Ember Monk (sideboard −Ravenbloom Prefect +Existential Dread). Backup: `backups/state-pre-sivir-nidalee3-2026-12-06.json`. The app shows Nidalee owned 0.
