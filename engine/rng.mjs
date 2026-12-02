// The engine's seeded RNG lives in the game state (`state.rng`, one integer), so a saved state resumes the same stream and
// a game replays exactly from its seed. mulberry32, as in lib/sim.mjs.
export function next(s) {
  s.rng = (s.rng + 0x6d2b79f5) >>> 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function shuffle(s, xs) {
  for (let i = xs.length - 1; i > 0; i--) { const j = Math.floor(next(s) * (i + 1)); [xs[i], xs[j]] = [xs[j], xs[i]]; }
  return xs;
}
