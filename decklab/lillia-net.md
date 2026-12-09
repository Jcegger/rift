# Lillia net deck: Calm Mind tempo, China Regional Open 2nd of 2,047

Benchmark: none (Jay has no Lillia deck; the fallback for Friday is Evelynn, `decklab/evelynn-net.md`).
Draft list: `decklab/lillia-net.deck.txt` (China RO 2026-11-21, 胰脏@牌客盟, card for card; 5 flex copies differ from the 82-list consensus by at most 1 card each).
Sideboard: not built yet (stage 5, against the top 5 for a Bo3 field).

Why this list: the closest real list to the Radiance consensus (82 finishes, 38 events; best #1/124 Chengdu 2026-11-29).
The best US lists place far worse (best 9th of 27, 46th of 755), so the China list is the base and the sideboard is
tuned for Bo3, because some of those events may have been Bo1.

```identity
{
  "legend": "Bashful Bloom",
  "mode": "netdeck",
  "anchor": "net",
  "field": ["Evelynn", "Vex", "LeBlanc", "Rengar", "Kai'Sa"],
  "plan": "Tempo go-wide: make cheap Temporary 3-Might Sprites every turn, trade them for real units, and win the battlefields while the opponent's board stays smaller than yours.",
  "early": "Turns 1-3: play Ravenbloom Student or a Sprite Fountain, keep 1-cost reactions (Stupefy, En Garde, Defy) up, and use the legend (4 energy, less for each Temporary unit) once Sprites are out.",
  "mid": "Turns 4-6: Sprites and Lillia trade up; Smoke and Mirrors swaps a Sprite to a battlefield; Discipline, Battle Preparations and Mask of Foresight win the fights; each spell draws or pumps.",
  "lethal": "Not read off the list yet: the closing turn comes from Sprites at two battlefields with a pump spell in hand; to be written with Jay after games.",
  "winCondition": "Hold two battlefields over turns 6-8 on the back of Sprites that cost almost nothing.",
  "givesUp": "Evelynn (39% on RiftLite, n20) and Draven (27%, n11); a deck with few kill spells, so a big unit or a counter-heavy opponent is a problem; Sprites die at the start of your turn, so a stalled board loses its stock.",
  "worthDoing": "Net deck: Jay has no Lillia deck. It has the best top-8 rate of the three legends he was weighing (15% of placed lists) and beats Rek'Sai (73%) and Kai'Sa (72%).",
  "jobs": {
    "early-unit": { "by": 7, "target": 0.6 },
    "token": { "by": 9, "target": 0.85 },
    "counter": { "by": 9, "target": 0.4 }
  },
  "keyCards": ["Sprite Fountain", "Sprite Burst", "Lillia, Fae Fawn", "Ravenbloom Student", "Smoke and Mirrors"],
  "gates": [
    { "gate": "1 legend", "date": "2026-12-09", "confirmed": true, "jay": "let's see the deck!" },
    { "gate": "2 list", "date": "2026-12-09", "confirmed": true, "jay": "go for option 3 if u believe in it (China RO list as the base, sideboard tuned for Bo3)" },
    { "gate": "3 pilot it", "date": "2026-12-09", "confirmed": true, "jay": "yes, i'll pilot it, go to flex" },
    { "gate": "4 flex", "date": "2026-12-09", "confirmed": true, "jay": "eh just pick your fav, based on vibes (Claude picked: -Barbara +Twilight Shroud, -Back Off +Brutalizer; Karthussy Goat list from Piltover looked at and not taken)" }
  ]
}
```

## What `rift identity` says (9 Dec)

- **Fails "one copy across the champion's units":** it runs 2 Lillia, Fae Fawn (the Chosen Champion plus 1 in the main
  deck), against the 93% of good finishes with 1. Argued, not fixed: all 82 net-deck finishes run 2 (100%), because her
  own Sprite-making is the deck's engine. Anchor-side data beats the general rule here.
- **Barbara's warning is a misread:** the check thinks she needs Empowered; her text kills any enemy gear (7+ runes needed),
  and disempowers it only if it's Empowered.
- Changes against the net deck: 5 (all flex). Interaction copies: 3 (Riot suggests 6+); 11 usable on their turn.
- Weak jobs: counter 40% by 9 (2 Defy), stun 23% (1 Back Off).

## Turns (first draft, to be checked against games)

- **Turn 1-2:** Ravenbloom Student or Sprite Fountain (2 energy, plays a Sprite for free); hold Stupefy / Defy mana when the opponent has a unit to push.
- **Turn 3-4:** Lillia, Fae Fawn (Accelerate if you can spare the rune), or the legend's Sprite, now cheaper for each Temporary unit.
- **Decisions each turn:** attack with the Sprite you're about to lose (it dies at your next Beginning Phase anyway); keep Defy for their key spell versus using Stupefy / Discipline for the cantrip; spend Battle Preparations only when you can show off a gear.
