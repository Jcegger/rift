// What a spell does: phase 3 slice 1 of engine/README.md. `planOf(card)` turns a spell's text into a plan the chain can run: its effects in order,
// and a slot for each unit (or spell) the player chooses as it is played (§355).
// The text is read by `engine/read.mjs`, strictly: a card with a sentence it doesn't read in full has no plan and is never offered
// (`unrunnable(card)` lists the sentences). Not `compile()`, which drops conditions the old solver didn't need.
//
// Test cards may carry a synthetic `fx` instead (the chain tests, so each pins one rule without card data):
//   fx = { op: "damage", n, target: "unit-bf" }           deal n to a unit at a battlefield
//        { op: "recall", target: "friendly-unit-bf" }      recall a friendly unit at a battlefield (§456: not a move)
//        { op: "counter", target: "spell" }                counter a spell on the chain (§426)
//        { op: "draw", n }                                 draw n
import { readSpell, readPermanent, readBattlefield } from "./read.mjs";
import { draw, log, who } from "./state.mjs";
import { ask } from "./ask.mjs";
import { shuffle } from "./rng.mjs";
import { payPlan, pay, onMoved, costOf } from "./turn.mjs";
import { might, kill, bounce, kwN, arrive, toTrash, attach, refreshStatics, trigger, killGear, detachGear } from "./units.mjs";

const SYN = {
  "unit-bf": { who: "unit", kind: "unit", side: "any", where: "bf", choose: true },
  "friendly-unit-bf": { who: "unit", kind: "unit", side: "friendly", where: "bf", choose: true },
  spell: { who: "unit", kind: "spell", side: "any", where: "any", choose: true },
};
const plans = new WeakMap();
// → { effects, slots, why, enters }, or null while the engine can't run the card. A permanent's effects are its play trigger's.
export function planOf(card) {
  if (!plans.has(card)) plans.set(card, build(card));
  const p = plans.get(card);
  return p.why.length ? null : p;
}
// Every reason the engine can't run the card yet: the sentences it doesn't read, in the card's own words.
export const unrunnable = (card) => { planOf(card); return plans.get(card).why; };

function build(card) {
  const plan = { effects: [], slots: [], abilities: [], why: [] };
  if (!/^(Spell|Unit|Gear|Legend|Battlefield)$/.test(card.t)) { plan.why.push(`type ${card.t}`); return plan; }
  if (card.fx) {                                                       // a synthetic test card
    const t = card.fx.target ? SYN[card.fx.target] : null;
    if (t) plan.slots.push(t);
    plan.effects.push({ ...card.fx, target: t, ...(t ? { slot: 0 } : {}) });
    return plan;
  }
  const { effects, why, enters, extra, flow, death = [], on = {}, watch = [], abilities = [], grants = [], empMight = 0, stunMight = 0, bfMight, noPlay, repeat, spellCost, gearDiscount } = card.t === "Spell" ? readSpell(card) : card.t === "Battlefield" ? readBattlefield(card) : readPermanent(card);
  plan.why.push(...why);
  if (death.length) { plan.death = { effects: [], slots: [] }; slot(plan.death, death); }   // a Deathknell is its own little plan (§808.2: each instance triggers separately)
  for (const [ev, es] of Object.entries(on)) { (plan.on ||= {})[ev] = { effects: [], slots: [] }; slot(plan.on[ev], es); }   // each own-event trigger is its own little plan
  if (watch.length) plan.watch = watch.map((w) => { const pl = { effects: [], slots: [] }; slot(pl, w.effects); return { ev: w.ev, nonRecruit: w.nonRecruit, anyPlayer: w.anyPlayer, atBf: w.atBf, plan: pl }; });
  if (grants.length) plan.grants = grants;                             // an Equipment's effect text, given to its unit while attached (§718.3)
  if (repeat) plan.repeat = repeat;                                    // a spell's Repeat cost (§820)
  if (gearDiscount) plan.gearDiscount = gearDiscount;                  // Ornn's Forge
  if (spellCost) plan.spellCost = spellCost;                           // a combat static on spell costs (Vex, Cheerless)
  if (stunMight) plan.stunMight = stunMight;
  if (bfMight) plan.bfMight = bfMight;                                // a battlefield's Might statics on the units here
  if (noPlay) plan.noPlay = true;                                     // "Units can't be played here"
  if (empMight) plan.empMight = empMight;                              // "[Empowered][>] I have +N M." (§828)
  if (flow) plan.flow = flow;                                          // a spell's Flow cost (§829)
  if (extra) plan.extra = extra;                                       // an optional additional cost to play (§363.2)
  if (enters) plan.enters = enters;                                    // a permanent's "I enter ready"; its effects are its play trigger's
  slot(plan, effects);
  // Each activated ability is its own little plan (§377: it goes on the chain like a card, with its own targets, §355).
  for (const [i, ab] of abilities.entries()) {
    const sub = { i, timing: ab.timing, cost: ab.cost, effects: [], slots: [], why: [], ...(ab.empower ? { empower: true } : {}) };
    if (ab.add) sub.add = ab.add; else slot(sub, ab.effects);
    plan.why.push(...sub.why); plan.abilities.push(sub);
  }
  return plan;
}
// A spell played with its Repeat cost paid runs its instructions twice (§820.3), with the second set of targets chosen up front (§820.2.a):
// the plan with its slots and effects doubled, the second copy's effects reading the second copy's slots.
const doubled = new WeakMap();
export function repeated(plan) {
  if (!doubled.has(plan)) {
    const n = plan.slots.length;
    doubled.set(plan, { ...plan, slots: [...plan.slots, ...plan.slots], effects: [...plan.effects, ...plan.effects.map((e) => (e.slot != null ? { ...e, slot: e.slot + n } : { ...e }))] });
  }
  return doubled.get(plan);
}
// Effects into a plan: one slot per chosen target, "each" effects pick their units as they resolve.
function slot(plan, effects) {
  for (const e of effects) {
    if (e.target?.who === "subject") plan.effects.push({ ...e, subj: true });             // the unit whose event triggered this (Vex's "it")
    else if (e.target?.who === "self") plan.effects.push({ ...e, self: true });                // "me": the source, no slot
    else if (e.target?.who === "each") plan.effects.push({ ...e, each: true });
    else if (e.target?.ref) plan.effects.push({ ...e, slot: plan.slots.length - 1 });      // "it": the last unit chosen
    else if (e.target) { plan.slots.push(e.target); plan.effects.push({ ...e, slot: plan.slots.length - 1 }); }
    else plan.effects.push(e);
  }
  if (plan.slots.length > 2) plan.why.push("more than two targets");
}

// ── targets ─────────────────────────────────────────────────────────────────────────────
const units = (s) => s.players.flatMap((p) => p.units);
const unitById = (s, id) => units(s).find((u) => u.id === id) || null;

// Does this unit fit what the spec asks, for a spell controlled by `ctrl` (§358.1 when played, §359.3.e.2 when it resolves)?
// `from`: the battlefield a card played from facedown came from; a chosen target must be there (§811.1.d.2–3), unless the spec
// is "in a base", which can never be (§811.1.d.2: "unless it explicitly restricts targeting in such a way that makes this impossible").
function fits(spec, ctrl, u, from, here) {
  if (spec.where === "here" && u.at !== here) return false;      // "an enemy unit here": at the source's battlefield (a unit in base is "here" only if the source is)
  if (from != null && spec.where !== "base" && u.at !== from) return false;
  if (spec.side === "friendly" && u.owner !== ctrl) return false;
  if (spec.side === "enemy" && u.owner === ctrl) return false;
  if (spec.where === "bf" && u.at < 0) return false;
  if (spec.where === "base" && u.at >= 0) return false;
  if (spec.tag && !(u.card.g || []).includes(spec.tag)) return false;
  if (spec.other && u.at === here) return false;                // "at another location": not where the source is
  if (spec.stunned && !u.stun) return false;
  if (spec.moved && !u.movedT) return false;                     // "that moved this turn": any move, the Standard Move or an effect's (§451)
  if (spec.attacking && u.role !== "attacker") return false;
  if (spec.defending && u.role !== "defender") return false;
  if (spec.without && new RegExp(`\\[${spec.without}(?:\\s+\\d+)?\\]`, "i").test(u.card.x || "")) return false;
  if (spec.max != null && might(u) > spec.max) return false;
  if (spec.min != null && might(u) < spec.min) return false;
  return true;
}

// A unit that left the board is not the same object, even if it came back (§359.3.e.4: it gets a new id when it does).
function legal(s, spec, ctrl, ref, selfId, from, here) {
  if (ref.kind === "none") return NONE;
  if (spec.kind === "bf") return ref.kind === "bf" && bfFits(s, spec, ctrl, ref.at) ? { bf: ref.at } : null;
  if (spec.kind === "gear") return s.players.flatMap((p) => p.gear).find((g) => g.id === ref.id && (spec.side === "any" || (spec.side === "friendly") === (g.owner === ctrl))) || null;
  if (spec.kind === "spell") return s.chain.find((i) => i.id === ref.id && spellFits(s, spec, ctrl, i, selfId)) || null;     // a trigger or an ability isn't a spell   // §355.9.c: never itself
  if (ref.kind === "group") {                                                    // the units still there and still fitting; none left is a mistarget
    const us = ref.ids.map((id) => unitById(s, id)).filter((u) => u && u.at !== undefined && fits(spec, ctrl, u, from, here));
    return us.length ? us : null;
  }
  const u = unitById(s, ref.id);
  return u && u.at !== undefined && fits(spec, ctrl, u, from, here) ? u : null;
}

// Every non-empty set of 1 to `max` of the items (in their order).
function subsets(items, max) {
  const out = [];
  const go = (i, cur) => { if (cur.length) out.push(cur); if (cur.length >= max) return; for (let j = i; j < items.length; j++) go(j + 1, [...cur, items[j]]); };
  go(0, []);
  return out;
}

// A chosen battlefield: "where you have units" or "you control" (re-read as the spell resolves, like a unit's conditions).
const bfFits = (s, spec, ctrl, j) => (spec.cond === "any" ? true : spec.cond === "control" ? s.bfs[j].ctrl === ctrl : s.players[ctrl].units.some((u) => u.at === j));
// A chain item a counter may choose: a spell (§355.9.c: never itself), within Defy's cost limits; Not So Fast also takes abilities and triggers,
// but only an enemy's, and only one that chose one of the caster's units or gear.
const refsMine = (s, ctrl, i) => (i.targets || []).some((r) => (r.kind === "unit" ? [r.id] : r.kind === "group" ? r.ids : []).some((id) => unitById(s, id)?.owner === ctrl) || (r.kind === "gear" && s.players.some((p) => p.gear.some((g) => g.id === r.id && g.owner === ctrl))));
function spellFits(s, spec, ctrl, i, selfId) {
  if (i.id === selfId) return false;
  if (!spec.abilities && (i.trigger || i.ability)) return false;
  if (spec.enemySrc && i.ctrl === ctrl) return false;
  if (spec.choosesMine && !refsMine(s, ctrl, i)) return false;
  if (spec.maxE != null && (i.card.e || 0) > spec.maxE) return false;
  if (spec.maxP != null && (i.card.p || 0) > spec.maxP) return false;
  return true;
}
const NONE = { none: true };     // "up to one gear" chosen as none: nothing to do, and not a mistarget
function candidates(s, ctrl, spec, selfId, from, here) {
  if (spec.kind === "gear") {
    const gs = s.players.flatMap((p) => p.gear.map((g) => ({ g }))).filter(({ g }) => (spec.side === "any" || (spec.side === "friendly") === (g.owner === ctrl)));
    const out = gs.map(({ g }) => ({ key: `r${g.id}`, label: `${who(g.owner)}'s ${g.card.n} (${g.id})`, ref: { kind: "gear", id: g.id } }));
    return spec.optionalTarget ? [...out, { key: "none", label: "no gear", ref: { kind: "none" } }] : out;
  }
  if (spec.kind === "bf") return s.bfs.map((_, j) => j).filter((j) => bfFits(s, spec, ctrl, j)).map((j) => ({ key: `f${j}`, label: s.bfs[j].name, ref: { kind: "bf", at: j } }));
  if (spec.kind === "spell") return s.chain.filter((i) => spellFits(s, spec, ctrl, i, selfId)).map((i) => ({ key: `i${i.id}`, label: `${who(i.ctrl)}'s ${i.card.n}`, ref: { kind: "spell", id: i.id } }));
  const name = (u) => `${who(u.owner)}'s ${u.card.n} (${u.id})`, place = (j) => (j < 0 ? "base" : s.bfs[j].name);
  // A move must change the unit's location (a unit already there isn't moved), so a unit that can't go anywhere isn't offered.
  const mover = (u) => !spec.dest || (spec.dest === "any" || spec.dest === "chosen" ? true : u.at >= 0);
  const hidden = (u) => u.owner !== ctrl && (u.mods || []).some((m) => m.protect);       // "can't be chosen by enemy spells and abilities"
  const pinned = (u) => spec.dest && u.owner === ctrl && (u.mods || []).some((m) => m.noMove);   // "They can't move it this turn" (Vex, Apathetic) binds its owner's moves
  const fit = units(s).filter((u) => fits(spec, ctrl, u, from, here) && mover(u) && !hidden(u) && !pinned(u));
  const out0 = (cs) => (spec.optionalTarget ? [...cs, { key: "none", label: "no unit", ref: { kind: "none" } }] : cs);
  const loc = (u) => (u.at >= 0 ? `b${u.at}` : `base${u.owner}`);         // "at the same location": a base is its owner's own
  if (spec.who === "group") return subsets(fit, spec.upTo).filter((us) => !spec.sameLoc || us.every((u) => loc(u) === loc(us[0]))).map((us) => ({ key: `g${us.map((u) => u.id).join("+")}`, label: us.map(name).join(", "), ref: { kind: "group", ids: us.map((u) => u.id) } }));
  if (spec.dest === "any") {                                                      // the unit and where it goes: chosen together as the spell is played
    return fit.flatMap((u) => [-1, ...s.bfs.map((_, j) => j)].filter((j) => j !== u.at)
      .map((j) => ({ key: `u${u.id}>${j}`, label: `${name(u)} to ${place(j)}`, ref: { kind: "unit", id: u.id, dest: j } })));
  }
  return out0(fit.map((u) => ({ key: `u${u.id}`, label: name(u), ref: { kind: "unit", id: u.id } })));
}

// Every legal choice of targets as the spell is played (§355): one entry with none when it has no target; none at all when a
// slot has no legal choice, so it can't be played (§358.1). Two instructions may choose one unit (Falling Star: docs/fundamentals.md).
export function targetsFor(s, side, plan, selfId, from, here) {
  if (!plan.slots.length) return [{ key: "-", label: "", refs: [] }];
  let acc = [{ keys: [], labels: [], refs: [] }];
  for (const spec of plan.slots) {
    const cs = candidates(s, side, spec, selfId, from, here);
    const at = (r) => unitById(s, r.id)?.at;
    acc = acc.flatMap((x) => cs.filter((c) => (!spec.sameBf || at(c.ref) === at(x.refs.at(-1))) && (!spec.distinct || c.ref.id > x.refs.at(-1).id) && (!spec.linkBf || c.ref.kind === "none" || (at(c.ref) === x.refs.findLast((r) => r.kind === "bf")?.at) === (spec.linkBf === "at"))).map((c) => ({ keys: [...x.keys, c.key], labels: [...x.labels, c.label], refs: [...x.refs, c.ref] })));
  }
  // Deflect (§809.1.c): each time an opponent's spell or ability chooses a unit with Deflect N, it costs N more Power, of any Domain
  // (§356.2.a.2). Two instructions choosing one unit pay twice. A choice the side can't afford isn't offered.
  const tax = (refs) => refs.reduce((n, r) => n + (r.kind === "group" ? r.ids : r.kind === "unit" ? [r.id] : []).reduce((m, id) => { const u = unitById(s, id); return m + (u && u.owner !== side ? kwN(u, "Deflect") : 0); }, 0), 0);
  return interchangeable(s, acc.map((x) => ({ key: x.keys.join(","), label: ` targeting ${x.labels.join(" and ")}`, refs: x.refs, tax: tax(x.refs) })));
}

// Two target choices that differ only by swapping units in the same state (same card, owner, place, Might, damage, buffs, attached gear:
// a pile of identical Recruits) are one move: keep the first. Bellows Breath's Repeat chose up to three units twice, which gave
// 15,353 options on a board of tokens. Exact: the swap is a permutation of identical units, so every outcome is the same.
function unitSig(s, id) {
  const u = unitById(s, id); if (!u) return `?${id}`;
  try { return JSON.stringify([u.card.c ?? u.card.n, u.owner, u.at, u.damage || 0, u.ready, !!u.stun, !!u.buff, might(u), u.mods || [], s.players.flatMap((p) => p.gear).filter((g) => g.on === u.id).map((g) => g.card.n)]); } catch { return `#${id}`; }
}
function interchangeable(s, opts) {
  if (opts.length < 2) return opts;
  const seen = new Set(), out = [];
  for (const o of opts) {
    const first = new Map(), key = o.refs.map((r) => (r.kind === "unit" || r.kind === "group" ? { ...r, ids: r.kind === "unit" ? [r.id] : r.ids } : r)).map((r) => {
      if (!r.ids) return JSON.stringify(r);
      return (r.kind === "unit" ? "u" : "g") + (r.dest != null ? `>${r.dest}` : "") + r.ids.map((id) => { const sg = unitSig(s, id); if (!first.has(id)) first.set(id, `${sg}#${[...first.keys()].filter((k) => unitSig(s, k) === sg).length}`); return first.get(id); }).sort().join("|");
    }).join("/") + `$${o.tax}`;
    if (!seen.has(key)) { seen.add(key); out.push(o); }
  }
  return out;
}

// ── resolving (§340.1, §359.3) ──────────────────────────────────────────────────────────
// The newest item resolves and its card goes to its owner's trash. A chosen target that no longer fits makes the instructions
// that use it Ignored (§359.3.e.5–7); the spell still counts as played (§359.3.e.10). Damage is only marked here: the cleanup
// after the resolution kills (§321.1, §323.4).
export async function resolve(s, players, item) {
  const plan = item.plan || planOf(item.card), n = item.card.n;
  const objs = plan.slots.map((spec, i) => (item.targets[i] ? legal(s, spec, item.ctrl, item.targets[i], item.id, item.from, item.srcAt) : null));
  let ignored = false, declined = false;
  for (const e of plan.effects) {
    if (e.op === "choose") continue;
    if (e.op === "swapMight") {                                         // both Mights are read as it resolves; the unit with more gets -d, the other +d (this turn)
      const a = objs[e.slot - 1], b = objs[e.slot];
      if (!a || !b) { ignored = true; continue; }                       // §359.3.e.12: a unit that left reads null, so no swap
      const d = might(a) - might(b);
      (a.mods ||= []).push({ n: -d, until: "turn" }); (b.mods ||= []).push({ n: d, until: "turn" });
      log(s, `${n} swaps the Might of ${a.card.n} and ${b.card.n}`); refreshStatics(s);
      continue;
    }
    if (e.op === "atEnd") { if (s.phase !== "ending") (s.atEnd ||= []).push({ card: item.card, owner: item.owner, ctrl: item.ctrl, plan: { effects: e.then, slots: [] } }); continue; }
    if (e.op === "readyRunes") {                                        // "ready up to N runes": exhausted ones, the controller picking among domains when it matters
      const p = s.players[item.ctrl];
      for (let i = 0; i < e.n; i++) {
        const ex = p.runes.filter((r) => !r.ready); if (!ex.length) break;
        const doms = [...new Set(ex.map((r) => r.d))];
        const d = doms.length === 1 ? doms[0] : (await ask(s, players, item.ctrl, "ready-rune", doms.map((x) => ({ id: `rd:${x}`, label: `${n}: ready a ${x} rune`, d: x })))).d;
        ex.find((r) => r.d === d).ready = true;
      }
      log(s, `${n}: ${who(item.ctrl)} readies runes`); continue;
    }
    if (e.op === "drawPerBf") {                                         // Seat of Power: the battlefields its controller controls, other than this one
      const k = s.bfs.filter((b, j) => j !== item.srcAt && b.ctrl === item.ctrl).length;
      if (k) { draw(s, item.ctrl, k); log(s, `${n}: ${who(item.ctrl)} draws ${k}`); }
      continue;
    }
    if (e.op === "playFromTrash") {                                     // Fizz, Trickster: a spell from the trash for no Energy (its Power is paid); it is Recycled after it resolves
      const p = s.players[item.ctrl], cands = [];
      for (const c of p.trash) {
        if (c.card.t !== "Spell" || (c.card.e || 0) > e.maxE) continue;
        const pl = planOf(c.card); if (!pl || pl.flow) continue;
        const k = costOf(c.card);
        for (const g of targetsFor(s, item.ctrl, pl, c.id)) { const pp = payPlan(p, 0, k.dom, k.q, g.tax || 0); if (pp) cands.push({ c, g, pp }); }
      }
      if (!cands.length) continue;
      const o = await ask(s, players, item.ctrl, "play-from-trash", [...cands.map((x) => ({ id: `fz:${x.c.id}:${x.g.key}`, label: `${n}: play ${x.c.card.n} from the trash${x.g.label}`, x })), { id: "none", label: `${n}: play nothing` }]);
      if (!o.x) continue;
      const { c, g, pp } = o.x; pay(p, pp); p.trash.splice(p.trash.indexOf(c), 1);
      s.chain.push({ id: c.id, card: c.card, owner: c.owner, ctrl: item.ctrl, targets: g.refs, recycle: true });
      log(s, `${who(item.ctrl)} plays ${c.card.n} from the trash (${n})`);
      continue;
    }
    if (e.op === "recurGear") {                                         // Aspiring Engineer: a gear from its controller's trash to their hand, chosen as it resolves
      const p = s.players[item.ctrl], gs = p.trash.filter((c) => c.card.t === "Gear");
      if (gs.length) {
        const o = gs.length === 1 ? { c: gs[0] } : await ask(s, players, item.ctrl, "recur", gs.map((c) => ({ id: `rg:${c.id}`, label: `${n}: return ${c.card.n} to hand`, c })));
        p.trash.splice(p.trash.indexOf(o.c), 1); p.hand.push({ id: s.nid++, card: o.c.card, owner: item.ctrl }); log(s, `${n}: ${who(item.ctrl)} returns ${o.c.card.n} to hand`);
      }
      continue;
    }
    if (e.op === "gainXp") { s.players[item.ctrl].xp = (s.players[item.ctrl].xp || 0) + e.n; log(s, `${n}: ${who(item.ctrl)} gains ${e.n} XP`); continue; }
    if (e.op === "revealHand") { const o = 1 - item.ctrl; (s.known ||= [null, null])[item.ctrl] = { turn: s.turn, hand: s.players[o].hand.map((c) => c.card.n) }; log(s, `${n}: ${who(o)} reveals their hand`); continue; }
    if (e.op === "lookDown") { (s.lookDown ||= [false, false])[item.ctrl] = true; continue; }
    if (e.op === "edict") {                                             // "Each player kills one of their units|gear": chosen as it resolves
      for (const side of [item.ctrl, 1 - item.ctrl]) {
        if (e.skipCtrlIfPaid && item.paid && side === item.ctrl) continue;
        const p = s.players[side], pool = e.kind === "units" ? p.units : p.gear;
        if (!pool.length) continue;
        const pick = pool.length === 1 ? pool[0] : (await ask(s, players, side, "edict", pool.map((x) => ({ id: `k:${x.id}`, label: `${n}: kill ${who(x.owner)}'s ${x.card.n} (${x.id})`, obj: x })))).obj;
        if (e.kind === "units") kill(s, pick); else killGear(s, pick);
      }
      continue;
    }
    if (e.op === "killThis") {                                          // Deploy (§830.1.b): "When an opponent holds here, kill this"
      const g = s.players[item.owner].gear, x = g.find((y) => y.id === item.src);
      if (x) { g.splice(g.indexOf(x), 1); toTrash(s, x); log(s, `${x.card.n} dies`); }
      continue;
    }
    if (e.op === "onDamage") { (s.delayed ||= []).push({ ev: "damage", unit: null, plan: { effects: [{ op: "killUnit" }], slots: [] }, card: item.card, owner: item.owner, ctrl: item.ctrl }); log(s, `${n}: any unit that takes damage this turn is killed`); continue; }
    if (e.op === "killUnit") { const x = units(s).find((y) => y.id === item.src); if (x) kill(s, x); continue; }
    if (e.op === "empowerThis") {                                       // §827: the source, if it is still there (a unit or the legend); binary (§442.1.a)
      const p = s.players[item.owner], x = p.units.find((y) => y.id === item.src) || (p.legend.id === item.src ? p.legend : null);
      if (x && !x.emp) { x.emp = true; log(s, `${n}: ${x.card.n} is Empowered`); }
      continue;
    }
    if (e.op === "returnThis") {                                        // "return this to its owner's hand" (The Good Stuff): needs the gear still on the board
      const g = s.players[item.owner].gear.find((y) => y.id === item.src);
      if (g) { s.players[item.owner].gear.splice(s.players[item.owner].gear.indexOf(g), 1); s.players[item.owner].hand.push({ id: g.id, card: g.card, owner: g.owner }); log(s, `${g.card.n} returns to hand`); }
      continue;
    }
    if (e.op === "counter" && e.unlessE) {                              // "unless its controller pays": they may pay as it resolves; runes only, like "you may pay" above
      const t = objs[e.slot];
      if (!t) { ignored = true; continue; }
      const p = s.players[t.ctrl], pp = payPlan(p, e.unlessE, "rainbow", 0);
      if (pp) {
        const o = await ask(s, players, t.ctrl, "optional", [{ id: "yes", label: `${n}: pay [e${e.unlessE}] so ${t.card.n} isn't countered` }, { id: "no", label: `${n}: let ${t.card.n} be countered` }]);
        if (o.id === "yes") { pay(p, pp); log(s, `${who(t.ctrl)} pays ${e.unlessE} Energy: ${t.card.n} isn't countered`); continue; }
      }
      run(s, item, e, t, n); refreshStatics(s); continue;
    }
    if (e.ifWas) {                                                      // "If it was an enemy|a friendly unit": the spell's chosen unit, by who controlled it
      const was = objs[plan.slots.length - 1];
      if (!was || Array.isArray(was) || (e.ifWas === "enemy") !== (was.owner !== item.ctrl)) continue;
    }
    if (e.ifGear != null && s.players[item.ctrl].gear.length < e.ifGear) continue;           // "if you control N or more other gear" (the unit itself isn't gear)
    if (e.ifUnitsAt != null && units(s).filter((u) => u.at === objs.findLast((o) => o && o.bf != null)?.bf).length < e.ifUnitsAt) continue;
    if (e.ifDisc && item.discType !== e.ifDisc) continue;               // "based on the discarded card's type" (Hwei)
    if (e.chained && declined) continue;                                // the rest of a "you may …, then …" sentence goes with its first part
    if (e.optional) {                                                   // "you may": the controller decides as it resolves (§383.3.a)
      declined = true;
      const p = s.players[item.ctrl], plan = e.payE ? payPlan(p, e.payE, "rainbow", 0) : null;
      if (e.payE && !plan) continue;                                    // can't pay (runes only: no Adds mid-resolution yet), so nothing to decide
      const o = await ask(s, players, item.ctrl, "optional", [{ id: "yes", label: `${n}: ${e.payE ? `pay [e${e.payE}] and ` : ""}do it` }, { id: "no", label: `${n}: skip it` }]);
      if (o.id === "no") continue;
      declined = false;
      if (plan) { pay(p, plan); log(s, `${who(item.ctrl)} pays ${e.payE} Energy for ${n}`); }
    }
    let us = [];
    if (e.subj) { const x = units(s).find((y) => y.id === item.subject); us = x ? [x] : []; }
    else if (e.self) { const x = units(s).find((y) => y.id === item.src); us = x ? [x] : []; }
    else if (e.each) us = units(s).filter((u) => fits(e.target, item.ctrl, u, undefined, e.target.bfRef ? objs.findLast((o) => o && o.bf != null)?.bf ?? -2 : item.srcAt));
    else if (e.slot != null) { const t = objs[e.slot]; if (t === NONE) continue; if (!t) { ignored = true; continue; } us = Array.isArray(t) ? t : [t]; }
    const chosenBf = objs.slice(0, e.slot ?? objs.length).findLast((o) => o && o.bf != null)?.bf;        // the battlefield an earlier "Choose a battlefield" picked
    if (e.needBanish) {                                                 // the cost-like first half of "banish a card from any trash to …"
      if (!us.length) continue;
      const pool = s.players.flatMap((pl, side) => pl.trash.map((c) => ({ c, side })));
      if (!pool.length) continue;
      const o = pool.length === 1 ? { pick: pool[0] } : await ask(s, players, item.ctrl, "banish", pool.map((x) => ({ id: `bn:${x.c.id}`, label: `${n}: banish ${x.c.card.n} from ${who(x.side)}'s trash`, pick: x })));
      const { c, side } = o.pick; s.players[side].trash.splice(s.players[side].trash.indexOf(c), 1); s.players[side].banish.push(c); log(s, `${n}: banishes ${c.card.n} from ${who(side)}'s trash`);
    }
    const to = e.op === "move" ? (e.toBf ? chosenBf : e.target.dest === "base" ? -1 : item.targets[e.slot]?.dest) : undefined;     // chosen as it was played, not a target
    for (const u of us) { run(s, item, e, u, n, to); refreshStatics(s); }
    if (e.op === "draw") { draw(s, item.ctrl, e.n); log(s, `${who(item.ctrl)} draws ${e.n}`); }       // §414
    if (e.op === "discard") await discard(s, players, item, e.n);
    if (e.op === "reveal") {                                            // reveal the top card: the type wanted goes to hand, else it is recycled (§417)
      const p = s.players[item.ctrl], c = p.deck.shift();
      if (c) { const hit = c.card.t === e.type; if (hit) p.hand.push(c); else if (e.keep) p.deck.unshift(c); else p.deck.push(c); log(s, `${n}: ${who(item.ctrl)} reveals ${c.card.n}${hit ? " and draws it" : e.keep ? " and leaves it on top" : " and recycles it"}`); }
    }
    if (e.op === "predict") {                                           // §437.1: look at the top card; it stays on top or is Recycled (to the bottom, §417)
      const p = s.players[item.ctrl], top = p.deck[0];
      if (top) {
        const o = await ask(s, players, item.ctrl, "predict", [{ id: "keep", label: `${n}: keep ${top.card.n} on top` }, { id: "recycle", label: `${n}: recycle ${top.card.n}` }]);
        if (o.id === "recycle") { p.deck.push(p.deck.shift()); log(s, `${who(item.ctrl)} predicts: recycles the top card`); } else log(s, `${who(item.ctrl)} predicts: keeps the top card`);
      }
    }
    if (e.op === "dig") await dig(s, players, item, e);
    if (e.op === "token") await playTokens(s, players, item, e, e.forIt ? objs[e.slot]?.owner : item.ctrl);
    if (e.op === "channel") {                                           // §487-style Channel: the top rune of the Rune Deck enters exhausted
      const side = objs[e.slot]?.owner, p = s.players[side];
      for (let i = 0; i < e.n && p.runeDeck.length; i++) p.runes.push({ id: s.nid++, d: p.runeDeck.shift(), ready: false });
      log(s, `${n}: ${who(side)} channels ${e.n} exhausted`);
    }
    if (e.op === "score") { s.players[item.ctrl].score += e.n; log(s, `${n}: ${who(item.ctrl)} scores ${e.n}`); }   // §473.1.a.1: not bound by the Final Point rule
  }
  if (ignored) log(s, `${n} mistargets: ignored (§359.3.e.5)`);
  if (!item.trigger && !item.ability) s.players[item.owner][item.flow ? "banish" : item.recycle ? "deck" : "trash"].push({ id: item.id, card: item.card, owner: item.owner });   // a Flow spell is banished instead (§829.1.b.1); a trigger or an ability has no card to bin (§377.3.a.1)
}

// "Discard N" (the controller picks the cards from their hand as it resolves; with fewer in hand, as many as they can).
async function discard(s, players, item, n) {
  const side = item.ctrl, p = s.players[side];
  for (let i = 0; i < n && p.hand.length; i++) {
    const o = await ask(s, players, side, "discard", p.hand.map((c) => ({ id: `x:${c.id}`, label: `${item.card.n}: discard ${c.card.n}`, c })));
    p.hand.splice(p.hand.indexOf(o.c), 1); p.trash.push({ id: o.c.id, card: o.c.card, owner: side }); item.discType = o.c.card.t;
    log(s, `${who(side)} discards ${o.c.card.n}`);
  }
}

// "Look at the top N cards of your Main Deck. You may reveal <a card that fits> from among them and draw it. Recycle the rest."
// The controller picks one fitting card or none (§383.3.a.3: decided on resolution); the rest go to the bottom of the deck in a random order (§417.5).
async function dig(s, players, item, e) {
  const side = item.ctrl, p = s.players[side], n = item.card.n, top = p.deck.splice(0, e.n);
  if (!top.length) return;
  log(s, `${n}: ${who(side)} looks at the top ${top.length}`);
  const fit = top.filter((c) => e.types.includes(c.card.t) && (e.maxE == null || (c.card.e || 0) <= e.maxE) && (e.maxP == null || (c.card.p || 0) <= e.maxP));
  if (fit.length) {
    const o = await ask(s, players, side, "dig", [...fit.map((c) => ({ id: `d:${c.id}`, label: `${n}: reveal ${c.card.n} and draw it`, c })), { id: "none", label: `${n}: take none` }]);
    if (o.c) { top.splice(top.indexOf(o.c), 1); p.hand.push(o.c); log(s, `${who(side)} reveals ${o.c.card.n} and draws it`); }
  }
  p.deck.push(...shuffle(s, top));
  if (top.length) log(s, `${who(side)} recycles ${top.length}`);
}

// Tokens are created as they are played (§440.2.c) and, being permanents, resolve at once (§337.2). With no place named, each
// goes where its controller picks among base and the battlefields they control (§355.2.a; Vanguard Armory: "You may play them to
// different locations"); a hidden card's tokens must enter at its battlefield (FAQ, Hidden: "you must choose to have that unit
// enter the board at that battlefield"). "here" is where the source is now, or was when it left the board.
async function playTokens(s, players, item, e, side = item.ctrl) {
  const p = s.players[side];
  for (let i = 0; i < e.n; i++) {
    const tk = { id: s.nid++, card: e.token, owner: side, ready: e.ready };
    if (e.token.t === "Gear") { p.gear.push(tk); log(s, `${who(side)} plays a ${e.token.n} token${e.ready ? "" : " exhausted"}`); continue; }
    let at = -1;
    if (e.place === "here") { const src = units(s).find((u) => u.id === item.src); at = src ? src.at : item.srcAt ?? -1; }
    if (at >= 0 && planOf(s.bfs[at].card)?.noPlay) { log(s, `${item.card.n}: units can't be played here`); continue; }   // "Units can't be played here" (a token is played)
    if (e.place === "choose") {
      const places = item.from != null ? [item.from] : [-1, ...s.bfs.map((_, j) => j).filter((j) => s.bfs[j].ctrl === side && !planOf(s.bfs[j].card)?.noPlay)];
      const o = await ask(s, players, side, "token-at", places.map((j) => ({ id: `at:${j}`, label: `Play the ${e.token.n} to ${j < 0 ? "your base" : `battlefield ${j} (${s.bfs[j].name})`}`, at: j })));
      at = o.at;
    }
    Object.assign(tk, { at: -1, damage: 0 }); p.units.push(tk); arrive(s, tk, at);
    log(s, `${who(side)} plays a ${e.token.n} to ${at < 0 ? "base" : s.bfs[at].name}${e.ready ? " ready" : ""}`);
  }
}

function run(s, item, e, t, n, to) {
  const mod = (m) => { (t.mods ||= []).push(m); };
  if (e.ifMax != null && might(t) > e.ifMax) return;                                                         // "… if it has N M or less": read now, after what came before
  switch (e.op) {
    case "onWin": (s.delayed ||= []).push({ ev: "win", unit: t.id, plan: { effects: e.then, slots: [] }, card: item.card, owner: item.owner, ctrl: item.ctrl }); break;     // "When it wins a combat this turn"
    case "onDie": (s.delayed ||= []).push({ ev: "die", unit: t.id, plan: { effects: e.then, slots: [] }, card: item.card, owner: item.owner, ctrl: item.ctrl }); break;
    case "disempower": if (t.emp) { t.emp = false; log(s, `${n} disempowers ${t.card.n}`); } break;           // §443
    case "damage": t.damage = (t.damage || 0) + e.n; log(s, `${n} deals ${e.n} to ${t.card.n}`); if (e.n > 0) trigger(s, "damage", t); break;       // §418.1.b, §418.1.e
    case "kill":
      if (t.card.t === "Gear") killGear(s, t);                                                         // §429: a gear dies like a unit does
      else kill(s, t);
      break;
    case "drawCtrl": draw(s, t.owner, e.n); log(s, `${n}: ${who(t.owner)} draws ${e.n}`); break;     // "Its controller draws N": the unit's controller, even if it just died
    case "attach": { const g = s.players[item.owner].gear.find((x) => x.id === item.src); if (g) attach(s, g, t); break; }   // §435: needs the gear still on the board                                                                          // §429.1
    case "stun": if (!t.stun) { t.stun = true; log(s, `${n} stuns ${t.card.n}`); } break;                      // §424.1.a.1: not again
    case "buff": if (!t.buff) { t.buff = true; log(s, `${n} buffs ${t.card.n}`); } break;                      // §427.1.b.1: one at most
    case "might": {                                                                                          // §475 layers aside, a +/- Might grant
      let d = e.n;
      if (e.floor != null && d < 0) d = Math.min(0, Math.max(d, e.floor - might(t)));                                      // "to a minimum of N M"
      mod({ n: d, until: e.until }); if (e.keyword) mod({ kw: e.keyword, kn: e.kn, until: e.until });
      log(s, `${n} gives ${t.card.n} ${d >= 0 ? "+" : ""}${d} Might`); break;
    }
    case "baseMight": mod({ base: e.n, until: "turn" }); log(s, `${n} makes ${t.card.n}'s base Might ${e.n}`); break;
    case "protect": mod({ protect: true, until: "turn" }); log(s, `${n}: ${t.card.n} can't be chosen by enemy spells and abilities`); break;
    case "keyword": for (const k of e.keywords || [e.keyword]) mod({ kw: k, kn: e.n ?? 1, until: e.until }); log(s, `${n} gives ${t.card.n} ${(e.keywords || [e.keyword]).join(", ")}`); break;
    case "bounce": if (t.card) { bounce(s, t); log(s, `${n} returns ${t.card.n} to hand`); } break;
    case "recall": t.at = -1; log(s, `${n} recalls ${t.card.n}`); break;                                      // §456: not a move
    case "move":                                                                                             // §451: a move by an effect; no exhaust (§144.2 is the Standard Move's cost)
      if (e.ready) t.ready = true;                                                                           // "and ready it" is its own instruction: done even when the move is negated (FAQ, Ride the Wind)
      if (to != null && t.at !== to) {
        log(s, `${n} moves ${t.card.n} to ${to < 0 ? "base" : s.bfs[to].name}`);
        arrive(s, t, to); onMoved(s, t);                                                                                   // §190.3.a.1: arriving at a battlefield its side doesn't control applies Contested
      }
      break;
    case "swapPlaces": {                                                                                     // Tideturner: the source and the chosen unit trade locations (§451: both are moves)
      const me = units(s).find((x) => x.id === item.src);
      if (me && me.at !== undefined && t.at !== me.at) {
        const a = me.at, b = t.at; log(s, `${n}: ${me.card.n} and ${t.card.n} swap places`);
        arrive(s, me, b); arrive(s, t, a); onMoved(s, me); onMoved(s, t);
      }
      break;
    }
    case "noMove": mod({ noMove: true, until: "turn" }); log(s, `${n}: ${t.card.n} can't be moved this turn`); break;
    case "detach": if (t.on != null && /\[Equip\]/.test(t.card.x || "")) { detachGear(s, t); log(s, `${n} detaches ${t.card.n}`); } break;      // an Equipment lets go of its unit (§435.1)
    case "ready": t.ready = true; break;                                                                     // §416.1.b: already ready, nothing happens
    case "exhaust": t.ready = false; break;                                                                  // §415.1.b
    case "heal": t.damage = 0; break;                                                                        // §419.1
    case "counter":                                                                                          // §426.1.a: cleared from the chain, to the trash; no refund (§426.1.c)
      s.chain.splice(s.chain.indexOf(t), 1);
      if (!t.trigger && !t.ability) s.players[t.owner][t.flow ? "banish" : "trash"].push({ id: t.id, card: t.card, owner: t.owner });      // an ability has no card to bin
      log(s, `${n} counters ${t.card.n}`); break;
  }
}
