// Phase 1 of the new engine (engine/README.md): setup, turn phases, paying, scoring, cleanup, the hidden view, and a fuzz of
// random games. A small synthetic catalog, so every test pins one rule by its § number and none depends on card data.
//
//   node engine/engine.test.mjs
import assert from "node:assert/strict";
import { newGame, viewFor, VICTORY } from "./state.mjs";
import { startTurn, endTurn, setup, options, apply, payPlan, score, cleanup, playGame, ask, settle, groupMove } from "./turn.mjs";
import { randomPlayer } from "./players/random.mjs";

let failed = 0;
const t = async (label, fn) => { try { await fn(); console.log(`  ok   ${label}`); } catch (e) { failed++; console.log(`  FAIL ${label} — ${e.message.split("\n")[0]}`); } };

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
// Takes a Main Phase option the way mainPhase does: a move gathers its group, then the action, then any showdown it stages.
const act = async (s, side, id, players = [keep, keep]) => {
  let o = options(s, side).find((x) => x.id === id);
  assert.ok(o, `${id} is offered`);
  if (o.act?.type === "move") o = await groupMove(s, players, side, o);
  apply(s, side, o); await settle(s, players);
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
await t("a move into a battlefield holding enemy units is not offered yet (combat steps are slice 2)", () => {
  const s = game(); mainOf(s); const u = unit(s, 0, C.grunt); unit(s, 1, C.grunt, 0); s.bfs[0].ctrl = 1;
  assert.ok(!options(s, 0).some((x) => x.id === `move:${u.id}:0`)); assert.ok(options(s, 0).some((x) => x.id === `move:${u.id}:1`));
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
  cleanup(s); assert.equal(s.bfs[0].stagedCombat, true); assert.equal(s.showdown.combat, true);
});
await t("with two showdowns staged, the turn player picks which begins (§323.11)", async () => {
  const s = game(); mainOf(s); unit(s, 0, C.grunt, 0); unit(s, 0, C.grunt, 1); s.bfs[0].contested = 0; s.bfs[1].contested = 0;
  const seen = [];
  await settle(s, [scripted(0, ["at:1"], seen), keep]);
  assert.deepEqual(seen.find((q) => q.kind === "showdown-at").ids, ["at:0", "at:1"]);
  assert.ok(s.log.find((e) => /^showdown at/.test(e.text)).text.startsWith(`showdown at ${s.bfs[1].name}`), "battlefield 1 first, as picked");
  assert.equal(s.bfs[0].ctrl, 0); assert.equal(s.bfs[1].ctrl, 0); assert.equal(s.players[0].score, 2);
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
// The fuzz lists carry Reaction and Ambush units, so showdowns see plays by both sides.
for (const c of [shen, ambusher]) cat.BY.set(c.c, c);
const FUZZ = { ...LIST, "T-G": 17, "T-S": 4, "T-M": 3 };
await t("300 random games end without a crash, an illegal answer, or a card out of place", async () => {
  let ended = 0, reactions = 0, ambushes = 0;
  for (let i = 0; i < 300; i++) {
    const s = newGame(FUZZ, FUZZ, cat, { seed: 1000 + i, first: i % 2 });
    await playGame(s, [randomPlayer(2 * i + 1), randomPlayer(2 * i + 2)]);
    assert.equal(s.showdown, null, "no showdown left open");
    let inShowdown = false;
    for (const e of s.log) {
      if (/^showdown at/.test(e.text)) inShowdown = true; else if (/^the showdown at .* closes/.test(e.text)) inShowdown = false;
      else if (inShowdown && /plays Quick Guard/.test(e.text)) reactions++;
      else if (inShowdown && /plays Lurker to (?!base)/.test(e.text)) ambushes++;
    }
    assert.ok(s.winner != null, "ended");
    assert.equal(s.badAnswers || 0, 0, "random only picks offered ids");
    s.players.forEach((p, side) => {
      const cards = p.deck.length + p.hand.length + p.trash.length + p.banish.length + p.units.length + p.gear.length + (p.champ ? 1 : 0);
      assert.equal(cards, 40, `side ${side} holds 40 cards, game ${i}`);
      assert.equal(p.runes.length + p.runeDeck.length, 12, "12 runes");
      assert.ok(p.score >= 0);
    });
    if (s.winner >= 0) ended++;
  }
  assert.ok(ended > 0, "some games reach a winner");
  assert.ok(reactions > 0 && ambushes > 0, `showdowns saw plays (${reactions} Reactions, ${ambushes} Ambushes)`);
  console.log(`       (${ended} of 300 reached a winner; ${reactions} Reaction and ${ambushes} Ambush plays in showdowns)`);
});

console.log(failed ? `\n${failed} FAILED` : "\nall engine checks pass");
process.exit(failed ? 1 : 0);
