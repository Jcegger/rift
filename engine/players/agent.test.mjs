// The agent player's plumbing, with a stand-in `claude` (no real calls, nothing billed): what it sends, how it reads the answer,
// and every way it falls back to the heuristic (engine/players/agent.mjs).
//
//   node engine/players/agent.test.mjs
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, chmodSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newGame, viewFor } from "../state.mjs";
import { options } from "../turn.mjs";
import { agentPlayer, render, seen } from "./agent.mjs";

let failed = 0;
const t = async (label, fn) => { try { await fn(); console.log(`  ok   ${label}`); } catch (e) { failed++; console.log(`  FAIL ${label} — ${e.message.split("\n")[0]}`); if (process.env.STACK) console.log(e.stack); } };

// The stand-in: answers per STUB_MODE, and writes what it was given (args, stdin, whether an API key reached it) to STUB_LOG.
const dir = mkdtempSync(join(tmpdir(), "rift-agent-test-")), bin = join(dir, "claude"), logf = join(dir, "log.json");
writeFileSync(bin, `#!/usr/bin/env node
let input = ""; process.stdin.on("data", (d) => { input += d; }); process.stdin.on("end", () => {
  require("fs").writeFileSync(${JSON.stringify(logf)}, JSON.stringify({ args: process.argv.slice(2), input, key: !!process.env.ANTHROPIC_API_KEY }));
  const mode = process.env.STUB_MODE || "ok";
  if (mode === "sleep") return setTimeout(() => {}, 5000);
  if (mode === "garbage") return console.log("not json");
  const choice = mode === "range" ? 99 : 2;
  console.log(JSON.stringify({ type: "result", is_error: false, result: "", structured_output: { choice, why: "test" }, total_cost_usd: 0.01, usage: { input_tokens: 100, cache_read_input_tokens: 900, output_tokens: 10 } }));
});
`);
chmodSync(bin, 0o755);

const C = {
  legend: { c: "A-L", n: "Test Legend", t: "Legend", d: ["Order"], g: ["Test"], x: "" },
  grunt: { c: "A-G", n: "Grunt", t: "Unit", d: ["Order"], e: 1, m: 1, x: "" },
  rune: { c: "A-N", n: "Order Rune", t: "Rune", d: ["Order"], x: "" },
  bfA: { c: "A-A", n: "Field A", t: "Battlefield", x: "" }, bfB: { c: "A-B", n: "Field B", t: "Battlefield", x: "" },
};
const cat = { BY: new Map(Object.values(C).map((c) => [c.c, c])) };
const LIST = { "A-L": 1, "A-G": 40, "A-N": 12, "A-A": 1, "A-B": 1 };
const state = () => { const s = newGame(LIST, LIST, cat, { seed: 2 }); s.turn = 3; s.phase = "main"; s.active = 0; s.players[0].units.push({ id: s.nid++, card: C.grunt, owner: 0, at: -1, ready: true, damage: 0 }); return s; };
const q = (s, kind = "main") => ({ view: viewFor(s, 0), kind, options: options(s, 0).map((o) => ({ id: o.id, label: o.label })) });
const player = (extra = {}) => agentPlayer({ cat, bin, ...extra });

await t("an API key in the environment stops it before any call (the subscription, never the API)", () => {
  process.env.ANTHROPIC_API_KEY = "x";
  try { assert.throws(() => player(), /ANTHROPIC_API_KEY/); } finally { delete process.env.ANTHROPIC_API_KEY; }
});
await t("a main-phase choice goes to Claude: option 2 is taken, the call is metered", async () => {
  process.env.STUB_MODE = "ok";
  const s = state(), a = player(), x = q(s);
  assert.ok(x.options.length >= 2);
  assert.equal(await a.choose(x), x.options[1].id);
  assert.equal(a.meter.calls, 1); assert.equal(a.meter.usd, 0.01); assert.equal(a.meter.cacheRead, 900);
});
await t("each call has no tools, no settings, no MCP, no saved session, Haiku, a budget, and the state on stdin", () => {
  const { args, input, key } = JSON.parse(readFileSync(logf, "utf8"));
  const after = (f) => args[args.indexOf(f) + 1];
  assert.equal(after("--tools"), ""); assert.equal(after("--setting-sources"), ""); assert.equal(after("--model"), "haiku");
  assert.ok(args.includes("--strict-mcp-config") && args.includes("--no-session-persistence") && args.includes("--max-budget-usd"));
  assert.match(input, /Your Main Phase/); assert.match(input, /^1\. Pass/m); assert.equal(key, false);
});
await t("a model passed to the player reaches the call (--model-a / --model-b in play.mjs)", async () => {
  process.env.STUB_MODE = "ok";
  const s = state(), a = player({ model: "sonnet" });
  await a.choose(q(s));
  const { args } = JSON.parse(readFileSync(logf, "utf8"));
  assert.equal(args[args.indexOf("--model") + 1], "sonnet");
});
await t("mechanical decisions (damage assignment and the like) go to the heuristic, uncounted", async () => {
  const s = state(), a = player();
  const id = await a.choose({ view: viewFor(s, 0), kind: "assign", options: [{ id: "hit:1", label: "Assign 1 to X (1, 1 Might, 0 damage)" }, { id: "hit:2", label: "Assign 1 to Y (2, 1 Might, 0 damage)" }] });
  assert.ok(["hit:1", "hit:2"].includes(id)); assert.equal(a.meter.calls, 0);
});
await t("an unreadable answer, an option that doesn't exist, and a timeout each fall back to the heuristic", async () => {
  const s = state();
  process.env.STUB_MODE = "garbage"; let a = player(); let x = q(s);
  { const id = await a.choose(x); assert.ok(x.options.some((o) => o.id === id)); } assert.equal(a.meter.fallback["unparsed output"], 1);
  process.env.STUB_MODE = "range"; a = player(); x = q(s);
  { const id = await a.choose(x); assert.ok(x.options.some((o) => o.id === id)); } assert.equal(a.meter.fallback["bad answer"], 1);
  process.env.STUB_MODE = "sleep"; a = player({ timeoutMs: 300 }); x = q(s);
  { const id = await a.choose(x); assert.ok(x.options.some((o) => o.id === id)); } assert.equal(a.meter.fallback.timeout, 1);
});
await t("past the call cap, the heuristic plays and the meter says so", async () => {
  process.env.STUB_MODE = "ok";
  const s = state(), a = player({ maxCalls: 1 });
  await a.choose(q(s)); await a.choose(q(s));
  assert.equal(a.meter.calls, 1); assert.equal(a.meter.fallback["call cap"], 1);
});
await t("the rendered state shows the opponent's hand only as a count", () => {
  const s = state(); s.players[1].hand.push({ id: s.nid++, card: { ...C.grunt, n: "Secret Card" }, owner: 1 });
  const text = render(viewFor(s, 0), "main", [{ id: "pass", label: "Pass" }]);
  assert.ok(!text.includes("Secret Card")); assert.match(text, /Opponent: .*\d+ cards in hand/);
});
await t("identical labels are shown once; too many distinct options go to the heuristic; both are cheap", async () => {
  const s = state(), view = viewFor(s, 0);
  const same = Array.from({ length: 500 }, (_, i) => ({ id: `x:${i}`, label: i % 2 ? "Play Bellows Breath targeting A's Recruit token" : "Pass (end the Main Phase)" }));
  const a = player(); const id = await a.choose({ view, kind: "main", options: same });
  assert.ok(same.some((o) => o.id === id)); assert.equal(a.meter.calls, 1);          // 2 distinct labels: one call, not 500 options
  assert.ok(!/^3\./m.test(readFileSync(logf, "utf8") && JSON.parse(readFileSync(logf, "utf8")).input));
  const many = Array.from({ length: 200 }, (_, i) => ({ id: `y:${i}`, label: `Option ${i}` }));
  const b = player(); const id2 = await b.choose({ view, kind: "main", options: many });
  assert.ok(many.some((o) => o.id === id2)); assert.equal(b.meter.calls, 0); assert.equal(b.meter.fallback["too many options"], 1);
  const one = Array.from({ length: 9 }, (_, i) => ({ id: `z:${i}`, label: "Same" }));
  const c = player(); assert.equal(await c.choose({ view, kind: "main", options: one }), "z:0"); assert.equal(c.meter.calls, 0);
});
await t("a flood of one spell's targets collapses to one line: the agent chooses the spell, the heuristic the targets", async () => {
  const s = state(), view = viewFor(s, 0), got = [];
  const opts = [{ id: "pass", label: "Pass (end the Main Phase)" }, ...Array.from({ length: 120 }, (_, i) => ({ id: `b:${i}`, label: `Play Bellows Breath targeting A's Grunt (${i})` })), { id: "dog", label: "Play Hunting Dog to base" }];
  const a = player({ fallback: { choose: async (q) => { got.push(q.options.length); return q.options.at(-1).id; } } });
  const id = await a.choose({ view, kind: "main", options: opts });
  assert.equal(id, "b:119", "the heuristic picked among the Bellows Breath options");
  assert.deepEqual(got, [120], "and saw exactly those 120");
  assert.equal(a.meter.calls, 1); assert.equal(a.meter.fallback["too many options"], undefined);
  const sent = JSON.parse(readFileSync(logf, "utf8")).input;
  assert.match(sent, /2\. Play Bellows Breath \(120 target choices/); assert.ok(!/Grunt \(7\)/.test(sent.split("Your hand")[1] || ""), "the 120 variants are not listed");
  assert.equal(a.meter.floods.length, 1);
});
await t("sides read as \"you\" and \"the opponent\", never A and B; card names with a capital A stay", () => {
  assert.equal(seen("Play Stupefy targeting B's Gust Monk (55)", 0), "Play Stupefy targeting the opponent's Gust Monk (55)");
  assert.equal(seen("Play Bellows Breath targeting A's Carrion Dredger (7)", 0), "Play Bellows Breath targeting your Carrion Dredger (7)");
  assert.equal(seen("Play Bellows Breath targeting A's Carrion Dredger (7)", 1), "Play Bellows Breath targeting the opponent's Carrion Dredger (7)");
  assert.equal(seen("T4 A plays Hidden Blade", 1), "T4 the opponent plays Hidden Blade");
  assert.equal(seen("A Moment of Calm resolves", 0), "A Moment of Calm resolves");
});

console.log(failed ? `\n${failed} agent check(s) failed` : "\nall agent checks pass");
process.exit(failed ? 1 : 0);
