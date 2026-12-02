// Per own-turn curve: units on board, own and opponent score, cards played, in calibrate's own games for a legend.
// usage: node curve.mjs <legend> [nGames=40]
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
const K = 7, acc = Array.from({ length: K }, () => ({ n: 0, my: 0, mine: 0, theirs: 0, played: 0, theirU: 0, hand: 0 }));
for (let i = 0; i < N; i++) {
  const ev = [];
  matchGame(P.me, P.them, i, { trace: (e) => ev.push(e) });
  const mineSide = ev.filter((e) => e.side === 0), theirSide = ev.filter((e) => e.side === 1);
  mineSide.slice(0, K).forEach((e, k) => {
    const a = acc[k]; a.n++; a.my += e.units.length; a.mine += e.score[0]; a.theirs += e.score[1]; a.played += e.left.length; a.hand += e.hand.length;
    const t = theirSide[k]; if (t) a.theirU += t.units.length;
  });
}
console.log(`${L}: own turn k → our units | their units (their next turn) | score ours-theirs | cards left hand | hand size before`);
acc.forEach((a, k) => a.n && console.log(`  own turn ${k + 1}: units ${(a.my / a.n).toFixed(1)} | ${(a.theirU / a.n).toFixed(1)} | ${(a.mine / a.n).toFixed(1)}-${(a.theirs / a.n).toFixed(1)} | played ${(a.played / a.n).toFixed(1)} | hand ${(a.hand / a.n).toFixed(1)}  (n=${a.n})`));
process.exit(0);
