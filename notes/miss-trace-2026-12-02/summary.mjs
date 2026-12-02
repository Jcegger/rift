// Replays calibrate's own games for chosen legends (frozen 30 Nov inputs) and summarises them.
// usage: node summary.mjs Viktor Diana ...
import { readFile, writeFile } from "node:fs/promises";
import { loadCatalog } from "../../scripts/state.mjs";
import { calibrationSet, topLists } from "../../lib/calibrate.mjs";
import { matchRecordsPar } from "../../lib/match-pool.mjs";

const R = new URL("../../", import.meta.url).pathname;
const OUT = (process.env.TMPDIR || "/tmp") + "/";
const rj = async (f) => JSON.parse(await readFile(R + f, "utf8"));
const cat = await loadCatalog();
const W = await rj("data/winrates.json"), snap = await rj("data/decks.json"), saved = await rj("docs/calibration-model.json");
const { by } = calibrationSet(cat, snap.decks, W, { since: "2026-10-16", N: 99, banned: cat.bannedNames, until: "2026-11-30" });
const legends = saved.legends.filter((L) => by[L]?.length);
const K = 3, reps = 4;
const want = process.argv.slice(2);
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
const pc = (x) => `${(100 * x).toFixed(0)}%`;

for (const L of want) {
  const me = topLists(by[L], 1)[0];
  const foes = legends.filter((M) => M !== L).flatMap((M) => topLists(by[M], K).map((d) => ({ label: M, cards: d.cards })));
  const recs = await matchRecordsPar({ cards: me.cards }, cat, foes, { games: foes.length * reps, policy: "solver", hiddenHands: false, hiddenDown: true, caution: 0, defendAll: true });
  await writeFile(OUT + `recs-${L.replace(/\W/g, "_")}.json`, JSON.stringify({ L, list: me.id || me.n || null, recs }));
  const won = recs.filter((g) => g.winner === 0).length, lost = recs.filter((g) => g.winner === 1).length, to = recs.length - won - lost;
  console.log(`\n== ${L}: ${recs.length} games as ${L}, won ${won} lost ${lost} timeout ${to} → ${pc(won / (won + lost || 1))}`);
  const f = (k, who = "s") => mean(recs.map((g) => g[who][k] || 0)).toFixed(2);
  console.log(`   per game  holds ${f("holds")} conquers ${f("conquers")} stops ${f("stops")} defended ${f("defended")} | theirs: holds ${f("holds", "o")} stops ${f("stops", "o")} | end turn ${mean(recs.map((g) => g.endTurn || 0)).toFixed(1)}`);
  console.log(`   at turn 8, score ${mean(recs.map((g) => g.at8[0])).toFixed(2)} vs ${mean(recs.map((g) => g.at8[1])).toFixed(2)}; seat 1st ${pc(mean(recs.filter((g) => g.i % 2 === 0).map((g) => +(g.winner === 0))))} / 2nd ${pc(mean(recs.filter((g) => g.i % 2 === 1).map((g) => +(g.winner === 0))))}`);
  const by2 = {};
  for (const g of recs) { const o = (by2[g.label] ||= { n: 0, w: 0, h: 0, c: 0 }); o.n++; o.w += g.winner === 0; o.h += g.s.holds; o.c += g.s.conquers; }
  console.log("   vs:", Object.entries(by2).sort((a, b) => b[1].w / b[1].n - a[1].w / a[1].n).map(([k, o]) => `${k} ${pc(o.w / o.n)}`).join(", "));
  console.log(`   errors: ${recs.reduce((a, g) => a + (g.solveErrors ? g.solveErrors[0] + g.solveErrors[1] : 0), 0)}`);
}
process.exit(0);
