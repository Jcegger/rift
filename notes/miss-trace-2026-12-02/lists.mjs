// Win rate of a legend's top-k lists against the same calibration field: how much does the list picked decide the number?
// usage: node lists.mjs <legend> [k=5]
import { readFile } from "node:fs/promises";
import { loadCatalog } from "../../scripts/state.mjs";
import { calibrationSet, topLists } from "../../lib/calibrate.mjs";
import { matchRecordsPar } from "../../lib/match-pool.mjs";

const R = new URL("../../", import.meta.url).pathname;
const rj = async (f) => JSON.parse(await readFile(R + f, "utf8"));
const [L, kArg] = process.argv.slice(2);
const k = Number(kArg || 5);
const cat = await loadCatalog();
const W = await rj("data/winrates.json"), snap = await rj("data/decks.json"), saved = await rj("docs/calibration-model.json");
const { by } = calibrationSet(cat, snap.decks, W, { since: "2026-10-16", N: 99, banned: cat.bannedNames, until: "2026-11-30" });
const legends = saved.legends.filter((M) => by[M]?.length);
const foes = legends.filter((M) => M !== L).flatMap((M) => topLists(by[M], 3).map((d) => ({ label: M, cards: d.cards })));
const lists = topLists(by[L], k);
console.log(`${L}: ${by[L].length} lists in the window; the top ${lists.length} by placing then newest, each ${foes.length * 4} games vs the calibration field`);
for (const [j, d] of lists.entries()) {
  const recs = await matchRecordsPar({ cards: d.cards }, cat, foes, { games: foes.length * 4, policy: "solver", hiddenHands: false, hiddenDown: true, caution: 0, defendAll: true });
  const w = recs.filter((g) => g.winner === 0).length, l = recs.filter((g) => g.winner === 1).length;
  console.log(`  #${j + 1}  ${d.dt || "?"}  ${d.tour ? "placed " + d.pl : "unplaced"}  ${(100 * w / (w + l || 1)).toFixed(0)}%  (${w}-${l})`);
}
process.exit(0);
