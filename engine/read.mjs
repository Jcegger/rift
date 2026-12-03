// The engine's own strict reading of a spell's text (phase 3 slice 1, engine/README.md).
//
// Why not `compile()` (lib/cardtext.mjs) alone: it was built for the old solver, which only models what its question needs, so it
// drops what the question doesn't: "Deal 3 to a unit. If this kills it, draw 1." compiles to damage and an unconditional draw;
// "Kill an enemy Chaos unit or gear." to "kill a unit". An engine that plays the card has to be exact, so every sentence here must
// match one of the shapes below IN FULL, or the card is not run and the sentence is the reason. Unknown is printed as unknown.
//
//   target   a unit | an enemy unit | a friendly unit, then "at a battlefield" | "in a base" and "with N M or less/more"
//            all units | all enemy units | all friendly units | your units, then the same place words
//   clause   deal N to T · kill T · stun T · buff T · ready T · exhaust T · heal T · recall T · return T to its owner's hand
//            give T ±N M this turn[, to a minimum of 1 M] · draw N · counter a spell
//            play N [ready] N M <kind> unit token(s) [with [kw]] [to your base | here] · play N Gold gear token(s) exhausted
//   sentence one clause, or clauses joined by ", then "; a card is its sentences in order, plus its [Action]/[Reaction]/[Hidden] lines
import { sentencesOf } from "../lib/cardtext.mjs";

const T = /^(?:(?:a|an) (?:(enemy|friendly) )?unit|(?:all|each) (?:(enemy|friendly) )?units|(your|friendly) units)(?: (at a battlefield|at battlefields|in a base|in bases|here|there))?(?: with (\d+) M or (less|more))?(?: without \[([A-Za-z-]+)\])?(?: (that moved this turn))?$/i;

// A target phrase → { who: "unit" (chosen as the spell is played, §355) | "each" (all of them as it resolves), side, where, max, min }.
// "up to N friendly units" / "any number of friendly units", then the place words: a group, chosen as the spell is played (§355.5).
// A group is one slot and one choice of which units (1 to N of them; choosing none does nothing, so it is not offered).
const G = /^(?:each of )?(?:up to (\d+|two|three|four)|any number of) (enemy |friendly )?units(?: (at a battlefield|in a base|at the same location))?$/i;
// A gear: "a gear" / "up to one gear" (Salvage), optionally of one side. Chosen as the spell is played; "up to one" may be none.
const GEAR = /^(?:(?:a|an) |(up to one) )(?:(enemy|friendly) )?gear$/i;
export function target(text) {
  if (/^me$/i.test(text.trim())) return { who: "self", kind: "unit", side: "friendly", where: "any" };       // "give me +1 M", "ready me": the source itself
  const up1 = /^up to one (?!gear)/i.test(text.trim());                        // "up to one enemy unit": a unit, or none
  if (up1) { const t = target(text.trim().replace(/^up to one /i, "a ")); return t && { ...t, optionalTarget: true }; }
  const gm = GEAR.exec(text.trim());
  if (gm) return { who: "unit", kind: "gear", side: (gm[2] || "any").toLowerCase(), where: "any", ...(gm[1] ? { optionalTarget: true } : {}) };
  const g = G.exec(text.trim());
  if (g) return { who: "group", kind: "unit", side: (g[2] || "any ").trim().toLowerCase(), where: !g[3] || /same/i.test(g[3]) ? "any" : /battlefield/i.test(g[3]) ? "bf" : "base", ...(/same/i.test(g[3] || "") ? { sameLoc: true } : {}),
    upTo: g[1] ? (/^\d+$/.test(g[1]) ? Number(g[1]) : COUNT[g[1].toLowerCase()]) : Infinity };
  text = text.trim().replace(/^(enemy|friendly) units\b/i, "all $1 units");   // "give enemy units -3 M" is all of them
  const m = T.exec(text.trim());
  if (!m) return null;
  const each = !/^(?:a|an) /i.test(text.trim());
  const side = (m[1] || m[2] || (m[3] ? "friendly" : "any")).toLowerCase();
  const where = !m[4] ? "any" : /here|there/i.test(m[4]) ? "here" : /battlefield/i.test(m[4]) ? "bf" : "base";
  return { who: each ? "each" : "unit", kind: "unit", side, where, ...(/there/i.test(m[4] || "") ? { bfRef: true } : {}), ...(m[5] ? { [m[6].toLowerCase() === "less" ? "max" : "min"]: Number(m[5]) } : {}), ...(m[7] ? { without: m[7] } : {}), ...(m[8] ? { moved: true } : {}) };
}

const CLAUSES = [
  // Move (§451): the destination is chosen as the spell is played, not a target (FAQ, "Spells with Multiple Targets": the destination of a
  // move effect is a choice made while putting it on the chain). "to its/their base" fixes it (a unit's own base); otherwise any location
  // but where it is. An effect move doesn't exhaust (§144.2 is the Standard Move's cost). "and ready it" is its own instruction (FAQ, Ride the Wind).
  [/^move (.+?) to (?:its |their )?base$/i, (m, t) => mv(t(m[1]), "base")],
  // To a battlefield an earlier "Choose a battlefield" picked (Moonfall, Resonating Strike): the destination is that choice
  [/^move (.+?) to that battlefield$/i, (m, t) => { const x = t(m[1]); return ctx.bf && x && x.who === "unit" ? { op: "move", toBf: true, target: x.ref ? x : { ...x, dest: "chosen", linkBf: true } } : null; }],
  [/^move that unit to that battlefield and give it ([+-]\d+) M this turn$/i, (m, t) => ctx.bf && ctx.has ? [{ op: "move", toBf: true, target: REF }, { op: "might", n: Number(m[1]), until: "turn", target: REF }] : null],
  [/^move (.+?)( and ready it)?$/i, (m, t) => mv(t(m[1]), "any", !!m[2])],
  [/^deal (\d+) to (.+)$/i, (m, t) => ({ op: "damage", n: Number(m[1]), target: t(m[2]) })],
  // An edict (§429): each player chooses one of their own as it resolves (not a target, so no Deflect); the controller first, then the other.
  [/^each player (?:kills|must kill) one of their (units|gear)$/i, (m) => ({ op: "edict", kind: m[1].toLowerCase() })],
  [/^kill (.+)$/i, (m, t) => ({ op: "kill", target: t(m[1]) })],
  // Two linked targets (Facebreaker): the second is chosen at the first one's battlefield (§355: both are chosen as the spell is played)
  [/^\[?stun\]? a friendly unit and an enemy unit at the same battlefield$/i, () => [
    { op: "stun", target: { who: "unit", kind: "unit", side: "friendly", where: "bf" } },
    { op: "stun", target: { who: "unit", kind: "unit", side: "enemy", where: "bf", sameBf: true } }]],
  [/^\[?stun\]? (.+)$/i, (m, t) => ({ op: "stun", target: t(m[1]) })],
  [/^buff (.+)$/i, (m, t) => ({ op: "buff", target: t(m[1]) })],
  // "ready up to N runes at the end of this turn" (Targon's Peak): a delayed trigger of the Ending Step (§317.1.a), not generated once that step has begun (§359.3.e.16)
  [/^ready up to (\d+|two|three) runes at the end of this turn$/i, (m) => ({ op: "atEnd", then: [{ op: "readyRunes", n: /^\d+$/.test(m[1]) ? Number(m[1]) : COUNT[m[1].toLowerCase()] }] })],
  // "Ready your units and give them +N M this turn" (Raucous Anthem): two instructions on the same units, in order
  [/^ready up to (\d+|two|three) runes$/i, (m) => ({ op: "readyRunes", n: /^\d+$/.test(m[1]) ? Number(m[1]) : COUNT[m[1].toLowerCase()] })],
  [/^ready (.+?) and give them ([+-]\d+) M this turn$/i, (m, t) => { const x = t(m[1]); return x && [{ op: "ready", target: x }, { op: "might", n: Number(m[2]), until: "turn", target: x }]; }],
  [/^ready (.+)$/i, (m, t) => ({ op: "ready", target: t(m[1]) })],
  [/^exhaust (.+)$/i, (m, t) => ({ op: "exhaust", target: t(m[1]) })],
  [/^heal (.+)$/i, (m, t) => ({ op: "heal", target: t(m[1]) })],
  [/^recall (.+)$/i, (m, t) => ({ op: "recall", target: t(m[1]) })],
  // Two linked targets again (Star-Crossed): a friendly unit and an enemy unit, anywhere, each returned to its owner's hand
  [/^return a friendly unit and an enemy unit to their owners' hands$/i, () => [
    { op: "bounce", target: { who: "unit", kind: "unit", side: "friendly", where: "any" } },
    { op: "bounce", target: { who: "unit", kind: "unit", side: "enemy", where: "any" } }]],
  // Swap (Switcheroo): two different units at one battlefield, either side's. At resolution the difference in Might is read once and
  // becomes two "this turn" effects, +d and -d (FAQ, Gangplank, Naval; docs/rules-rulings.md, Switcheroo); if either unit is gone, nothing swaps.
  [/^swap the M of two units at the same battlefield this turn$/i, () => [
    { op: "choose", target: { who: "unit", kind: "unit", side: "any", where: "bf" } },
    { op: "swapMight", target: { who: "unit", kind: "unit", side: "any", where: "bf", sameBf: true, distinct: true } }]],
  [/^return this to its owner's hand$/i, () => ({ op: "returnThis" })],
  [/^return (.+) to (?:its owner's|their owners') hands?$/i, (m, t) => ({ op: "bounce", target: t(m[1]) })],
  [/^give (.+?) ([+-]\d+) M this turn(, to a minimum of 1 M)?$/i, (m, t) => ({ op: "might", n: Number(m[2]), until: "turn", ...(m[3] ? { floor: 1 } : {}), target: t(m[1]) })],
  [/^discard (\d+|a card)$/i, (m) => ({ op: "discard", n: /^\d+$/.test(m[1]) ? Number(m[1]) : 1 })],
  // "banish a card from any trash to give a unit [Assault 2] this turn" (Gust Monk): the card is chosen as it resolves; with none to banish, nothing happens
  [/^(banish a card from any trash to )?give (.+?) \[(Assault|Shield|Deflect) (\d+)\] this turn$/i, (m, t) => { const x = t(m[2]); return x && { op: "keyword", keyword: m[3][0].toUpperCase() + m[3].slice(1).toLowerCase(), n: Number(m[4]), until: "turn", ...(m[1] ? { needBanish: true } : {}), target: x }; }],
  [/^give (.+?) \[(Temporary)\]$/i, (m, t) => ({ op: "keyword", keyword: m[2], target: t(m[1]) })],
  [/^its controller draws (\d+)$/i, (m, t) => ({ op: "drawCtrl", n: Number(m[1]), target: t("it") })],
  // "Its base M becomes N this turn": replaces the printed Might, buffs and grants still add on top (§475 layers: base first).
  [/^its base M becomes (\d+) this turn$/i, (m, t) => ({ op: "baseMight", n: Number(m[1]), target: t("it") })],
  // "It can't be chosen by enemy spells and abilities this turn": checked when an opponent chooses targets, not when it resolves.
  [/^it can't be chosen by enemy spells and abilities this turn$/i, (m, t) => ({ op: "protect", target: t("it") })],
  // "If it was an enemy|a friendly unit, <clause>" (Blood Money): the unit the spell chose, judged by its controller as it was; the inner clause is one of these shapes
  [/^if it was (an enemy|a friendly) unit, (.+)$/i, (m) => { if (!ctx.has) return null; const e = clause(m[2]); return e && !Array.isArray(e) && !e.ifWas ? { ...e, ifWas: /enemy/i.test(m[1]) ? "enemy" : "friendly" } : null; }],
  // Delayed triggers, "this turn" (§384 delayed triggered abilities): registered as the spell resolves, gone at the end of the turn.
  // "When it dies this turn, <clause>" watches the chosen unit (its own clauses may name no target); "When any unit takes damage this turn, kill it" watches all.
  [/^when it dies this turn, (.+)$/i, (m, t) => { const inner = clause(m[1]); const x = t("it"); return x && inner && !Array.isArray(inner) && !inner.target && !inner.ifWas ? { op: "onDie", then: [inner], target: x } : null; }],
  [/^when it wins a combat this turn, (.+)$/i, (m, t) => { const inner = clause(m[1]); const x = t("it"); return x && inner && !Array.isArray(inner) && !inner.target && !inner.ifWas ? { op: "onWin", then: [inner], target: x } : null; }],
  [/^when any unit takes damage this turn, kill it$/i, () => ({ op: "onDamage" })],
  // Empower (§827, §442, §443): a binary status. "Empower this" is an Empower ability's effect; "disempower it" removes it (§443);
  // the "if" is checked as it resolves, and "kill it if it has N M or less" reads its Might after the disempower before it (§475).
  [/^empower this$/i, () => ({ op: "empowerThis" })],
  [/^if it's \[Empowered\], disempower it$/i, (m, t) => ({ op: "disempower", target: t("it") })],
  [/^(?:then )?kill it if it has (\d+) M or less$/i, (m, t) => ({ op: "kill", ifMax: Number(m[1]), target: t("it") })],
  // [Predict] (§437): look at the top card of the Main Deck and choose whether to Recycle it. Only "Predict 1": more cards also need an order (§437.1.a).
  [/^\[Predict\]$/i, () => ({ op: "predict" })],
  // Seat of Power: one card for each other battlefield its controller controls (read as it resolves)
  [/^draw 1 for each other battlefield you or allies control$/i, () => ({ op: "drawPerBf" })],
  // The owner of the unit (or gear) an earlier instruction chose gains something (Retreat, An Offer You Can't Refuse): read as it resolves, even if the object just left
  [/^its owner channels (\d+|a|one) runes? exhausted$/i, (m, t) => { const x = t("it"); return x && { op: "channel", n: /^\d+$/.test(m[1]) ? Number(m[1]) : 1, target: x }; }],
  [/^its (?:owner|controller) plays (a|one) Gold gear token exhausted$/i, (m, t) => { const x = t("it"); return x && { op: "token", n: 1, ready: false, token: GOLD, place: "base", forIt: true, target: x }; }],
  // XP (§728–733): a counter on the player. "Gain N XP" is the controller's.
  [/^gain (\d+) XP$/i, (m) => ({ op: "gainXp", n: Number(m[1]) })],
  [/^draw (\d+|a card)$/i, (m) => ({ op: "draw", n: /^\d+$/.test(m[1]) ? Number(m[1]) : 1 })],
  // "Counter a spell unless its controller pays [eN]" (Hard Bargain): the spell's controller decides as this resolves
  [/^counter a spell unless its controller pays \[e(\d+)\]$/i, (m) => ({ op: "counter", unlessE: Number(m[1]), target: { who: "unit", kind: "spell", side: "any", where: "any" } })],
  [/^return a gear from your trash to your hand$/i, () => ({ op: "recurGear" })],
  // Defy: a spell on the chain whose printed cost is within the limits ({A} = one Power)
  [/^counter a spell that costs no more than \[e(\d+)\] and no more than \{A\}$/i, (m) => ({ op: "counter", target: { who: "unit", kind: "spell", side: "any", where: "any", maxE: Number(m[1]), maxP: 1 } })],
  // Not So Fast: an enemy spell or ability (a trigger is an ability too) that chose one of the caster's units or gear
  [/^counter an enemy spell or ability that chooses a friendly unit or gear$/i, () => ({ op: "counter", target: { who: "unit", kind: "spell", side: "any", where: "any", enemySrc: true, choosesMine: true, abilities: true } })],
  [/^counter a spell$/i, () => ({ op: "counter", target: { who: "unit", kind: "spell", side: "any", where: "any" } })],
  // Tokens (§185–187): played as a card is (§185.2.a), so with no place named the player picks base or a battlefield they
  // control (§355.2.a), each token on its own; "here" is where the source is; units enter exhausted unless "ready" (§185.2.d).
  [/^play (a|an|one|two|three|four) (ready )?(\d+) M (Recruit|Mech|Bird|Sprite|Sand Soldier|Tentacle) unit tokens?(?: with \[(Temporary|Deflect)\])?(?: (?:(?:to|at|into|in) (your base)|(here)))?$/i,
    (m) => ({ op: "token", n: COUNT[m[1].toLowerCase()], ready: !!m[2], token: unitToken(m[4], Number(m[3]), m[5]), place: m[6] ? "base" : m[7] ? "here" : "choose" })],
  [/^play (a|one|two|three) Gold gear tokens? exhausted$/i, (m) => ({ op: "token", n: COUNT[m[1].toLowerCase()], ready: false, token: GOLD, place: "base" })],
];
// "Move all enemy units" has no one destination to choose, so only a chosen unit or group is read.
const mv = (t, d, ready) => (!t || t.who === "each" ? null : { op: "move", ...(ready ? { ready: true } : {}), target: { ...t, dest: d } });
const COUNT = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4 };
// §187: what each token is. One object per kind, so the engine's plan cache (a WeakMap on the card) reads each once.
const TAGS = { Recruit: "Recruit", Mech: "Mech", Bird: "Bird", Sprite: "Fae", "Sand Soldier": "Shurima", Tentacle: "Bilgewater" };
const IMPLIED = { Sprite: "Temporary", Bird: "Deflect" };                // §187.2, §187.7: part of the token itself
const tokens = new Map();
function unitToken(kind, m, kw) {
  const k = kind.replace(/\b\w/g, (c) => c.toUpperCase()), key = `${k}/${m}/${kw || ""}`;
  if (!tokens.has(key)) {
    const kws = [...new Set([IMPLIED[k], kw].filter(Boolean))];
    tokens.set(key, { n: `${k} token`, t: "Unit", m, e: 0, d: [], g: [TAGS[k]], x: kws.map((x) => `[${x}]`).join(", "), token: true });
  }
  return tokens.get(key);
}
// §187.5: "a domainless gear token with '[Reaction][>] Kill this, [E]: [Add] [A].'"
export const GOLD = { n: "Gold", t: "Gear", e: 0, d: [], g: [], x: "[Reaction][>] Kill this, {T}: [Add] {A}.", token: true };

// "You may <clauses>" and "You may pay [eN] to <clauses>" (§383.3.a): the controller decides as the effect resolves, after any
// targets were chosen (§355.5.b). The first effect carries `optional` (and `payE`, the Energy paid if they say yes); the rest of
// the sentence ("..., then ...") carries `chained` and is skipped with it. "If you do" as its own sentence is not read yet.
const MAY = /^you may (?:pay \[e(\d+)\] to )?(.+)$/i;
function clauses(text) {
  text = text.trim().replace(/^then (?=give |move )/i, "");
  const m = MAY.exec(text.trim()), body = m ? m[2] : text; let got = body.split(/,? then /i).map(clause);
  if (got.some((e) => !e)) return null;
  got = got.flat();
  if (m && !/ up to one gear$/i.test(body)) { got[0] = { ...got[0], optional: true, ...(m[1] ? { payE: Number(m[1]) } : {}) }; for (let i = 1; i < got.length; i++) got[i] = { ...got[i], chained: true }; }
  return got;
}

// "it" and "its controller" mean the unit the spell's earlier instruction chose (§355.5): a reference to the last chosen slot, never a new one.
// `ctx.has` is set while a spell is read once an earlier sentence chose one unit.
const REF = { who: "unit", kind: "unit", ref: true };
const ctx = { has: false, bf: false };

// One clause → an effect, or null when it isn't exactly one of the shapes.
function clause(text) {
  for (const [re, make] of CLAUSES) {
    const m = re.exec(text.trim());
    if (!m) continue;
    let bad = false;
    const e = make(m, (x) => { const t = /^(it|them)$/i.test(x.trim()) ? (ctx.has ? REF : null) : target(x); if (!t) bad = true; return t; });
    return bad ? null : e;
  }
  return null;
}

// A spell's text → { effects, why }. `why` is every sentence (or kind of line) the engine can't run, empty when it can.
// Each effect's `target` is a spec, or absent (draw). "who: unit" targets are chosen as the spell is played, one slot each.
export function readSpell(card) {
  const effects = [], why = [];
  let flow = null, repeat = null;
  ctx.has = false; ctx.bf = false;
  for (const sn of sentencesOf(card)) {
    if (sn.reminderOnly) continue;
    const fl = /^\[Flow\] \[e(\d+)\]((?:\{\w+\})*)$/i.exec(sn.text);       // §829: an alternate cost to play it from the trash; it is banished after
    if (fl) { flow = { e: Number(fl[1]), q: (fl[2].match(/\{/g) || []).length, dom: (card.d || [])[0] || "rainbow" }; continue; }
    const rp = /^\[Repeat\] \[e(\d+)\]((?:\{\w+\})*)$/i.exec(sn.text);       // §820: an optional additional cost; each instance paid runs the instructions once more
    if (rp) { const sy = (rp[2].match(/\{(\w+)\}/g) || []).map((x) => x.slice(1, -1)); repeat = { e: Number(rp[1]), q: sy.length, dom: sy.length ? (sy[0] === "A" ? "rainbow" : sy[0]) : "rainbow" }; continue; }
    if (/^\[(Action|Reaction|Hidden)\]$/i.test(sn.text)) continue;   // timing is `timing()` in turn.mjs; hiding is not played yet
    // "Choose a battlefield where you have units." / "Choose a battlefield you control and a unit you control at a different location."
    const cb = /^Choose a battlefield (where you have units|you control)(?: and a unit you control at a different location)?\.?$/i.exec(sn.text);
    if (cb) {
      effects.push({ op: "choose", target: { who: "unit", kind: "bf", cond: /control/i.test(cb[1]) ? "control" : "units" } }); ctx.bf = true;
      if (/and a unit/i.test(sn.text)) { effects.push({ op: "choose", target: { who: "unit", kind: "unit", side: "friendly", where: "any", linkBf: true } }); ctx.has = true; }
      continue;
    }
    const ch = /^Choose (an? .+?)\.?$/i.exec(sn.text), ct = ch && target(ch[1]);     // "Choose a unit." is a target chosen as the spell is played, used by "it" later
    if (ct && ct.who === "unit") { effects.push({ op: "choose", target: ct }); ctx.has = true; continue; }
    const got = clauses(sn.text.replace(/\.$/, ""));
    if (!got) { why.push(`reads "${sn.text}"`); continue; }
    effects.push(...got);
    if (got.some((e) => e.target?.who === "unit" && !e.target.ref)) ctx.has = true;
  }
  ctx.has = false; ctx.bf = false;
  if (!effects.length && !why.length) why.push("no effect");
  return { effects, why, ...(flow ? { flow } : {}), ...(repeat ? { repeat } : {}) };
}

// ── permanents (phase 3 slice 2) ────────────────────────────────────────────────────────
// A unit or gear is read the same strict way: each sentence is one of
//   keywords    a comma list of keywords the engine runs: Reaction, Action, Ambush, Tank, Backline, Assault [N], Shield [N], Temporary,
//               Accelerate (§805), Deflect [N] (§809), Ganking (§810), Hidden (§811)
//   enters      "I enter ready." (§369.3: a replacement effect on how the unit enters; §805.6 is the same event for Accelerate)
//   play trigger  "When you play me, <sentence>": the sentence is read as a spell's is (§383.3: it goes on the chain when it triggers)
//   ability     an activated ability, "COST: EFFECT" (`readAbility`, below), and the restriction sentence after an Add
//   own-event triggers  "When I attack|conquer|hold, <effect>" (and "When you play me or I attack, <effect>"): `on`
//   watchers    "When another [non-Recruit] unit you control dies, <effect>": `watch`
//   deathknell  "[Deathknell][>] <spell sentence>" on a unit (§808)
//   additional cost  "You may pay [eN]/{D} as an additional cost to play me." with "When you play me, if you paid the additional cost, …"
//   play trigger on gear: "When you play this, <sentence>"
// Anything else (Equip, Deathknell, statics, "you may", conditions) makes the card unrunnable.
const RUN_KW = /^(Vision|Reaction|Action|Ambush|Tank|Backline|Assault|Shield|Temporary|Accelerate|Deflect|Ganking|Hidden|Deploy|Quick-Draw)$/i;
const KW_LINE = /^\[([A-Za-z'-]+)(?: \d+)?\](?:,\s*\[([A-Za-z'-]+)(?: \d+)?\])*$/;
const kwNames = (text) => [...text.matchAll(/\[([A-Za-z'-]+)(?: \d+)?\]/g)].map((m) => m[1]);

// → { effects, enters, abilities, why }: `effects` are the play trigger's (a trigger's targets are chosen when it goes on the
// chain, §355.5.b); `abilities` are its activated abilities (`readAbility`). A Legend is read the same way: abilities only.
const ATTACH_TO = { who: "unit", kind: "unit", side: "friendly", where: "any" };
// What an Equipment's effect text (`xb`, §718.3) gives the unit it is attached to: keyword lines the engine runs on a unit.
const GRANTS = /^(Shield|Tank|Assault|Deflect|Ganking|Backline)$/i;
export function readPermanent(card) {
  const out = { effects: [], enters: null, extra: null, death: [], on: {}, watch: [], abilities: [], grants: [], why: [] };
  let skip = 0;
  const xbs = card.xb ? sentencesOf({ x: card.xb }).filter((x) => !x.reminderOnly) : [];
  for (let xi = 0; xi < xbs.length; xi++) {
    const sn = xbs[xi];
    // "If I would die, kill <this gear> instead. Heal me, exhaust me, and recall me." (Guardian Angel): a replacement effect given to its unit
    const gs = new RegExp(`^If I would die, kill ${card.n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} instead\\.?$`, "i").test(sn.text);
    if (gs) {
      if (/^Heal me, exhaust me, and recall me\.?$/i.test(xbs[xi + 1]?.text || "")) { out.grants.push({ shield: true }); xi++; } else out.why.push(`grants "${sn.text}" when attached`);
      continue;
    }
    // "If this was attached to me this turn, I have an additional +N M." (Brutalizer): +N M until the end of the turn it is attached
    const fm = /^If this was attached to me this turn, I have an additional \+(\d+) M\.?$/i.exec(sn.text);
    if (fm) { out.grants.push({ freshMight: Number(fm[1]) }); continue; }
    const names = KW_LINE.test(sn.text) ? [...sn.text.matchAll(/\[([A-Za-z'-]+)(?: (\d+))?\]/g)] : [];
    if (!names.length || names.some((m) => !GRANTS.test(m[1]))) out.why.push(`grants "${sn.text}" when attached`);
    else for (const m of names) out.grants.push({ kw: m[1], kn: m[2] ? Number(m[2]) : 1 });
  }
  const sns = sentencesOf(card);
  for (const [si, sn] of sns.entries()) {
    if (sn.reminderOnly) continue;
    if (si < skip) continue;
    const text = sn.text;
    // "look at the top N cards of your Main Deck. You may reveal <a gear | a unit or gear with …> from among them and draw it. [Then] recycle the rest."
    // (Ornn, Blacksmith; Trifarian Captain): three sentences read as one effect (§417: the rest go to the bottom in a random order, §417.5)
    const lk = card.t === "Unit" && /^When (you play me|you play me or when I hold), look at the top (\d+) cards of your Main Deck\.?$/i.exec(text);
    if (lk) {
      const d = readDig(Number(lk[2]), sns[si + 1]?.text, sns[si + 2]?.text);
      if (!d) { out.why.push(`reads "${text}"`); continue; }
      skip = si + 3; out.effects.push(d);
      if (/hold/i.test(lk[1])) (out.on.hold ||= []).push(d);
      continue;
    }
    // "When you play me, you may choose a unit you control at another location. Move me to its location and it to my original location." (Tideturner):
    // two places trade. The choice is made as the trigger goes on the chain, and "may" lets it be none.
    const tt = card.t === "Unit" && /^When you play me, you may choose a unit you control at another location\.?$/i.test(text);
    if (tt) {
      if (!/^Move me to its location and it to my original location\.?$/i.test(sns[si + 1]?.text || "")) { out.why.push(`reads "${text}"`); continue; }
      skip = si + 2; out.effects.push({ op: "swapPlaces", target: { who: "unit", kind: "unit", side: "friendly", where: "any", other: true, optionalTarget: true } });
      continue;
    }
    // "When a showdown begins here, you may pay [eN] to [Predict], then reveal the top card of your Main Deck. If it's a spell, draw it." (Diana, Lunari):
    // any showdown at the unit's battlefield; the card revealed stays on top unless it is drawn.
    const sb = card.t === "Unit" && /^When a showdown begins here, you may pay \[e(\d+)\] to \[Predict\], then reveal the top card of your Main Deck\.?$/i.exec(text);
    if (sb) {
      const m = /^If it's an? (spell|gear|unit), draw it\.?$/i.exec(sns[si + 1]?.text || "");
      if (!m) { out.why.push(`reads "${text}"`); continue; }
      skip = si + 2; (out.on.showdown ||= []).push({ op: "predict", optional: true, payE: Number(sb[1]) }, { op: "reveal", type: m[1][0].toUpperCase() + m[1].slice(1).toLowerCase(), keep: true, chained: true });
      continue;
    }
    // "When I <event>, reveal the top card of your Main Deck. If it's a <type>, draw it. Otherwise, recycle it." (Apprentice Smith)
    const rv = card.t === "Unit" && /^When I (attack|defend|conquer|hold|move), reveal the top card of your Main Deck\.?$/i.exec(text);
    if (rv) {
      const m = /^If it's an? (gear|spell|unit), (?:draw it|put it in your hand)\.?$/i.exec(sns[si + 1]?.text || "");
      if (!m || !/^Otherwise, recycle it\.?$/i.test(sns[si + 2]?.text || "")) { out.why.push(`reads "${text}"`); continue; }
      skip = si + 3; (out.on[rv[1].toLowerCase()] ||= []).push({ op: "reveal", type: m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() });
      continue;
    }
    // "[Empower] — <cost>" (§827): "<cost>: Empower this", an activated ability usable only while not Empowered (§827.1.c.1);
    // "[Empowered][>] I have +N M." (§828, §475): +N Might while Empowered. Other Empowered abilities aren't read.
    const em = /^\[Empower\]\s*(?:—\s*)?(.+)$/i.exec(text);
    if (em) {
      const ab = readAbility(`${em[1].replace(/\.$/, "")}: Empower this`);
      if (!ab || ab.why) out.why.push(`reads "${text}"`); else out.abilities.push({ ...ab, empower: true });
      continue;
    }
    // "While there's a stunned enemy unit here, I have +N M." (Kennen): a conditional Might, kept in `u.cm` by `refreshStatics` (units.mjs)
    const sm = /^While there's a stunned enemy unit here, I have \+(\d+) M\.?$/i.exec(text);
    if (sm && card.t === "Unit") { out.stunMight = (out.stunMight || 0) + Number(sm[1]); continue; }
    const empM = /^\[Empowered\]\[>\] I have \+(\d+) M\.?$/i.exec(text);
    if (empM) { out.empMight = (out.empMight || 0) + Number(empM[1]); continue; }
    // "[Hunt N]" (§823): "When I conquer or hold, gain N XP"
    const hm = card.t === "Unit" && /^\[Hunt(?: (\d+))?\]$/i.exec(text.replace(/\s*\(.*$/, "").trim());
    if (hm) { const e = { op: "gainXp", n: hm[1] ? Number(hm[1]) : 1 }; (out.on.conquer ||= []).push(e); (out.on.hold ||= []).push({ ...e }); continue; }
    if (KW_LINE.test(text)) {
      const bad = kwNames(text).filter((k) => !RUN_KW.test(k) || (/^(Deploy|Quick-Draw)$/i.test(k) && card.t !== "Gear"));
      if (bad.length) out.why.push(`keyword [${bad[0]}]`);
      for (const k of kwNames(text)) if (/^Vision$/i.test(k) && card.t !== "Spell") out.effects.push({ op: "predict" });   // §817.1.b: "When you play this, [Predict]"; each instance triggers on its own
      if (kwNames(text).some((k) => /^Quick-Draw$/i.test(k))) out.effects.push({ op: "attach", target: ATTACH_TO });   // §819.1.d: "When you play this, attach it to a unit you control"
      continue;
    }
    // "You may pay [eN]/{D} as an additional cost to play me." (§363.2) and its linked "When you play me, if you paid the additional cost, …"
    // (§383.3: an intervening if, so with the cost unpaid the trigger never goes on the chain). One symbol, in the card's own domain.
    const xs = card.t === "Unit" && /^You may spend (\d+) XP as an additional cost to play me\.$/i.exec(text);
    if (xs) { out.extra = { e: 0, q: 0, xp: Number(xs[1]) }; continue; }
    const ip = card.t === "Unit" && /^If you paid my additional cost, you don't kill a unit this way\.?$/i.test(text);
    if (ip) { const ed = out.effects.findLast((x) => x.op === "edict"); if (ed) ed.skipCtrlIfPaid = true; else out.why.push(`reads "${text}"`); continue; }
    const ex = card.t === "Unit" && /^You may pay (?:\[e(\d+)\])?(?:\{([A-Za-z]+)\})? as an additional cost to play me\.$/i.exec(text);
    if (ex && (ex[1] || ex[2])) {
      if (ex[2] && (card.d || [])[0] !== ex[2]) out.why.push(`reads "${text}" (a domain other than the card's)`); else out.extra = { e: Number(ex[1] || 0), q: ex[2] ? 1 : 0 };
      continue;
    }
    // "When you play me, if you control N or more other gear, <effect>" (Patched Porobot): an intervening if (§383.3), read as it resolves
    const ig = card.t === "Unit" && /^When you play me, if you control (\d+|two|three|four) or more other gear, (.+)$/i.exec(text);
    if (ig) {
      const got = clauses(ig[2].replace(/\.$/, ""));
      if (got) out.effects.push(...got.map((e) => ({ ...e, ifGear: /^\d+$/.test(ig[1]) ? Number(ig[1]) : COUNT[ig[1].toLowerCase()] }))); else out.why.push(`reads "${text}"`);
      continue;
    }
    // "When you play me, choose a battlefield. If there are N or more units there, you may return an enemy unit there to its owner's hand." (Bedeviling Stranger)
    if (card.t === "Unit" && /^When you play me, choose a battlefield\.?$/i.test(text)) {
      const m = /^If there are (\d+|four|three) or more units there, you may return an enemy unit there to its owner's hand\.?$/i.exec(sns[si + 1]?.text || "");
      if (!m) { out.why.push(`reads "${text}"`); continue; }
      skip = si + 2;
      out.effects.push({ op: "choose", target: { who: "unit", kind: "bf", cond: "any" } },
        { op: "bounce", ifUnitsAt: /^\d+$/.test(m[1]) ? Number(m[1]) : COUNT[m[1].toLowerCase()], target: { who: "unit", kind: "unit", side: "enemy", where: "any", linkBf: "at", optionalTarget: true } });
      continue;
    }
    const paid = card.t === "Unit" && /^When you play me, if you paid the additional cost, (.+)$/i.exec(text);
    if (paid) {
      const got = clauses(paid[1].replace(/\.$/, ""));
      if (!got || !card.x.includes("as an additional cost")) out.why.push(`reads "${text}"`); else out.effects.push(...got.map((e) => ({ ...e, ifPaid: true })));
      continue;
    }
    // "[Deathknell][>] <effect>" (§808): "when I die, <effect>", on the chain before the unit reaches the trash (§808.1.d.2)
    const dk = /^\[Deathknell\]\[>\] (.+)$/i.exec(text);
    if (dk && card.t === "Unit" && /^Choose an opponent\.?$/i.test(dk[1])) {          // Scuttle Crab: in a 1v1 the opponent is the other side; the lines after it are its instructions
      let k = si + 1;
      for (; k < sns.length; k++) {
        const t2 = sns[k].text, g = /^Gain (\d+) XP\.?$/i.exec(t2);
        if (/^They reveal their hand\.?$/i.test(t2)) out.death.push({ op: "revealHand" });
        else if (/^You can look at their facedown cards this turn\.?$/i.test(t2)) out.death.push({ op: "lookDown" });
        else if (g) out.death.push({ op: "gainXp", n: Number(g[1]) });
        else break;
      }
      skip = k; continue;
    }
    if (dk && card.t === "Gear" && /^Repeat this gear's play effect\.?$/i.test(dk[1])) { out.repeatPlay = true; continue; }   // its play effect again, as a Deathknell (Sprite Fountain)
    if (dk) {
      const got = (card.t === "Unit" || card.t === "Gear") && clauses(dk[1].replace(/\.$/, ""));
      if (got) out.death.push(...got); else out.why.push(`reads "${text}"`);
      continue;
    }
    // "When I attack|conquer|hold, <effect>" (§383.1): a trigger of the unit's own event; "When you play me or I attack, <effect>" is both
    const ev = card.t === "Unit" && /^When (?:(you play me or I) (attack)|I (attack|defend|conquer|hold|move)), (.+)$/i.exec(text);
    if (ev) {
      const got = clauses(ev[4].replace(/\.$/, ""));
      if (!got) { out.why.push(`reads "${text}"`); continue; }
      (out.on[(ev[2] || ev[3]).toLowerCase()] ||= []).push(...got);
      if (ev[1]) out.effects.push(...got);
      continue;
    }
    // "Then, do the following based on the discarded card's type: Spell — …  Gear — …  Unit — …" (Hwei): the last own-event trigger's effects, each kept to its type
    if (card.t === "Unit" && /^Then, do the following based on the discarded card's type:$/i.test(text)) {
      const evs = Object.keys(out.on), last = evs.at(-1), br = [1, 2, 3].map((k) => /^(Spell|Gear|Unit) — (.+)$/i.exec(sns[si + k]?.text || ""));
      const got = br.map((m) => m && clauses(m[2].replace(/\.$/, "")));
      if (!last || got.some((g) => !g)) { out.why.push(`reads "${text}"`); continue; }
      skip = si + 4;
      br.forEach((m, k) => out.on[last].push(...got[k].map((e) => ({ ...e, ifDisc: m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() }))));
      continue;
    }
    // "When a friendly unit attacks or defends alone, give it +N M this turn." (Mask of Foresight): fired as a combat opens, once for a side's lone unit
    const al = card.t === "Gear" && /^When a friendly unit attacks or defends alone, give it \+(\d+) M this turn\.?$/i.exec(text);
    if (al) { out.watch.push({ ev: "alone", effects: [{ op: "might", n: Number(al[1]), until: "turn", target: { who: "subject", kind: "unit" } }] }); continue; }
    // "When you draw your second card each turn, <effect>" (Frigid Jewel): a gear's watcher, fired by `draw` (state.mjs)
    const wd2 = card.t === "Gear" && /^When you draw your second card each turn, (.+)$/i.exec(text);
    if (wd2) {
      const got = clauses(wd2[1].replace(/\.$/, ""));
      if (got) out.watch.push({ ev: "draw2", effects: got }); else out.why.push(`reads "${text}"`);
      continue;
    }
    // "When an opponent plays a unit while I'm at a battlefield, [Stun] it. They can't move it this turn." (Vex, Apathetic): "it" is the unit played
    const vx = card.t === "Unit" && /^When an opponent plays a unit while I'm at a battlefield, \[Stun\] it\.?$/i.test(text);
    if (vx) {
      if (!/^They can't move it this turn\.?$/i.test(sns[si + 1]?.text || "")) { out.why.push(`reads "${text}"`); continue; }
      skip = si + 2; out.watch.push({ ev: "oppPlayUnit", atBf: true, effects: [{ op: "stun", target: { who: "subject", kind: "unit" } }, { op: "noMove", target: { who: "subject", kind: "unit" } }] });
      continue;
    }
    // "When you play me, you may play a spell from your trash with Energy cost no more than [eN], ignoring its Energy cost. Then recycle it." (Fizz, Trickster):
    // the Power cost is still paid; the spell is Recycled instead of trashed after it resolves
    const fz = card.t === "Unit" && /^When you play me, you may play a spell from your trash with Energy cost no more than \[e(\d+)\], ignoring its Energy cost\.?$/i.exec(text);
    if (fz) {
      if (!/^Then recycle it\.?$/i.test(sns[si + 1]?.text || "")) { out.why.push(`reads "${text}"`); continue; }
      skip = si + 2; out.effects.push({ op: "playFromTrash", maxE: Number(fz[1]) });
      continue;
    }
    // "While I'm in combat, friendly spells cost [eN]{A} less to a minimum of [eN], and enemy spells cost [eN]{A} more." (Vex, Cheerless): a cost layer (§479.4.f), `costFor` in turn.mjs
    const vc = card.t === "Unit" && /^While I'm in combat, friendly spells cost \[e1\]\{A\} less to a minimum of \[e1\], and enemy spells cost \[e1\]\{A\} more\.?$/i.test(text);
    if (vc) { out.spellCost = { less: 1, min: 1, more: 1 }; continue; }
    // "When you play a spell|gear, <effect>" (§383.2.c): a watcher on the board; "me" is the watcher
    const wp = card.t === "Unit" && /^When you play (a spell|a gear), (.+)$/i.exec(text);
    if (wp) {
      const got = clauses(wp[2].replace(/\.$/, ""));
      if (got) out.watch.push({ ev: /spell/i.test(wp[1]) ? "playSpell" : "playGear", effects: got }); else out.why.push(`reads "${text}"`);
      continue;
    }
    // "When another [non-Recruit] unit you control dies, <effect>" (§383.2.c.2): a watcher on the board, not the dying unit's own trigger
    const wd = card.t === "Unit" && /^When another (non-Recruit )?unit you control dies, (.+)$/i.exec(text);
    if (wd) {
      const got = clauses(wd[2].replace(/\.$/, ""));
      if (got) out.watch.push({ ev: "die", nonRecruit: !!wd[1], effects: got }); else out.why.push(`reads "${text}"`);
      continue;
    }
    // "[Equip] <cost>" (§818): "<cost>: Attach this to a unit you control", the unit a target (§818.1.b.1); untagged, so main phase only (§381.1)
    const eq = card.t === "Gear" && /^\[Equip\]((?: (?:\[e\d+\]|\{[A-Za-z]+\}))+)$/.exec(text);
    if (eq) {
      const doms = [...eq[1].matchAll(/\{([A-Za-z]+)\}/g)].map((m) => (m[1] === "A" ? "rainbow" : m[1]));
      if (new Set(doms).size > 1) out.why.push(`reads "${text}"`);
      else out.abilities.push({ timing: null, cost: { e: Number(/\[e(\d+)\]/.exec(eq[1])?.[1] || 0), q: doms.length, dom: doms[0] || "rainbow", tap: false, killThis: false }, effects: [{ op: "attach", target: ATTACH_TO }] });
      continue;
    }
    const ab = readAbility(text);
    if (ab) { if (ab.why) out.why.push(ab.why); else out.abilities.push(ab); continue; }
    const last = out.abilities.at(-1), only = ADD_ONLY.find(([re]) => re.test(text));
    if (only && last?.add && !last.add.only) { last.add.only = only[1]; continue; }   // the restriction sentence after an Add (rulings 9.3)
    if (card.t === "Unit" && /^I enter ready\.$/i.test(text)) { out.enters = "ready"; continue; }
    const eb = card.t === "Unit" && /^I enter ready if you have (two|three|four|\d+) or more other units in your base\.?$/i.exec(text);   // a replacement effect, checked as it enters (§369.3)
    if (eb) { out.enters = { ifOtherInBase: /^\d+$/.test(eb[1]) ? Number(eb[1]) : COUNT[eb[1].toLowerCase()] }; continue; }
    // Gear: "When you play this[ or when you conquer here], <effect>" (§383.3, §383.1); "When you conquer here, <effect>" alone is `on.conquer`
    const gc = card.t === "Gear" && /^When you (play this or when you conquer|conquer|hold) here, (.+)$/i.exec(text);
    if (gc) {
      const got = clauses(gc[2].replace(/\.$/, ""));
      if (!got) { out.why.push(`reads "${text}"`); continue; }
      (out.on[/hold/i.test(gc[1]) ? "hold" : "conquer"] ||= []).push(...got);
      if (/play/i.test(gc[1])) out.effects.push(...got);
      continue;
    }
    const tr = card.t === "Legend" ? null : (card.t === "Gear" ? /^When you play this, (.+)$/i : /^When you play me, (.+)$/i).exec(text);
    const got = tr && clauses(tr[1].replace(/\.$/, ""));
    if (!got) { out.why.push(`reads "${text}"`); continue; }
    out.effects.push(...got);
  }
  if (out.repeatPlay) { if (out.effects.length) out.death.push(...out.effects); else out.why.push("repeats a play effect it hasn't got"); }
  if (out.effects.some((e) => e.ifPaid) && out.effects.some((e) => !e.ifPaid)) out.why.push("a play trigger that is partly conditional on the additional cost");
  return out;
}

// The two sentences after "look at the top N cards of your Main Deck" → one dig effect, or null.
const DIG = /^You may reveal (?:a (gear)|from among them a (unit or gear) with Energy cost no more than \[?(?::rb_energy_|\[e)(\d+)(?::|\]) and with Power cost no more than (?::rb_rune_rainbow:|\{A\}|\[?:?rb_rune_rainbow:?\]?)) ?(from among them )?and draw it\.?$/i;
export function readDig(n, take, rest) {
  const m = DIG.exec((take || "").trim());
  if (!m || !/^(?:Then )?recycle the rest\.?$/i.test((rest || "").trim())) return null;
  return m[1] ? { op: "dig", n, types: ["Gear"] } : { op: "dig", n, types: ["Unit", "Gear"], maxE: Number(m[3]), maxP: 1 };
}

// A battlefield's text: "When you conquer here, <effect>" (§383.1); its controller is the side that conquered.
export function readBattlefield(card) {
  const out = { effects: [], on: {}, watch: [], why: [] };
  const sns = sentencesOf(card);
  for (let i = 0; i < sns.length; i++) {
    const sn = sns[i];
    if (sn.reminderOnly) continue;
    const rv = /^When you (conquer|defend) here, reveal the top card of your Main Deck\.?$/i.exec(sn.text);
    const rt = rv && /^If it's an? (gear|spell|unit), (?:draw it|put it in your hand)\.?$/i.exec(sns[i + 1]?.text || "");
    if (rt && /^Otherwise, recycle it\.?$/i.test(sns[i + 2]?.text || "")) { (out.on[rv[1].toLowerCase()] ||= []).push({ op: "reveal", type: rt[1][0].toUpperCase() + rt[1].slice(1).toLowerCase() }); i += 2; continue; }
    // Statics of the battlefield on the units here (§475, continuous): kept on each unit's `cm` by `refreshStatics`; and a play restriction
    const wm = /^While a unit here is defending alone, it has -(\d+) M\.?$/i.exec(sn.text), um = /^Units here have \+(\d+) M\.?$/i.exec(sn.text);
    if (wm) { (out.bfMight ||= []).push({ n: -Number(wm[1]), when: "defendingAlone" }); continue; }
    if (um) { (out.bfMight ||= []).push({ n: Number(um[1]), when: "all" }); continue; }
    if (/^Units can't be played here\.?$/i.test(sn.text)) { out.noPlay = true; continue; }
    if (/^While you control this battlefield, the first friendly non-token gear played each turn costs \[e1\] less\.?$/i.test(sn.text)) { out.gearDiscount = 1; continue; }   // Ornn's Forge: a cost layer (§479.4.f), `costFor`
    // "If it's an Equipment, you may detach it." (Veiled Temple): the gear its conquer trigger chose, whichever way the "you may ready" went
    if (/^If it's an Equipment, you may detach it\.?$/i.test(sn.text) && out.on.conquer?.some((e) => e.target?.kind === "gear")) { out.on.conquer.push({ op: "detach", optional: true, target: { who: "unit", kind: "gear", ref: true } }); continue; }
    // "When a player plays a spell, they may give a unit they control here +1 M this turn." (Abandoned Hall): either player's spell; "they" is that player
    const wh = /^When a player plays a spell, they may give a unit they control here \+(\d+) M this turn\.?$/i.exec(sn.text);
    if (wh) { (out.watch ||= []).push({ ev: "playSpell", anyPlayer: true, effects: [{ op: "might", n: Number(wh[1]), until: "turn", target: { who: "unit", kind: "unit", side: "friendly", where: "here", optionalTarget: true } }] }); continue; }
    const m = /^When you (conquer|defend) here, (.+)$/i.exec(sn.text), got = m && clauses(m[2].replace(/\.$/, ""));
    if (got) (out.on[m[1].toLowerCase()] ||= []).push(...got); else out.why.push(`reads "${sn.text}"`);
  }
  return out;
}

// ── activated abilities (§377) and [Add] (§430) ─────────────────────────────────────────
// "COST: EFFECT" (§377.1), with its timing tag either before the cost ("[Reaction][>] {T}: …", §806.1.d, §813.1.d) or after the
// colon ("{T}: [Reaction] — …"). Untagged, it is activated only on its controller's turn in a Neutral Open state (§310.1.a, §381.1).
//   cost    comma-separated: resources ([eN] and/or one domain's {Dom}…, or {A}), {T} (exhaust this, §135.2.e.2), "Kill this"
//   effect  "[Add] <resources>." (resolves at once, §430.2), or a spell's sentence, read as a spell's is
// → null when the sentence isn't shaped like an activated ability; { why } when it is but the engine can't run it;
// else { timing, cost: { e, q, dom, tap, killThis }, add?: { e, p: [dom…] }, effects? }.
const RES = /^(?:\[e(\d+)\])?((?:\{(?!T\})[A-Za-z]+\})*)$/;
const syms = (s) => [...s.matchAll(/\{([A-Za-z]+)\}/g)].map((m) => (m[1] === "A" ? "rainbow" : m[1]));
export function readAbility(text) {
  let rest = text, timing = null;
  const pre = /^\[(Reaction|Action)\]\[>\]\s*(.+)$/i.exec(rest);
  if (pre) { timing = pre[1].toLowerCase(); rest = pre[2]; }
  const m = /^((?:\[e\d+\]|\{[A-Za-z]+\}|Kill this|Kill a friendly unit|,|\s)+):\s+(.+)$/i.exec(rest);
  if (!m) return null;
  const cost = { e: 0, q: 0, dom: "rainbow", tap: false, killThis: false };
  for (const part of m[1].split(/,\s*/).map((x) => x.trim()).filter(Boolean)) {
    if (part === "{T}") cost.tap = true;
    else if (/^Kill this$/i.test(part)) cost.killThis = true;
    else if (/^Kill a friendly unit$/i.test(part)) cost.killFriend = true;      // a cost choice (§355.2 etc.): one of the controller's other units, paid as the ability is used
    else {
      const r = RES.exec(part), doms = r ? syms(r[2]) : [];
      if (!r || !part || new Set(doms).size > 1) return { why: `reads "${text}"` };
      cost.e += Number(r[1] || 0); cost.q += doms.length; if (doms.length) cost.dom = doms[0];
    }
  }
  let eff = m[2];
  const post = /^\[(Reaction|Action)\] — (.+)$/i.exec(eff);
  if (post) { if (timing) return { why: `reads "${text}"` }; timing = post[1].toLowerCase(); eff = post[2]; }
  const add = /^\[Add\] ((?:\[e\d+\]|\{[A-Za-z]+\})+)\.$/i.exec(eff);
  if (add) {
    // An Add the engine uses only while paying (§357.1.a, §430.3), so its own cost may only be {T} and "Kill this" (Gold, §187.5).
    if (cost.e || cost.q || !cost.tap) return { why: `reads "${text}" (an Add with a cost beyond {T})` };
    const e = Number(/\[e(\d+)\]/.exec(add[1])?.[1] || 0);
    return { timing, cost, add: { e, p: syms(add[1]) } };
  }
  const got = clauses(eff.replace(/\.$/, ""));
  if (!got) return { why: `reads "${text}"` };
  return { timing, cost, effects: got };
}
// What an Add's resources may pay for (docs/rules-rulings.md, turn solver premises 9.3).
const ADD_ONLY = [[/^Spend this Energy only during showdowns\.$/i, "showdown"], [/^Use only to play gear or use gear abilities\.$/i, "gear"], [/^Use only to play spells\.$/i, "spell"]];
