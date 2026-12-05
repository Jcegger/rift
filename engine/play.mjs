// Games between the phase 5 lists (engine/target-lists.json, each legend's list #1), with any player on either side.
//   node engine/play.mjs                                    heuristic against heuristic, every pairing, 20 games each
//   node engine/play.mjs --a heuristic --b random --games 40
//   node engine/play.mjs --pair Viktor-Diana --games 10 --log   one pairing; --log prints the first game's log
//   node engine/play.mjs --pair Viktor-Diana --a agent [--max-calls 120]   a Claude agent (subscription only; 1 game unless --games)
//   --watch prints every event as it happens, with each agent pick and its reason (tail -f the output to follow a game);
//   --start N begins at game N (same seeds), to resume a batch
//   --model-a / --model-b <haiku|sonnet|opus> picks each agent's model (default haiku)
// Sides alternate who goes first. Not a verdict on the decks: it checks the players and the engine (crashes, bad answers,
// game length, how often each side reacts on the other's turn). The verdict is phase 5, with agent players.
import { loadCatalog } from "../scripts/state.mjs";
import { targetLists, TARGET_LEGENDS } from "./target.mjs";
import { newGame } from "./state.mjs";
import { playGame } from "./turn.mjs";
import { randomPlayer } from "./players/random.mjs";
import { heuristicPlayer } from "./players/heuristic.mjs";
import { agentPlayer } from "./players/agent.mjs";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const cat = await loadCatalog(), { lists } = await targetLists(cat);
const WATCH = process.argv.includes("--watch");
const pickLine = (side, legend) => ({ view, kind, label, why }) => console.log(`T${view.turn}     ${"AB"[side]} ${legend} agent (${kind}) -> ${label}${why ? `  "${why}"` : ""}`);
const make = (kind, seed, legend, side) => (kind === "random" ? randomPlayer(seed) : kind === "agent" ? agentPlayer({ cat, legend, model: arg(side === 0 ? "model-a" : "model-b", "haiku"), maxCalls: +arg("max-calls", 120), onPick: WATCH ? pickLine(side, legend) : null }) : heuristicPlayer({ cat }));
const A = arg("a", "heuristic"), B = arg("b", "heuristic"), N = +arg("games", A === "agent" || B === "agent" ? 1 : 20);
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
  for (let g = +arg("start", 0); g < N; g++) {
    const s = newGame(lists[L1][0].cards, lists[L2][0].cards, cat, { seed: 500 + g, first: g % 2 });
    const players = [make(A, 2 * g + 1, L1, 0), make(B, 2 * g + 2, L2, 1)];
    if (WATCH) {                                                         // every event as it is logged
      console.log(`\n=== game ${g}: A ${L1} (${A}) vs B ${L2} (${B}), ${"AB"[g % 2]} goes first ===`);
      const push = s.log.push.bind(s.log);
      s.log.push = (...es) => { for (const e of es) console.log(`T${e.turn} ${"AB"[e.side]}| ${e.text}`); return push(...es); };
    }
    try {
      await playGame(s, players);
    } catch (e) {
      crashes++; console.log(`  game ${g} crashed: ${e.stack.split("\n").slice(0, 3).join(" | ")}`); continue;
    }
    wins[s.winner === -1 ? 2 : s.winner]++; turns.push(s.turn); bad += s.badAnswers || 0;
    const r = reactions(s); react[0] += r[0]; react[1] += r[1];
    for (const [i, p] of players.entries()) if (p.meter) {
      const m = p.meter;
      console.log(`  game ${g}, ${"AB"[i]} agent: winner ${s.winner === -1 ? "none" : "AB"[s.winner]} ${s.players[0].score}-${s.players[1].score} in ${s.turn} turns; ${m.calls} calls, ${(m.seconds / 60).toFixed(1)} min in calls, `
        + `tokens in ${m.input} + cache read ${m.cacheRead} + cache write ${m.cacheWrite}, out ${m.output}; est. $${m.usd.toFixed(3)}; fallbacks ${JSON.stringify(m.fallback)}; CLI turns ${m.turns} for ${m.calls} calls${m.extraTurns.length ? ` (multi-turn: ${m.extraTurns.join("; ")})` : ""}${m.big.length ? `; big prompts: ${m.big.join("; ")}` : ""}`);
      for (const f of m.floods || []) console.log(`    flood: ${f}`);
      if (process.argv.includes("--why")) for (const w of m.why) console.log(`    ${w}`);
    }
    if (g === 0 && process.argv.includes("--log")) for (const e of s.log) console.log(`  T${e.turn} ${"AB"[e.side]}| ${e.text}`);
  }
  const avg = turns.length ? (turns.reduce((a, b) => a + b, 0) / turns.length).toFixed(1) : "-";
  console.log(`${L1} (${A}) vs ${L2} (${B}): ${wins[0]}-${wins[1]}${wins[2] ? `, ${wins[2]} unfinished` : ""} in ${N}; ${avg} turns on average; `
    + `plays on the other's turn ${react[0]} / ${react[1]}; ${bad} bad answers; ${crashes} crashes; ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}
