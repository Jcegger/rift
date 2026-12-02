// The turn loop: setup, the six phases (§315–317), paying (§164, §357), the options a player may choose from, scoring (§471–473)
// and cleanup (§323). Phase 1 of engine/README.md: no chain, spells or combat yet; a move into a battlefield that holds enemy
// units is not offered until phase 2 gives it a showdown.
//
// A player is `{ choose({ view, kind, options }) → option id }` (sync or async). Every decision goes through `ask`, which
// accepts only an offered id, so a player (random, heuristic or an agent) can only ever make a legal move.
import { VICTORY, other, unitsAt, log, draw, who, viewFor } from "./state.mjs";
import { next, shuffle } from "./rng.mjs";

const MAX_HAND_SETASIDE = 2;   // §117: set aside up to 2 cards at the mulligan

// ── deciding ────────────────────────────────────────────────────────────────────────────
export async function ask(s, players, side, kind, options) {
  if (options.length === 1) return options[0];
  const id = await players[side].choose({ view: viewFor(s, side), kind, options: options.map((o) => ({ id: o.id, label: o.label })) });
  const hit = options.find((o) => o.id === id);
  if (hit) return hit;
  log(s, `${who(side)} answered ${JSON.stringify(id)}, not offered for ${kind}; the default was used`);
  s.badAnswers = (s.badAnswers || 0) + 1;
  return options.find((o) => o.id === "pass" || o.id === "done") || options[0];
}

// ── paying (§164.2, §357): Energy by exhausting ready runes, Power by recycling runes of the cost's domain ──────────────
// "max(E, P) runes on the board, at least E of them READY": a rune exhausted for Energy may then be recycled for Power.
export function payPlan(p, e, dom, q) {
  const ready = p.runes.filter((r) => r.ready);
  if (ready.length < e) return null;
  const any = !dom || dom === "rainbow";
  const matches = p.runes.filter((r) => any || r.d === dom);
  if (matches.length < q) return null;
  // Exhaust for Energy the runes Power will need least (not of the cost's domain) first.
  const order = ready.slice().sort((a, b) => (!any && a.d === dom) - (!any && b.d === dom));
  const spent = new Set(order.slice(0, e));
  // Recycle runes that are already exhausted first (spent or not ready), so the ready ones stay for later plays.
  const pool = matches.slice().sort((a, b) => (spent.has(b) || !b.ready) - (spent.has(a) || !a.ready));
  return { spent, recycle: pool.slice(0, q) };
}
export function pay(p, plan) {
  for (const r of plan.spent) r.ready = false;
  for (const r of plan.recycle) { p.runes.splice(p.runes.indexOf(r), 1); p.runeDeck.push(r.d); }
}
const costOf = (c) => ({ e: c.e || 0, q: c.p || 0, dom: (c.d || [])[0] || "rainbow" });
export const canPlay = (p, card) => { const k = costOf(card); return payPlan(p, k.e, k.dom, k.q); };

// ── scoring (§471–473) ──────────────────────────────────────────────────────────────────
// Returns what happened: "point", "draw" (the eighth point's gate was shut), or "none" (already scored this battlefield).
export function score(s, side, bf, how) {
  if (s.scored[side][bf]) return "none";                            // §472
  s.scored[side][bf] = true;
  const p = s.players[side];
  if (how === "conquer" && p.score >= VICTORY - 1) {                 // §473.1.b: the Final Point by Conquer is gated
    const rest = s.bfs.map((_, i) => i).filter((i) => i !== bf);
    if (!rest.every((i) => s.scored[side][i])) { draw(s, side, 1); log(s, `${who(side)} conquers ${s.bfs[bf].name} at ${p.score}: the gate is shut, draws a card`); return "draw"; }
  }
  p.score += 1;
  log(s, `${who(side)} ${how === "hold" ? "holds" : "conquers"} ${s.bfs[bf].name}: ${p.score}`);
  return "point";
}

// ── cleanup (§323): repeats until nothing changes ───────────────────────────────────────
export function cleanup(s) {
  for (let again = true; again;) {
    again = false;
    if (s.winner == null) {                                           // §323.1, §194.2: at the Victory Score and strictly ahead
      const [a, b] = [s.players[0].score, s.players[1].score];
      if (a >= VICTORY && a > b) s.winner = 0; else if (b >= VICTORY && b > a) s.winner = 1;
      if (s.winner != null) { log(s, `${who(s.winner)} wins ${a}-${b}`); return; }
    }
    s.bfs.forEach((b, i) => {                                         // §323.5: no units there, no control (Open state, no fight)
      if (b.ctrl != null && !unitsAt(s, b.ctrl, i).length) { b.ctrl = null; again = true; log(s, `${who(s.active)}: ${b.name} is uncontrolled`); }
    });
  }
}

// ── the options in the Main Phase ────────────────────────────────────────────────────────
export function options(s, side) {
  const p = s.players[side], opp = s.players[other(side)], out = [{ id: "pass", label: "Pass (end the Main Phase)" }];
  const mine = s.bfs.map((b, i) => i).filter((i) => s.bfs[i].ctrl === side);
  const places = [{ at: -1, label: "your base" }, ...mine.map((i) => ({ at: i, label: `battlefield ${i} (${s.bfs[i].name})` }))];
  const castable = [...p.hand, ...(p.champ ? [p.champ] : [])];
  for (const c of castable) {
    const t = c.card.t;
    if (!/^(Unit|Gear)$/.test(t) || !canPlay(p, c.card)) continue;
    for (const pl of t === "Gear" ? [places[0]] : places) out.push({ id: `play:${c.id}:${pl.at}`, label: `Play ${c.card.n} to ${pl.label}`, act: { type: "play", card: c.id, at: pl.at } });
  }
  for (const u of p.units) {
    if (!u.ready) continue;
    const dests = u.at === -1 ? s.bfs.map((_, i) => i) : [-1];
    for (const d of dests) {
      if (d >= 0 && unitsAt(s, other(side), d).length) continue;      // a fight there: phase 2
      out.push({ id: `move:${u.id}:${d}`, label: `Move ${u.card.n} (${u.id}) to ${d === -1 ? "your base" : `battlefield ${d} (${s.bfs[d].name})`}`, act: { type: "move", unit: u.id, to: d } });
    }
  }
  return out;
}

// A unit arrives at a location. At a battlefield its side does not control, with no enemy there, the (non-combat) showdown
// closes in its favour (§348.2.a) and control is a Conquer if the battlefield wasn't scored this turn (§348.2.a.1).
function arrive(s, u, at) {
  u.at = at;
  if (at < 0) return;
  const b = s.bfs[at];
  if (b.ctrl === u.owner) return;
  b.ctrl = u.owner;
  score(s, u.owner, at, "conquer");
}

export function apply(s, side, o) {
  const p = s.players[side], a = o.act;
  if (!a) return;
  if (a.type === "play") {
    const c = [...p.hand, p.champ].find((x) => x && x.id === a.card);
    const k = costOf(c.card), plan = payPlan(p, k.e, k.dom, k.q);
    pay(p, plan);
    if (p.champ === c) p.champ = null; else p.hand.splice(p.hand.indexOf(c), 1);
    if (c.card.t === "Gear") { p.gear.push({ id: c.id, card: c.card, owner: side, ready: true }); log(s, `${who(side)} plays ${c.card.n}`); }
    else { const u = { id: c.id, card: c.card, owner: side, at: -1, ready: false, damage: 0 }; p.units.push(u); arrive(s, u, a.at); log(s, `${who(side)} plays ${c.card.n} to ${a.at === -1 ? "base" : s.bfs[a.at].name}`); }   // §143.4: units enter exhausted
  } else if (a.type === "move") {
    const u = p.units.find((x) => x.id === a.unit);
    u.ready = false;                                                  // §144: exhaust to move
    log(s, `${who(side)} moves ${u.card.n} to ${a.to === -1 ? "base" : s.bfs[a.to].name}`);
    arrive(s, u, a.to);
  }
  cleanup(s);
}

// ── phases ──────────────────────────────────────────────────────────────────────────────
export function startTurn(s) {
  s.turn += 1; s.active = (s.first + s.turn - 1) % 2;
  const side = s.active, p = s.players[side];
  s.scored = [[false, false], [false, false]];
  s.phase = "awaken";                                                 // §315.1.b: ready everything
  for (const x of [...p.units, ...p.gear, ...p.runes, p.legend]) x.ready = true;
  s.phase = "beginning";                                              // §315.2: Temporary dies first, then the Scoring Step (Holds)
  for (const u of p.units.filter((x) => /\[Temporary\]/i.test(x.card.x || ""))) { p.units.splice(p.units.indexOf(u), 1); p.trash.push({ id: u.id, card: u.card, owner: side }); log(s, `${u.card.n} (Temporary) dies`); }
  cleanup(s);
  s.bfs.forEach((b, i) => { if (b.ctrl === side) score(s, side, i, "hold"); });
  cleanup(s);
  if (s.winner != null) return;
  s.phase = "channel";                                                // §315.3.b: 2 runes; the player going second gets 3 the first time (§487.7)
  const n = s.channelled[side] || side === s.first ? 2 : 3;
  s.channelled[side] = true;
  for (let i = 0; i < n && p.runeDeck.length; i++) p.runes.push({ id: s.nid++, d: p.runeDeck.shift(), ready: true });
  s.phase = "draw"; draw(s, side, 1); cleanup(s);                     // §315.4: 1v1 has no first-draw skip (that's multiplayer only)
  s.phase = "main";
}

export function endTurn(s) {
  s.phase = "ending";                                                 // §317.2: heal all units, expire "this turn" effects
  for (const pl of s.players) for (const u of pl.units) u.damage = 0;
  cleanup(s);
}

export async function mainPhase(s, players) {
  const side = s.active;
  for (let guard = 0; guard < 200 && s.winner == null; guard++) {
    const o = await ask(s, players, side, "main", options(s, side));
    if (o.id === "pass") return;
    apply(s, side, o);
  }
}

// ── setup (§111–117) ────────────────────────────────────────────────────────────────────
export async function setup(s, players) {
  s.phase = "setup";
  for (let side = 0; side < 2; side++) draw(s, side, 4);              // §116
  for (const k of [0, 1]) {                                           // §117: in turn order, set aside up to 2, draw that many, recycle them to the bottom
    const side = (s.first + k) % 2, p = s.players[side], aside = [];
    while (aside.length < MAX_HAND_SETASIDE) {
      const opts = [{ id: "done", label: "Keep the rest" }, ...p.hand.filter((c) => !aside.includes(c)).map((c) => ({ id: `set:${c.id}`, label: `Set aside ${c.card.n}` }))];
      const o = await ask(s, players, side, "mulligan", opts);
      if (o.id === "done") break;
      aside.push(p.hand.find((c) => `set:${c.id}` === o.id));
    }
    for (const c of aside) p.hand.splice(p.hand.indexOf(c), 1);
    draw(s, side, aside.length);
    p.deck.push(...aside);
  }
}

// ── a whole game ────────────────────────────────────────────────────────────────────────
export async function playGame(s, players, { maxTurns = 60 } = {}) {
  await setup(s, players);
  while (s.winner == null && s.turn < maxTurns) {
    startTurn(s);
    if (s.winner != null) break;
    await mainPhase(s, players);
    if (s.winner != null) break;
    endTurn(s);
  }
  if (s.winner == null) { s.winner = -1; log(s, "no winner by the turn limit"); }
  return s;
}
