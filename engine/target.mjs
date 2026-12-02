// The engine's worklist: what phase 5's decks need that the engine can't run yet (engine/README.md, "The target").
//   node engine/target.mjs            counts per deck, then what blocks the cards, by mechanic, most cards first
//   node engine/target.mjs -v         also each blocked card with its reasons
//   node engine/target.mjs --rebuild  re-pick the lists from data/decks.json (frozen inputs below) and rewrite target-lists.json
//
// The lists are hand-kept in engine/target-lists.json once written, so the daily refresh can't move the target. They are what
// `calibrate --legal --until 2026-11-30 --legend-set docs/calibration-model.json` plays: each legend's top 3 lists (placed first, then newest).
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { loadCatalog } from "../scripts/state.mjs";
import { calibrationSet, topLists } from "../lib/calibrate.mjs";
import { unrunnable } from "./effects.mjs";

export const TARGET_LEGENDS = ["Viktor", "Diana", "Ornn"];
const FILE = new URL("./target-lists.json", import.meta.url);
const root = (p) => new URL(`../${p}`, import.meta.url);

export async function targetLists(cat) {
  if (!process.argv.includes("--rebuild") && existsSync(FILE)) return JSON.parse(readFileSync(FILE, "utf8"));
  const W = JSON.parse(readFileSync(root("data/winrates.json"), "utf8")), snap = JSON.parse(readFileSync(root("data/decks.json"), "utf8"));
  const { by } = calibrationSet(cat, snap.decks, W, { since: "2026-10-16", N: 99, banned: cat.bannedNames, until: "2026-11-30" });
  const out = { frozen: { since: "2026-10-16", until: "2026-11-30", legal: true }, lists: {} };
  for (const L of TARGET_LEGENDS) out.lists[L] = topLists(by[L] || [], 3).map((d) => ({ event: d.ev || null, date: d.dt, place: d.pl ?? null, cards: d.cards }));
  writeFileSync(FILE, JSON.stringify(out, null, 1));
  return out;
}

// A mechanic, from the reason a card gives: its keyword, or the effect's first words (numbers and costs taken out), without the
// trigger phrase, so "When you play me, play a 1 M Recruit…" and "When I attack, play a 1 M Recruit…" count as one thing to build.
export const mechanic = (why) => (/^keyword \[/.test(why) ? why : why.replace(/^reads "/, "").replace(/"$/, "").replace(/^(?:when|whenever|at) [^,]+, /i, "").replace(/\[e\d+\]|\{\w+\}|\d+/g, "N").split(/\s+/).slice(0, 4).join(" "));

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const cat = await loadCatalog(), { lists } = await targetLists(cat), verbose = process.argv.includes("-v");
  const blockers = new Map();
  for (const L of TARGET_LEGENDS) {
    for (const [i, d] of lists[L].entries()) {
      const names = new Set(), bad = new Map();
      for (const [code, q] of Object.entries(d.cards)) {
        const c = cat.BY.get(code);
        if (!c || /^(Rune)$/.test(c.t)) continue;
        names.add(c.n);
        const why = c.t === "Battlefield" || c.t === "Legend" ? (c.x ? [`reads "${c.x.replace(/\n/g, " / ").slice(0, 90)}"`] : []) : unrunnable(c);
        if (why.length) bad.set(c.n, { c, why });
      }
      console.log(`${L} #${i + 1} (${d.event || "?"}, ${d.date}, place ${d.place ?? "-"}): ${names.size - bad.size} of ${names.size} cards run`);
      for (const [n, v] of bad) {
        if (verbose) console.log(`    ${v.c.t} ${n}: ${v.why.join("; ").slice(0, 150)}`);
        for (const w of v.why) { const k = mechanic(w), b = blockers.get(k) || { cards: new Set(), sample: w }; b.cards.add(n); blockers.set(k, b); }
      }
    }
  }
  console.log("\nBlocking, by mechanic (distinct cards, most first):");
  for (const [k, b] of [...blockers].sort((a, b) => b[1].cards.size - a[1].cards.size).slice(0, 25)) console.log(`  ${String(b.cards.size).padStart(3)}  ${k}   e.g. ${[...b.cards].slice(0, 3).join(", ")}`);
}
