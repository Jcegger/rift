// The heuristic player's policy, one rule a test (engine/players/heuristic.mjs). Real engine states, so every option it
// chooses from is one the engine offers; synthetic cards, so no test depends on card data.
//
//   node engine/players/heuristic.test.mjs
import assert from "node:assert/strict";
import { newGame, viewFor } from "../state.mjs";
import { options, playGame } from "../turn.mjs";
import { heuristicPlayer } from "./heuristic.mjs";
import { randomPlayer } from "./random.mjs";

let failed = 0;
const t = async (label, fn) => { try { await fn(); console.log(`  ok   ${label}`); } catch (e) { failed++; console.log(`  FAIL ${label} — ${e.message.split("\n")[0]}`); if (process.env.STACK) console.log(e.stack); } };

const spell = (c, n, x, fx, e = 1) => ({ c, n, t: "Spell", d: ["Order"], e, x, fx });
const C = {
  legend: { c: "H-L", n: "Test Legend", t: "Legend", d: ["Order"], g: ["Test"], x: "" },
  grunt: { c: "H-G", n: "Grunt", t: "Unit", d: ["Order"], e: 1, m: 1, x: "" },
  two: { c: "H-2", n: "Two", t: "Unit", d: ["Order"], e: 2, m: 2, x: "" },
  three: { c: "H-3", n: "Three", t: "Unit", d: ["Order"], e: 3, m: 3, x: "" },
  six: { c: "H-6", n: "Six", t: "Unit", d: ["Order"], e: 6, m: 6, x: "" },
  rune: { c: "H-N", n: "Order Rune", t: "Rune", d: ["Order"], x: "" },
  bfA: { c: "H-A", n: "Field A", t: "Battlefield", x: "" }, bfB: { c: "H-B", n: "Field B", t: "Battlefield", x: "" },
  jab: spell("H-JB", "Jab", "[Reaction] Deal 3 to a unit at a battlefield.", { op: "damage", n: 3, target: "unit-bf" }, 2),
  nope: spell("H-NO", "Nope", "[Reaction] Counter a spell.", { op: "counter", target: "spell" }),
  zap: spell("H-ZP", "Zap", "Deal 3 to a unit at a battlefield.", { op: "damage", n: 3, target: "unit-bf" }),
  insight: spell("H-QI", "Insight", "[Reaction] Draw 1.", { op: "draw", n: 1 }),
  pump: spell("H-PM", "Pump", "[Reaction] Give a friendly unit at a battlefield +2 Might this turn.", { op: "might", n: 2, until: "turn", target: "friendly-unit-bf" }),
};
const cat = { BY: new Map(Object.values(C).map((c) => [c.c, c])) };
const LIST = { "H-L": 1, "H-G": 24, "H-2": 8, "H-3": 8, "H-N": 12, "H-A": 1, "H-B": 1 };

const game = () => { const s = newGame(LIST, LIST, cat, { seed: 3 }); s.turn = 3; s.phase = "main"; s.active = 0; return s; };
const give = (s, side, card) => { const c = { id: s.nid++, card, owner: side }; s.players[side].hand.push(c); return c; };
const runes = (s, side, n, ready = true) => { for (let i = 0; i < n; i++) s.players[side].runes.push({ id: s.nid++, d: "Order", ready }); };
const unit = (s, side, card, at = -1, ready = true) => { const u = { id: s.nid++, card, owner: side, at, ready, damage: 0 }; s.players[side].units.push(u); return u; };
const choose = (s, side, kind) => heuristicPlayer({ cat }).choose({ view: viewFor(s, side), kind, options: options(s, side).map((o) => ({ id: o.id, label: o.label })) });
// A combat showdown at battlefield 0: `att` attacks `def`'s units there (§466.2.c), `focus` to act.
const combat = (s, att, focus) => {
  s.active = att; s.bfs[0].ctrl = 1 - att; s.bfs[0].contested = att;
  for (const p of s.players) for (const u of p.units) if (u.at === 0) u.role = u.owner === att ? "attacker" : "defender";
  s.combat = { bf: 0, attacker: att, defender: 1 - att }; s.showdown = { bf: 0, combat: true, focus };
};

console.log("holding up (its own turn)");
await t("with runes for one play, it keeps them for a Reaction instead of a small unit", () => {
  const s = game(); runes(s, 0, 2); give(s, 0, C.two); give(s, 0, C.jab); unit(s, 1, C.three, -1);
  assert.equal(choose(s, 0, "main"), "pass");
});
await t("with runes for both, it plays the unit and still holds the Reaction's cost", () => {
  const s = game(); runes(s, 0, 4); const u = give(s, 0, C.two); give(s, 0, C.jab); unit(s, 1, C.three, -1);
  assert.match(choose(s, 0, "main"), new RegExp(`^play:${u.id}:`));
});
await t("with no reactive card, it spends everything", () => {
  const s = game(); runes(s, 0, 2); const u = give(s, 0, C.two); give(s, 0, C.zap); unit(s, 1, C.three, -1);
  assert.match(choose(s, 0, "main"), new RegExp(`^play:${u.id}:`));
});

console.log("moves (§144)");
await t("it attacks a battlefield when its units kill every defender and one survives; the group goes together (§144.3)", async () => {
  const s = game(); const a = unit(s, 0, C.three), b = unit(s, 0, C.two); unit(s, 1, C.three, 0); s.bfs[0].ctrl = 1;
  const p = heuristicPlayer({ cat });
  const first = p.choose({ view: viewFor(s, 0), kind: "main", options: options(s, 0).map((o) => ({ id: o.id, label: o.label })) });
  assert.equal(first, `move:${a.id}:0`, "the biggest first");
  const next = p.choose({ view: viewFor(s, 0), kind: "move-with", options: [{ id: "done", label: "" }, { id: `with:${b.id}`, label: "" }] });
  assert.equal(next, `with:${b.id}`, "3 alone trades with a 3; 5 wins");
});
await t("it doesn't attack into a defender it can't beat, and takes the empty battlefield instead", () => {
  const s = game(); const a = unit(s, 0, C.three), b = unit(s, 0, C.two); unit(s, 1, C.six, 0); s.bfs[0].ctrl = 1;
  const id = choose(s, 0, "main");
  assert.match(id, /^move:\d+:1$/, id);
  assert.equal(id, `move:${b.id}:1`, "the smallest unit that can take it");
  void a;
});
await t("while the opponent holds a battlefield, spare units wait in base to attack it", () => {
  const s = game(); unit(s, 0, C.three, 0); const spare = unit(s, 0, C.two); s.bfs[0].ctrl = 0; s.bfs[1].ctrl = 1; unit(s, 1, C.six, 1);
  s.scored[0][1] = true;                                                    // nothing to gain at 1 this turn but the fight
  const id = choose(s, 0, "main");
  assert.notEqual(id, `move:${spare.id}:0`, "not stacked on our own battlefield (the opponent has nothing in base)");
});

console.log("reacting (the opponent's turn)");
await t("in a combat it is losing, it plays a trick that turns it", () => {
  const s = game(); runes(s, 0, 2); unit(s, 0, C.two, 0); unit(s, 1, C.three, 0); give(s, 0, C.pump); combat(s, 1, 0);
  assert.match(choose(s, 0, "showdown"), /^cast:\d+:u\d+/);
});
await t("in a combat no trick can save, it passes", () => {
  const s = game(); runes(s, 0, 2); unit(s, 0, C.two, 0); unit(s, 1, C.six, 0); give(s, 0, C.pump); combat(s, 1, 0);
  assert.equal(choose(s, 0, "showdown"), "pass");
});
await t("it counters a removal spell aimed at its unit, not a cantrip", () => {
  const s = game(); runes(s, 0, 1); const mine = unit(s, 0, C.three, 0); give(s, 0, C.nope); s.active = 1;
  s.chain.push({ id: s.nid++, card: C.zap, owner: 1, ctrl: 1, targets: [{ kind: "unit", id: mine.id }] });
  assert.match(choose(s, 0, "chain"), /^cast:\d+:i\d+/, "Zap on our 3");
  s.chain.length = 0; s.chain.push({ id: s.nid++, card: C.insight, owner: 1, ctrl: 1, targets: [] });
  assert.equal(choose(s, 0, "chain"), "pass", "Insight draws 1: not worth a card");
});
await t("it assigns combat damage to kill the most valuable unit it can (§467.2.c.7)", () => {
  const p = heuristicPlayer({ cat }), s = game(); const small = unit(s, 1, C.two, 0), big = unit(s, 1, C.three, 0);
  const id = p.choose({ view: viewFor(s, 0), kind: "assign", options: [
    { id: `hit:${small.id}`, label: `Assign 2 to Two (${small.id}, 2 Might, 0 damage)` },
    { id: `hit:${big.id}`, label: `Assign 3 to Three (${big.id}, 3 Might, 0 damage)` }] });
  assert.equal(id, `hit:${big.id}`);
});

console.log("whole games");
await t("40 games against the random player: no crash, no answer that wasn't offered, and it wins nearly all", async () => {
  let wins = 0;
  for (let i = 0; i < 40; i++) {
    const s = newGame(LIST, LIST, { BY: cat.BY }, { seed: 100 + i, first: i % 2 });
    const h = heuristicPlayer({ cat }), side = i % 2;
    await playGame(s, side ? [randomPlayer(i), h] : [h, randomPlayer(i)]);
    assert.equal(s.badAnswers || 0, 0);
    if (s.winner === side) wins++;
  }
  assert.ok(wins >= 36, `${wins} of 40`);
});

console.log(failed ? `\n${failed} heuristic check(s) failed` : "\nall heuristic checks pass");
process.exit(failed ? 1 : 0);
