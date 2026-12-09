# Rulings not yet in the rules

Answers from Riot's dev/design or judge staff that decide a question the published rules
leave ambiguous. **Nothing here can be derived from [rules-full.md](rules-full.md)** — that
is the entire reason the file exists. Each entry records a question that was actually asked,
the answer that was actually given, and the rules the answer composes, so the next person
can check the reasoning rather than take it on faith.

**Where these sit.** Below the current FAQ ([rules-faq.md](rules-faq.md)), which Riot states
outranks the Core Rules outright. Above any reading of the Core Rules arrived at by
inference, including mine. A ruling is superseded the moment a rules update absorbs it, and
every entry names the update it is waiting for.

**On provenance.** These arrive second-hand — screenshots, relayed judge answers, translated
posts — far more often than as a published document. Each entry says plainly how strong its
source is. A ruling whose primary document nobody in this repo has read is still worth
recording, but it is worth recording *as that*.

**Format.** One `##` per ruling, with `**Date:**`, `**Source:**`, `**Rules:**` and
`**Expires:**` lines. `scripts/check.mjs` parses those four and asserts that every `§`
cited resolves to a real rule in the Core Rules, so a ruling cannot quietly cite a rule
number that does not exist or that a future rules update renumbers.

---

## A Hidden permanent removed in response to its own play effect loses the target

**Date:** 2026-09-17
**Source:** Riot dev/design, relayed in judge channels, confirming an existing CN ruling — quoted verbatim below. Secondary: the primary document has not been read directly from this repo.
**Rules:** §811.1.d.3, §811.1.d.3.a, §359.3.e.12, §359.3.e.5, §359.3.e.6
**Expires:** absorbed. The Core Rules of 2026-10-09 wrote it in as §811.1.d.3.a, as dev said they would. Kept for the reasoning and the from-hand contrast, which the rule's own example does not draw.

> **Now a published rule.** §811.1.d.3.a (Core Rules 2026-10-09): *"A play effect of a
> permanent played from facedown references information from its source when determining
> what battlefield it was played from and what targets are legal. … If the unit is no longer
> on the board when the play effect attempts to resolve, the play effect will not be able to
> reference the information of where the unit was played from, and it will mistarget."* The
> same update split the old §811.1.d.2 in two: a hidden **spell** targets at the battlefield
> it was played *from* (§811.1.d.2), a hidden **permanent's** play effect at the battlefield
> it was played *to* (§811.1.d.3). Rule numbers below are the current ones.

**Question.** Kennen, Keeper of Balance (`VEN-135`) reads *"[Hidden] · When you play me or I
attack, you may pay `[2]` to [Stun] a unit."* He is played from Hidden at a battlefield, his
play effect is finalised with a target chosen, and the opponent responds with Gust
(`OGN-169`, *"return a unit at a battlefield with 3 Might or less to its owner's hand"*)
targeting **Kennen himself**. Does the unit still get stunned?

**Ruling. No — the stun does not happen.** But only because he was played from Hidden. The
same play against a Kennen played from hand *does* still stun.

**Why.** Quoting the answer:

> …the play effect itself doesn't contain the information of what battlefield its source was
> played from; it has to reference that information from its source itself. If the source is
> no longer on the board to have its information referenced (per 359.3.e.12), the triggered
> ability can't confirm that the target in question is at the correct battlefield, and thus
> that target will not be legal.

So the chain runs: §811.1.d.3 pins a hidden permanent's play-effect target to the battlefield
it was played to → that battlefield is **not carried by the chain item**, it is read off the
source → §359.3.e.12 makes any read off an off-board permanent return null, and a unit that
has left the board explicitly "has no location" → the target cannot be confirmed legal →
§359.3.e.5 and §359.3.e.6 ignore the instruction (a mistarget, in §811.1.d.3.a's word).

**The contrast that makes it make sense:**

| Kennen played… | Gusted in response to the trigger | Result |
|---|---|---|
| from hand | yes | **Still stuns.** No battlefield restriction exists, so nothing needs reading off the source. |
| **from Hidden** | yes | **No stun.** The restriction exists and is anchored to the source. |

**What this does *not* change.** The 2 Energy is the base cost of the triggered ability and
is paid at finalisation (§204.1.c), so it is spent either way. The ability is not countered
and does not fizzle — it resolves, and only the instruction whose target went illegal is
ignored. A triggered ability generally outlives its source: Overzealous Fan kills itself as
its own finalisation cost and still moves the attacking unit.

**Why it was easy to get wrong.** Until 9 Oct nothing in §811 mentioned resolution, and
nothing in §359.3.e mentions Hidden. The composition is the ruling, and §359.3.e.12 is phrased as "location,
zone, or status has changed such that that information is no longer available" — it contains
none of the words *bounce*, *return to hand* or *leaves the board*, so searching the verbatim
rules in a player's vocabulary will not surface it. See
[When the source leaves the board](rules.md#when-the-source-leaves-the-board).

**Practical note — it is about choice, not legality.** By default a unit may be played to
its controller's base *or* a battlefield they control (§355.2.a), so a Kennen cast from hand
*can* legally be put on a battlefield and Gusted there. The difference is that from hand
that is optional and you will normally choose base, where Gust — which requires a unit "at a
battlefield" — cannot reach him. **From Hidden it is compulsory**: §811.1.d.1 says a hidden
permanent *must* be played to that battlefield, and you hide only at battlefields you
control (§811.1.b). So Hidden removes the safe option, and at 2 Might he lands inside Gust's
range with no say in it. He has no Ambush, so battlefields he does not control are not
available to him either way (§822.1.c). The window then closes on resolution: with a stunned
enemy at his battlefield he is 4 Might and out of Gust's range for good.

## Mageseeker Warden strands a Thrill of the Hunt target in banishment

**Date:** 2026-10-19
**Source:** Derived in this repo, not a staff ruling. Re-derived on 2026-10-19 against the 2026-10-09 Core Rules, which removed the sentence the first derivation quoted; the outcome is unchanged. Ask a judge before relying on it at an event.
**Rules:** §355.17.b, §358.5, §358.3.a, §806.3
**Expires:** when Riot rules on it, or a Core Rules or FAQ update covers "banish, then play" against a play-location restriction

> **Basis changed 2026-10-19.** The §358.3.a text quoted under *Why* is from the Core Rules of
> 2026-07-16. The 2026-10-09 edition dropped its last sentence ("On resolution, that game
> action will be skipped as it is an impossible instruction") and the Here to Help example;
> its example is now Flash at Vilemaw's Lair, where the move is *negated*. The answer now
> rests on §355.17.b: a restriction on where a card is played must be followed, *"Failure to
> do so means the card will fail to finalize"*, and its second example is Mageseeker Warden
> stopping a unit being played to a battlefield. A play that fails to finalize is undone as
> though it never happened (§358.5), which leaves the unit where the play started: banished.
> That last step is this repo's reading, not a sentence Riot wrote.

**Question.** You control Mageseeker Warden (`OGN-070`, *"While I'm at a battlefield,
opponents can only play units to their base"*) at a battlefield. Your opponent plays Thrill
of the Hunt (`Fury/Body`, *"Banish a friendly unit, then its owner plays it to any
battlefield, ignoring its cost"*). What happens to their unit?

**Derived answer. It is banished and stays banished.** The banish is a legal instruction and
happens. The play that follows is to a battlefield, which Warden forbids, so it fails to
finalize and is undone (§355.17.b, §358.5). Nothing returns the unit.

**Why.** §358.3.a: *"If a Game Effect prevents the performance of a game action, that effect
doesn't prevent cards … that instruct a player to perform that game action from being played
… On resolution, that game action will be skipped as it is an impossible instruction. Example:
A player plays Here to Help when their opponent controls a Mageseeker Warden at a battlefield
… On resolution, no unit will be played."* Thrill is the same shape as Here to Help with a
banish in front of it, and a skipped later instruction does not undo an earlier one in the
same effect. The FAQ's Perched Grimwyrm answer states the general principle: *"In Riftbound,
'can't' beats 'can'."* Warden's "only to their base" is the "can't"; Thrill's "to any
battlefield" is the "can".

**The same reading covers** Rengar, Trophy Hunter's Ambush onto a battlefield (only base is
legal, so it comes down at base); LeBlanc, Deceiver's Reflection token "there" at a
battlefield (no token); and every "ready" in an enemy spell or ability while Warden is at a
battlefield, from Warden's second line (Irelia's legend, Arise!, Guards!, Ride the Wind,
Jayce's legend on gear, Akali's empowered ready, Pit Crew). The unit or gear still moves or is
played where it legally can; only the ready is negated (§358.3.a's Flash example).

## Temporal Breach on a unit at Rockfall Path leaves it banished

**Date:** 2026-10-30
**Source:** Derived in this repo from two FAQ answers, not a staff ruling. Seen at the table by Jay against Kai'Sa: "temporal breach… didn't let me add the unit back to the battlefield after banishing so then they stay banished." Ask a judge before relying on it at an event.
**Rules:** §054.1, §054.2, §355.17.b, §358.5
**Expires:** when Riot rules on it, or a Core Rules or FAQ update covers "banish, then play to the same location" against a play-location restriction

**Question.** A unit is at Rockfall Path (`SFD-216`, *"Units can't be played here"*). Temporal
Breach (`VEN-066`, 2E 1P, Hidden: *"Banish a unit, then its owner plays it to the same location,
ignoring its cost"*) chooses it. What happens?

**Derived answer. It is banished and stays banished.** The banish happens. The play is to Rockfall
Path, which forbids it, so it fails to finalize and is undone (§355.17.b, §358.5), leaving the unit
in banishment. One 2-Energy spell removes any unit on their Rockfall Path for good.

**Why.** Two FAQ answers compose it. The Dragon Roost answer names Rockfall Path as *"a restriction on
playing units to Rockfall Path"* and restates "can't" beats "can" (§054.1, §054.2). The Hostile
Takeover answer is Temporal Breach itself failing its play: *"The unit will remain in Banishment … During
the check legality step of finalization, the unit will be returned to banishment from the chain and all
actions taken will be undone."* Same shape as Mageseeker Warden stranding a Thrill of the Hunt target
(above).

**Why it matters.** Kai'Sa runs both: 73 of her 83 lists since 23 Oct 2026 have Temporal Breach and
Rockfall Path (`data/decks.json`). Against her, a unit on her Rockfall Path is one Breach from gone,
not bounced. Answers in Jay's Sivir decks: Abandon counters it (Reaction); Repulse (sideboard)
counters a spell choosing one friendly unit at a battlefield; Star-Crossed in response returns the
unit to hand first, so Breach loses its target.

## Switcheroo fizzles if the other unit leaves in response; a resolved swap stays

**Date:** 2026-10-25
**Source:** Derived in this repo, not a staff ruling; the second half rests on the rules FAQ (the Gangplank, Naval answer, which names Switcheroo). Seen at the table on 2026-10-25: an opponent answered Switcheroo with Sacrifice on their Thousand-Tailed Watcher, and no Might moved. Ask a judge before relying on the first half at an event.
**Rules:** §359.3.e.12, §359.3.e.5, §359.3.e.6
**Expires:** when Riot rules on it, or a Core Rules or FAQ update defines the swap game action

**Question.** You play Switcheroo (*"Swap the Might of two units at the same battlefield this
turn"*) on your unit and theirs. (1) They kill or sacrifice their unit in response. (2) They
do it after Switcheroo has resolved. Does your unit get the Might?

**Derived answer.** (1) **No swap.** At resolution their unit is off the board, so its Might
reads null (§359.3.e.12) and the swap computed from it is ignored; it is also no longer a legal
target (§359.3.e.5, §359.3.e.6). Your unit keeps its own Might; the spell is spent. (2) **Your
unit keeps it for the turn.** The FAQ: a swap "calculates the difference in Might and generates
two effects: an increase, and a decrease". Each is its own "this turn" effect, already applied,
so the other unit leaving afterwards changes nothing.

**Why.** The test from the handbook's section on a source leaving the board: does the
instruction have to read anything off the departed unit? A swap reads both Mights, so in case
(1) it does, and the read is null. In case (2) the reading is done.

## The Baron Pit is a battlefield: once it is on the board, the final point by conquer needs all three

**Date:** 2026-10-28
**Source:** Derived in this repo from §185.2.d (added 21 Nov 2026), and the same answer from community judges ([RiftJudge 10117](https://app.riftjudge.com/questions/10117), [RiftJudge 11487](https://app.riftjudge.com/rulings/11487/if-my-opponent-is-at-7-and-he-plays-baron-nashor-do-the-points-received-from-bar), [riftboundfaq.com](https://www.riftboundfaq.com/cards/baron-nashor)). Still no Riot staff ruling. It matters against Riven, The Exile, whose tournament lists run Baron Nashor (80% of her Radiance results, 28 Oct 2026).
**Rules:** §185.2.d, §187.8, §187.9, §471.1, §471.2, §473.1.a.1, §473.1.b.1
**Expires:** when Riot rules on it, or a Core Rules or FAQ update says how battlefield tokens count for the Final Point

**Question.** Baron Nashor adds the Baron Pit battlefield token to the board and enters there.
You are at 7, you held one battlefield this turn, and you conquer the other. Is that the
eighth point?

**Derived answer. No: you draw a card instead.** The final point by conquer needs every
battlefield scored this turn (§473.1.b.1), and the Pit is one of them. A **hold** at 7 still
wins: hold points are not gated (§473.1.a.1).

**Why.** The Baron Pit is "a domainless battlefield token" (§187.9), and a token **is** its type:
*"Tokens have a type. They follow all rules for their type unless otherwise specified. Example: A token
unit is a unit."* (§185.2.d). So the Pit is a Battlefield, and §473.1.b.1's "Scored every Battlefield
this turn" counts it. (Until 21 Nov this entry said no rule stated that; §185.2.d does.) Also, the other battlefield token is written to be scored:
the Brush reads "When you score here" (§187.8), and scoring is something a player does to a
battlefield, by conquering or holding it (§471.1, §471.2). So the Pit is a battlefield that can
be scored, and "every Battlefield" counts it. The practical upshot against Baron: hold your two
battlefields and win by holding, not by conquering.

**Added 23 Nov 2026 (for the turn solver, `lib/turn.mjs` op `addPit`).** Two more steps, derived, no ruling read:

1. **Baron conquers the Pit as he enters it.** He is played straight onto an open battlefield, so he
   establishes Control there when the showdown closes (§348.2.a), and gaining Control of a Battlefield
   not yet Scored this turn is a Conquer (§471.1, §468.5.d). It's the same premise as an open-battlefield
   play (Sneaky Deckhand, "Turn solver premises" below). RiftJudge 11487, cited above, asks about "the points
   received from" the Baron Pit, which assumes the same.
2. **A conquest that draws at the gate still Scores the battlefield.** *"Scoring is a distinct process
   from Gaining Points"* (§470.1). A Conquer is the Scoring (§471.1), and §473.1.b.1 swaps only the
   point for a draw. So when you play Baron at 7, the Pit is Scored (you draw), and a conquest of your
   other battlefield afterwards has every battlefield Scored and gains the eighth point. The FAQ says
   the same in its own words ("only get the last point if you have already scored all of the other
   battlefields this turn", rules-faq.md, "Final point"). **Order matters:** Baron first, then the
   conquest. The other way round, the conquest draws, then the Pit's conquest draws too.

## Sivir, Mercenary's double conquest: spell moves, "spent" Power, and the Final Point

**Date:** 2026-11-21
**Source:** Derived in this repo from the Core Rules and the FAQ's Jhin answer; no Riot staff ruling or community ruling read. Asked while building a new Sivir (Battle Mistress) deck.
**Rules:** §144.4, §451.1, §810.1.c, §810.1.c.3, §135.2.e.5.b, §445.1, §811.1.b, §805.1, §471.1, §473.1.b.1
**Expires:** when Riot rules on any of the three points, or a rules update changes how effect moves or "spent" resources work

**Questions.** (1) Can a spell move (Ride the Wind: "Move a friendly unit and ready it"; Void
Assault) take a unit from one battlefield to another without Ganking? (2) Does Sivir's "If you've
spent at least [A][A] this turn" count Power from a Gold token, and Power paid to hide a card?
(3) Sivir conquers A, On the Hunt readies her, she ganks to B and conquers it: does that win from 6 or 7?

**Derived answers.**

1. **Yes.** Ganking only adds a destination to the *Standard Move* (§810.1.c, §810.1.c.3: "only new
   options for the Standard Move"); the base ↔ battlefield limit is §144.4's, which is the Standard
   Move's. An effect move is a different action, and *"The source of the Move will provide details on
   any restrictions on legality for Destination"* (§451.1). Ride the Wind names none, so any
   battlefield is a legal destination.
2. **Yes to both.** Gold adds [A], which *"can be spent to pay a Power cost of any Domain"*
   (§135.2.e.5.b). Paying a cost removes it from the pool (§445.1), and the FAQ's Jhin answer treats
   resources paid for a card as spent even if the card is later countered. Hiding is "pay [A]"
   (§811.1.b), so it counts too. So does Accelerate's [1][Chaos] (§805.1): **Sivir played with
   Accelerate has spent 2 Power on her own** (1 for her cost, 1 for Accelerate), so she enters ready
   with +2 Might and Ganking.
3. **Yes.** Conquering A scores it (§471.1); at 7 the conquest of B needs every battlefield scored
   this turn (§473.1.b.1), and A was. From 6 that's 6 → 7 → 8. (With a Baron Pit on the board, it
   needs the Pit too.)

**Weakest link:** point 1 rests on reading §451.1 as the only limit on effect moves. Ask a judge
before an event depends on it.

## Turn solver premises: combat membership, recalls, exhausted Gold, walk-ins

**Date:** 2026-11-21
**Source:** Derived in this repo from the Core Rules, for `lib/turn.mjs`; no Riot staff ruling read.
**Rules:** §466.2.c.1, §466.2.c.3, §468.1.a.2, §348.2.a, §348.2.a.1, §144.2, §144.3, §415.4, §323.5
**Expires:** when a Core Rules update changes combat designations, recalls, exhaust costs or non-combat showdowns

1. **Every unit at the battlefield fights.** *"Units at the Contested Battlefield controlled by the Attacker or
   Defender gain the Attacker or Defender designation now"* (§466.2.c.3). The attacker is *"the player whose
   unit(s) applied the Contested status"* (§466.2.c.1): so when Irresistible Faefolk pulls their unit into a
   battlefield we control, **they** are the attacker there and we defend with everything at it.
2. **Losing attackers go back to base**: *"Recall Attackers present at the Battlefield if Defenders are still
   present"* (§468.1.a.2). They stay exhausted (the move's cost, §144.2); On the Hunt can ready them again.
3. **Several units moving together is one move** (§144.3), so they fight as one attack.
4. **An empty battlefield is conquered when its showdown closes** with only our units there (§348.2.a, a Conquer
   if not yet scored this turn, §348.2.a.1). Their Reactions can still answer the unit before it closes.
5. **Gold that enters exhausted adds nothing this turn.** Gold's ability costs exhausting it, and *"When
   Exhausting is listed as a Cost, then the Action must be able to be completed for the cost to be paid"*
   (§415.4). So Battle Mistress's and Pyke's Gold, played exhausted, are next turn's Power.
6. **Leaving a battlefield empty gives it up** (§323.5): Sivir ganking A → B leaves A uncontrolled, but A's
   conquest this turn still counts as scored for the eighth point (the Mercenary ruling, point 3).

**Weakest link:** point 4's window: which of their cards can answer a lone unit in a non-combat showdown is
read from `fight()` (bounce, kill, damage); Ambush units played into it are not modelled.

## Turn solver premises (2): tokens are played; "can't play cards" includes face-down cards

**Date:** 2026-11-22
**Source:** Derived in this repo from the Core Rules, for `lib/turn.mjs`'s card-text executor; no Riot staff ruling read.
**Rules:** §185.2.a, §811.1.c.1, §811.1.c.3
**Expires:** when a Core Rules update changes how tokens or hidden cards are played

1. **A token unit is played.** *"Tokens can be played by their owner if their card type is played, following all the
   applicable steps for playing a card"* (§185.2.a). So "when an opponent plays a unit" (Vex, Apathetic) triggers on
   a token unit too, and the solver stuns it.
2. **"Opponents can't play cards this turn" (Brynhir Thundersong) stops their face-down cards.** Playing from hidden
   is playing (§811.1.c.3). Hiding is not (§811.1.c.1), so it doesn't stop a hide.

**Weakest link:** point 1 assumes "plays a unit" counts token units; tokens aren't cards (§185), but the trigger names
a unit, not a card.

## Turn solver premises (3): face-down plays are free; open battlefields; Ambush; Zhonya's save

**Date:** 2026-11-22
**Source:** Derived in this repo from the Core Rules, for `lib/turn.mjs`; no Riot staff ruling read.
**Rules:** §811.1.b, §811.1.d.1, §822.1.b, §822.1.d, §170.11.c, §190.3.a.1, §348.2.a, §467.2.c.5
**Expires:** when a Core Rules update changes Hidden, Ambush, open battlefields or damage prevention

1. **A face-down card plays free, at its battlefield.** Hidden: *"Beginning on the next turn, this gains [Reaction]
   and you may play this, ignoring its base cost"* (§811.1.b); *"A hidden permanent must be played to that
   battlefield"* (§811.1.d.1). The solver plays ours only if hidden on an earlier turn.
2. **Ambush** is *"I may be played to a battlefield where you control Units"* with Reaction while played that way
   (§822.1.b): a defender's Ambush unit can join a fight from hand, and so can an attacker's. Rengar, Trophy Hunter's
   text widens it to battlefields with enemy units (§822.1.d).
3. **An open battlefield** is *"unoccupied and uncontrolled"* (§170.11.c). A unit played there contests it
   (§190.3.a.1) and its controller conquers when the showdown closes (§348.2.a): Sneaky Deckhand.
4. **Prevention applies at assignment** (§467.2.c.5): lethal counts the prevented damage.
5. **Zhonya's Hourglass is classified "no points change"**: its save recalls the unit, so the battlefield is left
   just as if it had died. The card survives for later turns.


## Turn solver premises (4): XP this turn turns Level on this turn; Hunt pays on every Conquer; Deploy goes anywhere

**Date:** 2026-11-23
**Source:** Derived in this repo from the Core Rules, for `lib/turn.mjs` (card-text batches 4 and 5); no Riot staff ruling read.
**Rules:** §728, §823.1.c.1, §823.2, §824.1.b.1, §824.1.d, §830.1.b.1, §740.2.a, §135.2.e.6, §135.2.e.6.c
**Expires:** when a Core Rules update changes XP, Hunt, Level, Deploy or "alone"

1. **XP gained this turn counts for Level this turn.** Level is *"functionally short for 'While you have [N] or more
   XP, this card gains [Text]'"* (§824.1.b.1), and it goes inactive *"as soon as the controlling player has less than
   [N] XP"* (§824.1.d). XP is a player resource (§728). So "gain N XP" is not a next-turn resource: the solver adds it
   to `s.xp` at once (until 23 Nov it was filed `later`, which was wrong).
2. **Hunt pays on the Conquer, even one swapped for a draw at 7.** Hunt is *"When I Conquer or Hold, my controller
   gains X XP"* (§823.1.c.1), summed across sources (§823.2). The Conquer happens whether or not its point is
   replaced (see the Baron Pit entry: Scoring isn't Gaining Points).
3. **Deploy gear goes to any battlefield.** *"Deploy grants permission for Gear to be played to any Battlefield,
   including enemy occupied and open battlefields"* (§830.1.b.1). Bomb tokens (§187.12) are Deploy gear.
4. **"Alone"** is no other friendly unit at the same location (§740.2.a). Units that die in the same combat weren't
   alone, so a Deathknell's "if I died alone" is taken before the dead are removed.
5. **A multi-domain card's Power is paid with any of its domains.** Signature spells (two domains, Epic, a champion
   tag) print the own-domain symbol `[C]` (§135.2.e.6), and *"A [C] shorthand on a card with multiple Domains is
   processed as any power of that card's Domains"* (§135.2.e.6.c, example Defiant Dance). Until 23 Nov the solver paid
   from the first listed domain only. Accelerate's `[C]` on a multi-domain unit is paid with any domain at all, per the
   modern FAQs (docs/rules.md, symbols table, which notes it contradicts §135.2.e.6.c's Tibbers example; the FAQ wins).

## Fight solver premises: answering a spell, cost changes on face-down plays, Repeat

**Date:** 2026-11-24
**Source:** Derived in this repo from the Core Rules, for `lib/fight.mjs` (feature 1: spells inside fights); no Riot staff ruling read.
**Rules:** §813.1.c.1, §355.9.a.2, §355.7, §356.1.b, §356.1.b.3, §356.3, §820.1, §820.3
**Expires:** when a Core Rules update changes Reaction timing, targeting spells on the chain, cost increases or Repeat

1. **A spell can be answered before it resolves.** Reaction is *"This can be played during Closed States on any
   player's turn"* (§813.1.c.1), and "spell" means *"finalized objects on the Chain"* (§355.9.a.2). So a counter
   (Defy, Lilting Lullaby) or a takeover (Rebuttal, Mystic Reversal) targets a spell the other side just played. The
   fight solver now gives that answer window to every spell; it still doesn't let a counter itself be countered.
2. **Cost increases apply to a face-down play.** Hidden plays "ignoring its base cost", which sets the base cost to zero
   (§356.1.b), but *"cost increases applied in subsequent steps may raise the card's Total Cost above zero"*
   (§356.1.b.3; increases are §356.3). So Helm of Suppression and Vex, Cheerless tax a face-down counter too.
3. **"Can't be chosen"** means can't be targeted: when a card chooses objects they are targeted (§355.7). Alpha
   Wildclaw's smaller units drop out of the opponent's spell and ability targets.
4. **Repeat is paid as the spell is played** (an optional additional cost, §820.1) and executes the effect again
   (§820.3), so Syndra, Transcendent's granted Repeat is one play with a doubled effect, not a second spell.

## Turn solver premises (5): the opponent's own choices

**Date:** 2026-11-24
**Source:** Derived in this repo from the Core Rules, for `lib/turn.mjs` (feature 5); no Riot staff ruling read.
**Rules:** §115.1, §417.1, §323.5
**Expires:** when a Core Rules update changes turn order, recycling or cleanup control

1. **When a card makes the opponent choose, the solver takes the choice worst for us**, judged by our best continuation
   from each option (a short search), not by a static score: with Whirlwind they return our only attacker, not the unit
   that already scored.
2. **"Starting with the next player"** is the opponent in a two-player game: turn order is a repeating queue (§115.1).
3. **Recycled cards are gone for this turn**: recycling puts them on the bottom of the deck (§417.1). A battlefield whose
   last unit of its controller leaves loses its controller (§323.5).
4. **Invert Timelines' new hands are unknown.** The solver can't see the 4 cards they draw, so it keeps their known hand
   (it never credits the spell with stripping their tricks); our 4 are unknown too, so our hand is simply gone.

## Turn solver premises (6): additional costs, Equip costs, Weaponmaster, Assault that sums

**Date:** 2026-11-24
**Source:** Derived in this repo from the Core Rules, for `lib/turn.mjs` and `lib/versus.mjs` (feature 6); no Riot staff ruling read.
**Rules:** §355.1.a, §356.2, §821.1.c.6, §807.2, §823.2, §820.1
**Expires:** when a Core Rules update changes additional costs, Weaponmaster, Assault, Shield or Hunt

1. **Optional additional costs are chosen as the card is played** (§355.1.a) and added to its cost (§356.2). The solver
   tries each: spending buffs, discarding, returning a gear, killing units, paying any amount of Power, exhausting the
   legend, and applies what the card says paying it buys (a lower cost, a free spell, a bigger effect).
2. **Weaponmaster** attaches one of our Equipment for its Equip cost reduced by {A}, ignoring Equip's timing, and the unit
   isn't chosen (§821.1.c.6; handbook "Weaponmaster"). Every Equip cost form is read now ("[Equip] [e1]{Fury}" and the
   rest), not only "[Equip] {Rune}".
3. **Assault, Shield and Hunt sum across sources**: *"the Assault Value of all granted Assault keywords is summed"*
   (§807.2, its example: Petty Officer's [Assault] plus Cleave's [Assault 3] is Assault 4); Hunt likewise (§823.2). Until
   24 Nov the shared reader took the largest instance.
4. **A Repeat paid by discarding** (Square Up) or granted by Temporal Portal executes the effect again (§820.1).

## Turn solver premises (7): walk-in conquests trigger, Temporary deaths are deaths, the Beginning Phase's rune count

**Date:** 2026-11-24
**Source:** Derived in this repo from the Core Rules and the handbook (`docs/rules.md`), for `lib/turn.mjs` (the polish of
the last 49 cards); no Riot staff ruling read.
**Rules:** §348.2.a, §348.2.a.1, §808, §808.1.d, §816.1.b–c, §315.2, §315.3.b, §428.2
**Expires:** when a Core Rules update changes Conquer, Deathknell, Temporary or the Beginning and Channel Phases

1. **Walking into an empty battlefield is a Conquer** (§348.2.a, §348.2.a.1; premise 4 of the first list), so "When I
   conquer" triggers fire on it. Until 24 Nov the solver scored the point but skipped the triggers (Tryndamere, Yone and
   every other conquer trigger only fired after a fight).
2. **A [Temporary] unit's death at the start of the Beginning Phase is a death** (§816.1.b–c), so its Deathknell runs
   (§808); so does a unit killed by Shard of Undoing. A banish is not a death (§428.2): no Deathknell, which is what
   Smite's "banish it instead" buys.
3. **"At the start of your Beginning Phase"** comes before the Channel Phase (§315.2, §315.3.b): the runes we had then
   are this turn's less the two channelled. Oasis Raider and Forsaken Baccai compare that with the opponent's runes,
   which the position has to give (`rift close --their-runes`); unknown is not met.
4. **Discarding one card is our choice from hand**; after "draw 1" the drawn card (unknown to the solver) may be the one
   discarded, so that option is always open.

## Turn solver premises (8): counters can be countered, Accelerate away from the hand, Hierophant's runes

**Date:** 2026-11-24
**Source:** Derived in this repo from the Core Rules and the handbook (`docs/rules.md`), for `lib/turn.mjs` and `lib/fight.mjs`;
no Riot staff ruling read.
**Rules:** §813.1.c, §355.9.a.2, §805, §805.6.a
**Expires:** when a Core Rules update changes Reaction timing or Accelerate

1. **A counter is a spell on the chain, so a Reaction can answer it** (§813.1.c): our Defy can counter their Abandon, and
   then our spell resolves. The solver searches one answer back (a counter to that counter isn't searched).
2. **Rek'Sai, Breacher's granted [Accelerate]** is the keyword's optional additional cost, [1][C], paid as the unit is
   played (§805): face down, from the trash or from the discard, as well as from the Champion Zone. The unit enters ready
   as a replacement, so nothing watching for a unit becoming ready fires (§805.6.a).
3. **Esteemed Hierophant** prevents enemy spell and ability damage while its controller has 7+ runes, in the main phase
   as well as in fights. Their rune count comes from the position (`rift close --their-runes`); unknown is read as 7+.

## Turn solver premises (9): legends, and where units are played

**Date:** 2026-11-24
**Source:** Derived in this repo from the Core Rules and the handbook (`docs/rules.md`), for `lib/turn.mjs` and `lib/match.mjs`;
no Riot staff ruling read.
**Rules:** §355.2.a, §135.2.e.2, §143.4.a, §805
**Expires:** when a Core Rules update changes where units are played or how legends' abilities work

1. **A unit is played to our base or to a battlefield we control** (§355.2.a). Until 24 Nov the solver played units to
   base only. From a battlefield a unit needs Ganking to reach another one, so it only gains from a battlefield
   when it enters ready there (The Exile, Accelerate) or its text reads where it was played.
2. **Our legend is "me" in its own text.** Its {T} and "exhaust me" exhaust it (§135.2.e.2), it readies and is Empowered
   like a unit, and its triggers ("when you conquer", "when you stun", "when you win a combat" …) are ours.
3. **Restricted Adds pay only what they say**: Daughter of the Void's {A} only spells, Fire Below the Mountain's only gear
   and gear abilities (Equip included), Iron Revenant's only units and gear, Butcher of the Sands' Energy only units and
   unit abilities, Scorn of the Moon's Energy only inside a showdown.
4. **On model boards the legend starts the Main Phase ready** (the Awaken Phase readied it), except a Gold legend whose
   Gold the model already took this turn.
5. **Errata'd and reprinted wordings read as one card**: the solver reads every printing's text (a curly apostrophe or a
   doubled period is typography; errata wording gets its own entry).

## Turn solver premises (10): Power by domain in fights, Rogue Assassin's rescue, units in their hand

**Date:** 2026-11-24
**Source:** Derived in this repo from the Core Rules and the handbook (`docs/rules.md`), for `lib/fight.mjs` and `lib/turn.mjs`;
no Riot staff ruling read.
**Rules:** §135.2.e.6, §355.2.a, §813.1.c, §822.1.b
**Expires:** when a Core Rules update changes rune Power, showdown timing or where units are played

1. **A card's Power comes from its own domains** (§135.2.e.6; any of a multi-domain card's, any for a no-domain card),
   inside fights as outside. Runes recycle for Power ready or not; Gold and added {A} pay any. Cost increases (taxes,
   Vex, Cheerless) are {A}. An opponent typed in as `--their-budget E/P` has no domains, so only totals count for them.
2. **Rogue Assassin's rescue** happens in the showdown, after attack triggers and before combat damage: the unit leaves
   for base and, if she's Empowered, is readied, so it can attack again this turn. The solver tries the fight both ways.
3. **A unit in their hand matters on our turn only if they can play it then**: [Ambush] into our fight (§822.1.b), or a
   [Reaction] / [Action] unit into a showdown at a battlefield they control (§355.2.a, §813.1.c). Any other unit can't
   be played on our turn, so its text can't change it.


## Battle Mistress and Hidden: hide costs make Gold, one Gold per ready, Defy reads the printed cost

**Date:** 2026-11-26
**Source:** Derived in this repo from the Core Rules and the FAQ's Temporal Portal answer; no Riot staff ruling or community ruling read. Asked while choosing a direction for a from-scratch Sivir brew (`decklab/sivir-scratch.md`).
**Rules:** §164.2.b, §164.2.b.1, §811.1.b, §811.1.c.1, §315.1.b, §415.4
**Expires:** when Riot rules on what a hidden card's cost is, or a rules update changes how rune abilities or Hidden are paid

**Questions.** (1) When a hide cost ([A]) is paid by recycling a rune, does it trigger Battle Mistress ("When you
recycle a rune, you may exhaust me to play a Gold gear token exhausted")? (2) How many Golds can the legend make a turn?
(3) Can Defy ("Counter a spell that costs no more than [E4] and no more than [A]") counter a spell played from face
down, which was played "ignoring its base cost"?

**Derived answers.**

1. **Yes.** A rune makes Power only by its own ability, *"[Reaction][>] Recycle this: Add [C]."* (§164.2.b), so any
   Power paid from a rune, a hide cost included, is a rune recycled. Hiding is *"you may pay [A] to hide this
   facedown"* (§811.1.b), a cost like any other; it is not a play (§811.1.c.1), but the legend triggers on the recycle,
   not on a play.
2. **One per ready.** The legend exhausts to make the Gold, so she makes one, then waits to be readied: by the Awaken
   Phase (§315.1.b) or by *"When one or more enemy units die, ready me."* So a turn cycle gives one Gold, plus one per
   time enemy units die. If she's still ready on their turn, a Power paid then (a Reaction) makes it. The Gold enters
   exhausted and is next turn's Power (§415.4; "Turn solver premises", point 5).
3. **Defy reads the printed cost.** The Core Rules settle it, with Defy as their own example: *"Effects that need to
   determine a card or token's cost for any purpose always use its printed … cost, even if that cost is increased,
   decreased, or ignored as the card is played. Example: Defy … only checks the printed or copied cost of its target"*
   (§206; also §356.1.c, and the FAQ's Temporal Portal answer). So a hidden Switcheroo (2E 2P) can't be countered by
   Defy; a hidden spell of 4 Energy or less and 1 Power or less can.

**Weakest link:** none left on point 3 (§206, added 27 Nov after the rules audit).

## Fizz recasts in the Main Phase; Defy works in showdowns; Vex, Apathetic stuns every unit we play

**Date:** 2026-11-27
**Source:** Derived in this repo from the Core Rules, the FAQ's Flow answer and card text; no Riot staff ruling read. Asked while setting the identity of a from-scratch Sivir brew (`decklab/sivir-scratch.md`).
**Rules:** §420.3, §420.3.a, §420.3.b, §420.1.a, §806.1.a, §813, §135.2.e.5.b
**Expires:** when Riot rules on Fizz's play or Vex's trigger, or a Core Rules update changes Limited Play or Reaction

**Questions.** (1) Can Defy be cast during a showdown (combat)? (2) Fizz, Trickster: "When you play me, you may play a
spell from your trash with Energy cost no more than [3], ignoring its Energy cost. Recycle that spell after you play
it. (You must still pay its Power cost.)" When, and how? (3) Vex, Apathetic: "When an opponent plays a unit while I'm
at a battlefield, [Stun] it." Which of our units does it hit?

**Derived answers.**

1. **Yes.** Defy has [Reaction]: *"Everything Action grants, plus closed states"* (`docs/rules.md`, §813); Action
   allows plays *"during showdowns, on anyone's turn"* (§806.1.a). So Defy can counter a spell cast in combat.
2. **During Fizz's play effect, so on our turn when Fizz is played.** Fizz's effect makes a Limited Play (*"Game effects
   may result in cards being Played as part of their resolution"*, §420.3; *"This treats Play as a Limited Action"*,
   §420.3.a), with all steps of Play as normal except what Fizz changes (§420.3.b): the Energy cost is ignored, and the
   Power cost is paid, which a Gold can pay in any domain (§135.2.e.5.b). Fizz is a plain unit, so the recast happens
   when we play Fizz, in our Main Phase, never in their combat. That suits pumps before an attack (Punch First) and On
   the Hunt after a first conquest. Switcheroo still needs two units at one battlefield. With no eligible spell in the
   trash, nothing happens (§420.3.c). The FAQ's Flow answer says Fizz's "recycle that spell" works like Flow's banish:
   it applies whenever the spell leaves the chain.
3. **Every unit we play while their Vex is at a battlefield,** wherever ours goes: "while I'm at a battlefield" is Vex's
   location. Stunned, it deals no combat damage this turn (§424.1.b), and *"They can't move it this turn"*: its
   controller can't, though another player's effect still could. So Sivir with Accelerate, or
   Rengar ambushing into a fight, does nothing the turn Vex sees it. Units already on the board aren't affected, and Vex
   is 4 Might with [Deflect] (we pay an extra [A] to choose her with a spell).

**Weakest link:** point 2 reads Fizz's play as a Limited Play that skips timing permissions (§420.3.a); a judge should
confirm before an event depends on Fizz casting a non-Action spell.

## Charm on a unit in base makes its controller the attacker; Repulse can't protect a unit in base

**Date:** 2026-11-27
**Source:** Derived in this repo from the Core Rules and card text; no Riot staff ruling read. Asked while planning Sivir Is Trying Her Best against Master Yi (Jay: "it can make playing things to base dangerous").
**Rules:** §190.3.a, §190.3.a.1, §466.2.c.1, §451.1
**Expires:** when Riot rules on who attacks after an opponent's effect moves a unit, or a Core Rules update changes Contested

**Questions.** (1) Their Charm ("Move an enemy unit.") moves our unit from our base to a battlefield they control.
Is there a combat, and who attacks? (2) Can Repulse ("Choose a friendly unit at a battlefield. Counter an enemy spell
or ability that chooses it and no other friendly unit.") stop that Charm?

**Derived answers.**

1. **A combat, and we attack.** An effect move goes wherever its source allows (§451.1); Charm names no limit. Our unit
   arriving there applies Contested: *"Units moving to or being played to a battlefield apply Contested status if that
   Battlefield is not already Contested and that Unit's controller does not already control that battlefield"*
   (§190.3.a.1). *"The Attacker is the player whose unit(s) applied the Contested status to the Battlefield"*
   (§466.2.c.1). So against Master Yi, Wuju Bladesman (*"While a friendly unit defends alone, it gets +2"*) our unit
   attacks their lone, buffed defender on their turn, when En Garde is likely to be up too.
2. **No, not while the unit is in base.** Repulse chooses *"a friendly unit at a battlefield"*, and a base isn't a
   battlefield. It does protect a unit already at a battlefield from a Charm that chooses it and no other friendly unit.
   A unit that *"can't be chosen by enemy spells and abilities"* (Ruin Runner) can't be Charmed anywhere.

**Weakest link:** point 1 rests on Charm moving a base unit to any battlefield: §451.1 (*"The source of the Move will
provide details on any restrictions on legality for Destination"*) and the FAQ's Charm answer (`docs/rules-faq.md`,
the Charm entry), which treats Charm's move the same way as Showstopper's. Only residual doubt is left.

## Hallowed Tomb returns a dead Sivir, Mercenary to the Champion Zone, where she can be played again

**Date:** 2026-11-27
**Source:** Derived in this repo from the Core Rules and the FAQ's Hallowed Tomb answer; no Riot staff ruling beyond the FAQ. Asked while tuning Sivir Is Trying Her Best against removal decks (Kai'Sa, LeBlanc).
**Rules:** §103.3.a.3, §108.3.c, §108.3.c.1, §108.3.d
**Expires:** when a Core Rules or FAQ update changes the Champion Zone or what counts as the Chosen Champion

**Question.** Hallowed Tomb: "When you hold here, you may return your Chosen Champion from your trash to your Champion
Zone if it is empty." After their removal kills Sivir, Mercenary (our Chosen Champion, one copy in the deck), does a
hold at the Tomb bring her back, and can she be played again?

**Derived answer.** Yes, on each hold at the Tomb while she's in the trash and the zone is empty.
- *"A player's Chosen Champion is both the specific card chosen … and also any Champion Unit with the same name"*
  (§103.3.a.3). The FAQ's Hallowed Tomb answer: *"the updated rules treat all copies of the card you designated as your
  Chosen Champion as interchangeable."*
- Returning to the zone works *"only … if there is not a card already in this zone"* (§108.3.c.1).
- From there *"The Chosen Champion can be played from here as normal"* (§108.3.d).

**Weakest link:** none in the reading; the model doesn't implement Hallowed Tomb (`lib/match.mjs` plays only five
battlefields' text), so its value is untested.

## Falling Star and Icathian Rain: the 8 Dec "Do this N times" catalog text is not the card's current wording

**Date:** 2026-12-09
**Source:** Derived in this repo from the Core Rules, the Spiritforged FAQ (Dave Guskin's note) and the Rules FAQ; no Riot staff ruling that the errata was reverted. Found when Riot's card feed changed these two cards on 8 Dec and the daily refresh went red.
**Rules:** §388.1, §388.1.a, §429.5.d
**Expires:** when Riot publishes an errata or FAQ that names Falling Star or Icathian Rain again, or when the feed's text matches the errata's new half

**Question.** The feed now reads "Do this 2 times: Deal 3 to a unit. (You can choose different units)." (Falling Star; Icathian Rain "6 times", 2 damage). Is that a change to how the cards play?

**Derived answer.** We treat it as the feed showing the OLD (Origins) text, and keep playing the errata'd cards.
- "Do this" followed by "N times" is a Reflexive Trigger: *"The Reflexive Trigger will thus be added to the chain N times"* (§388.1.a). Played that way the spell has no targets of its own; each instance is put on the chain separately and resolves one at a time.
- The Spiritforged errata (2026-01-14) replaced exactly that with N plain instructions: *"you pick all the targets up front, the other player can react before any of it resolves"*, and called the reflexive version *"a mistake"*. The errata pages are unchanged, and nothing in the news feed or FAQ reverses it.
- So the two wordings do not play the same. `scripts/build-errata.mjs` marks both cards `catalog-stale` (the overlay still wins) through its `reflexOld` comparison; the engine and the app read the split form.

**Weakest link:** whether Riot reverted the errata on purpose. If so, both cards become reflexive triggers again (no targets on cast, Deflect per instance, resolve in reverse order) and the engine's Falling Star test, `docs/fundamentals.md` and this entry all need redoing.
