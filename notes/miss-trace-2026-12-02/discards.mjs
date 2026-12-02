// Tallies what a legend's side discards in calibrate's own games (from the solver's "discard X" log lines).
// usage: node discards.mjs <legend> [nGames=40]
import { readFile } from "node:fs/promises";
import { loadCatalog } from "../../scripts/state.mjs";
import { calibrationSet, topLists } from "../../lib/calibrate.mjs";
import { matchPlayers, matchGame } from "../../lib/match.mjs";

const R = new URL("../../", import.meta.url).pathname;
const rj = async (f) => JSON.parse(await readFile(R + f, "utf8"));
const [L, nArg] = process.argv.slice(2);
const N = Number(nArg || 40);
const cat = await loadCatalog();
const W = await rj("data/winrates.json"), snap = await rj("data/decks.json"), saved = await rj("docs/calibration-model.json");
const { by } = calibrationSet(cat, snap.decks, W, { since: "2026-10-16", N: 99, banned: cat.bannedNames, until: "2026-11-30" });
const legends = saved.legends.filter((M) => by[M]?.length);
const me = topLists(by[L], 1)[0];
const foes = legends.filter((M) => M !== L).flatMap((M) => topLists(by[M], 3).map((d) => ({ label: M, cards: d.cards })));
const P = matchPlayers({ cards: me.cards }, cat, foes);
const tally = {}, played = {}; let disc = 0, turns = 0, t0 = Date.now();
for (let i = 0; i < N; i++) {
  const ev = [];
  matchGame(P.me, P.them, i, { trace: (e) => ev.push(e) });
  for (const e of ev) {
    if (e.side !== 0) continue;
    turns++;
    for (const l of e.full || []) { const m = /^\s*discard (.+)$/.exec(l); if (m) { disc++; tally[m[1]] = (tally[m[1]] || 0) + 1; } }
    for (const c of e.left) played[c] = (played[c] || 0) + 1;
  }
}
const copies = {}; for (const [k, q] of Object.entries(me.cards)) copies[cat.BY.get(k)?.n || k] = q;
console.log(`${L}: ${N} games, ${turns} own turns, ${disc} discards (${(disc / N).toFixed(2)} a game) in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
console.log("discarded, most first (copies in list / cost):");
for (const [n, k] of Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 14)) {
  const c = cat.cards.find((x) => x.n === n && !x.v) || cat.cards.find((x) => x.n === n);
  console.log(`  ${String(k).padStart(3)}  ${n}  (x${copies[n] ?? "?"}, e${c?.e ?? "?"}${c?.p ? " p" + c.p : ""}, ${c?.t})`);
}
process.exit(0);
