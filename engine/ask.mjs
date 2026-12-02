// Every decision goes through `ask`, which accepts only an offered id, so a player (random, heuristic or an agent) can only
// ever make a legal move. A player is `{ choose({ view, kind, options }) → option id }` (sync or async).
import { log, who, viewFor } from "./state.mjs";

export async function ask(s, players, side, kind, options) {
  if (options.length === 1) return options[0];
  const id = await players[side].choose({ view: viewFor(s, side), kind, options: options.map((o) => ({ id: o.id, label: o.label })) });
  const hit = options.find((o) => o.id === id);
  if (hit) return hit;
  log(s, `${who(side)} answered ${JSON.stringify(id)}, not offered for ${kind}; the default was used`);
  s.badAnswers = (s.badAnswers || 0) + 1;
  return options.find((o) => o.id === "pass" || o.id === "done") || options[0];
}
