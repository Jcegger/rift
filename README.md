# rift.jayegger.com

A personal Riftbound TCG site, built around the decks I actually play: whether each
one is ready and legal, a one-tap match journal, matchups against Riot's own results,
the guides, and the collection those answers are computed from.

The collection half is a mirror. Piltover Archive is where cards actually get entered,
and the site pulls it on every open, replacing the owned counts. (It was riftbound.gg
until 24 Oct 2026: see **Import**.) What Piltover cannot do is hold the collection, the
decks and the results in the same hand; that join is the point.

`index.html` plus the ES modules in `lib/`, no build step. State lives in one Supabase
row (single-user, the same pattern as the LSAT and reading trackers), which
`scripts/rift` reads too. Hosted on GitHub Pages behind Cloudflare.

The first version of the site — a dark, tabbed app that opened on what to buy next —
is archived read-only at `/old/`. Much of this README describes its engine, which
`scripts/check.mjs` still runs; "The site" below is the current front end.

## Layout

- `index.html` - the site (rift.jayegger.com): Decks, Find a deck, Collection, Guides,
  News. Vanilla JS modules, no bundler. Writes the Supabase row read-modify-write so keys
  it does not own ride through. See "The site" below.
- `old/index.html` - the first app, archived read-only: it never writes the row and never
  pulls riftbound.gg. `scripts/check.mjs` still runs its engine.
- `app/index.html` - a redirect to the root, for links from when the rebuild lived there.
- `decklab/` - deckbuilding worksheets, one per deck project, built with Jay a section at a
  time: how it wins, roles and slots, card by card, checks, log. Hand-written; not on the
  site, never generated. See `decklab/README.md`.
- `lib/decks.mjs` - deck maths shared by the site and `scripts/state.mjs`: owning by card
  identity (every printing of a name), cheapest-printing prices (unpriced stays unpriced),
  the deck rules as checks (§103, TR §601), the journal record. Tests: `lib/decks.test.mjs`.
- `lib/collection.mjs` - the collection maths, ported from the old app: the Piltover pull,
  riftbound.gg JSON and CSV imports and their matcher, the list of new copies to file,
  spares and trade matching. Tests: `lib/collection.test.mjs`.
- `lib/versus.mjs` - head to head, card by card: one of my decks against a legend's legal
  lists (`scripts/rift versus <legend> --deck "<name>"`). It reads each card's interaction
  off its text (bounce, damage, kills, stuns, counters, fight tricks) and checks both ways:
  what of theirs answers each of my units and spells, and what of mine answers each of
  their units, Might by Might, with every card of theirs weighted by the share of their
  lists that run it. Not a game simulator and never a win rate. An effect that chooses its
  unit (§355.7) can't reach one that "can't be chosen" (Baron Nashor). `scripts/rift gaps`
  lists, for the cards in 25%+ of an S/A legend's lists, every sentence that looks like it
  changes a fight, a target or the board and that the readers act on as nothing: where a
  versus or try answer can be silently wrong. Tests: `lib/versus.test.mjs`.
- `lib/decklab.mjs` - decklab's test bench (`scripts/rift try --deck "<name>" "-Card" "+Card"`):
  one proposed change measured before and after, the same way whoever proposed it. Rules,
  shape, the goldfish with Gold and hiding (answers usable on their turn, not in hand), and
  the field: the S and A tiers weighted by popularity and by results. The stages it serves
  are in `decklab/README.md`. Tests: `lib/decklab.test.mjs`.
- `lib/interactions.mjs` - interactions and loops derived from card text (`scripts/rift loops
  --deck "<name>" [--bridges]`). Each card (legend, champion and battlefields included) is
  tagged with the resources it produces and consumes: your own unit back to hand, a play
  effect, a unit or spell in the trash, recasts and revives, Empowered and its resets, Power
  spent, runes recycled, Gold, enemy deaths, moves, face-down cards, optional additional
  costs. Edges join a producer to a consumer; cycles are loops, ranked by their weakest link
  so the everywhere-links (any Power payment) don't drown the real ones. Built blind: it finds
  the Fizz/Star-Crossed loop and Tideturner moving Traveling Merchant without being told, and
  flags a loop the rules break (a revived unit arrives face up). `--bridges` reads the legal
  pool for cards that would link into the deck. Tests: `lib/interactions.test.mjs`.
- `lib/fight.mjs` - the fight calculator (`scripts/rift fight --attack "<their units>" --defend
  "<yours>" [--down …] [--hand …] [--budget E/P] [--base …] [--their …] [--their-budget E/P]`; a unit wears gear with "+", and ";" separates names that hold a comma):
  one combat at one battlefield played out by the rules, both sides choosing their best line.
  Totals with Assault and Shield, lethal one unit at a time, attackers recalled while a
  defender stands; Graves-style triggers on the chain take Reactions only, then the showdown
  alternates from the attacker. Face-down cards are free; hidden units flip in (Tideturner can
  swap a unit in from base, whose defend trigger still fires). Simplified: each play resolves
  before the next. For the board states a matchup turns on, never a win rate. Tests:
  `lib/fight.test.mjs`.
- `lib/cardtext.mjs` - card text → a small effect language (trigger, condition, effects with op,
  target, amount, duration), for every card in the pool: one grammar built from parts, plus
  hand-written entries in `lib/cardtext-overrides.mjs` for text it can't parse. Each sentence is
  read, "no effect this turn" (with a reason: draw, later, theirTurn, reminder), or unread.
  `scripts/rift cards --coverage` prints the pool's coverage (weighted by played copies), what
  the solver lacks and the heaviest unread text; `rift cards "<name>"` shows one card.
  `rift cards --suspects` (25 Nov) lists the "no effect this turn" readings that still name a board action, by played
  copies: where misreads hide (Mordekaiser, Dominating's kill was read as a draw; "from your trash" as unknown cards).
  Most are right. `check.mjs` prints the count as information, not a gate. Its floor is
  `model/cardtext-floor.json`. Since 22 Nov 2026 the turn solver runs it: its executor plays
  on-play, spell, move, Deathknell, conquer, "when an opponent plays a unit" and activated
  abilities, statics (Might, auras, keywords, cost discounts), tokens, damage, Might changes,
  stuns, kills, bounces, moves, readies, [Add], locks; `engineReads` says what it plays, and
  unknown conditions count as not met. Tests: `lib/cardtext.test.mjs`.
- `lib/turn.mjs` - the turn solver (`scripts/rift close --score 6-5 --hold A --a "<your units at A>"
  --cz "Sivir, Mercenary" --hand "On the Hunt" --runes "4 Chaos, 3 Body" --their-b "…" [--their …]
  [--their-budget E/P] [--breakers "…"] [--pit ["…"]] [--hold P]`, the Baron Pit as a third battlefield; `--gear-a/-b "…"` for gear at a battlefield, "Bomb" a Bomb token; run `close` alone for every option): can this board win
  this turn? Searches the whole Main Phase across both battlefields: holds first, standard moves
  (A ↔ B only with Ganking), unit plays with Accelerate, On the Hunt, Ride the Wind, main-phase
  removal (their Defy may counter), Boots, Faefolk's pull, Sivir, Mercenary's two Power; each
  combat by the fight calculator; the gated eighth point. Prints the best line, what breaks it,
  and what it can't see. `try --close [--close-games N]` runs it on model boards: every turn of
  ours from 6 points in `lib/match.mjs` games against the field (60 by default), next to what the
  model game's own play did from the same spot (a close rate on model boards, not a win rate). Rules premises:
  `docs/rules-rulings.md` "Turn solver premises". Tests: `lib/turn.test.mjs`.
- `lib/match.mjs` - the points model: our deck plays whole games against real S/A lists, scored
  by the rules. **Since 24 Nov 2026 the turn solver plays each side's Main Phase** (`policy: "solver"`:
  every card's and legend's text through `lib/cardtext.mjs`, a small search a turn, `develop` mode
  valuing the board for later turns); the match keeps the Beginning Phase, Channel, Draw, sending
  units out to defend and hiding. Games take 0.4 to 8 s each and run on a worker pool (`lib/match-pool.mjs`:
  16 workers by default, `RIFT_WORKERS=N` to change, a queue so long games don't stall a slice); game i depends only
  on its index (seed, foe, who goes first), so pooled and serial runs are the same games, and `try --points --close`
  takes about a minute. 60 games by default. **Every before → after carries a 95% interval** (`lib/stats.mjs`):
  points and margin by turn 8 and win − loss are paired over the same games; won is a Wilson interval with
  timeouts (no one at 8 by turn 12) counted apart; close-from rates are a Newcombe gap between the two sets of
  positions. "Within noise" means the interval crosses 0. At 60 games close-from-7 is about ±20 points, so a swap
  needs `--points-games`/`--close-games` in the hundreds to show anything. A deck is built in a fixed card order
  (`playerOf`), so a list is the same deck under every seed: before 24 Nov a null swap (`-1 X +1 X`) dealt every
  game differently and moved close-from-6 from 15% to 3%; `--greedy` brings back the older plain policy (both sides, its own readers, ~90x faster,
  300/600 games). The two policies' numbers aren't comparable. Under `--greedy`: (Hold at the Beginning Phase, Conquer once per
  battlefield per turn, the gated eighth point, a win at 8 and ahead). Combat is the fight
  calculator; removal that kills a battlefield's last defender stops the hold, a lost
  battlefield trashes its hidden card, counters (Defy, Not So Fast) answer removal, token
  makers and token legends develop, Kai'Sa's spell Power and Battle Mistress's Gold pay.
  `scripts/rift try --points` prints it as POINTS (opt-in since 26 Oct 2026) and goal tier 0 reads it (our and their points by turn
  8). What it leaves out favours unit-heavy decks (a field deck in our seat checks it: the
  mirror splits about evenly, spell-reliant Irelia does worst), so its numbers are points and
  how they're made, never a win rate. **Not fit to rank whole decks** (25 Oct 2026): adding one
  mechanic (Fizz's pump recast, Star-Crossed's own-unit return) swung a list from best by 0.44
  to worst by 0.30, so a whole-list ranking says as much about what's modelled as about the
  decks. Use it for one question at a time, alongside results, experts and fight checks. It
  gains a mechanic only when one such question needs it, never for completeness (Baron's
  third battlefield is deliberately not modelled). Tests:
  `lib/match.test.mjs`.
- `lib/markdown.mjs` - the guide renderer the site uses, with heading anchors.
- `lib/sim.mjs` - the goldfish simulator's engine, shared by `scripts/sim.mjs` and the site.
  `lib/sim-worker.mjs` runs it in a Web Worker for the tweak bench.
- `data/cards.json` - the card catalog, generated and committed. Loaded at boot.
- `data/extras.json` - printings Riot does not publish, merged in at load. The one
  hand-maintained file, and the only one carrying no `generatedAt`, so it sits outside
  the freshness system on purpose: nothing upstream refreshes it.
- `data/decks.json` - recent decklists, the meta snapshot. Placeholder lists (one card is 90%+
  of the main deck: a player hiding their real list, like the 39 Spiderlings at Nova's Showdown 5)
  are not decks; they sit apart in `hidden` (slug, event, place, date), so a field can say how many
  of its lists are unknown, and count for no legend anywhere.
- `data/banned.json` - cards banned from sanctioned Constructed play.
- `data/events.json` - the tournament archive, with player counts and coverage, and each event's
  most-played legends (`top`, up to six) — how `build-field.mjs` finds the new format's events.
- `data/news.json` - riftbound.gg's posts (title, date, tag, link) and, under `riot`,
  Riot's own news from playriftbound.com with its one-line summaries.
- `data/tiers.json` - riftbound.gg's tier list, per Legend. Since 21 Dec 2026 their automatic one (dotgg's meta snapshot,
  `api.dotgg.gg/cgfw/getmetasnapshot`): letters S-D on the last 30 days of results, stored as 0-4 with the letter in
  `label` and their reason in `reason`; ungraded legends are left out. The old curated page (S, then 1-N) is the fallback.
- `data/topdecks.json` - Riot's own RQ "Top Decks" articles: every Top 8 and Best-Of list,
  with finishes, and each event's Day 1 / Day 2 field by legend.
- `data/winrates.json` - legend-vs-legend win rates from RiftLite's community matchup matrix
  (Radiance season, latest 7,000 matches): **online games its users log** (TCGA, RiftAtlas), not
  paper events, each pairing with its game count. `rift versus` prints the pairing's line.
- `data/matches.json` - RiftLite's per-match records, kept past the page's 7,000-match window (one per line: a short
  key from the match id for repeats, day, both legends, the logger's result, format; no names). `build-winrates.mjs`
  parses them from the same page and appends each day, and leaves them out if they don't pool to its labels within 3
  points. `calibrate --real-since` reads them.
- `data/riftlite-decks.json` - the complete decks those records carry (about 30% of them), by card name and keyed by
  a short hash, so a list played many times is stored once; `data/matches.json`'s `dk` points here.
  `calibrate --decks riftlite` plays them in place of tournament lists.
- `data/history.json` - the daily archive: deck counts per legend, and tier lists.
- `data/guides.json` - the manifest of the dossiers in `guides/`. Not their text.
- `data/archetypes.json` - each legend's measured profile: representative list, mix, curve,
  interaction, goldfish speed, engines, signature package, and a fixed-threshold style label.
- `data/synergy.json` - which cards are played together more than chance, and each card's
  home legends, counted from the deck snapshot.
- `data/rising.json` - per legend, each card's share of its posted lists in the last 7 days
  against the 14 before, by posting date — what the crowd is taking up and dropping. It
  records the days each window actually holds (`window.coverage`: no posted list was
  captured for 12–16 Oct 2026) and each legend's list counts, since 5 lists per window is
  the bar. `scripts/rift rising [legend]`; idea pages show "Moving in posted lists".
- `data/field.json` - the field forecast (`scripts/build-field.mjs`, `lib/field.mjs`): for every
  legend, how good it is NOW and who plays it in the new format — counts and quotes, never one
  score, refreshed daily. TIER is the median of the experts' published grades
  (`model/expert-predictions.json`; letters and tier numbers count, a rank or a card score does
  not) until the HANDOVER — Riot's first RQ table in the new format, or five 40+ player events
  since the legal date — and from then on the new format's results (top 8s against pilots, Day 2
  against Day 1, halving every 14 days) wherever they are deep enough, with the experts' grade
  as the cross-check. Last set's record never sets a tier; it is one labelled column of context
  (Jay, 22 Oct 2026: "the idea was how they'll be NOW"). RECORD is last format's RQ Day 2 rate against an average deck and its share of Day 1,
  plus top-16 finishes at 40+ player one-on-one events in 60 days. PLAY is the new format's
  events: pilots, top 8s and match win rates, each with its count. A record two tiers from the
  experts' (on 5+ expected Day 2s) is flagged; a preview sample never flags anything, because
  Kennen's 43% across 14 Showdown 5 pilots was the field teching against the most-played deck,
  not Kennen being weak. Placeholder lists are counted as hidden at every source (Rift Atlas
  files them under Yasuo). Built on the Vendetta backtest in `model/expert-backtest.json`.
  `scripts/rift field` (what you will face) · `field --tiers` · `field <legend>` (the evidence,
  with the card reads as notes) · `field --for <legend>` (a gauntlet of the LIKELY field, with
  that legend's matchup guides).
- `data/report.json` - the Radiance field report's data for jayegger.com (`scripts/build-report.mjs`):
  what the creators said before release (each legend's grades, callouts for the most agreed, the
  most divided and the boldest calls, with quotes and timestamps from `model/expert-predictions.json`),
  what the previews showed, what Radiance gave older legends (Radiance cards per deck, the new
  cards added and the old ones removed, legal lists only, Vendetta era against Radiance era), the
  pre-registered checkpoints, and — after the handover — what happened. It compares voices (the creators' consensus, the previews), never individual creators.
- `data/preseason.json` - the preseason model's ranking (`scripts/build-preseason.mjs`,
  `lib/preseason.mjs`): every legend's builds ranked by observed over expected top finishes
  (Day 2 at RQs, the top quarter at full-field events), a prediction from returning strength
  and scored judgments until the new format has results, then the results — the prediction
  counts as pseudo-results, as strong as the evidence behind it (10 expected tops for a full
  record, 3 for a new legend), previews at half. **The judgment rows (card reads) count at a third**
  (`CARD_W`; data only until 22 Oct 2026), and each build also carries its data-only score
  (`dataOnly`) so the scorecard can grade whether the card reads helped.
  `node scripts/build-preseason.mjs --preview=1 --carryover=0.7 --with-judgment|--data-only
  [legend]` is a what-if that writes nothing. Each build carries its
  10th–90th percentile rank over simulated seasons and its chance of a top-10 finish.
  Tiers on the same scale: S ×1.4+, A ×1.0+, B ×0.8+, C ×0.65+, D below (fixed cuts, which
  fell on the natural breaks on 21 Oct). Popularity is read per legend — the level the fit was
  measured at — so splitting a legend into builds never splits its popularity.
  Like Vicious Syndicate's Hearthstone tiers, the cuts are static, so a tier means the same
  thing every day. Two flags, per the RiftDecks and riftboundfrance habit of showing
  confidence: UNCERTAIN when the score's 80% range spans more than ×2.2 (Riven, Kai'Sa, Yasuo
  on 21 Oct), and NOT ENOUGH DATA, shown apart from D, for an established legend with under 3
  expected top finishes last format and no pilots at a new-format event (Annie, Teemo, Jinx…).
  A new legend is always scored: the crowd's choices are its evidence.
  `scripts/rift poll [legend]`. The method in prose was `guides/radiance-tier-prediction.md` (retired 26 Oct 2026; git history).
- `model/preseason-inputs.json` - the model's hand-written judgments, one row per reason:
  component (transfers, schedule, recruiting, hype), points -2..+2, the reason, its cards and
  rule numbers, verified or not (unverified counts half), source; an optional marker card
  applies it to one build; an optional `vs` names the legends it answers or fears. Not
  generated; `check.mjs` enforces every field.
- `model/cardtext-floor.json` - the coverage floor for `lib/cardtext.mjs` (shares of played
  copies compiled, and read by the turn solver). `check.mjs` fails below it; it only goes up,
  except when a new set changes the pool. Hand-written.
- `model/expert-predictions.json` - published Radiance predictions collected before release
  (22 Oct 2026): LotharHS's sheet, video tier lists (Zelonius × TheManLand, Riftbound Insider,
  Into the Rift, Riftlab, BigZig, Jutariko in German, tcg Jonm and Miguel Challenger in Spanish,
  and others), Challenger TCG's legend-ability scores (`kind: card`), one title pick
  (`kind: pick`) and riftbound.gg's most-buffed list, each with its URL, date
  and placements exactly as given. Not an input to the score: kept to grade the model, the experts
  and the readers on the same calls. Hand-written; `check.mjs` enforces the fields.
- `model/expert-backtest.json` - the same kind of calls one set back: what eight creators said
  about Vendetta's nine new legends in videos before Vendetta was legal (31 Jul 2026), read
  from the captions, plus the one preview event's published top 32 — kept to grade them on
  Barcelona, Vendetta's first RQ. A placement shown on screen but never said is null.
  Hand-written.
- `data/ideas.json` - per legend: its Radiance-format record (finishes, top 8s, posted lists,
  what changed in its good finishes against the last format's, and every Radiance-format
  list), and `netdecks` (`lib/netdeck.mjs`) for every legend with a list: this format's net
  decks and the last format's from good finishes, Riot's Top 8 and Best Of lists included,
  and the crowd's list from posted lists where a format has none. The idea page, the bench,
  "Against the net deck" on a deck page and `scripts/rift ideas` read these. The one-blend
  consensus and Claude's hand-written builds were retired on 23 Oct 2026.
- `scripts/build-catalog.mjs` - regenerates the catalog from Riot's gallery feed.
- `scripts/build-decks.mjs` - regenerates the deck snapshot, holding placeholder lists apart
  (`isPlaceholder`; `check.mjs` asserts none is left among the decks).
- `scripts/build-banned.mjs` - regenerates the ban list.
- `scripts/build-events.mjs` - regenerates the tournament archive and its coverage.
- `scripts/build-news.mjs` - regenerates the news feed: riftbound.gg's posts and Riot's
  news index pages.
- `scripts/build-tiers.mjs` - scrapes the meta tier list off riftbound.gg's page.
- `scripts/build-topdecks.mjs` - parses Riot's RQ Top Decks articles.
- `scripts/build-winrates.mjs` - reads RiftLite's matchup matrix page (one request a day).
- `scripts/build-history.mjs` - appends today's row to the archive. Fetches nothing.
- `scripts/build-guides.mjs` - regenerates the guide manifest. Fetches nothing.
- `scripts/build-synergy.mjs` - counts which cards are played together. Fetches nothing.
- `scripts/build-archetypes.mjs` - measures each legend's archetype. Fetches nothing.
- `scripts/build-rising.mjs` - builds `data/rising.json`. Fetches nothing.
- `scripts/build-field.mjs` - builds `data/field.json` from Rift Atlas event pages (riftatlas.com,
  data from TopDeck.gg: metagame with win rates, top 32 with legends; robots allows the pages),
  riftbound.gg's single-tournament standings (`gettournament`, each player's legend, usually the
  top half) and the files above. Fetches the majors, the new format's events and any event whose
  top legends include a new-set legend — not all 871 store events — biggest and newest-format
  first, 3s and 2s apart, at most 60 pages a run; finished events are cached in the output and
  never fetched again. riftdecks.com is not a source: its robots.txt disallows this kind of tool.
  `--offline` rebuilds from the cache.
- `scripts/build-report.mjs` - builds `data/report.json` from `data/field.json`,
  `model/expert-predictions.json`, `data/preseason.json` (the main builds), and `data/decks.json`
  with `data/banned.json` for what each older legend's legal Vendetta lists (up to 29 Sep) and
  legal Radiance lists (from 9 Oct, with a Radiance card) added and removed. Fetches nothing;
  runs after build-field. jayegger.com reads a copy as `src/_data/radianceReport.json`.
- `scripts/build-preseason.mjs` - builds `data/preseason.json` from data/topdecks.json,
  data/decks.json and `model/preseason-inputs.json`. Fetches nothing; runs after build-rising.
  The prior blends last-format strength and POPULARITY for an established legend — 80/20
  before a format's first RQ (`CARRY_PRE`), moving to 30/70 as registrations arrive (backtested on
  Vendetta's three RQs: registration share predicts Day 2 conversion at 0.57–0.79 rank correlation,
  last format at 0.42–0.59, the best blend 30/70 to 20/80) — and is all popularity for a new one.
  Before registrations, popularity is mostly posted lists, which tracked the LA RQ's registrations
  at only r 0.53 in a settled Vendetta week, and flattened: brewers spread out, registrants bunch
  on the best decks, and an unchanged deck gets no new posts. It was 60/40 until 22 Oct 2026,
  which squeezed every proven deck (Irelia, Yi) toward the middle during the brewing week.
  An established legend's absence is information: none of its pilots at 2,000-player RQs
  shrinks its returning strength to the popularity floor, with the full prior weight (Yasuo,
  zero Vendetta RQ pilots, was being read as a blank slate) — both measured on Riot's nine RQ write-ups: about 60% of a legend's
  edge survives a new set (best-finish rank correlation 0.69 and 0.50 across set changes,
  0.84 within one), and at each set's first RQ the share of the field registering a new legend
  predicted its result (0.67, 0.75, 0.32; the most-registered new legend became a top deck
  three times of three) while new legends did no worse than old — so there is no hype
  discount. Popularity is a build's share of pilots at new-format events (previews at half),
  topped up by posted lists worth 100 pilots, mapped through the last format's RQ fit of
  Day 2 conversion on Day 1 share (r 0.71), capped at the strongest real deck. A judgment row
  with `vs` counts as much as the decks it answers come out of a first pass.
- `lib/builds.mjs` - a legend's distinct builds, or one when it is one deck: a 2-medoid split
  on card overlap, accepted only when each side is 20%+ of the lists, 4+ cards separate them,
  and the split survives resampling. 18 of 58 legends split (Yasuo's Spiderlings, Jayce's
  Aurora ramp against a Porobot gear deck). Riot's RQ tables count legends, not builds, so a
  build's own strength comes from full-field events only.
- `lib/field.mjs` - the field forecast's rules on one page: how a grade is read, agreement on
  the middle half of the grades, the record's tiers, when a record is flagged, the LIKELY /
  POSSIBLE / RARE / UNKNOWN groups, and each format's legal date. Tests: `lib/field.test.mjs`.
- `lib/preseason.mjs` - the model's maths, one scale (ln observed/expected), every constant
  with its reason; a starting guess to be recalibrated from the scorecard. Tests:
  `lib/preseason.test.mjs`.
- `lib/placing.mjs` - what a good placement is: a verified finish in the top 25% of its field or a top 8 of 32+ players; with
  no field size, a top 8; a claim, top 8 or better (still a claim). Any recorded finish was
  the old test, and 37% of those were bottom-half — Zed's "first results" were 144th of 206,
  47th, and two claimed top-512s. `riotRows()` turns Riot's Top Decks articles into snapshot
  rows so a Best Of — a legend's best finisher at an RQ — is judged by the same cut: 330th of
  2,165 is one, 567th of 1,962 is not. Of the 111 lists in the window's three articles, 77
  were already uploaded and are skipped; 31 are added. `oneFinishEach()` counts a finish
  once: deck sites' "copy" button reposts a list under its author's title, and on 23 Oct 2026
  127 of 656 good placings were reposts of a claimed finish (Azir's "Top 4 Barcelona RQ"
  eight times). `finishesMaker()` wraps it with the good-placing cut and drops a claim
  titled for another champion: `goodFinishes()` is what the net decks and archetype
  profiles count. The preseason model keeps every recorded finish
  at sized events, which it needs to measure a legend against the whole field.
  Tests: `lib/placing.test.mjs`.
- `lib/avoid.mjs` - decks Jay never plays: anything running Dazzling Aurora. Net decks and
  crowd lists that run it are partitioned off and kept for the field — no Copy or Tweak, on the
  page or in the bench — and a raw list running it loses its buttons too. Matchup and meta
  views are untouched: these are still opponents.
- `lib/kits.mjs` - the nine Radiance Pre-Rift champion packs, card by card (hand-written:
  Riot hasn't published them; sources in the file). `scripts/rift intake <champion>` checks a
  scanned kit against it; the same lists with card text were in `guides/radiance-pre-rift.md` §5a (retired 26 Oct 2026; git history).
- `lib/consensus.mjs` - counting a set of lists into the list they add up to; shared by
  `build-ideas.mjs`, `build-archetypes.mjs` and `lib/netdeck.mjs`.
- `lib/netdeck.mjs` - a legend's net decks: its good finishes (`lib/placing.mjs`
  `finishesMaker`), Aurora lists partitioned off for the field, split where lists are on
  average more than 24 copies apart (average linkage), and each group counted by
  `lib/consensus.mjs`. A group is a **net** deck with 3+ finishes from 2+ events, 2+ of them
  recorded, its lists a median 9 copies or fewer from the count, and a legal 40; otherwise
  **early** (each miss named) or, under 3 finishes, the best list **as played**. Tests and
  measurement: `lib/netdeck.test.mjs` — leave-one-out over the 16 legends with 8+ distinct
  good finishes, against the same lists dealt into random groups. The split is real but
  small, and since 27 Oct 2026 it is kept per legend only where that legend's own
  leave-one-out beats random by half a card (`SPLIT_EDGE`; each group carries the `split` it
  measured) — on that day Fiora, and Kennen in Vendetta; the rest are one deck. Where a format has no counted net deck, `crowdDecks()` counts the legend's posted lists
  the same way (8+ per group), labelled the crowd's list: they share 36.1 of 40 cards with
  winners' lists where both exist, 34.8 leaving out copies — measured in the same test, which
  replaced the brews' blind test. See `docs/deckbuilding.md`, "Net decks".
- `lib/infer.mjs` - a legend's archetype inferred from its cards alone, in the order a deck is
  built: legend ability and cost, chosen champion, signature, colour pair, then the cards that
  should (winners' core) or can be in it. Votes a main archetype (aggro, tempo, midrange,
  control, ramp) and sub-archetypes (engines plus isolation, lone defender, Deploy, bombs…),
  with each layer's evidence. Written into `data/archetypes.json` as `inferred`; shown on the
  site and by `scripts/rift ideas`. Good at sub-archetype, weak at main — guides and the
  hand-written heading outrank it. Tests: `lib/infer.test.mjs`.
- `lib/engines.mjs` - engines read off card text (payoffs and what triggers them), which
  `lib/infer.mjs` reads a legend's archetype from, and `docEngineLine`/`docEngineKeys`, which
  read each legend's Engine line in `docs/archetypes.md`. Tests: `lib/engines.test.mjs`,
  including the answer key that scores every legend's main engine against that doc. (Its
  "could add" suggestions on the idea page and bench were retired on 23 Oct 2026.)
- `scripts/build-ideas.mjs` - counts each legend's net decks and Radiance-format record from
  the deck snapshot. Fetches nothing. See "Deck ideas" below.
- `scripts/build-guide` - turns one guide into a Word doc with pandoc. No 's'. With
  `--pdf` it builds an e-ink PDF instead (pandoc + weasyprint), page-sized for a
  reMarkable 2 and styled by `guides/eink.css`; any Markdown path works, so the `docs/`
  handbooks build too.
- `guides/remarkable.txt` - what goes on the reMarkable 2, pushed by `rmsync`
  (`~/projects/rmsync`, shared with other repos). Reading copies are replaced in place keeping
  highlights; sheets you write on are uploaded once, never overwritten. Never deletes anything
  on the device. `scripts/sync-remarkable` and `scripts/pull-remarkable` still work: they call
  `rmsync push` and `rmsync pull` (written-on sheets into `notes/sheets/<name>.pdf`).
- `.githooks/post-commit` - after a commit touching anything the reMarkable shows, runs
  `rmsync push` in the background (log: `guides/out/rmsync.log`; `rmsync status`).
  Enable per clone with `rmsync install-hook`.
- `notes/answers.md` - answers to the numbered questions notebook on the reMarkable
  (`questions.pdf` from `scripts/build-journal`), batch by batch; synced as `answers`.
- `notes/handover.md` - where the current deck work stands, for the next session: the live list,
  the plan, what's open, how to change the deck safely, and the corrections not to repeat.
  Hand-written; update it when the deck or the plan moves.
- `scripts/build-kobo` - builds what goes on the Kobo Libra Colour (`guides/kobo.txt`: the table
  sheet, the matchup card via `build-journal --kobo`, the build sheet) at the Kobo's page size
  (`guides/eink-kobo.css`, 107 × 142 mm) into `guides/out/kobo/` with a `manifest.json` (versions are
  hashes of the sources, so an unchanged sheet isn't re-sent). `.github/workflows/kobo-sheets.yml`
  runs it on every push that touches a source and publishes the result on the `kobo-sheets` branch;
  the Plex server polls that branch and syncs each collection to the Kobo over Wi-Fi as a Kobo
  collection ("Nexus Night"). Read-only reference: the sheets you write on stay on the reMarkable.
  `scripts/rift kobo` shows each stage (published, on the server, on the device);
  `scripts/rift journal` also lists games the server read off the reMarkable's match sheets
  (Supabase rows `kobo` and `table-inbox`; egger-theater `plans/kobo-komga.md`).
- `scripts/build-journal` - renders the match journal's blank pages to PDFs in
  `guides/out/journal/`, sized 3:4 (fits a Kindle Scribe or a reMarkable 2), plus a between-games matchup card
  printed from the matchup table in the current deck's guide (`guides/sivir-one-army.md` §9, the first table there; the script's `MATCHUPS` and `CARD_HEADING` name it). Fetches
  nothing.
- `scripts/check.mjs` - the regression checks; run it after touching the engine.
- `.github/workflows/refresh.yml` - rebuilds all of the above daily and commits.
- `schema.sql` - the Supabase table and its policies.
- `docs/fundamentals.md` - how the game works and what the field actually plays. The
  teaching layer over `docs/rules.md`'s reference layer.
- `docs/archetypes.md` - what every legend's deck is trying to do, on two axes since 28 Oct
  2026: the overarching archetype (aggro, tempo, midrange, control; judged) and the family of
  its engine (one of eleven, placed by payoffs), with a map, variants (two speeds, Aurora
  builds), game plan, engine, what it fears, what the matchup turns on from Sivir's side, and
  an Evidence line saying what each entry stands on. Colour pairs are an appendix. Hand-written;
  the taxonomy and its reasoning are in `decklab/archetype-taxonomy.md`. Headings read
  `### <legend> — <Archetype> · <Family>`, which the site, `scripts/rift`, `build-archetypes`
  and the tests parse; `check.mjs` requires a section per legend.
- `docs/deckbuilding.md` - how winning lists are actually built, measured from the placed
  lists: copies, core vs flex, how far winners stray from their consensus, how new cards get
  in (by role), and what the beginner guides get wrong. The basis for suggesting decks.
  Re-measured 21 Nov 2026 by `scripts/measure-deckbuilding.mjs` (rerunnable).
- `docs/deckbuilding-theory.md` - the principles behind a list (Riot, Riftbound writers, Magic,
  Lorcana, Snap, Runeterra), each checked against our data; a 40-card consistency table; how to
  brew a new concept. Sources and quotes in `docs/deckbuilding-sources.md`. Read through the
  `deck-build` skill.
- `docs/how-jay-builds.md` - Jay's taste and process for building decks, read by the deck skills.
- `docs/strategy.md` - how to choose between two legal lines: the lethal check, roles,
  reading the opponent, pressure, and reviewing a game. Distilled from Mateo Ferreira's
  *The Mathematics of Winning Positions* and applied to Kha'Zix. On the Guides shelf.
- `docs/jun.md` - notes on Jun's Kha'Zix guide (Metafy), kept for his general play advice, which
  `docs/strategy.md` cites; the Kha'Zix deck guides it once corrected are retired.
- `docs/jargon.md` - how players talk ("chase the queen", "double conquer", "NN") mapped
  onto what the rules call it, each term with its evidence. The bridge from a question in
  players' words to the concept to search the handbook for.
- `docs/picking-a-deck.md` - how to drive the Next tab's Find my deck panel.
- `docs/model-calibration.md` - how far the model games (`lib/match.mjs`) track real results: each legend's model win
  rate beside RiftLite's, written by `scripts/rift calibrate` (see "Calibration" under Simulator).
- `docs/match-journal.md` - a pen-and-paper template for logging games. A plan, not
  a finished thing, and nothing in the app reads it.
- `guides/` - the deck dossiers, in Markdown. The source of truth for the Guides
  tab and for `guides/out/*.docx`, which is build output and gitignored.
- `worker/` - the Cloudflare Worker that proxies the Piltover Archive collection (`/piltover`,
  the pull) and riftbound.gg profiles (the trade checker).
- `fonts/` - Press Start 2P and Syne Mono, self-hosted to match jayegger.com.

## The views

*The old app's, now archived at `/old/`. Its Collection, Sets, Trade and Import tabs live
on in the site's Collection page; Next, Meta and Legends were cut — the site ranks decks by
results, not by what is cheapest to finish. Sections below on Next, Legends, Movement and
the Meta/Next split describe that engine, which `scripts/check.mjs` still exercises.*

**Collection** filters all 1,197 printings by set, type, rarity, domain, printing
class, imported tag, and free text over names, codes, ability text, tags, and artists. Each
card takes five counts: Normal, Foil, Want, Trade, and On the way. Grid view is for identifying
cards, table view is for bulk entry. Edits patch in place rather than
re-rendering, so scroll position and focus survive typing.

**Sets** shows base-set completion per set, broken out by rarity, plus progress
toward a playset of every card and how many variants of each class you hold.

**Trade** turns the Trade counts into a haves list and the Want counts into a
wants list, where a want shows the shortfall against what you own rather than
the target. Copy it as text for a Discord post, or share the read-only view.

It also computes two things without being told anything. **Spares** is everything
held past the playset target, which is what can be traded away without breaking a
deck, derived from the collection so it stays right without setting a single Trade
count by hand. Basic runes are excluded, since lists happily run nine of one.

**Trade opportunities** reads any public riftbound.gg profile, which is what most
players keep, so a partner's username works out both directions at once: their
spares that fill my gaps, and my spares on their wishlist. Most people never fill
in a trade list, so their surplus past a playset stands in for it. My side of
"what I need" is explicit wants first, then the gap in the archetypes I am closest
to, which makes it useful before a single want has been typed in.

**Decks** builds lists against the collection and reports what you are short,
main deck and **sideboard** separately. Two buttons push the gap onto the trade
list: the main deck alone, which is the deck you have to be able to play, or both
halves, which is event prep.

A sideboard changes no number anywhere else in the app, and that is structural
rather than incidental. `sb` exists only on `S.decks`, and the acquisition engine
reads requirements through `deckRequirements`, whose callers all operate on
`DECKS` — the meta snapshot, which has no sideboards. `spares()` is pure
collection and playset. So Collection, Sets, Trade and Next cannot see one. The
only line where a sideboard reaches collection state is the wants push, which is
a button and never a side effect; that is why the main-deck press is kept
separate from the one that includes it.

The sideboard is a hand-entered thing and always will be: riftbound.gg's scrape
carries no sideboard field, so none of the 499 archived lists in `decks.json` has
one. It lives on the deck as `sb`, absent entirely on decks without one, which is
why the shape stays compatible with every deck saved before it existed.

Owned copies are allocated to the main deck first, and only the remainder covers
the sideboard, because at registration the two halves are physically separate
cards. So the sideboard column reads *spare*, not *owned*: a card you hold one of
and run one of shows `spare 0`, and asking for it in the side is a real shortfall.
Getting this wrong is the whole reason it is written down — sharing the copies
would report a deck as complete that cannot be registered.

Three rules are checked, from Tournament Rules §601.1.c, and only the third is
invisible while you type: at most **10 cards** (§601.1.c.1 — a ceiling, not a fixed
size, and it was 8 until the 2026-07-24 update), main-deck card types only so no
legends, runes or battlefields (§601.1.c.2), and **3 copies of a name across main
deck and sideboard combined** (§601.1.c.3). Runes are exempt from that last one,
since a manabase runs six of one. `MAX_COPIES` is deliberately not `S.playset`:
that setting is a collection target the user picks, this is the registration rule.

**Meta** is the reference view: what is being played, how much of it is evidence, what
is banned, riftbound.gg's weekly **tier list**, and what they are writing about it. It
compares nothing to the collection — that all lives on Next.

**Next** is the tab the app opens on, the only one that answers a question rather than
displaying a state, and the only one that compares anything to the collection: **Find my
deck** ranks the meta by tier and prices each gap against a budget and a "won't buy"
list, then the same set cost-ranked, then the buy-anyway card list, then a step-by-step
plan. See below.

**Legends** is the champion roster: which champions you can actually play, and for
the rest, whether you are missing the legend, a champion unit, or both. See below.

**News** is riftbound.gg's own posts, filterable by tag, with the set and rules posts
pulled out separately because those are the two kinds that make this app's data wrong.

**Guides** is the one tab that is written rather than computed: deck dossiers
covering what a list is trying to do, what the format is actually playing against
it, and the card-by-card reasoning. They live as Markdown in `guides/`, so the
same file renders in the app and builds to a Word doc — `data/guides.json` is only
a manifest and the app fetches the body when you open one. Everywhere else this
app reports data; here it argues, and the sourcing at the foot of each dossier is
there so the argument can be checked.

**Import** pulls the collection in from Piltover Archive, which is where cards
actually get entered.

## Next: what to acquire

Meta answers "what can I build?". Next answers "what do I do next?", and it is
five panels.

**Find my deck** is the one to read. It takes riftbound.gg's tier list, crosses it
with the collection, and ranks **tier first** — a stronger deck beats a cheaper one,
because cheaper is not better — then by what the gap costs *you*. Three optional
constraints shape the answer without a form to fill in:

- **A soft budget.** Set a dollar figure and it does not hide what is over — the best
  deck is often more than you want to spend right now — it greys the rows that do not
  fit and names the best pick that does, plus one line: "$98 more unlocks Kennen." Blank
  or 0 means no budget: pure tier order. Reuses the `nearSpend` key.
- **Only legends I own.** Owning the legend is usually the single biggest cost, already
  paid; this narrows to archetypes where it is in hand, marked with a `●`.
- **A "won't buy" list.** Click a chase card in any gap — Dazzling Aurora, a $60 legend
  — and the tool stops costing decks as if you would buy it, forever, synced across
  devices. `S.noBuy`, undone from the chip it leaves behind.

Every row shows **where the money is**: not a flat missing-card list but "$28 in 16
cheap cards + Rengar, Trophy Hunter ×3 @ $33", so a $76 gap that is $68 of one card
reads as exactly that. And a composition tag computed from the list's own card types —
`unit midrange` / `spell combo-tempo` / `gear engine` — answers "is this an engine?"
without a human in the loop. When the best pick is a real investment (> $50) and
something two tiers cheaper sits under $15, that gets named as a low-risk first buy.

**Every open deck, by cost** is the same archetypes ranked the other way — cheapest gap
first, one row each. Where it disagrees with Find my deck is the point: the cheapest
thing to finish is rarely the best deck.

`docs/picking-a-deck.md` is the walkthrough: how the ranking is ordered, what each
constraint does, and how to read a row.

**Best cards to get** ranks every card standing between the collection and any
archetype by how many archetypes are short of it. A common wanted by nine decks
outranks the last card of one. This is the buy-anyway list: it ignores which deck
is being built, so it is the right thing to read at a store.

**On the way** lists what has already been bought or agreed to but not yet arrived,
grouped by where it is coming from — a TCGplayer order, a trade, a preorder. The source
is free text and is never parsed; it groups the panel and nothing else. The panel only
appears when something is inbound, and it earns its place by what it does to the panel
below it: a card already in the mail is struck from the hunt list and left out of the
copied shopping list entirely, which is the difference between a list you can read in a
shop and one that makes you buy the same card twice.

**The plan** names a deck to finish, buys its shortfall, re-scores, and repeats
for up to three decks. Within a target, the cards other open archetypes also want
come first, so a plan abandoned halfway leaves the collection better placed than
working down a flat shortfall list would. Copy it, or push the whole thing onto
the wants list.

**Trade or buy** splits that plan against a scanned partner's surplus, which is
the difference between a shopping list and a shopping list you can act on.

Two findings shaped this, and both are worth keeping written down because the
obvious design contradicts them.

**Greedy on an aggregate score does not converge.** The natural implementation is
one pass over cards, each scored by the meta share it unblocks. It fails, and the
failure is structural rather than a tuning problem: any aggregate prefers breadth,
so a card wanted by eight half-built decks always outscores the last card of one,
and "unblocks a deck outright" is a signal that only appears at the final card,
far too late to steer anything. Measured against the real snapshot, that version
spent 29 cards without finishing a single deck. Naming a target first makes
convergence structural. The check in `acquisitionPath` is that the plan finishes a
deck at all — never spending its whole budget without a completion — and that the
target it names is the optimal one under the selected ordering, from an empty
collection, a staples-only collection and a deep one.

**Popularity is a weak signal in this meta, and is treated as one.** 47
archetypes split the snapshot between them and the most-played takes 4.4%, so
ranking by share separates almost nothing, while cards short spans 9 to 44. If a
dominant deck ever emerges, share becomes worth weighting again and that ranking
should be revisited — the ordering lives in `byTarget` and `cardLeverage`.

**Which deck to target is now a choice, not a calculation.** Substituting real gap cost
for the list-price proxy changed the answer badly enough to matter: on one collection the
old ordering picked a nine-card gap costing **$55** over a fourteen-card gap costing
**$4**. Five more cards for fifty-one fewer dollars. Across four test collections the two
orderings pick different targets every time, with $6 to $51 between them.

Money is the constraint you cannot argue with. But fifty-six cards is fifty-six things to
find even when they are commons, and there is no honest rate of exchange between dollars
and that hunting — the same objection that stopped a fabricated per-card price and a
fabricated credibility score. So both orderings are offered, `S.planBy` picks between
them, cheapest is the default, and both numbers stay on screen with a line naming what
the other measure would have chosen.

**`byCost` and `byCards` stay pure.** Cheapest gap first, or fewest cards first, full
stop — because that ordering is also what *Every open deck, by cost* reads, and a
cost-sorted list has to actually be cost-sorted. A blended `score` mode was tried here
and pulled: it turned strength into a smooth dial when for an acquisition decision
strength is a threshold, and it weighted metashare, which is worth roughly nothing to a
collector. Strength now enters through *Find my deck*, which ranks by riftbound.gg's
tier outright.

**Building a stable of decks is a sequence, though, so the *plan* — `byPlanTarget`, and
nothing else — bends near-ties.** Neither adjustment is a fabricated index:

- **Compounding.** A gap made mostly of cards other open archetypes also need is worth
  more than an equally cheap gap of cards unique to one deck, because that money does
  double duty. So within a `COST_BRACKET`-wide price band ($14 vs $16 is a tie, in
  `cards` mode an exact card count) the archetype whose missing cards do the most double
  duty is committed to first. The credit is a real dollar figure — the price of cards
  you were going to buy anyway. It self-scales by phase: early, when the shared cards
  are staples, it pushes staples first on its own; late, when gaps are archetype-
  specific, it fades to nothing.
- **Redundancy.** A deck whose list mostly reprints (≥ `REDUNDANT_FRAC` of its distinct
  cards) one you can already build is a poor use of money however cheap it is, so the
  plan skips it. It is labelled `mostly reprints X` on the list either way.

Both live in `annotateCompounding`; `byPlanTarget` reads them as bucket → non-redundant
→ compounding → `byCost`/`byCards`. `scripts/check.mjs` holds `byCost` to strictly
cheapest-first, `byPlanTarget` to that fuller rule, and the two together: the headline
"best next target" is whatever the plan commits to, so it never contradicts the list
under it.

**The plan will not name a fringe brew.** `establishedArchetypes` marks an archetype
established at four or more distinct lists in the snapshot, or any tournament entry;
`acquisitionPath` targets only those, lifting the gate only if nothing established is
open so the plan is never empty when a deck could be built. Recency would have been the
natural gate, but the snapshot is a rolling 60-day window rebuilt daily, so every
archetype in it reads as "seen yesterday" — list count is what actually separates a
known deck from one person's experiment. 42 of 47 cleared the bar when this was written;
the 5 that did not were starter decks and one-offs. **By 4 October 2026 every archetype in
the snapshot cleared it** (57 of 57), which is the gate correctly finding nothing fringe,
not the gate breaking.

**The history, since the reasoning still holds for ties.**
Against a staples-only collection, 13 archetypes tie at exactly 38 cards short.
Their shares span 0.6% to 4.0%, which is noise; the price of the list each one would
build spans $45 to $301, which is not — and before the representative list was
itself chosen on price, that same tie spanned $63 to $1352. Ranking it by share
picked the most expensive deck in it. Targets are chosen by cards short (or gap
price), then the compounding and redundancy tie-breaks, then share, and the tie is
displayed rather than settled silently: **Everything else, ranked** lists the closest
archetypes with gap, list price and share side by side, and the summary calls out a
deck a card or two further out that costs less than half as much.

Fixing this exposed a second bug worth recording. `scorePool` (the planner) and
`metaArchetypes` (the Meta tab) both pick a representative list per archetype, and
once the planner learned to prefer the cheaper of two equally close lists, the two
disagreed: the same archetype at the same card gap was a $210 list to one and a
$3,586 list to the other. Both now break that tie on price, and the harness
asserts the two agree on every archetype's gap *and* price. The lesson generalises
— any ranking added to one of those functions has to be added to both.

**Per-card prices do exist, and finding them changed the ordering.** I had this wrong
for a while: the deck feed carries only a total per list, and rather than reconstruct a
per-card figure from 480 deck totals over 887 unknowns — underdetermined, with error bars
far too wide to spend money against — the app quoted whole-list prices and said so. But
`api.dotgg.gg/cgfw/getcards` carries `price` and `foilPrice` per printing. The
reconstruction was never needed.

A card is costed by **the cheapest of its printings**, because buildability goes by card
and that is the one you would actually buy. Taking a minimum also happens to immunise
the total against their junk listings — a Calm Rune is offered at $8,888 in foil, and a
nonsense high price can never win a minimum, so no threshold is needed. 1,065 of 1,189
printings carry a price; a total covering one of the other 124 is shown with a `+` to
mark it as a floor.

Then the whole point: a gap can be priced. **Candidate targets** shows what your missing
cards cost beside what the whole list costs, and the difference is the information — a
cheap gap into an expensive list means the chase cards are still ahead of you. The plan
totals itself, each line carries its own cost, and the copied shopping list has prices in
it.

The same valuation feeds the trade matcher. "What of theirs do I need" used to
mean my explicit wants plus the gaps in the five archetypes I was closest to,
which undersold a scan badly: a card someone is giving away can be the last piece
of the sixth-closest deck, or sit in four shortfalls at once, and neither showed
up. Now the whole meta's leverage counts, and rows are ranked by what they unblock
rather than by how many spare copies the partner happens to hold.

The plan's targets are quoted both summed and unioned, because adding shortfalls
up overstates what covering several decks costs. How much it overstates by turns
out to depend on the collection, in a direction worth knowing: from empty, the
targets come to 110 cards summed against 90 unioned, and from a staples-only
collection 76 against 64. From a deep collection it is 27 against 26 — almost no
overlap at all. That is not a bug in the union. A thin collection is missing the staples
every deck runs, so the gaps intersect; a deep one already has those, and what is
left is precisely each archetype's own cards. Overlap is therefore an early-game
saving that disappears exactly when the decks get close, which is the opposite of
what "buy the cards that appear in the most decks" advice assumes.

`metaPool()` is the single definition of which lists count, so the ban toggle on
the Meta tab cannot mean two different things on two tabs.

**The command line uses the same filter.** `scripts/rift meta` prints archetype shares,
and `scripts/rift meta <legend>` one archetype's card play rates and best finishes,
over the lists `metaPool()` would keep. That is the CLI's half, and it matters because
rules and matchup answers are built from there, not from the app. Before it existed,
every hand-rolled read of `data/decks.json` counted lists no one could register: on
2026-10-08 986 of 3,008 rows held a banned card, and half the Diana lists "dated after
the ban" ran Stacked Deck, because `dt` is a posting date and pre-ban events are still
being posted. `check.mjs` asserts the two filters drop exactly the same decks.
**Legal means Standard, not just unbanned.** `banned.json` also carries `standard`, the
sets the Tournament Rules name in §601.3.c, which `build-banned.mjs` reads out of
`docs/rules-full.md` rather than typing. A card is legal only if a card of its name is
printed in one of them (§601.2.a), so reprints count and a set that is printed but not
released does not. Radiance is the case that forced this: in the catalog from 1 October,
released 23 October, and in **226 archived lists** as theory by 9 October, all of which
read as legal while legality meant only "no banned card". When Riot adds Radiance to
§601.3.c and the rules rebuild, the next `build-banned.mjs` run legalises it with no code
change; `check.mjs` asserts the list matches the rules and that it gates in both the app
and the CLI.
**Legal is not post-ban**: a pre-ban list that happened to run no banned card passes.
`--since YYYY-MM-DD` is the stricter cut, dating vouched lists by their *event* in
`data/events.json` and the rest by posting date.

**`scripts/rift bans "Card A" "Card B"` reads a ban before it lands** — or, with no names,
the announced bans `banned.json` carries. It takes meta's pool (legal lists since the
current format's legal date, or `--since`), judged *without* the named cards so it reads
the same before and after they reach `ANNOUNCED_BANS`. Then two halves: each saved deck,
what it loses and what that legend's clean lists run that it does not (clean = none of
the named cards and no never-play card, `lib/avoid.mjs`); and **the whole field**, every
archetype hit with its lists, share, hit rate, vouched hit and lists left, Aurora decks
included and marked opponent-only, then every archetype untouched. Counts, never a
forecast: "left" is what remains of the archive, not next week's field. Checked against
September's bans: Stacked Deck in 23% of Kennen, 18% of Irelia, 22% of Diana.

**Local events come from a different source.** `data/events.json` is riftbound.gg's
registry, which carries a country at most, so a store's events never surface in it. Riot's
store locator (`locator.riftbound.uvsgames.com`) reads a public, read-only API that has
them, and `scripts/rift event <id>` reads it live: the event, every registration with its
final place and record, and the per-round standings, which carry each player's
"deck-defining card" when the store recorded one. **Many stores never do**, and an
unrecorded legend prints as unrecorded. `--scout <ids…>` cross-references the event's
players against other events by locator user id, and `--scout-near [miles]` finds every
Summoner Skirmish within that radius over the previous 60 days through the locator's own
search and prints the recorded local meta. Nothing is cached or committed.
**How much it records, measured 22 Oct 2026** within 15 miles of Sip & Play over 60 days: 387
finished Riftbound events at 49 stores, 4,106 player entries, and a legend recorded for **149
(4%)** — all at Summoner Skirmishes (about a fifth of Skirmish players, at 8 stores; Sip & Play
recorded none in 17 events), none at a Nexus Night. Too thin for a local meta, and why
`data/field.json` reads the online and global field; what the locator is good for is scouting a
registered field by player. Requests are
paced at half a second and back off on 429, so a 58-event scout takes about two minutes.

**Power is in the catalog.** Riot's feed carries it, and `build-catalog.mjs` writes it as
`p`, absent meaning 0. `scripts/rift card`, `deck` and `meta` print cost as Energy then
Power, and `deck` adds the main deck's Power budget. It is a count, not a colour: the
domain it is paid in is the card's own (§135.2.e.6).

## Legends

A deck is built around one Legend, and a Legend needs a champion unit to work: the
game puts a Chosen Champion in its own zone, which cards like Hallowed Tomb
reference. So playability is two questions, not one — the legend, and at least one
unit of its champion — and either half can be the thing you are missing.

**The tab is keyed by champion, not by legend.** You do not set out to play Loose
Cannon, you set out to play Jinx, so the champion name leads every row and the
epithet sits beside it as the cross-reference to Meta and Next, which name archetypes
by epithet. Rows are grouped by which half is missing, because the four states need
different fixes:

| | legend | units | what to do |
|---|---|---|---|
| **playable** | held | ≥1 held | nothing |
| **need a unit** | held | none | buy any one of the units listed |
| **need the legend** | not held | ≥1 held | buy the one legend printing named |
| **need both** | not held | none | both |

"Need a unit" is the state worth watching, and the only one the tab badge counts: you
own the card and cannot use it. The two wants buttons follow the split — missing units
go on at a full playset, a missing legend at one copy, because a deck runs exactly one.

A legend counts as held at **one copy of any printing**. The three-copy playset target
the rest of the app uses does not apply.

It is nearly one legend per champion, and the grouping has to survive the exception:
**49 legends over 48 champions**, because Master Yi has two — *Wuju Bladesman -
Starter* and *Wuju Master* — sharing all four of his champion units. Holding either
legend makes him playable, so the champion is the row and both epithets ride on it.

The **48 champions with units but no legend** (Tryndamere, Caitlyn, Vayne, …) are left
out, with a line saying so. Nothing about them can ever become playable, so a verdict
column would read the same forever.

The first thing worth checking was whether any legend has no champion unit printed at
all. **None does.** All 49 have between two and four, and every one sits inside its
legend's own domains, so no legend is unplayable on paper — which is why the tab is
about ownership. The check still asserts it, so a future set that ships a legend
without one surfaces instead of the claim quietly going stale.

### Two bugs this uncovered

**Legend printings did not fold, so every gap was inflated.** `identityOf()` folds
variants by set plus base collector number, which reaches an alt art because `066a`
sits beside `066`. A legend's signature and overnumber are printed at a different
number entirely — `UNL-189` is base Bashful Bloom and `UNL-230*` is its signature —
so nothing numeric could ever join them. Owning a legend therefore failed to satisfy
a deck citing another of its printings: **74 of 490 decks across 31 archetypes
reported a missing legend even when you owned every base legend printed.** 45 of 51
legend names were spread across more than one identity. Legends now fold by name,
the way runes already did, and `scripts/check.mjs` asserts the count is zero.

**One legend was counted as two archetypes.** riftbound.gg writes
`Champion - Epithet` where Riot writes the epithet alone, so *Lillia - Bashful Bloom*
and *Bashful Bloom* are the same card — identical type and domains — that the Meta
tab listed as two archetypes competing against each other in the same cards-short
tie. Same for *Ivern - Green Father*. The ban page already showed this quirk
(`Draven - Vanquisher`); the Secret Garden promos bring it into the catalog itself.

### The dash naming, and why it cannot be guessed

The fold is data-driven, because the same separator marks something else entirely.
`Wuju Bladesman - Starter` is a real, distinct legend and the highest-share
archetype in the snapshot; stripping its prefix would delete it. So for a name
containing `" - "` there are two candidate readings, and one is accepted only if it
names a card that actually exists:

- swap to comma form — `Vi - Destructive` → `Vi, Destructive` (the Arcane Box Set units)
- take the tail — `Lillia - Bashful Bloom` → `Bashful Bloom` (the Secret Garden legends)

`Wuju Bladesman - Starter` yields neither `Wuju Bladesman, Starter` nor `Starter`, so
it stays put. Across the catalog this merges exactly the eight cards it should — six
Arcane units that already exist under a comma name, two Secret Garden legends — and
leaves all four `- Starter` legends alone. Roster: 51 names, 49 legends, each with a
base printing.

### Resolving the champion

The champion is a tag, but the tag list mixes champions with regions and races, so it
has to be picked out. A champion is a name that cards are named *after*: `Jinx, Rebel`
makes Jinx one, while `Zaun` and `Yordle` never appear before a comma and never
qualify. Only the prefix counts and not the whole card name — a token is named plainly
`Bird`, and admitting bare names let Bird pose as the champion of the Shurima bird
units, which is how *Emperor of the Sands* briefly looked like a legend with no
champion unit in the game.

Two further details are load-bearing:

- **A unit is filed under every champion it is tagged with, not one picked from the
  list.** Tag order carries no meaning: `Azir, Ascendant` is tagged `Bird, Azir,
  Shurima`. Asking a unit "who is your champion" and taking the first answer filed
  both Azir units under Bird. Membership is the question, not extraction.
- **Tags beat names.** `Yi, Honed` and `Yi, Meditative` are tagged `Master Yi` but
  named "Yi, …", so matching on the name prefix alone would miss half of Master Yi's
  four champion units.

Cards from products Riot does not publish carry **no tags at all** — all 25 entries in
`data/extras.json` — so those fall back to their own name prefix.

Legends are excluded from **Spares** for the same reason runes are, from the other
direction. A deck runs exactly one, so every copy past the first looks spare, and now
that printings fold, holding a base plus a signature plus an overnumber reads as three
copies of one card. Those extras are chase printings, not trade filler.

## Finishes, and foil-only printings

Riot does not publish finishes, because a foil is a print treatment rather than a
separate card. That is why Normal and Foil are separate counts on each printing here.
It also means the app could not tell that **512 of 1,189 printings only exist in foil** —
champion cards, signatures, showcases, alt arts, most of the interesting half of the
game — so a Normal count on one of them is a typo rather than a card.

`build-catalog.mjs` now enriches the catalog from riftbound.gg's card database, which
carries `hasNormal` and `hasFoil` per printing, and writes `fo: 1` on the foil-only
ones. Only the unambiguous case is recorded: their flag disagrees with their own price
data on a few dozen promos, which is the difference between "this finish does not exist"
and "we have no listing for it", so the flag is only set where a foil-only marking and a
zero normal price agree. If that fetch fails the catalog ships without finish flags and
says so, and the app claims nothing.

The Import tab then names any printing holding a Normal count it cannot have. Nothing is
corrected automatically, and that is deliberate: **import replaces owned counts on every
pull**, so a local fix would be silently undone on the next one and the app would
quietly disagree with its own source forever. The real fix is at riftbound.gg, so the
panel exists to name the rows and there is a copyable list. "Record as foil" is offered
for when the numbers need to be right in the meantime; it moves the finish rather than
choosing a new total, because the copies exist and only the finish was wrong.

One case it cannot catch, for a reason worth knowing: a foil-only printing Riot does not
publish at all. `VEN-R02a` is a foil-only alt-art Calm Rune absent from the gallery, so
the importer attributes its copies to `VEN-R02`, where a Normal count is perfectly legal.
The import report already lists such fallbacks under "Matched to the base printing" —
that is the only place they show up.

## Performance

An audit of where the time goes turned up that **every `render()` cost 150–440ms on
every tab**, and that the cost grew linearly with the deck archive. Three causes, all
now fixed, and the fixes matter more than the numbers because two of them were on a path
to making the app unusable rather than merely slow:

**Deck requirements were re-resolved on every render.** Resolving a list means a
`matchRow` call per card, and `evalDeck` was doing it afresh for all 480 decks whenever
Meta or Next rendered. Requirements depend only on the deck and the catalog, never on
what is owned, so they are now computed once per deck and kept, along with each deck's
ban status. `metaArchetypes` went from 121ms to 4ms.

**The tab badges recomputed the whole meta.** Badges refresh even when their own tab is
shut, so `metaArchetypes` was being paid on every render of every tab. The badges only
need each archetype's gap, which `scorePool` already gives more cheaply, so they use
that. The checks compare the exact figures the badges display against the tabs' own,
since the two now travel by different routes.

**News matching rebuilt the champion roster per post.** 94 posts times a 48-champion
roster made rendering the feed the slowest thing in the app at 294ms. Champion *names*
come from the catalog and never change with ownership, so they are indexed once.

| | before | after | at 8× the archive |
|---|---|---|---|
| `metaArchetypes` | 121ms | 4ms | 39ms |
| `render()` on Next | 231ms | 36ms | 220ms |
| `render()` on News | 436ms | 68ms | — |
| `render()` on a cheap tab | 175ms | 4ms | 12ms |

At eight times the current deck archive the app is now faster than it was at one times.
Catalog growth was never the problem: the legend and champion rosters stay under 5ms
even at 1,964 printings, so a new set costs nothing.

Every one of those caches is collection-independent, which is what makes them safe.
They are dropped in `buildNameIndex()` and `loadBans()` — the two things that can change
the answer — and the invalidation lives there rather than at the call site, because the
first version wired it into `boot()` and a test that republished the catalog another way
caught the stale result immediately.

Payload is 195KB gzipped for the whole site, data included, which is not yet worth
optimising.

## Checks

```
node scripts/check.mjs            # the engine
node scripts/check.mjs --max-age  # ...and whether the data is still current
```

Runs the archived old app's script (`old/index.html`) in node with the DOM stubbed out and asserts against the
real catalog and the real deck snapshot. No dependencies and no build step, same as
the rest of `scripts/`.

`--max-age` is the one assertion that is about the files rather than the code. Every
other check passes just as happily against a snapshot from three weeks ago, which is
precisely the state a dead cron leaves behind, so the flag measures each committed
`generatedAt` against the app's own `FRESH_LIMITS` and fails on anything past `bad`.
It reuses those thresholds rather than inventing a second set for CI, because `bad` is
already the line at which the page stops calling its own output advice. It is opt-in
so that a stale local checkout does not fail the everyday run; the daily workflow
passes it *after* committing, so a source that has been rotting for a month raises the
alarm without holding back the data that did refresh.

It exists because the bugs in this app have not been the kind you spot by reading. An
acquisition path that looked perfectly reasonable spent 29 cards without finishing a
single deck. Two functions quietly disagreed about which list an archetype was,
pricing the same deck at $210 and $3,586. Owning a legend failed to satisfy a deck
citing another of its printings, across 74 decks. All three were invisible until
measured, and all three are now asserted, along with the naming fold, champion
resolution, the plan's invariants, and every view rendering across five synthetic
collections — including one that owns every legend and no units, which is the only
way to reach the need-a-unit state the Legends tab exists to report, and one that
owns every unit and no legend, which is the only way to reach its mirror.

Compounding and the fringe gate have their own block: the gate matches its list-count
rule, is not vacuous (a synthetic one-list, no-placing archetype added to the snapshot
is excluded while every real verdict holds; the live snapshot is allowed to have nothing
fringe in it), the compounding credit is zero for a gap nothing
else shares and never exceeds the priced gap, redundancy flags a full reprint and not a
different list, `byCost` is strictly cheapest-gap first and `byCards` strictly
fewest-cards first, `byPlanTarget` adds the bucket → non-redundant → compounding rule,
and on Next the ranked list is cheapest-first while the headline target equals the
plan's first target.

The tier list has its own block: `tiers.json` is well-formed, tiers run (S,) 1..N and
ranks 1..k with no gaps, each entry's `label` matches its number, the cited report is for
the list's own set, the champion join lands only on played archetypes and resolves at
least three quarters of the list, Master Yi's played legend comes back at Tier 1, Meta renders the raw list
with its report link, and the Next panel's rows are ordered best-tier-first.

Several of the assertions are about layout rather than correctness, because the first
Legends tab was unreadable: it rendered a full-height card per legend, 51 of them and
970 lines of text, to convey an answer that was two rows long, and it listed the same
legend twice because "held" is a superset of "held but unfieldable". So the checks now
require that the four states partition the champion roster exactly once each, that
each champion appears in exactly one bucket on the page, that the champion name leads
every row, and that panel count is fixed by the layout instead of growing with the
roster.

## Why Meta and Next split the way they do

They used to overlap: both ranked archetypes against the collection, so the same question
got answered twice and neither did it well. Measuring the three sections Meta owned across
five collection sizes settled it.

| | Ready | Close (5-card default) | Ideal |
|---|---|---|---|
| empty / thin / mid | 0 | 0 | 12 |
| deep | 0 | 11 | 12 |
| owns every printing | 47 | 0 | 12 |

**Ready was empty unless you owned literally every printing**, and it led the tab.
**Close returned nothing at its default threshold** at any realistic collection size.
**Ideal was always exactly 12 rows** ranked by a share signal that maxes at 4.4%, and it
never reacted to the collection at all — the same list forever.

So Ideal is gone, replaced by a collection-independent popularity table that reads
honestly: only 3 of the top 12 archetypes have any tournament record, and among those the
field sizes run 14, 50, 151, 216. The collection-relative sections moved to Next, where
they have since collapsed into **Find my deck** (tier-ranked, budget-lensed) and **Every
open deck, by cost** (the same set, cost-ranked). The tab badge Meta used to carry is
gone too: it showed a buildable count that is zero at every realistic collection size,
which is a permanent untruth in the tab bar.

The budget on Find my deck is measured in dollars, because a card threshold compresses
this set and money spreads it out. It uses a `nearSpend` key rather than the old
`closeThreshold`, since a stored `5` reinterpreted as `$5` would silently select almost
nothing — and unlike the old threshold it is *soft*: it greys what is over, never hides
it.

Panel count is held down deliberately: a generous threshold once put twenty full panels
on Next and owning every card put fifty-three, the wall the Legends tab had to be rescued
from. The checks cap Next at 16 panels and Meta at 5, so it is fixed by the layout rather
than growing with the archetype count. The consolidation into Find my deck took Next from
thirteen panels to six at a normal collection.

## Freshness

Every recommendation here is a claim about the current meta, and it is only as good as
the snapshot behind it. The app used to print the date the snapshot was taken and never
work out how long ago that was, which meant a three-month-old file recommended a dead
meta with total confidence.

`.github/workflows/refresh.yml` now rebuilds all seven data files daily and commits
them. Pages serves this repo directly, so the commit *is* the deploy — no build step
and no other infrastructure. Commits carry a one-line summary of what moved, so the
history reads as a changelog rather than 365 identical entries.

**Each source builds independently, and one of them breaking does not cost the other
five.** Every builder writes its file in a single `writeFile` at the end of `main()`,
so a failure anywhere before that leaves the previous copy byte-identical — which
means the job can keep the last-good file and commit everything that did refresh. It
did not always work that way: the tier-list scrape ran before the verify step, so a
redesign of a WordPress page would have aborted the run and frozen the deck snapshot
along with it.

Failures are graded, because they are not the same failure.

| | commits | job | issue |
|---|---|---|---|
| a source fails | the rest | green, warned in the summary | — |
| a source is past its shelf life | yes | **red** | opened |
| `check.mjs` fails | **nothing** | red | opened |
| every source fails | nothing to commit | red | opened |

A single broken source stays green on purpose. The last-good file keeps its old
`generatedAt`, so the age indicator below goes amber at ten days and red at
twenty-one on its own — ten days of runway before anything is actually wrong. Going
red on every transient 5xx from a public API would only train me to ignore the
alarm. `check.mjs` failing is the opposite case and still commits nothing at all:
every source is a public endpoint that can change shape without warning, and stale
data that works beats fresh data that lies. Anything that does go red opens a single
tracking issue, and the next clean run closes it.

Two smaller things the cron needed. **It runs twice a day, at `17 11` and `47 19`,**
because a single daily slot is not a schedule you can rely on: GitHub's cron is
best-effort, delaying runs under load and dropping them silently, and the first slot
this workflow ever had came and went without firing. Two attempts eight hours apart
turn a missed day into a late morning. The odd minutes matter for the same reason —
every `:00` cron on the platform is queued at once and the overflow is shed. The second
run cannot double-post: the commit step only commits when a file actually changed and
`generatedAt` is date-only, so a same-day rerun either picks up decks posted since the
morning or reports nothing to commit. And GitHub disables a scheduled workflow after 60 days of
repository inactivity while pushes made with `GITHUB_TOKEN` do not count as activity,
so this cron cannot keep itself alive; setting a `REFRESH_PAT` secret attributes the
daily push to a user, which does. Unset, it behaves as before.

Automation makes surfacing the age *more* important, not less, because a cron that
quietly stops looks exactly like one that is working. So `dataAge()` computes the age
of each file and the masthead carries an indicator beside the sync dot, amber and then
red as things rot. Meta and Next each say so above their output, since those are the
two tabs whose answers are worthless when the snapshot is old.

Thresholds are keyed to how fast each thing actually moves. riftbound.gg publishes a
meta tier list weekly, so the deck snapshot and `tiers.json` both warn past 10 days and
shout past 21. The card catalog only changes when a set drops, so it gets 60, or it
would cry wolf every fortnight.

## News

`data/news.json` is riftbound.gg's own posts. The endpoint is
`api.dotgg.gg/cgfw/getposts`, and two things about it are worth knowing before touching
it.

**It ignores the `game` parameter.** Asking for riftbound returns the entire DotGG
network — GTA 6, Path of Exile, Honkai, Marvel Snap, thirty-odd sites — so the filter on
`source` does the real work and the page count is set by how far back you want to reach
rather than how many posts you want. Eight pages is 1,600 posts fetched to keep 94,
covering February to August, tagged News 31, Events 22, Metagame 18, Legends 15, Guides
4, Sets 2, Rules 2.

**`post_content` is always empty.** There is no body text to be had, only the title, the
date, the tags and `post_name`, which is the full URL. So this links out rather than
reproducing anything.

The feed is the least interesting part. The joins are the point:

- A post tagged **Legends** is a guide to one champion, so it appears on that champion's
  row in the Legends tab. 15 of the 48 champions have one.
- **Metagame** and **Events** posts appear on Meta as an outside reading to check the
  computed one against — this app infers the meta from deck lists, they watch the events.
- **Sets** and **Rules** are the two tags that mean our own data is about to be wrong, so
  a recent one becomes a banner and the tab badge counts them. It is earning its keep
  already: Set 6 and Set 7 spoiler posts are both live, which means the catalog will need
  rebuilding.

Champion matching happens in the app, not the build script. Resolving
`Vex - Gloomist Guide` to a champion needs the same name fold `identityOf` uses, and a
second copy of that logic would drift the way the deck parser nearly did. So the script
ships raw titles and the app joins them against the live roster.

Their titles come in two shapes, both real — `Jayce, Defender of Tomorrow - Best Decks
& Synergies` and `Vex - Gloomist Guide - Best Decks & Cards` — so the parse takes the
head, strips a marketing tail, tries `champion, legend` and falls back to champion
alone. The check asserts **all 15** Legends posts still resolve, so if they change
convention it fails loudly instead of quietly dropping every guide link.

## Tournaments

`data/events.json` is the tournament archive from `api.dotgg.gg/cgfw/gettournaments`:
30 events, May to August, with player counts. Deck entries already carried an event name
and a finishing place but nothing about how big the event was, so a 9-player local and a
433-player major weighed the same. The join was by exact event name until 27 Oct 2026, when a
store's weekly series reused one name for three runs (LDXP Sacramento's Radiance-Win-A-Case:
63, 25 and 38 players) and 13 decks were given another run's field. The feed names the run by
`tournament_slug`, which is the archive's `slug`; decks now keep it as `es` and join on it
(`eventIndex` in `build-decks.mjs`). A deck without a slug joins by name only when one run
uses that name; anything else stays unsized. The app's credibility counts runs, not names.
The checks assert both, because if the join breaks the credibility numbers silently go wrong.

Making the join possible is how the real problem became visible. Of 480 decks only **38
are tournament-flagged**, covering **12 of 30 events** — 1,567 of 2,615 players. Convergence
#2 (257 players) and CCS $25,000 Qualifier #3 (243 players) contribute nothing at all, and
only **9 of 47 archetypes** have any tournament evidence whatsoever. That gap is upstream
and cannot be closed here, so Meta states it rather than implying it away.

### Results the flag does not carry

Upstream's `is_tournament` flag covers 38 of 481 lists, and **every one of them is from
July**, before the Aspirant's Climb ban. Meanwhile **49 lists announce a result in their
own title** — "Ornn Wins Barcelona RQ", "Sivir Top 8 S4 Beijing City Challenge", "Renata
Glasc Top 128 Nanjing Regional" — and *not one of them is flagged*. So the app read a
genuine Top 8 as an anonymous brew, and 15 archetypes that had "no tournament record"
had in fact placed.

`build-decks.mjs` now parses those titles into `cp` (claimed place) and `ce` (claimed
event). **It is a second and weaker class of evidence, never merged into the first**, and
the checks enforce every part of that:

- A list can carry a record or a claim, never both — the parser only runs on lists
  upstream did not flag.
- A claim **never gets a player count**. Zero of the 47 events named this way appear in
  `events.json`, and inventing a field size to fill the column would be exactly the
  made-up number the credibility figures refuse to be.
- It is labelled a claim everywhere it is shown. Meta reads `claims top 16 · unverified`
  in amber where it used to read `no tournament record`; Find my deck marks a row
  `claims top 8` only when there is no verified finish to show instead.
- The parser is boundary-anchored, so "Twinstoke" and "Winston Control" are not read as
  wins, and the checks assert both the yield (a collapse to zero means upstream renamed
  something) and that every parsed claim is traceable to a result phrase in its title.

What this buys is one distinction: the difference between *no evidence* and *says it
Top 8'd, unverified*. That is the difference between a deck the ranking ignores and one
it merely cannot rank — and it does **not** feed target selection, for the same reason
credibility does not.

One honest limit. The deck snapshot is a date-ordered window, so a list posted at event
time falls out as newer brews are published; the Sivir list that prompted this was in the
snapshot one morning and past the edge by the afternoon. Claims are captured while a list
is in the window, and the archive in `history.json` is what will eventually remember them.

Credibility is deliberately **not a score**. A weighted number would need a made-up
exchange rate between players and recency, and an uninterpretable figure is worse than a
crude one you can argue with — the same reason there is no per-card price anywhere in this
app. Instead: how many distinct events an archetype turned up at, how many players sat
behind them, and when the last one was. Players are summed over distinct *events*, not
decks, because three lists out of one 433-player event are one event's worth of evidence
and summing per deck would claim 1,299 players of support.

Two honest limits on that number. It measures the size of the room, not how well the deck
did — one entry in a 433-player event finished #158, so the finish is shown beside it. And
it does **not** feed target selection: `byTarget` stays cards short (or gap price), then
the compounding and redundancy tie-breaks, then share. Any tournament entry does lift an
archetype past the fringe gate in `acquisitionPath`, but that is a yes/no on "is this a
real deck", not a weighting of how well it did. Changing the primary ordering to weight
performance is separate work with its own measurement.

### Riot's Top Decks

`data/decks.json` only knows the tournament lists someone uploaded to riftbound.gg.
RQ Los Angeles, the last RQ of 2026, had **3 of its 8 Top 8 lists** there and not the
winner's (Rengar). riftdecks.com and Mobalytics carry full standings but sit behind
Cloudflare and refuse a script. Riot's own "X's Top Decks" article is the primary
record anyway, so `scripts/build-topdecks.mjs` reads that (found by slug: anything under
`/news/organizedplay/` naming *top* or *best* decks — Riot has titled them both
"Los Angeles' Top Decks" and "The Best Decks out of Bologna", and the second wording was
skipped until Nov 2026; each event carries a `city` read from either wording, which is
what the consumers join on; an article that does not read as real decks — under 95%
legal lists, or a legend the catalog does not know — is skipped into `skipped` rather
than shipped, and `check.mjs` fails if a skip is from the last 60 days, so a new layout
is loud while RQ Bologna's, Feb 2026, stays out quietly): every Top 8 list and the best
finisher on each legend, each with its **overall ranking** and its **rank among that
legend's players** (`legendRank: [1, 92]`), as text.

Most articles also carry a table of how many players brought each legend to **Day 1**
and how many of those made **Day 2**. That is the most useful number Riftbound
publishes: Day 2 share over Day 1 share is a conversion rate, a read of how a deck did
against the real field rather than how popular it was. LA: Kennen was 8.4% of Day 1
and 17.0% of Day 2.

What the articles do not say, the file does not say. `published` is the article's date,
not the event's. `day1` and `day2` are sums of Riot's table, not announced attendance.
Placings below the ones Riot printed do not exist here. Riot's markup changes between
articles (four layouts in nine articles: labels with and without `&nbsp;`, colons inside
and outside the bold, one card per paragraph, legends printed without a count), so
`check.mjs` asserts meaning: ≥97% of lists are legal 39 + champion / 12 runes / 3
battlefields (the rest are Riot's own typos, kept as printed), every legend and ≥99% of
card names resolve, the latest three events each have a full Top 8, and every field-table
row resolves to a legend ("Master Yi, WB", "Renata", "Kai'sa").

## Tiers

The deck snapshot answers "what is being played" and the plan answers "what is the
cheapest next step", but neither answers "which decks are actually good" — and this app
refuses to invent a strength score for that. So it borrows one. riftbound.gg publishes a
**curated tier list (S, then 1-N), per Legend, weekly**, and `data/tiers.json` is that list.

```
node scripts/build-tiers.mjs
```

**It is a scrape**, and the most brittle input here — their tier list is a WordPress
page with no API. Since Radiance the page carries two lists, under `<h2>Radiance
Metagame</h2>` and `<h2>Vendetta Metagame</h2>` (last set's, kept for reference); the
parse reads the first, and that heading names the set. Inside it, it keys on
`<strong>Tier N</strong>` / `<strong>S Tier</strong>` markers and `<figcaption
class="wp-element-caption">` blocks, one per Legend in rank order. **Tier S is stored as
`tier: 0`** so numeric sorts still put it first, with `label: "S"` for printing (`"1"`,
`"2"`… otherwise). The cited report is the highest week *for that set* only. If the fetch
fails, fewer than 20 legends come back, or a `<strong>` names a tier the parse does not
know, the script writes nothing and exits non-zero instead of shipping a half-read list.
`check.mjs` asserts the shape, the citation and the join.

The S tier is the case that taught this: from 5 to 10 Nov 2026 the parse anchored on the
first "Tier 1", skipped Riven in S Tier, and cited Vendetta week 4 for a Radiance list.
Only an unrelated fixed count (`>= 25` joined, against a list that had shrunk to 21)
stopped it shipping.

Writing nothing is what makes this survivable. The daily job treats each source
separately, so a redesign of their page costs the tier list and only the tier list:
`tiers.json` keeps its last-good copy, the other five files still refresh and commit,
and the age indicator turns amber after ten days without the deck snapshot going down
with it. This is the most brittle input in the project, and it is no longer the one
that can stop everything else.

**The join is by champion.** riftbound.gg names Legends plainly — Kennen, Master Yi,
Kai'Sa, Rek'Sai — which is how the Legends tab names them too, so `tierByArchetype()`
maps champion to archetype through the legend roster, matching on letters only so a
stray apostrophe does not drop a row. Master Yi has two legends in two different tiers
(Wuju Bladesman is Tier 1, Wuju Master is Tier 4); the epithet parsed from each tier
entry's guide-page slug picks the right one. Only legends someone is actually playing
are mapped — ~46 are ranked and a dozen have no list in the snapshot at all. In the
current data 44 of 46 resolve.

**Two placements, matching the Meta/Next split.** Meta shows the raw list, grouped by
tier, each champion linking to its riftbound.gg guide, cited and compared to nothing.
Next crosses it with the collection in **Find my deck** (see *Next: what to acquire*):
sorted tier first, then buildable, then by gap cost, with a soft budget, an "only
legends I own" filter and a "won't buy" list layered on. This is the thing the
cheapest-gap plan structurally cannot show — a Tier 1 deck twenty cards and $300 out
never surfaces as a next step, but it is the deck you might actually be saving toward.

Freshness: tier lists move weekly, so `tiers.json` warns past 10 days and shouts past
21, the same as the deck snapshot.

## Movement

Every other view answers "right now", which was the honest thing to do while the data
was refreshed by hand and might be three months old. The daily workflow changed that:
it writes a dated snapshot every morning and nothing read yesterday's. So Find my deck
could rank a Tier 1 deck three hundred dollars away and say nothing about whether it
was climbing or dying, which is half of the decision to start saving for it.

```
node scripts/build-history.mjs
```

`data/history.json` is the archive, appended at the end of the daily job. It fetches
nothing — it derives today's row from `decks.json` and `tiers.json` and is idempotent by
date, so the evening run corrects the morning's row rather than sitting beside it. Each
row also records `f` and `l`, the earliest and latest deck date the snapshot actually
covered, which is not the same as the window it declared: `check.mjs` compares one
build's range against the next so a wholesale replacement of the archive cannot pass as
a refresh.

**Mining the answer back out of git does not work, and that is the whole reason this
file exists.** The oldest deck snapshot in the archive holds 250 decks against today's
475, and it predates the Vendetta-aware rewrite of `build-decks`. Diffing the two says
Blade Dancer fell from 13.6% to 2.9%, which is not a fact about Blade Dancer — it is the
sample doubling and the method changing underneath. History has to be captured
deliberately, with the method recorded beside the numbers, or it measures its own
construction.

Two rules follow, and both are asserted:

- **Store inputs, not conclusions.** Rows hold legend codes and deck counts, never
  archetype names or shares. Folding a legend to an archetype needs the catalog and the
  name index, and that fold has changed twice; a row storing the output would have
  frozen whichever version was current the day it was written. The app folds at render
  time, so history follows the code. All 93 recorded legends currently resolve.
- **Record the window.** Every row carries the `days` figure `build-decks` ran with, and
  rows whose windows differ are never compared. A changed window moves every share at
  once and would read as the entire meta shifting.

Comparisons are in **shares, not counts**, for the same reason: the snapshot size moves
on its own. The checks assert this directly — a synthetic pair whose counts double while
shares hold still must report nothing moved. Two days must also be at least
`MOVE_MIN_DAYS` apart, because a snapshot samples what people happened to post and
yesterday-to-today is noise.

Legend codes are interned into a shared array with rows positional against it, which
keeps a year of daily rows near 90KB rather than 365KB. Tier lists move weekly, so they
are appended only when they actually change.

Two placements, matching the Meta/Next split. **Meta** gets a MOVEMENT panel: rising and
falling archetypes between the two compared days, and tier changes week over week, each
column capped at six rows so the panel stays fixed by the layout. **Next** gets an inline
chip beside each archetype on Find my deck — a trend earns a marker inside an existing
row, never a row of its own. Until the archive is long enough the panel says how many
days it has rather than rendering empty, because a recorder that has not yet earned a
conclusion should say so.

## The meta

`data/decks.json` is a snapshot of what people are playing right now, from
riftbound.gg's public deck API. Refresh it whenever:

```
node scripts/build-decks.mjs [--days 60] [--max 700]
```

**It accumulates rather than replaces, because one crawl can no longer see 60 days.**
The API caps a result set at roughly 26 pages, about 780 rows, and since a bulk import
on 2026-09-23 stamped 720+ tournament decks inside five minutes the feed now produces
that many rows in under two days — where in early September the same crawl reached 59
days at about seven decks a day. So a crawl is a sample of the last 48 hours, and one
run replacing the file is how the archive went from 1,226 decks to 810 with every
request returning 200 OK. Committed rows are kept and fetched rows merge over them by
slug, the same append-and-merge `build-events.mjs` adopted when `gettournaments`
paginated underneath it. The window still applies to the union, so rows age out at 60
days rather than accruing forever. A 60-day archive now has to be assembled a day at a
time; its depth is a function of how long this has run since the change, which `span`
reports rather than papers over.

**A run that is not committed is a hole, so the crawl closes it.** The file only grows by
carrying what was committed. From 5 to 10 Nov 2026 an unrelated tier-list check failed
every run, every crawl was discarded, and the first green run reached back only to 8 Nov:
5–7 Nov, the Regional Championship weekend, held 47 decks against ~250 on a normal day.
So when either crawl stops on its cap before reaching the newest committed deck, the gap
is walked again **one domain at a time** (`color: [dom]`): every list has two domains, so
six filters cover every list, each sees about a third of the feed, and each reaches ~3×
further back under the same cap. It is paced slower than the main crawl (its first run at
400ms drew 429s), and a backfill that fails stops and keeps what it had — it never fails
the build. A normal run reaches the frontier and makes no extra request.
`crawl.backfill` records what it did. To repair a hole that is already committed, run
`build-decks.mjs --backfill-since YYYY-MM-DD`, or the workflow's `backfill_since` input.
(`leader` filters nothing — every row's `leader` is empty — and `hascrd` works but needs
every legend printing.)

Three fields exist to keep the file honest about itself. `window` is *declared* —
computed from the newest deck and the day count, which is why the file went on
advertising 60 days while holding one. `span` is *measured* from the rows present, with
`span.dates` counting how many distinct dates they carry. `crawl` records pages read,
rows returned, how many were already seen and why the walk stopped, so a crawl that
truncated at `--max` or ran into an unstable ordering says so on a green run rather
than only when something downstream breaks.

It draws on two sources deliberately, because neither is enough alone.

**Popularity comes from recent public decks.** There are hundreds from the last
few weeks and three quarters of them play Vendetta.

**Credibility comes from tournament entries**, which carry an event and a
finishing place, the only hard evidence a list is good. They lag badly: the whole
tournament archive is 452 decks and 329 of them come from one event in May,
before Vendetta existed. Building the meta from tournament data alone produced a
snapshot where Vendetta appeared in 10% of decks, which is what prompted the
rewrite. The script now warns if the newest set is under-represented, since that
is the shape of the mistake.

Two filters earn their keep. Clones: 248 of 450 public decks were named
"... - copy" and 450 lists collapsed to 303 distinct fingerprints, so counting
them raw measures copying rather than play. And size, because a half-built brew
is not a deck.

Decks are grouped into archetypes by their Legend, and each archetype is shown as
whichever of its lists you are closest to finishing. Three details matter and are
easy to get wrong:

- **Deck lists use code forms the gallery does not.** `OGN-202-P` is a promo
  printing, `UNL-230-STAR` a signature spelled out, `OGN-263-a` a hyphenated
  variant suffix, and `OGN-166` omits the denominator entirely. All fold to the
  base card. The parser is duplicated in `scripts/build-decks.mjs`, `lib/collection.mjs`
  (the site's import) and `old/index.html`, and must stay identical across them, or
  the snapshot resolves cards the app cannot.

- **Buildability goes by card, not printing.** An alt art, signature or
  overnumber satisfies a slot calling for the base card, so a list citing
  `UNL-113A` is covered by owning `UNL-113`.
- **Basic runes count by name.** Fury Rune is Fury Rune whether it came from
  Origins, Unleashed or Vendetta. Tournament lists lean on this: nine copies of a
  single rune is normal, and matching runes by printing would report every deck
  as impossible.

When nothing is within the threshold, Close shows the five shortest paths anyway
and says so, because an empty section teaches nothing.

## Import

Piltover Archive is the source of truth for what I own (since 24 Oct 2026). This tool
mirrors it and adds what it does not do. Every import replaces the owned counts, so a
correction over there lands here too, while Want, Trade and On the way are left alone
because they exist only in this tool. Re-importing the same data is a verified no-op.

**Why Piltover, and what it cost.** riftbound.gg was the source until 24 Oct 2026, with
Piltover kept as a carbon copy by a merge file. Piltover is the one more of the community
uses, and making it the source leaves one place to enter cards and nothing to keep in step.
The price is the foil split: Piltover's public collection has one count per printing, so
every copy now reads as normal and the foil-only typo check went with it. Deck checks and
"to get" never read the split. Per-set rune printings fold into the base rune the same way.

On the way is the one field an import does more than preserve: a rise in a card's owned
count is a copy arriving, so the inbound record is reduced by exactly that much and the
import reports what landed. That is the whole reason the field can be trusted — nothing
on that list is ticked off by hand, and a card bought outside the app still clears itself
once Piltover knows about it.

Three ways in, in order of how little work they are:

1. **Automatic.** The site pulls `worker/`'s `/piltover` every time it opens (Collection →
   Import, "Pull every time the site opens", on by default). It writes the row only when
   something changed, refuses an empty collection or anything that isn't Piltover's, and
   holds back a pull that would drop more than half the cards until "Apply anyway". See
   `worker/README.md` for why a proxy is needed at all.
2. **A file.** A CSV from Piltover, riftbound.gg or TCGplayer, or riftbound.gg's JSON.
   With pull-on-open on, the next visit puts Piltover's counts back, which the page says.
3. **Paste.** Drop either straight into Collection → Import.

A Piltover pull is compared by each printing's total, so the first one, which moved every
foil count onto normal, read as no change at all. Gains are banked by total too.

Matching tries the most specific key it can: a card id, then set plus collector
number, then a bare name. Everything normalizes, including zero-padding, letter
suffixes, stars, and the letter-prefixed token, rune and promo codes, so
`OGN-066a/298`, `ogn-066a-298` and `OGN` + `066a` all land on the same printing.
A bare name resolves only to base printings, so a plain "Fury Rune" never silently
becomes the alt art. A printing Riot does not publish at all falls back to the
same-numbered base card, and the report says which rows did that.

Rows that match nothing are listed rather than dropped. The expected cause is a
card the catalog cannot know about: the **Arcane Box Set**, or a set Riot has
announced but not released. Piltover's and riftbound.gg's catalogs are larger than
Riot's gallery for exactly that reason.

### New product: the intake

Opening product (a Pre-Rift kit, boosters) goes in like everything else, with one check after:

1. **Add it on Piltover Archive.**
2. **Open the app** (it pulls), then run `scripts/rift intake <champion>` or ask Claude to check
   the scan. It reads the list of new copies to file, which already holds every copy gained since
   the last clear, and prints how many copies landed (compare with your stack), the champion pack checked
   card by card against `lib/kits.mjs`, scans worth a second look (another set, three of one
   rare, alt arts and promos), and where each copy goes: playset box by domain, bulk past the
   playset, legends, signatures and battlefields to deck pieces. It never writes.
3. **File the cards, then Clear the list** (Collection → Import → New, to file).

The Heimerdinger promo is `RAD-132-P` on riftbound.gg; the catalog here has only the base card,
so it counts as one.

## Bans

Riot's gallery carries no legality data at all, so the ban list comes from
riftbound.gg's card database, which has a `banned` flag per printing:

```
node scripts/build-banned.mjs
```

That flag is keyed by the exact code form deck lists use, so no name matching is
involved, which matters because the ban page writes `Draven - Vanquisher` where
the card is actually `Draven, Vanquisher`. Riot bans outright rather than
restricting, so there is no restricted list, and a ban covers the card, meaning
every printing of it including alt arts.

One entry cannot come from the flag. **Master Yi - Wuju Bladesman - Starter** is
banned in 2v2 Constructed only, and their database marks it legal because it is
legal in 1v1. It is recorded as a separate format in `banned.json`, taken from
the ban page, and the app labels it as format-specific rather than lumping it in.

This is not cosmetic. 65 of the ~490 snapshot lists run a banned card, and 42 of
those are dated *after* the ban, so filtering by date does not work. The Meta tab
therefore shows sanctioned-legal lists by default, with a toggle to include the
rest, and flags any deck with exactly which banned cards it runs. Bans also show
on the card in the Collection tab, which has a Banned filter, and on saved decks.

The honest consequence: the collection's one buildable meta deck, Loose Cannon,
runs 3x Fight or Flight, 3x Scrapheap and 1x Reaver's Row. It is fine at a
kitchen table and not legal at an event, and the app now says so instead of
calling it ready.

### The catalog gap

Riot's gallery quietly omits some real printings. It reports 1,197 cards and
serves 1,189, and repeated passes never produce the rest, so this is not a
pagination race. What it misses turned up in a real collection and in real
decklists: tokens, basic runes, and two whole products, the **Arcane Box Set**
(ARC) and the **Secret Garden Set** (SGN). All 25 live in `data/extras.json`,
merged at load, dropping any entry Riot later starts publishing. Names, types and
art come from riftbound.gg's card database rather than being guessed at.

The Secret Garden legends mattered more than their count suggests: they are the
Legends of several decks, and without them those decks had no identifiable
archetype at all.

## Card data

`data/cards.json` is generated from the same publishing-content feed that powers
Riot's official gallery at riftbound.leagueoflegends.com/en-us/card-gallery. No
key and no auth. Refresh it when a set drops:

```
node scripts/build-catalog.mjs
```

The script prints a report and flags a set whose base count stops matching the
size Riot declares, which is the signal that the upstream shape changed.

Two things it handles that matter for the completion math:

- **Printing classes.** The collector code carries them: `066` is a base
  printing, `066a` an alternate art, `304*` a signature, anything above the set
  size an overnumber, and `T01` / `R01` / `SP1` are tokens, basic runes and
  promos. Only base printings count toward a set's denominator, so chase cards
  never make a set look incomplete.
- **A live, racy feed.** It paginates over a list that reorders between
  requests, so the same card sometimes lands on two pages. The script dedupes on
  the stable id and reports the drift.
- **Gaps filled from riftbound.gg, marked `df: 1`.** A dropped page means the same
  drift also *skips* cards (10 short on 19 Oct), and a new set can sit incomplete in
  Riot's feed for days (Radiance lacked 23 base cards, Riven's legend among them, a
  week after Pre-Rift). Any printing in a set Riot lists, with a code Riot does not
  serve, is filled from dotgg's database: base, alternate art, overnumber and signed
  only, never promos, tokens or runes (those stay in `data/extras.json`). The
  denominator is copied from Riot's own codes (`OGS-001/024`, not `/24`). Fills are
  listed in the report and drop out on their own once Riot serves the card.
- **Gear bonus strips, `xb`.** The strip under an equipment's text is what the
  attached unit gets (Boots of Swiftness: `[Ganking]`; Trinity Force: "When I hold,
  score 1 point"). Riot serves it as `effect` beside the card's `text`; it is kept
  out of `x`, which every reader takes as the card's own text. Gear only (the one
  other `effect` in the feed is junk). The app shows it in the card view and
  searches it; the points model reads it on the unit wearing the gear (`lib/versus.mjs` `withGear`,
  in `lib/match.mjs`). The goldfish (`lib/sim.mjs`) reads only its Might: a hold point is board text, not consistency.
- **Lettered runes and tokens.** `R01a` and `T02a` are runes and tokens, not base
  cards; before 19 Oct the alt-art Radiance runes inflated RAD's base count to 173.

Finishes are not in Riot's data, because a foil is a print treatment rather than
a separate card. That is why Normal and Foil are separate counts on each
printing, tracked on my side.

## The site

`index.html` is the rebuild Jay asked for in October 2026: Decks first, then Find a deck,
Collection, Guides, News. It lived at `/app/` while it was built and took the root on
19 Oct, when Collection was rebuilt and the old app was archived.

- **Decks** — readiness against the collection (cards short, cost to finish at the
  cheapest printing, "+ N unpriced" rather than $0), the list, the deck's rule checks,
  a **one-tap journal** (opponent, W or L) and matchup cards for the Radiance field you're likely
  to face (`data/field.json`, most played first): the tier now, Radiance pilots and top 8s, last
  set's Day 1 share and conversion as context, your record, and a link to the plan in the deck's
  guide when one exists
  (matched by heading in the guide).
  **Copy list** and **Download .txt** export it in Piltover Archive's paste format (Legend,
  Champion, MainDeck of 39, Battlefields, Runes, Sideboard; `lib/decks.mjs` `deckText`), the
  same text as `scripts/rift export <deck>`. The editor has the same two buttons, unsaved edits
  included.
- **Editor** — +/−, move to and from the sideboard, search inside the legend's domains,
  other champions' signatures blocked, every check live. Save writes the deck back.
- **Find a deck** — the **Radiance meta** first (`data/field.json`): a fixed grid, tiers down
  (how good a legend is now) and how likely you are to face it across (likely / possible / rare
  or unseen), so strong-and-likely is the top-left corner; each name carries its Radiance
  pilots, top 16s, ◆ for Aurora builds and ! where last set's record is two tiers away. A name
  opens `#/meta/<legend>`: the Radiance events, the top 16s, every expert grade with its source,
  last set's record as context, and (private only) your call and the card reads. Then the
  Radiance era (see "Deck ideas"), then Riot's Vendetta RQ field table, labelled last set, and
  every Top 8 / Best-Of list per legend, with "Copy to my decks". `?view=meta` is the same grid
  read-only for anyone: committed data only (it never reads the row), data and the experts'
  published grades only, labelled a forecast until Radiance results lead the tiers.
- **Collection** — four sub-pages. *Cards*: every printing as a grid or a table, filtered
  by what you own, what your decks are short of, wants, spares and the rest; tap a card to
  set Want, Trade and On the way (owned counts come only from Piltover Archive). *Sets*:
  base-set completion. *Trade*: spares past the playset, what you're looking for (wants
  plus your decks' shortfalls, less anything on the way), and a comparison against any
  public riftbound.gg profile. `?view=trade` is a read-only copy of it to hand someone.
  *Import*: the pull, the new copies to file, file import, a backup.
- **News** — Riot's news (bans, errata, rules updates and announcements, with Riot's own
  summaries), Riot's RQ results articles and riftbound.gg's posts in one list. It opens on
  **For you**: Riot's rules, ban and errata posts from the last 30 days and anything whose
  title names a champion one of your decks is built on. Posts newer than your last visit
  are marked, and the nav shows how many (kept in this browser only). Filters: your decks,
  rules & bans, Riot, results, meta, guides.

**Writes.** The Supabase row holds everything, so each write pulls a fresh copy, changes
only `decks` or `journal`, and writes the whole object back; the last five pre-write
copies are kept in the browser's localStorage (`rift-app-backups`). Journal taps queue in
localStorage first and send when the row is reachable, so a bad signal at the store loses
nothing. Count taps (Want, Trade, On the way) batch into one write a moment later, and any
not yet sent are laid back over each fresh copy of the row so a pull can't undo them.
`scripts/rift journal [deck]` prints the record.

## Deck ideas

`scripts/build-ideas.mjs` → `data/ideas.json`, daily, after the deck snapshot. Radiance
changes every legend, so the era is defined by **format**, not legend: an event is
Radiance-format when 30% or more of the lists this snapshot holds for it play a Radiance card
(on 2026-10-19, NovaRiftbound's $2,000 Online Showdown #5, 74 players, and Haven Online
Challenger #5, 50 players; every October Vendetta event has none). Every placed list from
those events counts, whichever legend. **Both are unsanctioned online events played before
Radiance was legal (2026-10-23)** — real games on platforms that had the set early, not the
format's results. `build-ideas.mjs` marks every event dated before release `preRelease`, and
while all of them are, the site says so on the table and every idea page. A **posted** list
here is an unplaced one with a Radiance card since 2026-10-09: what is being tried.

**Net decks** (`lib/netdeck.mjs`) are what an idea page leads with. A legend's good finishes
(top 25% of the field or a top 8 of 32+, once per finish — reposts of a claimed result count
once), this format's and the last one's apart, Aurora lists partitioned off for the field,
split where lists are more than half a deck apart, and each group counted: each card at the
copies most of its lists run, highest share first, to 40. A **net** deck has 3+ finishes from
2+ events, 2+ of them recorded, and lists within 9 copies of the count; one that misses a bar
is **early**, with the miss named; under 3 finishes it is the best list as played. Where a
format has none, the **crowd's list** counts the legend's posted lists the same way, labelled
as what people post, not what wins. **Since Vendetta** compares the share of good finishes
playing each card, this format against the last. No sideboards: the deck feed carries none.

On the site: **Find a deck** opens on the Radiance-era table; each legend has an idea page
(net decks or the crowd's list, what changed, the game plan, what is moving in posted lists,
every Radiance-format list, copy-to-my-decks); each of your decks gets an **Against the net
deck** panel against its nearest one. `scripts/rift ideas [legend]` prints the same, plus your
saved deck's differences.

**Tweak bench** (`#/bench/<legend>`): start from a net deck, a crowd's list, any shown list or
one of your decks; − / + any card, add what the field plays that the list doesn't, or search
the legend's domains. Live: the deck's rule checks, each card's share of the lists, agreement
with the nearest net deck, and the goldfish curve (1,500 games in a worker, base vs now).
Save writes it to your decks; it will not save a list that breaks a rule.

**Combos.** `scripts/build-synergy.mjs` → `data/synergy.json` finds cards played together far
more than chance — measured against the lists that could play both, so shared colours don't
count — and each card's home legends (Stellacorn Herder: 98% of Irelia lists, ×4 its rate).
Shown in every card's dialog and as "goes with what's in this list" on the bench.

**Retired on 23 Oct 2026**, after the deck snapshot turned out to have been missing every
alt-art card and counting reposts as results: the brews (`lib/brew.mjs`, `lib/swaps.mjs`,
`lib/roles.mjs` — a winning list changed by reasoned swaps, whose backtest found 2 of the 11
cards pros adopted on clean data), their swap scoreboard, the research queue
(`build-research.mjs`, `docs/research.md`), the engine reader's "could add" suggestions, the
one-blend consensus, and Claude's hand-written builds (`builds/`, written against the old
counts). They are in git history. What survived the re-measurement — net decks, the crowd's
list, rising cards, the archetype game plans and the meta — is above.

## Simulator

`scripts/sim.mjs` (launcher `scripts/sim`) plays any deck against nobody, thousands of
times, with a seeded shuffle so two decks are compared on the same luck:

```
scripts/sim riven                         # a saved deck
scripts/sim --legend "rogue assassin"     # the best-placing legal list for a legend
scripts/sim --field 14                    # the legends with the most top-8s, side by side
```

It reports Energy spent by turn, units and Might on board, how often a card sits in hand
for want of its Power domain, how often named `--key` cards have been seen, and a
**mulligan guide**: the same shuffles replayed with each opening card kept and then
bottomed, so the difference is the decision and not the luck.

**What it models**, each from `docs/rules.md`: the Chosen Champion in the Champion Zone,
the 4-card hand and the one mulligan of up to 2, two runes a turn plus one for the second
player, a draw on every turn including the first player's first, and paying E Energy and
P Power from max(E, P) runes with P recycled. Card text is read for what a deck does to
itself, and nothing that needs an opponent:

- **Interaction** (counters, removal, bounce, stun) is held rather than cast, and kept out
  of the mulligan guide, because its worth is decided by a matchup.
- **Draws and channels** are played out (Meditation, Life from Stone); spells that exhaust,
  ready or buff a friendly unit wait until there is one.
- **Tokens made on play** count as units (Recruits, Sprites, Mechs, Sand Soldiers;
  `[Temporary]` ones die next turn). Tokens from other triggers (Deathknell, on move, on
  an opponent's turn) are left out rather than guessed.
- **Gold** pays one Power of any domain. **Equipment** goes on a unit once one is on the
  board, and the unit is then read as one card with the gear's Might bonus and its strip
  (`withGear` in `lib/versus.mjs`): Boots of Swiftness give it Ganking, Cloth Armor Shield 2.
- **Keywords are read as the card has them** (`keywordOf` in `lib/versus.mjs`): always on (its
  own line, or an unconditional "I have [X]."), conditional (While/If, `[Level N][>]`,
  `[Empowered][>]`, Jayce's choose-one), or granted to other units (Gem Jammer, Breakneck Mech).
  Only always-on keywords count, plus the conditions the sim tracks: Sivir, Mercenary's two Power
  and an empowered unit's `[Empowered][>]` line. Before 21 Nov 2026 any `[Ganking]` in the text
  counted, so 14 conditional and 3 granted cards read as permanent gankers.
- **Legend abilities that make a unit** ("1 Energy, exhaust: play a Recruit", Viktor,
  Azir, Lillia) are used once a turn. Conditions after the cost are not checked, so those
  decks read as a ceiling.
- **A legend that makes Gold on a recycle** (Battle Mistress) does it once a turn: the first
  rune recycled for Power makes a Gold that readies at your next Awaken, and from then on
  Gold pays Power ahead of runes, since a rune kept is an Energy next turn. Other legend
  text is not modelled.
- **Hiding** (`opts.hide`, off by default so the builders' numbers don't move): once a turn
  from turn 2 while a unit is on board, at most two face down, paid with Gold or a recycled
  rune after developing. Answers named as key cards are hidden first.
- **Their turn** (every game): whether an answer can be used against an attack, face down
  (free) or from hand (paid from the runes still ready and Gold). This is the number to
  read for a reactive deck, not "in hand" draw odds: on the Sivir Nexus Night list, hiding
  takes a usable answer by turn 4 from 2–6% of games to 44–49%.
- **The trash-and-recursion engine** (`opts.engine`, off by default): a trash filled by spells
  cast, chosen discards, burns and units that die; move triggers (a unit played to base moves
  out the next turn); Ezreal-style "discard, then draw"; Fizz recasting a spell from the trash
  when its Power can be paid; Matriarch's Empower as a play option that revives the best unit
  in the trash. The opponent is a labelled scenario (`extraMoves`, `tricksPerTurn`,
  `deathsPerTurn`), never a guess. Without it the goldfish never resolves a unit's draw effect.
- **The Power budget** (with the engine): Power spent by sink (developing, hiding, recasts,
  Empower, tricks), paid from recycled runes or Gold, Gold made and how much came from kills
  (a kill readies Battle Mistress), and what was crowded out (hides or tricks you couldn't pay
  for, Empowers skipped). On the Sivir Nexus Night list the answer was **Energy, not Power**:
  the Gold covers every Power sink with about 0.75 to spare a game, while developing leaves no
  Energy for the two tricks a game you'd like to cast.
- **Loops, their turn, and the clock** (engine options): the loops `scripts/rift loops` found
  and the rules allow — Star-Crossed returning your own unit to replay, Emperor's Dais
  (`dais`), a flipped Tornado empowering Matriarch, Tideturner's swap moving Traveling
  Merchant, Bandle Tree's third face-down slot (`bandleTree`); their attacks
  (`attacksPerTurn`), answered face down, from hand (`holdUp` keeps Energy for it) or by
  flipping a hidden unit, with `keepForEvelynn` keeping her face-down card; Evelynn, In
  Control's points; `opts.turns` for games longer than the curve (her points come on turns
  5–8). `scripts/rift try` prints this as an eight-turn engine report under all three
  scenarios (with how often a turn from 4 on spends 2+ Power, Sivir, Mercenary's condition, and
  the kills and Gold the legend sees). Under normal and heavy pressure the opponent is a real S/A
  list (`foesOf` in `lib/decklab.mjs`): it draws 4 and 1 a turn, its cards that take a unit of
  the scorer's Might off the board go at Evelynn, and its big unit attacks her battlefield, where
  the fight calculator decides whether her bodies hold. Without that, her points read as if
  nothing ever touched her. `try --sweep "<card>" --with "<a>, <b>"` runs one slot against many
  candidates the same way (`--qty N` swaps N copies; `;` separates candidates whose names
  have commas), each scored tier by tier when the deck has goal tiers.

**Swap search (`rift search`, 24 Nov 2026).** Many candidate changes to one deck, ranked on the same model games:
`rift search --deck "<name>" --cands decklab/<file>.json` (`[{ "label", "changes": ["-1 A", "+1 B"] }]`; or
`--swap "-1 A | +1 B"`, repeatable), `--games 60 --budget 2400 --keep 3 [--greedy] [--hold-up W]`. `--hold-up W` (27 Nov; also on
`try --points`, not on `--close`) lets both sides value a reaction kept for the other's turn, as `calibrate --hold-up` does; off
by default, since it didn't improve calibration (0.5: r 0.31, 1: r 0.26, off: 0.30). `lib/search.mjs` plays every
candidate and the deck as it is on games 0–59, then doubles the games for whatever is still in until `keep` remain,
`maxRounds`, or the budget. A candidate leaves only when its paired 95% interval against the leader (which may be the
deck as it is) is below 0, never for being in the bottom half by noise, so "still in" means "not shown worse". Each
row prints margin and points vs the deck as it is (paired ± 95%), won (Wilson), and the pre-flight facts it can count
(main changes, rules). Sideboard changes don't play. A changed list keeps the old list's card order with each added
card in a removed card's place (`deckOrder`), so both decks are dealt the same cards at the same turns where they
agree.

**How much the model can see (measured 24 Nov 2026, solver policy, Sivir Is Trying Her Best, S/A field):** the
deals pair exactly (only the shuffle draws on the seed), but one different card changes both solvers' lines, so the
games barely correlate after it: per-game margin spread about ±4.5 points, a 95% interval of about ±0.8 at 120
games. Three dead cards (−3 Nidalee, Cat Form +3 Whiteflame Protector, off-domain) read −0.68 (−1.51 to +0.16) at
120 games; six read −1.32 (−2.23 to −0.42). The one-card swaps in `decklab/sivir-tune.md` all read within ±0.3 at
120. A one-card swap needs roughly 800+ games per candidate to show a 0.3 effect; `--budget` sets it.

**Building from scratch or from a net deck (26 Nov 2026).** Two skills hold the process: `deck-brew` (gated stages:
field, identity, worth doing, tiers, jobs, cards, audit, test) and `deck-netdeck` (legend, list, its identity, flex
only). A **gate** is Jay's confirmation in his own words, quoted in the worksheet's ```identity block
(`decklab/_brew-template.md`). Three tools serve them:
- **`--file decklab/<draft>.deck.txt`** on `try`, `search`, `versus`, `loops`, `lifts`, `identity`, `deck` and `export`:
  a draft in Piltover paste text (`lib/decks.mjs` `parseDeckText`, the reverse of `deckText`), loaded in memory as
  `file:<name>`. It plays the same games as the saved deck it was exported from. Nothing is written to the app.
- **`rift pool <legend> [--job <job>] [--since D] [--all]`** (`lib/pool.mjs`): the legal pool (the legend's domains plus
  Colorless, unbanned, Standard, its own signature only, never Aurora) by job (`lib/jobs.mjs`, read from compiled card
  text). Sorted by evidence: proven here (15%+ of this legend's good finishes), crowd here (15%+ of its posted lists),
  proven under another legend with the same domains (5+ good finishes; that legend's own champion is marked), theory.
  Candidates, not picks; the collection never sorts it.
- **`rift identity --deck|--file … [--id <worksheet>] [--anchor net|"<deck>"]`** (`lib/identity.mjs`): the pre-flight as
  code (the legal checks, one copy across the champion's units, signatures 3 or 0, Aurora, the change count against the
  anchor or the nearest net deck), copies and the exact chance of one by the Nth card per job against the identity's
  targets, key cards, a card waiting on a resource only cards make (Gold, Empower, a discard, face down, a flip, a
  ready, a rune recycle) that nothing else in the list makes, and core / mid / flex against the legend's posted lists.
  It can't see conditions like "4 or more units here"; the skill's card-by-card gate covers those. Tests:
  `lib/identity.test.mjs`.

**Lifts (`rift lifts --legend <L> [--since D] [--deck "<deck>"]`, 25 Nov 2026).** How good finishes build a legend:
each card's copies in good-finish lists minus the legend's other placed lists (`lib/calibrate.mjs` lifts), with a
bootstrap interval, for cards in 15%+ of the lists. With `--deck` it shows your copies beside each card. It needs 5+ good
and 5+ other placed lists, and says so when there are fewer. Real data comes first for swaps; model numbers rank inside
the model (`deck-build` skill).

**Calibration (`rift calibrate`, 24 Nov 2026).** `lib/calibrate.mjs` plays each of the top legends by RiftLite games
(its best list: placed first, then newest) against the others' top 3 lists, both seats, and sets the model's win rate
per legend beside RiftLite's pooled row over the same opponents.
- Options: `--legends 12 --reps 4 --lists 3 [--nodes N] [--hidden] [--open-down] [--greedy] [--write]`. `--open-down` lets each side see the other's face-down cards (the model before 25 Nov); by default they're guessed when planning and real in the fight.
- Time: about 6 minutes for 12 legends, 14 for 20.
- Lists aren't filtered by today's bans, to match RiftLite's mostly pre-ban window.
- RiftLite's pairs top out near 50 games (±15 points), so the legend rows (200–350 games over the set, ±6) carry
  the comparison.
- r prints with its 95% interval: about ±0.5 at 12 legends, ±0.4 at 20.
- `--real-since YYYY-MM-DD` (25 Nov): the real side from `data/matches.json` games on or after that day (the 23 Nov
  bans), pooled as the labels are. `lib/realfit.mjs` fits the same games as Bradley–Terry with an earlier-games prior
  (empirical-Bayes τ). It gives each legend's win rate against an equal mix of the set, which is what the model
  measures, with bootstrap intervals, r's interval and the noise ceiling: the r a perfect model could reach on data
  that noisy.
- **RiftLite's decks aren't the tournament lists** (25 Nov). Before the bans, 91% of tournament Riven lists ran Riven,
  Broken Blade, but 2 of 83 RiftLite Riven decks did. Only 3–6% of RiftLite decks ran any card banned on 23 Nov,
  against 43% of the tournament field. So the model (tournament lists) and the real side (online players' own decks)
  aren't playing the same decks.
- Compare two runs only on the same `data/winrates.json`. A refresh that swapped one legend in the top 12 moved r from
  0.29 to 0.10 with no model change.

**Where it stands (24 Nov 2026, solver policy, 150 nodes, 20 legends): r 0.11 (95%: −0.35 to 0.52), mean error 14.2
points, the right side of 50% for 9 of 20.** The model's legend win rates spread 16–81% against RiftLite's 31–68%, so
it's too extreme as well as noisy. **Model games aren't a verdict on a swap, or on a matchup, yet**; `try --points`,
`try --close` and `search` rank changes inside the model.

**Swaps: the deckbuilding test (`calibrate --swaps`, 24 Nov 2026).** The question here is whether the model ranks
one-card changes inside a legend the way good finishes do, not whether it ranks legends.
- **Method:** per legend with 80+ placed lists, a card's real lift is its mean copies in good finishes (lib/placing.mjs)
  minus in the legend's other placed lists. The base is the legend's typical good finish (the medoid); 4 swaps toward
  high-lift cards and 4 away, 240 paired games each (about 50 minutes for 8 legends).
- **Result:** across 64 swaps, **r 0.31 (95%: 0.07 to 0.52)**, the first interval clear of 0. Where the real lift is
  clear, the model has the same sign 30 of 48 times.
- **By legend:**
  - Agrees: Riven 8 of 8, Master Yi 5 of 6, Vex 6 of 7, Irelia 5 of 8.
  - Disagrees: Yordle 1 of 6, Rengar 1 of 6. Their disputed swaps involve Reckless Innovator, Edge of Night, Ride the
    Wind and Nidalee, which Sivir runs.
- **Reading it:** the model's swap effects (±0.4) are smaller than their intervals at 240 games (±0.6), so a single
  swap needs about 800+ games, and swaps on those Sivir-adjacent cards carry the least weight.

What was tried, each on one data snapshot:
- **Fiora, Victorious crashed the solver** (fixed): Sett 15% → 43%, r 0.17 → 0.29.
- **A bigger search makes it worse:** 600 nodes r 0.27, 2000 nodes r 0.23 (60 min).
- **Hidden hands** (`--hidden`; each side plans on a guessed hand, then plays against the real one): 20 legends, r 0.11 → 0.04 and error 14.2 → 13.8. Less
  extreme (model spread 16–81% → 27–74%), but not clearly better, so it stays opt-in.

The biggest misses are Volibear and Ekko (about 30 points high), and Ornn, Diana and Irelia (22–33 low). `notes/builder-research.md` has the next steps.

**What the bench is, and its three-layer place (decided 21 Nov 2026).** The goldfish answers "does the list run"
(curve, colours, Power, Gold, cards), never "does it win". A full two-player game AI was considered and rejected:
its win rates would be only as good as its weakest card reader and its AI's play. Instead: (1) the goldfish, which
prints **"the bench can't see: …"** on every `rift try` (`lib/decklab.mjs` `blindSpots`: cards whose rules text no
reader covers, and cards whose Predict, Vision or Flow, or a Level, Legion or Repeat line that makes resources, it doesn't
play, each named with the keyword (`benchMisses`), and always your own attacks, conquests and points); (2) the turn solver for "can this board win this
turn" (`lib/turn.mjs`: `rift close` for a typed-in position, `try --close` on model boards; built 21 Nov 2026); (3) results: RiftLite's pooled
matchup matrix (`data/winrates.json`), events, and Jay's journal. RiftLite's per-legend and per-deck pages are
one-sided (only the logging pilot's games) and inflate win rates, so they aren't used.

**Unit and battlefield readers added 21 Nov 2026:** Graves-style sweepers (kill and answer an attack when they
defend, assuming the attackers are at or under his Might), Pyke, Returned's Gold on enemy deaths, Black Market
Broker's Gold on face-down plays, Bandle Scouts' Academy's Gold on a hide (assumed to land there half the time),
and Gutter Guardian's Show Off Power (spent first; counts toward "Mercenary on").

**Keywords the goldfish does not read** (24 Nov 2026; `docs/rules.md` Keywords has each rule). Only these change what it
measures (cards seen, Energy, units on board), and `rift try` names each card that carries one (`benchMisses`):
Predict and Vision (card selection), Flow (recasting from the trash; the turn solver plays it since 25 Nov, the goldfish still doesn't), and a `[Level N][>]`, `[Legion][>]` or Repeat line
that makes resources (draws, tokens, Gold, runes, cost cuts). The rest are board text, played by the points model and the
turn solver, not by the goldfish: Hunt and XP gain, Level and Legion stats, Weaponmaster and Quick-Draw (the goldfish
already attaches gear free), Deploy, Deflect's tax, a gear strip's hold point (Trinity Force), Tank and Backline.
Before 24 Nov this list mixed the two. A deck that leans on a goldfish keyword reads low (or high) by that much; say so
when quoting its numbers. Read and modelled: Accelerate, Hidden, Ambush, Temporary,
Empower/Empowered, Equip and gear strips, Ganking (own, Mercenary, Empowered), Assault, Shield, Tank
and Backline in fights, Stun, Disarm, Show Off (Gutter Guardian), Burn, Reaction/Action timing.

**The rune split** is tested, not assumed: every split from 3/9 to 9/3 on the same
shuffles. A different split is suggested only when it improves Energy by 0.2 or stuck
hands by 3 points without being meaningfully worse on the other, and the smallest such
move is preferred. On the pre-Radiance field that flags four decks, Viktor most clearly
(6/6 → 4/8 takes stuck hands from 11% to 3%).

**Skill expression.** A goldfish rewards tapping out every turn, so a deck built to hold
up answers reads lower on Energy by design. The field table shows each deck's interaction
count beside its numbers so that reads as a style, not a weakness. Nothing here ranks
decks: these are consistency numbers, and who wins is for results and real games.

`node scripts/sim.test.mjs` checks the card-text reads against real cards and the rules
invariants (first-turn channel, never spending runes the board cannot make, determinism).

**What it is not.** No opponent, so no matchup result. Points are capped at one per
battlefield per turn (§472), so an unopposed deck scores on the same clock whatever it
plays, and "turns to 8" is deliberately not reported: it would be the same number for
every deck. Board presence by turn 3–4 is the measure of how well a deck can contest.

## Rules

Riot publishes the rules as two PDFs and nothing else: no API, no HTML edition, no
plain text. 142 pages of Core Rules and 53 of Tournament Rules, 3,467 numbered rules
between them, and they have moved four times in a year — Origins, Spiritforged,
Unleashed, Vendetta.

```
node scripts/build-rules.mjs           # rebuild only if Riot's date moved
node scripts/build-rules.mjs --force
```

It writes `docs/rules-full.md` — every rule, Riot's own wording, unedited — and
`data/rules.json`, which carries the version stamp, a section index, and the map from
every bracketed term a card can print to the rule that defines it.
**`docs/rules.md` is hand-written**: the same rules in the order you need them, with
every claim carrying its rule number. It does not rebuild itself, and the builder says
so out loud when Riot's date moves.

### Four files, and which one answers the question

There are four, they are not interchangeable, and reaching for the wrong one first is
how this repo has produced its confident wrong answers.

| file | what it is | rebuilds? |
|---|---|---|
| **`docs/rules.md`** | the handbook — the rules rewritten to be read, every claim carrying its §. **Start here.** | no, hand-written |
| **`docs/rules-full.md`** | Riot's verbatim text, all 3,467 rules (2026-10-09). The proof, not the index. | yes |
| **`docs/rules-faq.md`** | Riot's per-set FAQs. The current one **outranks the Core Rules** outright. | yes |
| **`docs/rules-rulings.md`** | rulings from Riot staff that decide something the published rules leave ambiguous. **Cannot be derived from any of the above.** | no, hand-written |

**Lookup order: handbook → verbatim → FAQ → rulings.** The handbook tells you which
rules are involved and how they compose; the verbatim confirms the exact wording; the
FAQ overrides both where it differs; the rulings file holds the answers that are not in
any published document yet.

**Why not just grep the verbatim.** Because the rules are written in the rules'
vocabulary and questions arrive in players' vocabulary. §359.3.e.12 governs what happens
when a card is bounced in response to its own trigger, and its text contains none of
*bounce*, *return to hand*, or *leaves the board* — it says "location, zone, or status
has changed such that that information is no longer available". Grep found nothing; the
handbook had cited it all along. The composition of two rules is also never findable by
searching for either one, which is what `docs/rules-rulings.md` exists to record.

`check.mjs` pins a list of **load-bearing rules** that must stay cited in the handbook.
They are the rules that have actually been got wrong from this repo, and the failure
mode is silent, so a rewrite that drops one fails the build rather than the next
answer.

**The PDF URLs are content hashes.** Every revision is a new URL, which means a
hardcoded link does not go stale — it goes *permanent*, silently serving the rules from
a previous set forever. So the builder reads the Rules Hub page for both the current
URLs and the dates Riot prints next to them, and those two facts have to come from the
same place or the stamp is a guess.

Reading PDFs in a repo with no dependencies sounds worse than it is, because these two
files are a narrow case rather than the general one. Both are Google Docs exports: PDF
1.4, classic xref tables, no object streams, FlateDecode only, every font Type0 with a
ToUnicode CMap. Inflate the content stream, map glyph ids through ToUnicode, done. The
only part that takes care is reading order — the text is laid out one glyph per `Td`
inside per-word `BT` blocks and the page matrix flips the y axis, so the extractor
composes the full CTM and groups glyphs by device position rather than by the order
they appear in the stream. Verified against pypdf across both documents: identical text
for all 3,326 rules of the July edition, plus two that pypdf runs onto one line.

It is deliberately not a PDF library and must not become one. If Riot changes
publishing tools, the honest failure is this script reporting zero rules, which it
does, rather than a dependency quietly half-reading the new shape.

**That happened on 2026-10-09.** The Radiance Core Rules is no longer a Google Docs
export (PDF 1.7, object streams, TrueType fonts in WinAnsi) and the extractor read zero
rules from it. The Tournament Rules still is one. So the extractor stays first, and only a
document it reads nothing from goes through **pypdf**, pinned in the workflow and run
isolated on a temp copy; if pypdf is missing or also finds nothing, the build fails as
before. On the Tournament Rules, which both can read, the builder cross-checks the two
every run. pypdf spaces out text at font changes ("[ Warning ]"), which is why the
extractor stays first where it works; in substance they now agree on every rule.

That cross-check found a bug that predated it: **18 Tournament Rules were being split into
phantoms.** A wrapped line that happens to begin with a cross-reference ("…the process of"
/ "408.4.a., except…") parsed as a new rule, truncating the real one and inventing another
— 11 phantoms in the July document, 12 in October's. Rule lines are now accepted only if
they continue the numbering (first child, or next sibling of the rule or an ancestor, by
at most 3), which reproduces the Core Rules' verified 2,381 exactly and makes the two
readers agree in substance on all three documents both can read. The same update renamed "Types of Actions"
and inserted a rule ahead of it, renumbering most of the 100s–400s; every citation in the
hand-written docs was remapped by matching rule text, and the passages built on rules
whose text changed were rewritten by hand.

One edit is made to Riot's text: **fi/fl ligatures are folded back out.** They are
single glyphs in the font, so the ToUnicode map hands back `Deﬂect` and `battleﬁeld` as
one codepoint. That is a property of the typesetting and not of the wording, and
leaving it in makes the file unsearchable for the words people actually type — the
first run found zero matches for `Deflect` across 72 cards' worth of keyword.

### What goes stale, and how it says so

Five assertions in `check.mjs`, all offline, because the builder is the only thing
that should be talking to Riot.

**Every `§` cited in `docs/rules.md` has to exist in `docs/rules-full.md`, in the right
book.** Prose that cites a rule number is a claim that rots in two directions — wrong on
the day it was typed, or renumbered out from under a file nothing rebuilds — and both
read exactly like correct text.

The first version of this check merged both rulebooks into one set of numbers, which
was wrong in a way worth recording: **the Core and Tournament rules number
independently and collide on 146 numbers.** §403.1 is "you may decides whether to
perform the triggered ability" in one book and "register a Main Deck of exactly 40
cards" in the other. Thirteen citations sat on such a collision and the check called
them fine. So the two are now kept apart, the handbook writes its tournament citations
as `TR §402.1`, and a bare `§` must resolve in Core while a `TR §` must resolve in
Tournament. 352 Core citations and 10 Tournament ones, checked on every run.

What this still cannot do is tell you whether the *claim attached to* a citation is
true. That limit is not theoretical: an audit of the handbook against the verbatim text
found **59 defective claims out of ~357**, every one of them citing a rule that existed.
The check catches invented numbers, not misreadings — only reading the rule does that.

**Every bracketed term printed on a card has to resolve to a rule.** This is the one
that catches a set landing: cards print `[Assault 2]` and `[Predict 2]` identically,
but the first is a keyword from the glossary at 800 and the second is a game action
from 412, and nothing on the card says which. When Vendetta's successor prints a
keyword the rules index has never heard of, this is what goes red.

**The 10-card sideboard limit still has to be what §601.1.c.1 says.** `state.mjs`
enforces a number; the rule it cites has to still say that number. It was 8 before
2026-07-24.

**And `docs/rules.md` has to describe the rules that are actually committed.** This is
the one that earns the builder its place in the cron, and it took a second pass to see
why. The verbatim half rebuilds itself, correctly — it is a mechanical transcription.
The hand-written half cannot. So on the day Riot ships the set after Vendetta the
automation would quietly swap `rules-full.md` underneath prose that still confidently
describes the old ruleset, with nearly every citation still resolving because most rule
numbers do not move. That is not stale data, it is fresh data that lies, and none of
the other three assertions would notice. Hence the visible dateline at the top of
`rules.md`, which `check.mjs` parses and compares against `data/rules.json`.

That last one is gated behind `--max-age`, like the shelf-life checks: the workflow
runs the gate *after* committing, so a documentation lag turns the job red and opens an
issue without holding back the deck snapshot that did refresh. The other three block
the commit, because they mean the two rules files disagree with each other.

The builder runs as the seventh source in the daily cron. It reads two index pages,
pulls the 57MB of PDFs only when the date printed on them has moved, and otherwise
exits having changed nothing. One wrinkle worth recording: it writes `docs/rules-full.md`
and `docs/rules-faq.md` *and* `data/rules.json`, while the commit step stages `data/`
only. Committing half of that set would have failed the *next* run's consistency
assertion and blocked every other source, so the commit stages them together.

### The tier of rules that isn't a PDF

The first version of this watched the Rules Hub, and the Rules Hub links the two PDFs.
That turned out to miss an entire class of binding rules.

Riot also publishes a **rules FAQ per set**, and the Vendetta one states: *"In places
where the FAQ differs from the Core Rules Document, the FAQ takes precedence. When a new
Core Rules Document is released, it will take precedence over any points that differ
from this document."* It is dated 2026-08-14 against the Core Rules' 2026-07-16 — so for
now **the FAQ outranks the rulebook**, and it is not linked from the Rules Hub at all.
Neither are the errata pages. They are news articles.

So the builder reads the **Rules and Releases** index as well, which lists every FAQ,
errata and patch-notes page, and discovers them by pattern so the next set's should
appear on its own. It reads the **Organized Play** index too, because the *next set's*
did not: the Radiance FAQ (2026-10-26, claiming precedence) went out under
`/news/organizedplay/`, and for two weeks the step stayed green reporting "unchanged"
while the document outranking the Core Rules was missing. From the hub and Organized
Play, a slug has to name rules, errata, clarifications or patch notes to count. Two details that cost a rewrite each. Dating from the index is wrong
— its payload interleaves cards, and proximity matching handed the Unleashed FAQ the
Vendetta FAQ's date — so each article is dated from its own page. And the thing actually
compared between runs is a **hash of the extracted text**, not the date: a ruling edited
in place keeps its publishDate, and a ruling that changes silently is the whole problem.

The FAQs do not all carry the same authority — only Vendetta's claims precedence, only
Origins' carries Riot's "may no longer reflect Riftbound's rules" banner — so
`docs/rules-faq.md` reads that status out of each document rather than asserting one
over all of them. `check.mjs` asserts the handbook links it, because a summary that
quietly omits the document outranking it is worse than one merely out of date.

**The scraper's worst bug is worth recording, because it looked like success.** The
Origins FAQ is 97 collapsed question/answer pairs built from accordions, and in the
served DOM the answer containers are *empty* — the answers exist only in the page's JSON
payload. A DOM-only extractor produced a 16KB file of 97 question headings and no
rulings: long, structured, and completely worthless. Nothing caught it, because nothing
was looking for absence. The extractor now reads the payload and stitches answers back
under their questions (that one page went from 16KB to 60KB), and `loadSupplement`
refuses to write any document that is more than half headings — the shape of content it
cannot see. Two smaller losses from the same pass: `<td>` was missing from the tag list,
so 20 verbatim rule quotations inside the Unleashed FAQ's tables vanished, and stripping
inner tags to nothing rather than to a space welded two bullets into one sentence.

## Errata

```
node scripts/build-errata.mjs
```

Riot's card feed serves what was **printed**, not what is current. Errata are published
separately and never flow back into it, so `data/cards.json` shows superseded text —
**52 cards' worth** — with total confidence. Zhonya's Hourglass, in a quarter of
tournament lists, reads "the next time a friendly unit would die… recall that unit
exhausted" in the catalog and "**If** a friendly unit would die… heal that unit, exhaust
it, and recall it" in reality. Reading a card here and reading it at a table gave
different answers.

`data/errata.json` carries the corrections and **both** consumers overlay them on load —
`scripts/state.mjs` for the command line and `index.html` for the site, which marks
corrected cards with an `errata` chip. Applying it in only one was the first cut, and it
is worse than not applying it at all: the site and the command line then quote different
text for the same card and both look authoritative.

The overlay is applied **at read time, never baked into `data/cards.json`**. Keeping the
catalog a faithful mirror of Riot's feed is what lets the builder prove an errata is
still outstanding by matching its *old* text against it; rewriting the catalog would make
every entry look already-applied and destroy the verification. The app's half is a named
`applyErrata` function precisely so `check.mjs` can call it with a synthetic catalog and
assert it really rewrites the text — the assertions it replaced were greps for a
filename, which a commented-out overlay passes.

What makes it trustworthy rather than a hopeful string replacement is that **every entry
is verified against the catalog's own text.** The errata pages give the full old and new
wording, so each entry must match the catalog on one side or the other: matching the old
text proves the errata is real and the catalog stale; matching the new text means Riot
folded it in already; matching neither means the parse drifted, and that is reported, not
written. All 63 entries resolve.

The comparison itself had to be loosened and then tightened again. Collapsing every
power symbol into one token made a real errata — "[C]" to "[A]", pay your own domain
versus pay any domain — compare *equal* to the printed text, so it was filed as "Riot
already folded this in" and the correction never reached a card. Stripping punctuation
did the same to a parenthesis-only errata, and one of those is live (Edge of Night). So
the comparison now runs strict first, keeps punctuation, and holds `[A]` apart from a
domain symbol — with a looser second pass only as a fallback, because Riot's own pages
write `[C]` where a card prints the rainbow symbol. An entry whose halves differ *only*
under the loose form is flagged rather than trusted.

Three more things that took iterations. The pages come in **two shapes** — later ones label
`[NEW TEXT]` / `[OLD TEXT]`, Origins and Spiritforged just run new-then-old with nothing
marking the boundary — so for the unmarked ones the split is *resolved against the
catalog* rather than guessed by counting paragraphs. The two sources write symbols in
**different dialects**, `:rb_might:` against `[M]`, and errata use `[C]` where the card
prints its actual domain symbol, so both sides collapse to a canonical form before
comparison. And names disagree: `Emperor's Dais` against `Emperor’s Dais`,
`Dark Child - Starter` against `Dark Child, Starter`, and legends stored under their
epithet alone so the errata's `Leblanc, Deceiver` has to find `Deceiver`. Entries
therefore record the **catalog's** spelling to join on — without it the overlay silently
missed, which is exactly how it first shipped.

## Sync

One Supabase row holds the whole state as JSON, read on load and written
read-modify-write on every change. Run `schema.sql` once against the project, then
check the dot in the header: green is synced; amber or red means the row could not be
reached (journal taps wait in the browser and send when it is back).

The publishable key in `index.html` is public by design and row-level security
is what guards the table. The policies in `schema.sql` allow anonymous reads and
writes to this one table, which is the same tradeoff the LSAT tracker makes: it
is a single-user tool with no secrets in it, and the cost of someone finding it
is a vandalized card list restorable from a backup: Collection → Import → Download a
backup, or one of the five copies the site keeps in the browser before each save.

## Hosting

GitHub Pages serves the repo root at **https://rift.jayegger.com**, with
`jcegger.github.io/rift` still serving the same build.

The Cloudflare record is `CNAME rift -> jcegger.github.io`, proxied. If it ever
returns Cloudflare **error 1016**, the target is unresolvable: that happened once
because the target was missing a dot, and 1016 is exactly what Cloudflare reports
when it resolves the record but not what the record points at. Both proxy settings
work, matching `lsat` (DNS only) and `reading` (proxied); proxied needs Cloudflare
SSL on **Full** or the redirect loops.

`.nojekyll` is present because the site is plain static files, and building it as
a Jekyll site only added ways to fail. Pages builds here also fail intermittently
with an empty error message; requesting another build
(`gh api repos/Jcegger/rift/pages/builds -X POST`) has cleared it every time.

**The field report on jayegger.com** (`/riftbound/radiance-field-report/`) reads a copy of
`data/report.json`. The refresh's last data step sends it to the private `Jcegger/jayegger-site`
repo as "rift bot", with a write deploy key that repo holds ("rift refresh") and whose private
half is this repo's `SITE_DEPLOY_KEY` secret. The step never fails the refresh; if it stops
sending, the page's "Updated" date stops moving. To rotate the key: a new ed25519 pair,
`gh repo deploy-key add … --allow-write` on the site, `gh secret set SITE_DEPLOY_KEY` here.

Not affiliated with or endorsed by Riot Games. Card galleries and deck builders
are permitted under Riot's policy on fan projects; automated gameplay tools are
not, and this is neither.
