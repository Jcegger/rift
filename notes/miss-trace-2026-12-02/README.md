# Miss trace, 2 Dec: why the model's top and bottom are wrong

**Question.** Against RiftLite (since 23 Nov, legal lists) the model puts Viktor at 80% (real 52%), Mordekaiser 69% (42%),
Volibear 65% (29%); Diana 19% (51%), Ornn 23% (48%), Irelia 30% (56%). What mistake, if any, produces that?

All numbers are from the frozen 30 Nov inputs (`--until 2026-11-30 --legend-set docs/calibration-model.json`), which
replay calibrate's own games exactly. Current column: `docs/calibration-model-step1.json`. How the freezing works and the
step 1/2 numbers: `docs/model-calibration.md` "2 Dec".

## Scripts (run from anywhere: `node notes/miss-trace-2026-12-02/<name>.mjs …`)

| Script | What it prints |
|---|---|
| `summary.mjs <legend>…` | calibrate's games as that legend (228): win %, holds / conquers / stops per game, results by opponent |
| `games.mjs <legend> <foe> [n] [--list] [--full]` | the legend's list and whole traced games against one foe (`-` for no game) |
| `discards.mjs <legend> [n]` | what the legend discards, from the solver's "discard X" lines |
| `curve.mjs <legend> [n]` | per own turn: units on board, score, cards played, hand size |
| `lists.mjs <legend> [k]` | win % of the top k lists against the same field |

## Ruled out

- **Main 4** (`--no-defend-all`): largest move 2.9 points; r and mean error unchanged.
- **The defender's legend Energy** (Diana's Scorn of the Moon in our showdowns): a real misread, fixed in 09394bd; moves
  6 of 20 legends by 0.9 points or less.
- **Discard choice** (the solver is indifferent: cards in hand are worth 0 in `valueOf`, `lib/turn.mjs` ~2139):
  Diana discards 38 cards in 40 games (about 1 a game), spread over her list; not her best cards. Not the cause.
- **List choice:** top 5 lists against the same field: Viktor 82, 82, 73, 72, 73%; Diana 18, 29, 39, 39, 35%. The
  extremes hold for every list. But the list picked moves a legend by 10–20 points: Diana's best-placed list (11-28,
  placed 1st) is her worst in the model, and calibrate uses `topLists(by[L], 1)`.

## What the traces show (not yet a cause)

- **Viktor is ahead from turn 1.** Own-turn averages over 40 games: 1.2 / 2.6 / 3.3 / 4.1 units on turns 1 to 4, score
  1.7–0.5 after his second turn, 6.1–2.9 after his fifth. His legend makes a 1-Might Recruit each turn
  (`{e1}, exhaust: play a Recruit`), and the top lists run Sprite Fountain ×3 (a ready 3-Might [Temporary] Sprite).
- **Diana, Ornn and Volibear build slowly**: about 1.6–1.7 units on turn 2 (Volibear 1.0), and lose units from turn 5
  (Diana 2.1 → 1.0 by turn 7). Diana defends 0.25 times a game (Viktor 1.95); her opponents hold 3.4 times a game.
- **Sprite Fountain is read as printed** (ready 3-Might token to base, [Temporary], Deathknell repeats the play effect),
  and a token played ready can move and conquer the same turn. That's plausible under the text, and not checked against
  the rules.

## Next

1. Read Viktor's first three turns token by token against the rules: does the Recruit ability get paid each turn, and
   does anything let a ready token conquer on turn 1 that real play wouldn't? Same for Mordekaiser and Volibear.
2. Compare a real game: RiftLite matches are in `data/matches.json`; look for Viktor's real turn-by-turn pace
   (points by turn 4) against the model's 4.8–1.9.
3. For the reactive side (Diana, Ornn, Irelia), the open question from 25 Nov still stands: the model never holds
   runes (`notes/miss-trace-2026-11-25.md`), and `--hold-up` alone made things worse. Try it with the defender-side
   gaps in `HANDOVER.md` fixed first.
4. Pick lists less noisily: compare each legend's top 3 lists as a mean, not the single best-placed one.
