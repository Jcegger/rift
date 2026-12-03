// The new engine's game state: one plain, serialisable object (JSON in, JSON out), so a game can be saved, replayed from a
// seed, and shown to a player agent through `viewFor` without anything hidden leaking.
// Design and phases: engine/README.md. Rules cited by § number come from docs/rules.md and docs/rules-full.md.
import { next, shuffle } from "./rng.mjs";
import { might } from "./units.mjs";
import { unrunnable, planOf } from "./effects.mjs";

export const VICTORY = 8;          // §487.3 (1v1)
export const BATTLEFIELDS = 2;     // §487.4

// ── lists → decks ───────────────────────────────────────────────────────────────────────
const cardOf = (cat, code) => cat.BY.get(code) || null;

// One catalog card per main-deck copy, in a fixed order (name, then code) so a list is the same deck under every seed.
// The Chosen Champion (§103.3.a.2) comes out of the main deck: the legend's champion tag matches the unit's name before ", ".
export function deckFor(list, cat) {
  const main = [], runes = [], battlefields = [];
  let legend = null;
  for (const [code, q] of Object.entries(list)) {
    const c = cardOf(cat, code);
    if (!c) throw new Error(`engine: unknown card code ${code}`);
    if (c.t === "Legend") legend = c;
    else if (c.t === "Battlefield") battlefields.push(c);
    else if (c.t === "Rune") for (let i = 0; i < q; i++) runes.push((c.d || [])[0]);
    else for (let i = 0; i < q; i++) main.push(c);
  }
  if (!legend) throw new Error("engine: a list needs a Legend");
  main.sort((a, b) => (a.n < b.n ? -1 : a.n > b.n ? 1 : a.c < b.c ? -1 : a.c > b.c ? 1 : 0));
  const tags = new Set(legend.g || []);
  const champs = main.filter((c) => c.t === "Unit" && c.n.includes(", ") && tags.has(c.n.split(", ")[0]));
  const champ = champs.slice().sort((a, b) => (a.e || 0) - (b.e || 0) || a.n.localeCompare(b.n))[0] || null;
  if (champ) main.splice(main.indexOf(champ), 1);
  return { legend, champ, main, runes, battlefields };
}

// Every card of a list the engine can't run yet, with why: [{ name, why: [sentence…] }] (the same card once). A legend is read
// like a permanent (its activated abilities); a battlefield has no plan yet, so only one with no text runs; a rune has no text. engine/README.md phase 3: a game
// refuses to start with such a card in either list, because a card the engine silently skips makes it play a different deck.
export function unrunnableIn(list, cat) {
  const out = new Map();
  for (const code of Object.keys(list)) {
    const c = cardOf(cat, code);
    if (!c || c.t === "Rune") continue;
    const why = unrunnable(c);
    if (why.length) out.set(c.n, { name: c.n, why });
  }
  return [...out.values()];
}

// ── a new game ──────────────────────────────────────────────────────────────────────────
// first: which side takes the first turn (0 or 1). §111–117 (setup), §487.5 (each player's battlefield).
export function newGame(listA, listB, cat, { seed = 1, first = 0, allowPartial = false } = {}) {
  if (!allowPartial) {
    const bad = [listA, listB].flatMap((l, side) => unrunnableIn(l, cat).map((b) => `${"AB"[side]}: ${b.name} (${b.why[0]})`));
    if (bad.length) throw new Error(`engine: a game won't start with cards it can't run (${bad.length}): ${bad.slice(0, 8).join("; ")}${bad.length > 8 ? "; …" : ""}`);
  }
  const s = { rng: seed >>> 0, nid: 1, turn: 0, active: first, first, phase: "setup", winner: null, log: [],
    scored: [[false, false], [false, false]],   // scored[side][battlefield]: §472, once per battlefield per turn
    channelled: [false, false],                  // has this side had its first Channel Phase (§487.7)
    showdown: null,                              // { bf, combat, focus } while a showdown is open (§342–348)
    pending: [],                                 // triggers waiting to go on the chain (turn.mjs flushTriggers)
    chain: [],                                   // §327–340: { id, card, owner, ctrl, targets }, newest last; the turn is Closed while it has items
    bfs: [], players: [] };
  const decks = [deckFor(listA, cat), deckFor(listB, cat)];
  decks.forEach((d, side) => {
    const make = (card) => ({ id: s.nid++, card, owner: side });
    s.players.push({ side, legend: { id: s.nid++, card: d.legend, owner: side, ready: true }, champ: d.champ ? make(d.champ) : null,
      deck: shuffle(s, d.main.map(make)), hand: [], trash: [], banish: [],
      runeDeck: shuffle(s, d.runes.slice()), runes: [], units: [], gear: [], gold: 0, score: 0, xp: 0 });
  });
  // Each player brings one of their registered battlefields, chosen at random (§487.5).
  decks.forEach((d, side) => {
    const pool = d.battlefields.length ? d.battlefields : [{ n: "Plain battlefield", t: "Battlefield", x: "" }];
    const card = pool[Math.floor(next(s) * pool.length)];
    // contested: the side that applied Contested (§190.3.a), or null. stagedShowdown / stagedCombat: §323.7–323.9.
    s.bfs.push({ card, name: card.n, ctrl: null, down: [null, null], contested: null, stagedShowdown: false, stagedCombat: false });
  });
  return s;
}

// ── small helpers the whole engine shares ───────────────────────────────────────────────
export const other = (side) => 1 - side;
export const unitsAt = (s, side, at) => s.players[side].units.filter((u) => u.at === at);
export const log = (s, text) => { s.log.push({ turn: s.turn, side: s.active, text }); };

export function draw(s, side, n = 1) {
  const p = s.players[side];
  for (let i = 0; i < n; i++) {
    if (!p.deck.length) burnOut(s, side);
    if (p.deck.length) {
      p.hand.push(p.deck.shift());
      if (((s.drawn ||= [0, 0])[side] += 1) === 2)                   // "When you draw your second card each turn" (Frigid Jewel); `expire` resets the count
        for (const g of p.gear) for (const x of planOf(g.card)?.watch || []) if (x.ev === "draw2") s.pending.push({ card: g.card, owner: g.owner, ctrl: g.owner, plan: x.plan, src: g.id, srcAt: g.at ?? -1 });
    }
  }
}

// Burn Out (§432): the trash goes back into the Main Deck, an opponent gains 1 point, and the draw finishes.
// An empty trash burns out again, point after point (§432.3), so the loop ends only because someone wins.
export function burnOut(s, side) {
  const p = s.players[side];
  p.deck = shuffle(s, p.trash.splice(0));
  s.players[other(side)].score += 1;
  log(s, `${who(side)} burns out; ${who(other(side))} gains 1 point`);
}
export const who = (side) => (side === 0 ? "A" : "B");

// The most a side may see of the game: everything public, its own hand, and only the count of the other's (§108.7.e).
export function viewFor(s, side) {
  const me = s.players[side], op = s.players[other(side)];
  const unit = (u) => ({ id: u.id, code: u.card.c, name: u.card.n, might: might(u), damage: u.damage || 0, ready: u.ready, at: u.at, stunned: !!u.stun, buffed: !!u.buff });
  const pub = (p) => ({ score: p.score, xp: p.xp || 0, handCount: p.hand.length, deckCount: p.deck.length, runes: p.runes.map((r) => ({ id: r.id, d: r.d, ready: r.ready })),
    runeDeckCount: p.runeDeck.length, units: p.units.map(unit), gear: p.gear.map((g) => ({ id: g.id, code: g.card.c, name: g.card.n, ready: g.ready, at: g.at ?? -1, on: g.on ?? null })),
    trash: p.trash.map((c) => c.card.n), banish: p.banish.map((c) => c.card.n), legend: { id: p.legend.id, code: p.legend.card.c, name: p.legend.card.n, ready: p.legend.ready },
    champion: p.champ ? p.champ.card.n : null });
  return { side, turn: s.turn, active: s.active, phase: s.phase, victory: VICTORY,
    showdown: s.showdown ? { ...s.showdown } : null, combat: s.combat ? { ...s.combat } : null,   // who attacks is public (§466.2.c)
    chain: s.chain.map((i) => ({ id: i.id, code: i.card.c, name: i.card.n, kind: i.trigger ? "trigger" : i.ability ? "ability" : "spell", text: i.card.x || "", controller: i.ctrl, targets: i.targets })),   // public (§328)
    bfs: s.bfs.map((b, i) => ({ i, name: b.name, ctrl: b.ctrl, contested: b.contested, scoredThisTurn: s.scored[side][i],
      facedown: b.down.map((d, sd) => (d ? (sd === side || s.lookDown?.[side] ? { id: d.id, name: d.card.n, hiddenOnTurn: d.turn } : { hidden: true }) : null)) })),   // a facedown card is Private to its controller (§128.4, §107.3.f)
    me: { ...pub(me), hand: me.hand.map((c) => ({ id: c.id, code: c.card.c, name: c.card.n, text: c.card.x || "", cost: { e: c.card.e || 0, p: c.card.p || 0, d: c.card.d || [] }, type: c.card.t, might: c.card.m ?? null })),
      champ: me.champ ? { id: me.champ.id, code: me.champ.card.c, name: me.champ.card.n } : null },
    opponent: pub(op), known: s.known?.[side] || null, log: s.log.slice(-40).map((e) => `T${e.turn} ${e.text}`) };
}
