# Plan: the long tail of the target lists

Written 2026-12-03. Counts from `node engine/target.mjs` (frozen lists). A game refuses a list with any card the engine can't run, so a
list counts only when it is **complete**. The tail is wide (55 distinct blocked cards, almost all one-offs), so the order is: finish
**one list per legend** first (enough to start phase 5's Viktor / Diana / Ornn games), then the rest. Per list, blocked now:
Viktor #1 6, #2 7, #3 10 · Diana #1 16, #2 18, #3 16 · Ornn #1 12, #2 16, #3 15.

## Stage 1: Viktor #1 (6 cards) → first complete list  (DONE 3 Dec: 22 of 22 run)
- **Sprite Fountain** ("[Deathknell][>] Repeat this gear's play effect"): in 6 of 9 lists, 8 copies, the most valuable card left.
- **Forbidding Waste** ("While a unit here is defending alone, it has -2 M"): battlefield static; 4 lists. Also opens Trifarian War Camp
  ("Units here have +1 M"). One mechanism: a battlefield's might modifier, read in `refreshStatics`.
- **Rockfall Path** ("Units can't be played here"): a play restriction on a battlefield; 3 Viktor lists.
- **Bellows Breath** ("[Repeat] [e1]{Mind}" + "Deal 1 to up to three units at the same location"): [Repeat] is shared with Hard Bargain.
- **Xin Zhao, Vigilant** ("I enter ready if you have two or more other units in your base"): a conditional of the existing "enters ready".
- Exit: Viktor #1 plays in the engine. Then Viktor #2 adds Seat of Power, Eclipse, Divining Shells.

## Stage 2: Diana #1 (16 cards; 11 shared by all three Diana lists): DONE 3 Dec, 24 of 24 run
Build by family, since each family clears several cards at once:
1. **[Repeat]** (Hard Bargain, Bellows Breath) and **"Counter … unless its controller pays"**; later Defy / Not So Fast (counter variants, Ornn).
2. **[Predict]** (Eclipse, Diana, Lunari): look at the top cards, order them; needs a rule read first (`rules-question`).
3. **Spell moves and swaps**: Star-Crossed (return two), Moonfall, Resonating Strike, Siren's Song, Switcheroo (swap Might), Tideturner.
4. **Event watchers** ("When you play a spell|gear, …": Ravenbloom Student, Pit Crew, Frigid Jewel, Mask of Foresight, Abandoned Hall;
   "When an opponent plays a unit…": Vex, Apathetic): one `s.watch` list like `s.delayed`, hooked at play and draw.
5. **Battlefield triggers**: Targon's Peak (ready up to 2 runes at end of turn), Seat of Power (draw 1 for each other battlefield).
6. One-offs: Retreat (channel a rune), An Offer You Can't Refuse, Fizz Trickster (play from trash), Hwei (the discard's type), Gust Monk.

## Stage 3: Ornn #1 (12 cards)
- **Gear that grants text when attached** (Brutalizer, Guardian Angel, World Atlas, Shurelya's Requiem, Svellsongur): extend
  `readPermanent`'s `xb` reading beyond keywords, to a list of granted triggers/statics.
- Ornn's Forge (cost reduction), Veiled Temple, Aspiring Engineer, Patched Porobot ("if you control 3 or more other gear"), Scuttle Crab (XP),
  Defy; Sprite Fountain and Seat of Power are done by then.

## Rules for the work
- One mechanism per commit, each with a test and `node scripts/check.mjs`; update the counts in `HANDOVER.md`.
- Rules premise goes through `rules-question` before it is coded (Predict, Repeat, "unless pays").
- Out of scope: XP (Grim Resolve, Safety Inspector, Scuttle Crab need it): decide with Jay whether XP is worth building, or whether
  those lists are swapped for the next-best list.
- When a legend has one complete list, run the first engine games for it (phase 4/5 per `engine/README.md`) before finishing the other lists.
