// Games between the phase 5 lists (engine/target-lists.json, each legend's list #1), with any player on either side.
//   node engine/play.mjs                                    heuristic against heuristic, every pairing, 20 games each
//   node engine/play.mjs --a heuristic --b random --games 40
//   node engine/play.mjs --pair Viktor-Diana --games 10 --log   one pairing; --log prints the first game's log
// Sides alternate who goes first. Not a verdict on the decks: it checks the players and the engine (crashes, bad answers,
// game length, how often each side reacts on the other's turn). The verdict is phase 5, with agent players.
import { loadCatalog } from "../scripts/state.mjs";
import { targetLists, TARGET_LEGENDS } from "./target.mjs";
import { newGame } from "./state.mjs";
import { playGame } from "./turn.mjs";
import { randomPlayer } from "./players/random.mjs";
import { heuristicPlayer } from "./players/heuristic.mjs";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const cat = await loadCatalog(), { lists } = await targetLists(cat);
const make = (kind, seed) => (kind === "random" ? randomPlayer(seed) : heuristicPlayer({ cat }));
const A = arg("a", "heuristic"), B = arg("b", "heuristic"), N = +arg("games", 20);
const pairs = arg("pair") ? [arg("pair").split("-")] : TARGET_LEGENDS.flatMap((x, i) => TARGET_LEGENDS.slice(i + 1).map((y) => [x, y]));

export function reactions(s) {
  // plays made on the other side's turn: a card played, an ability used, or a facedown card revealed while not the active player
  const n = [0, 0];
  for (const e of s.log) { const m = /^([AB]) (plays|uses|casts) /.exec(e.text); if (m && "AB".indexOf(m[1]) !== e.side) n["AB".indexOf(m[1])]++; }
  return n;
}

for (const [L1, L2] of pairs) {
  const t0 = Date.now(), wins = [0, 0, 0], turns = [], react = [0, 0];
  let bad = 0, crashes = 0;
  for (let g = 0; g < N; g++) {
    const s = newGame(lists[L1][0].cards, lists[L2][0].cards, cat, { seed: 500 + g, first: g % 2 });
    try {
      await playGame(s, [make(A, 2 * g + 1), make(B, 2 * g + 2)]);
    } catch (e) {
      crashes++; console.log(`  game ${g} crashed: ${e.stack.split("\n").slice(0, 3).join(" | ")}`); continue;
    }
    wins[s.winner === -1 ? 2 : s.winner]++; turns.push(s.turn); bad += s.badAnswers || 0;
    const r = reactions(s); react[0] += r[0]; react[1] += r[1];
    if (g === 0 && process.argv.includes("--log")) for (const e of s.log) console.log(`  T${e.turn} ${"AB"[e.side]}| ${e.text}`);
  }
  const avg = turns.length ? (turns.reduce((a, b) => a + b, 0) / turns.length).toFixed(1) : "-";
  console.log(`${L1} (${A}) vs ${L2} (${B}): ${wins[0]}-${wins[1]}${wins[2] ? `, ${wins[2]} unfinished` : ""} in ${N}; ${avg} turns on average; `
    + `plays on the other's turn ${react[0]} / ${react[1]}; ${bad} bad answers; ${crashes} crashes; ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}
