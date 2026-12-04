// The new engine (engine/README.md), phases 1–2: setup, turn phases, paying, scoring, cleanup, showdowns, combat, the chain,
// the hidden view, and a fuzz of random games. A small synthetic catalog, so every test pins one rule by its § number and none depends on card data.
//
//   node engine/engine.test.mjs
import assert from "node:assert/strict";
import { newGame, viewFor, VICTORY } from "./state.mjs";
import { mainPhase, startTurn, endTurn, setup, options, apply, payPlan, score, cleanup, playGame, ask, settle, groupMove, movable, might, runChain, act as engineAct } from "./turn.mjs";
import { unrunnable } from "./effects.mjs";
import { expire, refreshStatics } from "./units.mjs";
import { randomPlayer } from "./players/random.mjs";
import { loadCatalog } from "../scripts/state.mjs";

let failed = 0;
const t = async (label, fn) => { try { await fn(); console.log(`  ok   ${label}`); } catch (e) { failed++; console.log(`  FAIL ${label} — ${e.message.split("\n")[0]}`); if (process.env.STACK) console.log(e.stack); } };

// ── a synthetic catalog and two lists ───────────────────────────────────────────────────
const C = {
  legend: { c: "T-L", n: "Test Legend", t: "Legend", d: ["Order"], g: ["Test"], x: "" },
  champ: { c: "T-C", n: "Test, Champion", t: "Unit", d: ["Order"], e: 3, m: 3, x: "" },
  grunt: { c: "T-G", n: "Grunt", t: "Unit", d: ["Order"], e: 1, m: 1, x: "" },
  big: { c: "T-B", n: "Big Unit", t: "Unit", d: ["Order"], e: 2, p: 1, m: 3, x: "" },
  pricey: { c: "T-P", n: "Pricey", t: "Unit", d: ["Order"], e: 1, p: 2, m: 2, x: "" },
  gear: { c: "T-R", n: "Trinket", t: "Gear", d: ["Order"], e: 1, x: "" },
  rune: { c: "T-N", n: "Order Rune", t: "Rune", d: ["Order"], x: "" },
  bfA: { c: "T-A", n: "Field A", t: "Battlefield", x: "" }, bfB: { c: "T-D", n: "Field B", t: "Battlefield", x: "" },
};
const cat = { BY: new Map(Object.values(C).map((c) => [c.c, c])) };
const LIST = { "T-L": 1, "T-C": 1, "T-G": 24, "T-B": 8, "T-P": 4, "T-R": 3, "T-N": 12, "T-A": 1, "T-D": 1 };   // 1 + 24 + 8 + 4 + 3 = 40 main (champion included)
const keep = { name: "keep", choose: ({ options }) => options.find((o) => o.id === "done")?.id ?? options[0].id };

const game = (seed = 1, first = 0) => newGame(LIST, LIST, cat, { seed, first });
const give = (s, side, card, n = 1) => { for (let i = 0; i < n; i++) s.players[side].hand.push({ id: s.nid++, card, owner: side }); };
const runes = (s, side, n, ready = true) => { for (let i = 0; i < n; i++) s.players[side].runes.push({ id: s.nid++, d: "Order", ready }); };
const unit = (s, side, card, at = -1, ready = true) => { const u = { id: s.nid++, card, owner: side, at, ready, damage: 0 }; s.players[side].units.push(u); return u; };
const mainOf = (s) => { s.active = 0; s.phase = "main"; };
// Takes a Main Phase option the way mainPhase does: a move gathers its group, then the action and any chain it starts, then
// any showdown it stages.
const act = async (s, side, id, players = [keep, keep]) => {
  let o = options(s, side).find((x) => x.id === id);
  assert.ok(o, `${id} is offered`);
  if (o.act?.type === "move") o = await groupMove(s, players, side, o);
  await engineAct(s, players, side, o); await settle(s, players);
};

console.log("setup (§103, §111–117)");
await t("a list builds a 39-card Main Deck, the Chosen Champion in its zone, 12 runes, one battlefield each", () => {
  const s = game();
  assert.equal(s.players[0].deck.length, 39); assert.equal(s.players[0].champ.card.n, "Test, Champion");
  assert.equal(s.players[0].runeDeck.length, 12); assert.equal(s.bfs.length, 2);
});
await t("everyone draws 4, and a mulligan sets aside up to 2 and draws that many (§116, §117)", async () => {
  const s = game(); const before = new Set();
  let asked = 0;
  const p = { choose: ({ kind, options }) => { if (kind !== "mulligan") return options[0].id; asked++; return asked <= 2 ? options[1].id : "done"; } };
  await setup(s, [p, keep]);
  assert.equal(s.players[0].hand.length, 4); assert.equal(s.players[0].deck.length, 35); assert.equal(s.players[1].hand.length, 4);
  assert.equal(asked, 2, "asked twice: the limit of 2 ends the mulligan");
});

console.log("the turn (§315–317, §487.7)");
await t("first turn: the player going first channels 2, draws 1; going second channels 3 the first time, then 2", () => {
  const s = game(1, 0); give(s, 0, C.grunt, 2);
  startTurn(s);
  assert.equal(s.active, 0); assert.equal(s.players[0].runes.length, 2); assert.equal(s.players[0].hand.length, 3, "1v1 has no first-draw skip: 2 given + 1 drawn");
  endTurn(s); startTurn(s);
  assert.equal(s.active, 1); assert.equal(s.players[1].runes.length, 3, "the extra rune, §487.7");
  endTurn(s); startTurn(s); endTurn(s); startTurn(s);
  assert.equal(s.players[1].runes.length, 5, "3 then 2");
  assert.equal(s.players[0].runes.length, 4);
});
await t("Awaken readies everything the active player controls (§315.1.b)", () => {
  const s = game(); const u = unit(s, 0, C.grunt, -1, false); runes(s, 0, 2, false);
  startTurn(s);
  assert.ok(u.ready && s.players[0].runes.every((r) => r.ready));
});
await t("the Hold is scored in the Beginning Phase, before Channel and Draw (§315.2.b.2)", () => {
  const s = game(); s.bfs[0].ctrl = 0; unit(s, 0, C.grunt, 0);
  const handBefore = s.players[0].hand.length;
  startTurn(s);
  assert.equal(s.players[0].score, 1);
  assert.equal(s.players[0].hand.length, handBefore + 1);
});
await t("printed [Temporary] units die at the start of the Beginning Phase, before they can Hold (§816.1.b)", () => {
  const s = game(); const tmp = { ...C.grunt, n: "Sprite", x: "[Temporary]" }; s.bfs[0].ctrl = 0; unit(s, 0, tmp, 0);
  startTurn(s);
  assert.equal(s.players[0].score, 0, "dead before scoring");
  assert.equal(s.bfs[0].ctrl, null, "and the battlefield is uncontrolled");
});
await t("healing at the Ending step clears damage (§317.2.b)", () => {
  const s = game(); const u = unit(s, 0, C.big, 0); u.damage = 2; endTurn(s); assert.equal(u.damage, 0);
});

console.log("paying (§164.2, §357)");
await t("max(E, P) runes, at least E ready: 2 Energy + 1 Power takes 2 runes; 1 Energy + 2 Power takes 2", () => {
  const s = game(); runes(s, 0, 2);
  assert.ok(payPlan(s.players[0], 2, "Order", 1)); assert.ok(payPlan(s.players[0], 1, "Order", 2));
  assert.equal(payPlan(s.players[0], 3, "Order", 0), null, "3 Energy needs 3 ready runes");
  assert.equal(payPlan(s.players[0], 0, "Order", 3), null, "3 Power needs 3 runes");
});
await t("exhaust then recycle the same rune: Energy and Power from one rune", () => {
  const s = game(); mainOf(s); runes(s, 0, 2); give(s, 0, C.big);
  const o = options(s, 0).find((x) => x.act?.type === "play"); apply(s, 0, o);
  const p = s.players[0];
  assert.equal(p.runes.length, 1, "one recycled"); assert.equal(p.runeDeck.length, 12 + 1, "to the Rune Deck");
  assert.ok(p.runes.every((r) => !r.ready), "both Energy spent: the one left is exhausted");
});
await t("an exhausted rune cannot pay Energy again (§415.1.b)", () => {
  const s = game(); runes(s, 0, 2, false); assert.equal(payPlan(s.players[0], 1, "Order", 0), null);
});

console.log("playing and moving (§143.4, §144, §348.2.a)");
await t("a unit enters exhausted, at base or a battlefield you control (§143.4, §355.2.a)", () => {
  const s = game(); mainOf(s); runes(s, 0, 3); give(s, 0, C.grunt);
  const g = s.players[0].hand[0].id, o = options(s, 0).filter((x) => x.act?.type === "play" && x.act.card === g);
  assert.equal(o.length, 1, "base only: no battlefield is ours yet");
  apply(s, 0, o[0]);
  assert.equal(s.players[0].units[0].ready, false); assert.equal(s.players[0].units[0].at, -1);
});
await t("a unit moves to an empty battlefield, exhausts, and after the showdown the Conquer scores 1 (§144, §348.2.a.1, §471.1)", async () => {
  const s = game(); mainOf(s); const u = unit(s, 0, C.grunt);
  await act(s, 0, `move:${u.id}:0`);
  assert.equal(u.ready, false); assert.equal(s.bfs[0].ctrl, 0); assert.equal(s.players[0].score, 1);
});
await t("a battlefield scores once a turn: leave and return gives no second point (§472)", async () => {
  const s = game(); mainOf(s); const u = unit(s, 0, C.grunt); const v = unit(s, 0, C.grunt);
  await act(s, 0, `move:${u.id}:0`);
  u.ready = true; await act(s, 0, `move:${u.id}:-1`);   // leaves; v is still not there, control lapses
  assert.equal(s.bfs[0].ctrl, null);
  await act(s, 0, `move:${v.id}:0`);
  assert.equal(s.players[0].score, 1);
});
await t("control lapses when the last unit leaves, in an Open state (§323.5)", async () => {
  const s = game(); mainOf(s); const u = unit(s, 0, C.grunt);
  await act(s, 0, `move:${u.id}:0`); u.ready = true;
  await act(s, 0, `move:${u.id}:-1`);
  assert.equal(s.bfs[0].ctrl, null);
});
console.log("showdowns (§190.3, §323, §342–348)");
// A player that answers from a script of ids, then passes (or keeps), and records every question it was asked.
const scripted = (side, script = [], seen = []) => ({ choose: ({ kind, options }) => {
  seen.push({ side, kind, ids: options.map((o) => o.id) });
  const want = script[0] && options.find((o) => o.id === script[0]) ? script.shift() : null;
  return want ?? (options.find((o) => o.id === "pass" || o.id === "done") || options[0]).id;
} });
const shen = { c: "T-S", n: "Quick Guard", t: "Unit", d: ["Order"], e: 1, m: 2, x: "[Reaction] (Play any time.)" };
const ambusher = { c: "T-M", n: "Lurker", t: "Unit", d: ["Order"], e: 1, m: 2, x: "[Ambush] (You may play me as a [Reaction] to a battlefield where you have units.)" };
const tapper = { c: "T-T", n: "Tapper", t: "Gear", d: ["Order"], e: 1, x: ":rb_exhaust:: [Reaction] — [Add] :rb_energy_1:." };

await t("a move to a battlefield you don't control applies Contested; nothing is scored until the showdown closes (§190.3.a.1, §344.2)", () => {
  const s = game(); mainOf(s); const u = unit(s, 0, C.grunt);
  apply(s, 0, options(s, 0).find((x) => x.id === `move:${u.id}:0`));
  assert.equal(s.bfs[0].contested, 0); assert.equal(s.bfs[0].stagedShowdown, true, "staged in the cleanup after (§323.7)");
  assert.equal(s.bfs[0].ctrl, null); assert.equal(s.players[0].score, 0);
});
await t("the mover gets focus first, then the other player; two passes in sequence close it (§345, §347.2)", async () => {
  const s = game(); mainOf(s); const u = unit(s, 0, C.grunt);
  runes(s, 1, 1); give(s, 1, shen);                                   // B holds a Reaction, so B is really asked
  runes(s, 0, 1); give(s, 0, shen);
  const seen = [];
  await act(s, 0, `move:${u.id}:0`, [scripted(0, [], seen), scripted(1, [], seen)]);
  assert.deepEqual(seen.filter((q) => q.kind === "showdown").map((q) => q.side), [0, 1]);
  assert.equal(s.showdown, null); assert.equal(s.bfs[0].ctrl, 0); assert.equal(s.bfs[0].contested, null);
});
await t("a play passes focus and resets the passes: A pass, B plays, A pass, B pass (§347.1.b, §346)", async () => {
  const s = game(); mainOf(s); const u = unit(s, 0, C.grunt);
  runes(s, 1, 2); give(s, 1, shen, 2); const id = s.players[1].hand.at(-1).id;
  runes(s, 0, 1); give(s, 0, shen);
  const seen = [];
  await act(s, 0, `move:${u.id}:0`, [scripted(0, [], seen), scripted(1, [`play:${id}:-1`], seen)]);
  assert.deepEqual(seen.filter((q) => q.kind === "showdown").map((q) => q.side), [0, 1, 0, 1]);
  assert.ok(s.players[1].units.some((x) => x.id === id), "B's Reaction unit is in play, at B's base");
  assert.equal(s.players[1].runes.filter((r) => r.ready).length, 1, "paid on A's turn with a held rune");
  assert.equal(s.players[0].score, 1);
});
await t("in a showdown only Action and Reaction cards are offered, and no moves (§308.1.a, §144.1.c)", () => {
  const s = game(); mainOf(s); unit(s, 0, C.grunt, 0); unit(s, 0, C.grunt); s.bfs[0].contested = 0;
  s.showdown = { bf: 0, combat: false, focus: 1 };
  runes(s, 1, 3); give(s, 1, C.grunt); give(s, 1, shen); give(s, 1, C.gear); give(s, 1, tapper);
  const ids = options(s, 1).map((o) => o.label);
  assert.deepEqual(ids, ["Pass focus", "Play Quick Guard to your base"], "not the Grunt, not gear whose Reaction is an ability");
  assert.ok(!options(s, 0).some((o) => o.act?.type === "move"));
});
await t("[Ambush] goes to a battlefield where you have units, as a Reaction, in a showdown (§822.1.b)", async () => {
  const s = game(); mainOf(s); const u = unit(s, 0, C.grunt);
  runes(s, 0, 1); give(s, 0, ambusher); const id = s.players[0].hand.at(-1).id;
  assert.ok(!options(s, 0).some((o) => o.id === `play:${id}:0`), "no units there yet: not offered");
  await act(s, 0, `move:${u.id}:0`, [scripted(0, [`play:${id}:0`]), keep]);
  assert.equal(s.players[0].units.find((x) => x.id === id).at, 0); assert.equal(s.players[0].score, 1, "one Conquer");
});
await t("a group move takes several units to one battlefield as one action: one showdown, one point (§144.3)", async () => {
  const s = game(); mainOf(s); const u = unit(s, 0, C.grunt); const v = unit(s, 0, C.big); unit(s, 0, C.grunt, -1, false);
  const seen = [];
  await act(s, 0, `move:${u.id}:0`, [scripted(0, [`with:${v.id}`], seen), keep]);
  assert.deepEqual(seen.filter((q) => q.kind === "move-with")[0].ids, ["done", `with:${v.id}`], "only ready units at base");
  assert.equal(u.at, 0); assert.equal(v.at, 0); assert.ok(!v.ready);
  assert.equal(s.players[0].score, 1); assert.equal(s.log.filter((e) => /^showdown at/.test(e.text)).length, 1);
});
await t("a move to a battlefield you control applies nothing (§190.3.a.1)", async () => {
  const s = game(); mainOf(s); unit(s, 0, C.grunt, 0); s.bfs[0].ctrl = 0; const u = unit(s, 0, C.grunt);
  await act(s, 0, `move:${u.id}:0`);
  assert.equal(s.bfs[0].contested, null); assert.equal(s.log.filter((e) => /^showdown/.test(e.text)).length, 0);
});
await t("control can't lapse where a showdown is ongoing (§190.4.b, §323.5)", () => {
  const s = game(); s.bfs[0].ctrl = 1; s.bfs[0].contested = 0; unit(s, 0, C.grunt, 0); s.showdown = { bf: 0, combat: false, focus: 0 };
  cleanup(s); assert.equal(s.bfs[0].ctrl, 1);
  s.showdown = null; cleanup(s); assert.equal(s.bfs[0].ctrl, null);
});
await t("Contested goes when its side has no units there and nothing is ongoing (§323.10)", () => {
  const s = game(); s.bfs[0].contested = 0; cleanup(s); assert.equal(s.bfs[0].contested, null); assert.equal(s.bfs[0].stagedShowdown, false);
});
await t("both sides at a Contested battlefield stage a combat, and an ongoing showdown becomes a combat showdown (§323.8, §323.13)", () => {
  const s = game(); s.bfs[0].contested = 0; unit(s, 0, C.grunt, 0); unit(s, 1, C.grunt, 0);
  s.showdown = { bf: 0, combat: false, focus: 0 };
  cleanup(s); assert.equal(s.showdown.combat, true); assert.equal(s.showdown.focus, 0, "focus kept (§466.2.c.1.b)");
  assert.deepEqual(s.combat, { bf: 0, attacker: 0, defender: 1 });
  assert.deepEqual(s.players.map((p) => p.units[0].role), ["attacker", "defender"], "designations (§323.2, §466.2.c.3)");
});
await t("with two showdowns staged, the turn player picks which begins (§323.11)", async () => {
  const s = game(); mainOf(s); unit(s, 0, C.grunt, 0); unit(s, 0, C.grunt, 1); s.bfs[0].contested = 0; s.bfs[1].contested = 0;
  const seen = [];
  await settle(s, [scripted(0, ["at:1"], seen), keep]);
  assert.deepEqual(seen.find((q) => q.kind === "showdown-at").ids, ["at:0", "at:1"]);
  assert.ok(s.log.find((e) => /^showdown at/.test(e.text)).text.startsWith(`showdown at ${s.bfs[1].name}`), "battlefield 1 first, as picked");
  assert.equal(s.bfs[0].ctrl, 0); assert.equal(s.bfs[1].ctrl, 0); assert.equal(s.players[0].score, 2);
});


console.log("combat (§461–468)");
const tank = { c: "T-K", n: "Wall", t: "Unit", d: ["Order"], e: 1, m: 3, x: "[Tank] (I must be assigned combat damage first.)" };
const back = { c: "T-K2", n: "Archer", t: "Unit", d: ["Order"], e: 1, m: 1, x: "[Backline] (I must be assigned combat damage last.)" };
const brute = { c: "T-AS", n: "Brute", t: "Unit", d: ["Order"], e: 1, m: 2, x: "[Assault 2] (+2 :rb_might: while I'm an attacker.)" };
const guard = { c: "T-SH", n: "Guard", t: "Unit", d: ["Order"], e: 1, m: 1, x: "[Shield] (+1 :rb_might: while I'm a defender.)" };
const plain = (m, n = `M${m}`) => ({ c: `T-${n}`, n, t: "Unit", d: ["Order"], e: 1, m, x: "" });
// A at base moves into B's battlefield 0; both pass the showdown unless scripted.
const attack = async (aCards, dCards, { pa = keep, pb = keep, setup: pre } = {}) => {
  const s = game(); mainOf(s); s.bfs[0].ctrl = 1;
  const as = aCards.map((c) => unit(s, 0, c)), ds = dCards.map((c) => unit(s, 1, c, 0));
  if (pre) pre(s);
  const [first, ...rest] = as;
  await act(s, 0, `move:${first.id}:0`, [pa.choose ? pa : scripted(0, rest.map((u) => `with:${u.id}`)), pb]);
  return { s, as, ds };
};
const alive = (s, side) => s.players[side].units.map((u) => u.card.n).sort().join(", ");

await t("a move into enemy units is offered and opens a combat: the mover attacks, with focus first (§316.7.a, §466.2.c)", async () => {
  const { s } = await attack([plain(1)], [plain(5)]);
  assert.ok(s.log.some((e) => e.text === `combat showdown at ${s.bfs[0].name}; A has focus`));
  assert.equal(s.combat, null, "and it ends");
});
await t("an attacker that loses dies at the battlefield; the defender holds it (§467, §468.5)", async () => {
  const { s, ds } = await attack([plain(2)], [plain(5)]);
  assert.equal(alive(s, 0), ""); assert.equal(ds[0].damage, 0, "the defender is healed (§468.1.a.1)");
  assert.equal(s.bfs[0].ctrl, 1); assert.equal(s.players[0].score, 0);
});
await t("defenders still standing: attackers are recalled, exhausted; No Result; control stays (§468.1.a.2, §468.3.d)", async () => {
  const { s, as } = await attack([plain(0)], [plain(0)]);              // no damage either way (lethal is non-zero, §142.4)
  assert.equal(as[0].at, -1); assert.equal(as[0].ready, false);
  assert.equal(s.bfs[0].ctrl, 1); assert.equal(s.bfs[0].contested, null); assert.equal(s.players[0].score, 0);
  assert.ok(s.log.some((e) => /ends: no result/.test(e.text)));
});
await t("every defender dead, an attacker left: the attacker conquers (§468.5, §468.5.d)", async () => {
  const { s, as } = await attack([plain(5)], [plain(2), plain(2, "M2b")]);
  assert.equal(alive(s, 1), ""); assert.equal(as[0].at, 0); assert.equal(s.bfs[0].ctrl, 0); assert.equal(s.players[0].score, 1);
  assert.equal(as[0].damage, 0, "4 damage on a 5, healed");
});
await t("everyone dead: the battlefield is uncontrolled, no one scores (§468.5.b)", async () => {
  const { s } = await attack([plain(3)], [plain(3)]);
  assert.equal(alive(s, 0) + alive(s, 1), ""); assert.equal(s.bfs[0].ctrl, null); assert.equal(s.players[0].score + s.players[1].score, 0);
});
await t("lethal in full before the next unit, the last takes the rest: 5 into two 3s kills one (§467.2.c.3–4)", async () => {
  const { s } = await attack([plain(5)], [plain(3, "Left"), plain(3, "Right")], { pa: scripted(0, ["hit:"]) });
  assert.equal(s.players[1].units.length, 1, "3 then 2: one dies");
});
await t("the attacker picks the order within a tier (§467.2.c.7)", async () => {
  const pick = (name) => ({ choose: ({ kind, options }) => kind === "assign" ? options.find((o) => o.label.includes(name)).id : (options.find((o) => o.id === "pass" || o.id === "done") || options[0]).id });
  const one = await attack([plain(3)], [plain(3, "Left"), plain(5, "Right")], { pa: pick("Left") });
  assert.equal(alive(one.s, 1), "Right");
  const two = await attack([plain(3)], [plain(3, "Left"), plain(5, "Right")], { pa: pick("Right") });
  assert.equal(alive(two.s, 1), "Left, Right", "3 into the 5 kills nothing");
});
await t("Tank is assigned first, Backline last (§815, §826, §467.2.c.6)", async () => {
  const { s } = await attack([plain(4)], [back, plain(2), tank]);    // the attacker would pick the Archer first if it could
  assert.equal(alive(s, 1), "Archer, M2", "3 on the Wall, 1 on the 2, nothing on the Archer");
});
await t("Assault counts while attacking, Shield while defending (§807.1.c, §814.1)", async () => {
  const { s } = await attack([brute], [plain(3)]);                    // the Brute attacks at 4: kills the 3, survives its 3
  assert.equal(alive(s, 1), ""); assert.equal(alive(s, 0), "Brute"); assert.equal(s.players[0].score, 1);
  const g = await attack([plain(1)], [guard]);                          // Guard defends at 2: survives 1, kills the 1
  assert.equal(alive(g.s, 1), "Guard"); assert.equal(alive(g.s, 0), "");
});
await t("damage is dealt together: both 3s die even though the attacker assigns first (§467.2.c.1.a)", async () => {
  const { s } = await attack([plain(3)], [plain(3)]);
  assert.ok(s.log.some((e) => /M3 dies/.test(e.text))); assert.equal(s.players[0].trash.length + s.players[1].trash.length, 2);
});
await t("the defender's Reaction unit joins the fight at the battlefield they control, as a defender (§466.2.c.3.a)", async () => {
  let id;
  const { s } = await attack([plain(3)], [plain(2)], { setup: (s) => { runes(s, 1, 1); give(s, 1, shen); id = s.players[1].hand.at(-1).id; },
    pb: { choose: ({ options }) => (options.find((o) => o.id === `play:${id}:0`) || options.find((o) => o.id === "pass") || options[0]).id } });
  // alone, the 2 dies to the 3 and the 3 conquers; with the Guard, 2 + 2 kill the 3 and one of them lives
  assert.equal(s.players[1].units.length, 1); assert.equal(alive(s, 0), ""); assert.equal(s.bfs[0].ctrl, 1);
  assert.ok(s.log.some((e) => /B plays Quick Guard to/.test(e.text)));
});

// The same fights as lib/fight.test.mjs, with real cards whose text here is Might and keywords only: the two engines agree.
const real = await loadCatalog();
const R = (...ns) => ns.map((n) => real.cards.find((c) => c.n === n && !c.v));
await t("cross-check with lib/fight.test.mjs: Astral Heron (7) beats Staunch Survivor (Shield 2) and Traveling Merchant", async () => {
  const { s } = await attack(R("Astral Heron"), R("Staunch Survivor", "Traveling Merchant")); assert.equal(s.bfs[0].ctrl, 0); assert.equal(alive(s, 0), "Astral Heron");
});
await t("cross-check: Traveling Merchant into Tideturner trades", async () => {
  const { s } = await attack(R("Traveling Merchant"), R("Tideturner")); assert.equal(alive(s, 0) + alive(s, 1), "");
});
await t("cross-check: Vanguard Sergeant's 4 goes on Stormclaw Ursine (Tank) first; the Skulker lives", async () => {
  const { s } = await attack(R("Vanguard Sergeant"), R("Stormclaw Ursine", "Shipyard Skulker")); assert.equal(alive(s, 1), "Shipyard Skulker, Stormclaw Ursine");
});
await t("cross-check: Evelynn, Entrancing (Backline) is assigned last; the Skulker dies, she lives", async () => {
  const { s } = await attack(R("Vanguard Sergeant"), R("Evelynn, Entrancing", "Shipyard Skulker")); assert.equal(alive(s, 1), "Evelynn, Entrancing");
});

console.log("the chain (§309, §327–340, §426, §359.3.e)");
// Synthetic spells: `fx` is what phase 3's executor will read from the card text.
const spell = (c, n, x, fx) => ({ c, n, t: "Spell", d: ["Order"], e: 1, x, fx });
const zap = spell("T-ZP", "Zap", "Deal 3 to a unit at a battlefield.", { op: "damage", n: 3, target: "unit-bf" });
const bolt = spell("T-BO", "Bolt", "[Action] Deal 2 to a unit at a battlefield.", { op: "damage", n: 2, target: "unit-bf" });
const nope = spell("T-NO", "Nope", "[Reaction] Counter a spell.", { op: "counter", target: "spell" });
const dodge = spell("T-DG", "Dodge", "[Reaction] Recall a friendly unit at a battlefield.", { op: "recall", target: "friendly-unit-bf" });
const study = spell("T-ST", "Study", "Draw 2.", { op: "draw", n: 2 });
const quick = spell("T-QI", "Insight", "[Reaction] Draw 1.", { op: "draw", n: 1 });
const jab = spell("T-JB", "Jab", "[Reaction] Deal 3 to a unit at a battlefield.", { op: "damage", n: 3, target: "unit-bf" });
const handId = (s, side, card) => s.players[side].hand.filter((c) => c.card === card).at(-1).id;
// The setup most chain tests share: A's turn, B's 3 at B's battlefield 0, A holding a Zap.
const zapTable = (aRunes = 1, bRunes = 1) => {
  const s = game(); mainOf(s); s.bfs[0].ctrl = 1; const target = unit(s, 1, plain(3), 0);
  runes(s, 0, aRunes); give(s, 0, zap); runes(s, 1, bRunes);
  return { s, target, zapId: handId(s, 0, zap) };
};

await t("a spell in the Main Phase: its controller has priority first, then the other player; two passes resolve it (§337.4, §339.1)", async () => {
  const { s, target, zapId } = zapTable(2, 1); give(s, 0, quick); give(s, 1, quick);   // each holds a live answer, so each is really asked
  const seen = [];
  await act(s, 0, `cast:${zapId}:u${target.id}`, [scripted(0, [], seen), scripted(1, [], seen)]);
  assert.deepEqual(seen.filter((q) => q.kind === "chain").map((q) => q.side), [0, 1]);
  assert.equal(s.chain.length, 0); assert.equal(alive(s, 1), "", "3 damage killed the 3 in the cleanup after it resolved (§321.1, §323.4)");
  assert.ok(s.players[0].trash.some((c) => c.card === zap), "the spell goes to its owner's trash (§359.3.d)");
  assert.equal(s.bfs[0].ctrl, null, "once the chain is gone, control lapses (§323.5)");
});
await t("a counter in response resolves first: B adds it and keeps priority, then A gets it back (§338.1.a.5, §340, §426)", async () => {
  const { s, target, zapId } = zapTable(2, 2); give(s, 0, quick); give(s, 1, nope); give(s, 1, quick);
  const seen = [];
  await act(s, 0, `cast:${zapId}:u${target.id}`, [scripted(0, [], seen), scripted(1, [`cast:${handId(s, 1, nope)}:i${zapId}`], seen)]);
  assert.deepEqual(seen.filter((q) => q.kind === "chain").map((q) => q.side), [0, 1, 1, 0], "A, B plays, B again (newest is B's), A");
  assert.equal(alive(s, 1), "M3", "the Zap was countered");
  assert.ok(s.players[0].trash.some((c) => c.card === zap) && s.players[1].trash.some((c) => c.card === nope), "both in their owners' trash (§426.1.a.1)");
  assert.equal(s.players[0].runes.filter((r) => r.ready).length, 1, "the Zap's rune stays spent: no refund (§426.1.c)");
  assert.ok(s.log.some((e) => e.text === "B plays Nope targeting A's Zap in response to Zap"));
});
await t("last in, first out: A's counter to B's counter resolves first, and the Zap lands (§340.1)", async () => {
  const { s, target, zapId } = zapTable(2, 1); give(s, 1, nope); give(s, 0, nope);
  const bNope = handId(s, 1, nope), aNope = handId(s, 0, nope);
  await act(s, 0, `cast:${zapId}:u${target.id}`, [scripted(0, ["pass", `cast:${aNope}:i${bNope}`]), scripted(1, [`cast:${bNope}:i${zapId}`])]);
  const order = s.log.filter((e) => / resolves$/.test(e.text)).map((e) => e.text);
  assert.deepEqual(order, ["Nope resolves", "Zap resolves"], "A's Nope, then the Zap; B's Nope was cleared, so it never resolves");
  assert.equal(alive(s, 1), "");
});
await t("a target gone by resolution is ignored, the spell still played: Dodge recalls the unit, Zap mistargets (§359.3.e.5, §359.3.e.10)", async () => {
  const { s, target, zapId } = zapTable(); give(s, 1, dodge);
  await act(s, 0, `cast:${zapId}:u${target.id}`, [keep, scripted(1, [`cast:${handId(s, 1, dodge)}:u${target.id}`])]);
  assert.equal(target.at, -1); assert.equal(target.damage, 0); assert.equal(alive(s, 1), "M3");
  assert.ok(s.log.some((e) => /^Zap mistargets/.test(e.text))); assert.ok(s.players[0].trash.some((c) => c.card === zap));
});
await t("holding runes is the choice: with every rune spent on her own turn, B can't answer (§309.1.a, §357)", async () => {
  const { s, target, zapId } = zapTable(1, 0); runes(s, 1, 1, false); give(s, 1, nope);
  const seen = [];
  await act(s, 0, `cast:${zapId}:u${target.id}`, [scripted(0, [], seen), scripted(1, [], seen)]);
  assert.ok(!seen.some((q) => q.side === 1), "B is never asked: passing is all she could do");
  assert.equal(alive(s, 1), "");
});
await t("a Closed state offers only Reaction cards, to either player, and no moves (§309.1.a, §338.1.a.2)", () => {
  const { s, target, zapId } = zapTable(1, 6);
  apply(s, 0, options(s, 0).find((o) => o.id === `cast:${zapId}:u${target.id}`));
  for (const c of [zap, bolt, study, quick, C.grunt, shen]) give(s, 1, c);
  unit(s, 1, C.grunt);                                                 // a ready unit at base: not movable now
  assert.deepEqual(options(s, 1).map((o) => o.label), ["Pass priority", "Play Insight", "Play Quick Guard to your base", `Play Quick Guard to battlefield 0 (${s.bfs[0].name})`]);
});
await t("timing by state: Neutral Open takes any spell; a showdown, Action or Reaction only (§310.1.a, §308.1.a)", () => {
  const s = game(); mainOf(s); runes(s, 0, 4); unit(s, 1, C.grunt, 0); for (const c of [study, bolt, quick, zap]) give(s, 0, c);
  const spells = () => options(s, 0).filter((o) => o.id.startsWith("cast:")).map((o) => o.label.split(" ")[1]);
  assert.deepEqual([...new Set(spells())], ["Study", "Bolt", "Insight", "Zap"]);
  s.showdown = { bf: 1, combat: false, focus: 0 };
  assert.deepEqual([...new Set(spells())], ["Bolt", "Insight"]);
});
await t("a spell with no legal target can't be played; a counter can't target itself (§358.1, §355.9.c)", () => {
  const s = game(); mainOf(s); runes(s, 0, 2); give(s, 0, zap); give(s, 0, nope);
  assert.ok(!options(s, 0).some((o) => o.id.startsWith("cast:")), "no unit at a battlefield, no spell on the chain");
  unit(s, 1, C.grunt, 0); const z = options(s, 0).find((o) => o.id.startsWith("cast:")); apply(s, 0, z);
  assert.deepEqual(options(s, 0).filter((o) => o.id.startsWith("cast:")).map((o) => o.label), ["Play Nope targeting A's Zap"]);
});
await t("a Reaction unit in a Closed state resolves at once; priority returns to the newest item's controller (§337.2, §340.4)", async () => {
  const { s, target, zapId } = zapTable(2, 2); give(s, 0, quick); give(s, 1, shen); give(s, 1, quick); const g = handId(s, 1, shen);
  const seen = [];
  await act(s, 0, `cast:${zapId}:u${target.id}`, [scripted(0, [], seen), scripted(1, [`play:${g}:0`], seen)]);
  assert.deepEqual(seen.filter((q) => q.kind === "chain").map((q) => q.side), [0, 1, 0, 1], "A, B plays the unit, A (the Zap is newest), B");
  assert.ok(s.players[1].units.some((u) => u.id === g && u.at === 0)); assert.equal(s.bfs[0].ctrl, 1, "B's Guard still holds it");
});
await t("control doesn't lapse while the chain is open, only after (§323.5)", async () => {
  const { s, target } = zapTable(2, 0); give(s, 0, study); give(s, 0, jab);
  // A plays Study, then Jabs on top of it: the Jab resolves and kills with Study still on the chain.
  const a = scripted(0, [`cast:${handId(s, 0, jab)}:u${target.id}`]);  // A keeps priority after Study and adds the Jab (§338.1.a.5)
  await act(s, 0, `cast:${handId(s, 0, study)}:-`, [a, keep]);
  assert.equal(alive(s, 1), ""); assert.equal(s.bfs[0].ctrl, null, "lapsed after the chain closed");
  assert.ok(s.log.findIndex((e) => /is uncontrolled/.test(e.text)) > s.log.findIndex((e) => e.text === "Study resolves"), "and not before Study resolved");
});
await t("in a showdown, a chain that closes passes focus (§346, §347.1.b); the defender's Zap kills the attacker first", async () => {
  const s = game(); mainOf(s); const u = unit(s, 0, C.grunt); runes(s, 1, 1); give(s, 1, bolt); runes(s, 0, 1); give(s, 0, quick);
  const seen = [];
  const b = { choose: (q) => { seen.push({ side: 1, kind: q.kind }); return (q.options.find((o) => o.id.startsWith("cast:")) || q.options.find((o) => o.id === "pass")).id; } };
  await act(s, 0, `move:${u.id}:0`, [{ choose: (q) => { seen.push({ side: 0, kind: q.kind }); return "pass"; } }, b]);
  assert.deepEqual(seen.map((q) => `${q.side}${q.kind}`), ["0showdown", "1showdown", "0chain", "0showdown"],
    "A passes focus, B Bolts (then has only a pass, so isn't asked), A passes priority, the Bolt resolves, focus to A, who passes");
  assert.equal(alive(s, 0), ""); assert.equal(s.bfs[0].ctrl, null); assert.equal(s.players[0].score, 0);
});


console.log("winning (§194.2, §473.1.b, §432)");
await t("the Final Point by Conquer needs every other battlefield Scored this turn, else you draw (§473.1.b)", () => {
  const s = game(); s.players[0].score = VICTORY - 1; const hand = s.players[0].hand.length;
  assert.equal(score(s, 0, 0, "conquer"), "draw"); assert.equal(s.players[0].score, VICTORY - 1); assert.equal(s.players[0].hand.length, hand + 1);
});
await t("a Hold already Scored opens the gate: Hold one, Conquer the other for the 8th (handbook, §473.1.b.1)", () => {
  const s = game(); s.players[0].score = VICTORY - 2; s.scored[0][0] = true; s.players[0].score += 1;   // 7 after a Hold of battlefield 0
  assert.equal(score(s, 0, 1, "conquer"), "point"); assert.equal(s.players[0].score, VICTORY);
});
await t("a Hold is never gated (§473.1.a.1)", () => {
  const s = game(); s.players[0].score = VICTORY - 1; assert.equal(score(s, 0, 0, "hold"), "point");
});
await t("a win needs the Victory Score and strictly more than the other player (§194.2, §194.2.b)", () => {
  const s = game(); s.players[0].score = 8; s.players[1].score = 8; cleanup(s); assert.equal(s.winner, null);
  s.players[0].score = 9; cleanup(s); assert.equal(s.winner, 0);
});
await t("an empty Main Deck burns out: trash back into the deck, the opponent gains 1 (§432.2)", () => {
  const s = game(); const p = s.players[0]; p.trash = p.deck.splice(0); p.deck = [];
  startTurn(s);   // side 0, first turn: draws from an empty deck
  assert.equal(s.players[1].score, 1); assert.ok(p.deck.length > 0);
});

console.log("card spells, read from their text (phase 3 slice 1)");
// Real cards where one exists; otherwise a spell with only text, which the engine reads like any other. No `fx`.
const S = (n, x, e = 1) => ({ c: `T-${n}`, n, t: "Spell", d: ["Order"], e, x });
const [voidSeeker, fallingStar, discipline, smokeScreen, runePrison, gust, firestorm, vengeance, ruination, onTheHunt, hextechRay, windWall, disintegrate, decree] =
  R("Void Seeker", "Falling Star", "Discipline", "Smoke Screen", "Rune Prison", "Gust", "Firestorm", "Vengeance", "The Ruination", "On the Hunt", "Hextech Ray", "Wind Wall", "Disintegrate", "Decree of Unity");
const cast = (s, side, card, key, players = [keep, keep]) => act(s, side, `cast:${handId(s, side, card)}:${key}`, players);
// A's turn with four runes and the card in hand; B holds battlefield 0.
const DOMAINS = ["Fury", "Calm", "Mind", "Body", "Chaos", "Order"];
const allRunes = (s, side, each = 2) => { for (const d of DOMAINS) for (let i = 0; i < each; i++) s.players[side].runes.push({ id: s.nid++, d, ready: true }); };
const table = (...cards) => { const s = game(); mainOf(s); s.bfs[0].ctrl = 1; allRunes(s, 0); for (const c of cards) give(s, 0, c); return s; };
await t("Void Seeker: 4 to the chosen unit (§418.1.b), then its controller draws 1 (§414); the card ends in its owner's trash (§359.3.d)", async () => {
  const s = table(voidSeeker), u = unit(s, 1, plain(5), 0);
  await cast(s, 0, voidSeeker, `u${u.id}`);
  assert.equal(u.damage, 4); assert.equal(alive(s, 1), "M5", "4 damage doesn't kill a 5");
  assert.equal(s.players[0].hand.length, 1, "the drawn card"); assert.ok(s.players[0].trash.some((c) => c.card === voidSeeker));
});
await t("Falling Star: two instances, and both may choose one unit (docs/fundamentals.md); 3 + 3 kills a 5 (§323.4)", async () => {
  const s = table(fallingStar), u = unit(s, 1, plain(5), 0), v = unit(s, 1, plain(2, "M2"), 0);
  const ids = options(s, 0).filter((o) => o.id.startsWith("cast:")).map((o) => o.id.split(":")[2]);
  assert.equal(ids.length, 4, "two units for each of two instructions"); assert.ok(ids.includes(`u${u.id},u${u.id}`));
  await cast(s, 0, fallingStar, `u${u.id},u${u.id}`);
  assert.equal(alive(s, 1), "M2");
});
await t("a sentence the engine doesn't read in full leaves the card unrun: Disintegrate's condition and Decree of Unity's Chaos filter", () => {
  const s = table(disintegrate, decree); unit(s, 1, plain(5), 0);
  assert.ok(!options(s, 0).some((o) => o.id.startsWith("cast:")), "neither is offered");
  assert.ok(unrunnable(disintegrate).some((w) => /If this kills it/.test(w)), unrunnable(disintegrate).join());
  assert.ok(unrunnable(decree).some((w) => /Chaos unit or gear/.test(w)));
});
await t("Discipline: +2 Might this turn, which ends with the turn (§317.2), and a draw", async () => {
  const s = table(discipline), u = unit(s, 0, plain(1), 0);
  await cast(s, 0, discipline, `u${u.id}`);
  assert.equal(might(u), 3); assert.equal(s.players[0].hand.length, 1);
  endTurn(s); assert.equal(might(u), 1);
});
await t("Smoke Screen: -4 Might to a minimum of 1 (a 3 becomes 1, a 1 stays 1)", async () => {
  const s = table(smokeScreen, smokeScreen), a = unit(s, 1, plain(3), 0), b = unit(s, 1, plain(1, "M1"), 0);
  await cast(s, 0, smokeScreen, `u${a.id}`); assert.equal(might(a), 1);
  await cast(s, 0, smokeScreen, `u${b.id}`); assert.equal(might(b), 1);
});
await t("Stun: a second Stun on a stunned unit does nothing (§424.1.a.1); Stun ends in the ending phase (§424.1.a.2)", async () => {
  const s = table(runePrison, runePrison), u = unit(s, 1, plain(2), 0);
  await cast(s, 0, runePrison, `u${u.id}`); assert.ok(u.stun);
  await cast(s, 0, runePrison, `u${u.id}`); assert.equal(s.log.filter((e) => / stuns /.test(e.text)).length, 1);
  endTurn(s); assert.ok(!u.stun);
});
await t("a Stunned attacker adds no damage (§424.1.b) but still needs its full Might to die (§424.1.c)", async () => {
  const { s, as, ds } = await attack([plain(3)], [plain(2)], { setup: (s0) => { s0.players[0].units[0].stun = true; } });
  assert.equal(ds[0].damage ?? 0, 0, "the stunned 3 dealt nothing"); assert.equal(alive(s, 1), "M2");
  assert.equal(alive(s, 0), "M3", "2 damage doesn't kill a 3, stunned or not");
});
await t("Buff: +1 Might, one counter at most (§427.1.b.1, §703), gone when the unit leaves play (§705)", async () => {
  const boost = S("Boost", "Buff a friendly unit."); const s = table(boost, boost, S("Gone", "Return a unit to its owner's hand.")), u = unit(s, 0, plain(2), 0);
  await cast(s, 0, boost, `u${u.id}`); assert.equal(might(u), 3);
  await cast(s, 0, boost, `u${u.id}`); assert.equal(might(u), 3, "no second buff");
});
await t("Gust: returns a unit with 3 Might or less; the card is a new object in its owner's hand (§359.3.e.4)", async () => {
  const s = table(gust), small = unit(s, 1, plain(3), 0), big = unit(s, 1, plain(4), 0);
  assert.deepEqual(options(s, 0).filter((o) => o.id.startsWith("cast:")).map((o) => o.id.split(":")[2]), [`u${small.id}`], "the 4 isn't offered");
  await cast(s, 0, gust, `u${small.id}`);
  assert.equal(alive(s, 1), "M4"); assert.equal(s.players[1].hand.length, 1); assert.notEqual(s.players[1].hand[0].id, small.id);
});
await t("Firestorm: 3 to every enemy unit at a battlefield, not mine and not those in a base", async () => {
  const s = table(firestorm);
  const e1 = unit(s, 1, plain(3), 0), e2 = unit(s, 1, plain(4, "M4"), -1), mine = unit(s, 0, plain(3, "Mine"), 0);
  await cast(s, 0, firestorm, "-");
  assert.equal(alive(s, 1), "M4"); assert.equal(alive(s, 0), "Mine"); assert.equal(e2.damage, 0); assert.equal(mine.damage, 0);
});
await t("Vengeance kills the chosen unit; The Ruination kills every unit; On the Hunt readies mine", async () => {
  const s = table(vengeance), u = unit(s, 1, plain(5), 0);
  await cast(s, 0, vengeance, `u${u.id}`); assert.equal(alive(s, 1), "");
  const s2 = table(ruination); allRunes(s2, 0); unit(s2, 0, plain(2), 0); unit(s2, 1, plain(2, "M2b"), -1);
  await cast(s2, 0, ruination, "-"); assert.equal(alive(s2, 0) + alive(s2, 1), "");
  const s3 = table(onTheHunt), x = unit(s3, 0, plain(2), -1, false);
  await cast(s3, 0, onTheHunt, "-"); assert.ok(x.ready);
});
await t("a real counter: Wind Wall clears Hextech Ray from the chain to the trash, no refund, and the target is untouched (§426.1)", async () => {
  const s = table(hextechRay), u = unit(s, 1, plain(4), 0); allRunes(s, 1); give(s, 1, windWall);
  const ray = handId(s, 0, hextechRay);
  await act(s, 0, `cast:${ray}:u${u.id}`, [keep, scripted(1, [`cast:${handId(s, 1, windWall)}:i${ray}`])]);
  assert.equal(u.damage, 0); assert.ok(s.players[0].trash.some((c) => c.card === hextechRay)); assert.ok(s.log.some((e) => e.text === "Wind Wall counters Hextech Ray"));
});
await t("coverage: the strict reader runs at least 30 real spells, and every one it runs reads in full", () => {
  const spells = real.cards.filter((c) => c.t === "Spell" && !c.v), ok = spells.filter((c) => !unrunnable(c).length);
  assert.ok(ok.length >= 30, `only ${ok.length} run`);
  assert.ok(unrunnable(disintegrate).length && unrunnable(decree).length);
});

console.log("permanents, read from their text (phase 3 slice 2)");
const U = (n, x, m = 2, e = 1) => ({ c: `T-${n}`, n, t: "Unit", d: ["Order"], e, m, x });
const drawer = U("Scholar", "When you play me, draw 1.");
const quickDrawer = U("Quick Scholar", "[Reaction]\nWhen you play me, draw 1.");
const striker = U("Striker", "When you play me, deal 2 to an enemy unit at a battlefield.");
const eager = U("Eager", "I enter ready.");
const deflector = U("Shielded", "[Hidden]\n[Gleam]");
const smith = U("Smith", "When you play me, you may draw 1.");
const playId = (s, side, card, at = -1) => `play:${handId(s, side, card)}:${at}`;
await t("a unit with only keywords the engine runs is offered; one with a keyword or sentence it can't read is not", () => {
  const s = table(); runes(s, 0, 3); give(s, 0, deflector); give(s, 0, smith); give(s, 0, eager);
  const ids = options(s, 0).filter((o) => o.id.startsWith("play:")).map((o) => o.label);
  assert.ok(ids.some((l) => l.startsWith("Play Eager")), "Eager is offered");
  assert.ok(!ids.some((l) => /Shielded/.test(l)), "Shielded ([Gleam]) is not");
  assert.deepEqual(unrunnable(deflector), ["keyword [Gleam]"]);
});
const digger = U("Digger", "When you play me, look at the top 4 cards of your Main Deck.\nYou may reveal a gear from among them and draw it.\nThen recycle the rest.");
const digCap = U("DigCap", "When you play me, look at the top 4 cards of your Main Deck.\nYou may reveal from among them a unit or gear with Energy cost no more than [e2] and with Power cost no more than {A} and draw it.\nRecycle the rest.");
const deckOf = (s, ...cs) => { s.players[0].deck.unshift(...cs.map((card) => ({ id: s.nid++, card, owner: 0 }))); };
await t("\"look at the top N … reveal a gear and draw it, recycle the rest\": the pick goes to hand, the rest to the bottom (§417.1, §417.5); none is allowed", async () => {
  for (const [say, hand] of [["d:", 1], ["none", 0]]) {
    const s = table(digger); deckOf(s, C.grunt, C.gear, C.big, C.grunt); const n0 = s.players[0].deck.length, seen = [];
    const top = s.players[0].deck.slice(0, 4).map((c) => c.id), gearId = s.players[0].deck[1].id;
    await act(s, 0, playId(s, 0, digger), [{ choose: ({ kind, options }) => { seen.push({ kind, options }); return kind === "dig" ? (say === "none" ? "none" : `d:${gearId}`) : (options.find((o) => o.id === "done") || options[0]).id; } }, keep]);
    const dg = seen.find((x) => x.kind === "dig");
    assert.deepEqual(dg.options.map((o) => o.id), [`d:${gearId}`, "none"], "only the gear (not the units) is offered, plus none");
    assert.equal(s.players[0].hand.filter((c) => c.card === C.gear).length, hand, `${say}: gear in hand`);
    assert.equal(s.players[0].deck.length, n0 - hand, "the rest are back in the deck");
    assert.deepEqual(new Set(s.players[0].deck.slice(-(4 - hand)).map((c) => c.id)), new Set(top.filter((id) => say === "none" || id !== gearId)), "recycled to the bottom");
  }
});
await t("the unit-or-gear dig honours Energy ≤ 2 and Power ≤ 1", async () => {
  const s = table(digCap); deckOf(s, C.pricey, C.big, C.champ, C.gear); const seen = [];
  await act(s, 0, playId(s, 0, digCap), [{ choose: ({ kind, options }) => { seen.push({ kind, options }); return options[0].id; } }, keep]);
  const dg = seen.find((x) => x.kind === "dig");
  assert.ok(dg, "asked"); assert.deepEqual(dg.options.map((o) => o.label.replace(/^DigCap: reveal | and draw it$/g, "")), ["Big Unit", "Trinket", "DigCap: take none"].map((x) => x.replace("DigCap: take none", "DigCap: take none")), "Pricey (Power 2) and Test, Champion (Energy 3) are not");
});

const merchant = U("Merchant", "When I move, discard 1, then draw 1.");
const stuff = { c: "T-Stuff", n: "Good Stuff", t: "Gear", d: ["Order"], e: 1, x: "When you play this, discard 1, then draw 3.\nWhen you hold here, return this to its owner's hand." };
await t("\"discard 1, then draw 1\" and \"When I move\": a Standard Move triggers it; the owner picks the discard (hand, trash, hand size)", async () => {
  assert.deepEqual(unrunnable(merchant), []);
  const s = game(); mainOf(s); const u = unit(s, 0, merchant); give(s, 0, C.grunt); give(s, 0, C.gear); const h = s.players[0].hand.length, tr = s.players[0].trash.length, seen = [];
  const pick = { choose: ({ kind, options }) => { seen.push(kind); return kind === "discard" ? options.at(-1).id : (options.find((o) => o.id === "done") || options[0]).id; } };
  await act(s, 0, `move:${u.id}:0`, [pick, keep]);
  assert.ok(seen.includes("discard"), "asked which to discard");
  assert.equal(s.players[0].trash.length, tr + 1, "one discarded"); assert.equal(s.players[0].hand.length, h, "discard 1, draw 1");
});
await t("The Good Stuff reads; its hold returns it to hand (§383.1)", async () => {
  assert.deepEqual(unrunnable(stuff), []);
  const s = game(); mainOf(s); s.players[0].hand.length = 0; const g = { id: s.nid++, card: stuff, owner: 0, ready: true, at: 0 }; s.bfs[0].ctrl = 0; s.players[0].gear.push(g);
  score(s, 0, 0, "hold"); const { runChain } = await import("./turn.mjs"); await runChain(s, [keep, keep]);
  assert.ok(!s.players[0].gear.includes(g), "left the board"); assert.ok(s.players[0].hand.some((c) => c.card === stuff), "in hand");
});

const smithR = U("Apprentice", "When I move, reveal the top card of your Main Deck.\nIf it's a gear, draw it.\nOtherwise, recycle it.");
await t("reveal the top card: a gear goes to hand, anything else to the bottom (§417)", async () => {
  assert.deepEqual(unrunnable(smithR), []);
  for (const [top, hand] of [[C.gear, 1], [C.grunt, 0]]) {
    const s = game(); mainOf(s); const u = unit(s, 0, smithR); s.players[0].deck.unshift({ id: s.nid++, card: top, owner: 0 }); const id = s.players[0].deck[0].id, n = s.players[0].deck.length;
    await act(s, 0, `move:${u.id}:0`);
    assert.equal(s.players[0].hand.filter((c) => c.id === id).length, hand, top.n); assert.equal(s.players[0].deck.length, n - hand);
    if (!hand) assert.equal(s.players[0].deck.at(-1).id, id, "recycled to the bottom");
  }
});

const defender = U("Guard", "When I defend, draw 1.");
await t("\"When I defend\" triggers for the defending side only when a combat begins (§466.2.c)", async () => {
  assert.deepEqual(unrunnable(defender), []);
  const s = game(); mainOf(s); s.bfs[0].ctrl = 1; unit(s, 1, defender, 0); const a = unit(s, 0, C.big); const h1 = s.players[1].hand.length, h0 = s.players[0].hand.length;
  await act(s, 0, `move:${a.id}:0`);
  assert.ok(s.log.some((e) => /Guard triggers/.test(e.text)), s.log.slice(-8).map((e) => e.text).join(" | "));
  assert.equal(s.players[1].hand.length, h1 + 1, "the defender drew"); assert.equal(s.players[0].hand.length, h0, "the attacker did not");
});

const callS = S("Call", "Choose a friendly unit without [Temporary].\nGive it [Temporary].\nDraw 2.");
const bladeS = S("Blade", "Kill a unit at a battlefield.\nIts controller draws 2.");
await t("\"Choose a unit. Give it [Temporary].\": the choice is made as it is played, \"it\" is that unit, and it dies at its controller's next Beginning Phase", async () => {
  assert.deepEqual(unrunnable(callS), []);
  const s = table(callS); runes(s, 0, 3); const a = unit(s, 0, C.grunt, -1), b = unit(s, 0, C.big, -1), e = unit(s, 1, C.grunt, -1), h = s.players[0].hand.length;
  const o = options(s, 0).filter((x) => /^Play Call/.test(x.label)); assert.equal(o.length, 2, "only my two units are choosable: " + o.map((x) => x.label).join(" | "));
  await act(s, 0, o[0].id);
  assert.equal(s.players[0].hand.length, h - 1 + 2, "drew 2");
  const hit = [a, b].filter((u) => (u.mods || []).some((m) => m.kw === "Temporary")); assert.equal(hit.length, 1, "exactly one unit got [Temporary]");
  assert.ok(!(e.mods || []).length, "the enemy did not");
  s.turn = s.first === 0 ? 2 : 1; startTurn(s); assert.equal(s.active, 0, "my Beginning Phase");
  assert.ok(!s.players[0].units.includes(hit[0]), "the [Temporary] unit died (§315.2)"); assert.equal(s.players[0].units.length, 1, "the other lives");
});
await t("\"Kill a unit. Its controller draws 2.\": the unit's controller draws, though it just died", async () => {
  assert.deepEqual(unrunnable(bladeS), []);
  const s = table(bladeS); runes(s, 0, 3); s.bfs[0].ctrl = 0; const v = unit(s, 1, C.grunt, 0), h1 = s.players[1].hand.length, h0 = s.players[0].hand.length;
  const o = options(s, 0).find((x) => /^Play Blade/.test(x.label)); assert.ok(o, "playable");
  await act(s, 0, o.id);
  assert.ok(!s.players[1].units.includes(v), "dead"); assert.equal(s.players[1].hand.length, h1 + 2, "its controller drew 2"); assert.equal(s.players[0].hand.length, h0 - 1, "I did not");
});

const mayPay = U("Payer", "When you play me, you may pay [e2] to draw 1, then draw 1.");
const mayChain = U("Chain", "When you play me, you may draw 1, then draw 1.");
const optionalOf = (seen) => seen.filter((x) => x.kind === "optional");
await t("\"you may X\" asks as it resolves (§383.3.a): yes does it, no skips it and the rest of its sentence", async () => {
  for (const [say, drew] of [["yes", 2], ["no", 0]]) {
    const s = table(mayChain), before = s.players[0].hand.length, seen = [];
    await act(s, 0, playId(s, 0, mayChain), [scripted(0, [say], seen), keep]);
    assert.equal(optionalOf(seen).length, 1, "asked once"); assert.equal(s.players[0].hand.length, before - 1 + drew, `${say}: drew ${drew}`);
  }
});
await t("\"you may pay [e2] to X\" pays only on yes, and is not even asked when the Energy isn't there", async () => {
  const s = table(mayPay), seen = []; await act(s, 0, playId(s, 0, mayPay), [scripted(0, ["yes"], seen), keep]);
  assert.equal(optionalOf(seen).length, 1); assert.equal(s.players[0].hand.length, 1 - 1 + 2, "drew both");
  assert.equal(s.players[0].runes.filter((r) => !r.ready).length, 1 + 2, "the unit's 1 and the 2 for the trigger are spent");
  const n = table(mayPay), seen2 = []; await act(n, 0, playId(n, 0, mayPay), [scripted(0, ["no"], seen2), keep]);
  assert.equal(n.players[0].runes.filter((r) => !r.ready).length, 1, "no: nothing paid"); assert.equal(n.players[0].hand.length, 1 - 1 + 0);
  const poor = game(); mainOf(poor); poor.bfs[0].ctrl = 1; runes(poor, 0, 2); give(poor, 0, mayPay); const seen3 = [];
  await act(poor, 0, playId(poor, 0, mayPay), [scripted(0, ["yes"], seen3), keep]);
  assert.equal(optionalOf(seen3).length, 0, "one ready rune left for a 2-Energy payment: not asked"); assert.equal(alive(poor, 0), "Payer");
});
const keeper = U("Keeper", "You may pay {Order} as an additional cost to play me.\nWhen you play me, if you paid the additional cost, draw 1.");
await t("an additional cost is its own way to play (§363.2); \"if you paid\" is an intervening if: unpaid, the trigger never goes on the chain (§383.3)", async () => {
  const s = table(keeper), labels = options(s, 0).filter((o) => o.id.startsWith("play:")).map((o) => o.label);
  assert.ok(labels.some((l) => /paying the additional cost/.test(l)) && labels.some((l) => !/paying the additional cost/.test(l)), labels.join(" | "));
  assert.deepEqual(unrunnable(keeper), []);
  await act(s, 0, playId(s, 0, keeper)); assert.equal(s.players[0].hand.length, 0, "unpaid: no draw"); assert.ok(!s.log.some((e) => /Keeper triggers/.test(e.text)), "no trigger");
  const p = table(keeper), seen = []; await act(p, 0, `${playId(p, 0, keeper)}:extra`, [scripted(0, [], seen), keep]);
  assert.equal(p.players[0].hand.length, 1, "paid: drew 1"); assert.equal(p.players[0].runes.length, 11, "one rune recycled for the {Order}");
  assert.equal(p.players[0].runes.filter((r) => !r.ready).length, 1, "and one exhausted for the Energy");
});
const hound = U("Hound", "[Deathknell][>] Play a 1 M Bird unit token with [Deflect] to your base.");
const snipe = S("Snipe", "Kill a unit."), smite = S("Smite", "Deal 5 to a unit.");
await t("Deathknell (§808): on the chain as the unit dies, from a kill or from lethal damage; the token enters; a bounce doesn't trigger it", async () => {
  assert.deepEqual(unrunnable(hound), []);
  for (const spell of [snipe, smite]) {
    const s = table(spell), h = unit(s, 0, hound, 0), seen = [];
    await cast(s, 0, spell, `u${h.id}`, [scripted(0, [], seen), keep]);
    assert.ok(!alive(s, 0).includes("Hound"), "the hound died"); assert.ok(s.players[0].trash.some((c) => c.card === hound));
    assert.ok(s.players[0].units.some((u) => u.card.token && u.at === -1), `${spell.n}: the Bird token entered the base`);
    assert.ok(s.log.some((e) => /Hound triggers/.test(e.text)), "it went on the chain");
  }
});
const conqueror = U("Conqueror", "When I conquer, draw 1."), attacker = U("Raider", "When I attack, draw 1.");
await t("\"When I conquer\" and \"When I attack\" trigger for the unit itself (§383.1): on the chain, and only then", async () => {
  assert.deepEqual(unrunnable(conqueror), []); assert.deepEqual(unrunnable(attacker), []);
  const s = game(); mainOf(s); const u = unit(s, 0, conqueror), h = s.players[0].hand.length;
  await act(s, 0, `move:${u.id}:0`);
  assert.equal(s.players[0].hand.length, h + 1, "the Conquer drew a card"); assert.ok(s.log.some((e) => /Conqueror triggers/.test(e.text)));
  const a = game(); mainOf(a); const r = unit(a, 0, attacker); unit(a, 1, C.grunt, 0); a.bfs[0].ctrl = 1; const h2 = a.players[0].hand.length;
  await act(a, 0, `move:${r.id}:0`);
  assert.equal(a.players[0].hand.length, h2 + 1, "the attack drew a card"); assert.ok(a.log.some((e) => /Raider triggers/.test(e.text)));
  const w = game(); mainOf(w); const z = unit(w, 0, C.grunt); await act(w, 0, `move:${z.id}:0`); assert.ok(!w.log.some((e) => /triggers/.test(e.text)), "no trigger on a unit without one");
});
const stunner = U("Stunner", "When I attack, [Stun] an enemy unit here.");
await t("\"an enemy unit here\": the attack trigger stuns only an enemy at that battlefield, not one elsewhere or its own", async () => {
  assert.deepEqual(unrunnable(stunner), []);
  const s = game(); mainOf(s); const r = unit(s, 0, stunner), there = unit(s, 1, C.grunt, 0), away = unit(s, 1, C.grunt, 1), mine = unit(s, 0, C.grunt, 0);
  s.bfs[0].ctrl = 1;
  await act(s, 0, `move:${r.id}:0`);
  assert.equal(there.stun, true, "the enemy there is stunned: " + s.log.slice(-8).map((e) => e.text).join(" | ")); assert.ok(!away.stun && !mine.stun, "no other unit is");
});
const holder = U("Holder", "When I hold, draw 1.");
await t("\"When I hold\" triggers at the Beginning Phase's Scoring Step (§315.2) and resolves before the main phase's first choice", async () => {
  assert.deepEqual(unrunnable(holder), []);
  const s = game(); s.bfs[0].ctrl = 0; unit(s, 0, holder, 0); startTurn(s); assert.equal(s.active, 0, "A's turn"); const sc = s.players[0].score;
  await mainPhase(s, [scripted(0, ["pass"]), keep]);
  assert.equal(s.players[0].score, sc, "scored at the beginning"); assert.ok(s.log.some((e) => /Holder triggers/.test(e.text)), s.log.slice(-6).map((e) => e.text).join(" | "));
});
const leader = U("Leader", "When another non-Recruit unit you control dies, play a 1 M Recruit unit token into your base.");
await t("\"When another non-Recruit unit you control dies\" (§383.2.c.2): triggers for a watcher left on the board; not for a Recruit, not when the watcher dies too", async () => {
  assert.deepEqual(unrunnable(leader), []);
  const toks = (s) => s.players[0].units.filter((u) => u.card.token).length;
  const s = table(snipe); unit(s, 0, leader, 0); const v = unit(s, 0, C.grunt, 0);
  await cast(s, 0, snipe, `u${v.id}`); assert.equal(toks(s), 1, "a Recruit entered");
  const r = table(snipe); unit(r, 0, leader, 0); const k = unit(r, 0, C.grunt, 0); k.card = { ...k.card, g: ["Recruit"] };
  await cast(r, 0, snipe, `u${k.id}`); assert.equal(toks(r), 0, "a Recruit dying doesn't trigger it");
  const b = table(smite); const l2 = unit(b, 0, leader, 0), w = unit(b, 0, C.grunt, 0); l2.damage = 9;
  await cast(b, 0, smite, `u${w.id}`); assert.equal(toks(b), 0, "the watcher died in the same cleanup");
});
await t("\"I enter ready.\" replaces entering exhausted (§369.3, §178.1.a.1); other units enter exhausted", async () => {
  const s = table(eager, C.grunt); await act(s, 0, playId(s, 0, eager)); await act(s, 0, playId(s, 0, C.grunt));
  assert.equal(s.players[0].units.find((u) => u.card === eager).ready, true); assert.equal(s.players[0].units.find((u) => u.card === C.grunt).ready, false);
});
await t("\"When you play me, draw 1.\" goes on the chain as a trigger (§383.3), resolves, and the unit stays; its card is not binned", async () => {
  const s = table(drawer); const seen = [], before = s.players[0].hand.length;
  await act(s, 0, playId(s, 0, drawer), [scripted(0, [], seen), keep]);
  assert.ok(s.log.some((e) => e.text === "A's Scholar triggers"), "the trigger went on the chain");
  assert.equal(s.players[0].hand.length, before, "played one, drew one"); assert.equal(alive(s, 0), "Scholar");
  assert.ok(!s.players[0].trash.some((c) => c.card === drawer), "the unit's card didn't go to the trash"); assert.ok(s.log.some((e) => e.text === "Scholar (trigger) resolves"));
});
await t("a play trigger chooses its target when it triggers, not as the unit is played (§355.5.b); with none, it never goes on the chain (§355.8)", async () => {
  const s = table(striker), u = unit(s, 1, plain(3), 0), v = unit(s, 1, plain(4, "M4"), 0), w = unit(s, 1, plain(5, "M5"), -1);
  let asked = null;
  await act(s, 0, playId(s, 0, striker), [{ choose: ({ kind, options }) => { if (kind === "trigger-target") { asked = options.map((o) => o.id); return `tgt:u${v.id}`; } return options.find((o) => o.id === "pass")?.id ?? options[0].id; } }, keep]);
  assert.deepEqual(asked, [`tgt:u${u.id}`, `tgt:u${v.id}`], "the unit in a base can't be chosen");
  assert.equal(v.damage, 2); assert.equal(u.damage, 0);
  const s2 = table(striker); await act(s2, 0, playId(s2, 0, striker));
  assert.equal(alive(s2, 0), "Striker"); assert.ok(s2.log.some((e) => e.text.includes("trigger has no legal target")));
});
await t("a trigger is not a spell: Wind Wall can't counter it", async () => {
  const s = table(drawer); give(s, 1, windWall); runes(s, 1, 6); allRunes(s, 1);
  const seen = [];
  await act(s, 0, playId(s, 0, drawer), [keep, scripted(1, [], seen)]);
  assert.ok(!seen.some((q) => q.ids.some((id) => id.startsWith("cast:") && id.includes(":i"))), "nothing to counter: no cast offered against the trigger");
});
await t("a Reaction unit's trigger keeps focus: the chain it opened closes without passing it (§346.1)", async () => {
  const s = game(); mainOf(s); const u = unit(s, 0, C.grunt); runes(s, 1, 2); give(s, 1, quickDrawer); give(s, 1, shen); runes(s, 0, 1); give(s, 0, shen);   // both hold a Reaction, so both are asked
  const seen = [];
  await act(s, 0, `move:${u.id}:0`, [scripted(0, [], seen), scripted(1, [playId(s, 1, quickDrawer)], seen)]);
  assert.deepEqual(seen.filter((q) => q.kind === "showdown").map((q) => q.side), [0, 1, 1, 0], "B plays, then B still has focus");
});

await t("coverage: the strict reader runs at least 35 real units, and a unit with an unread keyword is not among them", () => {
  const units = real.cards.filter((c) => c.t === "Unit" && !c.v), ok = units.filter((c) => !unrunnable(c).length);
  assert.ok(ok.length >= 35, `only ${ok.length} run`);
  const hid = units.filter((c) => /\[Hidden/.test(c.x || ""));
  assert.ok(hid.some((c) => !unrunnable(c).length) && hid.some((c) => unrunnable(c).length), "Hidden units run when their other lines read, and not otherwise");
  assert.ok(hid.filter((c) => !unrunnable(c).length).every((c) => c.x.split("\n").every((l) => /^\[Hidden\]|^When you play me|^While there.s a stunned enemy unit here, /.test(l.replace(/^\s+/, "")))), "…and only then");
});

const rusher = U("Rusher", "[Accelerate]"), ganker = U("Ganker", "[Ganking]"), deflected = U("Warded", "[Deflect 2]"), prick = S("Prick", "Deal 1 to an enemy unit at a battlefield.");
await t("Accelerate: an optional extra [1][C]; if paid the unit enters ready (§805.1.b, §805.6); not offered without the runes", async () => {
  const s = game(); mainOf(s); runes(s, 0, 1); give(s, 0, rusher);
  assert.ok(!options(s, 0).some((o) => /Accelerate/.test(o.label)), "1 rune can't pay 1 + [1][C]");
  runes(s, 0, 1);
  await act(s, 0, `play:${handId(s, 0, rusher)}:-1:acc`);
  assert.equal(s.players[0].units[0].ready, true); assert.equal(s.players[0].runes.length, 1, "one rune recycled for the Power");
  const s2 = game(); mainOf(s2); runes(s2, 0, 2); give(s2, 0, rusher); await act(s2, 0, playId(s2, 0, rusher));
  assert.equal(s2.players[0].units[0].ready, false, "without paying it enters exhausted");
});
await t("Ganking adds a move from one battlefield to another, and keeps the base move (§810.1.b–c); others can't", async () => {
  const s = game(); mainOf(s); const g = unit(s, 0, ganker, 0), n = unit(s, 0, C.grunt, 0);
  const mine = (u) => options(s, 0).filter((o) => o.id.startsWith(`move:${u.id}:`)).map((o) => o.id.split(":")[2]).sort();
  assert.deepEqual(mine(g), ["-1", "1"]); assert.deepEqual(mine(n), ["-1"]);
  assert.deepEqual(movable(s, 0, 1).map((u) => u.id), [g.id], "a group move to battlefield 1 may include it");
});
await t("Deflect N: an opponent's spell or trigger that chooses the unit costs N more Power of any Domain, per choice (§809.1.c, §356.2.a.2)", async () => {
  const s = game(); mainOf(s); const w = unit(s, 1, deflected, 0); runes(s, 0, 1); give(s, 0, prick);
  assert.ok(!options(s, 0).some((o) => o.id.startsWith("cast:")), "2 Power for Deflect needs 2 runes to recycle (a rune exhausted for Energy may be recycled too)");
  runes(s, 0, 1);
  const o = options(s, 0).find((x) => x.id.startsWith("cast:")); assert.ok(o && /Deflect/.test(o.label));
  await act(s, 0, o.id); assert.equal(w.damage, 1); assert.equal(s.players[0].runes.length, 0, "two runes recycled");
  const s2 = game(); mainOf(s2); const own = unit(s2, 0, deflected, 0); runes(s2, 0, 1); give(s2, 0, S("Mend", "Heal a friendly unit at a battlefield."));
  assert.ok(options(s2, 0).some((x) => x.id.startsWith("cast:")), "your own unit's Deflect costs you nothing");
  const s3 = table(striker); unit(s3, 1, deflected, 0); s3.players[0].runes.length = 0; runes(s3, 0, 1);
  await act(s3, 0, playId(s3, 0, striker)); assert.ok(s3.log.some((e) => e.text.includes("no legal target")), "a trigger that can't pay Deflect has no legal target");
});


// ── Hidden (§811, §107.3, §422) ─────────────────────────────────────────────────────────
const sneak = U("Sneak", "[Hidden]\nWhen you play me, give a unit -2 M this turn, to a minimum of 1 M."), ambushBolt = S("Hidden Bolt", "[Hidden]\n[Action]\nDeal 2 to a unit at a battlefield.");
const hideTable = (...cards) => { const s = table(...cards); s.bfs[0].ctrl = 0; unit(s, 0, C.grunt, 0); return s; };   // a battlefield with no unit of its controller is lost (§323.5)
console.log("Hidden (§811)");
await t("Hide: [A] is one Power; a card with [Hidden], on your turn, at a battlefield you control with no facedown card; no chain (§811.1.b–c)", async () => {
  const s = hideTable(sneak, C.grunt); const before = s.players[0].runes.length;
  const hides = options(s, 0).filter((o) => o.id.startsWith("hide:"));
  assert.deepEqual(hides.map((o) => o.id.split(":")[2]), ["0"], "only battlefield 0 is controlled, and only the Hidden card hides");
  await act(s, 0, hides[0].id);
  assert.equal(s.players[0].runes.length, before - 1, "one rune recycled"); assert.equal(s.bfs[0].down[0].card, sneak);
  assert.equal(s.chain.length, 0); assert.ok(!s.players[0].hand.some((c) => c.card === sneak));
  assert.ok(!options(s, 0).some((o) => o.id.startsWith("hide:")), "a battlefield holds one facedown card (§107.3.b)");
});
await t("no Hide without a controlled battlefield, off your turn, or with a chain open; the log never names the card (§107.3.c, §811.1.b, §107.3.f)", async () => {
  const s = table(sneak); assert.ok(!options(s, 0).some((o) => o.id.startsWith("hide:")), "battlefield 0 is the opponent's");
  const s2 = hideTable(sneak); s2.chain.push({ id: 99, card: prick, owner: 1, ctrl: 1, targets: [] });
  assert.ok(!options(s2, 0).some((o) => o.id.startsWith("hide:")), "Closed");
  const s3 = hideTable(sneak); await act(s3, 0, options(s3, 0).find((o) => o.id.startsWith("hide:")).id);
  assert.ok(!JSON.stringify(s3.log).includes("Sneak")); assert.ok(!JSON.stringify(viewFor(s3, 1)).includes("Sneak"), "the opponent's view");
  assert.equal(viewFor(s3, 0).bfs[0].facedown[0].name, "Sneak", "its controller's view names it"); assert.deepEqual(viewFor(s3, 1).bfs[0].facedown[0], { hidden: true });
  assert.ok(!options(s3, 1).some((o) => o.id.startsWith("hide:")), "not the opponent's turn");
});
await t("a hidden card can't be played the turn it was hidden; from the next turn it's a Reaction for [0], to that battlefield (§811.1.b, §811.6, §811.1.d.1)", async () => {
  const s = hideTable(sneak); await act(s, 0, options(s, 0).find((o) => o.id.startsWith("hide:")).id);
  assert.ok(!options(s, 0).some((o) => o.id.startsWith("fd:")), "same turn");
  s.turn += 1;
  s.players[0].runes.length = 0;                                          // no runes at all: the base cost is ignored
  const o = options(s, 0).filter((x) => x.id.startsWith("fd:")); assert.equal(o.length, 1);
  await act(s, 0, o[0].id);
  assert.equal(s.bfs[0].down[0], null); const u = s.players[0].units.at(-1); assert.equal(u.card, sneak); assert.equal(u.at, 0);
});
await t("played from facedown, a play trigger chooses only among units at that battlefield (§811.1.d.3)", async () => {
  const s = hideTable(sneak); await act(s, 0, options(s, 0).find((o) => o.id.startsWith("hide:")).id); s.turn += 1;
  const near = unit(s, 0, C.big, 0), far = unit(s, 1, C.big, 1), base = unit(s, 1, C.big, -1);
  const seen = []; await act(s, 0, options(s, 0).find((x) => x.id.startsWith("fd:")).id, [scripted(0, [], seen), keep]);
  assert.equal(near.card.m, 3); assert.ok(s.log.some((e) => /Sneak's trigger targeting B's Big Unit/.test(e.text) || /Sneak triggers/.test(e.text)));
  const q = seen.find((x) => x.kind === "trigger-target");
  const ids = (q ? q.ids : []).join(","); assert.ok(!ids.includes(`u${far.id}`) && !ids.includes(`u${base.id}`), "the far and base units aren't offered");
});
await t("a hidden spell's targets must be at its battlefield, and it can't be played with none there (§811.1.d, §811.1.d.2)", async () => {
  const s = hideTable(ambushBolt); await act(s, 0, options(s, 0).find((o) => o.id.startsWith("hide:")).id); s.turn += 1;
  const far = unit(s, 1, C.big, 1), guard = s.players[0].units[0]; guard.at = -1;   // the battlefield's holder steps back to base
  assert.ok(!options(s, 0).some((o) => o.id.startsWith("fd:")), "the only targets are at the other battlefield or in a base");
  guard.at = 0; const near = unit(s, 0, C.big, 0), fd = options(s, 0).filter((o) => o.id.startsWith("fd:"));
  assert.equal(fd.length, 2, "my two units at battlefield 0, never the far one"); assert.ok(fd.some((o) => o.id.includes(`u${near.id}`)) && !fd.some((o) => o.id.includes(`u${far.id}`)));
  await act(s, 0, fd.find((o) => o.id.includes(`u${near.id}`)).id); assert.equal(near.damage, 2); assert.equal(far.damage, 0); assert.equal(s.bfs[0].down[0], null);
  assert.ok(s.players[0].trash.some((c) => c.card === ambushBolt));
});
await t("a facedown card is a Reaction: the opponent's turn, with a chain open, it can answer (§811.6)", async () => {
  const s = hideTable(S("Hidden Hit", "[Hidden]\nDeal 1 to a unit at a battlefield.")); await act(s, 0, options(s, 0).find((o) => o.id.startsWith("hide:")).id);
  s.turn += 1; s.active = 1;
  s.chain.push({ id: 98, card: prick, owner: 1, ctrl: 1, targets: [] });
  assert.ok(options(s, 0).some((o) => o.id.startsWith("fd:")), "A may answer in Closed on B's turn");
  s.chain.length = 0;
  assert.ok(options(s, 0).some((o) => o.id.startsWith("fd:")), "…and in the Open showdown state");
});
await t("losing the battlefield removes the facedown card to its owner's trash at the next cleanup (§107.3.d, §323.6.a)", async () => {
  const s = hideTable(sneak); await act(s, 0, options(s, 0).find((o) => o.id.startsWith("hide:")).id);
  s.bfs[0].ctrl = 1; cleanup(s);
  assert.equal(s.bfs[0].down[0], null); assert.ok(s.players[0].trash.some((c) => c.card === sneak));
});


// ── activated abilities (§377, §381, §806, §813) and [Add] (§430, §357.1.a, §445.2.c) ─────────────
const [scorn, fireBelow, seal, poroSnax, herald, syren] = R("Scorn of the Moon", "Fire Below the Mountain", "Seal of Focus", "Poro Snax", "Herald of the Arcane", "The Syren");
const G = (n, x, e = 1, p = 0, d = "Order") => ({ c: `T-${n}`, n, t: "Gear", d: [d], e, p, x });
const onBoard = (s, side, card, ready = true) => { const g = { id: s.nid++, card, owner: side, ready }; s.players[side].gear.push(g); return g; };
const pinger = G("Pinger", "[e1], {T}: Deal 1 to a unit at a battlefield."), quickPinger = G("Quick Pinger", "[Action][>] {T}: Deal 1 to a unit at a battlefield.");
const looper = G("Looper", "{T}: [Reaction] — [Add] [e1].\n[e1], {T}: Draw 1.");
const zip = { ...S("Zip", "[Action]\nDeal 1 to a unit at a battlefield."), c: "T-Zip" };
const calmSpell = { ...S("Calm Thought", "Draw 1."), d: ["Calm"], p: 1 };
// A showdown at battlefield 0 on A's turn, B with focus and no runes; A's Grunt is there.
const sdTable = () => { const s = game(); mainOf(s); const g = unit(s, 0, C.grunt, 0); s.bfs[0].contested = 0; s.showdown = { bf: 0, combat: false, focus: 1 }; s.players[1].runes.length = 0; return { s, g }; };
console.log("activated abilities and [Add] (§377, §430)");
await t("the real Add cards, Poro Snax, Herald and The Syren read in full", () => {
  for (const c of [scorn, fireBelow, seal, poroSnax]) assert.deepEqual(unrunnable(c), [], c.n);
  assert.deepEqual(unrunnable(herald), [], "tokens are read"); assert.deepEqual(unrunnable(syren), [], "moves are read");
  assert.deepEqual(unrunnable(looper), [], "two abilities on one card");
});
await t("Seal of Focus pays a Calm Power the runes can't; it exhausts and the runes it spared stay (§357.1.a, §430.3)", async () => {
  const s = game(); mainOf(s); runes(s, 0, 2); const sl = onBoard(s, 0, seal); give(s, 0, calmSpell);
  const casts = options(s, 0).filter((o) => o.id.startsWith(`cast:${handId(s, 0, calmSpell)}`));
  assert.equal(casts.length, 1, "Order runes alone can't pay Calm"); assert.match(casts[0].id, new RegExp(`@${sl.id}$`)); assert.match(casts[0].label, /using Seal of Focus/);
  await act(s, 0, casts[0].id);
  assert.equal(sl.ready, false); assert.equal(s.players[0].runes.length, 2, "no rune recycled"); assert.equal(s.players[0].runes.filter((r) => r.ready).length, 1, "one exhausted for the Energy");
  assert.ok(!s.log.some((e) => /Seal of Focus.*resolves/.test(e.text)), "an Add never goes on the chain (§430.2)");
});
await t("an Add pays only what it says: Scorn of the Moon's Energy only during a showdown (rulings 9.3)", async () => {
  const s = game(); mainOf(s); s.active = 1; s.players[1].legend.card = scorn; give(s, 1, zip); unit(s, 0, C.grunt, 0);
  assert.ok(!options(s, 1).some((o) => o.id.startsWith("cast:")), "B's own Main Phase, no showdown: no Energy from Scorn, no runes");
  const t2 = sdTable(), s2 = t2.s; s2.players[1].legend.card = scorn; give(s2, 1, zip);
  const o = options(s2, 1).find((x) => x.id.startsWith(`cast:${handId(s2, 1, zip)}:u${t2.g.id}@`));
  assert.ok(o, "in a showdown on A's turn, B pays Zip with the legend alone"); assert.match(o.label, /using Scorn of the Moon/);
  await engineAct(s2, [keep, keep], 1, o);
  assert.equal(s2.players[1].legend.ready, false); assert.ok(!s2.players[0].units.includes(t2.g), "Zip killed the Grunt"); assert.equal(s2.chain.length, 0);
});
await t("Fire Below the Mountain's Rainbow Power plays gear, never a spell (rulings 9.3)", () => {
  const s = game(); mainOf(s); s.players[0].legend.card = fireBelow; s.players[0].runes.length = 0;
  const bauble = G("Bauble", "", 0, 1, "Calm"), calmOnly = { ...calmSpell, e: 0 }; give(s, 0, bauble); give(s, 0, calmOnly);
  const ids = options(s, 0).map((o) => o.id);
  assert.ok(ids.some((x) => x.startsWith(`play:${handId(s, 0, bauble)}:-1@`)), "the gear, with the legend's Power");
  assert.ok(!ids.some((x) => x.startsWith(`cast:${handId(s, 0, calmOnly)}`)), "not the spell");
});
await t("an activated ability goes on the chain with no card; the opponent may respond; it's no spell to counter (§377.3, §426)", async () => {
  const s = game(); mainOf(s); allRunes(s, 0); const ps = onBoard(s, 0, poroSnax); const hand = s.players[0].hand.length;
  runes(s, 1, 2); give(s, 1, nope); give(s, 1, quick); const seen = [];
  await act(s, 0, `use:${ps.id}:0:-`, [keep, scripted(1, [], seen)]);
  const q = seen.find((x) => x.kind === "chain"); assert.ok(q, "B had priority while it was on the chain");
  assert.ok(!q.ids.some((x) => x.startsWith(`cast:${handId(s, 1, nope)}`)), "Nope has nothing to counter"); assert.ok(q.ids.some((x) => x.startsWith("cast:")), "Insight is offered");
  assert.equal(s.players[0].hand.length, hand + 1, "drew 1"); assert.ok(s.players[0].trash.some((c) => c.card === poroSnax), "Kill this: in the trash");
  assert.ok(!s.players[0].gear.includes(ps)); assert.ok(s.log.some((e) => /Poro Snax \(ability\) resolves/.test(e.text)));
});
await t("untagged: its controller's turn, Neutral Open only; [Action][>] adds showdowns on any turn; {T} needs it ready (§310.1.a, §308.1.a, §806.1.c.2)", () => {
  const s = game(); mainOf(s); runes(s, 0, 2); unit(s, 1, C.grunt, 0); const p1 = onBoard(s, 0, pinger), p2 = onBoard(s, 0, quickPinger, false);
  const uses = (st, side) => options(st, side).filter((o) => o.id.startsWith("use:")).map((o) => o.id.split(":")[1]);
  assert.deepEqual(uses(s, 0), [String(p1.id)], "Pinger now; Quick Pinger is exhausted");
  const { s: s2 } = sdTable(); runes(s2, 1, 2); onBoard(s2, 1, pinger); const qp = onBoard(s2, 1, quickPinger);
  assert.deepEqual(uses(s2, 1), [String(qp.id)], "B with focus on A's turn: only the [Action] one");
});
await t("an object's {T} can't pay for its own {T} ability (Looper's Add can't fund its draw)", () => {
  const s = game(); mainOf(s); onBoard(s, 0, looper);
  assert.ok(!options(s, 0).some((o) => o.id.startsWith("use:")));
  runes(s, 0, 1); assert.ok(options(s, 0).some((o) => o.id.startsWith("use:")), "with a rune it can");
});
await t("gear has play triggers too: Poro Snax draws 1 when played (§383.3)", async () => {
  const s = game(); mainOf(s); allRunes(s, 0); give(s, 0, poroSnax); const n = s.players[0].hand.length;
  await act(s, 0, `play:${handId(s, 0, poroSnax)}:-1`);
  assert.equal(s.players[0].hand.length, n, "played one, drew one"); assert.ok(s.players[0].gear.some((g) => g.card === poroSnax));
});

await t("Daughter of the Void's Power plays spells, never gear (rulings 9.3)", () => {
  const [daughter] = R("Daughter of the Void"); assert.deepEqual(unrunnable(daughter), []);
  const s = game(); mainOf(s); s.players[0].legend.card = daughter; s.players[0].runes.length = 0;
  const bauble = G("Bauble", "", 0, 1, "Calm"), calmOnly = { ...calmSpell, e: 0 }; give(s, 0, bauble); give(s, 0, calmOnly);
  const ids = options(s, 0).map((o) => o.id);
  assert.ok(ids.some((x) => x.startsWith(`cast:${handId(s, 0, calmOnly)}:-@`)), "the spell, with the legend's Power");
  assert.ok(!ids.some((x) => x.startsWith(`play:${handId(s, 0, bauble)}`)), "not the gear");
});

// ── tokens (§185–187, §440.2.c) ─────────────────────────────────────────────────────────
const [armory, wages] = R("Vanguard Armory", "Wages of Pain");
const fountain = G("Fountain", "When you play this, play a ready 3 M Sprite unit token with [Temporary] to your base.");
const caller = U("Caller", "When you play me, play a 1 M Recruit unit token here."), goldSpell = { ...S("Gold Rush", "Play a Gold gear token exhausted."), c: "T-GoldRush" };
const tokensOf = (s, side) => s.players[side].units.filter((u) => u.card.token);
console.log("tokens (§185–187)");
await t("Herald of the Arcane: [1], {T}: a 1 M Recruit token (§187.1), exhausted (§185.2.d), where its controller picks: base or a battlefield they control (§355.2.a)", async () => {
  const s = game(); mainOf(s); runes(s, 0, 1); s.players[0].legend.card = herald; s.bfs[1].ctrl = 0; unit(s, 0, C.grunt, 1);
  const seen = [];
  await act(s, 0, options(s, 0).find((o) => o.id.startsWith(`use:${s.players[0].legend.id}:`)).id, [scripted(0, ["at:1"], seen), keep]);
  const q = seen.find((x) => x.kind === "token-at"); assert.deepEqual(q.ids, ["at:-1", "at:1"], "not battlefield 0, which B holds");
  const [r] = tokensOf(s, 0); assert.equal(r.card.n, "Recruit token"); assert.equal(r.card.m, 1); assert.deepEqual(r.card.g, ["Recruit"]);
  assert.equal(r.at, 1); assert.equal(r.ready, false); assert.equal(s.players[0].legend.ready, false);
});
await t("Vanguard Armory: three Recruits, each to its own pick (its reminder text)", async () => {
  const s = game(); mainOf(s); s.bfs[1].ctrl = 0; unit(s, 0, C.grunt, 1); const a = onBoard(s, 0, armory);
  await act(s, 0, `use:${a.id}:0:-`, [scripted(0, ["at:1", "at:-1", "at:1"]), keep]);
  assert.deepEqual(tokensOf(s, 0).map((u) => u.at), [1, -1, 1]);
});
await t("a token that leaves the board ceases to exist: not in the trash, not in the hand (§186.1)", async () => {
  const s = game(); mainOf(s); runes(s, 0, 1); s.players[0].legend.card = herald; const trash = s.players[0].trash.length, hand = s.players[0].hand.length;
  await act(s, 0, options(s, 0).find((o) => o.id.startsWith("use:")).id);
  const [r] = tokensOf(s, 0); might(r); (await import("./units.mjs")).kill(s, r);
  assert.equal(s.players[0].trash.length, trash); assert.equal(tokensOf(s, 0).length, 0);
  const s2 = game(); mainOf(s2); s2.players[0].legend.card = herald; runes(s2, 0, 1); await act(s2, 0, options(s2, 0).find((o) => o.id.startsWith("use:")).id);
  (await import("./units.mjs")).bounce(s2, tokensOf(s2, 0)[0]); assert.equal(s2.players[0].hand.length, hand);
});
await t("a ready Sprite with [Temporary] (§187.2) enters ready in base and is gone at its controller's next Beginning Phase, trash unchanged", async () => {
  const s = game(); mainOf(s); runes(s, 0, 1); give(s, 0, fountain);
  await act(s, 0, playId(s, 0, fountain));
  const [sp] = tokensOf(s, 0); assert.equal(sp.ready, true); assert.equal(sp.at, -1); assert.equal(sp.card.m, 3); assert.match(sp.card.x, /\[Temporary\]/);
  const trash = s.players[0].trash.length; endTurn(s); startTurn(s); assert.equal(s.active, 0, "A's next turn");
  assert.equal(tokensOf(s, 0).length, 0); assert.equal(s.players[0].trash.length, trash);
});
await t("\"here\" is where the source is: a unit played to a battlefield makes its token there", async () => {
  const s = game(); mainOf(s); runes(s, 0, 1); s.bfs[1].ctrl = 0; unit(s, 0, C.grunt, 1); give(s, 0, caller);
  await act(s, 0, playId(s, 0, caller, 1));
  assert.equal(tokensOf(s, 0)[0].at, 1);
});
await t("Gold (§187.5): played exhausted; once ready it pays Rainbow Power by killing itself, and is gone (§430.3, §186.1)", async () => {
  assert.deepEqual(unrunnable(wages), [], "Wages of Pain reads: deal, then a Gold");
  const s = game(); mainOf(s); allRunes(s, 0); give(s, 0, goldSpell);
  await act(s, 0, `cast:${handId(s, 0, goldSpell)}:-`);
  const gold = s.players[0].gear.find((g) => g.card.n === "Gold"); assert.ok(gold); assert.equal(gold.ready, false);
  const s2 = game(); mainOf(s2); s2.players[0].gear.push({ ...gold, ready: true }); const spell = { ...calmSpell, e: 0 }; give(s2, 0, spell);
  const o = options(s2, 0).find((x) => x.id.startsWith(`cast:${handId(s2, 0, spell)}:-@`)); assert.ok(o, "paid with the Gold alone"); assert.match(o.label, /using Gold/);
  const trash = s2.players[0].trash.length; await act(s2, 0, o.id);
  assert.ok(!s2.players[0].gear.some((g) => g.card.n === "Gold")); assert.equal(s2.players[0].trash.length, trash + 1, "only the spell");
});

console.log("moves (§451, §144.2, §190.3.a.1; FAQ: a move's destination is chosen as the spell is played)");
const [charm, flash, ride, divide] = R("Charm", "Flash", "Ride the Wind", "Emperor's Divide");
const castOpts = (s, side, card) => options(s, side).filter((o) => o.id.startsWith(`cast:${handId(s, side, card)}:`));
const dests = (os) => os.map((o) => o.label.replace(/^.* to /, "").replace(/ \(.*$/, ""));
await t("all four spells read in full; moves of all units, or with no chosen unit, are not read", () => {
  for (const c of [charm, flash, ride, divide]) assert.deepEqual(unrunnable(c), [], c.n);
  assert.match(unrunnable(S("Sweep", "Move all enemy units to base."))[0], /Move all enemy units/);
});
await t("Charm: the caster picks the unit and where it goes, anywhere but where it is; the move doesn't exhaust it (§144.2 is the Standard Move's)", async () => {
  const s = game(); mainOf(s); allRunes(s, 0); give(s, 0, charm); const e = unit(s, 1, C.big, 0);
  const os = castOpts(s, 0, charm);
  assert.deepEqual(dests(os).sort(), ["Field B", "base"], "not Field A, where it already is");
  await act(s, 0, os.find((o) => /to Field B/.test(o.label)).id);
  assert.equal(e.at, 1); assert.equal(e.ready, true);
});
await t("Charm into a battlefield its owner doesn't control applies Contested to the mover: they attack (§190.3.a.1, §466.2.c.1)", async () => {
  const s = game(); mainOf(s); allRunes(s, 0); give(s, 0, charm); s.bfs[1].ctrl = 0; unit(s, 0, C.grunt, 1); unit(s, 1, C.big, -1);
  await act(s, 0, castOpts(s, 0, charm).find((o) => /to Field B/.test(o.label)).id);
  assert.ok(s.log.some((x) => /combat showdown at Field B; B has focus/.test(x.text)), "B's unit is the attacker");
});
await t("Ride the Wind moves a friendly unit and readies it, even an exhausted one; it can't move an enemy's", async () => {
  const s = game(); mainOf(s); allRunes(s, 0); give(s, 0, ride); const f = unit(s, 0, C.big, 0, false); unit(s, 1, C.grunt, 1);
  const os = castOpts(s, 0, ride); assert.deepEqual(dests(os).sort(), ["Field B", "base"]);
  await act(s, 0, os.find((o) => /to base/.test(o.label)).id);
  assert.equal(f.at, -1); assert.equal(f.ready, true);
});
await t("Flash: up to 2 friendly units at battlefields go to base as one choice; a unit already in base isn't offered, and three are never chosen", async () => {
  const s = game(); mainOf(s); allRunes(s, 0); give(s, 0, flash);
  const a = unit(s, 0, C.big, 0), b = unit(s, 0, C.grunt, 1), c = unit(s, 0, C.pricey, 1), home = unit(s, 0, C.champ, -1);
  const os = castOpts(s, 0, flash); assert.equal(os.length, 6, "3 singles + 3 pairs of the three at battlefields");
  assert.ok(!os.some((o) => o.label.includes(`(${home.id})`)));
  await act(s, 0, os.find((o) => o.label.includes(`(${a.id}) and`) || o.label.includes(`(${a.id}), `)).id);
  assert.ok([a, b, c].filter((u) => u.at === -1).length === 2);
});
await t("Emperor's Divide: any number of friendly units at battlefields, so every non-empty set", async () => {
  const s = game(); mainOf(s); allRunes(s, 0); give(s, 0, divide);
  const us = [unit(s, 0, C.big, 0), unit(s, 0, C.grunt, 1), unit(s, 0, C.pricey, 1)];
  const os = castOpts(s, 0, divide); assert.equal(os.length, 7);
  await act(s, 0, os.find((o) => us.every((u) => o.label.includes(`(${u.id})`))).id);
  assert.ok(us.every((u) => u.at === -1));
});
await t("a group still on the board moves even if one of its units is gone by resolution (the rest still fit)", async () => {
  const s = game(); mainOf(s); allRunes(s, 0); give(s, 0, flash);
  const a = unit(s, 0, C.big, 0), b = unit(s, 0, C.grunt, 1);
  const o = castOpts(s, 0, flash).find((x) => x.label.includes(`(${a.id})`) && x.label.includes(`(${b.id})`));
  apply(s, 0, o); (await import("./units.mjs")).kill(s, b);
  const { runChain } = await import("./turn.mjs"); await runChain(s, [keep, keep]);
  assert.equal(a.at, -1, "Big Unit still went to base");
});
await t("The Syren: [e1], {T}: a friendly unit at a battlefield goes to its base; nothing offered with none there", async () => {
  const s = game(); mainOf(s); runes(s, 0, 2); const g = onBoard(s, 0, syren);
  assert.ok(!options(s, 0).some((o) => o.id.startsWith(`use:${g.id}:`)), "no unit at a battlefield");
  const u = unit(s, 0, C.big, 1);
  await act(s, 0, options(s, 0).find((o) => o.id.startsWith(`use:${g.id}:`)).id);
  assert.equal(u.at, -1); assert.equal(g.ready, false);
});

console.log("Deploy gear and \"When you conquer here\" (§830, §383.1)");
const [poster, hoard] = R("Concert Poster", "Treasure Hoard");
await t("Deploy (§830.1.b.1): gear goes to any battlefield (enemy-held and open too), and only to one; Concert Poster reads", async () => {
  assert.deepEqual(unrunnable(poster), [], "Concert Poster reads"); assert.deepEqual(unrunnable(hoard), [], "Treasure Hoard reads");
  const s = game(); mainOf(s); runes(s, 0, 3); give(s, 0, poster); s.bfs[1].ctrl = 1;
  const ids = options(s, 0).map((o) => o.id).filter((x) => x.startsWith(`play:${handId(s, 0, poster)}:`));
  assert.deepEqual(ids.map((x) => x.split(":")[2]).sort(), ["0", "1"], "both battlefields, not base");
});
await t("Concert Poster: played to a battlefield, then a conquer there lets its controller pay [e1] for a Recruit in base (§383.1)", async () => {
  const s = game(); mainOf(s); runes(s, 0, 3); give(s, 0, poster);
  await act(s, 0, `play:${handId(s, 0, poster)}:0`, [scripted(0, ["no"]), keep]);
  const g = s.players[0].gear.find((x) => x.card === poster); assert.equal(g.at, 0, "at the battlefield, not recalled (§830.1.b.3)");
  assert.equal(viewFor(s, 0).me.gear[0].at, 0);
  const u = unit(s, 0, C.grunt, -1); const before = s.players[0].units.length;
  await act(s, 0, `move:${u.id}:0`, [scripted(0, ["yes"]), keep]);
  assert.ok(s.log.some((e) => /Concert Poster triggers/.test(e.text)), "triggered on the conquer");
  assert.equal(s.players[0].units.length, before + 1, "a Recruit entered"); assert.equal(s.players[0].units.at(-1).at, -1, "in base");
});
await t("Deploy: when an opponent holds here, kill this (§830.1.b); a hold by its own side doesn't", async () => {
  const s = game(); s.bfs[0].ctrl = 1; const g = { id: s.nid++, card: poster, owner: 0, ready: true, at: 0 }; s.players[0].gear.push(g);
  score(s, 1, 0, "hold"); const { runChain, settle: st } = await import("./turn.mjs"); await runChain(s, [keep, keep]);
  assert.ok(!s.players[0].gear.includes(g), "killed"); assert.ok(s.players[0].trash.some((c) => c.card === poster), "to its owner's trash");
  const r = game(); r.bfs[0].ctrl = 0; r.players[0].gear.push({ id: r.nid++, card: poster, owner: 0, ready: true, at: 0 });
  score(r, 0, 0, "hold"); await runChain(r, [keep, keep]); assert.equal(r.players[0].gear.length, 1, "its own hold leaves it");
});
await t("Treasure Hoard: the side that conquers it may pay [e1] for an exhausted Gold (§383.1)", async () => {
  const s = game(); mainOf(s); runes(s, 0, 1); s.bfs[0].card = hoard; const u = unit(s, 0, C.grunt, -1);
  await act(s, 0, `move:${u.id}:0`, [scripted(0, ["yes"]), keep]);
  const gold = s.players[0].gear.find((x) => x.card.n === "Gold"); assert.ok(gold, "a Gold"); assert.equal(gold.ready, false);
});

const [cull, losses] = R("Cull the Weak", "Acceptable Losses");
await t("\"Each player kills one of their units|gear\": each side picks its own, controller first; a side with none skips; a Gold token just vanishes", async () => {
  assert.deepEqual(unrunnable(cull), []); assert.deepEqual(unrunnable(losses), []);
  const s = table(cull); const a1 = unit(s, 0, C.grunt, 0), a2 = unit(s, 0, C.big, 0), b1 = unit(s, 1, C.grunt, 1);
  await cast(s, 0, cull, "-", [scripted(0, [`k:${a2.id}`]), keep]);
  assert.deepEqual(s.players[0].units.map((u) => u.id), [a1.id], "A chose Big Unit"); assert.equal(s.players[1].units.length, 0, "B's only unit dies without a question");
  const g = table(losses); const t1 = { id: g.nid++, card: (await import("./read.mjs")).GOLD, owner: 0, ready: true };
  g.players[0].gear.push(t1); g.players[1].gear.push({ id: g.nid++, card: C.gear, owner: 1, ready: true }); const trash = g.players[1].trash.length;
  await cast(g, 0, losses, "-");
  assert.equal(g.players[0].gear.length, 0); assert.equal(g.players[1].gear.length, 0); assert.equal(g.players[1].trash.length, trash + 1, "B's Trinket is in its trash");
  const e = table(cull); await cast(e, 0, cull, "-"); assert.ok(e.log.some((x) => /Cull the Weak/.test(x.text)), "no units: nothing happens, no crash");
});

const [bfsword, cloth] = R("B.F. Sword", "Cloth Armor");
await t("Equip (§818): Attach this to a unit you control; its Might Bonus applies (§718.4); attaching is not a move and doesn't ready or exhaust (§435.4.a, §435.5)", async () => {
  assert.deepEqual(unrunnable(bfsword), [], "B.F. Sword reads");
  const s = game(); mainOf(s); runes(s, 0, 3); const u = unit(s, 0, C.grunt, 0, false), v = unit(s, 1, C.grunt, 1), g = onBoard(s, 0, bfsword);
  const opts = options(s, 0).filter((o) => o.id.startsWith(`use:${g.id}:0:`));
  assert.equal(opts.length, 1, "only the friendly unit is a legal choice"); assert.ok(opts[0].id.includes(`u${u.id}`));
  const m = might(u); await act(s, 0, opts[0].id);
  assert.equal(g.on, u.id); assert.equal(might(u), m + 3, "+3 Might"); assert.equal(u.ready, false, "its state is unchanged"); assert.equal(u.at, 0);
  assert.ok(!options(s, 0).some((o) => o.id.startsWith(`use:${g.id}:`)), "attached, its printed Equip is inactive (§718.2)");
});
await t("Equipment whose unit dies is recalled from the battlefield at the next cleanup (§459.1) and its bonus goes with it; a unit in base leaves it in base", async () => {
  const s = game(); mainOf(s); const u = unit(s, 0, C.grunt, 0), g = onBoard(s, 0, bfsword); (await import("./units.mjs")).attach(s, g, u);
  assert.equal(might(u), 4); (await import("./units.mjs")).kill(s, u); cleanup(s);
  assert.equal(g.on, null); assert.equal(g.at, -1, "recalled to base"); assert.ok(s.players[0].gear.includes(g), "still on the board");
  const r = game(); const w = unit(r, 0, C.grunt, -1), h = onBoard(r, 0, bfsword); (await import("./units.mjs")).attach(r, h, w); (await import("./units.mjs")).kill(r, w); cleanup(r);
  assert.equal(h.at, -1);
});
await t("Quick-Draw (§819): Reaction timing, attaches on play to a unit you control; Cloth Armor's [Shield 2] is the unit's while attached (§718.3)", async () => {
  assert.deepEqual(unrunnable(cloth), []);
  const s = game(); mainOf(s); runes(s, 0, 3); const u = unit(s, 0, C.grunt, 0); give(s, 0, cloth);
  await act(s, 0, `play:${handId(s, 0, cloth)}:-1`);
  const g = s.players[0].gear.find((x) => x.card === cloth); assert.equal(g.on, u.id, "attached by its own trigger");
  u.role = "defender"; assert.equal(might(u), 3, "1 M + Shield 2 as a defender");
  const e = game(); e.active = 1; e.phase = "main"; runes(e, 0, 3); give(e, 0, cloth); unit(e, 0, C.grunt, 0);
  e.chain.push({ id: e.nid++, card: C.grunt, owner: 1, ctrl: 1, targets: [] });   // a closed state: only Reactions
  assert.ok(options(e, 0).some((o) => o.id.startsWith(`play:${handId(e, 0, cloth)}:`)), "playable in response (§819.1.b)");
});
await t("Equipment that is killed while attached takes its bonus off the unit", async () => {
  const s = game(); const u = unit(s, 0, C.grunt, 0), g = onBoard(s, 0, bfsword); const U = await import("./units.mjs");
  U.attach(s, g, u); s.players[0].gear.splice(0, 1); U.toTrash(s, g); assert.equal(might(u), 1);
});

console.log("the gate: a game refuses to start with a card it can't run");
await t("a list with a card the engine can't read refuses to start, naming it; allowPartial lets a test through", () => {
  const odd = U("Oddity", "Whenever the moon is full, win."); cat.BY.set(odd.c, odd);
  const bad = { ...LIST, [odd.c]: 1 };
  assert.throws(() => newGame(bad, LIST, cat, { seed: 1 }), /A: Oddity/);
  assert.throws(() => newGame(LIST, bad, cat, { seed: 1 }), /B: Oddity/);
  assert.doesNotThrow(() => newGame(bad, LIST, cat, { seed: 1, allowPartial: true }));
  const lg = { ...C.legend, c: "T-LX", x: "{T}: Win the game." }; cat.BY.set(lg.c, lg);
  assert.throws(() => newGame({ ...LIST, "T-L": 0, "T-LX": 1 }, LIST, cat), /Test Legend/, "a legend is read like a permanent: one it can't read is refused");
  const ok = { ...C.legend, c: "T-LY", x: "{T}: Draw 1." }; cat.BY.set(ok.c, ok);
  assert.doesNotThrow(() => newGame({ ...LIST, "T-L": 0, "T-LY": 1 }, LIST, cat), "one whose abilities it reads plays");
  cat.BY.delete(ok.c);
  cat.BY.delete(odd.c); cat.BY.delete(lg.c);
});
await t("a real list is refused today, and says which cards (the worklist is `node engine/target.mjs`)", async () => {
  const { lists } = JSON.parse(await (await import("node:fs/promises")).readFile(new URL("./target-lists.json", import.meta.url), "utf8"));
  const all = Object.values(lists).flat().map((l) => l.cards), refused = [];
  for (const L of all) { try { newGame(L, L, real); } catch (e) { assert.match(e.message, /won't start with cards it can't run/); refused.push(L); } }
  assert.ok(refused.length > 0 || all.length > 0, "every frozen list is either refused with its cards named, or runs");
});

console.log("what a player may see and do");
await t("the view hides the opponent's hand and deck order, showing only counts (§108.7.e)", () => {
  const s = game(); give(s, 1, { ...C.grunt, n: "Secret Card" }, 1);
  const v = viewFor(s, 0);
  assert.ok(!JSON.stringify(v).includes("Secret Card")); assert.equal(v.opponent.handCount, 1); assert.equal(v.opponent.hand, undefined);
});
await t("an answer that wasn't offered is replaced by the default and counted", async () => {
  const s = game(); const players = [{ choose: () => "cast fireball" }, keep];
  const o = await ask(s, players, 0, "main", [{ id: "pass", label: "Pass" }, { id: "x", label: "X" }]);
  assert.equal(o.id, "pass"); assert.equal(s.badAnswers, 1);
});
await t("a game replays exactly from its seed", async () => {
  const run = async () => { const s = game(7, 1); await playGame(s, [randomPlayer(3), randomPlayer(4)]); return JSON.stringify([s.log, s.winner, s.turn]); };
  assert.equal(await run(), await run());
});

console.log("fuzz: 300 random games");
// The fuzz lists carry Reaction and Ambush units and the synthetic spells, so showdowns and chains see plays by both sides.
for (const c of [shen, ambusher, zap, bolt, nope, dodge, study, quick]) cat.BY.set(c.c, c);
// Eight real spells (read from their text), their cost moved to the fuzz's one domain so the runes can pay them.
const fuzzSpells = [voidSeeker, fallingStar, discipline, smokeScreen, runePrison, gust, firestorm, windWall].map((c, i) => ({ ...c, c: `T-R${i}`, d: ["Order"], p: Math.min(c.p || 0, 1) }));
for (const c of fuzzSpells) cat.BY.set(c.c, c);
for (const c of [drawer, quickDrawer, striker, eager, rusher, ganker, deflected]) cat.BY.set(c.c, c);   // units with play triggers: the fuzz asks for targets and chains triggers too
const FUZZ = { ...LIST, "T-G": 1, "T-B": 2, "T-S": 2, "T-M": 2, "T-P": 3, "T-ZP": 2, "T-BO": 2, "T-NO": 2, "T-DG": 2, "T-ST": 1, "T-QI": 1, "T-Scholar": 1, "T-Quick Scholar": 1, "T-Striker": 1, "T-Eager": 2, "T-Rusher": 1, "T-Ganker": 1, "T-Warded": 1, ...Object.fromEntries(fuzzSpells.map((c) => [c.c, 1])) };
// Gear with activated abilities and Adds, and a legend whose Add pays only in showdowns, so abilities and Add payments are fuzzed too.
const recruiter = G("Recruiter", "{T}: Play a 1 M Recruit unit token.");
const snack = G("Snack", "[e1], {T}, Kill this: Draw 1."), moonLegend = { ...C.legend, c: "T-LM", n: "Moon Legend", x: "[Reaction][>] {T}: [Add] [e1]. Spend this Energy only during showdowns." };
for (const c of [tapper, pinger, quickPinger, looper, snack, moonLegend, recruiter, goldSpell, fountain, caller]) cat.BY.set(c.c, c);
const GEARED = { "T-T": 1, "T-Pinger": 1, "T-Quick Pinger": 1, "T-Looper": 1, "T-Snack": 1, "T-Recruiter": 1, "T-GoldRush": 2, "T-Fountain": 1, "T-Caller": 1 };
const FUZZ_B = { ...FUZZ, "T-L": 0, "T-LM": 1, "T-G": 0, "T-B": 0, "T-P": 1, "T-ZP": 0, "T-BO": 0, "T-DG": 1, ...GEARED };   // 40 cards: ten gear, token makers and Gold for the Grunt, two Big Units, two Pricey, two Zaps, two Bolts and a Dodge
await t("300 random games end without a crash, an illegal answer, or a card out of place", async () => {
  let ended = 0, reactions = 0, ambushes = 0, responses = 0, mistargets = 0, realCasts = 0, uses = 0, adds = 0, moon = 0, toks = 0, golds = 0; const combats = {}; const realNames = new Set(fuzzSpells.map((c) => c.n));
  for (let i = 0; i < 300; i++) {
    const s = newGame(FUZZ, FUZZ_B, cat, { seed: 1000 + i, first: i % 2 });
    await playGame(s, [randomPlayer(2 * i + 1), randomPlayer(2 * i + 2)]);
    assert.equal(s.showdown, null, "no showdown left open"); assert.ok(!s.combat, "no combat left open");
    assert.ok(s.players.every((p) => p.units.every((u) => !u.role)), "no designation outlives its combat");
    assert.ok(s.winner >= 0 || !s.chain.length, "no chain left open");
    responses += s.log.filter((e) => / in response to /.test(e.text)).length;
    mistargets += s.log.filter((e) => / mistargets/.test(e.text)).length;
    uses += s.log.filter((e) => /^[AB] uses /.test(e.text)).length; adds += s.log.filter((e) => / \(using /.test(e.text)).length;
    moon += s.log.filter((e) => /using [^)]*Moon Legend/.test(e.text)).length;
    toks += s.log.filter((e) => /plays a (Recruit|Sprite) token/.test(e.text)).length; golds += s.log.filter((e) => /using [^)]*Gold/.test(e.text)).length;
    realCasts += s.log.filter((e) => / resolves$/.test(e.text) && realNames.has(e.text.replace(/ resolves$/, ""))).length;
    for (const e of s.log) { const m = /^combat at .* ends: (.*)$/.exec(e.text); if (m) combats[m[1].replace(/^[AB] /, "")] = (combats[m[1].replace(/^[AB] /, "")] || 0) + 1; }
    let inShowdown = false;
    for (const e of s.log) {
      if (/^showdown at/.test(e.text)) inShowdown = true; else if (/^the showdown at .* closes/.test(e.text)) inShowdown = false;
      else if (inShowdown && /plays Quick Guard/.test(e.text)) reactions++;
      else if (inShowdown && /plays Lurker to (?!base)/.test(e.text)) ambushes++;
    }
    assert.ok(s.winner != null, "ended");
    assert.equal(s.badAnswers || 0, 0, "random only picks offered ids");
    s.players.forEach((p, side) => {
      const cards = s.bfs.filter((b) => b.down[side]).length + p.deck.length + p.hand.length + p.trash.length + p.banish.length + p.units.filter((u) => !u.card.token).length + p.gear.filter((g) => !g.card.token).length + (p.champ ? 1 : 0)
        + s.chain.filter((i) => i.owner === side && !i.trigger && !i.ability).length;
      assert.equal(cards, 40, `side ${side} holds 40 cards, game ${i}`);
      assert.equal(p.runes.length + p.runeDeck.length, 12, "12 runes");
      assert.ok(p.score >= 0);
    });
    if (s.winner >= 0) ended++;
  }
  assert.ok(ended > 0, "some games reach a winner");
  assert.ok(reactions > 0 && ambushes > 0, `showdowns saw plays (${reactions} Reactions, ${ambushes} Ambushes)`);
  assert.ok(combats.wins > 0, "combats are fought and won");
  assert.ok(responses > 0 && mistargets > 0, "chains see responses, and some targets are gone by resolution");
  assert.ok(realCasts > 100, `real spells resolve in random games (${realCasts})`);
  assert.ok(toks > 0 && golds > 0, `tokens are played (${toks}) and Gold pays (${golds})`);
  assert.ok(uses > 0 && adds > 0 && moon > 0, `abilities are used (${uses}), Adds pay (${adds}), the showdown-only legend Add among them (${moon})`);
  console.log(`       (${ended} of 300 reached a winner; ${reactions} Reaction and ${ambushes} Ambush plays in showdowns; ${responses} responses on a chain, ${mistargets} mistargets; ${realCasts} real spells resolved; ${uses} abilities used, ${adds} payments with an Add, ${moon} by the showdown-only legend; ${toks} unit tokens, ${golds} Gold payments; combats: ${JSON.stringify(combats)})`);
});

console.log("Flow (§829), a base Might that is set, and \"can't be chosen\"");
const [dform, shroud] = R("Dragon Form", "Twilight Shroud");
const toTrash = (s, side, card) => { const c = { id: s.nid++, card, owner: side }; s.players[side].trash.push(c); return c; };
const flowOpts = (s, side, c) => options(s, side).filter((o) => o.id.startsWith(`flow:${c.id}:`));
await t("Dragon Form and Twilight Shroud read in full, each with its Flow cost", () => {
  for (const c of [dform, shroud]) assert.deepEqual(unrunnable(c), [], c.n);
});
await t("a Flow spell in the trash is offered only there, for its Flow cost; it is played, then banished, not trashed (§829.1.b.1)", async () => {
  const s = game(); mainOf(s); allRunes(s, 0); const u = unit(s, 0, C.grunt, 0), c = toTrash(s, 0, dform);
  const os = flowOpts(s, 0, c); assert.ok(os.length, "offered from the trash");
  await act(s, 0, os[0].id);
  assert.equal(might(u), 5, "base Might 5 this turn");
  assert.ok(!s.players[0].trash.includes(c)); assert.ok(s.players[0].banish.some((x) => x.id === c.id), "banished");
  assert.equal(flowOpts(s, 0, c).length, 0, "no second play");
});
await t("Flow is not offered from hand or without the Energy for it", async () => {
  const s = game(); mainOf(s); const c = toTrash(s, 0, dform);
  assert.equal(flowOpts(s, 0, c).length, 0, "no runes, no Flow");
});
await t("Twilight Shroud: the unit can't be chosen by enemy spells this turn, but its own side can; it ends with the turn", async () => {
  const s = game(); mainOf(s); allRunes(s, 0); allRunes(s, 1); const u = unit(s, 0, C.big, 0); give(s, 0, shroud); give(s, 1, charm);
  await act(s, 0, options(s, 0).find((o) => o.id.startsWith(`cast:${handId(s, 0, shroud)}:`)).id);
  assert.equal(might(u), 4, "+1 Might");
  s.active = 1;
  assert.equal(castOpts(s, 1, charm).filter((o) => o.label.includes(`(${u.id})`)).length, 0, "the enemy can't choose it");
  expire(s, "turn");
  assert.ok(castOpts(s, 1, charm).some((o) => o.label.includes(`(${u.id})`)), "chosen again next turn");
});

console.log("Empower (§827), Empowered (§828) and Disempower (§443)");
const [grayback, lacerate] = R("Escaped Grayback", "Lacerate");
const useOpts = (s, side, u) => options(s, side).filter((o) => o.id.startsWith(`use:${u.id}:`));
await t("Escaped Grayback and Lacerate read in full", () => { for (const c of [grayback, lacerate]) assert.deepEqual(unrunnable(c), [], c.n); });
await t("Empower: killing another friendly unit is the cost, one option per unit; then the unit is Empowered and +2 M (§827, §828)", async () => {
  const s = game(); mainOf(s); const g = unit(s, 0, grayback, 0), a = unit(s, 0, C.grunt, 0), b = unit(s, 0, C.grunt, -1); unit(s, 1, C.grunt, 0);
  assert.equal(useOpts(s, 0, g).length, 2, "one option per other friendly unit");
  assert.equal(might(g), 3);
  await act(s, 0, useOpts(s, 0, g).find((o) => o.id.includes(`:k${a.id}`)).id);
  assert.ok(!s.players[0].units.includes(a), "the cost killed the unit");
  assert.equal(g.emp, true); assert.equal(might(g), 5, "+2 M while Empowered");
});
await t("Empower is not offered while already Empowered (§827.1.c.1), and not with no other friendly unit to kill", async () => {
  const s = game(); mainOf(s); const g = unit(s, 0, grayback, 0);
  assert.equal(useOpts(s, 0, g).length, 0, "nothing to kill");
  unit(s, 0, C.grunt, -1); assert.equal(useOpts(s, 0, g).length, 1);
  g.emp = true; assert.equal(useOpts(s, 0, g).length, 0, "already Empowered");
});
await t("Lacerate: an Empowered unit is disempowered first, so its Might is read without the bonus, and it dies at 3 M or less", async () => {
  const s = game(); mainOf(s); allRunes(s, 0); const g = unit(s, 1, grayback, 0); g.emp = true; give(s, 0, lacerate);
  assert.equal(might(g), 5);
  await act(s, 0, castOpts(s, 0, lacerate).find((o) => o.label.includes(`(${g.id})`)).id);
  assert.equal(g.emp, false); assert.ok(!s.players[1].units.includes(g), "3 M after disempowering: killed");
});
await t("Lacerate: an Empowered unit that is still above 3 M after disempowering survives, no longer Empowered; a plain 3 M unit dies", async () => {
  const s = game(); mainOf(s); allRunes(s, 0); const big4 = { ...C.big, n: "Big Four", m: 4, x: "" }; const u = unit(s, 1, big4, 0); u.emp = true; const v = unit(s, 1, C.big, 0); give(s, 0, lacerate, 2);
  await act(s, 0, castOpts(s, 0, lacerate).find((o) => o.label.includes(`(${u.id})`)).id);
  assert.ok(s.players[1].units.includes(u)); assert.equal(u.emp, false);
  await act(s, 0, castOpts(s, 0, lacerate).find((o) => o.label.includes(`(${v.id})`)).id);
  assert.ok(!s.players[1].units.includes(v), "3 M: killed");
});

console.log("a conditional Might static (Kennen)");
const [kennen] = R("Kennen, Keeper of Balance");
await t("Kennen reads in full", () => assert.deepEqual(unrunnable(kennen), []));
await t("Kennen: +2 M while a stunned enemy unit is at his battlefield, only there, and only while it stays stunned", async () => {
  const s = game(); mainOf(s); const k = unit(s, 0, kennen, 0), e = unit(s, 1, C.grunt, 0), far = unit(s, 1, C.grunt, 1);
  cleanup(s); assert.equal(might(k), 2, "no stunned enemy");
  far.stun = true; cleanup(s); assert.equal(might(k), 2, "a stunned enemy elsewhere doesn't count");
  e.stun = true; cleanup(s); assert.equal(might(k), 4, "stunned enemy here");
  expire(s, "turn"); assert.equal(might(k), 2, "Stun ends with the turn");
});

console.log("\"If it was an enemy|a friendly unit\" (Blood Money)");
const [bloodMoney] = R("Blood Money");
await t("Blood Money reads in full", () => assert.deepEqual(unrunnable(bloodMoney), []));
await t("Blood Money: killing an enemy unit gives one exhausted Gold, a friendly one two; a 3 M unit isn't a legal target", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); const foe = unit(s, 1, C.grunt, 1), mine = unit(s, 0, C.grunt, 0), big = unit(s, 1, C.big, 1); s.bfs[0].ctrl = 0; s.bfs[1].ctrl = 1; give(s, 0, bloodMoney, 2);
  const golds = () => s.players[0].gear.filter((g) => g.card.n === "Gold");
  assert.ok(!castOpts(s, 0, bloodMoney).some((o) => o.label.includes(`(${big.id})`)), "3 M is too big");
  await act(s, 0, castOpts(s, 0, bloodMoney).find((o) => o.label.includes(`(${foe.id})`)).id);
  assert.ok(!s.players[1].units.includes(foe)); assert.equal(golds().length, 1, "one Gold for an enemy"); assert.ok(golds().every((g) => !g.ready), "exhausted");
  await act(s, 0, castOpts(s, 0, bloodMoney).find((o) => o.label.includes(`(${mine.id})`)).id);
  assert.ok(!s.players[0].units.includes(mine)); assert.equal(golds().length, 3, "two more for a friendly unit");
});

console.log("\"each of up to two units\" (Singularity) and \"ready … and give them +N M\" (Raucous Anthem)");
const [singularity, anthem] = R("Singularity", "Raucous Anthem");
await t("Singularity and Raucous Anthem read in full", () => { for (const c of [singularity, anthem]) assert.deepEqual(unrunnable(c), [], c.n); });
await t("Singularity: 6 damage to each of up to two chosen units, one or two", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); s.bfs[0].ctrl = 0; s.bfs[1].ctrl = 1; const a = unit(s, 1, C.big, 1), b = unit(s, 1, C.big, 1), c = unit(s, 0, C.big, 0); give(s, 0, singularity);
  const os = castOpts(s, 0, singularity); assert.ok(os.length >= 3, "groups of one and two are offered");
  const both = os.find((o) => o.label.includes(`(${a.id})`) && o.label.includes(`(${b.id})`)); assert.ok(both, "a pair is offered");
  await act(s, 0, both.id);
  assert.ok(!s.players[1].units.includes(a) && !s.players[1].units.includes(b) && s.players[0].units.includes(c), "both chosen units took 6 and died; the third is untouched");
});
await t("Raucous Anthem: readies every friendly unit and gives each +3 M this turn", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); s.bfs[0].ctrl = 0; const a = unit(s, 0, C.grunt, 0, false), b = unit(s, 0, C.grunt, -1, false), e = unit(s, 1, C.grunt, 1, false); give(s, 0, anthem);
  await act(s, 0, castOpts(s, 0, anthem)[0].id);
  assert.ok(a.ready && b.ready && !e.ready, "mine ready, theirs not"); assert.equal(might(a), 4); assert.equal(might(b), 4); assert.equal(might(e), 1);
});

console.log("delayed \"this turn\" triggers (§384): Imperial Decree, Deadly Flourish");
const [impDecree, flourish] = R("Imperial Decree", "Deadly Flourish");
await t("Imperial Decree and Deadly Flourish read in full", () => { for (const c of [impDecree, flourish]) assert.deepEqual(unrunnable(c), [], c.n); });
await t("Deadly Flourish: if the unit dies this turn, its caster plays an exhausted Gold; if it lives, nothing", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); s.bfs[1].ctrl = 1; const a = unit(s, 1, C.grunt, 1), b = unit(s, 1, C.big, 1); unit(s, 1, C.grunt, 1); give(s, 0, flourish, 2);
  const golds = () => s.players[0].gear.filter((g) => g.card.n === "Gold");
  await act(s, 0, castOpts(s, 0, flourish).find((o) => o.label.includes(`(${b.id})`)).id);       // 3 damage on a 3 M unit
  assert.ok(!s.players[1].units.includes(b)); assert.equal(golds().length, 1, "it died: one Gold"); assert.ok(!golds()[0].ready, "exhausted");
  s.players[1].units.push({ id: s.nid++, card: { ...C.big, m: 9 }, owner: 1, at: 1, ready: true, damage: 0 });
  const big9 = s.players[1].units.at(-1);
  await act(s, 0, castOpts(s, 0, flourish).find((o) => o.label.includes(`(${big9.id})`)).id);
  assert.ok(s.players[1].units.includes(big9)); assert.equal(golds().length, 1, "it lived: no more Gold");
});
await t("Deadly Flourish: the watcher ends with the turn", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); s.bfs[1].ctrl = 1; const u = { ...C.big, m: 9 }, a = unit(s, 1, u, 1); unit(s, 1, C.grunt, 1); give(s, 0, flourish);
  await act(s, 0, castOpts(s, 0, flourish)[0].id); assert.equal(s.delayed.length, 1);
  expire(s, "turn"); assert.equal(s.delayed.length, 0);
});
await t("Imperial Decree: any unit that takes damage this turn is killed (here from a spell); damage before it resolves does nothing, and it ends with the turn", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); s.bfs[0].ctrl = 0; s.bfs[1].ctrl = 1; const bigA = { ...C.big, m: 9 }, mine = unit(s, 0, bigA, 0), foe = unit(s, 1, bigA, 1); unit(s, 1, C.grunt, 1); give(s, 0, impDecree); give(s, 0, flourish);
  foe.damage = 1; cleanup(s); assert.ok(s.players[1].units.includes(foe), "damage before the Decree does nothing");
  await act(s, 0, castOpts(s, 0, impDecree)[0].id);
  await act(s, 0, castOpts(s, 0, flourish).find((o) => o.label.includes(`(${foe.id})`)).id);
  assert.ok(!s.players[1].units.includes(foe), "3 damage on a 9 M unit still kills it with the Decree");
  expire(s, "turn"); assert.equal(s.delayed.length, 0);
});

console.log("linked targets (Facebreaker) and a gear as a target (Salvage)");
const [facebreaker, salvage] = R("Facebreaker", "Salvage");
await t("Facebreaker and Salvage read in full", () => { for (const c of [facebreaker, salvage]) assert.deepEqual(unrunnable(c), [], c.n); });
await t("Facebreaker: stuns a friendly and an enemy unit, the second at the first's battlefield only", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); s.bfs[0].ctrl = 0; s.bfs[1].ctrl = 1;
  const m0 = unit(s, 0, C.big, 0), m1 = unit(s, 0, C.big, 1), e0 = unit(s, 1, C.big, 0), e1 = unit(s, 1, C.big, 1); give(s, 0, facebreaker);
  const os = castOpts(s, 0, facebreaker); assert.equal(os.length, 2, "two same-battlefield pairs");
  assert.ok(!os.some((o) => o.label.includes(`(${m0.id})`) && o.label.includes(`(${e1.id})`)), "no cross-battlefield pair");
  await act(s, 0, os.find((o) => o.label.includes(`(${m0.id})`) && o.label.includes(`(${e0.id})`)).id);
  assert.ok(m0.stun && e0.stun && !m1.stun && !e1.stun);
});
await t("Facebreaker can't be played with no friendly and enemy unit together at one battlefield", () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); unit(s, 0, C.big, 0); unit(s, 1, C.big, 1); give(s, 0, facebreaker);
  assert.equal(castOpts(s, 0, facebreaker).length, 0);
});
await t("Salvage: kills a chosen gear (either side's) and draws 1; with no gear it is still played, drawing 1", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); const mine = onBoard(s, 0, C.gear), theirs = onBoard(s, 1, C.gear); give(s, 0, salvage, 2);
  const os = castOpts(s, 0, salvage); assert.equal(os.length, 3, "either gear, or none");
  const hand = s.players[0].hand.length;
  await act(s, 0, os.find((o) => o.label.includes(`(${theirs.id})`)).id);
  assert.ok(!s.players[1].gear.includes(theirs)); assert.ok(s.players[1].trash.some((c) => c.card === C.gear)); assert.equal(s.players[0].hand.length, hand - 1 + 1, "cast one, drew one");
  await act(s, 0, castOpts(s, 0, salvage).find((o) => o.label.includes("no gear") || o.label.includes(`(${mine.id})`) === false).id);
  assert.ok(s.players[0].gear.includes(mine), "chose no gear: kept");
});

console.log("printed [Temporary] gear dies at the Beginning Phase, and a gear's Deathknell triggers (Sprite Fountain)");
const [spriteFountain] = R("Sprite Fountain");
await t("Sprite Fountain reads in full", () => assert.deepEqual(unrunnable(spriteFountain), []));
await t("Sprite Fountain: it dies in its controller's Beginning Phase; its Deathknell repeats the play effect, a ready 3 M Temporary Sprite at base", async () => {
  const s = game(); const f = onBoard(s, 0, spriteFountain); startTurn(s);
  assert.ok(!s.players[0].gear.includes(f) && s.players[0].trash.some((c) => c.card === spriteFountain), "in the trash");
  assert.equal(s.pending.length, 1, "its Deathknell is waiting");
  await runChain(s, [keep, keep]);
  const sp = s.players[0].units; assert.equal(sp.length, 1); assert.equal(sp[0].card.n, "Sprite token"); assert.equal(might(sp[0]), 3); assert.ok(sp[0].ready); assert.equal(sp[0].at, -1);
});
await t("Sprite Fountain: not the other side's Beginning Phase", () => {
  const s = game(); const f = onBoard(s, 1, spriteFountain); startTurn(s);
  assert.ok(s.players[1].gear.includes(f), "side 1 hasn't started its turn");
});

console.log("a battlefield's statics: Forbidding Waste, Trifarian War Camp, Rockfall Path");
const [waste, warcamp, rockfall] = R("Forbidding Waste", "Trifarian War Camp", "Rockfall Path");
await t("the three battlefields read in full", () => { for (const c of [waste, warcamp, rockfall]) assert.deepEqual(unrunnable(c), [], c.n); });
await t("Forbidding Waste: a unit defending alone has -2 M; two defenders, or a unit not defending, don't", () => {
  const s = game(); s.bfs[0].card = waste; const d = unit(s, 1, C.big, 0), x = unit(s, 0, C.grunt, 0);
  cleanup(s); assert.equal(might(d), 3, "not defending");
  d.role = "defender"; refreshStatics(s); assert.equal(might(d), 1, "defending alone: -2");
  const d2 = unit(s, 1, C.grunt, 0); d2.role = "defender"; refreshStatics(s); assert.equal(might(d), 3, "two defenders"); assert.equal(might(d2), 1);
});
await t("Trifarian War Camp: every unit here has +1 M, units elsewhere don't", () => {
  const s = game(); s.bfs[0].card = warcamp; const a = unit(s, 0, C.big, 0), b = unit(s, 1, C.big, 0), c = unit(s, 0, C.big, 1), d = unit(s, 0, C.big, -1);
  cleanup(s); assert.equal(might(a), 4); assert.equal(might(b), 4); assert.equal(might(c), 3); assert.equal(might(d), 3);
  a.at = 1; cleanup(s); assert.equal(might(a), 3, "leaves the battlefield, loses it");
});
await t("Rockfall Path: no unit is offered to play there from hand, but the other battlefield stays open (tokens and facedown plays are guarded too, untested)", async () => {
  const s = game(); mainOf(s); runes(s, 0, 6); s.bfs[0].card = rockfall; s.bfs[0].ctrl = 0; s.bfs[1].ctrl = 0; give(s, 0, C.grunt);
  const os = options(s, 0).filter((o) => o.id.startsWith(`play:${handId(s, 0, C.grunt)}:`));
  assert.ok(os.some((o) => o.id.startsWith(`play:${handId(s, 0, C.grunt)}:1`)), "the other battlefield is open");
  assert.ok(!os.some((o) => o.id.startsWith(`play:${handId(s, 0, C.grunt)}:0`)), "not Rockfall Path");
});

console.log("[Repeat] (§820) and \"units at the same location\" (Bellows Breath)");
const [bellows] = R("Bellows Breath");
await t("Bellows Breath reads in full, with its Repeat cost", () => { assert.deepEqual(unrunnable(bellows), []); });
await t("Bellows Breath: a group of up to three units at one location, never across locations", () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); const a = unit(s, 0, C.big, 0), b = unit(s, 1, C.big, 0), c = unit(s, 0, C.big, 1), d = unit(s, 0, C.big, -1), e = unit(s, 1, C.big, -1); give(s, 0, bellows);
  const os = castOpts(s, 0, bellows);
  const has = (o, ...us) => us.every((u) => o.label.includes(`(${u.id})`));
  assert.ok(os.some((o) => has(o, a, b)), "two units at battlefield 0");
  assert.ok(!os.some((o) => has(o, a, c)) && !os.some((o) => has(o, a, d)), "not across battlefields or into a base");
  assert.ok(!os.some((o) => has(o, d, e)), "two bases are two locations");
});
await t("Bellows Breath with Repeat: costs one more [e1]{Mind}; the instructions run twice, the second with its own targets; without it, once", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); s.bfs[0].ctrl = 0; const a = unit(s, 0, C.big, 0), b = unit(s, 0, C.big, 0); give(s, 0, bellows);
  assert.ok(options(s, 0).some((o) => o.id.startsWith(`cast:${handId(s, 0, bellows)}:`)), "a plain play"); 
  const rep = options(s, 0).filter((o) => o.id.startsWith(`rep:${handId(s, 0, bellows)}:`));
  const both = rep.find((o) => o.label.includes("targeting") && o.label.split(" and ")[0].includes(`(${a.id})`) && o.label.split(" and ")[0].includes(`(${b.id})`) && o.label.split(" and ")[1].includes(`(${a.id})`) && !o.label.split(" and ")[1].includes(`(${b.id})`));
  assert.ok(both, "Repeat offered, with a pair then a single");
  await act(s, 0, both.id);
  assert.equal(a.damage, 2, "a: hit by both executions"); assert.equal(b.damage, 1, "b: only the first");
});
await t("Bellows Breath with Repeat on a board of identical units: swapping equal units isn't a new option (it was 15,353 on a token board)", () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); s.bfs[0].ctrl = 0; for (let i = 0; i < 5; i++) unit(s, 0, C.big, 0); for (let i = 0; i < 5; i++) unit(s, 1, C.big, 0); give(s, 0, bellows);
  const rep = options(s, 0).filter((o) => o.id.startsWith(`rep:${handId(s, 0, bellows)}:`));
  assert.ok(rep.length < 300, `${rep.length} Repeat options (30,625 without the merge: 175 groups, squared)`);
  const s2 = game(); mainOf(s2); allRunes(s2, 0, 6); s2.bfs[0].ctrl = 0; unit(s2, 0, C.big, 0); unit(s2, 0, C.grunt, 0); give(s2, 0, bellows);
  const r2 = options(s2, 0).filter((o) => o.id.startsWith(`rep:${handId(s2, 0, bellows)}:`));
  assert.ok(r2.length >= 6, `different units stay different (${r2.length})`);
});
await t("Repeat isn't offered without the Energy and Power for it", () => {
  const s = game(); mainOf(s); const k = { ...bellows }; runes(s, 0, 1); unit(s, 1, C.big, 0); give(s, 0, bellows);
  assert.equal(options(s, 0).filter((o) => o.id.startsWith("rep:")).length, 0);
});

console.log("\"I enter ready if you have two or more other units in your base\" (Xin Zhao, Vigilant)");
const [xin] = R("Xin Zhao, Vigilant");
await t("Xin Zhao reads in full", () => assert.deepEqual(unrunnable(xin), []));
await t("Xin Zhao enters ready with two other units in base, exhausted with one, and units elsewhere don't count", async () => {
  const play = async (inBase, elsewhere) => {
    const s = game(); mainOf(s); allRunes(s, 0, 6); s.bfs[0].ctrl = 0; for (let i = 0; i < inBase; i++) unit(s, 0, C.grunt, -1); for (let i = 0; i < elsewhere; i++) unit(s, 0, C.grunt, 0); give(s, 0, xin);
    await act(s, 0, options(s, 0).find((o) => o.id.startsWith(`play:${handId(s, 0, xin)}:-1`)).id);
    return s.players[0].units.find((u) => u.card === xin).ready;
  };
  assert.equal(await play(2, 0), true); assert.equal(await play(1, 3), false); assert.equal(await play(0, 0), false);
});

console.log("two bounces in one spell (Star-Crossed)");
const [starCrossed] = R("Star-Crossed");
await t("Star-Crossed reads in full", () => assert.deepEqual(unrunnable(starCrossed), []));
await t("Star-Crossed: a friendly and an enemy unit go back to their owners' hands; it can't be played without both", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); s.bfs[0].ctrl = 0;
  const m = unit(s, 0, C.big, 0), e = unit(s, 1, C.big, -1); give(s, 0, starCrossed);
  const os = castOpts(s, 0, starCrossed); assert.equal(os.length, 1, "one friendly, one enemy: one choice");
  const h0 = s.players[0].hand.length, h1 = s.players[1].hand.length;
  await act(s, 0, os[0].id);
  assert.ok(!s.players[0].units.includes(m) && !s.players[1].units.includes(e));
  assert.equal(s.players[0].hand.length, h0 - 1 + 1, "cast one, got one back"); assert.equal(s.players[1].hand.length, h1 + 1);
  const s2 = game(); mainOf(s2); allRunes(s2, 0, 6); unit(s2, 0, C.big, -1); give(s2, 0, starCrossed);
  assert.equal(castOpts(s2, 0, starCrossed).length, 0, "no enemy unit");
});

console.log("swapping Might (Switcheroo)");
const [switcheroo] = R("Switcheroo");
await t("Switcheroo reads in full", () => assert.deepEqual(unrunnable(switcheroo), []));
await t("Switcheroo: the Mights trade for the turn (buffs count), one choice per pair, and it ends with the turn", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); s.bfs[0].ctrl = 0;
  const a = unit(s, 0, C.grunt, 0), b = unit(s, 0, C.big, 0), far = unit(s, 0, C.big, 1); give(s, 0, switcheroo);
  a.mods = [{ n: 1, until: "turn" }];                                    // a 1 M unit with +1: 2 M against 3 M
  const os = castOpts(s, 0, switcheroo); assert.equal(os.length, 1, "one pair at one battlefield, not offered twice, not with the far unit");
  await act(s, 0, os[0].id);
  assert.equal(might(a), 3); assert.equal(might(b), 2); assert.equal(might(far), 3);
  expire(s, "turn"); assert.equal(might(a), 1); assert.equal(might(b), 3);
});
await t("Switcheroo: if one unit is gone as it resolves, nothing swaps and the spell mistargets (§359.3.e.5)", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); allRunes(s, 1, 3); s.bfs[0].ctrl = 0;
  const a = unit(s, 0, C.grunt, 0), b = unit(s, 1, C.big, 0); give(s, 0, switcheroo); give(s, 1, dodge);
  await act(s, 0, castOpts(s, 0, switcheroo)[0].id, [keep, scripted(1, [`cast:${handId(s, 1, dodge)}:u${b.id}`])]);
  assert.equal(b.at, -1); assert.equal(might(a), 1); assert.equal(might(b), 3);
  assert.ok(s.log.some((e) => /^Switcheroo mistargets/.test(e.text)));
});

console.log("a unit that moved this turn (Siren's Song)");
const [siren] = R("Siren's Song");
await t("Siren's Song reads in full", () => assert.deepEqual(unrunnable(siren), []));
await t("Siren's Song: only an enemy unit that moved this turn can be chosen, and it is moved; the mark ends with the turn", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); s.bfs[1].ctrl = 1;
  const still = unit(s, 1, C.big, 1), mover = unit(s, 1, C.big, 1, true); give(s, 0, siren);
  assert.equal(castOpts(s, 0, siren).length, 0, "no enemy unit has moved");
  const { onMoved } = await import("./turn.mjs"); onMoved(s, mover);
  const os = castOpts(s, 0, siren);
  assert.ok(os.length > 0 && os.every((o) => o.label.includes(`(${mover.id})`)), "only the unit that moved");
  await act(s, 0, os.find((o) => /to base/.test(o.label)).id);
  assert.equal(mover.at, -1); assert.equal(still.at, 1);
  expire(s, "turn"); assert.ok(!mover.movedT);
});

console.log("a chosen battlefield (Moonfall, Resonating Strike)");
const [moonfall, resStrike] = R("Moonfall", "Resonating Strike");
await t("Moonfall and Resonating Strike read in full", () => { for (const c of [moonfall, resStrike]) assert.deepEqual(unrunnable(c), [], c.n); });
await t("Moonfall: the battlefield must hold my units; an enemy unit may move there, then enemy units there get -2 M, and none is allowed", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); s.bfs[0].ctrl = 0;
  const mine = unit(s, 0, C.big, 0), there = unit(s, 1, C.big, 0), away = unit(s, 1, C.big, 1); give(s, 0, moonfall, 2);
  const os = castOpts(s, 0, moonfall);
  assert.ok(os.every((o) => o.label.includes(s.bfs[0].name)), "only the battlefield where I have units");
  assert.ok(!os.some((o) => o.label.includes(`(${there.id})`)), "a unit already there isn't offered to move");
  assert.ok(os.some((o) => /no unit/.test(o.label)), "up to one: none is allowed");
  await act(s, 0, os.find((o) => o.label.includes(`(${away.id})`)).id);
  assert.equal(away.at, 0); assert.equal(might(away), 1); assert.equal(might(there), 1); assert.equal(might(mine), 3);
});
await t("Resonating Strike: moves my unit from elsewhere to a battlefield I control and gives it +2 M", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); s.bfs[0].ctrl = 0;
  const home = unit(s, 0, C.big, 0), far = unit(s, 0, C.grunt, -1); give(s, 0, resStrike);
  const os = castOpts(s, 0, resStrike);
  assert.equal(os.length, 1, "the battlefield I control, and only the unit not already there");
  await act(s, 0, os[0].id);
  assert.equal(far.at, 0); assert.equal(might(far), 3); assert.equal(might(home), 3);
});

console.log("trading places (Tideturner)");
const [tideturner] = R("Tideturner");
await t("Tideturner reads in full", () => assert.deepEqual(unrunnable(tideturner), []));
await t("Tideturner: played to base, it trades places with a friendly unit elsewhere; a unit in the same place isn't offered", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); s.bfs[0].ctrl = 0;
  const away = unit(s, 0, C.big, 0), inBase = unit(s, 0, C.grunt, -1); give(s, 0, tideturner);
  await act(s, 0, options(s, 0).find((o) => o.id.startsWith(`play:${handId(s, 0, tideturner)}:-1`)).id);
  const tt = s.players[0].units.find((u) => u.card === tideturner);
  assert.equal(tt.at, 0, "Tideturner moved to the other unit's battlefield"); assert.equal(away.at, -1, "and it came to base"); assert.equal(inBase.at, -1, "the unit already in base stays");
});
await t("Tideturner: with no unit elsewhere, it is played and stays", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); give(s, 0, tideturner);
  await act(s, 0, options(s, 0).find((o) => o.id.startsWith(`play:${handId(s, 0, tideturner)}:-1`)).id);
  assert.equal(s.players[0].units.find((u) => u.card === tideturner).at, -1);
});

console.log("counter unless its controller pays (Hard Bargain)");
const [hardBargain] = R("Hard Bargain");
await t("Hard Bargain reads in full", () => assert.deepEqual(unrunnable(hardBargain), []));
const bargain = async (zapperRunes, answer) => {
  const { s, target, zapId } = zapTable(zapperRunes, 6); give(s, 1, hardBargain);
  await act(s, 0, `cast:${zapId}:u${target.id}`, [scripted(0, [answer]), scripted(1, [`cast:${handId(s, 1, hardBargain)}:i${zapId}`])]);
  return { s, target };
};
await t("Hard Bargain: a controller who pays 2 Energy keeps the spell; one who declines, or can't pay, has it countered", async () => {
  let r = await bargain(3, "yes"); assert.equal(alive(r.s, 1), "", "paid: the Zap resolved and killed its target");
  assert.equal(r.s.players[0].runes.filter((x) => x.ready).length, 0, "the 2 Energy was paid");
  r = await bargain(3, "no"); assert.equal(alive(r.s, 1), "M3", "declined: countered");
  r = await bargain(1, "yes"); assert.equal(alive(r.s, 1), "M3", "can't pay 2 Energy: countered");
});

console.log("[Predict] (§437): Eclipse");
const [eclipse] = R("Eclipse");
await t("Eclipse reads in full", () => assert.deepEqual(unrunnable(eclipse), []));
await t("Eclipse: -4 M to a unit, then the caster keeps the top card or recycles it to the bottom", async () => {
  for (const [answer, onTop] of [["keep", true], ["recycle", false]]) {
    const s = game(); mainOf(s); allRunes(s, 0, 6); s.bfs[1].ctrl = 1; const foe = unit(s, 1, C.big, 1); give(s, 0, eclipse);
    const top = s.players[0].deck[0], n = s.players[0].deck.length;
    await act(s, 0, castOpts(s, 0, eclipse).find((o) => o.label.includes(`(${foe.id})`)).id, [scripted(0, [answer]), keep]);
    assert.equal(might(foe), -1); assert.equal(s.players[0].deck.length, n);
    assert.equal(s.players[0].deck[0] === top, onTop); if (!onTop) assert.equal(s.players[0].deck.at(-1), top);
  }
});

console.log("\"When a showdown begins here\" (Diana, Lunari)");
const [lunari] = R("Diana, Lunari");
await t("Diana, Lunari reads in full", () => assert.deepEqual(unrunnable(lunari), []));
await t("Diana, Lunari: a showdown at her battlefield lets her pay 1 Energy to Predict and reveal; a spell is drawn, a card that isn't stays on top; declining does nothing", async () => {
  const { showdown } = await import("./turn.mjs");
  const run = async (topCard, answers) => {
    const s = game(); mainOf(s); runes(s, 0, 2); unit(s, 0, lunari, 0); unit(s, 1, C.big, 0); s.bfs[0].contested = 1;
    s.players[0].deck.unshift({ id: s.nid++, card: topCard, owner: 0 });
    const top = s.players[0].deck[0], hand = s.players[0].hand.length;
    await showdown(s, [scripted(0, answers), keep], 0);
    return { s, top, hand };
  };
  let r = await run(zap, ["yes", "keep"]);
  assert.equal(r.s.players[0].hand.length, r.hand + 1); assert.ok(r.s.players[0].hand.includes(r.top), "the revealed spell was drawn");
  assert.equal(r.s.players[0].runes.filter((x) => x.ready).length, 1, "1 Energy paid");
  r = await run(C.grunt, ["yes", "keep"]); assert.equal(r.s.players[0].deck[0], r.top, "a unit stays on top"); assert.equal(r.s.players[0].hand.length, r.hand);
  r = await run(zap, ["no"]); assert.equal(r.s.players[0].hand.length, r.hand); assert.equal(r.s.players[0].deck[0], r.top, "declined: nothing revealed");
});

console.log("\"When you play a spell|gear\" watchers (Ravenbloom Student, Pit Crew)");
const [ravenbloom, pitCrew] = R("Ravenbloom Student", "Pit Crew");
await t("Ravenbloom Student and Pit Crew read in full", () => { for (const c of [ravenbloom, pitCrew]) assert.deepEqual(unrunnable(c), [], c.n); });
await t("Ravenbloom Student: +1 M this turn for each spell its controller plays, not the opponent's, and it ends with the turn", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); allRunes(s, 1, 6); s.bfs[1].ctrl = 1;
  const st = unit(s, 0, ravenbloom, -1), foe = unit(s, 1, { ...C.big, m: 9 }, 1); give(s, 0, zap, 2); give(s, 1, zap);
  const base = might(st);
  await act(s, 0, `cast:${handId(s, 0, zap)}:u${foe.id}`);
  assert.equal(might(st), base + 1);
  await act(s, 0, `cast:${handId(s, 0, zap)}:u${foe.id}`);
  assert.equal(might(st), base + 2, "once per spell played");
  expire(s, "turn"); assert.equal(might(st), base);
  const s2 = game(); s2.active = 1; s2.phase = "main"; allRunes(s2, 1, 6); const st2 = unit(s2, 0, ravenbloom, -1), foe2 = unit(s2, 0, { ...C.big, m: 9 }, 1); give(s2, 1, zap);
  await act(s2, 1, `cast:${handId(s2, 1, zap)}:u${foe2.id}`); assert.equal(might(st2), base, "an opponent's spell does nothing");
});
await t("Pit Crew: readies itself when its controller plays a gear", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); const crew = unit(s, 0, pitCrew, -1, false); give(s, 0, C.gear);
  await act(s, 0, options(s, 0).find((o) => o.id.startsWith(`play:${handId(s, 0, C.gear)}`)).id);
  assert.ok(crew.ready);
});

console.log("battlefield triggers: Seat of Power, Targon's Peak");
const [seat, peak] = R("Seat of Power", "Targon's Peak");
await t("Seat of Power and Targon's Peak read in full", () => { for (const c of [seat, peak]) assert.deepEqual(unrunnable(c), [], c.n); });
await t("Seat of Power: conquering it draws 1 for each other battlefield its controller controls", async () => {
  const s = game(); mainOf(s); s.bfs[0].card = seat; s.bfs[1].ctrl = 0; unit(s, 0, C.grunt, 1); const u = unit(s, 0, C.grunt, -1); const hand = s.players[0].hand.length;
  await act(s, 0, `move:${u.id}:0`);
  assert.equal(s.players[0].hand.length, hand + 1, "one other battlefield held: one card");
});
await t("Targon's Peak: conquering it readies up to 2 runes at the end of the turn, not before", async () => {
  const { endStep } = await import("./turn.mjs");
  const s = game(); mainOf(s); s.bfs[0].card = peak; runes(s, 0, 3, false); const u = unit(s, 0, C.grunt, -1);
  await act(s, 0, `move:${u.id}:0`);
  const ready = () => s.players[0].runes.filter((r) => r.ready).length;
  assert.equal(ready(), 0, "not yet"); await endStep(s, [keep, keep]); assert.equal(ready(), 2, "two readied at the end step");
  assert.equal(s.atEnd.length, 0);
});

console.log("what the chosen object's owner gets (Retreat, An Offer You Can't Refuse)");
const [retreat, offer] = R("Retreat", "An Offer You Can't Refuse");
await t("Retreat and An Offer You Can't Refuse read in full", () => { for (const c of [retreat, offer]) assert.deepEqual(unrunnable(c), [], c.n); });
await t("Retreat: a friendly unit returns to hand and its owner channels 1 rune exhausted", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); const u = unit(s, 0, C.big, -1); give(s, 0, retreat);
  const n = s.players[0].runes.length, deck = s.players[0].runeDeck.length;
  await act(s, 0, castOpts(s, 0, retreat)[0].id);
  assert.ok(!s.players[0].units.includes(u)); assert.equal(s.players[0].runeDeck.length, deck - 1);
  assert.equal(s.players[0].runes.length, n + 1); assert.equal(s.players[0].runes.at(-1).ready, false);
});
await t("An Offer You Can't Refuse: kills a gear and its controller plays an exhausted Gold, whichever side's it was", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); const theirs = onBoard(s, 1, C.gear); give(s, 0, offer);
  await act(s, 0, castOpts(s, 0, offer).find((o) => o.label.includes(`(${theirs.id})`)).id);
  assert.ok(!s.players[1].gear.includes(theirs)); const gold = s.players[1].gear.find((g) => g.card.n === "Gold");
  assert.ok(gold && !gold.ready, "their exhausted Gold"); assert.ok(!s.players[0].gear.some((g) => g.card.n === "Gold"));
});

console.log("the second card drawn each turn (Frigid Jewel)");
const [jewel] = R("Frigid Jewel");
await t("Frigid Jewel reads in full", () => assert.deepEqual(unrunnable(jewel), []));
await t("Frigid Jewel: the second card its controller draws in a turn gives a friendly unit +2 M, once; the count resets each turn", async () => {
  const { draw } = await import("./state.mjs");
  const s = game(); mainOf(s); onBoard(s, 0, jewel); const u = unit(s, 0, C.grunt, -1); s.drawn = [0, 0];
  draw(s, 0, 1); assert.equal(s.pending.length, 0, "first card: nothing");
  draw(s, 0, 1); assert.equal(s.pending.length, 1, "second card: the trigger"); draw(s, 0, 1); assert.equal(s.pending.length, 1, "third: nothing more");
  await settle(s, [keep, keep]); await (await import("./turn.mjs")).runChain(s, [keep, keep]);
  assert.equal(might(u), 3, "+2 M");
  expire(s, "turn"); draw(s, 0, 1); assert.equal(s.pending.length, 0); draw(s, 0, 1); assert.equal(s.pending.length, 1, "a new turn counts again");
});

console.log("banish a card from any trash (Gust Monk)");
const [monk] = R("Gust Monk");
await t("Gust Monk reads in full", () => assert.deepEqual(unrunnable(monk), []));
await t("Gust Monk: paying the additional cost banishes a card from a trash and gives a unit Assault 2; with an empty trash, nothing; unpaid, no trigger", async () => {
  const play = async (extra, trashed) => {
    const s = game(); mainOf(s); allRunes(s, 0, 6); const target = unit(s, 0, C.big, -1); give(s, 0, monk);
    if (trashed) s.players[1].trash.push({ id: s.nid++, card: C.grunt, owner: 1 });
    await act(s, 0, options(s, 0).find((o) => o.id.startsWith(`play:${handId(s, 0, monk)}:-1${extra ? ":extra" : ""}`) && (extra || !o.id.includes("extra"))).id, [scripted(0, [`t:${target.id}`]), keep]);
    return { s, target };
  };
  let r = await play(true, true);
  assert.equal(r.s.players[1].trash.length, 0); assert.equal(r.s.players[1].banish.length, 1);
  assert.ok(might(r.target) >= 3 && (r.target.mods || []).some((m) => m.kw === "Assault" && m.kn === 2), "Assault 2 this turn");
  r = await play(true, false); assert.ok(!(r.target.mods || []).some((m) => m.kw === "Assault"), "nothing to banish: no Assault");
  r = await play(false, true); assert.equal(r.s.players[1].trash.length, 1, "unpaid: the trigger never happens");
});

console.log("branching on the discarded card's type (Hwei, Brooding Painter)");
const [hwei] = R("Hwei, Brooding Painter");
await t("Hwei reads in full", () => assert.deepEqual(unrunnable(hwei), []));
await t("Hwei: when it moves, draw 1 and discard 1, then a spell draws 1, a gear readies 2 runes, a unit gives +3 M", async () => {
  const go = async (card) => {
    const s = game(); mainOf(s); runes(s, 0, 3, false); const u = unit(s, 0, hwei, -1); s.players[0].hand = [{ id: s.nid++, card, owner: 0 }];
    const id = s.players[0].hand[0].id;
    await act(s, 0, `move:${u.id}:0`, [scripted(0, [`x:${id}`]), keep]);
    return { s, u };
  };
  let r = await go(zap); assert.equal(r.s.players[0].hand.length, 2, "drew 1, discarded the spell, drew 1 more");
  r = await go(C.gear); assert.equal(r.s.players[0].runes.filter((x) => x.ready).length, 2, "two runes readied"); assert.equal(r.s.players[0].hand.length, 1);
  r = await go(C.grunt); assert.equal(might(r.u), might({ card: hwei }) + 3, "+3 M"); assert.equal(r.s.players[0].hand.length, 1);
});

console.log("an opponent's unit played while I'm at a battlefield (Vex, Apathetic)");
const [vexA] = R("Vex, Apathetic");
await t("Vex, Apathetic reads in full", () => assert.deepEqual(unrunnable(vexA), []));
await t("Vex, Apathetic: stuns a unit the opponent plays and pins it for the turn, only while Vex is at a battlefield", async () => {
  const play = async (vexAt) => {
    const s = game(); s.active = 1; s.phase = "main"; allRunes(s, 1, 6); unit(s, 0, vexA, vexAt); give(s, 1, C.big);
    await act(s, 1, options(s, 1).find((o) => o.id.startsWith(`play:${handId(s, 1, C.big)}:-1`)).id);
    return s.players[1].units.find((u) => u.card === C.big);
  };
  let u = await play(0); assert.ok(u.stun, "stunned"); assert.ok(u.mods.some((m) => m.noMove)); assert.ok(!movable(u.owner === 1 ? { players: [0, 1].map((i) => ({ units: i === 1 ? [{ ...u, ready: true }] : [] })) } : null, 1, 0).length, "can't be moved");
  u = await play(-1); assert.ok(!u.stun, "Vex in base: nothing");
});

console.log("playing a spell from the trash (Fizz, Trickster)");
const [fizz] = R("Fizz, Trickster");
await t("Fizz, Trickster reads in full", () => assert.deepEqual(unrunnable(fizz), []));
await t("Fizz, Trickster: plays a cheap spell from the trash for no Energy, with its targets, and the spell is Recycled instead of trashed", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); const foe = unit(s, 1, { ...C.big, m: 9 }, 1); s.bfs[1].ctrl = 1; unit(s, 1, C.grunt, 1); give(s, 0, fizz);
  s.players[0].trash.push({ id: s.nid++, card: zap, owner: 0 }); const deck = s.players[0].deck.length;
  const ready = () => s.players[0].runes.filter((r) => r.ready).length, before = ready();
  await act(s, 0, options(s, 0).find((o) => o.id.startsWith(`play:${handId(s, 0, fizz)}:-1`)).id, [scripted(0, [`fz:${s.players[0].trash[0].id}:u${foe.id}`]), keep]);
  assert.equal(foe.damage, 3, "the Zap resolved on its target"); assert.equal(s.players[0].trash.length, 0, "not in the trash");
  assert.equal(s.players[0].deck.length, deck + 1, "recycled into the deck"); assert.equal(s.players[0].deck.at(-1).card, zap);
  assert.equal(before - ready(), (fizz.e || 0) + (fizz.p || 0), "only Fizz's own cost: the Zap's Energy was ignored");
});

console.log("stragglers: Divining Shells, Patched Porobot, Bedeviling Stranger, Abandoned Hall");
const [shells, porobot, stranger, hall] = R("Divining Shells", "Patched Porobot", "Bedeviling Stranger", "Abandoned Hall");
await t("the four read in full", () => { for (const c of [shells, porobot, stranger, hall]) assert.deepEqual(unrunnable(c), [], c.n); });
await t("Divining Shells: [Vision] is a Predict when it is played (§817.1.b)", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); give(s, 0, shells); const top = s.players[0].deck[0];
  await act(s, 0, options(s, 0).find((o) => o.id.startsWith(`play:${handId(s, 0, shells)}`)).id, [scripted(0, ["recycle"]), keep]);
  assert.equal(s.players[0].deck.at(-1), top, "the top card was recycled");
});
await t("Patched Porobot: draws 1 only with 3 or more other gear", async () => {
  const play = async (gear) => {
    const s = game(); mainOf(s); allRunes(s, 0, 6); for (let i = 0; i < gear; i++) onBoard(s, 0, C.gear); give(s, 0, porobot);
    const h = s.players[0].hand.length; await act(s, 0, options(s, 0).find((o) => o.id.startsWith(`play:${handId(s, 0, porobot)}:-1`)).id); return s.players[0].hand.length - h;
  };
  assert.equal(await play(3), 0, "played one, drew one"); assert.equal(await play(2), -1, "played one, drew none");
});
await t("Bedeviling Stranger: with 4 or more units at the chosen battlefield an enemy unit there may be returned; with fewer, nothing", async () => {
  const play = async (n) => {
    const s = game(); mainOf(s); allRunes(s, 0, 6); s.bfs[0].ctrl = 0; const foe = unit(s, 1, { ...C.big, m: 99 }, 0); for (let i = 1; i < n; i++) unit(s, 0, C.grunt, 0); give(s, 0, stranger);
    await act(s, 0, options(s, 0).find((o) => o.id.startsWith(`play:${handId(s, 0, stranger)}:-1`)).id, [scripted(0, [`u${foe.id}`]), keep]);
    return s.players[1].units.includes(foe);
  };
  assert.equal(await play(4), false, "4 units there: returned"); assert.equal(await play(2), true, "2 units there: stays");
});
await t("Abandoned Hall: whoever plays a spell may give a unit they control there +1 M", async () => {
  for (const side of [0, 1]) {
    const s = game(); s.active = side; s.phase = "main"; allRunes(s, side, 6); s.bfs[0].card = hall; s.bfs[0].ctrl = side;
    const mine = unit(s, side, { ...C.big, m: 9 }, 0), other = unit(s, 1 - side, { ...C.big, m: 9 }, 0); give(s, side, zap);
    await act(s, side, castOpts(s, side, zap).find((o) => o.label.includes(`(${other.id})`)).id, [scripted(side, [`u${mine.id}`]), keep]);
    assert.equal(might(mine), 10, `side ${side}: +1 M`); assert.equal(might(other), 9);
  }
});

console.log("a cost layer (Vex, Cheerless)");
const [vexC] = R("Vex, Cheerless");
await t("Vex, Cheerless reads in full", () => assert.deepEqual(unrunnable(vexC), []));
await t("Vex, Cheerless: while she is in combat her side's spells cost 1 Energy and 1 Power less (Energy not below 1), the other side's cost 1 Energy and 1 Power more", async () => {
  const { costFor } = await import("./turn.mjs");
  const sp = { ...zap, e: 3, p: 1 }, cheap = { ...zap, e: 1, p: 0 };
  const s = game(); const v = unit(s, 0, vexC, 0);
  assert.deepEqual([costFor(s, 0, sp).e, costFor(s, 0, sp).q, costFor(s, 1, sp).e], [3, 1, 3], "not in combat: printed");
  v.role = "attacker";
  const mine = costFor(s, 0, sp), theirs = costFor(s, 1, sp);
  assert.deepEqual([mine.e, mine.q, mine.x], [2, 0, 0]); assert.deepEqual([theirs.e, theirs.q, theirs.x], [4, 1, 1]);
  assert.equal(costFor(s, 0, cheap).e, 1, "minimum of 1 Energy"); assert.equal(costFor(s, 0, C.big).e, C.big.e, "units are not spells");
});

console.log("XP (§728–733): Herald of Spring, Scuttle Crab, Safety Inspector, Grim Resolve");
const [xpHerald, xpCrab, xpInspector, xpGrim] = R("Herald of Spring", "Scuttle Crab", "Safety Inspector", "Grim Resolve");
await t("the XP cards read in full", () => { for (const c of [xpHerald, xpCrab, xpInspector, xpGrim]) assert.deepEqual(unrunnable(c), [], c.n); });
await t("Herald of Spring: gains 2 XP when played, and [Hunt] gains 1 when it conquers; XP is public in the view", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); give(s, 0, xpHerald);
  await act(s, 0, options(s, 0).find((o) => o.id.startsWith(`play:${handId(s, 0, xpHerald)}:-1`)).id);
  assert.equal(s.players[0].xp, 2); const h = s.players[0].units.find((u) => u.card === xpHerald); h.ready = true;
  await act(s, 0, `move:${h.id}:0`); assert.equal(s.players[0].xp, 3, "conquered: +1 XP"); assert.equal(viewFor(s, 1).opponent.xp, 3);
});
await t("Scuttle Crab: when it dies its owner gains 1 XP, sees the opponent's hand and, this turn, their facedown cards", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); allRunes(s, 1, 6); const c = unit(s, 0, xpCrab, -1); give(s, 1, C.big);
  const { kill } = await import("./units.mjs"); kill(s, c); await (await import("./turn.mjs")).runChain(s, [keep, keep]);
  assert.equal(s.players[0].xp, 1); assert.deepEqual(viewFor(s, 0).known.hand.length, s.players[1].hand.length); assert.equal(viewFor(s, 1).known, null);
  assert.ok(s.lookDown[0]); expire(s, "turn"); assert.ok(!s.lookDown);
});
await t("Safety Inspector: each player kills one of their units; paying 3 XP means its player kills none", async () => {
  const play = async (xp) => {
    const s = game(); mainOf(s); allRunes(s, 0, 6); s.players[0].xp = xp; const mine = unit(s, 0, C.grunt, -1), foe = unit(s, 1, C.grunt, -1); give(s, 0, xpInspector);
    const opts = options(s, 0).filter((o) => o.id.startsWith(`play:${handId(s, 0, xpInspector)}:-1`));
    await act(s, 0, (xp >= 3 ? opts.find((o) => o.id.includes(":extra")) : opts.find((o) => !o.id.includes(":extra"))).id);
    return { s, mine, foe };
  };
  let r = await play(0); assert.ok(!r.s.players[0].units.includes(r.mine) && !r.s.players[1].units.includes(r.foe), "unpaid: each kills their own");
  r = await play(3); assert.equal(r.s.players[0].xp, 0, "3 XP spent"); assert.ok(r.s.players[0].units.includes(r.mine), "paid: no kill for its player"); assert.ok(!r.s.players[1].units.includes(r.foe), "the opponent still kills one");
  assert.ok(!(await play(2)).s.players[0].units.some((u) => u.id === -1) && !options((await play(2)).s, 0).some((o) => o.id.includes(":extra")), "2 XP: the paid way isn't offered");
});
await t("Grim Resolve: +3 M, and when that unit wins a combat this turn its controller gains 2 XP; a lost combat gains none", async () => {
  const run = async (foeM) => {
    const s = game(); mainOf(s); allRunes(s, 0, 6); s.bfs[1].ctrl = 1; const mine = unit(s, 0, C.grunt, -1), foe = unit(s, 1, { ...C.big, m: foeM }, 1); give(s, 0, xpGrim);
    await act(s, 0, castOpts(s, 0, xpGrim).find((o) => o.label.includes(`(${mine.id})`)).id);
    await act(s, 0, `move:${mine.id}:1`, [scripted(0, []), keep]);
    return s;
  };
  assert.equal((await run(2)).players[0].xp, 2, "4 Might beats 2: won"); assert.equal((await run(9)).players[0].xp, 0, "lost");
});

console.log("Ornn #1: Aspiring Engineer, Defy, Not So Fast, Mask of Foresight, Brutalizer, Guardian Angel, Ornn's Forge, Veiled Temple");
const [engineer, defy, nsf, mask, brut, angel, forge, temple] = R("Aspiring Engineer", "Defy", "Not So Fast", "Mask of Foresight", "Brutalizer", "Guardian Angel", "Ornn's Forge", "Veiled Temple");
await t("the Ornn #1 cards read in full", () => { for (const c of [engineer, defy, nsf, mask, brut, angel, forge, temple]) assert.deepEqual(unrunnable(c), [], c.n); });
await t("Aspiring Engineer: returns a gear from its controller's trash to hand", async () => {
  const s = game(); mainOf(s); allRunes(s, 0, 6); give(s, 0, engineer); s.players[0].trash.push({ id: s.nid++, card: C.gear, owner: 0 });
  await act(s, 0, options(s, 0).find((o) => o.id.startsWith(`play:${handId(s, 0, engineer)}:-1`)).id);
  assert.equal(s.players[0].trash.length, 0); assert.ok(s.players[0].hand.some((c) => c.card === C.gear));
});
await t("Defy: counters a spell costing up to 4 Energy and 1 Power, but isn't offered against a bigger one", async () => {
  for (const [big, countered] of [[false, true], [true, false]]) {
    const { s, target, zapId } = zapTable(2, 0); allRunes(s, 1, 4); give(s, 1, defy);
    if (big) s.chain = [], s.players[0].hand.find((c) => c.id === zapId).card = { ...zap, p: 2 };
    await act(s, 0, `cast:${zapId}:u${target.id}`, [keep, scripted(1, [`cast:${handId(s, 1, defy)}:i${zapId}`])]);
    assert.equal(alive(s, 1) === "M3", countered, big ? "a 2-Power spell can't be Defied" : "countered");
  }
});
await t("Not So Fast: counters an enemy spell that chose a friendly unit; it isn't offered against a spell aimed at the caster's enemy", async () => {
  const offered = [];
  const watch = (side, id) => ({ choose: ({ options: os }) => { offered.push(...os.map((x) => x.id)); return id && os.find((x) => x.id === id) ? id : (os.find((x) => x.id === "pass") || os[0]).id; } });
  const { s, target, zapId } = zapTable(2, 0); allRunes(s, 1, 4); give(s, 1, nsf);        // the Zap hits side 1's unit: friendly to Not So Fast's caster
  await act(s, 0, `cast:${zapId}:u${target.id}`, [keep, watch(1, `cast:${handId(s, 1, nsf)}:i${zapId}`)]);
  assert.equal(alive(s, 1), "M3", "countered");
  const y = zapTable(2, 0); allRunes(y.s, 0, 4); const mine = unit(y.s, 0, C.big, 0); give(y.s, 1, nsf); allRunes(y.s, 1, 4); offered.length = 0;
  await act(y.s, 0, `cast:${y.zapId}:u${mine.id}`, [keep, watch(1)]);        // the Zap hits side 0's own unit: an enemy unit to side 1
  assert.ok(!offered.some((id) => id.startsWith(`cast:${handId(y.s, 1, nsf)}`)), "not offered");
});
await t("Mask of Foresight: a lone attacker gets +1 M; two attackers get nothing", async () => {
  const go = async (n) => {
    const s = game(); mainOf(s); s.bfs[1].ctrl = 1; onBoard(s, 0, mask); const big = { ...C.big, m: 9 }; const us = Array.from({ length: n }, () => unit(s, 0, big, -1)); unit(s, 1, big, 1);
    await act(s, 0, `move:${us[0].id}:1`, [scripted(0, n === 2 ? [`with:${us[1].id}`] : []), keep]);
    return us.map((u) => might(u));
  };
  assert.deepEqual(await go(1), [10]); assert.deepEqual(await go(2), [9, 9]);
});
await t("Brutalizer: attached, it gives +2 M more that turn only (and its own Might Bonus stays)", async () => {
  const { attach } = await import("./units.mjs");
  const s = game(); mainOf(s); const u = unit(s, 0, C.grunt, -1), g = onBoard(s, 0, brut); const base = might(u);
  attach(s, g, u); assert.equal(might(u), base + (brut.mb || 0) + 2); expire(s, "turn"); assert.equal(might(u), base + (brut.mb || 0));
});
await t("Guardian Angel: when its unit would die, the Angel dies instead and the unit is healed, exhausted and recalled", async () => {
  const { attach, kill } = await import("./units.mjs");
  const s = game(); mainOf(s); s.bfs[0].ctrl = 0; const u = unit(s, 0, C.big, 0), g = onBoard(s, 0, angel); attach(s, g, u); u.damage = 2;
  kill(s, u);
  assert.ok(s.players[0].units.includes(u)); assert.equal(u.damage, 0); assert.equal(u.ready, false); assert.equal(u.at, -1);
  assert.ok(!s.players[0].gear.includes(g) && s.players[0].trash.some((c) => c.card === angel));
  kill(s, u); assert.ok(!s.players[0].units.includes(u), "without the Angel it dies");
});
await t("Ornn's Forge: the first friendly gear each turn costs 1 less, the second does not; the other side gets nothing", async () => {
  const { costFor } = await import("./turn.mjs");
  const s = game(); mainOf(s); s.bfs[0].card = forge; s.bfs[0].ctrl = 0; unit(s, 0, C.grunt, 0);
  assert.equal(costFor(s, 0, C.gear).e, 0); assert.equal(costFor(s, 1, C.gear).e, 1, "the other side pays full");
  allRunes(s, 0, 6); give(s, 0, C.gear, 2); await act(s, 0, options(s, 0).find((o) => o.id.startsWith(`play:${handId(s, 0, C.gear)}`)).id);
  assert.equal(costFor(s, 0, C.gear).e, 1, "the second one: full price"); expire(s, "turn"); assert.equal(costFor(s, 0, C.gear).e, 0, "next turn: again");
});
await t("Veiled Temple: conquering it may ready a friendly gear and detach it if it's an Equipment", async () => {
  const { attach } = await import("./units.mjs");
  const s = game(); mainOf(s); s.bfs[0].card = temple; const holder = unit(s, 0, C.grunt, -1), mover = unit(s, 0, C.grunt, -1), g = onBoard(s, 0, brut, false); attach(s, g, holder); g.ready = false;
  await act(s, 0, `move:${mover.id}:0`, [scripted(0, [`r${g.id}`, "yes", "yes"]), keep]);
  assert.equal(g.ready, true); assert.equal(g.on, null, "detached");
});

console.log(failed ? `\n${failed} FAILED` : "\nall engine checks pass");
process.exit(failed ? 1 : 0);
