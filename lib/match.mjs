// Whole games, two decks, scored by the rules: `scripts/rift try` (points) and `lib/decklab.mjs`.
//
// The goldfish (lib/sim.mjs) plays one deck alone and can't see points. This plays our deck
// against a real list from the field, both sides with the same plain policy, and scores what
// the rules score (docs/rules.md, "The shape of a game"):
//   - two battlefields (1v1, §487.4); Hold: each battlefield you control at your Beginning
//     Phase, 1 point (§315.2.b.2); Conquer: gaining control of one you haven't scored this
//     turn, 1 point; once per battlefield per turn either way (§471, §472);
//   - the eighth point by Conquer only if you have Scored every battlefield this turn, else
//     draw 1 instead (§473.1.b); Hold and card points are never gated (§473.1.a.1);
//   - a win at a cleanup with 8 or more and strictly more than the other (§194.2);
//   - combat by lib/fight.mjs: both sides' best line with their tricks and face-down cards;
//     defenders left standing recall the attackers (§468.1.a), a mutual wipe leaves the
//     battlefield uncontrolled (§468.5.b), and a hidden card at a battlefield its controller
//     loses is trashed (§323.6.a);
//   - a battlefield with none of its controller's units left stops being theirs (§323.5):
//     removal that kills the last defender stops a hold.
//   - Evelynn, In Control's point (§383.2.a.1: she holds with a facedown card there), Sivir,
//     Mercenary's +2 Might and Ganking after two Power spent this turn, Battle Mistress's Gold.
//
// The policy, both sides: develop greedily (most expensive first), remove a unit that holds a
// battlefield alone or has 3+ Might, hide at battlefields you control, take empty
// battlefields, attack where the fight calculator says you conquer (or trade away their
// hold), then send the rest out to defend. What it doesn't play: other legends' abilities,
// most card text beyond the reader's effects, holding up mana on purpose, and hidden
// information (each side's fights see the other's hand). Its numbers are model games: read
// them as points and how they're made, never as a win rate.

import { effectsOf, bodyOf, keywordOf, withGear } from "./versus.mjs";
import { buildDeck, engineOf, rng, tokensOf } from "./sim.mjs";
import { fight, fightPlays } from "./fight.mjs";
import { compile } from "./cardtext.mjs";
import { solveTurn } from "./turn.mjs";   // a cycle (turn.mjs imports playMatch for closeReport); both are used at run time only

const topLevel = (log) => log.filter((l) => !/^\s/.test(l));
const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const MERC = /spent at least :rb_rune_rainbow::rb_rune_rainbow: this turn, I have \+(\d+) :rb_might:/i;
const PLAY_DRAW = /when you play me, draw (\d+)/i;
const TEMP_OFF_TURN = /if it's not your turn, give me \[Temporary\]/i;          // Momentary Companion
const HOLD_CHANNEL = /when i hold, channel (\d+) rune/i;                        // K'Sante, Courageous
// The real text breaks the line after "choose one —" and puts reminder text between Show Off and
// its payoff, so these two allow both. Written against a hand-typed copy of each card, they matched
// nothing in the catalog until 21 Nov 2026: Innovator never made a Gold in a simulated game.
const EXHAUST_GOLD = /when i become exhausted, choose one —\s*play a gold gear token/i; // Reckless Innovator
const SHOWOFF_ADD = /\[Show Off\] a card with \[Hidden\]\.(?:\s*\([^)]*\))?\s*When you play me, if you showed off, \[Add\]/i; // Gutter Guardian
const HERE_TO_HELP = /play a unit from hand to a battlefield you control, reducing its cost by :rb_energy_(\d+):/i;
const champion = (c) => isUnit(c) && /, /.test(c.n) && !c.token;
// The trash engine (Randyyy's plan): fill it, then use it.
const PLAY_LOOT = /when you play me, discard (\d+), then draw (\d+)/i;              // Ezreal, Prodigy
const MOVE_LOOT = /when i move, discard (\d+), then draw (\d+)/i;                    // Traveling Merchant
const MOVE_BURN = /when i move, you may \[burn (\d+)\]/i;                            // Shadow Order Disciple
const FIZZ = /when you play me, you may play a spell from your trash with energy cost no more than :rb_energy_(\d+):/i;
const FLIP_EMPOWER = /when you play me from face down, you may empower something here/i; // Tornado Warrior
const DEATH_GOLD = /once each turn, when an enemy unit dies while i'm at a battlefield, play a gold gear token/i; // Pyke, Returned
const EQUIP_RECYCLE = /\[Equip\] — :rb_rune_(\w+):, Recycle (\d+) cards from your trash/i; // Last Rites
const EQUIP = /\[Equip\] :rb_rune_(\w+):/i;                                           // Edge of Night (from hand)

// Each card-text reader and the card it was written for, so a test can hold every one against
// that card's real catalog text (lib/match.test.mjs). Add a reader here when you add one.
export const READERS = { MERC: [MERC, "Sivir, Mercenary"], PLAY_DRAW: [PLAY_DRAW, "Kinkou Initiate"],
  TEMP_OFF_TURN: [TEMP_OFF_TURN, "Momentary Companion"], HOLD_CHANNEL: [HOLD_CHANNEL, "K'Sante, Courageous"],
  EXHAUST_GOLD: [EXHAUST_GOLD, "Reckless Innovator"], SHOWOFF_ADD: [SHOWOFF_ADD, "Gutter Guardian"],
  HERE_TO_HELP: [HERE_TO_HELP, "Here to Help"], PLAY_LOOT: [PLAY_LOOT, "Ezreal, Prodigy"],
  MOVE_LOOT: [MOVE_LOOT, "Traveling Merchant"], MOVE_BURN: [MOVE_BURN, "Shadow Order Disciple"],
  FIZZ: [FIZZ, "Fizz, Trickster"], FLIP_EMPOWER: [FLIP_EMPOWER, "Tornado Warrior"],
  DEATH_GOLD: [DEATH_GOLD, "Pyke, Returned"], EQUIP_RECYCLE: [EQUIP_RECYCLE, "Last Rites"],
  EQUIP: [EQUIP, "Edge of Night"] };

// A list (code → copies) as a player: catalog cards, one object per copy.
// like: the list this one was changed from (a try or search candidate's deck as it is). Its copies keep their places, and an
// added card takes a removed card's place, so under one seed both decks draw the same cards at the same turns except
// where they differ. Without it a swap shifted every later card's place and before/after games barely paired (a planted
// -3 Nidalee +3 Possession read within noise over 120 games, 24 Nov 2026).
export function playerOf(list, cat, like = null) {
  const d = buildDeck(list, cat);
  const main = [];
  let champ = null;
  for (const code of deckOrder(list, cat, like)) {
    const c = cat.BY.get(code);
    const copy = { ...c };
    // "When I become ready, choose one to give me this turn — [Assault 2] [Deflect 2] [Ganking]"
    // (Jayce, Hammer in Hand): one keyword a turn, not all; played as the attacking pick.
    const pick = /choose one to give me this turn — (\[[^\]]+\])/i.exec(c.x || "");
    if (pick) copy.x = c.x.replace(/choose one to give me this turn — .*$/im, `I have ${pick[1]}.`);
    if (!champ && d.champ && c.n === d.champ.n) { champ = copy; continue; }
    main.push(copy);
  }
  const lx = (d.legend?.x || "").replace(/\([^)]*\)/g, "");
  // Legends played: Gold (Battle Mistress), a token ability (Azir's kind), and an added Power
  // for spells only (Kai'Sa's): "[E]: Add [A]. Use only to play spells."
  const battlefields = Object.keys(list).map((k) => cat.BY.get(k)).filter((c) => c && c.t === "Battlefield").map((c) => c.n);
  return { main, champ, legend: d.legend || null, runes: d.runes.slice(), legendGold: d.legendGold, readyOnDeath: d.readyOnDeath, ability: d.ability, battlefields,
    spellPower: /add :rb_rune_rainbow:\. use only to play spells/i.test(lx) };
}

// One code per main-deck copy, in a fixed order (name, then printing), so the same list is the same deck under every seed
// whatever order its keys came in (before 24 Nov a "-1 X +1 X" swap moved X to the end and dealt every game differently).
// With `like`, that list's order, the changes slotted into the removed copies' places (see playerOf).
export function deckOrder(list, cat, like = null) {
  const playable = (code) => { const c = cat.BY.get(code); return c && !/Legend|Battlefield|Rune/.test(c.t); };
  const seq = (l) => Object.entries(l).filter(([k]) => playable(k)).sort(([a], [b]) => { const x = cat.BY.get(a).n, y = cat.BY.get(b).n; return x < y ? -1 : x > y ? 1 : a < b ? -1 : a > b ? 1 : 0; })
    .flatMap(([k, q]) => Array(Math.max(0, q)).fill(k));
  if (!like) return seq(list);
  const want = new Map(Object.entries(list).filter(([k]) => playable(k)));
  const out = seq(like).map((k) => { const n = want.get(k) || 0; if (n > 0) { want.set(k, n - 1); return k; } return null; });
  const adds = seq(Object.fromEntries([...want].filter(([, n]) => n > 0)));
  for (let i = 0; i < out.length && adds.length; i++) if (out[i] == null) out[i] = adds.shift();
  return out.filter((k) => k != null).concat(adds);
}

const fx = (c) => (c.fx ??= effectsOf(c));
const isUnit = (c) => /Unit/.test(c.t);
const hidden = (c) => /\[Hidden\]/i.test(c.x || "");
const quick = (c) => /\[Reaction\]|\[Action\]/i.test(c.x || "");
// Removal the policy casts in its main phase: kill, banish, bounce, single-target damage.
const removalOf = (c) => !isUnit(c) && fx(c).find((e) => ["kill", "banish", "fight", "move"].includes(e.kind) || (e.kind === "bounce" && !e.needsFour)
  || (e.kind === "damage" && !e.split && !e.many));
const counterOf = (c) => fx(c).find((e) => e.kind === "counter");
// Whether a counter stops this spell (Defy: printed cost at most [4] and one Power, §206; Not
// So Fast: a spell that chooses their unit; a tax counter when the caster has nothing left).
const stops = (k, c, casterSpare) => k.maxE != null ? (c.e || 0) <= k.maxE && (c.p || 0) <= k.maxP : k.tax != null ? casterSpare < k.tax : true;
const tokens = (c) => (c.tok ??= tokensOf(c.x));
// A card fight.mjs can use (a trick or an answer), so worth keeping and hiding first.
const trick = (c) => !isUnit(c) && (fx(c).some((e) => ["pump", "minus", "swap", "stun", "bounce", "kill", "damage"].includes(e.kind)) || fightPlays(c));

function newPlayer(side, deck, r) {
  return { side, lib: shuffle(deck.main.map((c) => ({ ...c })), r), hand: [], runeDeck: shuffle(deck.runes.slice(), r), board: [],
    champ: deck.champ ? { ...deck.champ } : null, champName: deck.champ?.n || null, units: [], trash: [], score: 0, gold: 0, goldNext: 0,
    legend: deck.legend || null, legendGold: deck.legendGold, readyOnDeath: deck.readyOnDeath, legendReady: false, power: 0,
    ability: deck.ability, spellPower: deck.spellPower, add: 0, tempGold: 0,
    gear: [], pykeTurn: 0,
    st: { holds: 0, conquers: 0, stops: 0, eve: 0, gated: 0, mercTurns: 0, turnsFrom4: 0, flips: 0, helped: 0, channeled: 0, innovGold: 0,
      fizz: 0, fizzPump: 0, revives: 0, loots: 0, equips: 0, pykeGold: 0, resets: 0 } };
}

// ── paying: Energy from ready runes; Power from Gold, then recycling a rune of that colour ──
function payPlan(P, e, dom, q, spell = false) {
  const ready = P.board.filter((x) => x.ready), spent = new Set();
  // Exhaust for Energy the runes Power won't need first.
  const order = ready.slice().sort((a, b) => (a.d === dom) - (b.d === dom));
  if (order.length < e) return null;
  for (let i = 0; i < e; i++) spent.add(order[i]);
  const add = spell ? Math.min(P.add, q) : 0;
  let gold = Math.min(P.gold, q - add), need = q - add - gold;
  const recycle = [];
  const pool = P.board.filter((x) => (dom === "rainbow" || x.d === dom)).sort((a, b) => (spent.has(b) || !b.ready) - (spent.has(a) || !a.ready));
  for (const x of pool) { if (!need) break; if (x.ready && !spent.has(x)) { /* a ready rune recycled is Energy lost, fine */ } recycle.push(x); need--; }
  if (need) return null;
  return { spent, gold, recycle, add };
}
function pay(P, plan) {
  for (const x of plan.spent) x.ready = false;
  P.gold -= plan.gold; P.add -= plan.add || 0;
  for (const x of plan.recycle) {
    P.board.splice(P.board.indexOf(x), 1); P.runeDeck.push(x.d);
    if (P.legendGold && P.legendReady) { P.legendReady = false; P.goldNext++; }
  }
  P.power += plan.gold + plan.recycle.length + (plan.add || 0);
}
const costOf = (c) => ({ e: c.e || 0, dom: (c.d || [])[0] || "rainbow", q: c.p || 0 });
const canPay = (P, c) => { const k = costOf(c); return payPlan(P, k.e, k.dom, k.q, /Spell/.test(c.t)); };

function draw(P, n = 1) { for (let i = 0; i < n && P.lib.length; i++) P.hand.push(P.lib.shift()); }

// ── the game ─────────────────────────────────────────────────────────────────────────────
// bfNames: [deckA's battlefield, deckB's] for this game (each player brings one, §487.4). Played:
// Bandle Tree (a second facedown card there), Bandle Scouts' Academy (a Gold for each hide
// there), Packed Amphitheater (champion units there +1 Might), Sigil of the Storm (the
// conqueror recycles a rune), Emperor's Dais (on a conquer, pay 1 Energy: a unit there back to
// hand to replay, a 2 Might token in its place), Hallowed Tomb and Amateur Recital (on a hold; 27 Nov), Forbidding Waste
// (a lone defender -2, in lib/turn.mjs fights; 27 Nov). Others are played as plain battlefields.
// hideGoldOnly (side 0's policy, for testing): hide only when banked Gold pays, never a rune.
// onMain(position): on side 0's turns from closeFrom points (after holds), the position at the start
// of the Main Phase in lib/turn.mjs's shape, for the turn solver; onMainEnd({ won, score }) after
// that turn, with what this policy actually did from it.
// policy: "solver" (default since 24 Nov: lib/turn.mjs plays each Main Phase with the full card language, at a small search
// budget) or "greedy" (the older plain policy and its own readers, below). solve: the solver's budget.
export const POLICY_SOLVE = { maxNodes: 150, depth: 4, fightNodes: 400, develop: true };
// hiddenHands (solver policy): each side plans its Main Phase against a guess at the other's hand (as many cards as they hold,
// drawn from the cards it hasn't seen: their hand and library) and plays that plan against the real hand (lib/turn.mjs
// follow). hiddenSeed seeds the guesses apart from the game's own stream, so the deals stay paired.
// caution (hidden hands, 25 Nov; Jay: open runes call for caution, which is also what makes a bluff work): when the other
// side has runes up that would pay for a reaction its deck runs, the guess at its hand holds one at least this often,
// whether or not it really has one.
export function cautious(guess, rest, O, caution, g) {
  if (!caution || !guess.length) return guess;
  const readyE = O.board.filter((x) => x.ready).length, power = O.gold + O.board.length;
  const isReaction = (c) => quick(c) && (trick(c) || !!fx(c).find((e) => e.kind === "counter")) && (c.e || 0) <= readyE && (c.p || 0) <= power;
  if (guess.some(isReaction)) return guess;
  const pool = rest.filter(isReaction);
  if (!pool.length || g() >= caution) return guess;
  const out = guess.slice(); out[Math.floor(g() * out.length)] = pool[Math.floor(g() * pool.length)];
  return out;
}
// hiddenDown (on since 25 Nov; calibrate --open-down turns it off): the same for the other side's face-down cards, which
// until then each side saw, so no [Hidden] card ever ambushed (notes/swap-trace-2026-11-25.md).
export function playMatch(deckA, deckB, r, { maxTurns = 12, firstB = false, bfNames = [null, null], hideGoldOnly = false, onMain = null, onMainEnd = null, closeFrom = 5, policy = "solver", solve = POLICY_SOLVE, hiddenHands = false, hiddenDown = true, caution = 0, defendAll = true, hiddenSeed = 0, trace = null } = {}) {
  // trace: an optional callback, one event per turn (rift trace). It only reads; a game plays the same with or without it.
  const Ps = [newPlayer(0, deckA, r), newPlayer(1, deckB, r)];
  let lastLine = null, lastFull = null;
  const bfs = [0, 1].map((i) => ({ ctrl: null, down: [[], []], name: bfNames[i] || "" }));
  const slots = (b) => (bfs[b].name === "Bandle Tree" ? 2 : 1);
  for (const P of Ps) draw(P, 4);
  let uid = 0, winner = null, endTurn = null;
  const at8 = [null, null];
  const mk = (c, at) => ({ id: ++uid, c, at, ready: false });
  const token = (m) => ({ n: `${m} Might token`, t: "Unit", e: 0, p: 0, m, x: "", token: true });
  const unitsAt = (P, b) => P.units.filter((u) => u.at === b);
  const mercOn = (P, u) => MERC.test(u.c.x || "") && P.power >= 2;
  const cardFor = (P, u) => {
    const amph = u.at >= 0 && bfs[u.at].name === "Packed Amphitheater" && champion(u.c) ? 1 : 0;
    const merc = mercOn(P, u) ? Number(MERC.exec(u.c.x)[1]) : 0;
    const eq = (u.turnBonus || 0) + (u.buffed ? 1 : 0);   // a buff: +1 Might (§703)
    // Attached equipment: its Might bonus and its strip, as one card (lib/versus.mjs withGear).
    const c = withGear(u.c, P.gear.filter((g) => g.on === u).map((g) => g.c));
    return amph || merc || eq ? { ...c, m: (c.m || 0) + amph + merc + eq } : c;
  };
  // A unit exhausting (a move, an attack): Reckless Innovator makes a Gold (exhausted) each time.
  const exhaust = (P, u) => { if (!u.ready) return; u.ready = false; if (EXHAUST_GOLD.test(u.c.x || "")) { P.goldNext++; P.st.innovGold++; } };
  const channel = (P, n) => { for (let i = 0; i < n && P.runeDeck.length; i++) P.board.push({ d: P.runeDeck.shift(), ready: true }); };
  // Ganking the unit has itself (lib/versus.mjs keywordOf), counting attached gear's strips (Boots of
  // Swiftness) through cardFor. Conditional Ganking counts only where the sim models the condition:
  // Sivir, Mercenary's two Power (mercOn) and an [Empowered][>] line on an empowered unit. Ganking
  // granted to other units (Gem Jammer, Breakneck Mech) is not this unit's.
  const ganks = (P, u) => {
    const k = keywordOf(cardFor(P, u).x, "Ganking");
    return k.always > 0 || mercOn(P, u) || (!!u.empowered && k.cond.some((l) => /^\[Empowered\]\[>\]/i.test(l)));
  };
  const win = () => { for (const P of Ps) { const O = Ps[1 - P.side]; if (P.score >= 8 && P.score > O.score) return P.side; } return null; };

  // Control changes (§323.5, §323.6.a): no units of the controller there → uncontrolled, and a
  // hidden card at a battlefield its controller doesn't control goes to the trash.
  const cleanup = () => {
    bfs.forEach((bf, b) => {
      if (bf.ctrl != null && !unitsAt(Ps[bf.ctrl], b).length) bf.ctrl = null;
      for (const s of [0, 1]) if (bf.ctrl !== s && bf.down[s].length) { Ps[s].trash.push(...bf.down[s]); bf.down[s] = []; }
    });
  };
  let curTurn = 0;
  const die = (P, u) => {
    P.units.splice(P.units.indexOf(u), 1); if (!u.c.token) P.trash.push(u.c);
    for (const g of P.gear) if (g.on === u) g.on = null;   // equipment stays, unattached
    const O = Ps[1 - P.side]; if (O.readyOnDeath && O.legendGold) O.legendReady = true;
    if (O.pykeTurn !== curTurn && O.units.some((x) => x.at >= 0 && DEATH_GOLD.test(x.c.x || ""))) { O.pykeTurn = curTurn; O.goldNext++; O.st.pykeGold++; }
  };
  // Discard for the trash engine: a cheap unit Matriarch can bring back, else a cheap spell Fizz
  // can recast, else the most expensive card (the one least likely to be cast soon).
  const discardOne = (P) => {
    if (!P.hand.length) return;
    const has = (re) => P.hand.some((c) => re.test(c.x || "")) || P.units.some((u) => re.test(u.c.x || ""));
    const mat = P.units.some((u) => engineOf(u.c).revive && !u.empowered) || P.hand.some((c) => engineOf(c).revive);
    const unitFit = P.hand.filter((c) => isUnit(c) && (c.e || 0) <= 3 && (c.p || 0) <= 1).sort((a, b) => (a.e || 0) - (b.e || 0));
    const spellFit = P.hand.filter((c) => /Spell/.test(c.t) && (c.e || 0) <= 3).sort((a, b) => (a.e || 0) - (b.e || 0));
    const c = (mat && unitFit[0]) || (has(FIZZ) && spellFit[0]) || P.hand.slice().sort((a, b) => (b.e || 0) - (a.e || 0))[0];
    P.hand.splice(P.hand.indexOf(c), 1); P.trash.push(c);
  };
  // Star-Crossed's friendly half ("Return a friendly unit and an enemy unit"): the unit worth
  // replaying — Fizz with a spell in the trash, Ezreal, a used Matriarch with a unit to revive —
  // else the cheapest one. Not one at `notAt` (the fight it's cast in).
  const replayPick = (P, notAt = null) => {
    const mine = P.units.filter((u) => !u.c.token && u.at !== notAt);
    const val = (u) => (FIZZ.test(u.c.x || "") && P.trash.some((x) => /Spell/.test(x.t) && (x.e || 0) <= 3) ? 3 : 0)
      + (PLAY_LOOT.test(u.c.x || "") ? 2 : 0) + (u.empowered && P.trash.some((x) => isUnit(x) && (x.e || 0) <= 3) ? 2 : 0);
    return mine.sort((a, b) => val(b) - val(a) || (a.c.e || 0) - (b.c.e || 0))[0] || null;
  };
  const resetTo = (P, u) => { P.units.splice(P.units.indexOf(u), 1); for (const g of P.gear) if (g.on === u) g.on = null; if (!u.c.token) P.hand.push(u.c); P.st.resets++; };
  // A unit moving (to a battlefield, into a fight): Merchant loots, Disciple burns its top card.
  const onMove = (P, u) => {
    let m = MOVE_LOOT.exec(u.c.x || "");
    if (m) { for (let i = 0; i < Number(m[1]); i++) discardOne(P); draw(P, Number(m[2])); P.st.loots++; }
    m = MOVE_BURN.exec(u.c.x || "");
    if (m) for (let i = 0; i < Number(m[1]) && P.lib.length; i++) P.trash.push(P.lib.shift());
  };
  const score = (P, b, scored, how) => {
    if (scored.has(b)) return;
    scored.add(b);
    if (how === "conquer" && P.score >= 7 && !scored.has(1 - b)) { P.st.gated++; draw(P); return; }
    P.score++; P.st[how === "conquer" ? "conquers" : "holds"]++;
  };
  // Conquer effects of the battlefield (after the point).
  const onConquer = (P, b) => {
    if (bfs[b].name === "Zaun Warrens") { discardOne(P); draw(P); }
    if (bfs[b].name === "Sigil of the Storm" && P.board.length) {
      const x = P.board.find((y) => !y.ready) || P.board[0];
      P.board.splice(P.board.indexOf(x), 1); P.runeDeck.push(x.d);
      if (P.legendGold && P.legendReady) { P.legendReady = false; P.goldNext++; }
    }
    if (bfs[b].name === "Emperor's Dais") {
      const u = unitsAt(P, b).filter((x) => !x.c.token && (PLAY_DRAW.test(x.c.x || "") || SHOWOFF_ADD.test(x.c.x || ""))).sort((a, c) => (a.c.e || 0) - (c.c.e || 0))[0];
      const plan = u && payPlan(P, 1, "rainbow", 0);
      if (plan) { pay(P, plan); P.units.splice(P.units.indexOf(u), 1); P.hand.push(u.c); P.units.push(mk(token(2), b)); }
    }
  };

  // A fight at battlefield b: attacker side s with these units, against what's there.
  const doFight = (A, D, b, attackers, commit) => {
    const map = new Map(), cardsA = attackers.map((u) => { const c = cardFor(A, u); map.set(c, u); return c; });
    const defs = unitsAt(D, b), cardsD = defs.map((u) => { const c = cardFor(D, u); map.set(c, u); return c; });
    const budget = (P) => ({ e: P.board.filter((x) => x.ready).length, p: P.gold + P.board.length });
    const res = fight({ units: cardsA, hand: A.hand.filter((c) => quick(c) && trick(c)), budget: budget(A) },
      { units: cardsD, hand: D.hand.filter((c) => quick(c) && trick(c)), faceDown: bfs[b].down[D.side].slice(), budget: budget(D),
        keep: defs.some((u) => engineOf(u.c).holdPoint) }, { maxPlies: 6, maxNodes: 4000 });
    if (!commit) return res;
    const end = res.end;
    const alive = new Set(end.alive.map((x) => x.card));
    // Spent cards: from hand or face down, to the trash (a hidden Elnuk goes to the bottom).
    for (const [P, list, bA] of [[A, end.spentA, end.budgetA], [D, end.spentD, end.budgetD]]) {
      const b0 = budget(P), eUsed = b0.e - bA.e, pUsed = b0.p - bA.p;
      for (const c of list) {
        const hi = P.hand.indexOf(c), di = bfs[b].down[P.side].indexOf(c);
        if (hi > -1) P.hand.splice(hi, 1); else if (di > -1) bfs[b].down[P.side].splice(di, 1);
        if (isUnit(c)) {
          if (engineOf(c).flipRecycle) P.lib.push(c);
          else if (alive.has(c)) { const nu = mk(c, b); if (P === D && TEMP_OFF_TURN.test(c.x || "")) nu.temp = true; P.units.push(nu); }
          else P.trash.push(c);
        }
        else {
          P.trash.push(c);
          if (fx(c).some((e) => e.kind === "bounce" && e.needsFriendly)) { const own = replayPick(P, b); if (own) resetTo(P, own); }
        }
      }
      if (eUsed > 0 || pUsed > 0) { const plan = payPlan(P, Math.max(0, eUsed), "rainbow", Math.max(0, pUsed)); if (plan) pay(P, plan); }
    }
    // Equipment taken off mid-fight (Offer, Detonate, Factory Recall …): off the unit, to the trash or its owner's hand;
    // Offer gives its controller a Gold next turn.
    for (const { unit: c, gear: g, toHand, gold } of end.gearLost || []) {
      const u = map.get(c); if (!u) continue;
      const P = A.units.includes(u) ? A : D, i = P.gear.findIndex((x) => x.c === g && x.on === u); if (i < 0) continue;
      P.gear.splice(i, 1); if (!g.token) (toHand ? P.hand : P.trash).push(g); if (gold) P.goldNext++;
    }
    // Sent to base (Janna's play, Flash, Emperor's Divide) or returned to hand (Retreat): out of the fight, not dead.
    // Until 25 Nov a unit sent home here died (the turn solver already kept it).
    const home = new Set(end.home || []), toHand = new Set(end.toHand || []), homed = new Set();
    for (const [c, u] of map) {
      if (alive.has(c) || u === undefined) { if (!alive.has(c)) die(null, u); continue; }
      const P = A.units.includes(u) ? A : D;
      if (home.has(c)) { u.at = -1; homed.add(u); } else if (toHand.has(c)) resetTo(P, u); else die(P, u);
    }
    for (const u of attackers) if (A.units.includes(u)) { exhaust(A, u); onMove(A, u); if (res.outcome !== "conquer" || homed.has(u)) u.at = -1; else u.at = b; }
    return res;
  };

  // ── the turn solver's view of the board (lib/turn.mjs position), for side s = P ──
  // Units carry their gear separately (the solver equips and reads Equipment) and Packed Amphitheater's +1 in the card.
  const posCard = (u) => { const amph = u.at >= 0 && bfs[u.at].name === "Packed Amphitheater" && champion(u.c) ? 1 : 0; return amph ? { ...u.c, m: (u.c.m || 0) + amph } : u.c; };
  // The opponent's legend Energy for showdowns (Scorn of the Moon, §430.3 / §445.2.c: a Reaction Add works whenever they pay),
  // there while their legend isn't spent: it readies in their own Awakening, and their own showdowns may have used it.
  const showE = (O) => (O.legend && !O.legendSpent && compile(O.legend).statics.some((x) => x.op === "showdownEnergy") ? 1 : 0);
  const posFor = (P, O, scored, s, turn) => ({
    turn, score: [P.score, O.score], scored: [...scored], beginning: false, bfNames: bfs.map((bf) => bf.name),
    ctrl: bfs.map((bf) => (bf.ctrl === s ? 0 : bf.ctrl == null ? null : 1)),
    units: [...P.units.map((u) => ({ card: posCard(u), side: 0, at: u.at, ready: u.ready, empowered: u.empowered ? 1 : 0, buffed: !!u.buffed, gear: P.gear.filter((g) => g.on === u).map((g) => g.c), _mu: u })),
      ...O.units.map((u) => ({ card: posCard(u), side: 1, at: u.at, ready: u.ready, empowered: u.empowered ? 1 : 0, buffed: !!u.buffed, gear: O.gear.filter((g) => g.on === u).map((g) => g.c), _mu: u }))],
    down: bfs.map((bf) => [bf.down[s].slice(), bf.down[1 - s].slice()]),
    hidNow: bfs.flatMap((bf, b) => bf.down[s].filter((c) => c._hidT === turn).map((c) => c.n + b)),
    hand: P.hand.slice(), champ: P.champ, gear: P.gear.filter((g) => !g.on).map((g) => g.c),
    runes: P.board.map((x) => ({ d: x.d, ready: x.ready })), gold: P.gold, spent: P.power, xp: P.xp || 0, trash: P.trash.slice(),
    their: { hand: O.hand.slice(), legendE: showE(O), legendSpent: false, budget: { e: O.board.filter((x) => x.ready).length + showE(O), p: O.gold + O.board.length, any: O.gold,
      dom: O.board.reduce((m, x) => ({ ...m, [x.d]: (m[x.d] || 0) + 1 }), {}) }, runes: O.board.length,
      gear: O.gear.filter((g) => !g.on).map((g) => g.c), gold: O.gold },   // their loose gear and Gold tokens: "kill a gear" targets (25 Nov)
    // Our legend: the Awaken Phase readied it; a Gold legend whose Gold this model already took is exhausted.
    legend: P.legend ? { card: P.legend, ready: !(P.legendGold && !P.legendReady), empowered: !!P.legendEmpowered } : null,
  });
  // The solver plays side s's Main Phase; its final state is mapped back onto this board.
  const solverMain = (s, P, O, scored, turn) => {
    const pos = posFor(P, O, scored, s, turn);
    let res;
    try {
      const guessHand = hiddenHands && O.hand.length > 0, guessDown = hiddenDown && pos.down.some((d) => d[1].length);
      if (guessHand || guessDown) {
        let guess = pos;
        if (guessHand) {
          const unseen = [...O.hand, ...O.lib], g = rng(hiddenSeed * 97 + turn * 2 + s);
          for (let i = 0; i < O.hand.length; i++) { const j = i + Math.floor(g() * (unseen.length - i)); [unseen[i], unseen[j]] = [unseen[j], unseen[i]]; }
          guess = { ...guess, their: { ...guess.their, hand: cautious(unseen.slice(0, O.hand.length), unseen.slice(O.hand.length), O, caution, g) } };
        }
        // Their face-down cards (25 Nov): we see how many are at each battlefield, not which. Each is a guess from their
        // unseen [Hidden] cards (only a Hidden card goes face down, so the real one is always in the pool); the fight in the
        // replay below uses the real card, so an ambush like Edge of Night can catch the attack the plan chose.
        if (guessDown) {
          const pool = [...O.hand, ...O.lib, ...bfs.flatMap((bf) => bf.down[O.side])].filter(hidden), g = rng(hiddenSeed * 89 + turn * 2 + s + 7919);
          guess = { ...guess, down: pos.down.map(([mine, theirs]) => [mine, theirs.map(() => pool.splice(Math.floor(g() * pool.length), 1)[0]).filter(Boolean)]) };
        }
        const plan = solveTurn(guess, solve);
        res = solveTurn(pos, { ...solve, follow: plan.line });
        P.st.planHeld = (P.st.planHeld || 0) + (topLevel(res.line).join("\n") === topLevel(plan.line).join("\n") ? 1 : 0); P.st.planned = (P.st.planned || 0) + 1;
      } else res = solveTurn(pos, solve);
    } catch (err) {
      // Counted and skipped, so one bad turn doesn't end the game; the first message is kept so it can be found and fixed
      // (27 Nov: a count alone hid a hold-up crash).
      P.st.solveErrors = (P.st.solveErrors || 0) + 1;
      P.st.solveErrorFirst ??= `${err?.message || err} @ ${String(err?.stack || "").split("\n").slice(1, 3).map((l) => l.trim().replace(/^at /, "")).join(" < ")} · turn ${turn}, hand: ${P.hand.map((c) => c?.n ?? String(c)).join(", ")}`;
      return;
    }
    if (trace) { lastLine = topLevel(res.line); lastFull = res.line.slice(); }
    const e = res.state, wasTheirs = bfs.map((bf) => bf.ctrl === O.side);
    // Units: matched to ours by src; new ones made; a unit that changed sides moves lists.
    const mapped = new Set(), units = [[], []];
    for (const v of e.units) {
      const mu = v.src?._mu;
      let u;
      if (mu && !mapped.has(mu)) { u = mu; mapped.add(mu); } else u = mk(v.card, v.at);
      u.at = v.at > 1 ? -1 : v.at; u.ready = !!v.ready; u.empowered = !!v.empowered; u.buffed = !!v.buffed; if ((v.kw || []).some((k) => /^\[Temporary\]$/i.test(k))) u.temp = true;   // granted [Temporary] (Fading Memories, Shadow's Call, Last Stand): dies at its controller's next Beginning Phase. The Baron Pit isn't on this board: home. A buff stays on the unit (§702.2.a); until 30 Nov it was dropped here, so it lasted one turn
      units[v.side === 0 ? 0 : 1].push({ u, gear: v.gear || [] });
    }
    for (const [Q, side] of [[P, 0], [O, 1]]) {
      const keep = new Set(units[side].map((x) => x.u));
      // Gone from the board: to its owner's hand if the state has it there, else the trash (ours: the state's trash).
      if (side === 1) for (const u of Q.units) if (!keep.has(u) && !units[0].some((x) => x.u === u) && !u.c.token && !e.their.hand.includes(u.c)) Q.trash.push(u.c);
      Q.units = units[side].map((x) => x.u);
      const loose = side === 0 ? e.gear.map((c) => ({ c, on: null })) : Q.gear.filter((g) => !g.on && e.their.gear.includes(g.c));
      Q.gear = [...loose, ...units[side].flatMap((x) => x.gear.map((c) => ({ c, on: x.u })))];
    }
    P.hand = e.hand.slice(); P.champ = e.champ; P.trash = (e.trash || P.trash).slice(); O.hand = e.their.hand.slice();
    // Runes: the state's runes; recycled ones back to the rune deck by domain; channelled ones from the rune deck.
    const before = {}; for (const x of P.board) before[x.d] = (before[x.d] || 0) + 1;
    const after = {}; for (const x of e.runes) if (x.d !== "?") after[x.d] = (after[x.d] || 0) + 1;
    for (const [d, n] of Object.entries(before)) for (let i = 0; i < n - (after[d] || 0); i++) P.runeDeck.push(d);
    P.board = e.runes.map((x) => (x.d === "?" ? (P.runeDeck.length ? { d: P.runeDeck.shift(), ready: x.ready } : null) : { d: x.d, ready: x.ready })).filter(Boolean);
    P.gold = e.gold; P.power = e.spent; P.xp = e.xp || 0;
    if (P.legend && e.legend) { if (P.legendGold) P.legendReady = e.legend.ready; else P.legendSpent = !e.legend.ready; P.legendEmpowered = !!e.legend.empowered; }
    // Their Energy and Power spent answering in our fights.
    // Gear we killed or returned (lib/turn.mjs gearLeaves): to their trash; their Gold tokens killed; Golds owed (Offer).
    for (const c of e.their.lost || []) if (!c.token) O.trash.push(c);
    const goldKilled = Math.max(0, (pos.their.gold || 0) - (e.their.gold ?? pos.their.gold ?? 0));
    O.gold -= Math.min(goldKilled, O.gold); O.goldNext += e.their.goldLater || 0;
    // Their legend's Energy came out of the budget but not out of their runes.
    if (e.their.legendSpent) O.legendSpent = true;
    const eU = Math.max(0, pos.their.budget.e - e.their.budget.e - (e.their.legendSpent ? 1 : 0)), pU = Math.max(0, pos.their.budget.p - e.their.budget.p - goldKilled);
    if (eU || pU) { const plan = payPlan(O, eU, "rainbow", pU); if (plan) pay(O, plan); }
    // Battlefields, face-down cards (new hides can't be played until a later turn), score.
    bfs.forEach((bf, b) => {
      bf.ctrl = e.ctrl[b] === 0 ? s : e.ctrl[b] === 1 ? O.side : null;
      for (const c of e.down[b][0]) if (!bf.down[s].includes(c)) c._hidT = turn;
      bf.down[s] = e.down[b][0].slice(); bf.down[O.side] = e.down[b][1].slice();
      if (wasTheirs[b] && bf.ctrl !== O.side) P.st.stops++;
    });
    P.st.conquers += e.conquers || 0;
    P.score = e.score[0]; O.score = e.score[1];
    for (const b of e.scored) if (b < 2) scored.add(b);
    // What it left for later turns: cards drawn, Gold played exhausted, runes channelled exhausted.
    draw(P, e.drawsLater || 0); P.goldNext += e.goldLater || 0;
    for (let i = 0; i < (e.channelLater || 0) && P.runeDeck.length; i++) P.board.push({ d: P.runeDeck.shift(), ready: false });
    cleanup();
  };

  for (let turn = 1; turn <= maxTurns * 2 && winner == null; turn++) {
    const s = (turn + (firstB ? 1 : 0)) % 2 === 1 ? 0 : 1, P = Ps[s], O = Ps[1 - s], myTurn = Math.ceil(turn / 2);
    const scored = new Set();
    curTurn = turn;
    // Awaken.
    for (const u of P.units) u.ready = true;
    for (const x of P.board) x.ready = true;
    P.gold += P.goldNext; P.goldNext = 0; P.legendReady = !!P.legendGold; P.legendSpent = false; P.power = 0; P.add = P.spellPower ? 1 : 0;
    // [Temporary] units die at the start of your Beginning Phase, before scoring.
    // Printed [Temporary] too (§816.1.b; keywordOf's `always`, not "give it [Temporary]"): until 30 Nov only Momentary
    // Companion's flag was read here, so tokens and units the turn solver made (Sprites, Reflections) never died.
    // Not at a battlefield with our LeBlanc, Everywhere at Once. Gear: only unattached (§722.2: attached, its text is
    // inactive); Sprite Fountain's Deathknell repeats its play (a ready 3 M Sprite with [Temporary] to base). Other
    // Deathknells on these deaths aren't run (match-level deaths never run them).
    const leblanc = new Set(P.units.filter((u) => u.at >= 0 && /Your \[Temporary\] effects at my battlefield don't trigger/i.test(u.c.x || "")).map((u) => u.at));
    for (const u of P.units.filter((x) => x.temp || (keywordOf(x.c.x || "", "Temporary").always > 0 && !(x.at >= 0 && leblanc.has(x.at))))) die(P, u);
    for (const g of P.gear.filter((x) => !x.on && /^\[Temporary\]/m.test(x.c.x || ""))) {
      P.gear.splice(P.gear.indexOf(g), 1); if (!g.c.token) P.trash.push(g.c);
      const m = /\[Deathknell\][^\n]*Repeat this gear's play effect/i.test(g.c.x || "") && /play a ready (\d+) (?:M|:rb_might:) (\w+) unit token with \[Temporary\]/i.exec(g.c.x || "");
      if (m) { const k = mk({ n: `${m[2]} token`, t: "Unit", m: Number(m[1]), x: "[Temporary]", token: true, g: [m[2]] }, -1); k.ready = true; P.units.push(k); }
    }
    cleanup();
    // Beginning: Evelynn's point, then Hold (K'Sante channels a rune when he holds).
    bfs.forEach((bf, b) => {
      if (bf.ctrl !== s) return;
      const eves = unitsAt(P, b).filter((u) => engineOf(u.c).holdPoint).length;
      if (eves && bf.down[s].length) { P.score += eves; P.st.eve += eves; }
      score(P, b, scored, "hold");
      for (const u of unitsAt(P, b)) { const m = HOLD_CHANNEL.exec(u.c.x || ""); if (m) { channel(P, Number(m[1])); P.st.channeled += Number(m[1]); } }
      // Hallowed Tomb: "When you hold here, you may return your Chosen Champion from your trash to your Champion Zone if
      // it is empty." Any copy counts (§103.3.a.3, the FAQ); only into an empty zone (§108.3.c.1). 27 Nov.
      if (bf.name === "Hallowed Tomb" && !P.champ && P.champName) {
        const i = P.trash.findIndex((c) => c.n === P.champName);
        if (i >= 0) { P.champ = P.trash.splice(i, 1)[0]; P.st.tombs = (P.st.tombs || 0) + 1; }
      }
      // Amateur Recital: "When you hold here, you may move a unit at a battlefield to its base." Their lone holder of a
      // battlefield first (it's left empty to walk into), else their biggest unit at a battlefield. 27 Nov.
      if (bf.name === "Amateur Recital") {
        const at = O.units.filter((u) => u.at >= 0);
        const lone = at.filter((u) => bfs[u.at].ctrl === O.side && unitsAt(O, u.at).length === 1);
        const pick = (lone.length ? lone : at).sort((a, c) => (c.c.m || 0) - (a.c.m || 0))[0];
        if (pick) { const from = pick.at; pick.at = -1; if (!unitsAt(O, from).length && bfs[from].ctrl === O.side) { bfs[from].ctrl = null; O.trash.push(...bfs[from].down[O.side]); bfs[from].down[O.side] = []; } P.st.recitals = (P.st.recitals || 0) + 1; }
      }
    });
    if ((winner = win()) != null) { endTurn = turn; break; }
    // Channel and draw.
    for (let i = 0; i < (turn === 2 ? 3 : 2) && P.runeDeck.length; i++) P.board.push({ d: P.runeDeck.shift(), ready: true });
    draw(P);
    // The turn solver's position (lib/turn.mjs): units with their gear and battlefield bonus baked in
    // (Mercenary's is the solver's), both hands, our runes and Gold, what they kept open.
    const closing = onMain && s === 0 && P.score >= closeFrom && winner == null;
    if (closing) onMain({ ...posFor(P, O, scored, s, turn), turn: myTurn });
    const handBefore = trace ? P.hand.slice() : null, champBefore = P.champ, scoreBefore = [Ps[0].score, Ps[1].score];
    lastLine = null; lastFull = null;

    // Removal at a unit holding a battlefield alone, or any 3+ Might unit there. The other side
    // counters it if it can: a counter face down (free, §811.1.b) or in hand. fromTrash: Fizz's
    // recast, which ignores the Energy cost, pays the Power, and recycles the spell (his text).
    const tryRemoval = (c, fromTrash = false) => {
      const e = removalOf(c); if (!e) return false;
      const friendly = e.kind === "bounce" && e.needsFriendly;
      if (friendly && !replayPick(P)) return false;
      const champ = e.kind === "fight" ? P.units.slice().sort((a, b) => (cardFor(P, b).m || 0) - (cardFor(P, a).m || 0))[0] : null;
      if (e.kind === "fight" && !champ) return false;
      // A fight (Rampage): ours deals its Might to theirs and takes theirs back; cast only when ours
      // survives and theirs dies, paying the optional Body for +2 when it takes that (its text).
      const mine = e.kind === "fight" ? cardFor(P, champ).m || 0 : 0;
      const fits = (u) => { const m = u.c.m || 0; return e.kind === "damage" ? e.n >= m : e.kind === "fight" ? (mine > m || (e.bonus && mine + e.bonus > m)) : e.kind === "move" ? true : e.max == null || m <= e.max; };
      const targets = O.units.filter((u) => u.at >= 0 && fits(u));
      const alone = targets.find((u) => bfs[u.at].ctrl === O.side && unitsAt(O, u.at).length === 1);
      const t = alone || (e.kind === "move" ? null : targets.filter((u) => (u.c.m || 0) >= 3).sort((a, b) => (b.c.m || 0) - (a.c.m || 0))[0]);
      const boost = e.kind === "fight" && t && mine <= (t.c.m || 0);
      const eCost = fromTrash ? 0 : c.e || 0;
      const plan = t && (boost ? payPlan(P, eCost, "Body", (c.p || 0) + 1, true) : payPlan(P, eCost, (c.d || [])[0] || "rainbow", c.p || 0, true));
      if (!plan) return false;
      pay(P, plan);
      if (fromTrash) { P.trash.splice(P.trash.indexOf(c), 1); P.lib.push(c); } else { P.hand.splice(P.hand.indexOf(c), 1); P.trash.push(c); }
      const spare = P.board.filter((x) => x.ready).length;
      const down = bfs.flatMap((bf) => bf.down[O.side]).find((k) => counterOf(k) && stops(counterOf(k), c, spare));
      const held = !down && O.hand.find((k) => counterOf(k) && stops(counterOf(k), c, spare) && canPay(O, k));
      if (down) { const bf = bfs.find((x) => x.down[O.side].includes(down)); bf.down[O.side].splice(bf.down[O.side].indexOf(down), 1); O.trash.push(down); return true; }
      if (held) { pay(O, canPay(O, held)); O.hand.splice(O.hand.indexOf(held), 1); O.trash.push(held); return true; }
      const where = t.at, wasTheirs = bfs[where].ctrl === O.side;
      if (e.kind === "bounce") { O.units.splice(O.units.indexOf(t), 1); O.hand.push(t.c); if (friendly) { const own = replayPick(P); if (own) resetTo(P, own); } }
      else if (e.kind === "move") t.at = -1;
      else die(O, t);
      cleanup();
      if (wasTheirs && bfs[where].ctrl == null) P.st.stops++;
      return true;
    };
    // Playing a unit, however it arrives (hand, face down, Matriarch, Here to Help): its play
    // triggers. Ezreal loots; Fizz recasts a spell from the trash (removal with a target, or a
    // draw spell); play-draws; Gutter Guardian's Add.
    const playUnit = (c, at) => {
      const u = mk(c, at); P.units.push(u);
      let m = PLAY_LOOT.exec(c.x || ""); if (m) { for (let i = 0; i < Number(m[1]); i++) discardOne(P); draw(P, Number(m[2])); }
      m = PLAY_DRAW.exec(c.x || ""); if (m) draw(P, Number(m[1]));
      if (SHOWOFF_ADD.test(c.x || "") && P.hand.some(hidden)) { P.gold++; P.tempGold++; }
      m = FIZZ.exec(c.x || "");
      if (m) {
        const max = Number(m[1]);
        for (const sp of P.trash.filter((x) => /Spell/.test(x.t) && (x.e || 0) <= max).sort((a, b) => (b.e || 0) - (a.e || 0))) {
          if (tryRemoval(sp, true)) { P.st.fizz++; break; }
          // A pump (Punch First) on the strongest unit that can attack this turn: it lasts the turn.
          const pump = fx(sp).find((e) => e.kind === "pump" && !e.equip);
          const atk = pump && P.units.filter((x) => x.ready && x !== u).sort((a, b) => (cardFor(P, b).m || 0) - (cardFor(P, a).m || 0))[0];
          const pp = atk && O.units.some((x) => x.at >= 0) && payPlan(P, 0, (sp.d || [])[0] || "rainbow", sp.p || 0, true);
          if (pp) { pay(P, pp); P.trash.splice(P.trash.indexOf(sp), 1); P.lib.push(sp); atk.turnBonus = (atk.turnBonus || 0) + pump.n; P.st.fizzPump++; P.st.fizz++; break; }
          if (/draw \d/i.test(sp.x || "") && !trick(sp) && payPlan(P, 0, (sp.d || [])[0] || "rainbow", sp.p || 0, true)) {
            pay(P, payPlan(P, 0, (sp.d || [])[0] || "rainbow", sp.p || 0, true)); P.trash.splice(P.trash.indexOf(sp), 1); P.lib.push(sp);
            draw(P, Number(/draw (\d+)/i.exec(sp.x)[1])); P.st.fizz++; break;
          }
        }
      }
      return u;
    };
    // Matriarch's revive: when she becomes Empowered, a unit from the trash (3 Energy or less, 1
    // Power or less) is played free. The best one: Fizz or Ezreal first (their play effects), then the biggest.
    const revive = (mat) => {
      const rv = engineOf(mat.c).revive || { max: 3 };
      const pick = P.trash.filter((x) => isUnit(x) && !x.token && (x.e || 0) <= (rv.max ?? 3) && (x.p || 0) <= 1)
        .sort((a, b) => (FIZZ.test(b.x || "") || PLAY_LOOT.test(b.x || "")) - (FIZZ.test(a.x || "") || PLAY_LOOT.test(a.x || "")) || (b.e || 0) - (a.e || 0))[0];
      if (!pick) return false;
      P.trash.splice(P.trash.indexOf(pick), 1); playUnit(pick, -1); P.st.revives++;
      return true;
    };
    const tornadoReset = [];
    // Hide at battlefields you control, a trick first (one facedown card each, §107.3.b.1): before
    // attacking (the Power counts toward Mercenary's two) and again after (a battlefield just taken).
    // Which card: a unit first (development for a Power, the plan's §1b), or Here to Help with a
    // unit in hand to cheat; an answer first once they have a breaker (5+ Might) on the board.
    const breaker = O.units.some((u) => (u.c.m || 0) >= 5);
    const devUnit = (c) => isUnit(c) && !engineOf(c).flipRecycle;
    const helps = (c) => HERE_TO_HELP.test(c.x || "") && P.hand.some((x) => isUnit(x) && x !== c && (x.e || 0) >= 3);
    const hideRank = (c) => (breaker ? (trick(c) ? 3 : devUnit(c) ? 2 : helps(c) ? 1 : 0) : (devUnit(c) ? 3 : helps(c) ? 2 : trick(c) ? 1 : 0));
    const hideNow = () => {
      bfs.forEach((bf, b) => {
        while (bf.ctrl === s && bf.down[s].length < slots(b)) {
          const c = P.hand.filter(hidden).sort((a, b2) => hideRank(b2) - hideRank(a))[0];
          if (hideGoldOnly && s === 0 && P.gold < 1) break;
          const plan = c && payPlan(P, 0, "rainbow", 1);
          if (!plan) break;
          pay(P, plan); P.hand.splice(P.hand.indexOf(c), 1); c._hidT = turn; bf.down[s].push(c);
          if (bf.name === "Bandle Scouts' Academy") P.goldNext++;
        }
      });
    };
    if (policy === "greedy") {
      // Main 1: removal from hand.
      for (const c of P.hand.slice()) if (P.hand.includes(c)) tryRemoval(c);
      // Main 1b: play face-down cards hidden on an earlier turn, ignoring their cost (§811.1.b):
      // hidden units come down as development (not the one card kept for Evelynn while she is
      // there; not Elnuk, a fight pump), and Here to Help plays a unit from hand there 3 cheaper.
      bfs.forEach((bf, b) => {
        if (bf.ctrl !== s) return;
        const keepOne = unitsAt(P, b).some((u) => engineOf(u.c).holdPoint);
        for (const c of bf.down[s].slice()) {
          if (!(c._hidT < turn)) continue;
          if (keepOne && bf.down[s].length === 1) break;
          if (isUnit(c) && !engineOf(c).flipRecycle) {
            bf.down[s].splice(bf.down[s].indexOf(c), 1);
            playUnit(c, b); P.st.flips++;
            // Tornado Warrior from face down: empower a Matriarch here (she revives); disempowered at end of turn.
            if (FLIP_EMPOWER.test(c.x || "")) {
              const mat = unitsAt(P, b).find((u) => engineOf(u.c).revive && !u.empowered);
              if (mat && revive(mat)) { mat.empowered = true; tornadoReset.push(mat); }
            }
          } else if (HERE_TO_HELP.test(c.x || "")) {
            const off = Number(HERE_TO_HELP.exec(c.x)[1]);
            const u = P.hand.filter((x) => isUnit(x) && payPlan(P, Math.max(0, (x.e || 0) - off), (x.d || [])[0], x.p || 0)).sort((a, b2) => (b2.e || 0) - (a.e || 0))[0];
            if (!u) continue;
            bf.down[s].splice(bf.down[s].indexOf(c), 1); P.trash.push(c);
            pay(P, payPlan(P, Math.max(0, (u.e || 0) - off), (u.d || [])[0], u.p || 0));
            P.hand.splice(P.hand.indexOf(u), 1); playUnit(u, b); P.st.helped++;
          }
        }
      });
      // Main 2: develop, most expensive first; the champion waits in the Champion Zone.
      for (;;) {
        const gearOk = (c) => /Gear/.test(c.t) && (EQUIP_RECYCLE.test(c.x || "") || (EQUIP.test(c.x || "") && !hidden(c)));
        const cands = [...P.hand.filter((c) => isUnit(c) || gearOk(c) || (!trick(c) && !removalOf(c) && !counterOf(c) && (/draw \d/i.test(c.x || "") || tokens(c).units.length) && !/Gear/.test(c.t))), ...(P.champ ? [P.champ] : [])]
          .filter((c) => canPay(P, c)).sort((a, b) => (b.e || 0) - (a.e || 0) || isUnit(b) - isUnit(a));
        const c = cands[0]; if (!c) break;
        pay(P, canPay(P, c));
        if (c === P.champ) P.champ = null; else P.hand.splice(P.hand.indexOf(c), 1);
        if (isUnit(c)) {
          const u = playUnit(c, -1);
          // Accelerate (1 Energy and a Power of its colour): enter ready, when it can be paid.
          if (/\[Accelerate\]/i.test(c.x || "")) { const plan = payPlan(P, 1, (c.d || [])[0], 1); if (plan) { pay(P, plan); u.ready = true; } }
        } else if (/Gear/.test(c.t)) {
          P.gear.push({ c, on: null });
        } else { P.trash.push(c); const m = /draw (\d+)/i.exec(c.x || ""); if (m) draw(P, Number(m[1])); }
        for (const k of tokens(c).units) if (!k.temp) P.units.push(mk(token(k.m), -1));
      }
      // Matriarch's own Empower (2 Energy and a Chaos): when there's a unit in the trash to bring back.
      for (const mat of P.units.filter((u) => engineOf(u.c).revive && !u.empowered)) {
        const rv = engineOf(mat.c).revive;
        if (!P.trash.some((x) => isUnit(x) && !x.token && (x.e || 0) <= (rv.max ?? 3) && (x.p || 0) <= 1)) continue;
        const plan = payPlan(P, rv.e ?? 2, "Chaos", 1); if (!plan) continue;
        pay(P, plan); mat.empowered = true; revive(mat);
      }
      // Equip gear on the battlefield's best unit: Last Rites costs a Chaos and 2 cards from the
      // trash (recycled); Edge of Night from hand a Chaos. The Might stays while it is attached (§137.3).
      for (const g of P.gear.filter((x) => !x.on)) {
        const host = P.units.filter((u) => u.at >= 0 && !u.c.token).sort((a, b) => (cardFor(P, b).m || 0) - (cardFor(P, a).m || 0))[0];
        if (!host) break;
        const rc = EQUIP_RECYCLE.exec(g.c.x || ""), eq = EQUIP.exec(g.c.x || "");
        const need = rc ? Number(rc[2]) : 0;
        if (P.trash.length < need) continue;
        const plan = payPlan(P, 0, "Chaos", 1); if (!plan) continue;
        pay(P, plan);
        for (let i = 0; i < need; i++) { const x = P.trash.slice().sort((a, b) => (isUnit(a) && (a.e || 0) <= 3) - (isUnit(b) && (b.e || 0) <= 3) || (/Spell/.test(a.t) && (a.e || 0) <= 3) - (/Spell/.test(b.t) && (b.e || 0) <= 3))[0]; P.trash.splice(P.trash.indexOf(x), 1); P.lib.push(x); }
        g.on = host; P.st.equips++;   // its Might and strip come through cardFor
      }
      // A legend that makes a unit token: once a turn, when it can be paid.
      if (P.ability) { const plan = payPlan(P, P.ability.e, "rainbow", P.ability.p); if (plan) { pay(P, plan); for (const k of P.ability.tok.units) if (!k.temp) P.units.push(mk(token(k.m), -1)); } }
      hideNow();
      if (myTurn >= 4) { P.st.turnsFrom4++; if (P.units.some((u) => mercOn(P, u))) P.st.mercTurns++; }

      // Main 3: attack. Their battlefields first (a conquer there also stops their hold), then empty ones.
      const order = [0, 1].sort((a, b) => (bfs[b].ctrl === O.side) - (bfs[a].ctrl === O.side));
      for (const b of order) {
        if (bfs[b].ctrl === s || winner != null) continue;
        const free = P.units.filter((u) => u.ready && (u.at === -1 || (u.at !== b && ganks(P, u) && unitsAt(P, u.at).length > 1)));
        if (!free.length) continue;
        if (!unitsAt(O, b).length) {
          // Empty: the weakest free unit walks in and conquers (a showdown nobody contests).
          const u = free.sort((a, c) => (a.c.m || 0) - (c.c.m || 0))[0];
          u.at = b; exhaust(P, u); onMove(P, u); bfs[b].ctrl = s; cleanup(); score(P, b, scored, "conquer"); onConquer(P, b);
        } else {
          let team = free.slice().sort((a, c) => (c.c.m || 0) - (a.c.m || 0));
          const wasTheirs = bfs[b].ctrl === O.side;
          let res = doFight(P, O, b, team, false);
          const good = (x) => x.outcome === "conquer" || (x.outcome === "trade" && wasTheirs);
          if (!good(res)) continue;
          // Send no more than it takes: drop the weakest while the result holds.
          while (team.length > 1) { const t2 = team.slice(0, -1), r2 = doFight(P, O, b, t2, false); if (r2.outcome === res.outcome) { team = t2; res = r2; } else break; }
          res = doFight(P, O, b, team, true);
          if (res.outcome === "conquer") { bfs[b].ctrl = s; cleanup(); score(P, b, scored, "conquer"); onConquer(P, b); if (wasTheirs) P.st.stops++; }
          else { if (res.outcome === "trade" && wasTheirs) { bfs[b].ctrl = null; P.st.stops++; } cleanup(); }
        }
        if ((winner = win()) != null) { endTurn = turn; break; }
      }
    } else {
      // The turn solver plays the Main Phase with the full card language (lib/turn.mjs, develop mode): plays, removal,
      // face-down cards, equips, legend abilities, moves and fights; what it leaves is mapped back onto this board.
      solverMain(s, P, O, scored, turn);
      if (myTurn >= 4) P.st.turnsFrom4++;
      if ((winner = win()) != null) endTurn = turn;
    }
    // Main 4: the rest go out to defend, to the battlefield you control with the least there. defendAll false (solver
    // policy, 25 Nov): units stay where the solver left them (this step exhausts them, which gives Reckless Innovator a
    // Gold nearly every turn, and undoes a unit held home on purpose).
    if (defendAll || policy !== "solver") for (const u of P.units.filter((x) => x.ready && x.at === -1)) {
      const mine = [0, 1].filter((b) => bfs[b].ctrl === s).sort((a, b) => unitsAt(P, a).length - unitsAt(P, b).length);
      if (mine.length) { u.at = mine[0]; exhaust(P, u); onMove(P, u); P.st.defended = (P.st.defended || 0) + 1; }
    }
    hideNow();
    for (const m of tornadoReset) m.empowered = false;   // Tornado: "Disempower it at end of turn"
    for (const x of P.units) x.turnBonus = 0;
    // An [Add]ed Power not spent empties at the end of the turn (§317.2.d).
    P.gold -= Math.min(P.tempGold, P.gold); P.tempGold = 0;
    if (myTurn === 8 && at8[s] == null) at8[s] = P.score;
    if (closing && onMainEnd) onMainEnd({ won: winner === 0, score: P.score });
    if (trace) trace({ turn, myTurn, side: s, before: scoreBefore, score: [Ps[0].score, Ps[1].score],
      hand: handBefore.map((c) => c.n), left: handBefore.filter((c) => !P.hand.includes(c)).map((c) => c.n), champ: champBefore && !P.champ ? champBefore.n : null,
      line: lastLine, full: lastFull, units: P.units.map((u) => `${u.c.n}@${u.at}`), gear: P.gear.map((g) => g.c.n), gold: P.gold + P.goldNext, runes: P.board.length });
  }
  for (const s of [0, 1]) if (at8[s] == null) at8[s] = Ps[s].score;
  return { winner, endTurn, at8, score: Ps.map((P) => P.score), st: Ps.map((P) => P.st) };
}

// Our deck against the field: one game per list in `foes` (real S/A lists), alternating who
// goes first. Points and how they're made, averaged.
// ourBf: play every game on this battlefield of ours (to compare battlefields); otherwise each
// game takes the next of the deck's three in turn, as a match uses each once (§488.5.a).
export function matchReport(deck, cat, foeLists, opts = {}) {
  const { games = 400 } = opts;
  const { me, them } = matchPlayers(deck, cat, foeLists, opts.like);
  const recs = [];
  for (let i = 0; i < games && them.length; i++) recs.push(matchGame(me, them, i, opts));
  return matchAggregate(recs);
}
// Prepared players (`playerOf`), so a worker (lib/match-pool.mjs) builds them once for its slice of games.
export function matchPlayers(deck, cat, foeLists, like = null) {
  return { me: playerOf(deck.cards, cat, like), them: foeLists.map((d) => ({ label: d.label, p: playerOf(d.cards, cat) })).filter((f) => f.p.main.length >= 30) };
}
// Game i: its own seed, foe i % n, who goes first by parity, so any slice of games plays the same as the whole run.
export function matchGame(me, them, i, { seed = 11000, maxTurns = 12, ourBf = null, hideGoldOnly = false, policy = "solver", solve = POLICY_SOLVE, hiddenHands = false, hiddenDown = true, caution = 0, defendAll = true, trace = null } = {}) {
  const f = them[i % them.length], r = rng(seed + i);
  const bfNames = [ourBf || me.battlefields[i % Math.max(1, me.battlefields.length)] || null,
    f.p.battlefields.length ? f.p.battlefields[Math.floor(i / 2) % f.p.battlefields.length] : null];
  const g = playMatch(me, f.p, r, { maxTurns, firstB: i % 2 === 1, bfNames, hideGoldOnly, policy, solve, hiddenHands, hiddenDown, caution, defendAll, hiddenSeed: seed + i, trace });
  const s = g.st[0], o = g.st[1];
  return { i, label: f.label, at8: g.at8, winner: g.winner, endTurn: g.endTurn,
    s: { holds: s.holds, conquers: s.conquers, stops: s.stops, eve: s.eve, gated: s.gated, mercTurns: s.mercTurns, turnsFrom4: s.turnsFrom4,
      flips: s.flips, helped: s.helped, channeled: s.channeled, innovGold: s.innovGold, defended: s.defended || 0, fizz: s.fizz, fizzPump: s.fizzPump, revives: s.revives, resets: s.resets, loots: s.loots, tombs: s.tombs || 0, recitals: s.recitals || 0 },
    o: { holds: o.holds, stops: o.stops }, solveErrors: [s.solveErrors || 0, o.solveErrors || 0], solveErrorFirst: s.solveErrorFirst || o.solveErrorFirst || null };
}
// Records in game order → the report. diff: each game's point margin at turn 8, for paired comparisons (same games, two decks);
// win: 1 a win, 0 a loss, null when nobody reached 8 by maxTurns (a timeout: counted apart, never a win or a loss).
export function matchAggregate(recs) {
  recs = [...recs].sort((a, b) => a.i - b.i);
  const A = { fizz: 0, fizzPump: 0, revives: 0, resets: 0, loots: 0, flips: 0, helped: 0, channeled: 0, innovGold: 0, diff: [], pts: [], win: [], games: 0, at8: 0, their8: 0, holds: 0, conquers: 0, stops: 0, eve: 0, gated: 0, theirHolds: 0, theirStops: 0, first8: 0, theirFirst8: 0, timeouts: 0, solveErrors: [0, 0], merc: 0, mercN: 0 };
  const per = {};
  for (const g of recs) {
    const s = g.s, o = g.o;
    A.games++; A.diff.push(g.at8[0] - g.at8[1]); A.pts.push(g.at8[0]); A.win.push(g.winner == null ? null : g.winner === 0 ? 1 : 0);
    A.at8 += g.at8[0]; A.their8 += g.at8[1]; A.holds += s.holds; A.conquers += s.conquers; A.stops += s.stops; A.eve += s.eve;
    A.gated += s.gated; A.theirHolds += o.holds; A.theirStops += o.stops; A.first8 += g.winner === 0; A.theirFirst8 += g.winner === 1; A.timeouts += g.winner == null; if (g.solveErrors) { A.solveErrors[0] += g.solveErrors[0]; A.solveErrors[1] += g.solveErrors[1]; } if (g.solveErrorFirst) A.solveErrorFirst ??= g.solveErrorFirst;
    A.merc += s.mercTurns; A.mercN += s.turnsFrom4;
    A.flips += s.flips; A.helped += s.helped; A.channeled += s.channeled; A.innovGold += s.innovGold;
    A.fizz += s.fizz; A.fizzPump += s.fizzPump; A.revives += s.revives; A.resets += s.resets; A.loots += s.loots;
    const p = (per[g.label] ||= { games: 0, at8: 0, their8: 0, first8: 0 }); p.games++; p.at8 += g.at8[0]; p.their8 += g.at8[1]; p.first8 += g.winner === 0;
  }
  const n = A.games || 1;
  return { diff: A.diff, pts: A.pts, win: A.win, games: A.games, timeouts: A.timeouts, solveErrors: A.solveErrors, solveErrorFirst: A.solveErrorFirst || null, margin8: (A.at8 - A.their8) / n, points8: A.at8 / n, theirPoints8: A.their8 / n, holds: A.holds / n, conquers: A.conquers / n, stops: A.stops / n,
    eve: A.eve / n, gated: A.gated / n, theirHolds: A.theirHolds / n, theirStops: A.theirStops / n,
    first8: A.first8 / n, theirFirst8: A.theirFirst8 / n, merc: A.mercN ? A.merc / A.mercN : null,
    flips: A.flips / n, helped: A.helped / n, channeled: A.channeled / n, innovGold: A.innovGold / n,
    fizz: A.fizz / n, fizzPump: A.fizzPump / n, revives: A.revives / n, resets: A.resets / n, loots: A.loots / n,
    per: Object.fromEntries(Object.entries(per).map(([k, p]) => [k, { games: p.games, points8: p.at8 / p.games, theirPoints8: p.their8 / p.games, first8: p.first8 / p.games }])) };
}
