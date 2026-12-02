// Prints a legend's list and whole traced games from calibrate's own game set (frozen 30 Nov inputs).
// usage: node games.mjs <legend> <foe label> [nGames=1] [--full] [--list]
import { readFile } from "node:fs/promises";
import { loadCatalog } from "../../scripts/state.mjs";
import { calibrationSet, topLists } from "../../lib/calibrate.mjs";
import { matchPlayers, matchGame } from "../../lib/match.mjs";

const R = new URL("../../", import.meta.url).pathname;
const rj = async (f) => JSON.parse(await readFile(R + f, "utf8"));
const [L, foeLabel, nArg] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const full = process.argv.includes("--full"), showList = process.argv.includes("--list");
const nGames = Number(nArg || 1);
const cat = await loadCatalog();
const W = await rj("data/winrates.json"), snap = await rj("data/decks.json"), saved = await rj("docs/calibration-model.json");
const { by } = calibrationSet(cat, snap.decks, W, { since: "2026-10-16", N: 99, banned: cat.bannedNames, until: "2026-11-30" });
const legends = saved.legends.filter((M) => by[M]?.length);
const me = topLists(by[L], 1)[0];
const foes = legends.filter((M) => M !== L).flatMap((M) => topLists(by[M], 3).map((d) => ({ label: M, cards: d.cards })));
const nameOf = (k) => cat.BY.get(k)?.n || k;
if (showList) {
  const show = (cards) => Object.entries(cards).map(([k, q]) => `${q} ${nameOf(k)}`).join("; ");
  console.log(`${L} list (${me.id || ""} ${me.dt || ""} ${me.tour ? "tour pl " + me.pl : ""}):\n  ${show(me.cards)}`);
  if (foeLabel && foeLabel !== "-") { const fo = foes.find((f) => f.label === foeLabel); console.log(`${foeLabel} list:\n  ${show(fo.cards)}`); }
}
if (foeLabel && foeLabel !== "-") {
  const P = matchPlayers({ cards: me.cards }, cat, foes);
  const idx = []; for (let i = 0; idx.length < nGames && i < foes.length * 4; i++) if (P.them[i % P.them.length].label === foeLabel) idx.push(i);
  for (const i of idx) {
    const ev = [];
    const g = matchGame(P.me, P.them, i, { trace: (e) => ev.push(e) });
    console.log(`\n### game ${i}: ${L} vs ${foeLabel}, ${i % 2 ? foeLabel + " first" : L + " first"} → winner ${g.winner === 0 ? L : g.winner === 1 ? foeLabel : "none"}, end turn ${g.endTurn}, score ${g.at8.join("-")}`);
    for (const e of ev) {
      const who = e.side === 0 ? L : foeLabel;
      console.log(`T${e.turn} ${who.padEnd(10)} ${e.before.join("-")}→${e.score.join("-")} gold ${e.gold} runes ${e.runes} | played: ${e.left.join(", ") || "-"}${e.champ ? " | champ " + e.champ : ""}`);
      console.log(`     board: ${e.units.join(", ") || "-"}${e.gear.length ? " | gear " + e.gear.join(", ") : ""}`);
      if (full) console.log("     " + (e.full || []).join("\n     "));
      else console.log(`     line: ${(e.line || []).join(" | ").slice(0, 300)}`);
    }
  }
}
process.exit(0);
