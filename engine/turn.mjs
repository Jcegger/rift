// The turn loop: setup, the six phases (§315–317), paying (§164, §357), the options a player may choose from, scoring (§471–473),
// cleanup (§323), the chain (§327–340), showdowns (§342–348) and combat (§461–468). Phase 2 of engine/README.md.
//
// A player is `{ choose({ view, kind, options }) → option id }` (sync or async). Every decision goes through `ask`, which
// accepts only an offered id, so a player (random, heuristic or an agent) can only ever make a legal move.
import { VICTORY, other, unitsAt, log, draw, who } from "./state.mjs";
import { next, shuffle } from "./rng.mjs";
import { planOf, targetsFor, resolve, repeated } from "./effects.mjs";
import { ask } from "./ask.mjs";
import { might, strike, kill, hasKw, expire, arrive, toTrash, refreshStatics, trigger, killGear } from "./units.mjs";
const ANY = "rainbow";
const HIDDEN = /(^|\n)\s*\[Hidden\]/i;
export { ask, might, kill };

const MAX_HAND_SETASIDE = 2;   // §117: set aside up to 2 cards at the mulligan

// ── paying (§164.2, §357): Energy by exhausting ready runes, Power by recycling runes of the cost's domain ──────────────
// "max(E, P) runes on the board, at least E of them READY": a rune exhausted for Energy may then be recycled for Power.
// `x` more Power of any Domain (a Deflect tax, §809.1.c.1) comes from runes the domain Power doesn't use.
export function payPlan(p, e, dom, q, x = 0) {
  const ready = p.runes.filter((r) => r.ready);
  if (ready.length < e) return null;
  const any = !dom || dom === "rainbow";
  const matches = p.runes.filter((r) => any || r.d === dom);
  if (matches.length < q || p.runes.length < q + x) return null;
  // Exhaust for Energy the runes Power will need least (not of the cost's domain) first.
  const order = ready.slice().sort((a, b) => (!any && a.d === dom) - (!any && b.d === dom));
  const spent = new Set(order.slice(0, e));
  // Recycle runes that are already exhausted first (spent or not ready), so the ready ones stay for later plays.
  const pool = matches.slice().sort((a, b) => (spent.has(b) || !b.ready) - (spent.has(a) || !a.ready));
  const recycle = pool.slice(0, q);
  if (x) {
    const rest = p.runes.filter((r) => !recycle.includes(r)).sort((a, b) => (spent.has(b) || !b.ready) - (spent.has(a) || !a.ready));
    recycle.push(...rest.slice(0, x));
  }
  return { spent, recycle };
}
export function pay(p, plan) {
  for (const r of plan.spent) r.ready = false;
  for (const r of plan.recycle) { p.runes.splice(p.runes.indexOf(r), 1); p.runeDeck.push(r.d); }
  for (const a of plan.adds || []) {                                  // an Add's {T} (§430.2: it finalizes and resolves at once), and a Gold's "Kill this"
    a.obj.ready = false;
    if (a.ab.cost.killThis) { const zone = a.obj.card.t === "Gear" ? p.gear : p.units; zone.splice(zone.indexOf(a.obj), 1); if (!a.obj.card.token) p.trash.push({ id: a.obj.id, card: a.obj.card, owner: a.obj.owner }); }   // §186.1
  }
}
export const costOf = (c) => ({ e: c.e || 0, q: c.p || 0, dom: (c.d || [])[0] || "rainbow" });
// What a card costs this side right now: the printed cost, then each unit's cost layer (§356.4, §479.4.f). Vex, Cheerless, while she is in combat:
// her side's spells lose [e1]{A} (Energy to a minimum of [e1], that minimum only for this discount §356.4.e; Power not below 0 §356.4.c.2), the other side's gain it.
export function costFor(s, side, card) {
  const k = { ...costOf(card), x: 0 };
  if (card.t === "Gear" && !s.gearPlayed?.[side] && s.bfs.some((b) => b.ctrl === side && planOf(b.card)?.gearDiscount)) k.e = Math.max(0, k.e - 1);   // Ornn's Forge: the first friendly non-token gear each turn
  if (card.t !== "Spell") return k;
  for (const pl of s.players) for (const u of pl.units) {
    const sc = u.role && planOf(u.card)?.spellCost; if (!sc) continue;
    if (u.owner === side) { if (k.e >= 1) k.e = Math.max(sc.min, k.e - sc.less); k.q = Math.max(0, k.q - 1); }
    else { k.e += sc.more; k.x += 1; }
  }
  return k;
}
export const canPlay = (p, card) => { const k = costOf(card); return payPlan(p, k.e, k.dom, k.q); };

// ── Add abilities as payment (§357.1.a, §430.3, §445.2.c) ──────────────────────────────────
// A Reaction Add may be activated whenever a cost is being paid, even without priority; an untagged one only when its controller
// could activate it now (its own turn, Neutral Open, §310.1.a) — the same as activating it just before paying. The engine
// uses Adds only inside a payment, and only one that pays part of the cost, so the rune pool never holds anything past the
// payment and its emptying (§167) never loses anything. Restricted Adds pay only what they say (rulings 9.3):
// "showdown" Energy only while a showdown is in progress, "gear" only to play gear or use a gear's ability, "spell" only to play a spell.
// ctx: { gear: the cost is a gear's or a gear ability's, spell: a spell's, self: the object whose own {T} is part of this cost }.
const permanents = (s, side) => { const p = s.players[side]; return [p.legend, ...p.gear, ...p.units].filter(Boolean); };
export const abilitiesOf = (obj) => (obj.on != null ? [] : planOf(obj.card)?.abilities || []);   // attached: its printed Rules Text is inactive (§718.2)
export function abTimed(s, side, ab) {
  if (s.chain.length) return ab.timing === "reaction";                // §309.1.a
  if (s.showdown) return !!ab.timing;                                 // §308.1.a
  return s.active === side && s.phase === "main";                     // §310.1.a, §381.1
}
function addSources(s, side, ctx) {
  const out = [];
  for (const obj of permanents(s, side)) {
    if (obj === ctx.self || !obj.ready) continue;
    for (const ab of abilitiesOf(obj)) {
      if (!ab.add || !(ab.timing === "reaction" || abTimed(s, side, ab))) continue;
      if (ab.add.only === "showdown" && !s.showdown) continue;
      if (ab.add.only === "gear" && !ctx.gear) continue;
      if (ab.add.only === "spell" && !ctx.spell) continue;
      out.push({ obj, ab });
      break;                                                          // one {T} per object: its first usable Add
    }
  }
  return out;
}
// Every way to pay e Energy and q Power of `dom` (plus x Power of any domain): runes alone, and with each set of Add sources
// in which every source pays something. → [{ key, label, spent, recycle, adds }], runes-only first.
export function payWays(s, side, { e, dom, q, x = 0 }, ctx = {}) {
  const p = s.players[side], srcs = addSources(s, side, ctx).slice(0, 4), out = [];
  for (let mask = 0; mask < 1 << srcs.length; mask++) {
    const adds = srcs.filter((_, i) => mask & (1 << i));
    let [ee, qq, xx] = [e, q, x], useful = true;
    for (const a of adds) {
      let did = false;
      if (a.ab.add.e && ee > 0) { ee = Math.max(0, ee - a.ab.add.e); did = true; }
      for (const d of a.ab.add.p) {                                   // Power of a domain pays that domain; Rainbow pays any (§135.2.e.5)
        if (qq > 0 && (d === "rainbow" || dom === "rainbow" || d === dom)) { qq--; did = true; } else if (xx > 0) { xx--; did = true; }
      }
      if (!did) { useful = false; break; }
    }
    if (!useful) continue;
    const plan = payPlan(p, ee, dom, qq, xx);
    if (!plan) continue;
    out.push({ ...plan, adds, key: adds.map((a) => a.obj.id).join("+"), label: adds.length ? ` (using ${adds.map((a) => a.obj.card.n).join(" and ")})` : "" });
  }
  return out;
}
const via = (w) => (w.key ? `@${w.key}` : "");

// ── scoring (§471–473) ──────────────────────────────────────────────────────────────────
// Returns what happened: "point", "draw" (the eighth point's gate was shut), or "none" (already scored this battlefield).
export function score(s, side, bf, how) {
  if (s.scored[side][bf]) return "none";                            // §472
  s.scored[side][bf] = true;
  const p = s.players[side];
  if (how === "conquer" && p.score >= VICTORY - 1) {                 // §473.1.b: the Final Point by Conquer is gated
    const rest = s.bfs.map((_, i) => i).filter((i) => i !== bf);
    if (!rest.every((i) => s.scored[side][i])) { draw(s, side, 1); log(s, `${who(side)} conquers ${s.bfs[bf].name} at ${p.score}: the gate is shut, draws a card`); ownEvent(s, side, bf, how); return "draw"; }
  }
  p.score += 1;
  log(s, `${who(side)} ${how === "hold" ? "holds" : "conquers"} ${s.bfs[bf].name}: ${p.score}`);
  ownEvent(s, side, bf, how);
  return "point";
}
// "When I attack|conquer|hold" (§383.1): each of the side's units at the battlefield with such a trigger puts it on the pending list.
// A conquer whose point the Final Point rule turned into a draw still is a Conquer (§471.1), so it triggers too.
// Gear at the battlefield has "When you conquer here" the same way (Concert Poster), and so has the battlefield's own text (Treasure
// Hoard; its controller is the side that conquered). Deploy gear (§830.1.b): "When an opponent holds here, kill this."
const KILL_THIS = { effects: [{ op: "killThis" }], slots: [] };
function ownEvent(s, side, bf, ev) {
  for (const u of unitsAt(s, side, bf)) { const pl = planOf(u.card)?.on?.[ev]; if (pl) s.pending.push({ card: u.card, owner: u.owner, ctrl: side, plan: pl, src: u.id, srcAt: bf }); }
  for (const g of s.players[side].gear.filter((x) => x.at === bf)) { const pl = planOf(g.card)?.on?.[ev]; if (pl) s.pending.push({ card: g.card, owner: g.owner, ctrl: side, plan: pl, src: g.id, srcAt: bf }); }
  if (ev === "conquer" || ev === "defend") { const pl = planOf(s.bfs[bf].card)?.on?.[ev]; if (pl) s.pending.push({ card: s.bfs[bf].card, owner: bf, ctrl: side, plan: pl, srcAt: bf }); }
  if (ev === "hold") for (const g of s.players[other(side)].gear.filter((x) => x.at === bf && /\[Deploy\]/i.test(x.card.x || ""))) s.pending.push({ card: g.card, owner: g.owner, ctrl: g.owner, plan: KILL_THIS, src: g.id, srcAt: bf });
}

// "When you play a spell|gear" (§383.2.c): each of the side's units on the board with such a watcher puts it on the pending list.
function onPlayed(s, side, ev) {
  for (const w of s.players[side].units) for (const x of planOf(w.card)?.watch || []) if (x.ev === ev) s.pending.push({ card: w.card, owner: w.owner, ctrl: w.owner, plan: x.plan, src: w.id, srcAt: w.at });
  if (ev === "playSpell") s.bfs.forEach((b, j) => { for (const x of planOf(b.card)?.watch || []) if (x.anyPlayer) s.pending.push({ card: b.card, owner: j, ctrl: side, plan: x.plan, srcAt: j }); });   // Abandoned Hall: whoever plays the spell
}
// "When an opponent plays a unit while I'm at a battlefield" (Vex, Apathetic): the opponent's watchers at a battlefield, the played unit as `subject`
function onOppPlayed(s, side, u) {
  for (const w of s.players[other(side)].units) if (w.at >= 0) for (const x of planOf(w.card)?.watch || []) if (x.ev === "oppPlayUnit") s.pending.push({ card: w.card, owner: w.owner, ctrl: w.owner, plan: x.plan, src: w.id, srcAt: w.at, subject: u.id });
}
// "When I move" (§451): any move of the unit, by the Standard Move (§144) or by an effect, puts its trigger on the pending list.
export function onMoved(s, u) {
  u.movedT = true;                                                    // kept for "that moved this turn" (Siren's Song); `expire` clears it
  const pl = planOf(u.card)?.on?.move;
  if (pl && u.at !== undefined) s.pending.push({ card: u.card, owner: u.owner, ctrl: u.owner, plan: pl, src: u.id, srcAt: u.at });
}

// ── cleanup (§323): repeats until nothing changes ───────────────────────────────────────
// The steps that need a player's choice (§323.11–323.12: which staged showdown or combat begins) are `settle`'s, below.
// While a chain exists the turn is Closed (§309.1): control doesn't lapse (§323.5) and nothing begins (§323.11–323.13).
const ongoingAt = (s, i) => (s.showdown && s.showdown.bf === i) || (s.combat && s.combat.bf === i);
export function cleanup(s) {
  for (let again = true; again;) {
    again = false;
    refreshStatics(s);
    if (s.winner == null) {                                           // §323.1, §194.2: at the Victory Score and strictly ahead
      const [a, b] = [s.players[0].score, s.players[1].score];
      if (a >= VICTORY && a > b) s.winner = 0; else if (b >= VICTORY && b > a) s.winner = 1;
      if (s.winner != null) { log(s, `${who(s.winner)} wins ${a}-${b}`); return; }
    }
    for (const p of s.players) for (const u of p.units) {             // §323.2: designations follow the combat
      const role = s.combat && u.at === s.combat.bf ? (u.owner === s.combat.attacker ? "attacker" : "defender") : undefined;
      if (u.role !== role) { if (role) u.role = role; else delete u.role; again = true; }
    }
    for (const p of s.players) for (const u of p.units.slice()) {     // §323.4: lethal damage kills (§142.4: non-zero, at least Might)
      if (u.damage > 0 && u.damage >= might(u)) { kill(s, u); again = true; }
    }
    for (const p of s.players) for (const g of p.gear) {              // §459.1: unattached gear left at a battlefield goes home, unless it is Deploy
      if (g.on == null && g.at >= 0 && !/\[Deploy\]/i.test(g.card.x || "")) { g.at = -1; again = true; log(s, `${g.card.n} is recalled`); }
    }
    const open = !s.chain.length;
    s.bfs.forEach((b, i) => {
      // §323.5, §190.4.b–c: no units there, no control, if the turn is Open and no showdown or combat is ongoing there
      if (open && b.ctrl != null && !unitsAt(s, b.ctrl, i).length && !ongoingAt(s, i)) { b.ctrl = null; again = true; log(s, `${b.name} is uncontrolled`); }
      for (const side of [0, 1]) {                                    // §107.3.d, §323.6.a: a facedown card stays only while its controller controls the battlefield
        const d = b.down[side];
        if (d && b.ctrl !== side) { b.down[side] = null; s.players[side].trash.push({ id: d.id, card: d.card, owner: side }); log(s, `a facedown card at ${b.name} is removed`); again = true; }
      }
      const both = unitsAt(s, 0, i).length > 0 && unitsAt(s, 1, i).length > 0;
      const fighting = !!(s.combat && s.combat.bf === i);
      // §323.7, §323.7.a: a showdown is staged while Contested and the side that applied it has units there
      const sd = b.contested != null && !fighting && !(s.showdown && s.showdown.bf === i) && unitsAt(s, b.contested, i).length > 0;
      // §323.8, §323.9: a combat is staged while Contested with both sides present
      const cb = b.contested != null && !fighting && both;
      if (sd !== b.stagedShowdown || cb !== b.stagedCombat) { b.stagedShowdown = sd; b.stagedCombat = cb; again = true; }
      // §323.10: Contested goes when its side has no units there and nothing is ongoing
      if (b.contested != null && !unitsAt(s, b.contested, i).length && !ongoingAt(s, i)) { b.contested = null; again = true; }
      // §323.10.a: units at an uncontested battlefield their side doesn't control apply Contested
      if (b.contested == null && !ongoingAt(s, i)) {
        const side = [s.active, other(s.active)].find((x) => b.ctrl !== x && unitsAt(s, x, i).length);
        if (side != null) { b.contested = side; again = true; }
      }
    });
    // §323.13, §344.1: a combat staged where a non-combat showdown is ongoing turns it into a combat showdown
    // (§466.2.c.1.b: the player with Focus keeps it.)
    if (open && s.showdown && !s.showdown.combat && s.bfs[s.showdown.bf].stagedCombat) {
      const bf = s.showdown.bf; s.showdown.combat = true; beginCombat(s, bf); again = true;
      log(s, `the showdown at ${s.bfs[bf].name} becomes a combat showdown`);
    }
  }
}

function beginCombat(s, bf) {                                         // §466.2.c: who applied Contested attacks
  const att = s.bfs[bf].contested;
  s.combat = { bf, attacker: att, defender: other(att) };
  s.bfs[bf].stagedCombat = false;
  ownEvent(s, att, bf, "attack");                                     // "When I attack": each attacker's trigger (§466.2.c)
  ownEvent(s, other(att), bf, "defend");
  for (const side of [att, other(att)]) { const us = unitsAt(s, side, bf); if (us.length === 1) for (const g of s.players[side].gear) for (const x of planOf(g.card)?.watch || []) if (x.ev === "alone") s.pending.push({ card: g.card, owner: g.owner, ctrl: side, plan: x.plan, src: g.id, srcAt: bf, subject: us[0].id }); }   // Mask of Foresight                              // "When I defend" / "When you defend here": the defenders' (§466.2.c)
}

// ── timing (§308.1.a): what a permanent may be played into a showdown ─────────────────────
// A card-level [Reaction] or [Action] keyword (a line that starts with it, not an ability's "[Reaction] —"), or [Ambush] when
// played to a battlefield where its side has units (§822.1.b: "I have [Reaction] as long as I’m being played to a battlefield where you control Units").
const KEYWORD_TIMING = /(^|\n)\s*\[(Reaction|Action)\](?!\s*(—|\[>\]))/i;
export function timing(card, { ambushing = false } = {}) {
  const m = KEYWORD_TIMING.exec(card.x || "");
  if (m) return m[2].toLowerCase();
  if (ambushing && /\[Ambush\]/i.test(card.x || "")) return "reaction";
  if (/\[Quick-Draw\]/i.test(card.x || "")) return "reaction";   // §819.1.b
  return null;
}

// ── the options for the side with priority ───────────────────────────────────────────────
// In the Main Phase's Neutral Open state that is the turn player (§312.2.a), who may play anything; in a Showdown Open state
// it is the player with Focus (§312.2.b, §313.2), who may play only Action and Reaction cards (§308.1.a); in a Closed state
// (a chain exists) it is whoever priority has passed to (§312.2.c–d), on either player's turn, who may play only Reaction
// cards (§309.1.a, §338.1.a.2). Moves only in Neutral Open (§144.1.c).
export function options(s, side) {
  const p = s.players[side], sd = s.showdown, closed = s.chain.length > 0;
  const out = [{ id: "pass", label: closed ? "Pass priority" : sd ? "Pass focus" : "Pass (end the Main Phase)" }];
  const timed = (tm) => (closed ? tm === "reaction" : sd ? !!tm : true);
  const bfLabel = (i) => `battlefield ${i} (${s.bfs[i].name})`;
  const castable = [...p.hand, ...(p.champ ? [p.champ] : [])];
  for (const c of castable) {
    const t = c.card.t, k = costFor(s, side, c.card), ctx = { gear: t === "Gear", spell: t === "Spell" };
    if (!/^(Unit|Gear|Spell)$/.test(t) || !planOf(c.card)) continue;   // a card the engine can't read in full isn't played (`unrunnable`)
    if (t === "Spell") {
      const plan = planOf(c.card);
      if (!timed(timing(c.card))) continue;
      for (const g of targetsFor(s, side, plan, c.id)) {
        for (const w of payWays(s, side, { ...k, x: (k.x || 0) + (g.tax || 0) }, ctx)) {     // Deflect's Power is part of the cost (§356.2.a.2)
          out.push({ id: `cast:${c.id}:${g.key}${via(w)}`, label: `Play ${c.card.n}${g.label}${g.tax ? ` (+${g.tax} Power for Deflect)` : ""}${w.label}`, act: { type: "play", card: c.id, targets: g.refs, tax: g.tax, pay: w } });
        }
      }
      // Repeat (§820): the optional additional cost paid once (§820.1.c.3); the instructions run twice, both sets of targets chosen now
      if (plan.repeat) for (const g of targetsFor(s, side, repeated(plan), c.id)) {
        for (const w of payWays(s, side, { e: k.e + plan.repeat.e, q: k.q + plan.repeat.q, dom: k.dom, x: (k.x || 0) + (g.tax || 0) }, ctx)) {
          out.push({ id: `rep:${c.id}:${g.key}${via(w)}`, label: `Play ${c.card.n} with Repeat${g.label}${g.tax ? ` (+${g.tax} Power for Deflect)` : ""}${w.label}`, act: { type: "play", card: c.id, targets: g.refs, tax: g.tax, pay: w, repeat: true } });
        }
      }
      continue;
    }
    // Units go to base or a battlefield their side controls (§355.2.a); [Ambush] adds a battlefield where it has units.
    const places = t === "Gear" && /\[Deploy\]/i.test(c.card.x || "") ? s.bfs.map((_, i) => i) : [-1];   // §830.1.b.1: Deploy gear goes to any battlefield, and only to one
    if (t === "Unit") s.bfs.forEach((b, i) => {
      if (!planOf(b.card)?.noPlay && (b.ctrl === side || (/\[Ambush\]/i.test(c.card.x || "") && unitsAt(s, side, i).length))) places.push(i);   // "Units can't be played here"
    });
    for (const at of places) {
      const ambushing = t === "Unit" && at >= 0 && s.bfs[at].ctrl !== side;
      const tm = timing(c.card, { ambushing });
      if (!timed(tm) || (ambushing && !tm)) continue;
      const to = at === -1 ? "your base" : bfLabel(at);
      for (const w of payWays(s, side, k, ctx)) out.push({ id: `play:${c.id}:${at}${via(w)}`, label: `Play ${c.card.n} to ${to}${w.label}`, act: { type: "play", card: c.id, at, pay: w } });
      // Accelerate (§805.1.b): an optional additional [1][C], Power of the unit's domain; if paid, it enters ready (§805.6)
      if (t === "Unit" && /\[Accelerate\]/i.test(c.card.x || "")) {
        for (const w of payWays(s, side, { ...k, e: k.e + 1, q: k.q + 1 }, ctx)) out.push({ id: `play:${c.id}:${at}:acc${via(w)}`, label: `Play ${c.card.n} to ${to} with Accelerate${w.label}`, act: { type: "play", card: c.id, at, accelerate: true, pay: w } });
      }
      // An optional additional cost (§363.2): offered as its own way to play; the "if you paid" trigger needs it (`a.extra`)
      const xc = t === "Unit" && planOf(c.card).extra;
      if (xc && (p.xp || 0) >= (xc.xp || 0)) for (const w of payWays(s, side, { ...k, e: k.e + xc.e, q: k.q + xc.q }, ctx)) out.push({ id: `play:${c.id}:${at}:extra${via(w)}`, label: `Play ${c.card.n} to ${to} paying the additional cost${w.label}`, act: { type: "play", card: c.id, at, extra: true, pay: w } });
    }
  }
  // Flow (§829): a spell in the trash may be played for its Flow cost instead, at the same timing; it is banished after.
  for (const c of p.trash) {
    const plan = c.card.t === "Spell" && planOf(c.card);
    if (!plan || !plan.flow || !timed(timing(c.card))) continue;
    for (const g of targetsFor(s, side, plan, c.id)) {
      for (const w of payWays(s, side, { ...plan.flow, x: g.tax }, { spell: true })) {
        out.push({ id: `flow:${c.id}:${g.key}${via(w)}`, label: `Play ${c.card.n} from the trash with Flow${g.label}${g.tax ? ` (+${g.tax} Power for Deflect)` : ""}${w.label}`, act: { type: "play", card: c.id, flow: true, targets: g.refs, tax: g.tax, pay: w } });
      }
    }
  }
  // Activated abilities (§377) of the permanents and legend this side controls; an Add is used only while paying (above).
  for (const obj of permanents(s, side)) {
    abilitiesOf(obj).forEach((ab) => {
      if (ab.add || !abTimed(s, side, ab) || (ab.cost.tap && !obj.ready) || (ab.empower && obj.emp)) return;     // §827.1.c.1: only while not Empowered
      const ctx = { gear: obj.card.t === "Gear", self: ab.cost.tap ? obj : null };
      // "Kill a friendly unit" as a cost: one of the side's other units, chosen as the ability is used (killing the source would waste it)
      const kills = ab.cost.killFriend ? p.units.filter((x) => x !== obj) : [null];
      for (const g of targetsFor(s, side, ab, -1)) {
        for (const k of kills) for (const w of payWays(s, side, { e: ab.cost.e, dom: ab.cost.dom, q: ab.cost.q, x: g.tax }, ctx)) {
          out.push({ id: `use:${obj.id}:${ab.i}:${g.key}${k ? `:k${k.id}` : ""}${via(w)}`, label: `Use ${obj.card.n}${g.label}${k ? `, killing ${k.card.n} (${k.id})` : ""}${w.label}`, act: { type: "use", obj: obj.id, ab: ab.i, targets: g.refs, pay: w, ...(k ? { kill: k.id } : {}) } });
        }
      }
    });
  }
  // Hidden (§811): hide a card with [Hidden] from hand or Champion Zone at a battlefield you control that has no facedown card, for [A],
  // on your turn in an Open State (§811.1.b); not a play, no chain (§811.1.c). Gear isn't hidden yet: no gear that runs has [Hidden].
  if (!closed && s.active === side && payPlan(p, 0, ANY, 1)) {
    for (const c of castable) {
      if (!HIDDEN.test(c.card.x || "") || c.card.t === "Gear" || !planOf(c.card)) continue;
      s.bfs.forEach((b, i) => {
        if (b.ctrl === side && !b.down[0] && !b.down[1]) out.push({ id: `hide:${c.id}:${i}`, label: `Hide ${c.card.n} at ${bfLabel(i)}`, act: { type: "hide", card: c.id, at: i } });
      });
    }
  }
  // Played from facedown, from the turn after it was hidden: it has [Reaction] then (§811.6) and its base cost is ignored (§811.1.b).
  // A permanent goes to that battlefield (§811.1.d.1); a spell's, and a play trigger's, chosen targets must be there (§811.1.d.2–3).
  s.bfs.forEach((b, i) => {
    const d = b.down[side];
    if (!d || s.turn <= d.turn) return;
    const plan = planOf(d.card);
    if (!plan) return;
    if (d.card.t === "Spell") {
      for (const g of targetsFor(s, side, plan, d.id, i)) {
        if (!payPlan(p, 0, ANY, 0, g.tax)) continue;
        out.push({ id: `fd:${d.id}:${g.key}`, label: `Play ${d.card.n} from facedown at ${bfLabel(i)}${g.label}`, act: { type: "play", card: d.id, from: i, targets: g.refs, tax: g.tax } });
      }
    } else if (d.card.t === "Unit" && !planOf(b.card)?.noPlay) out.push({ id: `fd:${d.id}`, label: `Play ${d.card.n} from facedown at ${bfLabel(i)}`, act: { type: "play", card: d.id, from: i, at: i } });
  });
  if (sd || closed) return out;
  for (const u of p.units) {
    if (!u.ready) continue;
    // §144.4.a–b; Ganking adds a move from one battlefield to another (§810.1.b–c) and removes nothing
    const dests = u.at === -1 ? s.bfs.map((_, i) => i) : [-1, ...(hasKw(u, "Ganking") ? s.bfs.map((_, i) => i).filter((i) => i !== u.at) : [])];
    for (const d of dests) {
      out.push({ id: `move:${u.id}:${d}`, label: `Move ${u.card.n} (${u.id}) to ${d === -1 ? "your base" : bfLabel(d)}`, act: { type: "move", unit: u.id, to: d } });
    }
  }
  return out;
}

// Ready units of `side` that may join a standard move to `to` (§144.3: one destination, origins may differ; §144.4).
export const movable = (s, side, to) => s.players[side].units.filter((u) => u.ready && !(u.mods || []).some((m) => m.noMove) && (to >= 0 ? u.at === -1 || (hasKw(u, "Ganking") && u.at !== to) : u.at >= 0));


// Does the action and the cleanup after it. Showdowns it stages begin in `settle` (they ask players to choose).
export function apply(s, side, o) {
  const p = s.players[side], a = o.act;
  if (!a) return;
  if (a.type === "play") {
    const down = a.from != null;
    const c = down ? s.bfs[a.from].down[side] : a.flow ? p.trash.find((x) => x.id === a.card) : [...p.hand, p.champ].find((x) => x && x.id === a.card);
    const k = down ? { e: 0, q: 0, dom: ANY } : a.flow ? planOf(c.card).flow : costFor(s, side, c.card), acc = a.accelerate ? 1 : 0;
    pay(p, a.pay || payPlan(p, k.e + acc, k.dom, k.q + acc, a.tax || 0));
    if (a.extra && planOf(c.card).extra?.xp) p.xp -= planOf(c.card).extra.xp;                // "You may spend N XP as an additional cost" (§730.2)
    if (down) s.bfs[a.from].down[side] = null; else if (a.flow) p.trash.splice(p.trash.indexOf(c), 1); else if (p.champ === c) p.champ = null; else p.hand.splice(p.hand.indexOf(c), 1);
    // §354, §359.3: a spell is finalized onto the chain and lingers there; a permanent resolves at once (§337.2, §359.2)
    if (c.card.t === "Spell") {
      const on = s.chain.at(-1);
      s.chain.push({ id: c.id, card: c.card, owner: c.owner, ctrl: side, targets: a.targets || [], ...(a.repeat ? { plan: repeated(planOf(c.card)) } : {}), ...(a.flow ? { flow: true } : {}), ...(down ? { from: a.from } : {}) });
      log(s, `${who(side)} plays ${c.card.n}${o.label.slice(`Play ${c.card.n}`.length)}${on ? ` in response to ${on.card.n}` : ""}`);
      onPlayed(s, side, "playSpell");
    } else if (c.card.t === "Gear") {
      const at = a.at ?? -1;
      (s.gearPlayed ||= [false, false])[side] = true;
      p.gear.push({ id: c.id, card: c.card, owner: side, ready: true, at }); log(s, `${who(side)} plays ${c.card.n}${at >= 0 ? ` to ${s.bfs[at].name}` : ""}`);
      const plan = planOf(c.card);
      if (plan.effects.length) s.pending.push({ card: c.card, owner: side, ctrl: side, plan, src: c.id, srcAt: at });   // "When you play this" (§383.3)
      onPlayed(s, side, "playGear");
    }
    else {
      const plan = planOf(c.card);
      const u = { id: c.id, card: c.card, owner: side, at: -1, ready: plan.enters === "ready" || (plan.enters?.ifOtherInBase != null && p.units.filter((x) => x.at === -1).length >= plan.enters.ifOtherInBase) || !!a.accelerate, damage: 0 };   // §178.1.a.1: units enter exhausted; "I enter ready" replaces that (§369.3)
      p.units.push(u); arrive(s, u, a.at); onOppPlayed(s, side, u); log(s, `${who(side)} plays ${c.card.n} to ${a.at === -1 ? "base" : s.bfs[a.at].name}`);
      if (plan.effects.length && (a.extra || !plan.effects[0].ifPaid)) s.pending.push({ card: c.card, owner: side, ctrl: side, plan, src: u.id, srcAt: u.at, ...(a.extra ? { paid: true } : {}), ...(down ? { from: a.from } : {}) });   // §383.3: "When you play me" goes on the chain once the unit is on the board
    }
  } else if (a.type === "hide") {                                     // §811.1.b: [A] is one Power of any Domain; §811.1.c.2: no chain
    const c = [...p.hand, p.champ].find((x) => x && x.id === a.card);
    pay(p, payPlan(p, 0, ANY, 1));
    if (p.champ === c) p.champ = null; else p.hand.splice(p.hand.indexOf(c), 1);
    s.bfs[a.at].down[side] = { id: c.id, card: c.card, owner: side, turn: s.turn };
    log(s, `${who(side)} hides a card at ${s.bfs[a.at].name}`);        // facedown: the log is public, so it names no card (§107.3.f)
  } else if (a.type === "use") {                                      // §377.3: declared, costs paid, then it is a chain item with no card
    const obj = permanents(s, side).find((x) => x.id === a.obj), ab = abilitiesOf(obj)[a.ab];
    pay(p, a.pay);
    if (ab.cost.tap) obj.ready = false;                               // §135.2.e.2
    if (a.kill != null) kill(s, p.units.find((x) => x.id === a.kill));   // "Kill a friendly unit" is part of the cost
    if (ab.cost.killThis) {                                           // "Kill this" (§429): the source goes to its owner's trash
      const zone = obj.card.t === "Gear" ? p.gear : p.units;
      zone.splice(zone.indexOf(obj), 1); toTrash(s, obj); log(s, `${obj.card.n} dies`);
    }
    const on = s.chain.at(-1);
    s.chain.push({ id: s.nid++, card: obj.card, owner: side, ctrl: side, targets: a.targets || [], ability: true, plan: ab, src: obj.id, srcAt: obj.at ?? -1 });
    log(s, `${who(side)} uses ${obj.card.n}${o.label.slice(`Use ${obj.card.n}`.length)}${on ? ` in response to ${on.card.n}` : ""}`);
  } else if (a.type === "move") {
    const us = (a.units || [a.unit]).map((id) => p.units.find((x) => x.id === id));
    for (const u of us) u.ready = false;                              // §144.2, §144.3.c: exhausting is the cost, paid together
    log(s, `${who(side)} moves ${us.map((u) => u.card.n).join(", ")} to ${a.to === -1 ? "base" : s.bfs[a.to].name}`);
    for (const u of us) arrive(s, u, a.to);                           // §144.3: one game action on all of them
    for (const u of us) onMoved(s, u);
  }
  cleanup(s);
}

// ── the chain (§327–340): Finalize, Execute, Pass, Resolve ─────────────────────────────────
// Runs after a play leaves items on the chain, until the chain is empty. Priority goes to the controller of the newest item
// after it is finalized (§337.4) and after each resolution that leaves the chain non-empty (§340.4); a player who adds an
// item keeps priority (§338.1.a.5). A pass hands priority on (§338.1.b.1); all players passing in sequence resolves the
// newest item (§339.1, §340.1). A resolution's cleanup is an outstanding task, handled before the chain goes on (§321.1, §334).
export async function runChain(s, players) {
  let pri = null, passes = 0;
  for (let guard = 0; guard < 400 && s.winner == null; guard++) {
    await flushTriggers(s, players);
    if (!s.chain.length) break;
    if (pri == null) { pri = s.chain.at(-1).ctrl; passes = 0; }
    const o = await ask(s, players, pri, "chain", options(s, pri));
    if (o.id !== "pass") { apply(s, pri, o); pri = null; continue; }   // §338.1.a.7: back to Finalize
    if (++passes < 2) { pri = other(pri); continue; }                  // §339.2
    const item = s.chain.pop();
    log(s, `${item.card.n}${item.trigger ? " (trigger)" : item.ability ? " (ability)" : ""} resolves`);
    await resolve(s, players, item);
    cleanup(s);
    pri = null;
  }
}

// One discretionary action and everything it sets off on the chain (HOT FEPR, §334).
// → true when the chain was opened by a triggered ability, so focus doesn't pass when it closes (§346.1).
export async function act(s, players, side, o) {
  apply(s, side, o);
  const byTrigger = !s.chain.length && s.pending.length > 0;
  await runChain(s, players);
  return byTrigger;
}

// Triggers waiting to go on the chain (§383.3): the controller chooses their targets now (§355.5.b, §355.8), and a trigger with
// a target slot and no legal target never goes on (§355.8: valid choices must be made for all targets).
async function flushTriggers(s, players) {
  while (s.pending.length && s.winner == null) {
    const t = s.pending.shift(), id = s.nid++;
    const gs = targetsFor(s, t.ctrl, t.plan, id, t.from, t.srcAt).filter((g) => payPlan(s.players[t.ctrl], 0, ANY, 0, g.tax));   // Deflect applies to abilities too (§809.1.c)
    if (!gs.length) { log(s, `${t.card.n}'s trigger has no legal target`); continue; }
    const g = gs.length === 1 ? gs[0] : (await ask(s, players, t.ctrl, "trigger-target", gs.map((x) => ({ id: `tgt:${x.key}`, label: `${t.card.n}${x.label}`, g: x })))).g;
    if (g.tax) pay(s.players[t.ctrl], payPlan(s.players[t.ctrl], 0, ANY, 0, g.tax));
    s.chain.push({ id, card: t.card, owner: t.owner, ctrl: t.ctrl, targets: g.refs, trigger: true, plan: t.plan, src: t.src, srcAt: t.srcAt ?? -1, ...(t.subject != null ? { subject: t.subject } : {}), ...(t.paid ? { paid: true } : {}), ...(t.from != null ? { from: t.from } : {}) });
    log(s, `${who(t.ctrl)}'s ${t.card.n} triggers${g.label}`);
  }
}

// ── showdowns (§342–348) and what cleanup stages (§323.11–323.12) ──────────────────────────
// Begins each staged showdown in turn, the turn player choosing where when there is more than one (§323.11).
export async function settle(s, players) {
  cleanup(s);
  for (let guard = 0; guard < 20 && s.winner == null && !s.showdown && !s.combat && !s.chain.length; guard++) {   // §323.11–323.12: Neutral Open only
    const sds = s.bfs.map((_, i) => i).filter((i) => s.bfs[i].stagedShowdown && !s.bfs[i].stagedCombat);
    const cbs = s.bfs.map((_, i) => i).filter((i) => s.bfs[i].stagedCombat);
    if (sds.length) {
      const o = await ask(s, players, s.active, "showdown-at", sds.map((i) => ({ id: `at:${i}`, label: `Showdown at ${s.bfs[i].name}`, bf: i })));
      await showdown(s, players, o.bf);
    } else if (cbs.length) {                                          // §323.12, §463.1, §463.3: it opens with a combat showdown
      const o = await ask(s, players, s.active, "combat-at", cbs.map((i) => ({ id: `at:${i}`, label: `Combat at ${s.bfs[i].name}`, bf: i })));
      beginCombat(s, o.bf); cleanup(s);                               // §466.2.c.3: designations
      await showdown(s, players, o.bf);
    } else return;
    cleanup(s);
  }
}

export async function showdown(s, players, bf) {
  const b = s.bfs[bf];
  const combat = !!(s.combat && s.combat.bf === bf);
  s.showdown = { bf, combat, focus: b.contested };                    // §345, §466.2.c.1.a: the side that applied Contested gains Focus
  b.stagedShowdown = false;
  log(s, `${combat ? "combat " : ""}showdown at ${b.name}; ${who(b.contested)} has focus`);
  let passes = 0;
  for (const side of [0, 1]) ownEvent(s, side, bf, "showdown");        // "When a showdown begins here" (Diana, Lunari), either side's
  if (s.pending.length) await runChain(s, players);                    // §466.2.c: "When I attack/defend" triggers go on the chain as the combat showdown opens, before anyone acts
  for (let guard = 0; guard < 200 && s.winner == null; guard++) {
    const side = s.showdown.focus;
    const o = await ask(s, players, side, "showdown", options(s, side));
    if (o.id === "pass") {
      if (++passes >= 2) break;                                       // §347.2.a, §348: all players passed in sequence
      s.showdown.focus = other(side);                                 // §347.2.b
      continue;
    }
    const kept = await act(s, players, side, o);                      // §347.1.a: it starts a chain as normal
    passes = 0;
    if (!kept) s.showdown.focus = other(side);                        // §347.1.b, §346, §340.2.a: the chain closed, focus passes; not after a trigger's chain (§346.1)
  }
  const done = s.showdown; s.showdown = null;
  if (s.winner != null) return;
  if (done.combat) return combatSteps(s, players, bf);                // §348.1
  // §348.2.a: one side's units alone there establish control; a Conquer if it hasn't scored here this turn (§348.2.a.1)
  const present = [0, 1].filter((x) => unitsAt(s, x, bf).length);
  if (present.length === 1) {
    const side = present[0];
    b.contested = null;                                               // §190.3.b: Contested until control is established
    if (b.ctrl !== side) { b.ctrl = side; score(s, side, bf, "conquer"); }
  }
  log(s, `the showdown at ${b.name} closes`);
  cleanup(s);
  await runChain(s, players);                                         // a Conquer's triggers (§383.1) go on the chain now
}

// ── combat after its showdown (§467–468) ────────────────────────────────────────────────
// §467.2.c: `side` assigns `total` damage among `targets`. Tank first, Backline last (§815, §826, §467.2.c.6); each unit
// takes lethal in full before the next (§467.2.c.3), and no more than lethal unless it is the last (§467.2.c.4). Within
// a tier the assigning player picks the order (§467.2.c.7). Returns Map(unit → damage); nothing is dealt yet (§467.2.c.1).
const tier = (u) => (hasKw(u, "Tank") ? 0 : hasKw(u, "Backline") ? 2 : 1);
const lethalNeed = (u) => Math.max(1, might(u) - (u.damage || 0));   // §142.4: non-zero, reaching Might
export async function assign(s, players, side, total, targets) {
  const out = new Map(), pool = targets.slice();
  let left = total;
  while (left > 0 && pool.length) {
    const t = Math.min(...pool.map(tier)), now = pool.filter((u) => tier(u) === t);
    const o = await ask(s, players, side, "assign", now.map((u) => ({ id: `hit:${u.id}`, label: `Assign ${Math.min(left, lethalNeed(u))} to ${u.card.n} (${u.id}, ${might(u)} Might, ${u.damage || 0} damage)`, unit: u })));
    const u = o.unit, amt = pool.length === 1 ? left : Math.min(left, lethalNeed(u));
    out.set(u, amt); left -= amt; pool.splice(pool.indexOf(u), 1);
  }
  return out;
}

async function combatSteps(s, players, bf) {
  const c = s.combat, b = s.bfs[bf];
  const role = (r) => s.players.flatMap((p) => p.units).filter((u) => u.at === bf && u.role === r);
  const att = role("attacker"), def = role("defender");
  if (att.length && def.length) {                                    // §467.1: both still there
    refreshStatics(s);
    const sum = (us) => us.reduce((n, u) => n + strike(u), 0);   // §467.2.a; a Stunned unit adds none (§424.1.b)
    const [aSum, dSum] = [sum(att), sum(def)];                        // §467.2.a–b: current Might, summed before anything is dealt
    const byA = await assign(s, players, c.attacker, aSum, def);      // §467.2.c: the attacker assigns first
    const byD = await assign(s, players, c.defender, dSum, att);
    for (const [u, n] of [...byA, ...byD]) u.damage = (u.damage || 0) + n;   // §467.2.d: dealt together
    for (const [u, n] of [...byA, ...byD]) if (n > 0) trigger(s, "damage", u);
    log(s, `combat at ${b.name}: ${who(c.attacker)} ${aSum} Might against ${who(c.defender)} ${dSum}`);
  }
  // §468.1: the Combat Cleanup: lethal kills (3a), then heal all units (3c), then recall attackers if defenders remain (3d)
  for (const p of s.players) for (const u of p.units.slice()) if (u.damage > 0 && u.damage >= might(u)) kill(s, u);
  for (const p of s.players) for (const u of p.units) u.damage = 0;
  {                                                                   // a combat is won by the side whose units alone are present after damage (FAQ, "tie"); "When it wins a combat"
    const left = [0, 1].filter((x) => unitsAt(s, x, bf).length);
    if (left.length === 1) for (const u of unitsAt(s, left[0], bf)) trigger(s, "win", u);
  }
  let recalled = false;
  if (role("defender").length) for (const u of role("attacker")) { u.at = -1; recalled = true; log(s, `${u.card.n} is recalled`); }   // §456: not a move
  // §468.3: the result
  const present = [0, 1].filter((x) => unitsAt(s, x, bf).length);
  const result = recalled || present.length !== 1 ? "no result" : `${who(present[0])} wins`;
  // §468.5: with nothing staged again here, the side left establishes control (a Conquer if unscored); none left, uncontrolled
  if (present.length === 1) {
    const w = present[0]; b.contested = null;
    if (b.ctrl !== w) { b.ctrl = w; score(s, w, bf, "conquer"); }
  } else if (!present.length) { b.contested = null; b.ctrl = null; }
  // (both present can't follow a recall here; §468.3.d.1 would stage another showdown and combat, which cleanup does.)
  s.combat = null;                                                    // §468.7: combat ends, designations go in cleanup (§323.2)
  expire(s, "combat");                                                 // "this combat" effects end with it
  log(s, `combat at ${b.name} ends: ${result}`);
  cleanup(s);
  await runChain(s, players);                                         // the Conquer or deaths of the combat trigger now
}

// ── phases ──────────────────────────────────────────────────────────────────────────────
export function startTurn(s) {
  s.turn += 1; s.active = (s.first + s.turn - 1) % 2;
  const side = s.active, p = s.players[side];
  s.scored = [[false, false], [false, false]];
  s.phase = "awaken";                                                 // §315.1.b: ready everything
  for (const x of [...p.units, ...p.gear, ...p.runes, p.legend]) x.ready = true;
  s.phase = "beginning";                                              // §315.2: Temporary dies first, then the Scoring Step (Holds)
  for (const g of p.gear.filter((x) => hasKw(x, "Temporary"))) killGear(s, g);   // printed [Temporary] gear (Sprite Fountain) too; its Deathknell goes on the pending list
  for (const u of p.units.filter((x) => hasKw(x, "Temporary"))) { p.units.splice(p.units.indexOf(u), 1); toTrash(s, u); log(s, `${u.card.n} (Temporary) dies`); }
  cleanup(s);
  s.bfs.forEach((b, i) => { if (b.ctrl === side) score(s, side, i, "hold"); });
  cleanup(s);
  if (s.winner != null) return;
  s.phase = "channel";                                                // §315.3.b: 2 runes; the player going second gets 3 the first time (§487.7)
  const n = s.channelled[side] || side === s.first ? 2 : 3;
  s.channelled[side] = true;
  for (let i = 0; i < n && p.runeDeck.length; i++) p.runes.push({ id: s.nid++, d: p.runeDeck.shift(), ready: true });
  s.phase = "draw"; s.drawn = [0, 0]; draw(s, side, 1); cleanup(s);                     // §315.4: 1v1 has no first-draw skip (that's multiplayer only)
  s.phase = "main";
}

// The Ending Step (§317.1.a): "at the end of this turn" delayed triggers go on the chain before anything heals or expires.
export async function endStep(s, players) {
  s.phase = "ending";
  for (const d of s.atEnd || []) s.pending.push({ card: d.card, owner: d.owner, ctrl: d.ctrl, plan: d.plan, srcAt: -1 });
  s.atEnd = [];
  if (s.pending.length) await runChain(s, players);
}
export function endTurn(s) {
  s.phase = "ending";                                                 // §317.2: heal all units, expire "this turn" effects
  for (const pl of s.players) for (const u of pl.units) u.damage = 0;
  expire(s, "turn");                                                   // §424.1.a.2: Stun ends; "this turn" Might and keywords end
  cleanup(s);
}

export async function mainPhase(s, players) {
  const side = s.active;
  await runChain(s, players);                                         // triggers of the Beginning Phase's Holds (§383.1)
  for (let guard = 0; guard < 200 && s.winner == null; guard++) {
    let o = await ask(s, players, side, "main", options(s, side));
    if (o.id === "pass") return;
    if (o.act?.type === "move") o = await groupMove(s, players, side, o);
    await act(s, players, side, o);
    await settle(s, players);
  }
}

// §144.3: a standard move may take several units to one destination. The first is the chosen option; the rest are added
// one at a time, so every answer is still one offered id.
export async function groupMove(s, players, side, o) {
  const units = [o.act.unit];
  for (;;) {
    const more = movable(s, side, o.act.to).filter((u) => !units.includes(u.id));
    if (!more.length) break;
    const m = await ask(s, players, side, "move-with", [{ id: "done", label: "Move them now" },
      ...more.map((u) => ({ id: `with:${u.id}`, label: `Also move ${u.card.n} (${u.id})`, unit: u.id }))]);
    if (m.id === "done") break;
    units.push(m.unit);
  }
  return { ...o, act: { ...o.act, units } };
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
    if (s.pending.length) await runChain(s, players);                  // Deathknells from the Beginning Phase (§808)
    await mainPhase(s, players);
    if (s.winner != null) break;
    await endStep(s, players);
    endTurn(s);
  }
  if (s.winner == null) { s.winner = -1; log(s, "no winner by the turn limit"); }
  return s;
}
