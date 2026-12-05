// Where do Viktor's points come from? Read-only over the phase 5 logs (play.mjs --watch output).
//   node notes/phase5-2026-12-03/trace.mjs [log files...]      (default: every viktor-diana-*.txt and viktor-ornn-*.txt here)
// Per game: who went first, the score, holds and conquers by side, where Recruits were played (base or a battlefield),
// Sprite tokens, and each side's plays on the other's turn. Totals at the end. No game is run.
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const files = process.argv.length > 2 ? process.argv.slice(2)
  : readdirSync(here).filter((f) => /^viktor-(diana|ornn)-.*\.txt$/.test(f)).sort().map((f) => join(here, f));

const games = [];
for (const f of files) {
  let g = null;
  for (const line of readFileSync(f, "utf8").split("\n")) {
    let m = /^=== game (\d+): A (\w+) \(\w+\) vs B (\w+) \(\w+\), ([AB]) goes first ===/.exec(line);
    if (m) {
      g = { file: f.split("/").pop(), n: +m[1], A: m[2], B: m[3], first: m[4], score: null, winner: null,
        holds: { A: 0, B: 0 }, conquers: { A: 0, B: 0 }, recruitBase: 0, recruitBf: 0, spriteReady: 0, spriteBase: 0,
        other: { A: 0, B: 0 } };
      games.push(g); continue;
    }
    if (!g) continue;
    m = /^T(\d+) ([AB])\| \2 wins (\d+)-(\d+)/.exec(line);
    if (m) { g.winner = m[2]; g.score = `${m[3]}-${m[4]}`; continue; }
    m = /^T\d+ ([AB])\| \1 (holds|conquers) /.exec(line);
    if (m) { (m[2] === "holds" ? g.holds : g.conquers)[m[1]]++; continue; }
    m = /^T\d+ A\| A plays a Recruit token to (base|.+)$/.exec(line);
    if (m) { m[1] === "base" ? g.recruitBase++ : g.recruitBf++; continue; }
    m = /^T\d+ A\| A plays a Sprite token to base( ready)?$/.exec(line);
    if (m) { m[1] ? g.spriteReady++ : g.spriteBase++; continue; }
  }
}

const pad = (s, n) => String(s).padEnd(n);
console.log(`${pad("log", 38)}${pad("g", 3)}${pad("first", 6)}${pad("won", 5)}${pad("score", 6)}${pad("A holds/conq", 14)}${pad("B holds/conq", 14)}${pad("Recruit base/bf", 16)}Sprite ready/base`);
const tot = { n: 0, aWins: 0, aH: 0, aC: 0, bH: 0, bC: 0, rb: 0, rf: 0, sr: 0, sb: 0 };
for (const g of games) {
  if (!g.winner) continue;
  console.log(`${pad(g.file, 38)}${pad(g.n, 3)}${pad(g.first, 6)}${pad(g.winner, 5)}${pad(g.score, 6)}${pad(`${g.holds.A}/${g.conquers.A}`, 14)}${pad(`${g.holds.B}/${g.conquers.B}`, 14)}${pad(`${g.recruitBase}/${g.recruitBf}`, 16)}${g.spriteReady}/${g.spriteBase}`);
  tot.n++; tot.aWins += g.winner === "A"; tot.aH += g.holds.A; tot.aC += g.conquers.A; tot.bH += g.holds.B; tot.bC += g.conquers.B;
  tot.rb += g.recruitBase; tot.rf += g.recruitBf; tot.sr += g.spriteReady; tot.sb += g.spriteBase;
}
console.log(`\n${tot.n} finished games; A (Viktor) won ${tot.aWins}. Per game, A: ${(tot.aH / tot.n).toFixed(1)} holds + ${(tot.aC / tot.n).toFixed(1)} conquers; `
  + `B: ${(tot.bH / tot.n).toFixed(1)} holds + ${(tot.bC / tot.n).toFixed(1)} conquers. A's Recruits: ${tot.rb} to base, ${tot.rf} straight to a battlefield. Sprites: ${tot.sr} ready, ${tot.sb} not.`);
