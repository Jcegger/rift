// A Claude agent player (engine/README.md phase 4): `claude -p` picks among the offered options. It sees what every player
// sees (`viewFor`, rendered as text) and answers with an option number; `ask` still accepts only an offered id.
//
// Cost (Decided 2 Dec; Jay 3 Dec): it runs on the personal login's subscription, never the API. It refuses to start when an
// API key or a cloud provider is in the environment, and strips them from the child's environment too. A subscription's
// usage window is small and a game asks a few hundred questions, so:
//   - only decisions that matter go to Claude: `main`, `showdown`, `chain`, `trigger-target` and the mulligan, with 2+ options;
//     everything else (damage assignment, who joins a move, where a token goes, "you may"…) goes to the heuristic;
//   - a hard cap of calls per game (`maxCalls`) and of estimated dollars (`maxUsd`, summed from each call's `total_cost_usd`,
//     an estimate under a subscription); past either, the heuristic plays the rest and the meter says so;
//   - each call runs in an empty scratch folder with no tools, no MCP servers, no settings (so no hooks or CLAUDE.md) and no
//     saved session, and the system prompt (rules + the legend's playbook) is the same every call, so it is cached.
// `player.meter` holds calls, tokens, estimated cost, seconds and fallbacks by reason.
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { heuristicPlayer } from "./heuristic.mjs";

export const API_ENV = ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CODE_USE_BEDROCK", "CLAUDE_CODE_USE_VERTEX", "CLAUDE_CODE_USE_FOUNDRY"];
const ASKED = new Set(["main", "showdown", "chain", "trigger-target", "mulligan"]);
const SCHEMA = JSON.stringify({ type: "object", properties: { choice: { type: "integer" }, why: { type: "string" } }, required: ["choice"] });

export const RULES = `You are playing Riftbound (League of Legends TCG), 1 against 1, as one player. A referee program runs the rules and offers you only legal moves; you pick one by its number.

How the game is won:
- First to 8 points wins. You score a point when you conquer a battlefield (take control of it; once per battlefield per turn) and when you hold one (you control it at the start of your turn).
- There are 2 battlefields. Control stays with the last side to win it, even with no units there, until the other side takes it.

Resources and turns:
- Each turn you channel 2 runes and draw 1. Runes pay costs: exhausting a ready rune gives 1 Energy; recycling a rune of the right domain gives 1 Power. Your runes ready again at the start of your turn, so runes you leave unused on your turn can pay for Reactions on your opponent's turn.
- Units are played to your base (or to a battlefield you control) and usually enter exhausted.
- A move exhausts the unit and goes base to battlefield or battlefield to base (not battlefield to battlefield, unless it has Ganking). So attacks start from base.
- Moving into a battlefield where the enemy has units starts a combat: first a showdown (both players may play Action and Reaction cards, alternating, until both pass), then each side deals damage equal to its total Might to the other side's units. A unit dies when its damage reaches its Might. If defenders survive, the attackers go back to base. If only your units are left, you conquer it.
- The chain: when a spell or ability is played, the other player may respond with a Reaction; the newest item resolves first.
- [Reaction] cards can be played any time you have priority, including on the opponent's turn; [Action] cards also in showdowns; [Hidden] cards can be placed facedown at a battlefield you control for 1 rune and played later for free as a Reaction.

How to answer: weigh points first (the race to 8), then trades of units and cards. Holding runes for a Reaction is often right when you have one worth casting. Passing in the Main Phase ends your turn.
Answer with JSON: {"choice": <option number>, "why": "<a few words>"}.`;

const icon = (t) => (t || "").replace(/:rb_energy_(\d+):/g, "[$1 Energy]").replace(/:rb_rune_(\w+):/g, "[$1 Power]").replace(/:rb_might:/g, "Might").replace(/:rb_exhaust:/g, "[Exhaust]").replace(/:rb_(\w+):/g, "[$1]").replace(/\s+/g, " ").trim();

// The engine names the sides "A" and "B" in its log and option labels; an agent reads "A" as itself ("A is me"). Say "you" and "the opponent".
export function seen(text, side) {
  const nm = (x) => (x === (side === 0 ? "A" : "B") ? "you" : "the opponent");
  return text.replace(/\b([AB])'s\b/g, (_, x) => (x === (side === 0 ? "A" : "B") ? "your" : "the opponent's")).replace(/\b([AB])\b(?= [a-z])/g, (_, x) => nm(x));
}

export function render(view, kind, options) {
  const me = view.me, op = view.opponent, who = (side) => (side === view.side ? "you" : "opponent");
  const unit = (u) => `${u.name} (${u.might} Might${u.damage ? `, ${u.damage} damage` : ""}${u.ready ? "" : ", exhausted"}${u.stunned ? ", stunned" : ""})`;
  const runes = (p) => `${p.runes.length} runes (${p.runes.filter((r) => r.ready).length} ready)`;
  const L = [];
  L.push(`Turn ${view.turn}, ${view.active === view.side ? "your turn" : "the opponent's turn"}. Score: you ${me.score}, opponent ${op.score} (${view.victory} wins).`);
  L.push(`You: ${me.legend.name}; ${runes(me)}; ${me.handCount} cards in hand; ${me.deckCount} in deck${me.xp ? `; ${me.xp} XP` : ""}.`);
  L.push(`Opponent: ${op.legend.name}; ${runes(op)}; ${op.handCount} cards in hand; ${op.deckCount} in deck${op.xp ? `; ${op.xp} XP` : ""}.`);
  for (const b of view.bfs) {
    const ctrl = b.ctrl == null ? "nobody" : who(b.ctrl);
    const mine = me.units.filter((u) => u.at === b.i), theirs = op.units.filter((u) => u.at === b.i);
    L.push(`Battlefield ${b.i}, ${b.name}: controlled by ${ctrl}${b.scoredThisTurn ? " (you scored here this turn)" : ""}. Yours: ${mine.map(unit).join(", ") || "none"}. Theirs: ${theirs.map(unit).join(", ") || "none"}.${b.facedown[view.side]?.name ? ` Your facedown card: ${b.facedown[view.side].name}.` : ""}${b.facedown[1 - view.side] ? " The opponent has a facedown card here." : ""}`);
  }
  L.push(`Your base: ${me.units.filter((u) => u.at === -1).map(unit).join(", ") || "no units"}. Opponent's base: ${op.units.filter((u) => u.at === -1).map(unit).join(", ") || "no units"}.`);
  const gear = (p) => p.gear.map((g) => `${g.name}${g.on != null ? " (attached)" : ""}`).join(", ");
  if (me.gear.length || op.gear.length) L.push(`Gear: yours ${gear(me) || "none"}; theirs ${gear(op) || "none"}.`);
  L.push(`Your hand:`);
  for (const h of me.hand) L.push(`  ${h.name}: ${h.type}, costs ${h.cost.e} Energy${h.cost.p ? ` + ${h.cost.p} ${h.cost.d[0] || ""} Power` : ""}${h.might != null ? `, ${h.might} Might` : ""}. ${icon(h.text)}`);
  if (me.champ) L.push(`  (Champion zone) ${me.champ.name}`);
  if (view.showdown) L.push(`A ${view.showdown.combat ? "combat " : ""}showdown is open at battlefield ${view.showdown.bf}${view.combat ? `; ${who(view.combat.attacker)} attacking` : ""}.`);
  if (view.chain.length) L.push(`The chain (newest last): ${view.chain.map((c) => `${who(c.controller)}: ${c.name}${c.kind !== "spell" ? ` (${c.kind})` : ""}`).join("; ")}.`);
  L.push(`Recent events:`, ...view.log.slice(-15).map((l) => `  ${seen(l, view.side)}`));
  const what = { main: "Your Main Phase: choose one action (you will be asked again after it). Passing ends your turn.",
    showdown: "A showdown: you have focus. Play an Action or Reaction, or pass.", chain: "Something is on the chain and you have priority. Respond with a Reaction, or pass to let it resolve.",
    "trigger-target": "Choose the target for your triggered ability.", mulligan: "Mulligan: set aside up to 2 cards to draw replacements, or keep." }[kind] || kind;
  L.push("", what, ...options.map((o, i) => `${i + 1}. ${seen(o.label, view.side)}`));
  return L.join("\n");
}

const MAX_OPTIONS = 80;
export function agentPlayer({ cat, legend, onPick, maxCalls = 120, maxUsd = 2, model = "haiku", timeoutMs = 60000, perCallUsd = 0.1, bin = process.env.RIFT_CLAUDE || "claude", fallback } = {}) {
  const set = API_ENV.filter((k) => process.env[k]);
  if (set.length) throw new Error(`agent player: ${set.join(", ")} is set, so claude -p would bill the API, not the subscription. Unset it to run agents.`);
  const book = legend && existsSync(new URL(`../playbooks/${legend.toLowerCase()}.md`, import.meta.url)) ? readFileSync(new URL(`../playbooks/${legend.toLowerCase()}.md`, import.meta.url), "utf8") : "";
  const system = `${RULES}\n\n${book ? `Your deck's playbook:\n${book}` : ""}`;
  const h = fallback || heuristicPlayer({ cat });
  const cwd = mkdtempSync(join(tmpdir(), "rift-agent-"));
  const env = { ...process.env }; for (const k of API_ENV) delete env[k];
  const meter = { calls: 0, usd: 0, input: 0, cacheRead: 0, cacheWrite: 0, output: 0, seconds: 0, turns: 0, extraTurns: [], big: [], floods: [], fallback: {}, why: [] };
  const fell = (r) => { meter.fallback[r] = (meter.fallback[r] || 0) + 1; };

  function call(prompt) {
    return new Promise((res) => {
      const t0 = Date.now();
      const args = ["-p", "--model", model, "--output-format", "json", "--json-schema", SCHEMA, "--system-prompt", system,
        "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--no-session-persistence", "--max-budget-usd", String(perCallUsd)];
      const ch = spawn(bin, args, { cwd, env, stdio: ["pipe", "pipe", "pipe"] });
      let out = "", err = "";
      const timer = setTimeout(() => { ch.kill("SIGKILL"); res({ error: "timeout" }); }, timeoutMs);
      ch.stdout.on("data", (d) => { out += d; }); ch.stderr.on("data", (d) => { err += d; });
      ch.on("error", (e) => { clearTimeout(timer); res({ error: `spawn: ${e.message}` }); });
      ch.on("close", () => {
        clearTimeout(timer);
        meter.seconds += (Date.now() - t0) / 1000;
        try { res({ json: JSON.parse(out) }); } catch { res({ error: `unparsed output: ${(out || err).slice(0, 120)}` }); }
      });
      ch.stdin.end(prompt);
    });
  }
  function pickFrom(json, n) {
    let ans = json.structured_output;
    if (!ans && typeof json.result === "string") { try { ans = JSON.parse(json.result.replace(/^```(?:json)?|```$/g, "").trim()); } catch { const m = /"?choice"?\s*:\s*(\d+)/.exec(json.result); ans = m ? { choice: +m[1] } : null; } }
    const k = Number(ans?.choice);
    return Number.isInteger(k) && k >= 1 && k <= n ? { k, why: ans.why || "" } : null;
  }

  return {
    name: "agent", meter,
    async choose(q) {
      const { view, kind } = q; let { options } = q;
      if (!ASKED.has(kind) || options.length < 2) return h.choose(q);
      if (meter.calls >= maxCalls) { fell("call cap"); return h.choose(q); }
      if (meter.usd >= maxUsd) { fell("cost cap"); return h.choose(q); }
      meter.calls++;
      // Options with the same label look the same to the agent (Bellows Breath with [Repeat] offers thousands of target combinations),
      // so show each label once; past MAX_OPTIONS distinct labels the heuristic chooses.
      const seen = new Set(), shown = options.filter((o) => (seen.has(o.label) ? false : seen.add(o.label)));
      // Past MAX_OPTIONS distinct labels, a spell's many target choices collapse into one line ("Play Bellows Breath (148 target choices ...)"):
      // the agent still decides what to cast and when, the heuristic picks the targets from that spell's options. Still too many: the heuristic plays.
      let groups = null;
      if (shown.length > MAX_OPTIONS) {
        const cards = {}; for (const o of shown) { const m = /^(?:Play|Use|Hide|Move) (.+?)(?: with Repeat| targeting| to | at |$)/.exec(o.label); const k = m ? m[1] : o.label.slice(0, 30); cards[k] = (cards[k] || 0) + 1; }
        const note = `T${view.turn} ${kind}: ${shown.length} distinct of ${options.length}; by card ${JSON.stringify(Object.fromEntries(Object.entries(cards).sort((x, y) => y[1] - x[1]).slice(0, 3)))}; e.g. ${shown[2]?.label?.slice(0, 120)}`;
        const by = new Map(); for (const o of shown) { const k = o.label.replace(/ targeting .*$/, ""); if (!by.has(k)) by.set(k, []); by.get(k).push(o); }
        const out = []; groups = new Map();
        for (const [k, os] of by) {
          if (os.length > 6) { const g = { id: `grp:${k}`, label: `${k} (${os.length} target choices; the referee picks the best targets)` }; groups.set(g.id, os); out.push(g); } else out.push(...os);
        }
        if (out.length > MAX_OPTIONS) { meter.calls--; fell("too many options"); meter.floods.push(`${note}; still ${out.length} after grouping`); return h.choose(q); }
        meter.floods.push(`${note}; grouped to ${out.length}`);
        shown.length = 0; shown.push(...out);
      }
      const done = async (o) => (groups?.has(o.id) ? h.choose({ ...q, options: groups.get(o.id) }) : o.id);
      options = shown;
      if (options.length < 2) { meter.calls--; return done(options[0]); }
      const prompt = render(view, kind, options);
      if (prompt.length > 20000) meter.big.push(`T${view.turn} ${kind}: ${options.length} options, ${prompt.length} chars`);
      const r = await call(prompt);
      if (r.error) { fell(r.error.split(":")[0]); return h.choose(q); }
      const j = r.json, u = j.usage || {};
      meter.usd += j.total_cost_usd || 0; meter.input += u.input_tokens || 0; meter.output += u.output_tokens || 0;
      meter.cacheRead += u.cache_read_input_tokens || 0; meter.cacheWrite += u.cache_creation_input_tokens || 0;
      meter.turns += j.num_turns || 1;
      if ((j.num_turns || 1) > 1) meter.extraTurns.push(`T${view.turn} ${kind}: ${j.num_turns} turns, $${(j.total_cost_usd || 0).toFixed(3)}`);
      if (j.is_error) { fell(`error ${String(j.subtype || j.result || "").slice(0, 40)}`); return h.choose(q); }
      const p = pickFrom(j, options.length);
      if (!p) { fell("bad answer"); return h.choose(q); }
      meter.why.push(`T${view.turn} ${kind}: ${options[p.k - 1].label} (${p.why})`);
      onPick?.({ view, kind, label: options[p.k - 1].label, why: p.why });
      return done(options[p.k - 1]);
    },
  };
}
