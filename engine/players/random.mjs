// A player that picks uniformly among the offered options. For fuzzing: it must never crash the engine or reach an illegal state.
import { rng } from "../../lib/sim.mjs";

export function randomPlayer(seed = 1) {
  const r = rng(seed);
  return { name: "random", choose({ options }) { return options[Math.floor(r() * options.length)].id; } };
}
