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
//   sentence one clause, or clauses joined by ", then "; a card is its sentences in order, plus its [Action]/[Reaction]/[Hidden] lines
import { sentencesOf } from "../lib/cardtext.mjs";

const T = /^(?:(?:a|an) (?:(enemy|friendly) )?unit|(?:all|each) (?:(enemy|friendly) )?units|(your|friendly) units)(?: (at a battlefield|at battlefields|in a base|in bases))?(?: with (\d+) M or (less|more))?$/i;

// A target phrase → { who: "unit" (chosen as the spell is played, §355) | "each" (all of them as it resolves), side, where, max, min }.
export function target(text) {
  const m = T.exec(text.trim());
  if (!m) return null;
  const each = !/^(?:a|an) /i.test(text.trim());
  const side = (m[1] || m[2] || (m[3] ? "friendly" : "any")).toLowerCase();
  const where = !m[4] ? "any" : /battlefield/i.test(m[4]) ? "bf" : "base";
  return { who: each ? "each" : "unit", kind: "unit", side, where, ...(m[5] ? { [m[6].toLowerCase() === "less" ? "max" : "min"]: Number(m[5]) } : {}) };
}

const CLAUSES = [
  [/^deal (\d+) to (.+)$/i, (m, t) => ({ op: "damage", n: Number(m[1]), target: t(m[2]) })],
  [/^kill (.+)$/i, (m, t) => ({ op: "kill", target: t(m[1]) })],
  [/^stun (.+)$/i, (m, t) => ({ op: "stun", target: t(m[1]) })],
  [/^buff (.+)$/i, (m, t) => ({ op: "buff", target: t(m[1]) })],
  [/^ready (.+)$/i, (m, t) => ({ op: "ready", target: t(m[1]) })],
  [/^exhaust (.+)$/i, (m, t) => ({ op: "exhaust", target: t(m[1]) })],
  [/^heal (.+)$/i, (m, t) => ({ op: "heal", target: t(m[1]) })],
  [/^recall (.+)$/i, (m, t) => ({ op: "recall", target: t(m[1]) })],
  [/^return (.+) to (?:its owner's|their owners') hands?$/i, (m, t) => ({ op: "bounce", target: t(m[1]) })],
  [/^give (.+?) ([+-]\d+) M this turn(, to a minimum of 1 M)?$/i, (m, t) => ({ op: "might", n: Number(m[2]), until: "turn", ...(m[3] ? { floor: 1 } : {}), target: t(m[1]) })],
  [/^draw (\d+|a card)$/i, (m) => ({ op: "draw", n: /^\d+$/.test(m[1]) ? Number(m[1]) : 1 })],
  [/^counter a spell$/i, () => ({ op: "counter", target: { who: "unit", kind: "spell", side: "any", where: "any" } })],
];

// One clause → an effect, or null when it isn't exactly one of the shapes.
function clause(text) {
  for (const [re, make] of CLAUSES) {
    const m = re.exec(text.trim());
    if (!m) continue;
    let bad = false;
    const e = make(m, (x) => { const t = target(x); if (!t) bad = true; return t; });
    return bad ? null : e;
  }
  return null;
}

// A spell's text → { effects, why }. `why` is every sentence (or kind of line) the engine can't run, empty when it can.
// Each effect's `target` is a spec, or absent (draw). "who: unit" targets are chosen as the spell is played, one slot each.
export function readSpell(card) {
  const effects = [], why = [];
  for (const sn of sentencesOf(card)) {
    if (sn.reminderOnly) continue;
    if (/^\[(Action|Reaction|Hidden)\]$/i.test(sn.text)) continue;   // timing is `timing()` in turn.mjs; hiding is not played yet
    const parts = sn.text.replace(/\.$/, "").split(/,? then /i), got = parts.map(clause);
    if (got.some((e) => !e)) { why.push(`reads "${sn.text}"`); continue; }
    effects.push(...got);
  }
  if (!effects.length && !why.length) why.push("no effect");
  return { effects, why };
}

// ── permanents (phase 3 slice 2) ────────────────────────────────────────────────────────
// A unit or gear is read the same strict way: each sentence is one of
//   keywords    a comma list of keywords the engine runs: Reaction, Action, Ambush, Tank, Backline, Assault [N], Shield [N], Temporary,
//               Accelerate (§805), Deflect [N] (§809), Ganking (§810), Hidden (§811)
//   enters      "I enter ready." (§369.3: a replacement effect on how the unit enters; §805.6 is the same event for Accelerate)
//   play trigger  "When you play me, <sentence>": the sentence is read as a spell's is (§383.3: it goes on the chain when it triggers)
// Anything else (Deflect, Ganking, Equip, Deathknell, activated abilities, statics, "you may", conditions) makes the card unrunnable.
// Gear runs only with no text of its own so far.
const RUN_KW = /^(Reaction|Action|Ambush|Tank|Backline|Assault|Shield|Temporary|Accelerate|Deflect|Ganking|Hidden)$/i;
const KW_LINE = /^\[([A-Za-z'-]+)(?: \d+)?\](?:,\s*\[([A-Za-z'-]+)(?: \d+)?\])*$/;
const kwNames = (text) => [...text.matchAll(/\[([A-Za-z'-]+)(?: \d+)?\]/g)].map((m) => m[1]);

// → { effects, enters, why }: `effects` are the play trigger's (a trigger's targets are chosen when it goes on the chain, §355.5.b).
export function readPermanent(card) {
  const out = { effects: [], enters: null, why: [] };
  for (const sn of sentencesOf(card)) {
    if (sn.reminderOnly) continue;
    const text = sn.text;
    if (KW_LINE.test(text)) {
      const bad = kwNames(text).filter((k) => !RUN_KW.test(k));
      if (bad.length) out.why.push(`keyword [${bad[0]}]`);
      continue;
    }
    if (card.t === "Gear") { out.why.push(`reads "${text}"`); continue; }
    if (/^I enter ready\.$/i.test(text)) { out.enters = "ready"; continue; }
    const tr = /^When you play me, (.+)$/i.exec(text);
    const parts = tr && tr[1].replace(/\.$/, "").split(/,? then /i), got = parts && parts.map(clause);
    if (!got || got.some((e) => !e)) { out.why.push(`reads "${text}"`); continue; }
    out.effects.push(...got);
  }
  return out;
}
