// What a unit is right now: its Might and keywords, and how it leaves the board. Shared by turn.mjs (combat, cleanup) and
// effects.mjs (what spells do to units), so neither imports the other for these.
import { log } from "./state.mjs";
import { planOf } from "./effects.mjs";

// A unit carries three kinds of state beyond the card (phase 3 slice 1):
//   u.stun   §424: a binary state; a Stunned unit adds no Might to combat damage (§424.1.b) and loses it at end of turn (§424.1.a.2)
//   u.buff   §427, §702: one counter at most (§427.1.b.1, §702.3), worth +1 Might (§703); gone when the unit leaves play (§705)
//   u.mods   [{ n?, kw?, kn?, until: "turn" | "combat" | "lasting" }]: Might and keyword grants, each with its own expiry
// Only a keyword line counts: a line of nothing but bracketed keywords, with or without reminder text. A keyword named inside another
// sentence ("play a Sprite token with [Temporary]", "give it [Assault 2]") is something that sentence gives, not a printed keyword.
const KW_LINE = /^\s*(?:\[[A-Za-z'-]+(?: \d+)?\](?:,\s*)?)+(?:\s*\(.*\))?\s*$/;
const kwLines = (text) => (text || "").split("\n").filter((l) => KW_LINE.test(l)).join("\n");
export const kwValue = (text, kw) => { let n = 0; for (const m of kwLines(text).matchAll(new RegExp(`\\[${kw}(?:\\s+(\\d+))?\\]`, "gi"))) n += m[1] ? +m[1] : 1; return n; };

// A keyword the unit has: printed on the card, or granted by an effect still running.
export const hasKw = (u, kw) => new RegExp(`\\[${kw}(?:\\s+\\d+)?\\]`, "i").test(kwLines(u.card.x)) || (u.mods || []).some((m) => m.kw && m.kw.toLowerCase() === kw.toLowerCase());
export const kwN = (u, kw) => kwValue(u.card.x, kw) + (u.mods || []).filter((m) => m.kw && m.kw.toLowerCase() === kw.toLowerCase()).reduce((n, m) => n + (m.kn ?? 1), 0);

// Might now: printed, plus Buff (§703) and every Might grant, plus [Assault X] while an attacker (§807.1.c) and [Shield X]
// while a defender (§814.1); X omitted is 1.
export function might(u) {
  const base = (u.mods || []).findLast((x) => x.base != null);
  let m = base ? base.base : u.card.m ?? 0;
  if (u.buff) m += 1;
  m += u.cm || 0;                                                     // conditional statics, as of the last `refreshStatics`
  if (u.emp) m += planOf(u.card)?.empMight || 0;                      // "[Empowered][>] I have +N M." (§828)
  for (const x of u.mods || []) if (x.n) m += x.n;
  if (u.role === "attacker") m += kwN(u, "Assault");
  if (u.role === "defender") m += kwN(u, "Shield");
  return m;
}
// Conditional Might statics (§475, continuous): "While there's a stunned enemy unit here, I have +N M" (Kennen). Kept on the unit as `cm`
// and refreshed wherever the board changes (cleanup, after each effect), so `might(u)` needs no game state.
export function refreshStatics(s) {
  for (const p of s.players) for (const u of p.units) {
    const n = planOf(u.card)?.stunMight || 0;
    u.cm = n && u.at >= 0 && s.players.some((q) => q !== p && q.units.some((x) => x.at === u.at && x.stun)) ? n : 0;
    const bm = u.at >= 0 ? planOf(s.bfs[u.at].card)?.bfMight : null;        // the battlefield's statics on the units here
    for (const x of bm || []) if (x.when === "all" || (u.role === "defender" && p.units.filter((y) => y.at === u.at).length === 1)) u.cm += x.n;
  }
}
// What it adds to the combat damage step: its Might, unless Stunned (§424.1.b). Killing it still takes its full Might (§424.1.c).
export const strike = (u) => (u.stun ? 0 : might(u));

// To its owner's trash, unless it is a token: a token put in any non-board zone but the chain ceases to exist (§186.1).
export function toTrash(s, x) {
  if (x.on != null) detachGear(s, x);                                // Equipment that dies lets go of its unit (§718.1)
  if (x.card.t === "Unit") detachAll(s, x);                          // a unit that leaves drops its Equipment where it was (§435.4)
  if (!x.card.token) s.players[x.owner].trash.push({ id: x.id, card: x.card, owner: x.owner });
}

// ── Equipment (§435, §718, §818) ───────────────────────────────────────────────────────
// An attached gear has `g.on` (its unit's id). Its Might Bonus (`mb`, §718.4) and the keywords of its effect text (§718.3) are lasting
// mods on the unit, tagged with the gear's id so they leave with it. Attaching is not a move and changes no state (§435.4.a, §435.5).
// Detached, a gear is at the location its unit had (§435.4) and a cleanup recalls it from a battlefield (§459.1).
const unitOf = (s, id) => s.players.flatMap((p) => p.units).find((u) => u.id === id);
export function attach(s, g, u) {
  if (g.on === u.id) return;                                          // §435.1.g
  if (g.on != null) detachGear(s, g);                                 // §435.1.f
  g.on = u.id;
  const mb = g.card.mb || 0;
  (u.mods ||= []);
  if (mb) u.mods.push({ n: mb, until: "lasting", src: g.id });
  for (const k of planOf(g.card)?.grants || []) {
    if (k.shield) u.mods.push({ shield: true, until: "lasting", src: g.id });                 // Guardian Angel: see `kill`
    else if (k.freshMight) u.mods.push({ n: k.freshMight, until: "turn", src: g.id });        // Brutalizer: only the turn it was attached
    else u.mods.push({ kw: k.kw, kn: k.kn, until: "lasting", src: g.id });
  }
  log(s, `${g.card.n} is attached to ${u.card.n}`);
}
export function detachGear(s, g, from) {
  const u = from || unitOf(s, g.on);
  if (u) { u.mods = (u.mods || []).filter((m) => m.src !== g.id); g.at = u.at; }
  g.on = null;
}
export function detachAll(s, u) { for (const p of s.players) for (const g of p.gear) if (g.on === u.id) detachGear(s, g, u); }

export function kill(s, u) {
  const sh = (u.mods || []).find((m) => m.shield), ga = sh && s.players.flatMap((q) => q.gear).find((g) => g.id === sh.src);
  if (ga) {                                                           // "If I would die, kill Guardian Angel instead. Heal me, exhaust me, and recall me."
    killGear(s, ga); u.damage = 0; u.ready = false; u.at = -1; log(s, `${u.card.n} would die: ${ga.card.n} dies instead; it is healed, exhausted and recalled`);
    return;
  }
  const p = s.players[u.owner], dk = planOf(u.card)?.death;
  if (dk) s.pending.push({ card: u.card, owner: u.owner, ctrl: u.owner, plan: dk, src: u.id, srcAt: u.at });   // §808.1.d.2: on the chain before the card reaches the trash, from where it died (§808.1.d.3)
  // "When another unit you control dies" (§383.2.c.2): a watcher still on the board right after triggers; one that dies in the same
  // cleanup (lethal damage marked on it too) does not.
  for (const w of p.units) {
    if (w === u || (w.damage > 0 && w.damage >= might(w))) continue;
    for (const x of planOf(w.card)?.watch || []) if (x.ev === "die" && !(x.nonRecruit && (u.card.g || []).includes("Recruit"))) s.pending.push({ card: w.card, owner: w.owner, ctrl: w.owner, plan: x.plan, src: w.id, srcAt: w.at });
  }
  trigger(s, "die", u);                                              // "When it dies this turn": from where it died, like a Deathknell
  p.units.splice(p.units.indexOf(u), 1);
  toTrash(s, u);
  log(s, `${u.card.n} dies`);
}

// A gear dies: a Deathknell on it triggers from where it was (§808), and it goes to its owner's trash (a token ceases to exist, §186.1;
// an Equipment lets go of its unit, §718.1). Printed [Temporary] gear and "kill a gear" end here.
export function killGear(s, g) {
  const dk = planOf(g.card)?.death, gs = s.players[g.owner].gear;
  if (dk) s.pending.push({ card: g.card, owner: g.owner, ctrl: g.owner, plan: dk, src: g.id, srcAt: g.at ?? -1 });
  gs.splice(gs.indexOf(g), 1);
  toTrash(s, g);
  log(s, `${g.card.n} dies`);
}

// Back to its owner's hand: a new object, so a new id (§359.3.e.4); its buff and grants stay behind (§705). A token ceases to exist (§186.1).
export function bounce(s, u) {
  const p = s.players[u.owner];
  detachAll(s, u);
  p.units.splice(p.units.indexOf(u), 1);
  if (!u.card.token) p.hand.push({ id: s.nid++, card: u.card, owner: u.owner });
}

// Delayed triggers (§384): a registered "this turn" watcher (`s.delayed`: { ev: "die" | "damage", unit?, plan, card, owner, ctrl }) goes to the
// pending triggers when its event happens to a unit; `src` is that unit, for plans that act on it ("kill it").
export function trigger(s, ev, u) {
  for (const d of s.delayed || []) if (d.ev === ev && (d.unit == null || d.unit === u.id)) s.pending.push({ card: d.card, owner: d.owner, ctrl: d.ctrl, plan: d.plan, src: u.id, srcAt: u.at });
}
// A unit arrives at a location. At a battlefield its side doesn't control, it applies Contested if the battlefield isn't
// Contested already (§190.3.a.1); the showdown that follows decides control (§323.7, §348.2.a).
export function arrive(s, u, at) {
  u.at = at;
  if (at < 0) return;
  const b = s.bfs[at];
  if (b.ctrl !== u.owner && b.contested == null) b.contested = u.owner;
}

// "This turn" effects and Stun end in the ending phase (§317.2, §424.1.a.2); "this combat" ones when the combat does.
export function expire(s, until) {
  for (const p of s.players) for (const u of p.units) {
    if (u.mods) u.mods = u.mods.filter((m) => m.until === "lasting" || (until === "combat" && m.until === "turn"));
    if (until === "turn") { u.stun = false; u.movedT = false; }
  }
  if (until === "turn") { s.delayed = []; s.drawn = [0, 0]; s.lookDown = null; s.gearPlayed = [false, false]; }                              // "this turn" watchers end with the turn (§317.2)
  refreshStatics(s);
}
