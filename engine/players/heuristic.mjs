// A heuristic player (engine/README.md phase 4). It sees what every player sees, `viewFor` and the offered ids, and nothing else.
//
// How it chooses: it rebuilds a small board from the view, applies each option's effects to a copy (the card's own plan, from
// `planOf`, so it reads cards exactly as the engine runs them), and scores the result: unit values, points, control, cards in hand,
// and how a showdown or combat now open at a battlefield would end. The best option wins if it beats passing.
//
// Holding up (the reason this exists: the old model never held runes for reactions, and overrated proactive legends):
//   - on its own turn, a play that would leave fewer ready runes than its best reactive card needs pays a penalty, the value
//     that card is expected to have on the opponent's turn (`holdUse` of its value against a typical enemy unit);
//   - on the opponent's turn, counters, combat tricks and Ambush units are scored by the same evaluator, so it reacts when the
//     result is better than passing, and runes are free to spend then (they ready on its own turn).
// The weights are tuning, not data: W below, overridable per player.
import { planOf } from "../effects.mjs";
import { timing } from "../turn.mjs";

export const W = {
  point: 4,          // one point of score
  ctrl: 2,           // controlling a battlefield (a Hold each turn while it lasts)
  card: 0.6,         // a card in hand
  kw: 0.5,           // each combat keyword on a unit (Tank, Assault, Shield, Deflect, Ganking, Backline)
  holdUse: 0.6,      // how much of a reactive card's value holding its runes is worth
  trickMargin: 2,    // extra Might an attack wants when the defender has runes up and cards in hand
  generic: 0.3,      // an effect the board model doesn't simulate (XP, ready, reveal…)
  react: 0.5,        // a reaction on the opponent's turn must gain at least this much over passing
};

const KWS = ["Tank", "Assault", "Shield", "Deflect", "Ganking", "Backline"];
const hasKwText = (text, kw) => new RegExp(`\\[${kw}(?:\\s+\\d+)?\\]`, "i").test(text || "");
const HARM = new Set(["damage", "kill", "stun", "bounce", "recall", "exhaust", "noMove", "disempower", "detach"]);
const HELP = new Set(["might", "buff", "heal", "ready", "keyword", "protect", "baseMight"]);

export function heuristicPlayer({ cat, weights = {} } = {}) {
  if (!cat?.BY) throw new Error("heuristicPlayer needs the catalog ({ cat }) to read cards");
  const w = { ...W, ...weights };
  const card = (code) => (code ? cat.BY.get(code) || null : null);
  let movePlan = null;   // the units planned for this Standard Move, read again by "move-with"

  // ── the board model ────────────────────────────────────────────────────────────────────
  function boardOf(view) {
    const me = view.side;
    const mk = (u, mine) => {
      const c = card(u.code), x = c?.x || "";
      return { id: u.id, mine, m: u.might, hp: u.might - (u.damage || 0), stun: u.stunned, at: u.at, buff: u.buffed,
        tier: hasKwText(x, "Tank") ? 0 : hasKwText(x, "Backline") ? 2 : 1, kw: KWS.filter((k) => hasKwText(x, k)).length };
    };
    return {
      me, units: [...view.me.units.map((u) => mk(u, true)), ...view.opponent.units.map((u) => mk(u, false))],
      score: [view.me.score, view.opponent.score], hand: [view.me.handCount, view.opponent.handCount],
      bfs: view.bfs.map((b) => ({ ctrl: b.ctrl == null ? null : b.ctrl === me, scored: b.scoredThisTurn })),
      sd: view.showdown ? view.showdown.bf : null,
      attackerMine: view.combat ? view.combat.attacker === me : view.showdown ? view.bfs[view.showdown.bf].contested === me : null,
      log: [],
    };
  }
  const clone = (b) => ({ ...b, units: b.units.map((u) => ({ ...u })), score: [...b.score], hand: [...b.hand], bfs: b.bfs.map((x) => ({ ...x })), log: [] });
  const unitVal = (u) => Math.max(0, u.m) + w.kw * u.kw;

  // §467.2.c: each side assigns its total over the other's units, Tank first and Backline last, lethal before moving on;
  // the assigner kills the most it can within a tier (smallest need first). → the ids killed.
  function kills(total, targets) {
    const dead = new Set();
    let left = total;
    for (const t of [0, 1, 2]) {
      const tierUs = targets.filter((u) => u.tier === t).sort((a, b) => a.hp - b.hp);
      for (const u of tierUs) { if (left <= 0) return dead; const need = Math.max(1, u.hp); if (left >= need) dead.add(u.id); left -= need; }
    }
    return dead;
  }
  // How the open showdown or combat at `bf` ends, applied to the board (§348, §467–468).
  function settleBf(b, bf) {
    const here = (mine) => b.units.filter((u) => u.at === bf && u.mine === mine);
    const mineHere = here(true), theirsHere = here(false);
    const take = (mine) => {
      const x = b.bfs[bf], side = mine ? 0 : 1;
      if (x.ctrl !== mine) { if (!(mine && x.scored)) b.score[side] += 1; x.ctrl = mine; }
    };
    if (mineHere.length && theirsHere.length) {
      const att = b.attackerMine ? mineHere : theirsHere, def = b.attackerMine ? theirsHere : mineHere;
      const sum = (us) => us.reduce((n, u) => n + (u.stun ? 0 : Math.max(0, u.m)), 0);
      const dead = new Set([...kills(sum(att), def), ...kills(sum(def), att)]);
      b.units = b.units.filter((u) => !dead.has(u.id));
      const defLeft = def.filter((u) => !dead.has(u.id)), attLeft = att.filter((u) => !dead.has(u.id));
      if (defLeft.length) for (const u of attLeft) b.units.find((x) => x.id === u.id).at = -1;    // §468.1: attackers recalled
      else if (attLeft.length) take(b.attackerMine);
      else b.bfs[bf].ctrl = null;
    } else if (mineHere.length) take(true);
    else if (theirsHere.length) take(false);
  }
  function value(b0) {
    const b = clone(b0);
    if (b.sd != null) settleBf(b, b.sd);
    let v = w.point * (b.score[0] - b.score[1]) + w.card * (b.hand[0] - b.hand[1]);
    for (const x of b.bfs) v += x.ctrl === true ? w.ctrl : x.ctrl === false ? -w.ctrl : 0;
    for (const u of b.units) v += u.mine ? unitVal(u) : -unitVal(u);
    return v;
  }

  // ── effects on the board ───────────────────────────────────────────────────────────────
  // refs: one per slot, from the option id's target keys. mineCtrl: whether the effect's controller is this player.
  function applyPlan(b, plan, refs, mineCtrl, here) {
    let unknown = 0;
    const byId = (id) => b.units.find((u) => u.id === id);
    const fitsEach = (spec, u) => (spec.side === "friendly" ? u.mine === mineCtrl : spec.side === "enemy" ? u.mine !== mineCtrl : true)
      && (spec.where === "bf" ? u.at >= 0 : spec.where === "base" ? u.at < 0 : spec.where === "here" ? u.at === here : true);
    for (const e of plan.effects || []) {
      const ref = e.slot != null ? refs[e.slot] : null;
      let ts = [];
      if (e.each && e.target) ts = b.units.filter((u) => fitsEach(e.target, u));
      else if (ref?.kind === "unit") ts = [byId(ref.id)].filter(Boolean);
      else if (ref?.kind === "group") ts = ref.ids.map(byId).filter(Boolean);
      const side = mineCtrl ? 0 : 1;
      // "this turn" / "this combat" Might, stun and keywords expire before they matter unless a showdown is open here (§317.2)
      if ((e.op === "might" && e.until) || e.op === "stun" || e.op === "keyword") { if (b.sd == null || ts.some((u) => u.at !== b.sd)) { unknown++; continue; } }
      switch (e.op) {
        case "damage": for (const u of ts) { u.hp -= e.n; if (u.hp <= 0) b.units.splice(b.units.indexOf(u), 1); } break;
        case "kill": for (const u of ts) b.units.splice(b.units.indexOf(u), 1); break;
        case "stun": for (const u of ts) u.stun = true; break;
        case "might": for (const u of ts) { u.m += e.n; u.hp += e.n; if (u.hp <= 0 && e.n < 0) b.units.splice(b.units.indexOf(u), 1); } break;
        case "buff": for (const u of ts) if (!u.buff) { u.buff = true; u.m += 1; u.hp += 1; } break;
        case "heal": for (const u of ts) u.hp = u.m; break;
        case "bounce": for (const u of ts) { b.units.splice(b.units.indexOf(u), 1); b.hand[u.mine ? 0 : 1] += 1; } break;
        case "recall": for (const u of ts) u.at = -1; break;
        case "move": for (const u of ts) u.at = ref?.dest ?? u.at; break;
        case "draw": b.hand[side] += e.n || 1; break;
        case "discard": b.hand[side] -= e.n || 1; break;
        case "token": if (e.token?.t === "Unit") for (let i = 0; i < (e.n || 1); i++) b.units.push({ id: -1 - b.units.length, mine: mineCtrl, m: e.token.m || 1, hp: e.token.m || 1, at: e.place === "here" && here != null ? here : -1, tier: 1, kw: 0 }); else unknown++; break;
        case "attach": if (b.attachMb) for (const u of ts) { u.m += b.attachMb; u.hp += b.attachMb; } else unknown++; break;
        case "choose": case "ready": case "exhaust": break;
        default: unknown++;
      }
    }
    return unknown;
  }
  // Option id → its card and target refs. Ids: cast|rep|flow:<card>:<keys>, fd:<card>[:<keys>], play:<card>:<at>[:acc|:extra], use:<obj>:<ab>:<keys>.
  const refOf = (k) => {
    if (!k || k === "-" || k === "none") return null;
    if (k[0] === "u") { const [id, dest] = k.slice(1).split(">"); return { kind: "unit", id: +id, ...(dest != null ? { dest: +dest } : {}) }; }
    if (k[0] === "g") return { kind: "group", ids: k.slice(1).split("+").map(Number) };
    if (k[0] === "i") return { kind: "spell", id: +k.slice(1) };
    if (k[0] === "f") return { kind: "bf", at: +k.slice(1) };
    return null;
  };
  const keysOf = (str) => (str || "-").split(",").map(refOf);
  function parse(view, o) {
    const raw = o.id.split("@")[0], [verb, a, b2, c] = raw.split(":");
    const fromHand = (cid) => [...view.me.hand, ...(view.me.champ ? [view.me.champ] : [])].find((x) => x.id === +cid);
    if (verb === "cast" || verb === "rep" || verb === "flow") {
      const h = fromHand(a);
      const c = verb === "flow" ? cardByName((/^Play (.+?) from the trash/.exec(o.label) || [])[1]) : card(h?.code);
      return { verb, cardId: +a, card: c, refs: keysOf(b2), repeat: verb === "rep", fromHand: verb !== "flow" };
    }
    if (verb === "play") { const h = fromHand(a); return { verb, cardId: +a, card: card(h?.code), at: +b2, accelerate: c === "acc", extra: c === "extra", fromHand: true }; }
    if (verb === "fd") { const fd = view.bfs.flatMap((x) => x.facedown).find((d) => d && d.id === +a); return { verb, cardId: +a, card: fd ? cardByName(fd.name) : null, refs: keysOf(b2), at: view.bfs.findIndex((x) => x.facedown.some((d) => d && d.id === +a)) }; }
    if (verb === "use") return { verb, obj: +a, ab: +b2, refs: keysOf(c) };
    if (verb === "hide") { const h = fromHand(a); return { verb, cardId: +a, card: card(h?.code), at: +b2 }; }
    if (verb === "move") return { verb, unit: +a, to: +b2 };
    return { verb };
  }
  const nameIndex = new Map();
  function cardByName(n) {
    if (!nameIndex.size) for (const c of cat.BY.values()) if (!nameIndex.has(c.n)) nameIndex.set(c.n, c);
    return nameIndex.get(n) || null;
  }
  function abilityOf(view, objId, i) {
    const o = [...view.me.units, ...view.me.gear, view.me.legend].find((x) => x.id === objId);
    const c = o?.code ? card(o.code) : null;
    return (c && planOf(c)?.abilities?.[i]) || null;
  }

  // What one option does to the board: a new board, the runes it spends, and how many effects the model couldn't simulate.
  function simulate(view, b0, o) {
    const b = clone(b0), p = parse(view, o);
    let spendE = 0, spendQ = 0, unknown = 0, reactive = false;
    if (p.verb === "play" && p.card) {
      const c = p.card;
      spendE = (c.e || 0) + (p.accelerate ? 1 : 0); spendQ = (c.p || 0) + (p.accelerate ? 1 : 0);
      b.hand[0] -= 1;
      if (c.t === "Unit") {
        const kw = KWS.filter((k) => hasKwText(c.x, k)).length;
        b.units.push({ id: -1000 - o.id.length, mine: true, m: c.m || 0, hp: c.m || 0, at: p.at, tier: hasKwText(c.x, "Tank") ? 0 : hasKwText(c.x, "Backline") ? 2 : 1, kw });
      } else if (c.mb && /\[(Equip|Quick-Draw)\]/i.test(c.x || "")) {
        // An Equipment's Might ends up on one of our units: at once with Quick-Draw (§819, a Reaction, so a combat trick), later with
        // Equip (§818). In a showdown a Quick-Draw goes to our biggest unit there; otherwise to our biggest unit.
        const quick = hasKwText(c.x, "Quick-Draw") && b.sd != null;
        const to = b.units.filter((u) => u.mine && (!quick || u.at === b.sd)).sort((x, y) => y.m - x.m)[0];
        if (to) { to.m += c.mb; to.hp += c.mb; } else unknown += 1;
      } else unknown += 2;                                                  // other gear: its value isn't on the board model
      const plan = planOf(c);
      if (plan) for (const e of plan.effects) unknown += e.slot != null ? 1 : applyPlan(b, { effects: [e] }, [], true, p.at);   // a play trigger's target is asked later
      if (p.extra) unknown += 2;
      reactive = !!timing(c, { ambushing: p.at >= 0 && b.bfs[p.at]?.ctrl !== true });
    } else if ((p.verb === "cast" || p.verb === "rep" || p.verb === "flow" || p.verb === "fd") && p.card) {
      const c = p.card, plan = planOf(c);
      if (p.verb === "fd") { if (c.t === "Unit") { b.units.push({ id: -2000, mine: true, m: c.m || 0, hp: c.m || 0, at: p.at, tier: 1, kw: 0 }); } }
      else { spendE = c.e || 0; spendQ = c.p || 0; if (p.fromHand) b.hand[0] -= 1; }
      if (plan && c.t === "Spell") {
        const counters = p.refs.filter((r) => r?.kind === "spell").map((r) => r.id);
        b.countered = counters;
        unknown += applyPlan(b, plan, p.refs, true, b.sd);
        if (p.repeat) unknown += applyPlan(b, plan, p.refs.slice(plan.slots.length), true, b.sd);
      }
      reactive = !!timing(c);
    } else if (p.verb === "use") {
      const ab = abilityOf(view, p.obj, p.ab);
      if (ab) {
        spendE = ab.cost?.e || 0; spendQ = ab.cost?.q || 0;
        b.attachMb = card(view.me.gear.find((g) => g.id === p.obj)?.code)?.mb || 0;   // Equip: the gear's Might Bonus goes to the unit
        unknown += applyPlan(b, ab, p.refs, true, b.sd);
      }
      else unknown += 1;
    } else if (p.verb === "hide") {
      spendQ = 1; b.hand[0] -= 1; unknown += 0;                             // a facedown card: valued in `hideValue`
    }
    return { b, p, spendE, spendQ, unknown, reactive };
  }

  // The chain resolves newest first; this player's option goes on top, so it resolves before everything there now (§339.1).
  function withChain(view, b, countered = []) {
    for (const item of view.chain.slice().reverse()) {
      if (countered.includes(item.id)) continue;
      const c = card(item.code), plan = item.kind === "spell" ? planOf(c || {}) : null;
      if (!plan) continue;
      const refs = (item.targets || []).map((r) => r && (r.kind === "unit" || r.kind === "group" || r.kind === "spell" || r.kind === "bf") ? r : null);
      applyPlan(b, plan, refs, item.controller === view.side, b.sd);
    }
    return b;
  }

  // ── holding up ─────────────────────────────────────────────────────────────────────────
  // The best reactive card in hand (Reaction or Action timing, or Ambush), other than `except`: its cost and its value
  // against a typical enemy unit (the opponent's biggest on the board, or a 3 Might one).
  function reserve(view, except) {
    const enemyM = Math.max(3, ...view.opponent.units.map((u) => u.might));
    let best = null;
    for (const h of view.me.hand) {
      if (h.id === except) continue;
      const c = card(h.code); if (!c || !planOf(c)) continue;
      const tm = timing(c) || (hasKwText(c.x, "Ambush") ? "reaction" : null);
      if (!tm) continue;
      const ops = (planOf(c).effects || []).map((e) => e.op);
      let v = 0;
      if (c.t === "Unit") v = (c.m || 0) + (hasKwText(c.x, "Ambush") ? 1 : 0);
      else if (ops.some((x) => x === "kill" || x === "counter")) v = enemyM + 1;
      else if (ops.includes("damage")) v = Math.min(enemyM, Math.max(...(planOf(c).effects.filter((e) => e.op === "damage").map((e) => e.n)))) + 0.5;
      else if (ops.some((x) => x === "might" || x === "buff" || x === "stun" || x === "recall" || x === "bounce")) v = 2;
      else v = 1;
      if (!best || v > best.v) best = { e: c.e || 0, q: c.p || 0, v };
    }
    return best;
  }
  const readyRunes = (view) => view.me.runes.filter((r) => r.ready).length;
  // Ready runes left after paying E Energy and Q Power: Energy exhausts ready runes, Power recycles, exhausted ones first (turn.mjs payPlan).
  const readyAfter = (view, e, q) => { const ready = readyRunes(view), exhausted = view.me.runes.length - ready; return ready - e - Math.max(0, q - exhausted - e); };

  // ── the Standard Move plan for this turn (§144) ────────────────────────────────────────
  function planMoves(view, options) {
    const me = view.side, b = boardOf(view);
    const movers = new Map();                                              // unit id → destinations offered
    for (const o of options) { const m = /^move:(\d+):(-?\d+)$/.exec(o.id); if (m) { const k = +m[1]; (movers.get(k) || movers.set(k, []).get(k)).push(+m[2]); } }
    const units = b.units.filter((u) => u.mine && movers.has(u.id)).sort((x, y) => y.m - x.m || x.id - y.id);
    const used = new Set(), plans = [];
    const opp = view.opponent, margin = opp.runes.some((r) => r.ready) && opp.handCount > 0 ? w.trickMargin : 0;
    const theirsAt = (i) => b.units.filter((u) => !u.mine && u.at === i);
    const pointFor = (i) => (view.bfs[i].ctrl !== me && !view.bfs[i].scoredThisTurn ? w.point : 0) + (view.bfs[i].ctrl === me ? 0 : view.bfs[i].ctrl == null ? w.ctrl : 2 * w.ctrl);
    // attacks: the fewest units, biggest first, that kill every defender with one left standing, with a margin for a trick
    const attacks = [];
    view.bfs.forEach((x, i) => {
      const def = theirsAt(i); if (!def.length) return;
      const need = def.reduce((n, u) => n + Math.max(1, u.hp), 0) + margin, hit = def.reduce((n, u) => n + (u.stun ? 0 : Math.max(0, u.m)), 0);
      const go = []; let sum = 0;
      for (const u of units) { if (!movers.get(u.id).includes(i)) continue; go.push(u); sum += u.m; if (sum >= need && go.reduce((n, v) => n + Math.max(1, v.hp), 0) > hit) break; }
      if (sum < need || go.reduce((n, v) => n + Math.max(1, v.hp), 0) <= hit) return;
      const lost = kills(hit, go);
      attacks.push({ to: i, ids: go.map((u) => u.id), v: pointFor(i) + def.reduce((n, u) => n + unitVal(u), 0) - go.filter((u) => lost.has(u.id)).reduce((n, u) => n + unitVal(u), 0) });
    });
    for (const a of attacks.sort((x, y) => y.v - x.v)) if (a.ids.every((id) => !used.has(id)) && a.v > 0) { plans.push(a); a.ids.forEach((id) => used.add(id)); }
    // empty battlefields not ours: the smallest unit that can go (a showdown with an opponent who can still react wants two)
    view.bfs.forEach((x, i) => {
      if (x.ctrl === me || theirsAt(i).length || plans.some((p) => p.to === i)) return;
      const can = units.filter((u) => !used.has(u.id) && movers.get(u.id).includes(i)).sort((p, q) => p.m - q.m);
      if (!can.length) return;
      const go = x.ctrl != null && margin && can.length > 1 ? can.slice(0, 2) : can.slice(0, 1);
      plans.push({ to: i, ids: go.map((u) => u.id), v: pointFor(i) });
      go.forEach((u) => used.add(u.id));
    });
    // Defence and staging. A unit moves base → battlefield → base, one move a turn (§144.4), so attacks come from base. A held
    // battlefield wants as much Might as the opponent can bring next turn (their units in base now, plus a trick if they have
    // cards); past that, units wait in base for the next attack while the opponent holds a battlefield, and surplus defenders
    // go back to base to join them.
    const mightOf = (id) => b.units.find((v) => v.id === id)?.m || 0;
    const oppReach = b.units.filter((u) => !u.mine && u.at === -1).reduce((n, u) => n + Math.max(0, u.m), 0) + (opp.handCount > 0 ? w.trickMargin : 0);
    const held = view.bfs.map((_, i) => i).filter((i) => view.bfs[i].ctrl === me || plans.some((p) => p.to === i));
    const defence = (i) => b.units.filter((v) => v.mine && v.at === i && !used.has(v.id)).reduce((n, v) => n + v.m, 0) + plans.filter((p) => p.to === i).flatMap((p) => p.ids).reduce((n, id) => n + mightOf(id), 0);
    const enemyHeld = view.bfs.some((x, i) => x.ctrl != null && x.ctrl !== me && !plans.some((p) => p.to === i));
    const join = (to, id, v) => { const pl = plans.find((p) => p.to === to && p.reinforce) || (plans.push({ to, ids: [], v, reinforce: true }), plans.at(-1)); pl.ids.push(id); used.add(id); };
    for (const u of units) {
      if (used.has(u.id) || u.at !== -1 || !held.length) continue;
      const short = held.filter((i) => movers.get(u.id).includes(i) && defence(i) < oppReach).sort((p, q) => defence(p) - defence(q) || p - q)[0];
      if (short != null) join(short, u.id, 1);
      else if (!enemyHeld) { const to = held.filter((i) => movers.get(u.id).includes(i)).sort((p, q) => defence(p) - defence(q) || p - q)[0]; if (to != null) join(to, u.id, 0.3); }
    }
    if (enemyHeld) for (const u of units.slice().reverse()) {             // smallest first: the big ones stay to defend
      if (used.has(u.id) || u.at < 0 || !movers.get(u.id).includes(-1)) continue;
      if (defence(u.at) - u.m >= oppReach) join(-1, u.id, 0.4);
    }
    return plans.filter((p) => p.ids.length);
  }

  // ── choosing ───────────────────────────────────────────────────────────────────────────
  function bestPlay(view, options, { ownTurn }) {
    const b0 = withChain(view, boardOf(view));
    const base = value(b0);
    let best = { id: "pass", v: 0 };
    for (const o of options) {
      if (o.id === "pass" || o.id.startsWith("move:")) continue;
      const sim = simulate(view, boardOf(view), o);
      const after = withChain(view, sim.b, sim.b.countered || []);
      let v = value(after) - base + w.generic * sim.unknown;                // what the board gains
      if (sim.p.verb === "hide" && sim.p.card) v = hideValue(view, sim.p.card);
      if (ownTurn) {
        const r = reserve(view, sim.p.cardId);
        if (r && (sim.spendE || sim.spendQ) && readyAfter(view, sim.spendE, sim.spendQ) < r.e) v -= w.holdUse * r.v;
      } else v -= w.react;                                                  // on the opponent's turn, only a clear gain
      if (v > best.v + 1e-9) best = { id: o.id, v };
    }
    return best;
  }
  function hideValue(view, c) {
    const r = timing(c) ? 1 : 0.4;                                          // a facedown card is played for [0] as a Reaction later (§811)
    return w.holdUse * r * Math.max(1, (c.m || 0) || ((c.e || 0) + (c.p || 0)));
  }

  function main(view, options) {
    movePlan = null;
    const play = bestPlay(view, options, { ownTurn: true });
    const moves = planMoves(view, options);
    const mv = moves.sort((a, b) => b.v - a.v)[0];
    // Removal and development first (units played to base enter exhausted, so they don't change this turn's moves); then moves.
    if (play.id !== "pass" && (!mv || play.v >= 1 || mv.v <= play.v)) return play.id;
    if (mv) {
      const first = mv.ids.find((id) => options.some((o) => o.id === `move:${id}:${mv.to}`));
      if (first != null) { movePlan = mv; return `move:${first}:${mv.to}`; }
    }
    return play.id;
  }

  function moveWith(options) {
    const next = movePlan?.ids.find((id) => options.some((o) => o.id === `with:${id}`));
    return next != null ? `with:${next}` : "done";
  }

  function mulligan(view, options) {
    // set aside the most expensive card if it costs 5 Energy or more; keep the rest
    const cands = options.filter((o) => o.id.startsWith("set:")).map((o) => ({ o, h: view.me.hand.find((x) => `set:${x.id}` === o.id) }))
      .filter((x) => x.h && (x.h.cost.e || 0) >= 5).sort((a, b) => b.h.cost.e - a.h.cost.e);
    return cands[0]?.o.id || "done";
  }

  function assignHit(view, options) {
    // kill the most valuable unit the damage can kill; otherwise the biggest
    const all = [...view.me.units, ...view.opponent.units];
    const rows = options.map((o) => {
      const m = /^Assign (\d+) to .*\((\d+), (\d+) Might, (\d+) damage\)$/.exec(o.label) || [];
      const u = all.find((x) => `hit:${x.id}` === o.id);
      const n = +m[1], need = Math.max(1, (+m[3] || 0) - (+m[4] || 0));
      return { o, kills: n >= need, v: u ? u.might : 0 };
    });
    rows.sort((a, b) => (b.kills - a.kills) || (b.v - a.v));
    return rows[0].o.id;
  }

  // a trigger's targets: enemies for a harmful trigger, the best friendly unit for a helpful one
  function triggerTarget(view, options) {
    const name = (options[0].label.split(" targeting ")[0] || "").trim();
    const c = cardByName(name), plan = c && planOf(c);
    const ops = new Set();
    const walk = (pl) => { for (const e of pl?.effects || []) ops.add(e.op); };
    walk(plan); walk(plan?.death); for (const x of Object.values(plan?.on || {})) walk(x); for (const x of plan?.watch || []) walk(x.plan);
    const harm = [...ops].some((x) => HARM.has(x)) && ![...ops].some((x) => HELP.has(x));
    const units = new Map([...view.me.units.map((u) => [u.id, { u, mine: true }]), ...view.opponent.units.map((u) => [u.id, { u, mine: false }])]);
    const score = (o) => {
      const ids = (o.id.slice(4).match(/u(\d+)/g) || []).map((k) => +k.slice(1));
      if (!ids.length) return 0;
      return ids.reduce((n, id) => { const x = units.get(id); if (!x) return n; const good = harm ? !x.mine : x.mine; return n + (good ? 1 : -1) * (1 + x.u.might); }, 0);
    };
    return options.slice().sort((a, b) => score(b) - score(a))[0].id;
  }

  return {
    name: "heuristic",
    choose({ view, kind, options }) {
      const ids = options.map((o) => o.id);
      const pick = (id) => (ids.includes(id) ? id : ids[0]);
      switch (kind) {
        case "main": return pick(main(view, options));
        case "move-with": return pick(moveWith(options));
        case "chain": case "showdown": return pick(bestPlay(view, options, { ownTurn: false }).id);
        case "mulligan": return pick(mulligan(view, options));
        case "assign": return pick(assignHit(view, options));
        case "trigger-target": return pick(triggerTarget(view, options));
        case "optional": return pick("yes");
        case "dig": { const d = options.filter((o) => o.id !== "none"); return d.length ? d[0].id : "none"; }
        case "predict": { const n = (options[0].label.match(/keep (.+) on top/) || [])[1]; const c = n && cardByName(n); return (c?.e || 0) <= 4 ? "keep" : "recycle"; }
        case "discard": {   // the most expensive card
          const hs = options.map((o) => ({ o, h: view.me.hand.find((x) => `x:${x.id}` === o.id) })).sort((a, b) => ((b.h?.cost.e || 0) - (a.h?.cost.e || 0)));
          return hs[0].o.id;
        }
        case "edict": {     // our least valuable
          const us = new Map([...view.me.units, ...view.opponent.units].map((u) => [u.id, u.might]));
          return options.slice().sort((a, b) => (us.get(+a.id.slice(2)) ?? 0) - (us.get(+b.id.slice(2)) ?? 0))[0].id;
        }
        case "banish": return (options.find((o) => o.label.includes(`from ${view.side === 0 ? "B" : "A"}'s trash`)) || options[0]).id;
        case "token-at": {  // to a battlefield we control, else base
          const bf = options.find((o) => o.id !== "at:-1");
          return (bf || options[0]).id;
        }
        case "play-from-trash": return (options.find((o) => o.id !== "none") || options[0]).id;
        default: return ids[0];   // showdown-at, combat-at, recur, ready-rune, banish: the order doesn't change the result much
      }
    },
  };
}
