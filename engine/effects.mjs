// What a spell does: phase 2 slice 3 of engine/README.md. A few synthetic ops, carried on a test card as `fx`, so the chain
// (§327–340) can be tested before card effects exist. Phase 3 replaces `fxOf` with an executor over `lib/cardtext.mjs`
// `compile()`; until then a catalog spell has no `fx` and is never offered.
//
//   fx = { op: "damage", n, target: "unit-bf" }           deal n to a unit at a battlefield
//        { op: "recall", target: "friendly-unit-bf" }      recall a friendly unit at a battlefield (§456: not a move)
//        { op: "counter", target: "spell" }                counter a spell on the chain (§426)
//        { op: "draw", n }                                 draw n
import { draw, log, who } from "./state.mjs";

export const fxOf = (card) => card.fx || null;

const unitById = (s, id) => s.players.flatMap((p) => p.units).find((u) => u.id === id) || null;

// Does `ref` still meet the target's requirements, for a spell controlled by `ctrl` (§358.1 when played, §359.3.e.2 when it
// resolves)? A unit that left the board is not the same object, even if it came back (§359.3.e.4).
function legal(s, kind, ctrl, ref, selfId) {
  if (kind === "spell") return s.chain.find((i) => i.id === ref.id && i.id !== selfId) || null;   // §355.9.c: never itself
  const u = unitById(s, ref.id);
  if (!u || u.at < 0) return null;
  if (kind === "friendly-unit-bf" && u.owner !== ctrl) return null;
  return u;
}

// Every legal choice for a spell's target as it is played (§355). One entry with no ref when the spell has no target; none at
// all when it needs a target and has no legal one, so it can't be played (§358.1).
export function targetsFor(s, side, fx) {
  if (!fx.target) return [{ key: "-", label: "", ref: null }];
  if (fx.target === "spell") return s.chain.map((i) => ({ key: `i${i.id}`, label: ` targeting ${who(i.ctrl)}'s ${i.card.n}`, ref: { kind: "spell", id: i.id } }));
  return s.players.flatMap((p) => p.units)
    .filter((u) => legal(s, fx.target, side, { id: u.id }))
    .map((u) => ({ key: `u${u.id}`, label: ` targeting ${who(u.owner)}'s ${u.card.n} (${u.id})`, ref: { kind: "unit", id: u.id } }));
}

// §340.1, §359.3.d: the newest item resolves and its card goes to its owner's trash. An illegal target makes the instruction
// Ignored (§359.3.e.5–7); the spell still counts as played (§359.3.e.10). Damage is only marked here: the cleanup after the
// resolution kills (§321.1, §323.4).
export function resolve(s, item) {
  const fx = fxOf(item.card), n = item.card.n;
  const t = item.target ? legal(s, fx.target, item.ctrl, item.target, item.id) : null;
  if (item.target && !t) log(s, `${n} mistargets: ignored (§359.3.e.5)`);
  else if (fx.op === "damage") { t.damage = (t.damage || 0) + fx.n; log(s, `${n} deals ${fx.n} to ${t.card.n}`); }
  else if (fx.op === "recall") { t.at = -1; log(s, `${n} recalls ${t.card.n}`); }
  else if (fx.op === "counter") {                                       // §426.1.a: cleared from the chain, to the trash; no refund (§426.1.c)
    s.chain.splice(s.chain.indexOf(t), 1);
    s.players[t.owner].trash.push({ id: t.id, card: t.card, owner: t.owner });
    log(s, `${n} counters ${t.card.n}`);
  } else if (fx.op === "draw") { draw(s, item.ctrl, fx.n); log(s, `${who(item.ctrl)} draws ${fx.n}`); }
  s.players[item.owner].trash.push({ id: item.id, card: item.card, owner: item.owner });
}
