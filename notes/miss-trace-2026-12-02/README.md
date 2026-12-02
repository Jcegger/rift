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

## Viktor's first turns, read against the rules (2 Dec, game 27 vs Diana; no misread found)

- **The Recruit is paid.** Herald of the Arcane's `[e1], {T}` goes through `pay` in `lib/turn.mjs` like any ability. The
  trace's `runes` is the board *after* recycling, so it looked like a free Recruit. T2: 3 runes (the second player's extra
  rune, §487.7; `match.mjs` `turn === 2 ? 3 : 2`) pay Stupefy, Herald and Bellows Breath's Energy, and one recycle pays its
  Mind Power; 2 runes are left, as printed. T4: 2 + 2 = 4 runes pay Hunting Dog (3) and Herald (1); hiding Hidden Blade
  recycles one; 3 are left.
- **The Recruit enters exhausted** (§143.4; §184.1: a token enters ready only when its effect says so, and Herald's
  doesn't). The T2 Recruit first conquers on T4. Sprite Fountain says "ready", so its Sprite may move and conquer the turn
  it comes: the model does that, and it's right under §184.1.
- **Diana isn't stuck**: she empties her hand (4 cards on T7, 2 on T9) and draws one a turn, so the 7–11 runes with
  almost nothing cast is tempo, not a solver that won't cast.
- **No real pace to compare**: `data/matches.json` holds only winner, legends, format and date per match, so "points by turn
  4" isn't there to read.
- Viktor wins 19 of 20 pairings in the model, 14 of 24 at worst (Riven, Mordekaiser, Orianna), 23 of 24 against Diana and
  Ornn. With his opening legal, what's left is the model's whole-game result, not a misread in his first turns.

## Next

1. Viktor's turns 5 onward, and Mordekaiser and Volibear's first turns, against the rules (Viktor's first three turns are
   done above).
2. Real pace: needs a source with turn data (RiftAtlas tournament games, if they list points by turn); RiftLite's archive
   has none.
3. For the reactive side (Diana, Ornn, Irelia), the open question from 25 Nov still stands: the model never holds
   runes (`notes/miss-trace-2026-11-25.md`), and `--hold-up` alone made things worse. Try it with the defender-side
   gaps in `HANDOVER.md` fixed first.
4. Pick lists less noisily: compare each legend's top 3 lists as a mean, not the single best-placed one.
