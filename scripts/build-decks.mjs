#!/usr/bin/env node
// Regenerates data/decks.json: what people are actually playing right now.
//
//   node scripts/build-decks.mjs [--days 60] [--max 700]
//
// Source: riftbound.gg's public deck API (api.dotgg.gg/cgfw/getdecks). No key and
// no auth.
//
// Two sources, deliberately:
//
//   Public decks are the live meta. There are hundreds from the last few weeks and
//   three quarters of them play Vendetta.
//
//   Tournament decks carry an event and a finishing place, which is the only hard
//   evidence of a list being good, but they lag badly. The whole tournament archive
//   is 452 decks and 329 of those come from one event in May, before Vendetta
//   existed. Building the meta from tournament data alone produced a snapshot where
//   Vendetta barely appeared, which is what prompted this rewrite.
//
// So: popularity comes from recent public decks, credibility from tournament
// placements, and everything outside the window is dropped.
//
// Two filters earn their keep. Clones: 248 of 450 public decks were named
// "... - copy" and 450 lists collapsed to 303 distinct fingerprints, so counting
// them raw would have measured copying rather than play. And size, since a
// half-built brew is not a deck.

import { writeFile, readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const API = "https://api.dotgg.gg/cgfw/getdecks";
// The API caps a page at 30 no matter what limit you ask for.
const PAGE = 30;
const MIN_SIZE = 50;

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] ? Number(process.argv[i + 1]) : fallback;
};

const argStr = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  const v = i > -1 ? process.argv[i + 1] : null;
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
};

const FILTERS = (tournament) => ({
  hascrd: [], nothascrd: [], youtube: 0, smartsrch: "", format: "", date: "",
  color: [], collection: 0, topset: "", at: 0, is_tournament: tournament ? 1 : "",
  legalonly: 1, priceMin: "", priceMax: "", placement: "", leader: "",
});

/* ── results the flag does not carry ──────────────────────────────────────────
   Upstream's is_tournament flag covers 38 of 475 lists and every one of them is from
   July, before the Aspirant's Climb ban. Meanwhile fifty lists announce a result in
   their own title — "Ornn Wins Barcelona RQ", "Sivir Top 8 S4 Beijing City Challenge",
   "Renata Glasc Top 128 Nanjing Regional" — and not one of them is flagged. The deck
   that made this obvious is a genuine Top 8 that riftbound.gg serves with
   is_tournament: "0", no event and no placement, so the app read a placing deck as an
   anonymous brew.

   What is parsed here is therefore a *claim by the deck's author*, not a record. It is
   kept in its own fields and never written to `tour`, `ev`, `pl` or `ec`, because those
   mean "upstream says so" and this does not. It also never gets a player count: the
   events these name are mostly absent from the tournament archive, and a field size
   invented to fill the column would be exactly the made-up number this project refuses
   to produce elsewhere. */

// Ordered: the most specific pattern that matches wins, so "Top 8" is not read as 8th.
const PLACE_PATTERNS = [
  [/\bundefeated\b|\bx-0\b/i, () => null],          // a result, but not a placing
  [/\bwins?\b|\bwinner\b|\b1st\s+place\b/i, () => 1],
  [/\btop\s*(\d{1,3})\b/i, (m) => Number(m[1])],
  [/\b(\d{1,3})(?:st|nd|rd|th)\s+place\b/i, (m) => Number(m[1])],
];

/* Series words that authors glue to a city: "ChangshaRQ", "WuhanOpen". The event was
   read correctly in every other respect and then thrown away by the single-word guard
   below, which is how a real Top 32 ended up in the file with a placing and no event.
   Splitting them first lets the guard keep doing its job. */
const GLUED = /(?<=[a-z0-9])(RQ|RO|Open|Regional|Challenge|Championship|Invitational|Qualifier|Series|Cup)\b/g;

// Filler that trails a result phrase and is not part of an event name.
const FILLER = /^(?:deck|list|decklist|build)s?\b/i;

// One word is a tournament only when it is a place we know — "Shenyang" is an event,
// "Skirmish" and "Midrange" are not.
const namesAPlace = (s) => PLACES.some(([re]) => re.test(s));
const usableEvent = (s) => {
  const e = String(s || "").replace(/\s*\([^)]*\)\s*$/, "").trim();
  if (e.length < 4) return null;
  return /\s/.test(e) || namesAPlace(e) ? e : null;
};

// "Sivir Top 8 S4 Beijing City Challenge - copy" -> { place: 8, event: "S4 Beijing City Challenge" }
// "Kha'Zix Top 32 ChangshaRQ - copy"            -> { place: 32, event: "Changsha RQ" }
// "Irelia Wuhan 26 Open Winner"                 -> { place: 1, event: "Wuhan 26 Open" }
// Returns null when the title claims nothing, which is the common case.
const claimFromTitle = (title, champs = new Set()) => {
  const raw = String(title || "").replace(/\s*-\s*copy(\s*\d+)?\s*$/i, "").trim()
                                 .replace(GLUED, " $1");
  if (!raw) return null;
  for (const [re, read] of PLACE_PATTERNS) {
    const m = raw.match(re);
    if (!m) continue;
    // Everything after the result phrase is the event, minus a leading "at"/"of"/"@".
    let event = usableEvent(raw.slice(m.index + m[0].length)
                               .replace(/^\s*(?:at|in|of|@|-|–|,)\s*/i, "")
                               .replace(FILLER, "")
                               .trim());
    /* The phrase is not always in the middle. "Irelia Wuhan 26 Open Winner" and
       "Vex - Shenyang Top 8 Deck" put the event *before* it, and reading only the tail
       scored them as a placing with no event at all. Fall back to the head, minus the
       champion name that opens almost every title on the site: drop the leading token,
       but only while something with substance is left. */
    if (!event) {
      let head = raw.slice(0, m.index).replace(/\s*[-–:,]\s*$/, "").trim();
      const sep = head.lastIndexOf(" - ");
      if (sep > -1) head = head.slice(sep + 3).trim();
      // Almost every title on the site opens with the champion. Strip it by name
      // rather than by position, so "S4 Beijing City Challenge" keeps its "S4".
      const toks = head.split(/\s+/);
      for (const n of [2, 1]) {
        if (toks.length > n && champs.has(toks.slice(0, n).join(" ").toLowerCase())) {
          head = toks.slice(n).join(" ");
          break;
        }
      }
      event = usableEvent(head);
    }
    return { place: read(m), event: event || null };
  }
  return null;
};

/* ── where a claimed event happened ───────────────────────────────────────────
   data/events.json is 30 events and every one is North American or online: Pittsburgh,
   Dallas, Columbus, Weatherford, the CCS rooms. The events these titles claim are
   somewhere else entirely — nine Chinese City Challenges, Utrecht, Barcelona, Dinan,
   Sydney, Nanjing, Chengdu. Not one of the 25 claimed names matches a registry row,
   and upstream's tournament API returns those 30 rows unpaginated, so the
   international circuit is not a page away, it is absent.

   That leaves the city in the event's own name as the only thing saying where a list
   came from. This is a lookup and not an inference: a name with no city in the table
   returns null and the deck carries no country, because a guessed country would be
   the same invented number the rest of this file refuses to produce. */
const COUNTRY = {
  // The City Challenge and Regional circuit, which is where most claimed results come
  // from and where the registry reaches not at all.
  Beijing: "CN", Shanghai: "CN", Guangzhou: "CN", Shenzhen: "CN", Wuhan: "CN",
  Tianjin: "CN", Suzhou: "CN", Nanjing: "CN", Chengdu: "CN", Changsha: "CN",
  Hangzhou: "CN", Chongqing: "CN", Shenyang: "CN", Qingdao: "CN",
  Utrecht: "NL", Amsterdam: "NL", Barcelona: "ES", Madrid: "ES",
  Dinan: "FR", Paris: "FR", Lyon: "FR", London: "GB", Berlin: "DE", Milan: "IT",
  Sydney: "AU", Melbourne: "AU", Brisbane: "AU", Perth: "AU", Auckland: "NZ",
  Vancouver: "CA", Toronto: "CA", Ottawa: "CA", Montreal: "CA", Calgary: "CA",
  Hartford: "US", Seattle: "US", Chicago: "US", Boston: "US", Atlanta: "US",
  Pittsburgh: "US", Columbus: "US", Dallas: "US", Weatherford: "US",
  Tokyo: "JP", Osaka: "JP", Seoul: "KR", Singapore: "SG", Taipei: "TW",
  // Named by claims the circuit table above missed. Xi'an needs its apostrophe
  // escaped out of the compiled word-boundary regex; "New Zealand" is a country
  // rather than a city, which the lookup handles the same way.
  "Xi'an": "CN", Xian: "CN", "New Zealand": "NZ",
};
const REGION = {
  CN: "Asia", JP: "Asia", KR: "Asia", SG: "Asia", TW: "Asia",
  NL: "Europe", ES: "Europe", FR: "Europe", GB: "Europe", DE: "Europe", IT: "Europe",
  AU: "Oceania", NZ: "Oceania", US: "North America", CA: "North America",
};
// Compiled once: a bare indexOf would read "Chengdu" out of a player's handle and
// "Milan" out of a surname, so each city has to match as a whole word.
const PLACES = Object.entries(COUNTRY).map(([city, cc]) =>
  [new RegExp(`\\b${city.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i"), cc]);

// "S4 Guangzhou City Challenge" -> { cc: "CN", rg: "Asia" }. Null when the name carries
// no city this knows, which is most of the online events and every generic series name.
const placeOf = (event) => {
  const s = String(event || "");
  if (!s) return null;
  // A few titles say the country outright — "36P in China" names no city at all.
  if (/\bchina\b/i.test(s)) return { cc: "CN", rg: "Asia" };
  for (const [re, cc] of PLACES) if (re.test(s)) return { cc, rg: REGION[cc] };
  return null;
};

/* ── the same event under two names ───────────────────────────────────────────
   Upstream is inconsistent about organizer prefixes on its own series: the archive
   carries "RiftAtlas Convergence #1" with the prefix and "Convergence #2" without,
   for two runnings of one event by one organizer. So a deck claiming "RiftAtlas
   Convergence #2" names a 257-player tournament that is sitting right there in
   data/events.json and misses it on an exact-name join.

   Matching event names loosely is how a list ends up credited to the wrong
   tournament, so this is deliberately the narrowest rule that catches it: one name
   must be the other plus a leading prefix of at most three words, the remainder they
   share has to be substantial rather than a fragment like "RQ", the deck must be
   dated on or after the event it claims, and if two archive rows both match it
   resolves to neither. Across the whole snapshot that fires exactly once.

   What it produces is a cross-reference and not a promotion. The match is recorded in
   its own field and `ev`, `pl` and `ec` are left alone, because "the archive has a row
   for the event this author named" is a different statement from "upstream says this
   deck placed there", and only the second one is evidence. */
const CLAIM_WINDOW = 45;   // days after an event that a list may still be posted claiming it

const norm = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();

// One name is the other plus a short leading prefix — in either direction, since the
// archive is the inconsistent one and the claim may be the longer or the shorter form.
const prefixMatch = (a, b) => {
  const [long, short] = a.length >= b.length ? [a, b] : [b, a];
  if (!long.endsWith(short)) return false;
  const prefix = long.slice(0, long.length - short.length).trim();
  if (!prefix || prefix.split(" ").length > 3) return false;
  // A shared tail of "RQ" or "Regional" would match half the archive.
  return short.length >= 8 && /\s/.test(short);
};

const resolveClaim = (event, deckDate, eventByName) => {
  if (!event) return null;
  if (eventByName.has(event)) return event;          // exact, and always preferred
  const c = norm(event);
  const hits = [...eventByName.values()].filter((e) => {
    if (!prefixMatch(c, norm(e.name))) return false;
    if (!deckDate || !e.dt) return false;
    const gap = (Date.parse(deckDate) - Date.parse(e.dt)) / 86400000;
    return gap >= 0 && gap <= CLAIM_WINDOW;          // a result cannot be claimed early
  });
  return hits.length === 1 ? hits[0].name : null;    // ambiguous resolves to nothing
};

/* Which archive row a tournament deck's event is. The join used to be by exact name, and
   names are not unique: a store's weekly series reuses one. LDXP Sacramento's
   Radiance-Win-A-Case ran on 23, 24 and 25 Oct 2026 at 63, 25 and 38 players, and the 13
   decks from the 25-player run were given 63. The feed names the run by
   `tournament_slug`, which is the archive's own `slug`, so join on that. A deck with no
   slug (rows carried from before it was kept) falls back to the name, and only when the
   name is unique; anything else stays unsized rather than borrowing another run's field. */
export const eventIndex = (events) => {
  const bySlug = new Map(), byName = new Map(), repeated = new Set();
  for (const e of events || []){
    if (e.slug) bySlug.set(e.slug, e);
    if (byName.has(e.name)) repeated.add(e.name); else byName.set(e.name, e);
  }
  return (slug, name) => slug ? bySlug.get(slug) || null
    : name && !repeated.has(name) ? byName.get(name) || null : null;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Their API rate limits, and a full run is dozens of requests, so pace it and back
// off rather than dying half way and writing a truncated file.
async function getPage(page, filters, attempt = 0) {
  const rq = { page, limit: PAGE, srt: "date", direct: "desc", type: "",
               my: 0, myarchive: 0, fav: 0, getdecks: filters };
  const r = await fetch(`${API}?game=riftbound&rq=${encodeURIComponent(JSON.stringify(rq))}`, {
    headers: { "User-Agent": "rift.jayegger.com deck builder", Origin: "https://riftbound.gg" },
  });
  if (r.status === 429 || r.status >= 500) {
    if (attempt >= 5) throw new Error(`${r.status} ${r.statusText} after ${attempt} retries`);
    const wait = 3000 * 2 ** attempt;
    process.stdout.write(`(${r.status}, waiting ${wait / 1000}s) `);
    await sleep(wait);
    return getPage(page, filters, attempt + 1);
  }
  if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
  await sleep(400);
  const d = await r.json();
  return Array.isArray(d) ? d : [];
}

/* ── the feed got too busy to reach 60 days ───────────────────────────────────
   Measured against the live API on 2026-09-24, because the first version of this
   comment guessed and guessed wrong. The facts:

     `date` is a real per-deck posting timestamp and always was — 30 distinct values
     across 30 rows. The ordering is stable: page 1 is 2026-09-24 20:15, page 10 is
     09-23 19:48, page 24 is 09-23 08:18, monotonically older.

     The API caps a result set at roughly 26 pages, about 780 rows. Page 27 and beyond
     return an empty set regardless of how much older data exists.

     On 2026-09-23, between 08:15 and 08:20 UTC, upstream bulk-imported 720+ tournament
     decks — page 1 and page 24 of the tournament filter are five minutes apart.

   Put together: the newest ~780 rows now span under two days, where in early September
   the same crawl reached 59 days at roughly seven decks a day. **A 60-day window is no
   longer reachable from a single crawl**, and that is not a bug anyone here can fix.

   It also explains the scare that prompted this rewrite. Consecutive runs produced
   1,226 decks and then 810 with no slug in common — not because the ordering broke,
   but because at this volume the newest 700 decks on Wednesday share nothing with the
   newest 700 on Sunday. Every request was 200 OK because every request was fine.

   The walk itself is therefore sound, and the dry-page tolerance below is only a cheap
   guard in case the ordering ever does go. What was broken was writing one crawl over
   the file; see the accumulate block in main(). */
const DRY_PAGES = 3;

async function getAll(filters, max) {
  const seen = new Map();
  const stats = { pages: 0, rows: 0, dryPages: 0, stopped: "page cap" };
  let dry = 0;
  for (let page = 1; page <= 80 && seen.size < max; page++) {
    const batch = await getPage(page, filters);
    stats.pages++;
    if (!batch.length) { stats.stopped = "empty page"; break; }
    stats.rows += batch.length;
    const before = seen.size;
    for (const d of batch) if (!seen.has(d.slug)) seen.set(d.slug, d);
    if (seen.size === before) {
      stats.dryPages++;
      if (++dry >= DRY_PAGES) { stats.stopped = `${DRY_PAGES} dry pages`; break; }
    } else dry = 0;
  }
  if (seen.size >= max) stats.stopped = "max reached";
  stats.unique = seen.size;
  // How much of what came back had already been seen. Near zero on a stable feed;
  // high means the pages are overlapping, which means the order is not one.
  stats.dupRate = stats.rows ? 1 - seen.size / stats.rows : 0;
  return { decks: [...seen.values()], stats };
}

// Was kept identical to the copy in old/index.html, which is archived and no longer read.
// The live app needs no copy: this file now writes every list under catalog codes.
function normColl(seg) {
  let s = String(seg ?? "").replace(/\s+/g, "");
  if (!s) return null;
  // "-P" (or "-P2", a second promo) marks a promo printing and "-STAR" a signature, spelled
  // out. A promo Annie is still Annie, so both fold to the base printing.
  s = s.replace(/[-_]P\d*$/i, "");
  s = s.replace(/\/\d+$/, "");
  const star = /\*/.test(s) || /star$/i.test(s);
  s = s.replace(/\*/g, "").replace(/[-_]?star$/i, "");
  s = s.replace(/[-_]/g, "");   // "263-a" is just "263a"
  const m = /^([A-Za-z]*)0*(\d+)([A-Za-z]*)$/.exec(s);
  return m ? `${m[1].toUpperCase()}${Number(m[2])}${m[3].toUpperCase()}${star ? "*" : ""}` : null;
}
function keyOf(code) {
  const m = /^([A-Za-z]{2,5})[-\s]+(.+)$/.exec(String(code ?? "").trim());
  if (!m) return null;
  const n = normColl(m[2]);
  return n ? `${m[1].toUpperCase()}|${n}` : null;
}

// One card is this share of the main deck (units, spells, gear): a placeholder, not a list.
// Real Spiderling decks, the one card with no copy limit, top out at 31 of 40.
const PLACEHOLDER = 0.9;
function isPlaceholder(cards, lookup) {
  const by = new Map();
  let total = 0;
  for (const [code, q] of Object.entries(cards || {})) {
    const c = lookup(code);
    if (!c || !["Unit", "Spell", "Gear"].includes(c.t)) continue;
    by.set(c.n, (by.get(c.n) || 0) + q);
    total += q;
  }
  return total > 0 && Math.max(...by.values()) >= PLACEHOLDER * total;
}
const deckSize = (d) => Object.values(d.deck || {}).reduce((a, q) => a + (Number(q) || 0), 0);
const deckDate = (d) => (d.date ? new Date(Number(d.date) * 1000).toISOString().slice(0, 10) : null);

const main = async () => {
  const days = arg("days", 60);
  const max = arg("max", 700);

  const cat = JSON.parse(await readFile(new URL("../data/cards.json", import.meta.url), "utf8"));
  // Champion tags carried by the legend cards — what titles open with.
  const CHAMPS = new Set();
  for (const c of cat.cards || []) if (c.t === "Legend") for (const g of c.g || []) CHAMPS.add(String(g).toLowerCase());

  // Event sizes, so a tournament deck can carry how big its event was. Optional: the
  // snapshot is still usable without it, the decks just lose their credibility weight.
  // The join is by the run's slug (eventIndex above); claims still resolve by name.
  let eventByName = new Map();
  let eventOf = eventIndex([]);
  try {
    const ev = JSON.parse(await readFile(new URL("../data/events.json", import.meta.url), "utf8"));
    eventByName = new Map((ev.events || []).map((e) => [e.name, e]));
    eventOf = eventIndex(ev.events);
  } catch {
    console.log("  (no data/events.json yet; run build-events.mjs for credibility weights)");
  }
  let extra = [];
  try {
    extra = JSON.parse(await readFile(new URL("../data/extras.json", import.meta.url), "utf8")).cards || [];
  } catch { /* optional */ }
  const byKey = new Map();
  for (const c of cat.cards.concat(extra)) {
    const k = keyOf(c.c);
    if (k && !byKey.has(k)) byKey.set(k, c);
  }
  // Deck lists cite printings the gallery never published, mostly alt-art basic
  // runes like "VEN-R02a". Fall back to the same-numbered base printing.
  // Legend names, longest first, for the fallback below.
  const legendNames = [...new Set(cat.cards.filter((c) => c.t === "Legend").map((c) => c.n))]
    .sort((a, b) => b.length - a.length);

  // Promos under a set code of their own ("KDA-001-P" is Ahri), from build-catalog.
  const byCode = new Map(cat.cards.map((c) => [c.c, c]));
  // Matched on the code as cited, before keyOf: "T1A" and "163-W26-P" are not shapes it parses.
  const aliasOf = new Map(Object.entries(cat.aliases || {}).map(([from, to]) => [from, byCode.get(to)]).filter(([, c]) => c));
  const lookup = (code) => {
    const raw = String(code ?? "").trim();
    if (aliasOf.has(raw)) return aliasOf.get(raw);
    const k = keyOf(code);
    if (!k) return null;
    if (byKey.has(k)) return byKey.get(k);
    const [set, coll] = k.split("|");
    const m = /^([A-Za-z]*\d+)[A-Za-z]+(\*?)$/.exec(coll);
    return m ? byKey.get(`${set}|${m[1]}${m[2]}`) || null : null;
  };
  /* Every list is written under the catalog's own codes. The feed spells printings its own
     way — "UNL-150A" for the catalog's "UNL-150a", "RAD-002-P", "UNL-120-P-Champion" — and
     this file used to keep them as cited, so every reader downstream, looking codes up
     exactly, dropped them: on 23 Oct 2026 22% of the good placings were missing cards
     (3,271 entries, Vex, Apathetic's alt art in 178 lists), they read as 37–39-card
     decks, and a champion in alt art read as "no champion". `lookup` above always knew
     them. A code it cannot place is kept as cited and reported below. */
  const resolveCards = (cards) => {
    const out = {};
    for (const [code, q] of Object.entries(cards || {})) { const k = lookup(code)?.c || code; out[k] = (out[k] || 0) + q; }
    return out;
  };

  process.stdout.write("fetching public decks… ");
  const { decks: pub, stats: pubStats } = await getAll(FILTERS(false), max);
  console.log(`${pub.length} (${pubStats.pages} pages, stopped on ${pubStats.stopped})`);
  process.stdout.write("fetching tournament decks… ");
  const { decks: tour, stats: tourStats } = await getAll(FILTERS(true), max);
  console.log(`${tour.length} (${tourStats.pages} pages, stopped on ${tourStats.stopped})`);

  /* ── closing the gap after a run that was not committed ───────────────────────
     A crawl reaches back only ~2.5 days (the ~780-row cap, below getAll), and the file
     only grows by carrying what was *committed*. From 5 to 10 Nov 2026 an unrelated
     check failed every run, so every crawl was thrown away, and the first green run
     reached back only to 8 Nov: 5-7 Nov — the Regional Championship weekend — was lost,
     28 + 0 + 19 decks against ~250 a normal day.

     So when a crawl stops on its cap before reaching the newest committed deck, the gap
     is walked again one domain at a time. Every list has two domains, so six domain
     filters cover every list, and each sees about a third of the feed, which reaches
     ~3x further back under the same cap. A normal run reaches the frontier and makes no
     extra request. `--backfill-since YYYY-MM-DD` forces it to a date, for repairing a
     hole that is already committed. */
  const priorFile = await readFile(new URL("../data/decks.json", import.meta.url), "utf8").then(JSON.parse).catch(() => null);
  const frontier = argStr("backfill-since") ||
    (priorFile?.decks || []).map((d) => d.dt).filter(Boolean).sort().pop() || null;
  const oldestOf = (rows) => rows.map(deckDate).filter(Boolean).sort()[0] || null;
  const short = (rows, st) => st.stopped === "max reached" && frontier && oldestOf(rows) > frontier;
  const backfill = { since: frontier, forced: !!argStr("backfill-since"), ran: false, domains: {} };
  if (frontier && (backfill.forced || short(pub, pubStats) || short(tour, tourStats))) {
    backfill.ran = true;
    const target = Date.parse(frontier + "T00:00:00Z") / 1000;
    const pubSlugs = new Set(pub.map((d) => d.slug)), tourSet = new Set(tour.map((d) => d.slug));
    console.log(`crawl stopped short of ${frontier}${backfill.forced ? " (forced)" : ""}; walking it again by domain`);
    // Slower than the main crawl on purpose: the first run of this, at the main crawl's
    // 400ms, drew 429s from the shared host one domain in. A backfill that fails keeps
    // what it had and leaves the normal crawl standing; it never fails the build.
    let halted = null;
    for (const dom of ["body", "calm", "chaos", "fury", "mind", "order"]) {
      if (halted) { backfill.domains[dom] = { skipped: halted }; continue; }
      let pages = 0, added = 0, oldest = null, stopped = "page cap";
      await sleep(8000);
      for (let page = 1; page <= 80; page++) {
        let batch;
        try { batch = await getPage(page, { ...FILTERS(false), color: [dom] }); }
        catch (e) { stopped = halted = `halted: ${e.message}`; break; }
        await sleep(1600);
        pages++;
        if (!batch.length) { stopped = "empty page"; break; }
        for (const d of batch) {
          if (d.is_tournament === "1" || d.is_tournament === 1) {
            if (!tourSet.has(d.slug)) { tourSet.add(d.slug); tour.push(d); added++; }
          } else if (!pubSlugs.has(d.slug)) { pubSlugs.add(d.slug); pub.push(d); added++; }
        }
        oldest = Math.min(...batch.map((d) => Number(d.date) || Infinity));
        if (oldest < target) { stopped = "reached frontier"; break; }
      }
      const reached = Number.isFinite(oldest) ? new Date(oldest * 1000).toISOString().slice(0, 10) : null;
      backfill.domains[dom] = { pages, added, reached, stopped };
      console.log(`  ${dom.padEnd(6)} ${String(pages).padStart(2)} pages, +${added}, back to ${reached} (${stopped})`);
    }
  }

  // The window is measured from the freshest deck seen, not from today, so a quiet
  // week does not silently empty the file.
  const newest = [...pub, ...tour].map(deckDate).filter(Boolean).sort().pop();
  const cutoff = new Date(new Date(newest).getTime() - days * 86400000).toISOString().slice(0, 10);

  const tourSlugs = new Set(tour.map((d) => d.slug));
  const inWindow = (d) => {
    const dt = deckDate(d);
    return dt && dt >= cutoff && deckSize(d) >= MIN_SIZE;
  };

  // Clones are a user artifact, so one entry per distinct list. Tournament entries
  // are never collapsed: two players bringing the same 56 cards is real signal.
  const bestOf = new Map();
  let clones = 0;
  for (const d of pub.filter(inWindow)) {
    if (tourSlugs.has(d.slug)) continue;
    const fp = d.fingerprint || d.slug;
    const prev = bestOf.get(fp);
    if (!prev){ bestOf.set(fp, d); continue; }
    clones++;
    // Keep the most-viewed, and prefer a name that is not "... - copy".
    const score = (x) => (Number(x.views) || 0) - (/\bcopy\b/i.test(x.humanname || "") ? 1000 : 0);
    if (score(d) > score(prev)) bestOf.set(fp, d);
  }

  const shape = (d, isTour) => {
    const cards = {};
    let legend = null, size = 0;
    const unknown = [];
    for (const [code, qty] of Object.entries(d.deck || {})) {
      const q = Number(qty) || 0;
      if (!q) continue;
      cards[code] = q;
      size += q;
      const c = lookup(code);
      if (!c) unknown.push(code);
      else if (c.t === "Legend" && !legend) legend = c;
    }
    if (!legend) {
      // A handful of lists omit the Legend card but name the archetype, so read it
      // off the title rather than dropping the deck into "unidentified".
      const hn = (d.humanname || "").toLowerCase();
      const hit = legendNames.find((n) => hn.includes(n.toLowerCase()));
      if (hit) legend = cat.cards.find((c) => c.t === "Legend" && c.n === hit);
    }
    const t = d.tournament || {};
    // Only for lists upstream did not flag: a deck cannot carry both a record and a
    // claim, so the two can never be double-counted downstream.
    const claim = isTour ? null : claimFromTitle(d.humanname, CHAMPS);
    // Read off whichever event the deck actually names — the record for a flagged list,
    // the claim for the rest — so the field means the same thing on both.
    const where = placeOf(claim ? claim.event : t.tournament_name);
    // Which archive row the claimed event corresponds to, if any. A cross-reference:
    // it never becomes ev/pl/ec, because those mean upstream vouched for the result.
    const cm = claim ? resolveClaim(claim.event, deckDate(d), eventByName) : null;
    return {
      s: d.slug,
      h: (d.humanname || "").trim(),
      lg: legend ? legend.c : null,
      ln: legend ? legend.n : null,
      ev: t.tournament_name || null,
      // Which run of the event: names repeat across a weekly series, slugs do not.
      es: t.tournament_slug || null,
      pl: t.place ?? null,
      // How many players the event drew. A 9-player local and a 433-player major used
      // to weigh the same, which is the whole reason this is carried through.
      ec: eventOf(t.tournament_slug, t.tournament_name)?.players || null,
      /* Upstream's `date`, a real posting timestamp — not, as an earlier version of
         this comment claimed, the day the feed was read. What it is not is evenly
         spread: a bulk import on 2026-09-23 stamped 720+ tournament decks inside five
         minutes, so a snapshot taken near one of those lands almost entirely on a
         single day. `span.dates` counts how many distinct days the file actually
         holds. While that is small, nothing date-derived — a trend, a pre/post-ban
         split, a share quoted "over 60 days" — is safe to state from this file. */
      dt: deckDate(d),
      vw: Number(d.views) || 0,
      pr: Math.round(Number(d.price) || 0),
      sz: size,
      tour: isTour ? 1 : 0,
      // A placing the author claims in the title, never a record. No player count:
      // these events are mostly absent from the archive and an invented field size
      // would be the made-up number this project refuses to produce.
      cp: claim ? claim.place : null,
      ce: claim ? claim.event : null,
      // Where the event was, read out of its name. Null unless the city is known, which
      // is the difference between "we do not know" and a country picked to fill a column.
      cc: where ? where.cc : null,
      rg: where ? where.rg : null,
      // The archive event this claim names, under whichever spelling. Null when the
      // archive has never carried it, which is 22 of the 23 claimed events.
      cm,
      cards: resolveCards(cards),
      _unknown: unknown,
    };
  };

  const decks = [
    ...tour.filter(inWindow).map((d) => shape(d, true)),
    ...[...bestOf.values()].map((d) => shape(d, false)),
  ].filter((d) => d.sz > 0);

  const claimed = decks.filter((d) => d.cp != null || d.ce);
  const unknown = new Map();
  for (const d of decks){
    for (const c of d._unknown) unknown.set(c, (unknown.get(c) || 0) + 1);
    delete d._unknown;
  }

  /* ── accumulate, because one crawl can only see two days ─────────────────────
     The API hands back at most ~780 rows and the feed now produces that in under two
     days (see getAll). So a crawl is a sample of the last 48 hours, not a census of
     the window, and writing it over the file is how this archive went from 1,226 decks
     to 810 in one run with every request returning 200 OK.

     Committed rows are kept and freshly fetched rows merge over them by slug — the
     same append-and-merge build-events.mjs adopted on 2026-09-16 when `gettournaments`
     paginated underneath it. The window still applies to the union, so rows age out at
     60 days rather than accruing forever.

     This is the only route back to a 60-day archive: it has to be assembled a day at a
     time, because no single request can reach that far any more. It also means the
     archive's depth is now a function of how many days this has run since the change,
     which `span` reports honestly rather than papering over. */
  let prior = [], priorHidden = [];
  try {
    const old = JSON.parse(await readFile(new URL("../data/decks.json", import.meta.url), "utf8"));
    if (Array.isArray(old.decks)) prior = old.decks;
    if (Array.isArray(old.hidden)) priorHidden = old.hidden;
  } catch { /* first run, or no file yet */ }
  const fetched = new Set(decks.map((d) => d.s));
  const carried = prior.filter((d) =>
    d && d.s && !fetched.has(d.s) && d.dt && d.dt >= cutoff && (d.sz || 0) >= MIN_SIZE);
  // A carried deck's event size comes from today's archive, not from the day it was first
  // seen. The archive grows: on 22 Oct 2026 it re-walked its pages and gained events that
  // carried decks already named, and those decks stayed unsized against an archive that now
  // knew them, which check.mjs rightly blocked. Same join as a fresh deck: eventIndex.
  for (const d of carried) if (d.tour && d.ev) d.ec = eventOf(d.es, d.ev)?.players || null;
  // Carried rows were written as cited before codes were resolved, and the feed cannot be
  // asked for them again: resolve them here too, so the whole archive reads one way.
  for (const d of carried) d.cards = resolveCards(d.cards);
  /* Placeholder lists are not decks. A player keeping a list private until a bigger event
     uploads a stand-in: at NovaRiftbound's Showdown 5 (19 Oct 2026) twelve players, the
     3rd-place Kennen among them, posted the same 39 Spiderlings and a Yasuo, and Nova said
     so. Counted, they made Yasuo a top preview legend and a "meme deck" nobody plays. They
     leave the deck list but are kept apart in `hidden`, carried like the decks, so an
     event's field still says how many of its lists are unknown. */
  const hiddenNow = [...decks, ...carried].filter((d) => isPlaceholder(d.cards, lookup));
  const hiddenSlugs = new Set(hiddenNow.map((d) => d.s));
  const hidden = [
    ...hiddenNow.map((d) => ({ s: d.s, ev: d.ev, pl: d.pl, dt: d.dt, ln: d.ln })),
    ...priorHidden.filter((h) => h && h.s && !hiddenSlugs.has(h.s) && h.dt && h.dt >= cutoff),
  ];
  const merged = [...decks, ...carried].filter((d) => !hiddenSlugs.has(d.s));
  merged.sort((a, b) => (b.tour - a.tour) || (b.dt || "").localeCompare(a.dt || ""));

  /* The window above is *declared* — computed from the newest deck and the day count,
     which is why data/decks.json went on advertising 60 days while holding one. `span`
     is what the file actually covers, measured from the rows in it. check.mjs compares
     the two, and build-history.mjs records the range so one build can be compared with
     the next. */
  const dts = merged.map((d) => d.dt).filter(Boolean).sort();
  const spanDays = dts.length
    ? Math.round((Date.parse(dts[dts.length - 1]) - Date.parse(dts[0])) / 86400000) : 0;

  const out = {
    generatedAt: new Date().toISOString().slice(0, 10),
    source: "api.dotgg.gg/cgfw/getdecks (riftbound.gg): recent public decks for popularity, tournament entries for placings",
    window: { from: cutoff, to: newest, days },
    span: { from: dts[0] || null, to: dts[dts.length - 1] || null, days: spanDays, dates: new Set(dts).size },
    crawl: {
      public: pubStats, tournament: tourStats,
      carried: carried.length, fetchedRows: decks.length,
      backfill,
    },
    decks: merged,
    hidden,
  };
  await writeFile(new URL("../data/decks.json", import.meta.url), JSON.stringify(out) + "\n");

  // ── report ────────────────────────────────────────────────────────────
  const tourN = merged.filter((d) => d.tour).length;
  console.log(`\nwindow ${cutoff} to ${newest} (${days}d declared)`);
  console.log(`span   ${dts[0] || "—"} to ${dts[dts.length - 1] || "—"} (${spanDays}d actual, ${new Set(dts).size} distinct dates)`);
  console.log(`${merged.length} decks kept: ${tourN} tournament, ${merged.length - tourN} public` +
    `${clones ? `, ${clones} clones collapsed` : ""}`);
  console.log(`  ${decks.length} from this crawl, ${carried.length} carried from the committed file`);
  if (hidden.length) {
    const byEv = {};
    for (const h of hidden) byEv[h.ev || "no event"] = (byEv[h.ev || "no event"] || 0) + 1;
    console.log(`  ${hidden.length} placeholder lists held apart as hidden: ` +
      Object.entries(byEv).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([e, n]) => `${e.slice(0, 40)} ${n}`).join(", "));
  }

  /* Printed every run, not only on failure. The whole reason the 2026-09-16 degradation
     went a week unnoticed is that nothing said out loud how much of the feed a crawl had
     actually reached. */
  for (const [label, st] of [["public", pubStats], ["tournament", tourStats]])
    console.log(`  crawl/${label}: ${st.pages} pages, ${st.rows} rows, ${st.unique} unique, ` +
      `${(st.dupRate * 100).toFixed(0)}% already seen, stopped on ${st.stopped}` +
      `${st.dupRate > 0.5 ? "  <-- pages are overlapping; the feed's order is not stable" : ""}`);
  if (new Set(dts).size <= 1)
    console.log("  !! every deck carries one date — the feed is not reporting when decks were played");

  const sets = {};
  for (const d of decks)
    for (const s of new Set(Object.keys(d.cards).map((c) => c.split("-")[0].trim().toUpperCase())))
      sets[s] = (sets[s] || 0) + 1;
  console.log("\ndecks containing each set:");
  for (const [s, n] of Object.entries(sets).sort((a, b) => b[1] - a[1]))
    console.log(`  ${s}  ${String(n).padStart(4)}  ${(n / decks.length * 100).toFixed(0)}%`);

  const arch = {};
  for (const d of decks) {
    const k = d.ln || "unidentified";
    (arch[k] ??= { n: 0, tour: 0, best: 999 });
    arch[k].n++;
    if (d.tour) arch[k].tour++;
    if (d.pl && d.pl < arch[k].best) arch[k].best = d.pl;
  }
  const ranked = Object.entries(arch).sort((a, b) => b[1].n - a[1].n);
  console.log(`\n${ranked.length} archetypes. most played:`);
  for (const [name, v] of ranked.slice(0, 12))
    console.log(`  ${name.padEnd(30)} ${String(v.n).padStart(3)} decks  ` +
      `${(v.n / decks.length * 100).toFixed(1).padStart(5)}%` +
      (v.tour ? `  ${v.tour} tourn` : "") + (v.best < 999 ? `  best #${v.best}` : ""));

  // How much of the tournament scene the snapshot can actually see. The point is not
  // the number, it is that the number is small and the app should say so rather than
  // implying its meta reading rests on every event that happened.
  const tourDecks = decks.filter((d) => d.tour);
  // The claims, reported apart from the records because that is what they are. If this
  // number ever collapses, the titles changed shape and the parser stopped reading them.
  if (claimed.length){
    const placed = claimed.filter((d) => d.cp != null);
    const named = claimed.filter((d) => d.ce);
    console.log(`\n${claimed.length} lists claim a result in their own title ` +
      `(${placed.length} with a placing, ${named.length} naming an event), ` +
      `against ${tourDecks.length} upstream actually flags`);
    for (const d of claimed.slice().sort((a, b) => (a.cp ?? 999) - (b.cp ?? 999)).slice(0, 5))
      console.log(`  ${d.cp != null ? `#${String(d.cp).padStart(3)}` : "  -"}  ${d.ln || "?"} — ${(d.ce || "no event named").slice(0, 44)}`);
    const knownEvent = named.filter((d) => d.cm).length;
    const viaPrefix = named.filter((d) => d.cm && d.cm !== d.ce);
    console.log(`  ${knownEvent} of ${named.length} claimed events match a row in data/events.json, ` +
      `so the rest carry no field size and are never given one`);
    for (const d of viaPrefix)
      console.log(`    "${d.ce}" is the archive's "${d.cm}" under another name`);
    // Which scene the unmatched claims come from. The registry is North America and
    // online; if this prints mostly Asia then the gap is a circuit, not a parse bug,
    // and no amount of name-matching against the current archive will close it.
    const reg = {};
    for (const d of claimed) reg[d.rg || "unknown"] = (reg[d.rg || "unknown"] || 0) + 1;
    // North America first, matching the app: it is the scene the archive covers, so a
    // claim from there is the one that could have been verified and was not.
    console.log(`  claimed results by region: ` +
      Object.entries(reg).sort((a, b) =>
        (b[0] === "North America") - (a[0] === "North America") || b[1] - a[1])
        .map(([k, n]) => `${k} ${n}`).join(", "));
  } else {
    console.log(`\nWARNING: no list claims a result in its title — the title parser reads nothing, ` +
      `which previously matched 50 of 475 lists and is the shape of an upstream rename`);
  }

  if (tourDecks.length){
    const sized = tourDecks.filter((d) => d.ec);
    const evs = new Set(tourDecks.map((d) => d.ev).filter(Boolean));
    console.log(`\n${tourDecks.length} tournament decks across ${evs.size} events` +
      `${eventByName.size ? `, ${sized.length} with an event size attached` : ""}`);
    if (eventByName.size && sized.length < tourDecks.length)
      console.log(`  WARNING: ${tourDecks.length - sized.length} tournament decks name an event ` +
        `that data/events.json does not list, so they carry no credibility weight`);
    if (eventByName.size){
      const missing = [...eventByName.values()].filter((e) => !evs.has(e.name));
      const biggest = missing.sort((a, b) => b.players - a.players).slice(0, 3);
      if (biggest.length)
        console.log(`  ${missing.length} of ${eventByName.size} known events contributed no lists; ` +
          `biggest: ${biggest.map((e) => `${e.name} (${e.players}p)`).join(", ")}`);
    }
  }

  // The guard for the mistake that prompted this rewrite: if the newest set is
  // barely present, the window or the source is wrong.
  const newestSet = (cat.sets || []).slice(-1)[0];
  const latest = Object.keys(sets).length
    ? Object.entries(sets).find(([s]) => s === (newestSet && newestSet.id)) : null;
  if (newestSet){
    const share = latest ? latest[1] / decks.length * 100 : 0;
    const line = `${newestSet.id} (${newestSet.name}) appears in ${share.toFixed(0)}% of kept decks`;
    console.log(`\n${share < 25 ? "WARNING: " : ""}${line}`);
    if (share < 25) console.log("  The newest set should be widely played. Check --days and the source mix.");
  }
  if (unknown.size)
    console.log(`\n${unknown.size} card codes not in the catalog: ` +
      [...unknown.entries()].slice(0, 10).map(([c, n]) => `${c} (x${n})`).join(", "));
  const noLegend = decks.filter((d) => !d.lg).length;
  if (noLegend) console.log(`\nWARNING: ${noLegend} decks have no identifiable Legend`);
};

/* Exported so scripts/check.mjs can test the title parser against known shapes rather
   than against whatever the feed happens to contain today. main() is guarded so the
   import does not kick off a network build. */
export { claimFromTitle, placeOf, isPlaceholder };

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  main().catch((e) => {
    console.error("\nbuild-decks failed:", e.message);
    process.exit(1);
  });
}
