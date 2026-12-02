// How much of the card pool the engine can run, and what stops the rest (phase 3, engine/README.md).
//   node engine/coverage.mjs            by type, with the commonest reasons
//   node engine/coverage.mjs Spell -v   every card that can't run, with its reasons
import { readFileSync } from "node:fs";
import { unrunnable } from "./effects.mjs";

const cards = JSON.parse(readFileSync(new URL("../data/cards.json", import.meta.url), "utf8")).cards;
const want = process.argv[2] && !process.argv[2].startsWith("-") ? process.argv[2] : null;
const verbose = process.argv.includes("-v");
const byType = {};
for (const c of cards) {
  if (!/^(Unit|Spell|Gear|Legend)$/.test(c.t) || (want && c.t !== want)) continue;
  const why = unrunnable(c), row = (byType[c.t] ||= { total: 0, ok: 0, reasons: {} });
  row.total++;
  if (!why.length) row.ok++;
  else { for (const w of why) row.reasons[w] = (row.reasons[w] || 0) + 1; if (verbose) console.log(`${c.n}: ${why.join("; ")}`); }
}
for (const [t, r] of Object.entries(byType)) {
  const top = Object.entries(r.reasons).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k} ${v}`).join(", ");
  console.log(`${t}: ${r.ok} of ${r.total} run${top ? `. Blocked by: ${top}` : ""}`);
}
