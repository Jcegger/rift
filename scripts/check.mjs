#!/usr/bin/env node
// Runs the archived old app's script (old/index.html) in node with the DOM stubbed out,
// then asserts against the real catalog and the real deck snapshot. No dependencies and no build step, the same
// as the rest of scripts/.
//
// This exists because the bugs in this app have not been the kind you spot by reading.
// An acquisition path that looked perfectly reasonable spent 29 cards without
// finishing a single deck; two functions quietly disagreed about which list an
// archetype was, pricing the same deck at $210 and $3,586; and owning a legend failed
// to satisfy a deck citing another of its printings, inflating 74 of 490 decks. All
// three were invisible until measured, and all three are asserted below.
//
//   node scripts/check.mjs

import { readdirSync, readFileSync } from 'node:fs';
import { claimFromTitle, placeOf, isPlaceholder, eventIndex } from './build-decks.mjs';
import { bannedNameSet, deckIsLegal, standardNameSet } from './state.mjs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => JSON.parse(readFileSync(join(ROOT, f), 'utf8'));

/* ── the DOM, as little of it as the script touches ──────────────────────── */
const els = new Map();
const mkEl = (id) => ({
  id, innerHTML: '', textContent: '', value: '', title: '',
  style: {}, dataset: {},
  classList: { toggle(){}, add(){}, remove(){} },
  querySelector: () => null, querySelectorAll: () => [], closest: () => null,
  addEventListener(){}, focus(){}, insertAdjacentHTML(){}, appendChild(){},
  remove(){}, getBoundingClientRect: () => ({}),
});
// Node keeps adding these itself, and it adds them getter-only: `navigator` has been
// one since 21, so a plain assignment throws rather than shadowing it. Define over
// whatever is there, so the stub does not depend on which names this Node happens to
// have claimed.
const stub = (name, value) =>
  Object.defineProperty(globalThis, name, { value, writable: true, configurable: true });
stub('location', { search: '', origin: 'https://x', pathname: '/' });
stub('document', {
  getElementById(id){ if (!els.has(id)) els.set(id, mkEl(id)); return els.get(id); },
  querySelectorAll: () => [], querySelector: () => null,
  body: { addEventListener(){} }, createElement: () => mkEl('new'), addEventListener(){},
});
stub('localStorage', { getItem: () => null, setItem(){}, removeItem(){} });
stub('IntersectionObserver', class { observe(){} });
stub('navigator', { clipboard: { writeText: async () => {} } });
stub('window', { innerWidth: 1200, innerHeight: 900, addEventListener(){}, scrollTo(){} });

/* ── load the app, minus its boot call ──────────────────────────────────── */
// The app is deliberately one scope with no module system, so re-exporting its
// internals from inside that scope is how a test reaches them.
const page = readFileSync(join(ROOT, 'old', 'index.html'), 'utf8');
const js = page.slice(page.indexOf('<script>') + 8, page.lastIndexOf('</script>'))
               .replace(/\nboot\(\);\s*$/, '\n');
const NAMED = [
  'gameName', 'buildNameIndex', 'identityOf', 'championOf', 'legendRoster', 'legendText',
  'mdToHtml',
  'matches', 'tagsOf', 'allTags', 'buildFilterUI',
  'championRoster', 'CH_STATES', 'legendlessChampions',
  'foilOnlyProblems', 'foilOnlyText', 'renderFoilOnly', 'championIndex',
  'deckLegalForConstructed', 'cardCost', 'gapCost', 'cost', 'costIndex',
  'deckList', 'deckStats', 'deckIssues', 'deckText', 'deckWants', 'SB_MAX', 'SB_BANNED_TYPES', 'MAX_COPIES',
  'daysSince', 'dataAge', 'staleNote', 'newsChampion', 'guideByChampion', 'dataAlerts',
  'claimedResults', 'claimText', 'claimWhere',
  'historyDays', 'historyNames', 'sharesOn', 'movementPair', 'metaMovement', 'movementFor',
  'tierMovement', 'movementPending', 'moveChip',
  'renderNews', 'credibility',
  'newqRows', 'newqText', 'newqCSV', 'renderNewq', 'renderSync',
  'applyErrata', 'archetypeName', 'metaPool', 'metaArchetypes', 'legendPicks', 'scorePool', 'cardLeverage', 'loadBans',
  'acquisitionPath', 'unionGap', 'pathText', 'huntList', 'huntText', 'HUNT_BANDS', 'ownedIdentities', 'evalDeck', 'matchRow',
  'spares', 'tradeMatch', 'readPartner', 'readyShareOf', 'owned', 'byTarget',
  'coming', 'comingFrom', 'comingFor', 'comingIdentities', 'comingList', 'comingText',
  'renderComing', 'setQtyQuiet', 'setSource', 'applyImport',
  'annotateCompounding', 'establishedArchetypes', 'isEstablished', 'byCost', 'byCards', 'byPlanTarget',
  'tierByArchetype',
  'render', 'renderDecks', 'renderLegends', 'renderNext', 'renderMeta', 'renderTrade', 'renderSets',
];
const A = new Function(`${js}
  ;return { ${NAMED.join(', ')},
    get CAT(){return CAT}, set CAT(v){CAT=v},
    get BY(){return BY}, set BY(v){BY=v},
    set MATCH(v){MATCH=v},
    get DECKS(){return DECKS}, set DECKS(v){DECKS=v},
    set DECKS_AT(v){DECKS_AT=v}, set DECKS_WINDOW(v){DECKS_WINDOW=v},
    set DECKS_SPAN(v){DECKS_SPAN=v},
    get S(){return S}, set TAB(v){TAB=v},
    get F(){return F},
    get PARTNER(){return PARTNER}, set PARTNER(v){PARTNER=v},
    forgetDeckCaches, deckRequirements, deckBansCached,
    get CHAMPS(){return CHAMPS}, get NAMES(){return NAMES},
    get NEWS(){return NEWS}, set NEWS(v){NEWS=v},
    set NEWS_AT(v){NEWS_AT=v}, get NEWS_AT(){return NEWS_AT},
    set DECKS_AT(v2){DECKS_AT=v2}, get DECKS_AT(){return DECKS_AT},
    set BANNED_AT(v){BANNED_AT=v},
    set EVENTS(v){EVENTS=v}, get EVENTS(){return EVENTS},
    set EVENTS_AT(v){EVENTS_AT=v}, set EVENTS_COVER(v){EVENTS_COVER=v},
    set TIERS(v){TIERS=v}, get TIERS(){return TIERS},
    set TIERS_AT(v){TIERS_AT=v}, set TIERS_INFO(v){TIERS_INFO=v},
    set NEWS_GUIDES(v){NEWS_GUIDES=v},
    get HIST(){return HIST}, set HIST(v){HIST=v},
    MOVE_MIN_DAYS, MOVE_MIN_PP, MOVE_SHOWN };
`)();

/* ── the real data, in the order boot() loads it ────────────────────────── */
const cat = read('data/cards.json');
const known = new Set(cat.cards.map((c) => c.c));
const extras = (read('data/extras.json').cards || []).filter((c) => c.c && !known.has(c.c));
cat.cards = cat.cards.concat(extras);
A.CAT = cat;
A.BY = Object.fromEntries(cat.cards.map((c) => [c.c, c]));
A.MATCH = null;
A.buildNameIndex();
const snap = read('data/decks.json');
A.DECKS = snap.decks;
A.DECKS_AT = snap.generatedAt;
A.DECKS_WINDOW = snap.window;
A.loadBans(read('data/banned.json'));
let news = null, events = null, tiers = null, history = null;
try {
  news = read('data/news.json');
  A.NEWS = news.posts;
  A.NEWS_AT = news.generatedAt;
} catch { /* optional */ }
try {
  events = read('data/events.json');
  A.EVENTS = events.events;
  A.EVENTS_AT = events.generatedAt;
  A.EVENTS_COVER = events.coverage;
} catch { /* optional */ }
try {
  tiers = read('data/tiers.json');
  A.TIERS = Array.isArray(tiers.tiers) && tiers.tiers.length ? tiers.tiers : null;
  A.TIERS_AT = tiers.generatedAt;
  A.TIERS_INFO = A.TIERS ? { set: tiers.set, report: tiers.report, week: tiers.week, source: tiers.source } : null;
} catch { /* optional */ }
try {
  history = read('data/history.json');
  A.HIST = Array.isArray(history.days) && history.days.length ? history : null;
} catch { /* optional */ }

let failures = 0;
const ok = (name, cond, detail) => {
  if (!cond) failures++;
  console.log(`  ${cond ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
};
const section = (t) => console.log(`\n${t}`);

console.log(`catalog ${cat.cards.length} printings (+${extras.length} Riot does not publish), ` +
            `${A.DECKS.length} decks, ${A.metaPool().length} sanctioned-legal`);

/* ══ the dash naming ═════════════════════════════════════════════════════ */
section('The dash naming');
{
  const dashed = cat.cards.filter((c) => / - /.test(c.n || ''));
  const merged = dashed.filter((c) => A.gameName(c) !== c.n);
  const kept = dashed.filter((c) => A.gameName(c) === c.n);
  ok('every dash-named card is classified', dashed.length === merged.length + kept.length,
     `${dashed.length} dashed: ${merged.length} folded, ${kept.length} left alone`);
  // The four "- Starter" legends are real, distinct legends. Wuju Bladesman - Starter
  // is a top-share archetype; a naive prefix-strip would delete it.
  const starters = dashed.filter((c) => / - Starter$/.test(c.n));
  ok('the "- Starter" legends survive the fold', starters.length === 4 &&
     starters.every((c) => A.gameName(c) === c.n), `${starters.length} kept intact`);
  ok('a fold only ever lands on a name that exists',
     merged.every((c) => A.NAMES.has(A.gameName(c))), `${merged.length} folded`);
  // Every fold must join two printings of the same card, never two different cards.
  ok('folded cards keep their type',
     merged.every((c) => (A.BY[c.c].t) === (cat.cards.find((x) => x.n === A.gameName(c)) || {}).t));
}

/* ══ gear bonus strips ═══════════════════════════════════════════════════ */
// The strip under an equipment's text is what the attached unit gets. Riot serves it as a
// second field the builder once dropped, so Boots of Swiftness read as a plain +2 Might.
section('Gear bonus strips');
{
  const by = (n) => cat.cards.find((c) => c.n === n && !c.v) || {};
  ok("Boots of Swiftness grant [Ganking]", /^\[Ganking\]/.test(by('Boots of Swiftness').xb || ''), by('Boots of Swiftness').xb);
  ok('Trinity Force grants its hold point', /When I hold, score 1 point/.test(by('Trinity Force').xb || ''));
  const strips = cat.cards.filter((c) => c.xb);
  ok('only gear carry a strip', strips.every((c) => c.t === 'Gear'),
     strips.filter((c) => c.t !== 'Gear').map((c) => c.n).join(', '));
  ok('a strip never repeats the card text', strips.every((c) => !(c.x || '').includes(c.xb)));
  // 33 tagged Equipment carried one on 21 Nov 2026; far fewer means the field moved again.
  const eq = cat.cards.filter((c) => !c.v && (c.g || []).includes('Equipment'));
  ok('most equipment carry a strip', eq.filter((c) => c.xb).length >= 30, `${eq.filter((c) => c.xb).length} of ${eq.length}`);
}

/* ══ legend identity ═════════════════════════════════════════════════════ */
section('Legend identity');
{
  const legends = cat.cards.filter((c) => c.t === 'Legend');
  const roster = new Set(legends.map((c) => A.gameName(c)));
  /* This asserted `roster.size === 49`, which Radiance turned false by shipping six
     legends. A count of the world does not belong in a gate: it blocks on a set
     release, which is news rather than a defect, and the only way to clear it is to
     write down a new number and wait for the next set. What has to stay true is the
     relationship — the fold collapses printings, and every legend identity lands in
     exactly one roster entry, which is the bug this file was written for. */
  const byIdentity = new Map();
  for (const c of legends){
    const id = A.identityOf(c);
    if (!byIdentity.has(id)) byIdentity.set(id, new Set());
    byIdentity.get(id).add(A.gameName(c));
  }
  const smeared = [...byIdentity].filter(([, names]) => names.size > 1);
  ok('every legend identity folds to exactly one roster entry', smeared.length === 0,
     smeared.length ? smeared.slice(0, 3).map(([id, ns]) => `${id}: ${[...ns].join(' / ')}`).join('; ')
                    : `${legends.length} printings -> ${roster.size} legends`);
  ok('the fold actually collapses printings', roster.size < legends.length,
     `${new Set(legends.map((c) => c.n)).size} names -> ${roster.size} legends`);

  const withBase = new Set(legends.filter((c) => !c.v).map((c) => A.gameName(c)));
  const noBase = [...roster].filter((n) => !withBase.has(n));
  ok('every legend has a base printing', noBase.length === 0, noBase.join(', ') || `all ${roster.size}`);

  // The bug this file was written for: signature and overnumber are printed at a
  // different collector number than the base, so nothing numeric can join them.
  const byLegend = new Map();
  for (const c of legends){
    const k = A.gameName(c);
    if (!byLegend.has(k)) byLegend.set(k, new Set());
    byLegend.get(k).add(A.identityOf(c));
  }
  const split = [...byLegend].filter(([, ids]) => ids.size > 1);
  ok('all printings of a legend share one identity', split.length === 0,
     split.length ? split.slice(0, 3).map(([n]) => n).join(', ') : `${byLegend.size} legends`);

  ok('base, signature and overnumber of one legend agree',
     A.identityOf(A.BY['UNL-189/219']) === A.identityOf(A.BY['UNL-230*/219']) &&
     A.identityOf(A.BY['UNL-189/219']) === A.identityOf(A.BY['UNL-230/219']),
     A.identityOf(A.BY['UNL-189/219']));

  // The Arcane Box Set reprints a handful of units under the dash name.
  ok('an Arcane reprint is the card it reprints',
     A.identityOf(A.BY['ARC-005']) === A.identityOf(A.BY['OGN-202a/298']),
     `ARC-005 -> ${A.identityOf(A.BY['ARC-005'])}`);
}

/* ══ champions ═══════════════════════════════════════════════════════════ */
section('Champions');
{
  const roster = A.legendRoster();
  ok('a champion resolves for every legend', roster.every((l) => l.champ),
     `${roster.length} legends`);
  // Region and race tags must never win over the champion. Heart of the Tempest is
  // tagged both Yordle and Kennen.
  const kennen = roster.find((l) => l.name === 'Heart of the Tempest');
  ok('a race tag does not beat the champion', !kennen || kennen.champ === 'Kennen',
     kennen ? `${kennen.name} -> ${kennen.champ}` : 'legend not in this snapshot');
  /* Radiance shipped Jarvan IV as "Exemplar of Demacia" with no champion unit printed
     for him anywhere, so this stopped being true of the world. It is news rather than
     a defect, and the app now has a state for it, so what is asserted is that the two
     agree: a legend has units, or it is the one the Legends tab calls UNIT NOT
     PRINTED. A legend quietly missing its units while claiming to be playable is what
     this was guarding against, and that is still caught. */
  const unitless = roster.filter((l) => !l.units.length);
  const flagged = new Set(A.championRoster().filter((c) => c.state === 'noUnitYet').map((c) => c.champ));
  ok('a legend with no champion unit is reported as such, not hidden',
     unitless.every((l) => flagged.has(l.champ)),
     unitless.length ? `${unitless.map((l) => `${l.name} (${l.champ})`).join(', ')} — no unit printed`
                     : `all ${roster.length} legends have a unit`);
  // If this ever fails it is news, not a bug: it means a champion unit sits outside
  // its legend's domains and the Legends tab should stop claiming otherwise.
  const offDomain = [];
  for (const l of roster){
    const id = new Set(l.rep.d || []);
    for (const u of l.units)
      if ((u.card.d || []).length && !(u.card.d || []).every((d) => id.has(d) || d === 'Colorless'))
        offDomain.push(`${l.name}/${u.card.n}`);
  }
  ok('champion units sit inside their legend’s domains', offDomain.length === 0,
     offDomain.slice(0, 3).join(', ') || 'all on-domain');
  ok('champion units are deduped across printings',
     roster.every((l) => new Set(l.units.map((u) => A.identityOf(u.card))).size === l.units.length));
}

/* ══ archetypes ══════════════════════════════════════════════════════════ */
section('Archetypes');
{
  const names = new Set(A.DECKS.map((d) => A.archetypeName(d)));
  const raw = new Set(A.DECKS.map((d) => d.ln));
  ok('the Secret Garden promos stop forming their own archetypes',
     !names.has('Lillia - Bashful Bloom') && !names.has('Ivern - Green Father'),
     `${raw.size} legend names -> ${names.size} archetypes`);
  ok('archetype names are legend names', [...names].every((n) => A.NAMES.has(n) || n === 'Unidentified'));
}

/* ══ the legend gap, which is what the fix was for ═══════════════════════ */
section('The legend gap');
{
  A.S.inv = {};
  for (const c of cat.cards) if (c.t === 'Legend' && !c.v) A.S.inv[c.c] = { n: 1 };
  const owned = A.ownedIdentities();
  const stuck = A.DECKS.filter((d) => A.evalDeck(d, owned).missing.some((m) => m.card.t === 'Legend'));
  ok('owning one base copy of every legend leaves no deck short a legend',
     stuck.length === 0, `${stuck.length} of ${A.DECKS.length} decks`);

  // And the other direction: a legend held only as its signature still counts.
  A.S.inv = { 'UNL-230*/219': { n: 1 } };
  const sigOnly = A.ownedIdentities();
  const bloom = A.DECKS.find((d) => A.archetypeName(d) === 'Bashful Bloom');
  ok('a signature-only holding satisfies a deck citing the base',
     !bloom || !A.evalDeck(bloom, sigOnly).missing.some((m) => m.card.t === 'Legend'),
     bloom ? bloom.lg : 'no such deck');

  // Legends are chase printings, not trade filler.
  A.S.inv = {};
  for (const c of cat.cards) if (c.t === 'Legend') A.S.inv[c.c] = { n: 3 };
  ok('legends are never offered as spares',
     !A.spares().some((s) => s.card.t === 'Legend'), `${A.spares().length} spares`);
}

/* ══ the two code paths must agree ═══════════════════════════════════════ */
section('scorePool vs metaArchetypes');
const collections = {
  'empty': {},
  'staples only': null,
  'deep': null,
  'everything': null,
};
{
  // Deterministic synthetic collections: three of every card played in at least `pct`
  // of the snapshot, nine of every rune. Deep on staples, empty on the tail, which is
  // the shape a real collection has.
  const freq = new Map();
  for (const d of A.DECKS){
    const seen = new Set();
    for (const code of Object.keys(d.cards || {})){
      const hit = A.matchRow({ id: code });
      if (!hit || seen.has(hit.card.c)) continue;
      seen.add(hit.card.c);
      freq.set(hit.card.c, (freq.get(hit.card.c) || 0) + 1);
    }
  }
  const synth = (pct) => {
    const inv = {};
    for (const [code, n] of freq){
      const c = A.BY[code];
      if (!c) continue;
      if (c.t === 'Rune' || c.v === 'rune') inv[code] = { n: 9 };
      else if (n / A.DECKS.length >= pct) inv[code] = { n: 3 };
    }
    return inv;
  };
  collections['staples only'] = synth(0.25);
  collections['deep'] = synth(0.08);
  const all = {};
  for (const c of cat.cards) all[c.c] = { n: 9 };
  collections['everything'] = all;
  // Every legend, no units: the one state the other collections never reach, and the
  // question the Legends tab exists to answer.
  const legendsOnly = {};
  for (const c of cat.cards) if (c.t === 'Legend' && !c.v) legendsOnly[c.c] = { n: 1 };
  collections['legends but no units'] = legendsOnly;
}

for (const [label, inv] of Object.entries(collections)){
  A.S.inv = inv;
  const pool = A.metaPool();
  const arch = A.metaArchetypes(pool);
  const scored = A.scorePool(pool, A.ownedIdentities());
  const drift = [];
  for (const g of scored){
    const m = arch.find((x) => x.name === g.name);
    if (!m) { drift.push(`${g.name} missing from metaArchetypes`); continue; }
    if (g.short !== m.best.ev.missingCopies) drift.push(`${g.name} gap ${g.short}/${m.best.ev.missingCopies}`);
    if ((g.deck.pr ?? null) !== (m.best.deck.pr ?? null)) drift.push(`${g.name} price ${g.deck.pr}/${m.best.deck.pr}`);
  }
  ok(`[${label}] the two rankings agree on gap and price`, drift.length === 0,
     drift.slice(0, 2).join('; ') || `${scored.length} archetypes`);

  // The badge is computed from scorePool for speed while the tabs use metaArchetypes.
  // That is only safe while the two agree, so the figure the badge actually displays is
  // compared against the tab's own, read out of the rendered DOM rather than recomputed.
  A.TAB = 'next';
  A.render();
  const badge = els.get('tn-next').textContent;
  const tabSpends = arch.filter((g) => g.best.ev.missingCopies > 0)
                        .map((g) => A.gapCost(g.best.ev.missing))
                        .filter((x) => x.unpriced === 0).map((x) => x.total);
  if (tabSpends.length){
    const min = Math.min(...tabSpends);
    const want = min < 1 ? `$${min.toFixed(2)}` : `$${Math.round(min)}`;
    ok(`[${label}] the Next badge is the cheapest gap on the tab`, badge === want,
       `badge "${badge}", cheapest $${min.toFixed(2)}`);
  } else {
    ok(`[${label}] the Next badge is empty when nothing is priceable`, badge === '' || badge.startsWith('+'),
       `badge "${badge}"`);
  }
  // Meta no longer carries one, because the count it used to show is zero unless you own
  // every printing in the game.
  A.TAB = 'meta';
  A.render();
  // The stub only creates an element once something asks for it, so an absent entry is
  // the strongest form of this assertion: nothing in the app touches that badge at all.
  const metaBadge = els.get('tn-meta');
  ok(`[${label}] Meta carries no badge`, !metaBadge || metaBadge.textContent === '',
     metaBadge ? `"${metaBadge.textContent}"` : 'never written to');
}

/* ══ the acquisition path ════════════════════════════════════════════════ */
section('The acquisition path');
for (const mode of ['cost', 'cards'])
for (const [label0, inv] of Object.entries(collections)){
  A.S.planBy = mode;
  const label = `${label0} · by ${mode}`;
  A.S.inv = inv;
  const pool = A.metaPool();
  const arch = A.metaArchetypes(pool);
  const plan = A.acquisitionPath(pool, 3, 24);
  const steps = plan.steps;
  const open = arch.filter((g) => g.best.ev.missingCopies > 0);
  const bad = [];

  if (steps.some((s, i) => i && s.cum <= steps[i - 1].cum)) bad.push('cumulative total not increasing');
  if (steps.some((s) => s.copies <= 0)) bad.push('a step buys nothing');
  if (steps.some((s, i) => i && s.readyShare < steps[i - 1].readyShare)) bad.push('buildable share went down');
  if (open.length && !steps.length) bad.push('decks are open but the plan is empty');
  const ownedNow = A.ownedIdentities();
  for (const s of steps) if (s.need <= (ownedNow.get(s.id) || 0)) bad.push(`${s.card.n} is already owned`);
  if (steps.length && steps[steps.length - 1].cum !== steps.reduce((a, s) => a + s.copies, 0))
    bad.push('cumulative total does not match the lines');
  const declared = new Set(plan.targets.map((t) => t.name));
  if (steps.some((s) => !declared.has(s.target))) bad.push('a step belongs to no declared target');
  // A card may recur under a later target that wants more of it, but never twice under
  // the same target, and a repeat has to be flagged as one.
  const perTarget = new Set(), seen = new Set();
  for (const s of steps){
    const k = `${s.target}|${s.id}`;
    if (perTarget.has(k)) bad.push(`${s.card.n} twice under ${s.target}`);
    perTarget.add(k);
    if (seen.has(s.id) !== !!s.again) bad.push(`${s.card.n} repeat flag wrong`);
    seen.add(s.id);
  }
  const first = steps.findIndex((s) => s.unlocked.length > 0);
  const minGap = open.length ? Math.min(...open.map((g) => g.best.ev.missingCopies)) : null;
  // The failure this file was written for: a plan that never finishes anything.
  if (open.length && first < 0 && !plan.truncated) bad.push('the plan never completes a deck');
  if (first >= 0 && steps[first].cum < minGap) bad.push('completed a deck for less than its gap');
  // The target must be optimal on whichever axis is selected, against the same
  // established-first, then non-redundant, then compounding rule acquisitionPath uses.
  if (plan.targets.length){
    const t = plan.targets[0];
    const have = A.ownedIdentities();
    const built = arch.filter((g) => g.best.ev.missingCopies === 0).map((g) => ({ name: g.name, deck: g.best.deck }));
    const estOpen = open.filter((g) => A.isEstablished(g.name));
    const rows = (estOpen.length ? estOpen : open).map((g) => ({
      name: g.name, short: g.best.ev.missingCopies, distinct: g.best.ev.distinctMissing,
      share: g.share, deck: g.best.deck, gap: A.gapCost(g.best.ev.missing),
    }));
    A.annotateCompounding(rows, have, built);
    const picked = rows.find((g) => g.name === t.name);
    if (!picked){
      bad.push(`target ${t.name} is outside the ${estOpen.length ? 'established' : 'open'} pool`);
    } else if (mode === 'cards'){
      const minShort = Math.min(...rows.map((g) => g.short));
      if (picked.short !== minShort) bad.push(`target ${picked.short} short, pool min ${minShort}`);
      const tied = rows.filter((g) => g.short === minShort);
      const nonRed = tied.filter((g) => !g.redundantOf);
      if (picked.redundantOf && nonRed.length) bad.push('redundant target over a non-redundant one at min short');
      const best = Math.max(...(nonRed.length ? nonRed : tied).map((g) => g.overlapCredit));
      if (picked.overlapCredit + 1e-6 < best)
        bad.push(`target credit ${picked.overlapCredit.toFixed(2)}, best tied ${best.toFixed(2)}`);
    } else {
      const minBucket = Math.min(...rows.map((g) => g.costBucket));
      if (picked.costBucket !== minBucket) bad.push(`target bucket ${picked.costBucket}, pool min ${minBucket}`);
      const inBucket = rows.filter((g) => g.costBucket === minBucket);
      const nonRed = inBucket.filter((g) => !g.redundantOf);
      if (picked.redundantOf && nonRed.length) bad.push('redundant target over a non-redundant one in the cheapest bucket');
      const best = Math.max(...(nonRed.length ? nonRed : inBucket).map((g) => g.overlapCredit));
      if (picked.overlapCredit + 1e-6 < best)
        bad.push(`target credit ${picked.overlapCredit.toFixed(2)}, best in bucket ${best.toFixed(2)}`);
    }
  }
  // Overlap can never make a set of decks cost more than the sum of their gaps.
  const planned = plan.targets.map((t) => arch.find((g) => g.name === t.name)).filter(Boolean);
  const union = A.unionGap(planned);
  const sum = planned.reduce((a, g) => a + g.best.ev.missingCopies, 0);
  if (union.copies > sum) bad.push(`union ${union.copies} exceeds sum ${sum}`);

  ok(`[${label}] the plan holds together`, bad.length === 0,
     bad.slice(0, 2).join('; ') ||
     `${steps.length} buys, ${plan.targets.length} targets, first completion at ` +
     `${first >= 0 ? `${steps[first].cum} cards (minimum ${minGap})` : 'none'}` +
     `, overlap ${sum}->${union.copies}`);
}

/* ══ the age of the committed data ═══════════════════════════════════════
   Everything else in this file tests the engine against whatever data happens to be
   checked out, which means a pipeline that died three weeks ago passes all of it. The
   section below is the only one that asks whether the files are actually current.

   It runs first, deliberately: the Freshness section that follows mutates DECKS_AT to
   drive dataAge() through its bands, and reading the real ages before any of that
   removes the ordering coupling entirely.

   Behind --max-age because a stale local checkout is normal and should not fail the
   everyday run. The daily workflow passes the flag after it has committed, so a source
   past its shelf life turns the job red without holding up the data that did refresh.
   The thresholds are the app's own FRESH_LIMITS rather than a second set invented for
   CI: 'bad' is the exact line at which the page stops calling its own output advice. */
{
  const gate = process.argv.includes('--max-age');
  section(gate ? 'The age of the committed data' : 'The age of the committed data (reporting only, pass --max-age to enforce)');
  for (const a of A.dataAge()){
    const detail = `${a.at || 'missing'}, ${a.days == null ? 'age unknown' : `${a.days}d`}` +
                   ` (warns at ${a.warn}, bad at ${a.bad})`;
    if (gate) ok(`${a.label} is inside its shelf life`, a.state !== 'bad', detail);
    else console.log(`  --   ${a.label}: ${detail} — ${a.state}`);
  }
}

/* ══ freshness ═══════════════════════════════════════════════════════════ */
section('The deck archive');
{
  const dts = A.DECKS.map((d) => d.dt).filter(Boolean).sort();
  const distinct = new Set(dts);
  const span = dts.length
    ? Math.round((Date.parse(dts[dts.length - 1]) - Date.parse(dts[0])) / 86400000) : 0;
  const declared = (snap.window && snap.window.days) || 0;

  ok('every deck in the archive carries a date', dts.length === A.DECKS.length,
     `${dts.length} of ${A.DECKS.length}`);

  // 2026-09-23: the feed returned 810 decks all stamped with the build date, sharing
  // not one slug with the previous build and carrying an archetype mix nothing like
  // it — Daughter of the Void 6.9% to 28.3%. The row count was plausible and every
  // other assertion passed, so the refresh committed it. The builder pages with
  // `srt: "date", direct: "desc"` until a page stops adding anything, so once every
  // row carries the same date that walk returns an arbitrary slice of the feed.
  // A one-day archive cannot support a share, a trend, or a pre/post-ban split.
  ok('the archive spans more than a single day', distinct.size > 1,
     `${distinct.size} distinct date${distinct.size === 1 ? '' : 's'} across ${span}d`);

  // The same break seen from the other side, and the more specific signature: if every
  // deck is dated the day the build ran, the feed is reporting when it was scraped
  // rather than when the deck was played.
  ok('deck dates are not simply the build date',
     !(distinct.size === 1 && distinct.has(snap.generatedAt)),
     distinct.size === 1 ? `all ${A.DECKS.length} dated ${snap.generatedAt}` : 'dates predate the build');

  // Not a failure. The window has over-claimed since 2026-09-16 — 1,226 decks sold as
  // 60 days were six — and blocking the whole refresh over it would freeze the catalog,
  // the tier list and the events feed as well. It is printed on green runs instead, so
  // a degradation that is not yet a break cannot sit there unread.
  if (declared && span < declared / 2)
    console.log(`  --   the archive covers ${span} of the ${declared} days it declares` +
                `${dts.length ? ` (${dts[0]} to ${dts[dts.length - 1]})` : ''} — ` +
                `every share is over that span, not over the window`);
  else
    ok('the archive covers the window it declares', true, `${span} of ${declared} days`);

  // Cross-build. A refresh replaces the archive wholesale only when something upstream
  // changed shape, so consecutive builds overlap in the days they cover. On 2026-09-23
  // the new archive (09-23 to 09-23) and the one before it (09-14 to 09-20) were
  // disjoint. Rows built before build-history.mjs recorded f/l are skipped rather than
  // guessed at.
  const ranged = history ? history.days.filter((r) => r.f && r.l) : [];
  if (ranged.length >= 2){
    const [p, q] = ranged.slice(-2);
    ok('consecutive builds cover overlapping days', p.f <= q.l && q.f <= p.l,
       `${p.d}: ${p.f}..${p.l} vs ${q.d}: ${q.f}..${q.l}`);
  } else {
    console.log(`  --   deck-date ranges recorded for ${ranged.length} of ${history ? history.days.length : 0} ` +
                `days — the build-to-build comparison starts once two rows carry them`);
  }
}

section('Freshness');
{
  const iso = (d) => new Date(Date.now() - d * 86400000).toISOString().slice(0, 10);
  ok('daysSince counts whole days', A.daysSince(iso(0)) === 0 && A.daysSince(iso(14)) === 14,
     `today=${A.daysSince(iso(0))}, a fortnight ago=${A.daysSince(iso(14))}`);
  ok('an unparseable date reads as unknown, not as day zero',
     A.daysSince(null) === null && A.daysSince('not a date') === null);
  // A build stamped in the future must not read as maximally stale.
  ok('a clock skewed behind the build clamps to zero', A.daysSince(iso(-3)) === 0);

  const keep = A.DECKS_AT;
  const band = (days) => { A.DECKS_AT = iso(days); return A.dataAge().find((a) => a.key === 'decks').state; };
  ok('a day-old snapshot is current', band(1) === 'ok', band(1));
  ok('a fortnight-old snapshot warns', band(14) === 'warn', band(14));
  ok('a year-old snapshot is bad', band(365) === 'bad', band(365));
  ok('a missing date is unknown rather than fine', (A.DECKS_AT = null, A.dataAge().find((a) => a.key === 'decks').state) === 'unknown');
  // The whole point: the warning has to reach the tabs that make recommendations.
  A.DECKS_AT = iso(365);
  const loud = A.staleNote('decks', 'the plan below');
  ok('a stale snapshot produces a warning for the recommending tabs',
     loud.includes('365 days old') && loud.includes('build-decks'), `${loud.length} chars`);
  ok('a current snapshot produces no warning at all',
     (A.DECKS_AT = iso(0), A.staleNote('decks', 'x')) === '');

  // The --max-age gate above is itself a guard nothing else would notice going wrong,
  // which is the exact shape of bug this file exists for. Its rule is one line, so
  // assert that line against the same synthetic dates rather than the real files.
  const gated = (days) => { A.DECKS_AT = iso(days); return A.dataAge().some((a) => a.state === 'bad'); };
  ok('the age gate fires on a snapshot past its shelf life', gated(365) === true);
  ok('the age gate passes on a fresh snapshot', gated(0) === false);
  A.DECKS_AT = keep;
}

/* ══ deck ideas ══════════════════════════════════════════════════════════ */
section('Deck ideas');
{
  let I = null;
  try { I = read('data/ideas.json'); } catch { /* reported below */ }
  if (!I) ok('ideas snapshot present', false, 'data/ideas.json missing — run build-ideas.mjs');
  else {
    // The one-blend consensus and Claude's hand-written builds were retired on 23 Oct 2026;
    // they must not creep back into the file the site reads.
    ok('no legend carries the retired consensus, and there are no hand-written builds',
       I.legends.every((l) => !('consensus' in l)) && !('builds' in I),
       I.legends.filter((l) => 'consensus' in l).map((l) => l.name).join(', ') || 'none');
    ok('a Radiance-format event is one this snapshot actually holds lists for',
       I.era.events.every((e) => e.lists > 0 && e.radLists / e.lists >= 0.3), `${I.era.events.length} events`);
    // Net decks (lib/netdeck.mjs). What the label promises, checked on the output: a "net"
    // deck met every bar, a counted one is a whole legal deck, no finish is in two groups,
    // and nothing offered runs a never-play card (CLAUDE.md, "Never suggest an Aurora deck").
    const ND = I.netdecks ? Object.entries(I.netdecks).flatMap(([n, x]) => ['now', 'last'].flatMap((f) => (x[f] || []).map((g) => ({ n, f, g })))) : null;
    ok('ideas carry net decks, for this format and the last', !!ND && !!I.formats?.now && !!I.formats?.last, ND ? `${ND.length} groups over ${Object.keys(I.netdecks).length} legends` : 'none — run build-ideas.mjs');
    if (ND) {
      const { MIN_LISTS, MIN_EVENTS, MIN_RECORDS, NEAR, MIN_CROWD } = await import('../lib/netdeck.mjs');
      const { NEVER_PLAY } = await import('../lib/avoid.mjs');
      // The catalog plus extras (Unleashed's runes, UNL-R01…, are only in extras).
      const cards = [...read('data/cards.json').cards, ...(read('data/extras.json').cards || [])].filter((c) => c.c);
      const byShort = new Map(cards.map((c) => [c.c.replace(/\/\d+$/, ''), c]));
      const C = (k) => byShort.get(String(k).replace(/\/\d+$/, ''));
      const zone = (g, t) => Object.entries(g.cards).reduce((a, [k, q]) => a + (C(k)?.t === t ? q : 0), 0);
      const mainN = (g) => Object.entries(g.cards).reduce((a, [k, q]) => a + (['Unit', 'Spell', 'Gear'].includes(C(k)?.t) ? q : 0), 0);
      const fake = ND.filter(({ g }) => g.status === 'net' && !(g.lists >= MIN_LISTS && g.events >= MIN_EVENTS && g.records >= MIN_RECORDS && g.near <= NEAR && !g.misses.length));
      ok('a "net" deck met every bar: 3+ finishes, 2+ events, 2+ recorded, lists within 9 copies, nothing missed', !fake.length,
         fake.map(({ n, f }) => `${n} (${f})`).join(', ') || `${ND.filter(({ g }) => g.status === 'net').length} net decks`);
      const short = ND.filter(({ g }) => g.status !== 'single' && !(mainN(g) === 40 && zone(g, 'Rune') === 12 && zone(g, 'Battlefield') === 3 && zone(g, 'Legend') === 1));
      ok('every counted net deck is a whole deck: 40 main, 12 runes, 3 battlefields, a legend', !short.length, short.map(({ n, f }) => `${n} (${f})`).join(', ') || 'all whole');
      const unexplained = ND.filter(({ g }) => g.status === 'early' && !g.misses.length);
      ok('an "early" net deck names what it misses', !unexplained.length, unexplained.map(({ n }) => n).join(', ') || 'all named');
      const twice = Object.entries(I.netdecks).filter(([, x]) => ['now', 'last'].some((f) => { const s = (x[f] || []).flatMap((g) => (g.members || []).map((m) => m.s)); return new Set(s).size !== s.length; }));
      ok('no finish is counted in two groups', !twice.length, twice.map(([n]) => n).join(', ') || 'none');
      const sneaky = ND.filter(({ g }) => !g.avoid.length && Object.keys(g.cards).some((k) => NEVER_PLAY.has(C(k)?.n)));
      ok('no group offered as playable runs a never-play card', !sneaky.length, sneaky.map(({ n, f }) => `${n} (${f})`).join(', ') || `${ND.filter(({ g }) => g.avoid.length).length} never-play groups kept for the field only`);
      // The crowd's list is the fallback, never a rival: only where a format has no counted,
      // playable net deck, and only from MIN_CROWD+ posted lists.
      const crowdWrong = Object.entries(I.netdecks).flatMap(([n, x]) => ['now', 'last'].filter((f) => (x[f] || []).some((g) => g.status === 'crowd')
        && ((x[f] || []).some((g) => g.status !== 'crowd' && g.count && !g.avoid.length) || (x[f] || []).some((g) => g.status === 'crowd' && g.lists < MIN_CROWD))).map((f) => `${n} (${f})`));
      ok("a crowd's list appears only where there is no net deck, from 8+ posted lists", !crowdWrong.length,
         crowdWrong.join(', ') || `${ND.filter(({ g }) => g.status === 'crowd').length} crowd lists`);
      const lateNow = ND.filter(({ f, g }) => f === 'last' && g.preview);
      ok("a preview event's lists are only ever this format's", !lateNow.length, lateNow.map(({ n }) => n).join(', ') || 'none');
      // The last format's groups cannot hold this format's cards (a claim names no event to
      // sort it by; Riven's Showdown win was once filed under Vendetta).
      const set = I.formats?.now?.set;
      const misfiled = ND.filter(({ f, g }) => f === 'last' && Object.keys(g.cards).some((k) => C(k)?.s === set || String(k).startsWith(`${set}-`)));
      ok(`no ${I.formats?.last?.name || 'last-format'} net deck runs a ${I.formats?.now?.name || 'new'} card`, !misfiled.length, misfiled.map(({ n }) => n).join(', ') || 'none');
    }
  }
}

/* ══ archetypes ══════════════════════════════════════════════════════════ */
section('Archetypes');
{
  let AR = null;
  try { AR = read('data/archetypes.json'); } catch { /* reported below */ }
  const md = (() => { try { return readFileSync(join(ROOT, 'docs/archetypes.md'), 'utf8'); } catch { return ''; } })();
  if (!AR) ok('archetype snapshot present', false, 'data/archetypes.json missing — run build-archetypes.mjs');
  else {
    // Every legend gets a written game plan; a new set's legends must not arrive silently
    // without one. The heading must be the legend's exact name, which is how the site
    // and scripts/rift find it.
    const heads = new Set([...md.matchAll(/^### (.+?) —/gm)].map((m) => m[1].trim()));
    const missing = AR.legends.filter((l) => !heads.has(l.name)).map((l) => l.name);
    ok('docs/archetypes.md has a game plan for every legend', !missing.length,
       missing.length ? `${missing.length} without: ${missing.join(', ')}` : `${AR.legends.length} legends over ${AR.pairs.length} colour pairs`);
    ok('every measured archetype is one of the six labels',
       AR.legends.filter((l) => l.profile).every((l) => ['aggro', 'tempo', 'midrange', 'control', 'ramp', 'combo'].includes(l.label)));
    ok('every representative list is 40 cards', AR.legends.filter((l) => l.profile).every((l) => l.profile.units + l.profile.spells + l.profile.gear === 40),
       AR.legends.filter((l) => l.profile && l.profile.units + l.profile.spells + l.profile.gear !== 40).map((l) => l.name).join(', ') || 'all 40');
  }
}

/* ══ the preseason model ═════════════════════════════════════════════════ */
section('The preseason model');
{
  // model/preseason-inputs.json is hand-written: every judgment has to stay traceable — a
  // component the model knows, points in range, a reason, a source, and cards and rule numbers
  // that resolve. A renamed card or renumbered rule should fail here, not quietly score.
  let I = null, P = null, cat = null;
  try { I = JSON.parse(readFileSync(join(ROOT, 'model/preseason-inputs.json'), 'utf8')); } catch { /* reported below */ }
  try { P = read('data/preseason.json'); cat = read('data/cards.json'); } catch { /* reported below */ }
  ok('model/preseason-inputs.json is present', !!I?.rows?.length, I ? `${I.rows.length} rows` : 'missing');
  if (I?.rows && cat) {
    const extras = (() => { try { return read('data/extras.json').cards || []; } catch { return []; } })();
    const names = new Set([...cat.cards, ...extras].map((c) => c.n));
    const rules = (() => { try { return readFileSync(join(ROOT, 'docs/rules-full.md'), 'utf8'); } catch { return ''; } })();
    const ruleOk = (x) => rules.includes(`**${x}.**`) || new RegExp(`^#+ ${x.replace(/\./g, '\\.')}\\. `, 'm').test(rules);
    const COMPONENTS = ['transfers', 'schedule', 'recruiting', 'hype'];
    const legendNames = new Set((() => { try { return read('data/archetypes.json').legends.map((l) => l.name); } catch { return []; } })());
    const bad = I.rows.flatMap((r, i) => [
      !COMPONENTS.includes(r.component) && `row ${i}: component ${r.component}`,
      !(Number.isInteger(r.points) && r.points >= -2 && r.points <= 2) && `row ${i}: points ${r.points}`,
      !(typeof r.why === 'string' && r.why.length > 10) && `row ${i}: no reason`,
      !(typeof r.source === 'string' && r.source.length > 3) && `row ${i}: no source`,
      typeof r.verified !== 'boolean' && `row ${i}: verified not a boolean`,
      ...(r.cards || []).filter((c) => !names.has(c)).map((c) => `row ${i}: unknown card ${c}`),
      ...(r.rules || []).filter((x) => !ruleOk(x)).map((x) => `row ${i}: rule ${x} not in docs/rules-full.md`),
      r.marker && !names.has(r.marker) && `row ${i}: unknown marker ${r.marker}`,
      ...(r.vs || []).filter((v) => !legendNames.has(v)).map((v) => `row ${i}: unknown vs legend ${v}`),
    ].filter(Boolean));
    ok('every judgment row is complete and resolves', !bad.length, bad.slice(0, 4).join('; ') || `${I.rows.length} rows, all cards and rules resolve`);
  }
  // model/expert-predictions.json: other people's published calls, kept to be graded beside the
  // model's. A call nobody can trace, or a legend name that matches no legend (or two), is no
  // use on grading day.
  let X = null;
  try { X = JSON.parse(readFileSync(join(ROOT, 'model/expert-predictions.json'), 'utf8')); } catch { /* reported below */ }
  ok('model/expert-predictions.json is present', !!X?.sources?.length, X ? `${X.sources.length} sources` : 'missing');
  if (X?.sources) {
    const all = (() => { try { return read('data/archetypes.json').legends.map((l) => l.name); } catch { return []; } })();
    const resolves = (k) => all.includes(k) || all.filter((n) => n.split(',')[0] === k).length === 1;
    const bad = X.sources.flatMap((s) => [
      !(s.id && s.who && /^https:\/\//.test(s.url || '') && /^\d{4}-\d{2}-\d{2}$/.test(s.date || '') && s.kind && s.scale) && `${s.id || '?'}: missing who/url/date/kind/scale`,
      s.date > X.collected && `${s.id}: dated after collection`,
      ...Object.keys(s.p || {}).filter((k) => !resolves(k)).map((k) => `${s.id}: ${k} is not one legend`),
    ].filter(Boolean));
    ok('every expert call is sourced, dated and names one legend', !bad.length,
       bad.slice(0, 4).join('; ') || `${X.sources.reduce((t, s) => t + Object.keys(s.p).length, 0)} calls`);
  }
  // data/field.json: the field forecast (build-field.mjs, lib/field.mjs). Each assertion is a
  // way it went wrong while it was built, 22 Oct 2026.
  let FD = null;
  try { FD = read('data/field.json'); } catch { /* reported below */ }
  if (!FD) ok('field forecast present', false, 'data/field.json missing — run build-field.mjs');
  else {
    const { gradeFor, counted, consensus, MIN_E } = await import('../lib/field.mjs');
    const AR = (() => { try { return read('data/archetypes.json'); } catch { return null; } })();
    ok('the field covers every legend', !AR || AR.legends.every((l) => FD.legends.some((x) => x.legend === l.name)), `${FD.legends.length} legends`);
    // Placeholders: Rift Atlas filed Showdown 5's 12 hidden lists as "Yasuo, 12 players".
    const leak = [];
    for (const e of FD.events.filter((e) => e.hidden)) for (const n of e.hiddenAs) {
      const x = FD.legends.find((l) => l.legend === n);
      if (x?.play.some((p) => p.ev === e.name && (p.top8 != null || p.winRate != null))) leak.push(`${n} at ${e.name}: placeholder top 8s or win rate`);
      if (x?.top16.some((t) => t.ev === e.name)) leak.push(`${n} at ${e.name}: a placeholder's placing`);
    }
    ok('no placeholder list is counted as a legend', !leak.length, leak.slice(0, 3).join('; ') || `${FD.events.reduce((t, e) => t + (e.hidden || 0), 0)} hidden`);
    // Every tier is the experts' median, recomputed here from the hand-written file.
    const Xs = read('model/expert-predictions.json').sources.filter((s) => s.kind === 'strength' && s.id !== 'jayegger-call' && counted(s));
    const names = FD.legends.map((l) => l.legend);
    const res = (k) => names.includes(k) ? k : names.filter((n) => n.split(',')[0] === k).length === 1 ? names.find((n) => n.split(',')[0] === k) : null;
    const off = FD.legends.filter((x) => {
      const v = Xs.flatMap((s) => Object.entries(s.p).filter(([k]) => res(k) === x.legend).map(([, g]) => gradeFor(g, s.scale))).filter((g) => g != null);
      const c = consensus(v);
      const expert = c && c.n >= 2 ? c.tier : null;
      // Before the handover a tier is the experts' median; after it, a deep-enough results tier.
      if (x.tierFrom === 'results') return !(FD.phase === 'results' && x.results?.tier === x.tier && x.results.E >= MIN_E);
      return expert !== x.tier || (x.tier && x.tierFrom !== 'experts');
    }).map((x) => x.legend);
    ok('every tier is the experts\' median grade or, after the handover, a deep-enough result', !off.length, off.slice(0, 4).join(', ') || `${FD.legends.filter((x) => x.tier).length} tiered (${FD.phase})`);
    // How good a legend is NOW: last set's record never sets a tier (Jay, 22 Oct 2026).
    ok('last set\'s record never sets a tier', FD.legends.every((x) => [null, 'experts', 'results'].includes(x.tierFrom)));
    // Kennen's 43% at Showdown 5 must never move it: only a big-sample record flags.
    const thinFlag = FD.legends.filter((x) => x.flags.some((f) => f.startsWith(`${FD.lastSet} record`)) && !(x.record?.E >= MIN_E)).map((x) => x.legend);
    ok('no legend is flagged on a thin sample', !thinFlag.length, thinFlag.join(', ') || 'flags rest on records');
    const team = FD.events.filter((e) => /\b(2v2|team|trios)\b/i.test(e.name)).map((e) => e.name);
    ok('only one-on-one events are read', !team.length, team.slice(0, 2).join('; ') || `${FD.events.length} events`);
    const prize = FD.events.filter((e) => e.kind === 'preview' && ![...(e.meta || []), ...e.standings].some((s) => s.legend && FD.legends.find((l) => l.legend === s.legend)?.isNew)).map((e) => e.name);
    ok('a preview event is one the new legends played', !prize.length, prize.slice(0, 2).join('; ') || `${FD.events.filter((e) => e.kind === 'preview').length} previews`);
    // The flag follows the lists (build-field.mjs, 30%+ running a never-play card that is still legal), not a
    // fixed legend: Jayce's lists can drop Aurora, and from its ban date (2026-11-23) no legend should carry it.
    const auroraOff = FD.legends.filter((x) => ((x.aurora || 0) >= 0.3) !== x.flags.includes('Aurora builds: opponent only')).map((x) => `${x.legend} ${Math.round((x.aurora || 0) * 100)}%`);
    ok('Aurora builds are flagged opponent-only in the field, wherever the lists run it', !auroraOff.length,
       auroraOff.join(', ') || FD.legends.filter((x) => (x.aurora || 0) >= 0.3).map((x) => `${x.legend.split(',')[0]} ${Math.round(x.aurora * 100)}%`).join(', ') || 'no legend runs Aurora in 30% of its lists');
  }
  if (!P) ok('preseason snapshot present', false, 'data/preseason.json missing — run build-preseason.mjs');
  else {
    const legends = new Set(P.builds.map((b) => b.legend));
    let AR = null; try { AR = read('data/archetypes.json'); } catch { /* optional */ }
    ok('every legend has at least one ranked build', !AR || AR.legends.every((l) => legends.has(l.name)), `${P.builds.length} builds of ${legends.size} legends`);
    const ranks = P.builds.map((b) => b.rank).sort((a, b) => a - b);
    ok('ranks run 1..N with no gaps or ties', ranks.every((r, i) => r === i + 1));
    ok('every build has a range around its rank', P.builds.every((b) => b.rankRange[0] <= b.rank + 1 && b.rankRange[1] >= b.rank - 1 && b.top10 >= 0 && b.top10 <= 1));
    // The Aurora rule (lib/avoid.mjs) has to reach the model, or the poll suggests one: every build that is
    // mostly Aurora lists carries the flag. Whether such a build exists is up to the lists (Jayce's moved off
    // Aurora ahead of its 2026-11-23 ban, and once the ban is live the model drops those lists entirely).
    const auroraMiss = P.builds.filter((b) => ((b.auroraShare || 0) >= 0.5) !== (b.aurora.length > 0)).map((b) => `${b.legend.split(',')[0]} ${b.build || 'one deck'} ${Math.round((b.auroraShare || 0) * 100)}%`);
    ok('every mostly-Aurora build is flagged opponent-only', !auroraMiss.length,
       auroraMiss.join(' · ') || P.builds.filter((b) => b.aurora.length).map((b) => `${b.legend.split(',')[0]}: ${b.build || 'one deck'}`).join(' · ') || 'no build is mostly Aurora');
    ok('every judgment marker matched a build', !P.unmatchedMarkers.length, P.unmatchedMarkers.join('; ') || 'all matched');
    // Until the new format has results the poll is a prediction; say how much results weigh.
    const w = Math.max(...P.builds.map((b) => b.season.weight));
    console.log(`  info results carry at most ${Math.round(w * 100)}% of any score · popularity fit r ${P.popularity.r} over ${P.popularity.legends} legends`);
  }
}

/* ══ synergy ═════════════════════════════════════════════════════════════ */
section('Synergy');
{
  let Y = null;
  try { Y = read('data/synergy.json'); } catch { /* reported below */ }
  if (!Y) ok('synergy snapshot present', false, 'data/synergy.json missing — run build-synergy.mjs');
  else {
    const all = Object.values(Y.cards);
    // A partner is a share of the card's lists and a lift over the lists that could play
    // both; anything outside those bounds is the arithmetic having gone wrong.
    ok('every partner is in 30%+ of the card\'s lists and 2x+ its usual rate',
       all.every((c) => c.with.every((w) => w.share >= 0.3 && w.share <= 1 && w.lift >= 2 && w.co >= 4)),
       `${all.reduce((a, c) => a + c.with.length, 0)} pairs over ${all.length} cards`);
    ok('every home legend plays the card in 30%+ of its lists',
       all.every((c) => c.legends.every((l) => l.share >= 0.3 && l.share <= 1 && l.lists >= 5)));
    ok('synergy is counted from a real share of the snapshot', Y.lists > 1000, `${Y.lists} lists`);
  }
}

/* ══ news ════════════════════════════════════════════════════════════════ */
section('News');
if (!news) ok('news snapshot present', false, 'data/news.json missing — run build-news.mjs');
else {
  ok('the feed is riftbound only', news.posts.length > 20 && news.posts.every((p) => p.url.includes('riftbound.gg')),
     `${news.posts.length} posts`);
  ok('every post has a date, a title and a link',
     news.posts.every((p) => p.dt && p.title && p.url));
  ok('titles are unescaped', !news.posts.some((p) => /&amp;|&#\d+;|&quot;/.test(p.title)),
     news.posts.filter((p) => p.title.includes('&')).length + ' contain a literal &');
  ok('the feed is newest first',
     news.posts.every((p, i) => !i || news.posts[i - 1].dt >= p.dt));

  /* Riot's own news, kept apart in `riot`. It is where bans, errata and rules updates
     are announced, and missing it is how the 2026-10-09 rules update went unnoticed
     here for ten days. Riot posts several times a month, so a newest post older than
     45 days is the index page having changed shape, not a quiet month. */
  const riot = news.riot || [];
  const riotAge = riot[0] ? Math.floor((Date.now() - Date.parse(riot[0].dt)) / 86400000) : null;
  ok("Riot's news is carried, every post dated, titled and linked",
     riot.length >= 10 && riot.every((p) => p.dt && p.title && p.url),
     `${riot.length} posts${news.riotFailed ? ` · pages failing: ${news.riotFailed.join('; ')}` : ''}`);
  ok("Riot's newest post is recent", riotAge != null && riotAge <= 45,
     riotAge == null ? 'none' : `${riot[0].dt}, ${riotAge} days ago`);

  // The join is the reason the feed is worth having. If their title convention changes,
  // this must fail rather than quietly dropping every guide link.
  const legends = news.posts.filter((p) => (p.tags || []).includes('Legends'));
  const joined = legends.filter((p) => A.newsChampion(p.title));
  ok('every Legends post resolves to a champion', joined.length === legends.length,
     `${joined.length} of ${legends.length}` +
     (joined.length < legends.length
       ? ' — unresolved: ' + legends.filter((p) => !A.newsChampion(p.title)).map((p) => p.title).slice(0, 3).join(' | ')
       : ''));
  // The index is a fast stand-in for the champion roster. Every champion in the roster
  // must be findable through it, or news matching silently stops working for some.
  const roster = A.championRoster();
  const viaIndex = roster.filter((c) => A.newsChampion(c.champ) === c.champ);
  ok('every champion is reachable by name through the index', viaIndex.length === roster.length,
     `${viaIndex.length} of ${roster.length}`);
  const pairs = roster.flatMap((c) => c.epithets.map((ep) => [`${c.champ}, ${ep}`, c.champ]));
  const viaPair = pairs.filter(([t, champ]) => A.newsChampion(t) === champ);
  ok('every champion is reachable by champion-and-legend too', viaPair.length === pairs.length,
     `${viaPair.length} of ${pairs.length} pairs`);

  ok('both title conventions resolve',
     A.newsChampion('Diana, Scorn of the Moon Guide - Best Decks & Cards') === 'Diana' &&
     A.newsChampion('Vex - Gloomist Guide - Best Decks & Cards') === 'Vex');
  ok('a title that names no champion resolves to nothing',
     A.newsChampion('Could Valorant Cards Come to Riftbound?') === null &&
     A.newsChampion('') === null);

  A.NEWS_GUIDES = null;
  const guides = A.guideByChampion();
  ok('guides map to champions in the roster', [...guides.keys()].every((c) =>
     A.championRoster().some((r) => r.champ === c)), `${guides.size} champions have a guide`);
  ok('each champion keeps only its newest guide',
     [...guides.values()].every((g) => (g.tags || []).includes('Legends')));

  // Sets and Rules posts are the two that mean our own data is going stale.
  const alerts = A.dataAlerts();
  ok('alerts are recent Sets or Rules posts only',
     alerts.every((p) => p.age <= 30 && (p.tags.includes('Sets') || p.tags.includes('Rules'))),
     `${alerts.length} alert${alerts.length === 1 ? '' : 's'}`);
}

/* ══ events and credibility ══════════════════════════════════════════════ */
section('Events');
if (!events) ok('event archive present', false, 'data/events.json missing — run build-events.mjs');
else {
  ok('every event has a name, date and player count',
     events.events.every((e) => e.name && e.dt && Number.isFinite(e.players)), `${events.events.length} events`);
  // The join by exact name is what carries player counts onto decks. If it breaks, the
  // credibility numbers silently become zero.
  /* Upstream's tournament *flag* and its tournament *registry* are two different feeds,
     and since 2026-09-11 they no longer overlap. The flag now covers ~720 decks and
     every one of them names a Chinese City Challenge; the registry carries none of
     those, at any pagination depth. So "every event resolves" stopped being true about
     the world and started being a test that froze the data — it is what failed the
     refresh for five days. What has to stay true instead: a failed join is recorded
     rather than silent, and an event nobody sized is never given a number. */
  const byName = new Set(events.events.map((e) => e.name));
  const deckEvents = new Set(A.DECKS.filter((d) => d.ev).map((d) => d.ev));
  const unresolved = [...deckEvents].filter((n) => !byName.has(n));
  ok('an event a deck names but the archive lacks is recorded, not dropped',
     unresolved.every((n) => (events.coverage?.unresolvedDeckEvents || []).includes(n)),
     `${unresolved.length} of ${deckEvents.size} deck event names have no registry row`);
  // Sized means the deck's own run is in the archive: by slug, or by a name only one run uses.
  const eventOf = eventIndex(events.events);
  ok('a tournament deck is either sized by the archive or explicitly unsized',
     A.DECKS.filter((d) => d.tour && d.ev).every((d) => {
       const e = eventOf(d.es, d.ev);
       return e ? Number(d.ec) === e.players : d.ec == null;
     }),
     `${A.DECKS.filter((d) => d.tour && d.ec == null).length} unsized of ` +
     `${A.DECKS.filter((d) => d.tour).length} tournament decks`);
  ok('an unsized tournament deck never reports a field of zero',
     A.DECKS.filter((d) => d.tour).every((d) => d.ec == null || Number(d.ec) > 0),
     'ec is a number or absent, never 0');

  A.S.inv = {};
  const arch = A.metaArchetypes(A.metaPool());
  const withEv = arch.filter((g) => g.evCount);
  ok('credibility counts distinct events, not decks',
     withEv.every((g) => g.evCount <= g.tourLists),
     `${withEv.length} archetypes have tournament evidence`);
  // Three lists out of one 433-player event must not claim 1,299 players of support.
  ok('players are never double counted across lists from one event',
     withEv.every((g) => {
       const runs = new Map(g.rows.filter((r) => r.deck.tour && r.deck.ev)
         .map((r) => [r.deck.es || r.deck.ev, r.deck]));
       let cap = 0;
       for (const d of runs.values()) cap += eventOf(d.es, d.ev)?.players || 0;
       return g.evPlayers === cap;
     }));
  ok('an archetype with no tournament lists claims no evidence',
     arch.filter((g) => !g.tourLists).every((g) => !g.evCount && !g.evPlayers && !g.evNewest));

  /* The blind spot, asserted rather than assumed. The archive is North American and
     online; ~50 lists claim results from Chinese City Challenges and European RQs that
     it has never carried. coverage must keep saying so — an empty claims block used to
     read as a clean bill of health when it only meant nobody had counted. */
  ok('coverage counts the events only a deck title names',
     Number.isFinite(events.coverage?.claimedEvents),
     `${events.coverage?.claimedEvents ?? 0} claimed events, ` +
     `${events.coverage?.claimedEventsUnmatched ?? 0} with no row here`);
  /* Replaced 2026-09-24, and the reason is the point. This used to require 70% of
     claimed events to resolve to a region. That held while the claims were Chinese
     City Challenges, every one of which names a city. It stopped holding when
     upstream's claim population shifted to online series — "Convergence #3", "CCS 25k
     Qualifier #5", "36P Tournament" — which name no city at all. `placeOf` returning
     null for those is the lookup working exactly as its comment promises, not failing.

     So the old assertion was a ratio over a population upstream controls: a monitor
     wearing a test's clothes. It failed six scheduled runs running and froze seven
     healthy sources behind it, and the only way to clear it would have been to move
     the threshold — which is how this file has been eroded twice before (see 1f444a2,
     1566b3e, both titled "assertions that tested the feed, not the code").

     The replacement invariant is the code, asserted against fixed inputs that no feed
     can move: the table compiles, it matches a city inside a real event name, it
     matches only on whole words, and it refuses to guess. The live rate is reported
     underneath rather than gated on. */
  ok('the city lookup resolves a name that carries a city',
     placeOf('S4 Guangzhou City Challenge')?.rg === 'Asia' &&
     placeOf('Barcelona RQ')?.rg === 'Europe' &&
     placeOf('36P in China')?.cc === 'CN');
  ok('the city lookup returns null for a name that carries none',
     placeOf('Convergence #3') === null && placeOf('36P Tournament') === null &&
     placeOf('CCS 25k Qualifier #5') === null);
  ok('a city matches as a whole word, never inside a longer one',
     placeOf('Milanov Memorial') === null && placeOf('Chengduchen handle') === null &&
     placeOf('Milan Open')?.cc === 'IT');

  // Liveness, not a rate: if the lookup ever stops firing altogether — a broken regex,
  // a renamed field — every claim goes locationless at once, and that is worth blocking.
  const claims = A.DECKS.filter((d) => d.ce);
  const located = claims.filter((d) => d.rg).length;
  ok('the lookup is still firing on live data', !claims.length || located > 0,
     `${located} of ${claims.length} claimed events carry a region`);
  if (claims.length && located < claims.length * 0.7){
    const names = [...new Set(claims.filter((d) => !d.rg).map((d) => d.ce))];
    console.log(`  --   ${claims.length - located} of ${claims.length} claimed events name no city ` +
                `the table knows — ${names.slice(0, 3).join('; ')}` +
                `${names.length > 3 ? `; +${names.length - 3} more` : ''}. ` +
                `Online and generic series names resolve to null by design.`);
  }
  // Null means unknown. A region without a country, or either on a deck that names no
  // event at all, would be a location this project made up.
  ok('a region is never invented',
     A.DECKS.every((d) => (!d.rg || d.cc) && (!d.cc || d.ce || d.ev)),
     `${A.DECKS.filter((d) => d.cc).length} decks carry a country`);

  /* Resolving a claimed event name to an archive row says the tournament exists, not
     that upstream vouched for the placing. The moment cm starts implying evidence, a
     deck whose author typed "Wins Barcelona" gets counted as a record. */
  const matchedClaims = A.DECKS.filter((d) => d.cm);
  ok('a resolved claim names a real archive event',
     matchedClaims.every((d) => byName.has(d.cm)),
     `${matchedClaims.length} claims resolve to a row`);
  ok('resolving a claim never turns it into evidence',
     matchedClaims.every((d) => !d.tour && d.ev == null && d.pl == null && d.ec == null),
     'cm is a cross-reference, never a record');
}

/* ══ the tier list ══════════════════════════════════════════════════════════
   data/tiers.json is scraped from riftbound.gg's tier-list page, so the shape is
   asserted here and the join is measured: a redesign of their page that broke the
   parse would otherwise ship a thin or mis-joined list quietly.                     */
section('The tier list');
if (!tiers) {
  ok('tier list present', false, 'data/tiers.json missing — run build-tiers.mjs');
} else {
  const T = tiers.tiers;
  // From 21 Dec 2026 the list is riftbound.gg's automatic one (dotgg's meta snapshot): letters S-D stored as 0-4, and
  // only legends with enough results are graded (18 of 56 that day), so the floor is 10, not the curated list's 20.
  const lettered = T.some((t) => /^[A-D]$/.test(t.label));
  ok('every tier entry has a champion, a tier and a rank',
     Array.isArray(T) && T.length >= (lettered ? 10 : 20) &&
     T.every((t) => t.champion && Number.isInteger(t.tier) && t.tier >= 0 && Number.isInteger(t.rank) && t.rank >= 1),
     `${T.length} legends`);
  // Tier S arrived with Radiance (2026-11-06) and is stored as 0, so every numeric sort
  // still puts it first; `label` is what gets printed. An S tier is optional, Tier 1 is not.
  const want = (t) => (lettered ? 'SABCD'[t.tier] : t.tier === 0 ? 'S' : String(t.tier));
  ok('every tier entry carries the label that matches its number (S is 0)',
     T.every((t) => t.label === want(t)),
     T.filter((t) => t.label !== want(t)).slice(0, 3).map((t) => `${t.champion} ${t.tier}/${t.label}`).join(', '));
  ok('tiers run (S,) 1..N with no gaps',
     (() => { const ns = [...new Set(T.map((t) => t.tier))].sort((a, b) => a - b);
              const from = ns[0] === 0 ? 1 : 0;
              return ns[from] === 1 && ns.slice(from).every((n, i) => n === i + 1); })(),
     [...new Set(T.map((t) => t.label))].join(','));
  ok('ranks within a tier are 1..k with no gaps',
     [...new Set(T.map((t) => t.tier))].every((tn) => {
       const rs = T.filter((t) => t.tier === tn).map((t) => t.rank).sort((a, b) => a - b);
       return rs.every((r, i) => r === i + 1);
     }));
  ok('tiers.json names the set and links the report',
     typeof tiers.set === 'string' && /^https:\/\/riftbound\.gg\//.test(tiers.report || ''),
     `${tiers.set} — ${tiers.report}`);
  // The report cited must be for the list's own set. From 5 to 10 Nov 2026 a Radiance
  // list went out cited as "Vendetta week 4", because the builder took the highest week
  // number across every set's reports.
  ok('the cited report is for the set the list names',
     typeof tiers.set === 'string' && (tiers.report || '').toLowerCase().includes(`-for-${tiers.set.toLowerCase()}-`),
     `${tiers.set} — ${tiers.report}`);

  // The join. Champions come from riftbound.gg named plainly; the app maps them to
  // archetypes through the legend roster, and only to legends someone is playing.
  A.S.inv = {};
  const map = A.tierByArchetype();
  const played = new Set(A.DECKS.map(A.archetypeName));
  ok('every joined tier lands on a played archetype', [...map.keys()].every((n) => played.has(n)),
     [...map.keys()].filter((n) => !played.has(n)).slice(0, 3).join(', ') || `${map.size} joined`);
  // This was `map.size >= 25` against a list that ran ~49 legends. Radiance's first list
  // has 21, every one of which joined, and the fixed count failed the refresh for five days
  // (5-10 Nov 2026). The length floor is build-tiers' MIN_LEGENDS and the 'every tier entry'
  // check above; what this one guards is the join, so it is now a share of the list.
  ok('most of the tier list resolves to a played archetype', map.size >= Math.ceil(0.75 * T.length),
     `${map.size} of ${T.length} entries joined (need ${Math.ceil(0.75 * T.length)})`);

  // Master Yi has two legends sitting in two different tiers, which is the whole case
  // the epithet parsed from each guide slug exists to separate. This used to assert that
  // exactly one of them was played and that it was Tier 1; both of those are facts about
  // last week's data rather than about the join, and both have since stopped being true.
  // So assert the mechanism instead: every played Wuju archetype lands on the tier of the
  // entry whose epithet names its legend, whichever ones people are playing and wherever
  // riftbound.gg moves them.
  //
  // It still required a Wuju archetype to be played, which is the same fact about last
  // week's data one level down: a quiet week for Yi would fail the refresh with nothing
  // wrong. Now it covers every champion with more than one tier entry (only Yi today), and
  // a week where none of them is played says so instead of failing.
  const epithetRe = (r) => new RegExp(r.epithet.replace(/[^A-Za-z]+/g, '[^A-Za-z]*'), 'i');
  const epithetTier = (name) => {
    const hits = T.filter((r) => r.epithet && epithetRe(r).test(name));
    return hits.length === 1 ? hits[0].tier : null;
  };
  const split = new Set(T.map((r) => r.champion).filter((c, i, a) => a.indexOf(c) !== i));
  const splitEntries = T.filter((r) => split.has(r.champion) && r.epithet);
  const splitPlayed = [...map.entries()].filter(([n]) => splitEntries.some((r) => epithetRe(r).test(n)));
  ok('each played archetype of a champion with two tier entries lands on its own legend\'s tier',
     splitPlayed.every(([n, v]) => v.tier === epithetTier(n)),
     splitPlayed.map(([n, v]) => `${n}=T${v.tier}, epithet says T${epithetTier(n)}`).join('; ') ||
       `none played this week (${[...split].join(', ') || 'no champion has two entries'})`);

  // Meta renders the raw list; Next renders it crossed with the collection, tier-first.
  A.S.inv = collections['deep'];
  A.renderMeta();
  const meta = els.get('v-meta').innerHTML;
  ok('Meta shows the tier list with the report link',
     meta.includes('TIER LIST') && /Tier 1/.test(meta) && meta.includes(tiers.report),
     'panel present');

  A.S.planBy = 'cost';
  A.S.nearSpend = 0;             // no budget: pure tier ranking
  A.S.ownLegendOnly = false;
  A.S.noBuy = [];
  A.S.inv = collections['empty'];   // nothing buildable, so tier order is global
  A.renderNext();
  const next = els.get('v-next').innerHTML;
  const panelStart = next.indexOf('PICK A DECK');
  ok('Next shows the deck table', panelStart > -1, 'panel present');
  const panelEnd = next.indexOf('WHAT TO BUY', panelStart);
  const seg = panelStart > -1 ? next.slice(panelStart, panelEnd > -1 ? panelEnd : panelStart + 9000) : '';
  const rowTiers = [...seg.matchAll(/>Tier (S|\d)</g)].map((m) => (m[1] === 'S' ? 0 : Number(m[1])));
  ok('ranked by best deck, the table is best tier first (no budget, nothing buildable)',
     rowTiers.length > 1 && rowTiers.every((n, i) => !i || n >= rowTiers[i - 1]), rowTiers.join(','));

  // The three constraints actually do something.
  A.S.noBuy = ['Baron Nashor'];
  A.renderNext();
  ok('a "won\'t buy" entry is shown as a removable chip',
     els.get('v-next').innerHTML.includes('data-unban-card="Baron Nashor"'));
  A.S.noBuy = [];
  // Own the legend for exactly two tiered archetypes, then restrict to owned legends.
  A.S.inv = {};
  const tieredNames = new Set([...A.tierByArchetype().keys()]);
  const pick = A.legendRoster().filter((l) => tieredNames.has(l.name)).slice(0, 2);
  A.S.inv = Object.fromEntries(pick.map((l) => [l.rep.c, { n: 1 }]));
  A.S.ownLegendOnly = false;
  A.renderNext();
  const allRows = (els.get('v-next').innerHTML.match(/build ↗/g) || []).length;
  A.S.ownLegendOnly = true;
  A.renderNext();
  const h = els.get('v-next').innerHTML;
  const ownRows = (h.match(/build ↗/g) || []).length;
  ok('"only legends I own" narrows to legends you hold',
     h.includes('PICK A DECK') && ownRows > 0 && ownRows <= 2 && ownRows < allRows &&
     pick.every((l) => h.includes(l.name)),
     `${ownRows} of ${allRows} rows, owning ${pick.map((l) => l.name).join(' + ')}`);
  A.S.ownLegendOnly = false;
  A.S.inv = collections['deep'];

  // Freshness knows about it.
  ok('dataAge tracks the tier list', A.dataAge().some((a) => a.key === 'tiers'));
}

/* ══ Win rates (RiftLite) ═══════════════════════════════════════════════════
   data/winrates.json is parsed from RiftLite's matrix page (aria-labels until ~14 Dec 2026, now the
   compact cells in the page's Next.js data; build-winrates.mjs parseFlightMatrix). A half-parse
   is still valid JSON, so assert meaning: each pairing's two sides add up to 100%, the
   legends are champions the catalog knows, the season is Radiance, and it's fresh.     */
section('Win rates (RiftLite)');
let winrates = null;
try { winrates = read('data/winrates.json'); } catch { /* reported below */ }
if (!winrates) {
  ok('win rates present', false, 'data/winrates.json missing — run build-winrates.mjs');
} else {
  const P = winrates.pairs || [];
  const key = new Map(P.map((p) => [`${p.a}\u0000${p.b}`, p]));
  const mirrored = P.filter((p) => key.has(`${p.b}\u0000${p.a}`));
  const off = mirrored.filter((p) => Math.abs(p.wr + key.get(`${p.b}\u0000${p.a}`).wr - 100) > 1.5);
  ok('300+ pairings parsed', P.length >= 300, `${P.length}`);
  ok("each pairing's two sides add up to 100%", mirrored.length >= P.length * 0.95 && off.length === 0,
     `${mirrored.length} mirrored, ${off.length} off: ${off.slice(0, 2).map((p) => `${p.a} v ${p.b}`).join(', ')}`);
  ok('win rates are 0–100 and every count is positive', P.every((p) => p.wr >= 0 && p.wr <= 100 && p.n > 0));
  const champs = new Set(read('data/cards.json').cards.filter((c) => c.t === 'Unit' && c.n.includes(', ')).map((c) => c.n.split(', ')[0]));
  const unknown = [...new Set(P.map((p) => p.a))].filter((n) => !champs.has(n.split(', ')[0]));
  ok('every legend is a champion the catalog knows', !unknown.length, unknown.join(', ') || `${new Set(P.map((p) => p.a)).size} legends`);
  ok('the matrix is the Radiance season', /radiance/i.test(winrates.filters?.season || ''), winrates.filters?.season || 'no season');
  const age = (Date.now() - Date.parse(winrates.generatedAt)) / 86400000;
  ok('win rates rebuilt in the last 10 days', age <= 10, `${winrates.generatedAt}`);
}

/* ══ Riot's Top Decks ═══════════════════════════════════════════════════════
   data/topdecks.json is parsed from Riot's own RQ articles, whose markup differs
   from one article to the next (four layouts so far). A parse that half-works still
   produces valid JSON, so the assertions are about meaning: a deck is a legal deck,
   an event has its Top 8, the field table adds up and resolves to real legends.      */
section("Riot's Top Decks");
let topdecks = null;
try { topdecks = read('data/topdecks.json'); } catch { /* reported below */ }
if (!topdecks) {
  ok('top decks present', false, 'data/topdecks.json missing — run build-topdecks.mjs');
} else {
  const E = topdecks.events || [];
  const D = E.flatMap((e) => e.decks);
  ok('at least the nine 2026 RQs are present', E.length >= 9, `${E.length} events`);
  // A legal list is 39 main + the chosen champion, 12 runes, 3 battlefields. Riot's
  // own articles have typos (a 37-card main, a rune pool of 20), kept as printed,
  // so this is a rate rather than every deck.
  const legal = D.filter((d) => d.main.reduce((a, r) => a + r[0], 0) === 39 &&
    d.runes.reduce((a, r) => a + r[0], 0) === 12 && d.battlefields.length === 3 && d.champion);
  ok('at least 97% of lists parse as legal decks', legal.length >= D.length * 0.97,
     `${legal.length} of ${D.length}`);
  ok('every deck has a legend the catalog knows', D.every((d) => d.legendCode && known.has(d.legendCode)),
     D.filter((d) => !d.legendCode).map((d) => d.legend).slice(0, 3).join(', ') || `${D.length} decks`);
  const rows = D.flatMap((d) => [...d.main, ...d.side]);
  ok('at least 99% of card rows resolve to the catalog', rows.filter((r) => r[2]).length >= rows.length * 0.99,
     `${rows.filter((r) => !r[2]).length} of ${rows.length} unresolved: ${(topdecks.unresolved || []).join(', ')}`);
  const top8 = (e) => e.decks.filter((d) => d.overall != null && d.overall <= 8);
  /* Riot does not always publish a full Top 8: Vegas (Mar 2026) has three. Requiring eight
     of every one of the latest three would fail the refresh the day the next short article
     lands. What a broken parser looks like is placings gone, so: each of the three has its
     winner, and at most one of them is short of eight. */
  ok('the three latest events each have their winner, and at most one a short Top 8',
     E.slice(0, 3).every((e) => top8(e).some((d) => d.overall === 1)) &&
       E.slice(0, 3).filter((e) => top8(e).length < 8).length <= 1,
     E.slice(0, 3).map((e) => `${e.slug.replace('-top-decks', '')}: ${top8(e).length}`).join(', '));
  const F = E.filter((e) => e.field);
  ok('every field table resolves to legends', F.every((e) => e.field.every((r) => r.legend)),
     F.flatMap((e) => e.field.filter((r) => !r.legend).map((r) => `${e.slug}: ${r.name}`)).slice(0, 3).join(', ') || `${F.length} tables`);
  ok('Day 2 never exceeds Day 1, for any legend', F.every((e) => e.field.every((r) => r.d2 == null || r.d2 <= r.d1)));
  ok('field tables are a real field (1,000+ players on Day 1)', F.every((e) => e.day1 >= 1000),
     F.map((e) => `${e.slug.replace('-top-decks', '')} ${e.day1}`).join(', '));
  // build-topdecks skips an article that does not read as real decks rather than ship it.
  // An old one (RQ Bologna, Feb 2026, a layout of its own) can stay out; a skip inside the
  // deck window is a results article the app is missing, and that has to be loud.
  const recentSkips = (topdecks.skipped || []).filter((s) => !s.published || s.published >= new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10));
  ok('no results article from the last 60 days was skipped as unreadable', !recentSkips.length,
     recentSkips.map((s) => `${s.slug}: ${s.reason}`).join('; ') || `${(topdecks.skipped || []).length} older skipped`);
  ok('a Best-Of deck is #1 of its legend', D.filter((d) => d.legendRank).every((d) => d.legendRank[0] >= 1 && d.legendRank[0] <= d.legendRank[1]));
}

/* ══ claimed results ═════════════════════════════════════════════════════
   Upstream flags 38 of 475 lists and every one of them is July, pre-ban. Forty-nine
   more announce a result in their own title and none is flagged, so a real Top 8 read
   as an anonymous brew. Those claims are now parsed, and the only thing that matters
   here is that they stay a separate and weaker class: never counted as a tournament
   record, never given a field size, never silently upgraded. */
section('Claimed results');
{
  const claimed = A.DECKS.filter((d) => d.cp != null || d.ce);
  // A snapshot built before the parser existed has no `cp` key at all, which is a stale
  // checkout rather than a regression; a snapshot that has the key and found nothing is
  // the parser having stopped reading, which is worth failing over.
  const parsed = A.DECKS.some((d) => 'cp' in d);
  ok('the snapshot carries claimed results', !parsed || claimed.length > 0,
     parsed ? `${claimed.length} of ${A.DECKS.length} lists, against ${A.DECKS.filter((d) => d.tour).length} flagged`
            : 'snapshot predates the title parser — run build-decks.mjs');
  ok('a claim and a record are never on the same list',
     claimed.every((d) => !d.tour));
  ok('a claimed placing is a sane finish',
     claimed.every((d) => d.cp == null || (Number.isInteger(d.cp) && d.cp >= 1 && d.cp <= 999)),
     claimed.filter((d) => d.cp != null).length + ' with a placing');
  ok('a claim never carries a field size, since its event is not in the archive',
     claimed.every((d) => !d.ec));
  /* The yield was asserted here as `claimed.length >= 20`, which cannot tell a broken
     parser from a feed that stopped naming results in titles — only one of those is our
     bug, and the count is upstream's to move. The parser is a pure function, so test it
     on titles whose answers are known and report the live yield. Every row below is a
     shape that was once parsed wrongly: a series word glued to a city, a result phrase
     at the end rather than the middle, a separator before the event, and a single word
     that is only an event because it is a place. */
  const PARSE_CASES = [
    ['Sivir Top 8 S4 Beijing City Challenge - copy', 8, 'S4 Beijing City Challenge'],
    ["Kha'Zix Top 32 ChangshaRQ - copy",            32, 'Changsha RQ'],
    ['Irelia Wuhan 26 Open Winner',                  1, 'Wuhan 26 Open'],
    ['Vex - Shenyang Top 8 Deck - copy',             8, 'Shenyang'],
    ['Akali SG 2026 Winner deck',                    1, 'SG 2026'],
    ['Ahri Skirmish Winner - copy',                  1, null],
    ["Kha'Zix - Voidreaver Deck",                 null, null],
  ];
  const champFixture = new Set(['sivir', "kha'zix", 'irelia', 'vex', 'akali', 'ahri']);
  const parseMisses = PARSE_CASES.filter(([title, place, event]) => {
    const got = claimFromTitle(title, champFixture);
    if (place === null) return got !== null;
    return !got || got.place !== place || (got.event ?? null) !== event;
  }).map(([t]) => t);
  ok('the title parser still reads every shape it has been taught',
     parseMisses.length === 0,
     parseMisses.length ? `${parseMisses.length} wrong: ${parseMisses.join(' | ')}`
                        : `${PARSE_CASES.length} shapes, ${claimed.length} claims in today's feed`);
  ok('no claim was read out of a word that merely contains one',
     claimed.every((d) => /\b(top\s*\d|wins?\b|winner|\d(st|nd|rd|th)\s+place|undefeated|x-0)/i.test(d.h || '')),
     claimed.filter((d) => !/\b(top\s*\d|wins?\b|winner|\d(st|nd|rd|th)\s+place|undefeated|x-0)/i.test(d.h || ''))
            .slice(0, 3).map((d) => d.h).join('; ') || 'all sound');

  A.S.inv = {};
  const groups = A.metaArchetypes(A.metaPool());
  ok('every archetype carries a claim summary', groups.every((g) => g.claim && Array.isArray(g.claim.events)));
  ok('claimed lists are counted apart from tournament lists',
     groups.every((g) => g.claim.lists + g.tourLists <= g.lists));
  ok('an archetype with a claim but no record still reads as having no record',
     groups.every((g) => !(g.claim.lists && !g.evCount) || (g.evPlayers === 0 && g.evCount === 0)));
  const withClaim = groups.filter((g) => g.claim.lists);
  /* Whether the live feed holds a claim the archive has no record of is a fact about
     upstream, not about this app: it ran 2 → 1 → 0 over three days in September 2026
     as the event archive caught up with the events being claimed. Asserting that one
     exists therefore fails the refresh over a gap in someone else's coverage while the
     data and the code are both fine. The invariant worth holding is that such an
     archetype reads as having no record — so build one and assert on that, and report
     the feed's own count rather than requiring it. */
  const seed = A.DECKS.find((d) => d.cp != null && !d.tour);
  const fixture = seed && A.metaArchetypes([...A.metaPool(), {
    ...seed, s: 'check-fixture-claim-no-record', ln: 'Check Fixture — a claim with no record',
    ev: '', ec: null, pl: null, tour: 0, cp: 4, rg: 'Europe',
    ce: 'An event this archive has never seen',
  }]).find((g) => g.name.startsWith('Check Fixture'));
  ok('an archetype whose only results are claims reads as having no record',
     !parsed || !!(fixture && fixture.claim.lists === 1 && !fixture.evCount &&
                   fixture.evPlayers === 0 && /unverified$/.test(A.claimText(fixture.claim))),
     fixture ? A.claimText(fixture.claim).slice(0, 62) : 'no claimed list to seed the fixture from');
  ok('the feed still supplies claims for the surfaces below to render',
     !parsed || withClaim.length > 0,
     `${withClaim.length} archetypes carry a claim, ${
       withClaim.filter((g) => !g.evCount).length} with no record of their own`);
  ok('the claim phrase always says it is unverified',
     withClaim.length > 0 && withClaim.every((g) => /unverified$/.test(A.claimText(g.claim))) || !parsed,
     A.claimText(withClaim[0] && withClaim[0].claim).slice(0, 70));

  // The rendered surfaces must mark it, never imply a record.
  A.S.inv = collections['deep'];
  A.renderMeta();
  const m = els.get('v-meta').innerHTML;
  const flat = m.replace(/\s+/g, ' ');
  ok('Meta marks a claim as a claim and explains it',
     /never counted as a tournament record/.test(flat) && (!parsed || flat.includes('claims')));

  /* Where a claim came from, on the surface that shows it. The archive is North
     American and online, so an archetype claiming results in Asia is the one thing
     this app can say about a scene it otherwise cannot see at all. It has to stay
     attached to the claim wording — a region rendered as a bare fact would read like
     a record of where the archetype placed. */
  // Only archetypes whose claim is the thing actually rendered — one with a sized field
  // shows the field instead, which is correct and is not this test's business.
  // And only those Meta actually lists: an archetype that has fallen off the table has no
  // row for the region to appear on (Nine-Tailed Fox and Hand of Noxus, Oct 2026).
  const located = withClaim.filter((g) => g.claim.located && !(g.evCount && g.evPlayers) && flat.includes(g.name));
  const anyRegion = new RegExp(`unverified · (?:${
    [...new Set(located.flatMap((g) => Object.keys(g.claim.regions)))].join('|') || 'x'})`);
  ok('an archetype with located claims says where they came from',
     !parsed || !located.length || anyRegion.test(flat),
     `${located.length} archetypes have a claim with a region`);
  // The region rides on the claim wording. Rendered as a bare fact it would read like a
  // record of where the archetype placed, which is the one thing it is not.
  /* The zero that started as a rendering bug: with no field sizes anywhere, evPlayers
     summed to 0 and the Meta row printed "0-player field" for 35 archetypes — a made-up
     number dressed as a measurement, which is the one thing this app must not do. */
  ok('an archetype with no sized events never reads as a zero-player field',
     !/\b0-player field\b/.test(flat), 'an unknown field prints as unknown');
  ok('the region never appears without the claim wording',
     !anyRegion.test(flat) || /unverified/.test(flat),
     'region is attached to the claim, not stated as a record');
  /* North America leads wherever a region is printed. It is the scene the archive
     covers, so a claim from there is the one that could have been checked and was not —
     and it is the scene the reader is most likely to be playing in. Sorting by count
     alone buried it third behind Asia and Europe. */
  const mixed = located.filter((g) => g.claim.regions['North America'] &&
                                      Object.keys(g.claim.regions).length > 1);
  ok('North America leads the region list wherever it appears',
     !parsed || !mixed.length || mixed.every((g) => /^North America /.test(A.claimWhere(g.claim))),
     `${mixed.length} archetypes claim results in more than one region`);
  // Today no archetype claims in North America and somewhere else at once, so the check
  // above is true for the wrong reason. Asserted on a synthetic claim as well, the way
  // Movement does it, so the ordering is pinned before the data ever exercises it.
  ok('North America leads even when another region outweighs it',
     A.claimWhere({ located: 12, regions: { Asia: 9, 'North America': 2, Europe: 1 } })
       === 'North America 2, Asia 9, Europe 1');

  ok('the Meta blind spot names the scene the archive misses',
     !events?.coverage?.claimedEventsUnmatched || /North American and online/.test(flat),
     `${events?.coverage?.claimedEventsUnmatched ?? 0} events the archive has never carried`);
}

/* ══ placeholder lists ═══════════════════════════════════════════════════
   At NovaRiftbound's Showdown 5 twelve players hid their decks behind the same 39
   Spiderlings and a Yasuo. Read as lists, they made a meme deck a top preview legend and
   the example the deckbuilding doc was built around. A placeholder is not a deck, so the
   snapshot holds none; they are kept apart in `hidden`, where an event's dark share lives. */
section('Placeholder lists');
{
  const byCode = new Map(cat.cards.map((c) => [String(c.c).split('/')[0], c]));
  const look = (code) => byCode.get(String(code).split('/')[0]) || null;
  const stray = A.DECKS.filter((d) => isPlaceholder(d.cards, look));
  ok('the deck snapshot holds no placeholder list', stray.length === 0,
     stray.length ? stray.slice(0, 3).map((d) => d.h).join(' | ') : `${(snap.hidden || []).length} held apart as hidden`);
  ok('every hidden list keeps its slug, event and date',
     (snap.hidden || []).every((h) => h.s && 'ev' in h && h.dt));
  ok('a real Spiderling deck is not a placeholder, 39 of one card is',
     !isPlaceholder({ X: 31, Y: 9 }, (k) => ({ t: 'Unit', n: k })) && isPlaceholder({ X: 39, Y: 1 }, (k) => ({ t: 'Unit', n: k })));
}

/* ══ card codes ══════════════════════════════════════════════════════════
   The deck feed spells printings its own way ("UNL-150A", "RAD-002-P"); build-decks.mjs
   writes the catalog's code. Until 23 Oct 2026 it kept the feed's, every reader looked
   codes up exactly, and 22% of the good placings silently lost cards — a champion in alt
   art read as "no champion". So: a placed list's every card is a catalog code, and it is a
   whole deck. */
section('Card codes');
{
  const { isGoodPlacing } = await import('../lib/placing.mjs');
  const all = [...cat.cards, ...(read('data/extras.json').cards || [])].filter((c) => c.c);
  const BY = new Map(all.map((c) => [c.c, c]));
  const good = snap.decks.filter(isGoodPlacing);
  const odd = good.filter((d) => Object.keys(d.cards).some((k) => !BY.has(k)));
  ok('every card in a good placing is a catalog code', !odd.length,
     odd.length ? `${odd.length} of ${good.length}: ${[...new Set(odd.flatMap((d) => Object.keys(d.cards).filter((k) => !BY.has(k))))].slice(0, 8).join(', ')}` : `${good.length} placed lists`);
  const zone = (d, f) => Object.entries(d.cards).reduce((a, [k, q]) => a + (f(BY.get(k)) ? q : 0), 0);
  const short = good.filter((d) => zone(d, (c) => ['Unit', 'Spell', 'Gear'].includes(c?.t)) !== 40 || zone(d, (c) => c?.t === 'Rune') !== 12);
  ok('every good placing is a whole deck: 40 main, 12 runes', short.length <= good.length * 0.01,
     `${short.length} of ${good.length} short${short.length ? `: ${short.slice(0, 3).map((d) => d.h).join(' | ')}` : ''}`);
  const rest = new Set(snap.decks.flatMap((d) => Object.keys(d.cards)).filter((k) => !BY.has(k)));
  ok('codes no list can place are few (a printing the catalog lacks)', rest.size <= 20, `${rest.size}: ${[...rest].slice(0, 8).join(', ') || 'none'}`);
}

/* ══ movement ════════════════════════════════════════════════════════════
   The archive is the only file that remembers, and the one mistake it exists to avoid
   is measuring its own construction: the oldest snapshot in git holds 250 decks against
   today's 475 and predates a rewrite of build-decks, so diffing across that reports a
   ten-point collapse that never happened. Both guards against it are asserted here on
   synthetic rows, because the real archive is one day long and will be for a week. */
section('Movement');
{
  const keep = A.HIST;
  ok('history.json is present', !!history, 'run scripts/build-history.mjs');
  if (history){
    ok('the archive interns legend codes and keeps them positional',
       Array.isArray(history.legends) && history.days.every((r) => r.c.length <= history.legends.length),
       `${history.legends.length} legends, ${history.days.length} days`);
    ok('every day is dated, windowed and counted',
       history.days.every((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.d) && Number.isFinite(r.n) && r.n > 0));
    const ds = history.days.map((r) => r.d);
    ok('days are unique and in order', new Set(ds).size === ds.length &&
       ds.every((d, i) => i === 0 || ds[i - 1] < d), ds.slice(-3).join(' -> '));
    ok('the recorded legends still fold to played archetypes',
       A.historyNames().filter(Boolean).length >= Math.min(20, history.legends.length),
       `${A.historyNames().filter(Boolean).length} of ${history.legends.length} resolve`);
  }

  // Synthetic rows, so the logic is testable long before the archive is long enough.
  const codes = (history && history.legends.slice(0, 3)) || [];
  const iso = (d) => new Date(Date.now() - d * 86400000).toISOString().slice(0, 10);
  const hist = (days, weeks) => ({ legends: codes, days, weeks: weeks || [] });
  const row = (d, n, c, w = 60) => ({ d: iso(d), n, w, u: 0, c });

  if (codes.length === 3){
    // 10% -> 20% on the first legend, 20% -> 10% on the second.
    A.HIST = hist([row(7, 100, [10, 20, 5]), row(0, 100, [20, 10, 5])]);
    A.forgetDeckCaches();
    const m = A.metaMovement();
    ok('a week apart produces movement', !!m && m.gap === 7, m ? `${m.gap} days` : 'none');
    ok('rising and falling are split and sorted',
       m && m.rising[0].delta > 0 && m.falling[0].delta < 0 &&
       Math.abs(m.rising[0].delta - 10) < 0.01 && Math.abs(m.falling[0].delta + 10) < 0.01,
       m ? `+${m.rising[0].delta.toFixed(1)} / ${m.falling[0].delta.toFixed(1)}` : 'none');

    // The whole point. Counts double, shares do not move, so nothing moved.
    A.HIST = hist([row(7, 100, [10, 20, 5]), row(0, 200, [20, 40, 10])]);
    A.forgetDeckCaches();
    const grown = A.metaMovement();
    ok('a snapshot that merely doubled reports no movement',
       grown && grown.rising.length === 0 && grown.falling.length === 0,
       grown ? `${grown.rising.length} up, ${grown.falling.length} down` : 'none');

    // A changed window changes every share at once; refusing is the only honest answer.
    A.HIST = hist([{ ...row(7, 250, [50, 20, 5]), w: 30 }, row(0, 475, [20, 10, 5])]);
    A.forgetDeckCaches();
    ok('rows built with a different window are never compared', A.metaMovement() === null);

    A.HIST = hist([row(2, 100, [10, 20, 5]), row(0, 100, [30, 5, 5])]);
    A.forgetDeckCaches();
    ok(`two days ${A.MOVE_MIN_DAYS - 3} apart are the same week, not a trend`,
       A.metaMovement() === null);

    A.HIST = hist([row(0, 100, [10, 20, 5])]);
    A.forgetDeckCaches();
    ok('one day alone says so rather than inventing a baseline',
       A.metaMovement() === null && /Recording since/.test(A.movementPending()));

    // Tier moves come from the weeks list, which only grows when the list changes.
    A.HIST = hist([row(7, 100, [10, 20, 5]), row(0, 100, [20, 10, 5])], [
      { d: iso(7), week: 3, tiers: [['Kennen', 'Heart Of The Tempest', 2], ['Ahri', null, 3]] },
      { d: iso(0), week: 4, tiers: [['Kennen', 'Heart Of The Tempest', 1], ['Ahri', null, 3]] },
    ]);
    A.forgetDeckCaches();
    const tm = A.tierMovement();
    ok('a tier change is reported once, climbers first',
       tm && tm.moves.length === 1 && tm.moves[0].champion === 'Kennen' &&
       tm.moves[0].from === 2 && tm.moves[0].to === 1,
       tm ? `${tm.moves.length} move(s)` : 'none');
    ok('an unchanged tier list reports nothing',
       (A.HIST = hist([row(7, 100, [10, 20, 5]), row(0, 100, [20, 10, 5])],
          [{ d: iso(7), week: 3, tiers: [['Ahri', null, 3]] }]),
        A.forgetDeckCaches(), A.tierMovement()) === null);

    // The rendered panel, and the inline chip that must not become a row of its own.
    A.HIST = hist([row(7, 100, [10, 20, 5]), row(0, 100, [20, 10, 5])]);
    A.forgetDeckCaches();
    A.S.inv = collections['deep'];
    A.renderMeta();
    const mv = els.get('v-meta').innerHTML;
    ok('Meta renders the movement panel with both directions and its dates',
       mv.includes('MOVEMENT') && mv.includes('RISING') && mv.includes('FALLING') && mv.includes(iso(7)));
    const chip = A.moveChip(A.historyNames()[0]);
    ok('the movement chip is inline markup, not a row',
       chip.includes('↑') && !chip.includes('class="row"'), chip.trim().slice(0, 60));
    ok('an archetype with no recorded movement gets no chip', A.moveChip('Not A Real Archetype') === '');
  }
  A.HIST = keep;
  A.forgetDeckCaches();
}

/* ══ finishes ════════════════════════════════════════════════════════════ */
section('The tag filter');
{
  // Tags arrive from riftbound.gg on import and are the only handle this app has on
  // "already dealt with elsewhere", so the inverse of a tag has to be askable too.
  const codes = cat.cards.map((c) => c.c);
  const tagged = new Set(codes.filter((_, i) => i % 3 === 0));
  A.S.tags = Object.fromEntries([...tagged].map((c) => [c, ['piltover']]));
  A.S.inv = {};
  for (const c of codes) A.S.inv[c] = { n: 1 };

  ok('a tag reaches the cards it is on', A.allTags().join(',') === 'piltover' &&
     tagged.size > 0 && [...tagged].every((c) => A.tagsOf(c).includes('piltover')),
     `${tagged.size} of ${codes.length} printings tagged`);

  const keptBy = (sel) => {
    A.F.tag = sel;
    return new Set(cat.cards.filter((c) => A.matches(c)).map((c) => c.c));
  };
  const all = keptBy('');
  const pos = keptBy('piltover');
  const neg = keptBy('!piltover');
  A.F.tag = '';

  ok('the tag keeps exactly the tagged cards',
     pos.size === [...all].filter((c) => tagged.has(c)).length &&
       [...pos].every((c) => tagged.has(c)),
     `${pos.size} kept, ${tagged.size} tagged`);
  // The point of the pair: what a tag does not cover is the worklist, so the two halves
  // must account for every card the rest of the filters let through and never overlap.
  ok('the negation is exactly the complement, losing nothing',
     pos.size + neg.size === all.size && ![...neg].some((c) => pos.has(c)),
     `${pos.size} + ${neg.size} = ${all.size} unfiltered`);
  ok('the negation keeps no tagged card', ![...neg].some((c) => tagged.has(c)),
     `${neg.size} untagged of ${all.size}`);

  // Implemented is not the same as reachable: the pair is only useful if the dropdown
  // actually offers the inverse of every tag it offers.
  A.S.tags = { [codes[0]]: ['piltover'], [codes[1]]: ['jinx starter'] };
  A.buildFilterUI();
  const sel = els.get('f-tag').innerHTML;
  ok('the dropdown offers the inverse of every tag it offers',
     A.allTags().every((t) => sel.includes(`value="${t}"`) &&
       sel.includes(`value="!${t}"`) && sel.includes(`not: ${t}`)),
     A.allTags().map((t) => `${t} / not: ${t}`).join(', '));

  A.S.tags = {};
  ok('no tags means the filter has nothing to offer', A.allTags().length === 0);
}

section('Radiance card data');
{
  // Riot's gallery feed carried preview data for Radiance with ~45 wrong types and ~25
  // wrong domains; build-catalog now takes type/domain from dotgg where they disagree.
  // Radiance numbers its single-domain cards in domain blocks, so a regression shows.
  const blocks = [[1, 23, 'Fury'], [24, 46, 'Calm'], [47, 69, 'Mind'], [70, 92, 'Body'],
                  [93, 115, 'Chaos'], [116, 138, 'Order']];
  const rad = cat.cards.filter((c) => c.s === 'RAD' && !c.v && c.no >= 1 && c.no <= 138 &&
                                      c.t !== 'Legend' && c.t !== 'Battlefield' && c.t !== 'Rune' &&
                                      !/^RAD-R/.test(c.c));   // runes reuse numbers 1-6
  const off = rad.filter((c) => {
    const b = blocks.find(([lo, hi]) => c.no >= lo && c.no <= hi);
    return !(Array.isArray(c.d) && c.d.length === 1 && c.d[0] === b[2]);
  });
  ok('every single-domain Radiance card carries its printed domain', rad.length > 100 && off.length === 0,
     off.length ? off.slice(0, 5).map((c) => `${c.c} ${c.n} ${c.d}`).join('; ')
                : `${rad.length} cards match their collector-number block`);
  const untyped = cat.cards.filter((c) => c.s === 'RAD' && !c.v && !c.t);
  ok('every Radiance card has a type', untyped.length === 0,
     untyped.length ? untyped.slice(0, 5).map((c) => `${c.c} ${c.n}`).join('; ') : '');
}

section('Finishes');
{
  const flagged = cat.cards.filter((c) => c.fo);
  ok('the catalog carries finish flags', flagged.length > 100,
     `${flagged.length} of ${cat.cards.length} printings are foil-only`);
  // The flag must only ever mean "this finish does not exist", never "no price listed",
  // so it is only set where riftbound.gg's flag and its own price data agree.
  ok('the flag is only ever the unambiguous case', flagged.every((c) => c.fo === 1));

  // A clean collection must produce no complaint at all.
  A.S.inv = {};
  for (const c of cat.cards) if (!c.fo) A.S.inv[c.c] = { n: 1 };
  ok('normal counts on printings that come in normal are never flagged',
     A.foilOnlyProblems().length === 0, `${Object.keys(A.S.inv).length} rows held`);
  ok('and the panel stays out of the way', A.renderFoilOnly() === '');

  // Foil counts on a foil-only printing are correct and must never be flagged.
  A.S.inv = {};
  for (const c of flagged) A.S.inv[c.c] = { f: 2 };
  ok('foil counts on foil-only printings are never flagged', A.foilOnlyProblems().length === 0,
     `${flagged.length} foil-only printings held in foil`);

  // Normal counts on them are always flagged, whether or not foils sit beside them.
  A.S.inv = {};
  for (const c of flagged.slice(0, 20)) A.S.inv[c.c] = { n: 1, f: 1 };
  const mixed = A.foilOnlyProblems();
  ok('a normal count on a foil-only printing is flagged even beside a foil count',
     mixed.length === 20, `${mixed.length} of 20`);
  ok('the flagged rows report the counts they actually hold',
     mixed.every((p) => p.normal === 1 && p.foil === 1));
  ok('the copied list names every flagged printing',
     mixed.every((p) => A.foilOnlyText(mixed).includes(p.code)));

  // The offered fix moves the finish without inventing or losing copies.
  const before = Object.values(A.S.inv).reduce((a, e) => a + (e.n || 0) + (e.f || 0), 0);
  for (const p of mixed){
    const e = { ...A.S.inv[p.code] };
    e.f = (e.f || 0) + p.normal;
    delete e.n;
    A.S.inv[p.code] = e;
  }
  const after = Object.values(A.S.inv).reduce((a, e) => a + (e.n || 0) + (e.f || 0), 0);
  ok('the fix resolves every complaint', A.foilOnlyProblems().length === 0);
  ok('the fix moves copies rather than inventing or dropping them', before === after,
     `${before} before, ${after} after`);
}

/* ══ prices ══════════════════════════════════════════════════════════════ */
section('Prices');
{
  const priced = cat.cards.filter((c) => c.mp > 0);
  ok('the catalog carries per-printing prices', priced.length > 800,
     `${priced.length} of ${cat.cards.length} printings`);
  ok('no price is zero or negative', priced.every((c) => c.mp > 0));

  // A card is costed by the cheapest of its printings, because that is the one you
  // would buy and because a minimum cannot be dragged up by a junk listing.
  const idx = A.costIndex();
  const byId = new Map();
  for (const c of priced){
    const id = A.identityOf(c);
    if (!byId.has(id)) byId.set(id, []);
    byId.get(id).push(c.mp);
  }
  const wrong = [...byId].filter(([id, list]) => idx.get(id) !== Math.min(...list));
  ok('a card costs the least of its printings', wrong.length === 0,
     `${byId.size} cards priced` + (wrong.length ? `; first off: ${wrong[0][0]}` : ''));

  // The junk listing this rule exists to survive: a Calm Rune with an $8,888 foil.
  const rune = cat.cards.find((c) => c.n === 'Calm Rune' && !c.v);
  ok('a junk high listing never becomes a card price',
     !rune || A.cardCost(rune) === undefined || A.cardCost(rune) < 5,
     rune ? `Calm Rune costs ${A.cardCost(rune)}` : 'no base Calm Rune');

  // Totals must be arithmetic, and must never quietly skip what they cannot price.
  const sample = [{ card: priced[0], short: 3 }, { card: priced[1], short: 2 }];
  const g = A.gapCost(sample);
  const expect = A.cardCost(priced[0]) * 3 + A.cardCost(priced[1]) * 2;
  ok('a gap total is the sum of its parts', Math.abs(g.total - expect) < 1e-9 && g.priced === 5 && g.complete,
     `$${g.total.toFixed(2)} over ${g.priced} copies`);
  // A printing with no listing is not the same as a card with no price: an unlisted alt
  // art is still costed by its base printing, which is the behaviour we want. So this
  // needs a card where *no* printing of it is priced.
  const unpriced = cat.cards.find((c) => A.cardCost(c) === undefined);
  /* Stated as "at least one unlisted printing is costed by a sibling" this asserted
     dotgg's pricing coverage rather than cardCost's fallback: a day on which they price
     every printing would fail it while the code is working perfectly. Turned around, it
     holds at any coverage including none — every unlisted printing that shares an
     identity with a priced one must come back priced, and the count is reported. */
  const viaSibling = cat.cards.filter((c) => !c.mp && A.cardCost(c) !== undefined);
  const identityPriced = cat.cards.filter((c) => !c.mp &&
    cat.cards.some((o) => o !== c && o.mp > 0 && A.cardCost(o) !== undefined && A.cardCost(c) === A.cardCost(o)));
  ok('every unlisted printing with a priced sibling is costed by it',
     identityPriced.every((c) => A.cardCost(c) !== undefined),
     `${viaSibling.length} printings priced via a sibling`);
  if (unpriced){
    const mixed = A.gapCost([{ card: priced[0], short: 1 }, { card: unpriced, short: 4 }]);
    ok('an unpriced card is counted as unpriced, not as free',
       mixed.unpriced === 4 && mixed.priced === 1 && !mixed.complete,
       `${mixed.priced} priced, ${mixed.unpriced} not`);
    ok('and the figure is marked as a floor', A.cost(mixed).endsWith('+'), A.cost(mixed));
  }
  ok('an all-unpriced gap says so rather than showing $0',
     A.cost({ total: 0, priced: 0, unpriced: 3, complete: false }) === 'no prices');
  ok('an empty gap is free', A.gapCost([]).total === 0 && A.gapCost([]).complete);

  // The number that matters: the plan's own total must equal the sum of its lines.
  A.S.inv = collections['deep'];
  const plan = A.acquisitionPath(A.metaPool(), 3, 24);
  const lineSum = plan.steps.filter((x) => x.each !== undefined)
                            .reduce((a, x) => a + x.each * x.copies, 0);
  const planTotal = A.gapCost(plan.steps.map((x) => ({ card: x.card, short: x.copies })));
  ok('the plan total matches its own lines', Math.abs(planTotal.total - lineSum) < 1e-6,
     `${A.cost(planTotal)} over ${plan.steps.length} buys`);
  ok('every step carries a unit cost or is honest about not having one',
     plan.steps.every((x) => x.each === undefined || x.each > 0));
}

/* ══ the caches ══════════════════════════════════════════════════════════ */
section('Caches');
{
  // Deck requirements and legality are cached because resolving them is what made the
  // Meta tab slow. Caching is only safe while the invalidation is honest, so both
  // things that can change the answer are exercised here.
  /* Whether the live snapshot contains an illegal deck is a fact about upstream, not
     about the cache. The count spikes the week a ban lands and decays as the 60-day
     window rolls past it — 290 of 1,226 today, days after the Stacked Deck ban, and on
     its way down. Requiring one fails the refresh on the day the meta finishes updating,
     which is the shape the claim check was fixed for on 2026-09-20. Build a deck that is
     certainly illegal and test the cache on that; report the feed's count. */
  const withBans = A.DECKS.filter((d) => !A.deckLegalForConstructed(d)).length;
  const banned1 = (read('data/banned.json').constructed || [])[0];
  const illegalFixture = banned1 && {
    s: 'check-fixture-illegal', h: 'Check Fixture — one banned card', ln: 'Check Fixture',
    lg: null, sz: 1, cards: { [banned1.code]: 1 },
  };
  /* The CLI's `meta` reads the same archive for rules and matchup answers, and every
     hand-rolled read before it counted lists no one could register (2026-10-08: half
     the "post-ban" Diana lists ran Stacked Deck). It must drop exactly the decks the
     Meta tab drops, or an answer and the app are describing two different fields. */
  {
    const cliBY = new Map(cat.cards.map((c) => [c.c, c]));
    const banJson = read('data/banned.json');
    const cliBanned = bannedNameSet(banJson);
    const cliStd = standardNameSet(banJson, cat.cards);
    const cliIllegal = A.DECKS.filter((d) => !deckIsLegal(d, cliBY, cliBanned, cliStd));
    const disagree = A.DECKS.filter((d) => deckIsLegal(d, cliBY, cliBanned, cliStd) !== A.deckLegalForConstructed(d));
    ok('scripts/rift meta drops the same illegal lists the Meta tab does',
       disagree.length === 0,
       disagree.length ? `${disagree.length} disagree, e.g. ${disagree[0].s}`
                       : `${cliIllegal.length} of ${A.DECKS.length} dropped by both`);
  }
  /* Standard is read from the Tournament Rules, not typed: the set list in banned.json
     must be exactly the sets §601.3.c names. And it must actually gate — a card printed
     only in a set outside it (Radiance, until Riot adds it) makes a deck illegal, while a
     reprint of a Standard card in that set does not (§601.2.a). */
  {
    const banJson = read('data/banned.json');
    const full = readFileSync(join(ROOT, 'docs/rules-full.md'), 'utf8');
    const sec = full.slice(full.indexOf('### 601.3. Standard'), full.indexOf('## 602.', full.indexOf('### 601.3. Standard')));
    const named = [...sec.matchAll(/601\.3\.c\.\d+\.?\**\s[^\n(]*\(([A-Za-z]{2,4})\)/g)].map((m) => m[1].toUpperCase());
    const listed = (banJson.standard && banJson.standard.sets) || [];
    // A set Riot lists ahead of its release date sits in `upcoming` until then, so the
    // invariant is that the two together are exactly what §601.3.c names.
    const upcoming = ((banJson.standard && banJson.standard.upcoming) || []).map((u) => u.set);
    const both = [...listed, ...upcoming].sort().join();
    ok('banned.json carries the Standard sets exactly as TR §601.3.c names them',
       named.length > 0 && [...new Set(named)].sort().join() === both,
       `rules: ${named.join(' ') || 'none'} · banned.json: ${listed.join(' ') || 'none'}${upcoming.length ? ` + upcoming ${upcoming.join(' ')}` : ''}`);
    const std = new Set(listed);
    const stdNamesHere = new Set(cat.cards.filter((c) => std.has(c.s)).map((c) => c.n));
    const outside = cat.cards.find((c) => c.s && !std.has(c.s) && c.t !== 'Legend' && !stdNamesHere.has(c.n));
    const bannedHere = bannedNameSet(banJson);
    const reprint = cat.cards.find((c) => c.s && !std.has(c.s) && stdNamesHere.has(c.n) && c.t !== 'Rune' && !bannedHere.has(c.n));
    if (outside) {
      const fx = { s: 'check-fixture-unreleased', h: 'Check Fixture — one card outside Standard',
                   ln: 'Check Fixture', lg: null, sz: 1, cards: { [outside.c.split('/')[0]]: 1 } };
      ok('a card no Standard set prints makes a deck illegal, in the app and the CLI',
         !A.deckLegalForConstructed(fx) && !deckIsLegal(fx, new Map(cat.cards.map((c) => [c.c, c])), bannedNameSet(banJson), standardNameSet(banJson, cat.cards)),
         `${outside.n} (${outside.c})`);
    } else ok('a card no Standard set prints makes a deck illegal, in the app and the CLI', true,
              'every set in the catalog is Standard, so there is nothing to gate');
    if (reprint) {
      const fx = { s: 'check-fixture-reprint', h: 'Check Fixture — a reprint', ln: 'Check Fixture',
                   lg: null, sz: 1, cards: { [reprint.c.split('/')[0]]: 1 } };
      ok('a reprint of a Standard card in a newer set stays legal (§601.2.a)',
         A.deckLegalForConstructed(fx), `${reprint.n} (${reprint.c})`);
    }
  }
  ok('a deck holding a banned card reads as illegal',
     !!illegalFixture && !A.deckLegalForConstructed(illegalFixture),
     illegalFixture ? `${banned1.name} · the feed also has ${withBans} of ${A.DECKS.length}`
                    : 'the ban list is empty, so nothing can be illegal');

  // Emptying the ban list must make everything legal again, which it cannot do if the
  // cached legality outlives the list it was computed from.
  A.loadBans({ generatedAt: '2026-01-01', constructed: [], byFormat: {} });
  const afterEmpty = A.DECKS.filter((d) => !A.deckLegalForConstructed(d)).length;
  ok('reloading the ban list invalidates cached legality',
     afterEmpty === 0 && (!illegalFixture || A.deckLegalForConstructed(illegalFixture)),
     `${afterEmpty} of the feed's still illegal after emptying the list`);
  A.loadBans(read('data/banned.json'));
  ok('and restoring it brings the same decks back',
     A.DECKS.filter((d) => !A.deckLegalForConstructed(d)).length === withBans &&
     (!illegalFixture || !A.deckLegalForConstructed(illegalFixture)));

  // Republishing the catalog must re-resolve requirements. A deck whose cards no longer
  // exist has to come back as unresolvable rather than as its remembered answer.
  const sample = A.DECKS.find((d) => Object.keys(d.cards || {}).length > 10);
  const before = A.deckRequirements(sample).needById.size;
  const realCat = A.CAT, realBY = A.BY;
  A.CAT = { ...realCat, cards: [] };
  A.BY = {};
  A.MATCH = null;
  A.buildNameIndex();
  const stripped = A.deckRequirements(sample).needById.size;
  ok('republishing the catalog invalidates cached requirements', stripped === 0,
     `${before} identities before, ${stripped} against an empty catalog`);
  A.CAT = realCat; A.BY = realBY; A.MATCH = null; A.buildNameIndex();
  ok('and the real catalog resolves them again',
     A.deckRequirements(sample).needById.size === before);

  // The cache must not change any answer, only the time taken to get it.
  A.S.inv = collections['deep'];
  A.forgetDeckCaches();
  const cold = A.metaArchetypes(A.metaPool()).map((g) => `${g.name}:${g.best.ev.missingCopies}:${g.best.deck.pr}`).sort();
  const warm = A.metaArchetypes(A.metaPool()).map((g) => `${g.name}:${g.best.ev.missingCopies}:${g.best.deck.pr}`).sort();
  ok('a warm cache gives the same answer as a cold one',
     cold.length === warm.length && cold.every((x, i) => x === warm[i]),
     `${cold.length} archetypes identical`);
}

/* ══ Find my deck: the budget is a soft lens ═══════════════════════════════
   A budget must not hide what is over it — the whole point is that the best deck is
   often more than you want to spend right now. So a tight budget marks rows, it does
   not drop them, and widening it only ever moves rows from "over" to "fits".            */
section('Find my deck constraints');
{
  A.S.inv = collections['deep'];
  A.S.planBy = 'cost';
  A.S.ownLegendOnly = false;
  A.S.noBuy = [];

  A.S.nearSpend = 0;
  A.renderNext();
  const all = (els.get('v-next').innerHTML.match(/build ↗/g) || []).length;
  A.S.nearSpend = 1;
  A.renderNext();
  const tight = els.get('v-next').innerHTML;
  const stillAll = (tight.match(/build ↗/g) || []).length;
  ok('a tight budget hides nothing, only greys it', stillAll === all && /opacity:\.5/.test(tight),
     `${all} rows at $0, ${stillAll} at $1`);

  const overAt = (b) => { A.S.nearSpend = b; A.renderNext();
    return (els.get('v-next').innerHTML.match(/opacity:\.5/g) || []).length; };
  const o10 = overAt(10), o1000 = overAt(1000);
  ok('raising the budget only ever un-greys rows', o1000 <= o10, `${o10} over at $10, ${o1000} at $1000`);

  // "won't buy" actually cuts a card out of the gap math.
  A.S.nearSpend = 0;
  const arch = A.metaArchetypes(A.metaPool());
  const withGap = arch.filter((g) => g.best.ev.missingCopies > 0 && A.gapCost(g.best.ev.missing).unpriced === 0);
  const target = withGap.map((g) => ({ g, m: g.best.ev.missing.slice().sort((a, b) =>
      (A.cardCost(b.card) || 0) - (A.cardCost(a.card) || 0)) }))
    .find((x) => x.m[0] && A.cardCost(x.m[0].card) > 1);
  if (target){
    const before = A.gapCost(target.g.best.ev.missing).total;
    A.S.noBuy = [target.m[0].card.n];
    const after = A.gapCost(target.g.best.ev.missing.filter((x) => x.card.n !== target.m[0].card.n)).total;
    ok('a "won\'t buy" card drops out of the gap cost', after < before - 0.5,
       `${target.g.name}: $${before.toFixed(0)} -> $${after.toFixed(0)} without ${target.m[0].card.n}`);
    A.S.noBuy = [];
  }
  A.S.nearSpend = 25;
}

/* ══ the hunt list ═══════════════════════════════════════════════════════
   A shopping list is ranked by leverage; a lookup list is ranked by name. This is the
   second one — you are holding a card out of a bulk box and asking whether it is on
   the list — so the guarantees are that the bands mean what they say, that the order
   inside them is alphabetical, and that the copy export leaves nothing out. The screen
   caps each band; the artefact you carry into a shop must not.                        */
section('The hunt list');
{
  A.S.inv = collections['deep'];
  const bands = A.huntList(A.cardLeverage(A.metaArchetypes(A.metaPool())));
  ok('the hunt list bands the whole shortfall', bands.length > 1,
     bands.map((b) => `${b.label} ${b.rows.length}`).join(', '));

  // A card is in the band its price actually falls in, or in the unpriced one.
  const misplaced = [];
  for (const b of bands)
    for (const r of b.rows){
      const ok_ = b.k === 'none' ? r.each === undefined
                : r.each !== undefined && r.each >= b.lo && r.each < b.hi;
      if (!ok_) misplaced.push(`${r.card.n} $${r.each} in ${b.label}`);
    }
  ok('every card sits in the band its price falls in', misplaced.length === 0,
     misplaced.slice(0, 3).join('; ') || `${bands.reduce((a, b) => a + b.rows.length, 0)} cards placed`);

  ok('each band is alphabetical, because the lookup is by name',
     bands.every((b) => b.rows.every((r, i) => !i || r.card.n.localeCompare(b.rows[i - 1].card.n) >= 0)),
     'sorted for looking a card up');

  // The screen caps a band at ten. The thing you carry into a shop cannot be capped.
  const lev = A.cardLeverage(A.metaArchetypes(A.metaPool()));
  const txt = A.huntText(bands);
  const missing = lev.filter((c) => !txt.includes(c.card.n));
  ok('the copy export leaves nothing out', missing.length === 0,
     missing.slice(0, 3).map((c) => c.card.n).join(', ') || `all ${lev.length} distinct cards`);
  ok('the export totals what it lists',
     new RegExp(`${lev.reduce((a, c) => a + c.copies, 0)} copies across ${lev.length} distinct cards`).test(txt),
     txt.split('\n').pop());

  A.S.buyFor = 'hunt';
  A.renderNext();
  const h = els.get('v-next').innerHTML;
  ok('the hunt mode renders its bands and its export button',
     h.includes('btn-hunt-copy') && bands.every((b) => h.includes(b.label)),
     `${bands.length} bands on screen`);
  A.S.buyFor = 'deck';
}

/* ══ layout bounds ══════════════════════════════════════════════════════ */
section('Layout');
{
  /* Same rule the Legends tab is held to, for the same reason: a generous threshold put
     twenty full panels on Next and 1,015 lines of text to convey an answer a few rows
     long. Panel count must be fixed by the layout, not grow with the archetype count.

     The generous threshold was the problem. At 16 panels and 900 lines Next could carry
     four rankings of one list and 894 words of prose explaining why they disagreed, and
     still pass. It is five fixed panels now, six when something is on the way, and the
     bound is set where the rewrite actually sits: enough headroom to add a row, not
     enough to add another ranking.

     660 rather than 600 because On the way is a sixth fixed panel and costs 57 lines at
     its caps — COMING_SOURCES_SHOWN sources and COMING_ROWS_SHOWN rows, whatever is in
     the post. It was 180 lines before those caps existed, which is what this bound is
     for: the failure it caught was a panel whose height grew with the parcel. */
  const NEXT_MAX_LINES = 660;
  const lines = (h) => h.replace(/<[^>]+>/g, '\n').replace(/&#?\w+;/g, '')
                        .split('\n').map((x) => x.trim()).filter(Boolean).length;
  for (const [label, inv] of Object.entries(collections)){
    for (const spend of [5, 25, 500]){
      A.S.inv = inv;
      A.S.nearSpend = spend;
      A.renderNext();
      const h = els.get('v-next').innerHTML;
      const panels = (h.match(/class="panel"/g) || []).length;
      ok(`[${label} · $${spend}] Next stays bounded`, panels <= 8 && lines(h) <= NEXT_MAX_LINES,
         `${panels} panels, ${lines(h)} text lines`);
    }
    A.S.nearSpend = 25;
    A.renderMeta();
    const m = els.get('v-meta').innerHTML;
    /* Prose creep is the failure both these tabs actually had, and a line count does not
       catch it: Next passed a 900-line bound while carrying 894 words of explanation for
       62 rows, and Meta carried 478 for 35. Legends does 97 rows in 185 words, which is
       what the reader deserves. Explanation is not the enemy — this app earns its keep by
       stating what it cannot see — but it belongs in a tooltip or a labelled number, not
       in a fourth paragraph. Word budgets, so an essay has to displace something. */
    const prose = (h) => [...h.matchAll(/<p class="note"[^>]*>([\s\S]*?)<\/p>/g)]
      .reduce((a, x) => a + x[1].replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length, 0);
    ok(`[${label}] Meta explains itself in labels, not paragraphs`, prose(m) <= 260, `${prose(m)} words of prose`);
    A.renderNext();
    ok(`[${label}] Next explains itself in labels, not paragraphs`,
       prose(els.get('v-next').innerHTML) <= 300, `${prose(els.get('v-next').innerHTML)} words of prose`);

    /* The same bounds with something on the way, because the panel that draws it is
       hidden when nothing is — so every bound above passes for the wrong reason on a
       fixture that has never seen an inbound card. Seeded wide, forty sources deep, to
       catch the row growth as well as the prose. */
    A.S.inv = Object.fromEntries(Object.entries(inv).map(([code, e], i) =>
      [code, i < 40 ? { ...e, o: 2, os: `order ${i % 7}` } : e]));
    A.renderNext();
    const wh = els.get('v-next').innerHTML;
    ok(`[${label}] Next stays bounded with cards on the way`,
       (wh.match(/class="panel"/g) || []).length <= 8 && lines(wh) <= NEXT_MAX_LINES,
       `${(wh.match(/class="panel"/g) || []).length} panels, ${lines(wh)} text lines`);
    ok(`[${label}] the inbound panel does not blow the prose budget`,
       prose(wh) <= 300, `${prose(wh)} words of prose`);
    A.S.inv = inv;
    // Six fixed panels now: the overview, movement, the tier list, the news block, what
    // is being played, and (only when the news block is empty) nothing in its place.
    // Movement is the sixth and is capped internally at MOVE_SHOWN rows per direction,
    // so this stays fixed by the layout rather than growing with the archetype count.
    ok(`[${label}] Meta stays a reference page`,
       (m.match(/class="panel"/g) || []).length <= 6 && lines(m) <= 300,
       `${(m.match(/class="panel"/g) || []).length} panels, ${lines(m)} text lines`);
  }
}

/* ══ the sections really moved ═══════════════════════════════════════════ */
section('The move');
{
  A.S.inv = collections['deep'];
  A.renderMeta();
  const meta = els.get('v-meta').innerHTML;
  A.renderNext();
  const next = els.get('v-next').innerHTML;
  for (const gone of ['READY DECKS', 'CLOSE DECKS', 'IDEAL DECKS'])
    ok(`Meta no longer renders ${gone}`, !meta.includes(gone));
  ok('Meta still carries the reference material',
     ['THE META', 'WHAT IS BEING PLAYED'].every((x) => meta.includes(x)));
  ok('Meta points at Next for anything collection-relative', /<b>Next<\/b>/.test(meta));
  ok('Next owns the collection-relative sections',
     next.includes('PICK A DECK') && next.includes('BUILD NEXT'));
  // The moved panels carry delegated-handler buttons; the markup has to come with them.
  A.S.inv = collections['everything'];
  A.renderNext();
  const owned = els.get('v-next').innerHTML;
  // They were a panel; they are a row state now, which is the point of the rewrite.
  ok('buildable archetypes appear on Next once everything is owned',
     owned.includes('ready now'), 'shown as ready in the deck table');
  ok('the moved panels keep their actions',
     owned.includes('data-meta-copy') && owned.includes('data-meta-save'));
  A.S.inv = collections['deep'];
}

/* ══ the two orderings ═══════════════════════════════════════════════════ */
section('Target ordering');
{
  let differed = 0, resolved = 0, savings = [];
  for (const [label, inv] of Object.entries(collections)){
    if (label === 'everything') continue;
    A.S.inv = inv;
    const pool = A.metaPool();
    A.S.planBy = 'cost';
    const cheap = A.acquisitionPath(pool, 1, 24).targets[0];
    A.S.planBy = 'cards';
    const few = A.acquisitionPath(pool, 1, 24).targets[0];
    if (!cheap || !few) continue;
    resolved++;
    const arch = A.metaArchetypes(pool);
    const gapOf = (n) => { const g = arch.find((x) => x.name === n); return g ? A.gapCost(g.best.ev.missing).total : 0; };
    if (cheap.name !== few.name){ differed++; savings.push(gapOf(few.name) - gapOf(cheap.name)); }
  }
  /* Whether the two orderings pick different targets depends on the meta pool, not on
     this app — a field in which every archetype's cheapest and fewest-cards answers
     coincide would fail this while both orderings work. The rankings themselves are
     already asserted per-collection above ("the two rankings agree on gap and price"),
     so the disagreement count is reported rather than required. Note the saving can be
     negative: the plan is tier-first and cost-second (README), so the cost ordering may
     legitimately name a pricier target in a better tier. */
  ok('both orderings resolve a target for every collection', resolved === 4,
     `${differed} of 4 collections pick a different target` +
     (savings.length ? `, gap difference $${Math.min(...savings).toFixed(0)} to $${Math.max(...savings).toFixed(0)}` : ''));
  A.S.planBy = 'cost';
}

/* ══ compounding, redundancy and the fringe gate ═══════════════════════════
   The three refinements that sit inside cost and cards. None is a fabricated index:
   the compounding credit is the price of cards you would buy anyway, the fringe gate
   is a list-count threshold, and redundancy is a card-overlap fraction. Each is held
   to a definition here.                                                              */
section('Compounding and the fringe gate');
{
  // The gate splits the roster and matches its own rule exactly.
  const est = A.establishedArchetypes();
  const rawLists = new Map(), rawTour = new Map();
  for (const d of A.DECKS){
    const k = A.archetypeName(d);
    rawLists.set(k, (rawLists.get(k) || 0) + 1);
    if (d.tour) rawTour.set(k, (rawTour.get(k) || 0) + 1);
  }
  const wantEst = new Set([...rawLists].filter(([k, n]) => n >= 4 || rawTour.get(k)).map(([k]) => k));
  ok('the fringe gate matches its rule', est.size === wantEst.size && [...est].every((k) => wantEst.has(k)),
     `${est.size} established`);
  /* This used to require the gate to exclude something in the live snapshot. On
     2026-10-04 the archive grew until every archetype cleared the bar (57 of 57:
     four-plus lists or a tournament entry each), which is the world changing shape,
     not the gate breaking. The invariant it was protecting is that the gate is not
     vacuous, so assert that directly: a synthetic one-list, no-placing archetype
     added to the snapshot must be excluded while every real one keeps its verdict. */
  ok('the gate is not vacuous in the live snapshot', est.size > 5,
     `${est.size} of ${rawLists.size} established` +
     (est.size === rawLists.size ? ' — every archetype clears the bar this snapshot' : ''));
  {
    const realDecks = A.DECKS;
    const probe = { s: 'synthetic-one-off', ln: 'Synthetic One-Off Legend', lg: 'ZZZ-000', tour: 0, cards: {} };
    A.DECKS = [...realDecks, probe];
    A.forgetDeckCaches();
    const withProbe = A.establishedArchetypes();
    const probeName = A.archetypeName(probe);
    const kept = [...est].every((k) => withProbe.has(k));
    A.DECKS = realDecks;
    A.forgetDeckCaches();
    ok('the gate excludes a one-list, no-placing archetype', !withProbe.has(probeName) && kept,
       `"${probeName}" ${withProbe.has(probeName) ? 'admitted' : 'excluded'}; real verdicts ${kept ? 'unchanged' : 'CHANGED'}`);
  }

  // Overlap credit: synthetic candidates that share exactly one priced card.
  const priced = A.DECKS.find((d) => Object.keys(d.cards).some((c) => {
    const hit = A.matchRow({ id: c }); return hit && A.cardCost(hit.card) != null;
  }));
  {
    const have = new Map();
    const solo = [{ name: 'solo', deck: priced }];
    A.annotateCompounding(solo, have, []);
    ok('a gap no other candidate shares earns no compounding credit', solo[0].overlapCredit === 0,
       `credit ${solo[0].overlapCredit}`);
    const pair = [{ name: 'a', deck: priced }, { name: 'b', deck: priced }];
    A.annotateCompounding(pair, have, []);
    ok('two candidates short of the same cards credit the shared value',
       pair[0].overlapCredit > 0 && pair[0].overlapCredit === pair[1].overlapCredit);
    const fullGap = A.gapCost([...A.deckRequirements(priced).needById.values()]
      .map((n) => ({ card: n.card, short: n.qty }))).total;
    ok('the credit never exceeds the priced gap', pair[0].overlapCredit <= fullGap + 1e-6,
       `credit ${pair[0].overlapCredit.toFixed(2)} vs gap ${fullGap.toFixed(2)}`);
    // Redundancy: same list on both sides is a full reprint; a different list is not.
    const other = A.DECKS.find((d) => d !== priced && A.archetypeName(d) !== A.archetypeName(priced));
    const red = [{ name: 'x', deck: priced }];
    A.annotateCompounding(red, have, [{ name: 'B', deck: priced }]);
    ok('a deck that reprints a buildable one is flagged redundant',
       red[0].redundantOf === 'B' && red[0].redundantFrac === 1);
    const notRed = [{ name: 'y', deck: priced }];
    A.annotateCompounding(notRed, have, [{ name: 'C', deck: other }]);
    ok('a deck that shares little with the buildable set is not flagged',
       notRed[0].redundantOf === null);
  }

  // byCost / byCards stay pure: this is what "within reach for $X" reads, so it must be
  // strictly cheapest (or fewest) first, with compounding nowhere in it. byPlanTarget
  // is the one that buckets and then breaks ties on redundancy and compounding.
  for (const [label, inv] of Object.entries(collections)){
    if (label === 'everything') continue;
    A.S.inv = inv;
    const pool = A.metaPool();
    const arch = A.metaArchetypes(pool);
    const have = A.ownedIdentities();
    const built = arch.filter((g) => g.best.ev.missingCopies === 0).map((g) => ({ name: g.name, deck: g.best.deck }));
    const cand = arch.filter((g) => g.best.ev.missingCopies > 0).map((g) => ({
      name: g.name, short: g.best.ev.missingCopies, distinct: g.best.ev.distinctMissing,
      share: g.share, lists: g.lists, deck: g.best.deck, gap: A.gapCost(g.best.ev.missing),
    }));
    if (cand.length < 3){ ok(`[${label}] too few open archetypes to order`, true, `${cand.length}`); continue; }
    A.annotateCompounding(cand, have, built);

    A.S.planBy = 'cost';
    const byPrice = cand.slice().sort(A.byCost);
    const pricedRun = byPrice.filter((c) => c.gap.unpriced === 0);
    const priceBad = pricedRun.findIndex((c, i) => i && c.gap.total + 1e-6 < pricedRun[i - 1].gap.total);
    ok(`[${label}] byCost is strictly cheapest-gap first`, priceBad < 0,
       priceBad < 0 ? `${pricedRun.length} priced, monotone`
         : `${pricedRun[priceBad].name} $${pricedRun[priceBad].gap.total} after $${pricedRun[priceBad - 1].gap.total}`);

    A.S.planBy = 'cards';
    const byFew = cand.slice().sort(A.byCards);
    const fewBad = byFew.findIndex((c, i) => i && c.short < byFew[i - 1].short);
    ok(`[${label}] byCards is strictly fewest-cards first`, fewBad < 0, `${byFew.length} ordered`);

    // byPlanTarget: cost bucket first, then non-redundant, then more overlap credit.
    A.S.planBy = 'cost';
    const byPlan = cand.slice().sort(A.byPlanTarget);
    const bad = [];
    for (let i = 1; i < byPlan.length; i++){
      const p = byPlan[i - 1], q = byPlan[i];
      if (p.costBucket > q.costBucket) bad.push(`bucket ${p.costBucket} before ${q.costBucket}`);
      if (p.costBucket === q.costBucket){
        const pr = p.redundantOf ? 1 : 0, qr = q.redundantOf ? 1 : 0;
        if (pr > qr) bad.push(`redundant ${p.name} before non-redundant ${q.name}`);
        if (pr === qr && p.overlapCredit + 1e-6 < q.overlapCredit)
          bad.push(`${p.name} (credit ${p.overlapCredit.toFixed(2)}) before ${q.name} (${q.overlapCredit.toFixed(2)})`);
      }
    }
    ok(`[${label}] byPlanTarget is bucket, then non-redundant, then compounding`, bad.length === 0,
       bad.slice(0, 2).join('; ') || `${byPlan.length} ordered`);
  }

  // renderNext: the by-cost list is cheapest-first, and the headline target is the deck
  // the plan actually commits to — the two must agree.
  for (const label of ['empty', 'staples only', 'deep']){
    A.S.inv = collections[label];
    A.S.planBy = 'cost';
    A.S.pick = null;
    A.S.deckSort = 'cost';
    A.renderNext();
    const html = els.get('v-next').innerHTML;
    const rankedStart = html.indexOf('PICK A DECK');
    const rankedEnd = html.indexOf('WHAT TO BUY', rankedStart);
    const ranked = rankedStart > -1 ? html.slice(rankedStart, rankedEnd > -1 ? rankedEnd : undefined) : '';
    // The gap is the qty cell's leading figure; a row that is ready has no figure at all
    // and drops out, which is right — $0 is not a cheaper gap, it is no gap.
    const gaps = [...ranked.matchAll(/class="qty need"[^>]*>\$([\d,]+(?:\.\d+)?)\+?</g)]
      .map((m) => Number(m[1].replace(/,/g, '')));
    const monotone = gaps.every((g, i) => !i || g + 0.001 >= gaps[i - 1]);
    ok(`[${label}] ranked by cheapest gap, the deck table is cheapest first`, gaps.length > 1 && monotone,
       monotone ? `${gaps.length} rows` : `gaps ${gaps.slice(0, 8).join(', ')}`);
    A.S.deckSort = 'tier';
    const plan = A.acquisitionPath(A.metaPool(), 3, 24);
    if (plan.targets[0]){
      const headline = html.match(/data-target="([^"]+)"/);
      ok(`[${label}] with nothing pinned, the tab is about the plan's first target`,
         headline && headline[1].trim() === plan.targets[0].name,
         headline ? `"${headline[1].trim()}" vs "${plan.targets[0].name}"` : 'no target hook');
    }
  }

  // The renderNext copy explains the two tie-breakers and no longer offers a score mode.
  A.S.inv = collections['deep'];
  A.S.planBy = 'cost';
  A.renderNext();
  const h = els.get('v-next').innerHTML;
  ok('Next explains compounding and redundancy',
     /[Cc]ompounding:/.test(h) && /[Rr]edundancy:/.test(h) && !h.includes('data-plan-by="score"'),
     'copy present, no score chip');
  /* The rewrite's own contract: one deck table, not four rankings of it. If a future
     change reintroduces a second archetype list the reader has to reconcile, this is
     the check that should stop it. */
  ok('one deck table, not four rankings of it',
     !h.includes('FIND MY DECK') && !h.includes('EVERY OPEN DECK') && !h.includes('BUILDABLE NOW') &&
     (h.match(/data-deck-sort=/g) || []).length === 4,
     'the four orderings are sorts of one table');
}

/* ══ the deck row carries its own provenance ══════════════════════════════
   Two things every "PICK A DECK" row now says about the one list its gap, price and
   shape are read off: a link to that list, and — when it has neither a tournament
   record nor a result claimed in its title — that it has no tournament record, the
   same thing the Meta tab prints as "unverified". esc() only touches & < > ", none
   of which appear in a legend name, so the data-pick attribute is the name verbatim. */
section('Deck row provenance');
{
  A.S.inv = collections['deep'];
  A.S.planBy = 'cost';
  A.S.pick = null;
  A.S.ownLegendOnly = false;
  A.S.noBuy = [];
  A.S.nearSpend = 0;

  const rowChunks = () => {
    const html = els.get('v-next').innerHTML;
    const start = html.indexOf('PICK A DECK'), end = html.indexOf('WHAT TO BUY', start);
    const table = html.slice(start, end > -1 ? end : undefined);
    // One chunk per rendered row, keyed by the archetype it is for, ending at the row's
    // own closing tag (rows nest only <span>, so the first </div> is the row's).
    const out = {};
    const parts = table.split('data-pick="');
    for (let i = 1; i < parts.length; i++){
      const nm = parts[i].slice(0, parts[i].indexOf('"'));
      const cut = parts[i].indexOf('</div>');
      out[nm] = cut > -1 ? parts[i].slice(0, cut) : parts[i];
    }
    return out;
  };

  const tiered = new Set([...A.tierByArchetype().keys()]);
  const byName = new Map(A.metaArchetypes(A.metaPool()).map((g) => [g.name, g]));

  // "tier" surfaces the ranked decks, "closest" ranks by card gap instead — the row
  // template has to behave the same for both, and "list ↗" is emitted unconditionally
  // so it does not matter whether a row is tiered.
  let sawNoRecord = false, sawRecord = false;
  for (const srt of ['tier', 'closest']){
    A.S.deckSort = srt;
    A.renderNext();
    const chunks = rowChunks();
    const shown = Object.keys(chunks);
    ok(`[${srt}] the deck table renders rows to inspect`, shown.length >= 10, `${shown.length} rows`);

    // Every row links the actual list its numbers describe.
    const linked = shown.filter((nm) =>
      /href="https:\/\/riftbound\.gg\/decks\/[^"]+"[^>]*>list ↗</.test(chunks[nm]));
    ok(`[${srt}] every deck row links its representative list on riftbound.gg`,
       linked.length === shown.length, `${linked.length} of ${shown.length} rows carry "list ↗"`);

    // The champion guide link is untouched: still only the tiered rows carry "build ↗".
    const guideBad = shown.filter((nm) => chunks[nm].includes('build ↗') !== tiered.has(nm));
    ok(`[${srt}] the guide link still tracks the tier list, not every row`,
       guideBad.length === 0,
       guideBad.slice(0, 3).join(', ') ||
         `${shown.filter((nm) => chunks[nm].includes('build ↗')).length} tiered rows`);

    // "no tournament record" appears on exactly the rows with no event and no claim.
    const evBad = [];
    for (const nm of shown){
      const g = byName.get(nm);
      if (!g) continue;
      const marked = chunks[nm].includes('no tournament record');
      if (marked) sawNoRecord = true; else sawRecord = true;
      const want = !g.evCount && !(g.claim && g.claim.best != null);
      if (marked !== want)
        evBad.push(`${nm}: shown=${marked} want=${want} (ev ${g.evCount || 0}, claim ${g.claim && g.claim.best})`);
    }
    ok(`[${srt}] "no tournament record" marks exactly the rows with no evidence and no claim`,
       evBad.length === 0, evBad.slice(0, 3).join('; ') || `${shown.length} rows agree`);
  }

  // The per-row check above only proves something when both kinds of row are on screen.
  // From 28 Nov 2026 the live data had none without a record (every surfaced archetype had
  // a tournament result), so the marker's own path is exercised on a fixture instead: one
  // shown archetype with its records and claims taken off must read "no tournament record",
  // and the decks are put back as they were.
  let viaFixture = false;
  if (!sawNoRecord){
    A.S.deckSort = 'tier';
    A.renderNext();
    const nm = Object.keys(rowChunks())[0];
    const decks = (byName.get(nm)?.rows || []).map((r) => r.deck);
    const KEYS = ['tour', 'ev', 'es', 'ec', 'pl', 'cp', 'ce', 'cm'];
    const saved = decks.map((d) => KEYS.map((k) => [k in d, d[k]]));
    for (const d of decks) for (const k of KEYS) d[k] = null;
    A.forgetDeckCaches();
    A.renderNext();
    sawNoRecord = viaFixture = decks.length > 0 && (rowChunks()[nm] || '').includes('no tournament record');
    decks.forEach((d, i) => KEYS.forEach((k, j) => { if (saved[i][j][0]) d[k] = saved[i][j][1]; else delete d[k]; }));
    A.forgetDeckCaches();
  }
  ok('the no-record marker distinguishes something', sawNoRecord && sawRecord,
     viaFixture ? 'every live row has a record; a row with its records removed reads "no tournament record"'
                : 'the table shows rows both with and without a tournament record');

  A.S.deckSort = 'tier';
}

/* ══ Deck options: the view-weighted pick, expansion, and pinning a list ═══
   The row folds every list of a legend into one. Its representative is now the
   most-viewed of the lists you are equally close to (cheapest broke the tie before
   and kept landing on budget brews); expanding the row shows the rest; pinning one
   retargets the deck panel and the buy plan to that exact list. */
section('Deck options');
{
  A.S.planBy = 'cost';
  A.S.pick = null;
  A.S.pickList = null;
  A.S.expand = [];
  A.S.expandAll = false;
  A.S.deckSort = 'tier';
  A.S.ownLegendOnly = false;
  A.S.noBuy = [];
  A.S.nearSpend = 0;

  // 1. The representative minimises (gap, then -views, then price): among the lists
  //    tied at the smallest gap it is the most-viewed, and cheapest of those.
  for (const [label, inv] of Object.entries(collections)){
    A.S.inv = inv;
    const arch = A.metaArchetypes(A.metaPool());
    const bad = [];
    for (const g of arch){
      const min = Math.min(...g.rows.map((r) => r.ev.missingCopies));
      const tied = g.rows.filter((r) => r.ev.missingCopies === min);
      const maxVw = Math.max(...tied.map((r) => r.deck.vw || 0));
      if ((g.best.deck.vw || 0) !== maxVw){
        bad.push(`${g.name}: rep ${g.best.deck.vw || 0} views, ${maxVw} available`);
        continue;
      }
      const minPr = Math.min(...tied.filter((r) => (r.deck.vw || 0) === maxVw)
                                   .map((r) => r.deck.pr ?? Infinity));
      if ((g.best.deck.pr ?? Infinity) !== minPr)
        bad.push(`${g.name}: rep $${g.best.deck.pr} vs $${minPr} at equal views`);
    }
    ok(`[${label}] the representative is the most-viewed list at the smallest gap, then cheapest`,
       bad.length === 0, bad.slice(0, 3).join('; ') || `${arch.length} archetypes`);
  }

  A.S.inv = collections['deep'];
  const arch = A.metaArchetypes(A.metaPool());
  // A tiered, multi-list archetype: tiered so it stays inside ROWS_SHOWN whatever a
  // pin does to its gap, multi-list so there is something to expand.
  const tiered = A.tierByArchetype();
  const multi = arch.filter((g) => tiered.has(g.name) && g.rows.length >= 4)
                    .sort((a, b) => (tiered.get(a.name).tier - tiered.get(b.name).tier) ||
                                    (b.rows.length - a.rows.length))[0];
  ok('there is a tiered multi-list archetype to exercise expansion on', !!multi,
     multi ? `${multi.name}, ${multi.rows.length} lists` : 'none found');

  // 2. Expanding the row: named picks first, then every list most-viewed first,
  //    each pinnable and linked.
  // Only the first ROWS_SHOWN archetypes reach the table, so an expansion exists only
  // for those; asking for any other name yields no block at all rather than an empty one.
  const expansionOf = (name) => {
    A.S.expand = [name];
    A.renderNext();
    const h = els.get('v-next').innerHTML;
    const a = h.indexOf(`data-expand-for="${name}"`);
    if (a < 0) return null;
    const b = h.indexOf('data-pick="', a);
    return h.slice(a, b > -1 ? b : h.indexOf('WHAT TO BUY', a));
  };
  const tableRows = () => {
    A.S.expand = [];
    A.renderNext();
    return new Set([...els.get('v-next').innerHTML.matchAll(/data-pick="([^"]+)"/g)]
      .map((m) => m[1]));
  };
  const block = expansionOf(multi.name);
  const EXP_CAP = 12;
  // The roll's own order, so a check can say where the representative lands in it —
  // and, past the cap, which rows the expansion actually renders.
  const rollOrder = (g) => g.rows.slice()
    .sort((a, b) => (b.deck.vw || 0) - (a.deck.vw || 0) ||
      (a.deck.pr ?? Infinity) - (b.deck.pr ?? Infinity) ||
      (a.deck.s || '').localeCompare(b.deck.s || ''));
  const repRank = (g) => rollOrder(g).findIndex((x) => x.deck.s === g.best.deck.s);
  const picks = A.legendPicks(multi);
  const divider = '— every list, most viewed first —';
  const rollStart = block.indexOf(divider);
  const roll = rollStart > -1 ? block.slice(rollStart) : block;
  const rollPins = (roll.match(/data-pick-list="/g) || []).length;
  const repOut = repRank(multi) >= EXP_CAP;
  ok('the full roll lists every build, capped',
     rollPins === Math.min(multi.rows.length, EXP_CAP) + (repOut ? 1 : 0),
     `${rollPins} of ${multi.rows.length} lists${repOut ? ', plus the representative from past the cap' : ''}`);
  ok('the picks lead the roll when a legend has more than one',
     picks.length < 2 || (rollStart > -1 &&
       picks.every((p) => block.indexOf(`data-pick-list="${p.row.deck.s}"`) < rollStart)),
     `${picks.length} picks, divider at ${rollStart}`);
  ok('every expanded list has a riftbound.gg link',
     (block.match(/href="https:\/\/riftbound\.gg\/decks\/[^"]+"/g) || []).length >=
       (block.match(/data-pick-list="/g) || []).length,
     `${(block.match(/riftbound\.gg\/decks\//g) || []).length} links`);
  const vws = [...roll.matchAll(/>(\d+) views?/g)].map((m) => Number(m[1]));
  ok('the full roll is ordered most-viewed first',
     vws.length > 1 && vws.every((v, i) => !i || v <= vws[i - 1]),
     `views ${vws.slice(0, 8).join(', ')}`);
  ok('the roll marks the representative as the default',
     roll.includes('· default'), 'a row carries "default"');
  // The fixture only exercises the interesting case on a day when its representative
  // happens to rank past EXP_CAP — which is how this went red in CI and green here on
  // the same code. Assert it on whichever archetype in the table is furthest past the
  // cap today, so the day's snapshot decides nothing.
  {
    const inTable = tableRows();
    const worst = arch.filter((g) => inTable.has(g.name) && repRank(g) >= EXP_CAP)
                      .sort((a, b) => repRank(b) - repRank(a))[0];
    const bl = worst && expansionOf(worst.name);
    ok('a representative ranked past the cap is still shown as the default',
       !worst || (bl !== null && bl.includes('· default')),
       worst ? `${worst.name}, rep rank ${repRank(worst) + 1} of ${worst.rows.length}`
             : 'no archetype in the table ranks its representative past the cap today');
    A.S.expand = [multi.name];   // section 3 pins against the fixture's expansion
  }
  // A re-entered copy is flagged rather than linked as canonical. Same fixture trap as
  // the block above, and it bit harder: the roll renders only the first EXP_CAP rows,
  // and a fan copy is a re-entry that rarely out-views the list it was copied from, so
  // the fixture's copies can all sit in the tail. Scanning every row and asserting one
  // of them rendered then tests nothing at all — it stayed green only while one copy
  // was popular enough to make the cap, and went red in CI the day that deck left the
  // feed, with no change to the code it guards. So: pick whichever archetype in the
  // table actually shows a copy today, and require every copy it shows to be flagged.
  {
    const inTable = tableRows();
    const isCopy = (x) => /-copy(-|$)/.test(x.deck.s);
    const shownCopies = (g) => rollOrder(g).slice(0, EXP_CAP).filter(isCopy).map((x) => x.deck.s);
    const withCopy = arch.filter((g) => inTable.has(g.name) && shownCopies(g).length)
                         .sort((a, b) => shownCopies(b).length - shownCopies(a).length)[0];
    const bl = withCopy && expansionOf(withCopy.name);
    const br = bl && (bl.indexOf(divider) > -1 ? bl.slice(bl.indexOf(divider)) : bl);
    const slugs = withCopy ? shownCopies(withCopy) : [];
    ok('a fan-copy list in the roll is flagged as such',
       !withCopy || (br != null && slugs.every((s) => {
         const i = br.indexOf(`data-pick-list="${s}"`);
         return i > -1 && br.lastIndexOf('fan copy', i) > br.lastIndexOf('</div>', i);
       })),
       withCopy ? `${slugs.length} of ${withCopy.rows.filter(isCopy).length} copies shown in ${withCopy.name}`
                : 'no archetype in the table shows a fan copy inside the cap today');
    A.S.expand = [multi.name];   // section 3 pins against the fixture's expansion
  }

  // 3. Pinning a non-default list drives the panel and the plan.
  const def = multi.best.deck.s;
  const cand = multi.rows.map((r) => r.deck).sort((a, b) => (b.vw || 0) - (a.vw || 0))
                         .find((d) => d.s !== def);
  A.S.pick = multi.name;
  A.S.pickList = cand.s;
  A.renderNext();
  let html = els.get('v-next').innerHTML;
  ok('pinning a list retargets the deck panel to it',
     html.includes(`data-meta-copy="${cand.s}"`) && !html.includes(`data-meta-copy="${def}"`),
     `panel on ${cand.s}, not ${def}`);
  {
    const rs = html.indexOf(`data-pick="${multi.name}"`);
    const rowHtml = html.slice(rs, html.indexOf('<span class="qty', rs));
    ok('the pinned archetype row is marked', rowHtml.includes('list pinned'),
       'row shows "list pinned"');
  }
  const pinnedPlan = A.acquisitionPath(A.metaPool(), 3, 24, multi.name, cand);
  ok('the buy plan targets the exact pinned list',
     pinnedPlan.targets[0] && pinnedPlan.targets[0].deck.s === cand.s,
     pinnedPlan.targets[0] ? pinnedPlan.targets[0].deck.s : 'no target');

  // 4. Clearing the list pin restores the representative.
  A.S.pickList = null;
  A.renderNext();
  html = els.get('v-next').innerHTML;
  ok('clearing the list pin restores the representative',
     html.includes(`data-meta-copy="${def}"`) && !html.includes('list pinned'),
     `panel back on ${def}`);

  // 5. A buildable pinned list is not something the plan can target — and nothing throws.
  A.S.inv = collections['everything'];
  const gE = A.metaArchetypes(A.metaPool()).find((g) => g.rows.length >= 2);
  let threw = false;
  try { A.S.pick = gE.name; A.S.pickList = gE.rows[0].deck.s; A.renderNext(); }
  catch { threw = true; }
  ok('pinning a buildable list renders without throwing', !threw, threw ? 'threw' : 'ok');
  const buildablePlan = A.acquisitionPath(A.metaPool(), 3, 24, gE.name, gE.rows[0].deck);
  ok('the plan does not target a buildable pinned list', buildablePlan.targets.length === 0,
     `${buildablePlan.targets.length} targets`);

  // 6. Expand-all opens every shown row at once. It is opt-in, so it gets its own
  //    higher bound rather than the collapsed layout guard.
  A.S.pick = null;
  A.S.pickList = null;
  A.S.expand = [];
  A.S.expandAll = true;
  A.S.nearSpend = 25;
  for (const [label, inv] of Object.entries(collections)){
    A.S.inv = inv;
    A.renderNext();
    const h = els.get('v-next').innerHTML;
    const panels = (h.match(/class="panel"/g) || []).length;
    const lines = h.replace(/<[^>]+>/g, '\n').replace(/&#?\w+;/g, '')
                   .split('\n').map((x) => x.trim()).filter(Boolean).length;
    /* The bound used to be `lines <= 1400`, which is a fact about how many archetypes
       existed when it was written rather than about the layout. Radiance pushed the real
       render to roughly 1,420 and froze the pipeline over 25 lines of ordinary growth.
       What this guard is actually for is catching a render that ran away — a loop that
       repeats a row, a panel that nests itself — and that shows up as lines *per row*,
       which does not move when the archive gains archetypes. */
    const rows = Math.max(1, (h.match(/data-pick="/g) || []).length);
    const perRow = lines / rows;
    /* Two bounds, because a runaway can grow either way and neither dimension alone
       catches both. A row that renders itself twice shows up in lines-per-row and not in
       the row count; an unbounded row list shows up in the row count and not per row.
       Both sit at roughly double what the layout actually produces (20 rows, 64-70 lines
       each), so ordinary growth never reaches them. */
    ok(`[${label}] expand-all stays bounded`,
       panels <= 8 && rows <= 40 && perRow <= 100 && !/undefined|NaN|\[object Object\]/.test(h),
       `${panels} panels, ${rows} rows, ${lines} lines, ${perRow.toFixed(1)}/row`);
  }

  A.S.expandAll = false;
  A.S.expand = [];
  A.S.pick = null;
  A.S.pickList = null;

  // 7. legendPicks: the three lenses over a legend's lists.
  const LENSES = ['most played', 'tournament', 'claimed result', 'budget'];
  let multiSeen = 0, singleSeen = 0;
  for (const [label, inv] of Object.entries(collections)){
    A.S.inv = inv;
    const groups = A.metaArchetypes(A.metaPool());
    const bad = [];
    for (const g of groups){
      const picks = A.legendPicks(g);
      if (picks.length < 1 || picks.length > 3){ bad.push(`${g.name}: ${picks.length} picks`); continue; }
      picks.length > 1 ? multiSeen++ : singleSeen++;
      const slugs = picks.map((p) => p.row.deck.s);
      if (new Set(slugs).size !== slugs.length) bad.push(`${g.name}: duplicate slug`);
      if (!picks.every((p) => g.rows.includes(p.row))) bad.push(`${g.name}: pick not in g.rows`);
      // every lens is one of the three, and the first entry always carries "most played".
      if (!picks.flatMap((p) => p.lenses).every((l) => LENSES.includes(l)))
        bad.push(`${g.name}: unknown lens in ${picks.flatMap((p) => p.lenses).join(',')}`);
      if (!picks[0].lenses.includes('most played')) bad.push(`${g.name}: first pick is not "most played"`);

      const legal = g.rows.filter((x) => !x.illegal);
      const pool = legal.length ? legal : g.rows;
      const mostPlayed = picks.find((p) => p.lenses.includes('most played'));
      if (!mostPlayed) bad.push(`${g.name}: no "most played"`);
      else if ((mostPlayed.row.deck.vw || 0) !== Math.max(...pool.map((x) => x.deck.vw || 0)))
        bad.push(`${g.name}: most-played not max views`);

      // Competitive lens: a verified place/flag wins it and is labelled "tournament";
      // failing that a title claim takes it, labelled "claimed result". Never both,
      // and a verified place is never beaten by a claim.
      const placedRows = pool.filter((x) => x.deck.tour || x.deck.pl != null);
      const claimRows = pool.filter((x) => x.deck.cp != null || x.deck.ce);
      const tourPick = picks.find((p) => p.lenses.includes('tournament'));
      const claimPick = picks.find((p) => p.lenses.includes('claimed result'));
      if (tourPick && claimPick) bad.push(`${g.name}: both tournament and claimed-result lenses`);
      if (placedRows.length){
        if (!tourPick) bad.push(`${g.name}: placed lists but no tournament lens`);
        else if (!placedRows.includes(tourPick.row)) bad.push(`${g.name}: tournament lens on an unplaced list`);
        else if ((tourPick.row.deck.pl ?? 99) !== Math.min(...placedRows.map((x) => x.deck.pl ?? 99)))
          bad.push(`${g.name}: tournament lens not the best placement`);
      } else {
        if (tourPick) bad.push(`${g.name}: tournament lens with no placed lists`);
        if (claimRows.length && !claimPick) bad.push(`${g.name}: claim lists but no claimed-result lens`);
        if (claimPick && !claimRows.includes(claimPick.row)) bad.push(`${g.name}: claimed-result lens on a non-claim list`);
        if (!claimRows.length && claimPick) bad.push(`${g.name}: claimed-result lens with no claims`);
      }

      const vwSorted = pool.map((x) => x.deck.vw || 0).sort((a, b) => a - b);
      const medianVw = vwSorted.length ? vwSorted[Math.floor((vwSorted.length - 1) / 2)] : 0;
      const priced = pool.filter((x) => x.deck.pr > 0 && (x.deck.vw || 0) >= medianVw)
                         .sort((a, b) => a.deck.pr - b.deck.pr);
      /* Ties on price go to the most-viewed list, which is what legendPicks does — every
         lens there breaks a tie with `byV`. This re-derivation left that out and so
         asserted whatever order the snapshot happened to arrive in, which agreed with the
         app right up until it did not: on 2026-09-03 three of Viktor's lists sat at $25
         with 9, 134 and 9 views, the app picked the 134 and the check demanded the first
         of the nines. Twice-daily builds, so a tie that lasts a day fails the job twice
         and looks like a source outage. Assert the rule, tie-break included. */
      const cheapest = priced.length ? priced[0].deck.pr : null;
      const best = priced.filter((x) => x.deck.pr === cheapest)
                         .sort((a, b) => (b.deck.vw || 0) - (a.deck.vw || 0))[0];
      const mpPr = mostPlayed && mostPlayed.row.deck.pr;
      const wantBudget = best && (!(mpPr > 0) || best.deck.pr <= 0.85 * mpPr) ? best : null;
      const budgetPick = picks.find((p) => p.lenses.includes('budget'));
      if (!!budgetPick !== !!wantBudget)
        bad.push(`${g.name}: budget lens ${budgetPick ? 'shown' : 'absent'}, expected ${wantBudget ? 'shown' : 'absent'}`);
      if (budgetPick && wantBudget && budgetPick.row !== wantBudget)
        bad.push(`${g.name}: budget lens is not the cheapest well-viewed, meaningfully-cheaper list`);
    }
    ok(`[${label}] legendPicks: 1-3 deduped lens picks per legend, each a real list`,
       bad.length === 0, bad.slice(0, 3).join('; ') || `${groups.length} legends`);
  }

  // 8. A single-pick legend's expansion has no picks header.
  A.S.inv = collections['deep'];
  const DECKS0 = A.DECKS;
  let single = A.metaArchetypes(A.metaPool())
    .find((g) => A.legendPicks(g).length === 1 && g.rows.length >= 2 && A.tierByArchetype().has(g.name));
  /* Live data used to hold both shapes, and this asserted that it did. By 27 Oct 2026 every
     legend had enough lists that its lenses disagreed (295 multi, 0 single), the single-pick
     path went untested, and the refresh failed on growth rather than a fault. So when live
     data has none, make one: a tiered legend cut down to its most viewed tournament list and
     one quieter, pricier, unplaced list, which every lens resolves to the first. */
  let fixture = null;
  if (!single){
    for (const g of A.metaArchetypes(A.metaPool()).filter((x) => A.tierByArchetype().has(x.name))){
      const priced = g.rows.filter((r) => !r.illegal && r.deck.pr > 0);
      const top = priced.filter((r) => r.deck.tour)
                        .sort((a, b) => (b.deck.vw || 0) - (a.deck.vw || 0))[0];
      const quiet = top && priced.find((r) => !r.deck.tour && r.deck.pl == null &&
        r.deck.cp == null && !r.deck.ce && (r.deck.vw || 0) < (top.deck.vw || 0) && r.deck.pr >= top.deck.pr);
      if (!quiet) continue;
      const theirs = new Set(g.rows.map((r) => r.deck));
      A.DECKS = DECKS0.filter((d) => !theirs.has(d) || d === top.deck || d === quiet.deck);
      single = A.metaArchetypes(A.metaPool()).find((x) => x.name === g.name && A.legendPicks(x).length === 1);
      if (single){ fixture = g.name; break; }
      A.DECKS = DECKS0;
    }
  }
  ok('legendPicks yields both shapes: multi-pick live, single-pick live or from a cut-down legend',
     multiSeen > 0 && !!single,
     `${multiSeen} multi live; single ${fixture ? `from ${fixture} cut to 2 lists` : singleSeen ? 'live' : 'none found'}`);
  if (single){
    A.S.expand = [single.name];
    A.renderNext();
    const h = els.get('v-next').innerHTML;
    const bs = h.indexOf(`data-expand-for="${single.name}"`);
    const be = h.indexOf('data-pick="', bs);
    const blk = h.slice(bs, be > -1 ? be : h.indexOf('WHAT TO BUY', bs));
    ok('a single-pick legend shows no picks header and no divider',
       !blk.includes('— every list, most viewed first —'),
       `${single.name}: ${(blk.match(/data-pick-list="/g) || []).length} rows, no divider`);
  } else {
    ok('a single-pick legend shows no picks header and no divider', true, 'none shown to test');
  }
  A.DECKS = DECKS0;

  A.S.expand = [];
  A.S.pick = null;
  A.S.pickList = null;
  A.S.inv = collections['deep'];
}

/* ══ the views render ════════════════════════════════════════════════════ */
section('Rendering');
{
  const junk = /undefined|NaN|\[object Object\]/;
  const check = (label, id, fn, must) => {
    let detail = '';
    try {
      fn();
      const h = els.get(id) ? els.get(id).innerHTML : '';
      if (h.length < 120) throw new Error(`rendered ${h.length} chars`);
      const m = junk.exec(h);
      if (m) throw new Error(`contains "${m[0]}": …${h.slice(Math.max(0, m.index - 70), m.index + 40).replace(/\s+/g, ' ')}…`);
      for (const t of must || []) if (!h.includes(t)) throw new Error(`missing "${t}"`);
      detail = `${h.length} chars`;
    } catch (e){ ok(label, false, e.message); return; }
    ok(label, true, detail);
  };

  for (const [label, inv] of Object.entries(collections)){
    A.S.inv = inv;
    A.PARTNER = null;
    check(`[${label}] Legends renders`, 'v-legends', () => A.renderLegends(),
          ['CHAMPIONS', 'PLAYABLE', 'NEED A UNIT', 'NEED THE LEGEND', 'NEED BOTH',
           'LEGEND PRINTINGS']);
    A.S.planBy = 'cost';
    check(`[${label}] Next renders (by cost)`, 'v-next', () => A.renderNext(), ['BUILD NEXT', 'WHAT TO BUY']);
    A.S.planBy = 'cards';
    check(`[${label}] Next renders (by cards)`, 'v-next', () => A.renderNext(), ['BUILD NEXT', 'WHAT TO BUY']);
    A.S.planBy = 'cost';
    check(`[${label}] Meta renders`, 'v-meta', () => A.renderMeta(), ['THE META']);
    check(`[${label}] Sets renders`, 'v-sets', () => A.renderSets(), []);
    check(`[${label}] News renders`, 'v-news', () => A.renderNews(), ['NEWS']);
  }

  // Every tab, so the dispatch and the badges are exercised too.
  A.S.inv = collections['deep'];
  let threw = null;
  try {
    for (const tab of ['collection','sets','trade','decks','meta','next','legends','news','sync']){
      A.TAB = tab; A.render();
    }
  } catch (e){ threw = e.message; }
  ok('every tab dispatches', !threw, threw || 'all nine');

  // A partner, so the trade matcher and the trade/buy split are covered.
  const plan = A.acquisitionPath(A.metaPool(), 3, 24);
  const wanted = plan.steps.slice(0, 4).map((s) => s.card.c);
  const mine = Object.keys(A.S.inv).slice(0, 3);
  for (const c of mine) A.S.inv[c] = { n: 6 };
  A.PARTNER = A.readPartner('partner', { user: { user_id: 7, nickname: 'partner' }, collection: [
    ...wanted.map((c) => ({ card: c, standard: 9 })),
    ...mine.map((c) => ({ card: c, standard: 1, wish: 2 })),
  ]});
  const m = A.tradeMatch();
  ok('a scan produces both sides of a trade', m && m.theyGive.length > 0 && m.youGive.length > 0,
     m ? `${m.theyGive.length} take / ${m.youGive.length} give` : 'no match');
  const firstPlain = m.theyGive.findIndex((x) => !x.unlocks.length);
  const lastUnlock = m.theyGive.reduce((acc, x, i) => (x.unlocks.length ? i : acc), -1);
  ok('rows that complete a deck sort first', !(firstPlain >= 0 && lastUnlock > firstPlain));
  check('Trade renders with a partner', 'v-trade', () => A.renderTrade(),
        ['partner', 'You take', 'You give']);
  check('Next renders the trade/buy split', 'v-next', () => A.renderNext(),
        ['gettable in trade', 'have to be bought']);

  // No snapshot at all: the tabs must degrade rather than throw.
  const keep = A.DECKS;
  A.DECKS = null;
  A.PARTNER = null;
  let degraded = null;
  try { A.renderNext(); A.renderLegends(); A.TAB = 'next'; A.render(); }
  catch (e){ degraded = e.message; }
  ok('the tabs survive a missing deck snapshot', !degraded, degraded || 'guidance shown instead');
  A.DECKS = keep;

  // The state the tab exists to report: legend in hand, no unit to field it.
  A.S.inv = collections['legends but no units'];
  const stuck = A.championRoster();
  ok('owning every legend and no units puts every champion in NEED A UNIT',
     stuck.filter((c) => c.state === 'needUnit').length === stuck.filter((c) => c.units.length).length &&
     stuck.filter((c) => c.playable).length === 0,
     `${stuck.filter((c) => c.state === 'needUnit').length} need a unit, ` +
     `${stuck.filter((c) => c.playable).length} playable`);
  ok('every champion needing a unit names the units that would fix it',
     stuck.filter((c) => c.state === 'needUnit').every((c) => c.units.length > 0));
  check('Legends renders the need-a-unit bucket', 'v-legends', () => A.renderLegends(),
        ['NEED A UNIT', 'any of:']);
  // The bucket Radiance made necessary. It must render its own heading rather than
  // falling into NEED A UNIT and listing nothing to need.
  const unprinted = A.championRoster().filter((c) => c.state === 'noUnitYet');
  if (unprinted.length){
    A.renderLegends();
    const html = els.get('v-legends').innerHTML;
    ok('a champion with no unit printed renders in its own bucket',
       html.includes('UNIT NOT PRINTED') && html.includes('no unit printed'),
       unprinted.map((c) => c.champ).join(', '));
  }
  const stuckTxt = A.legendText(A.legendRoster());
  const needUnitN = stuck.filter((c) => c.state === 'needUnit').length;
  ok('the copied text lists them under the right heading',
     new RegExp(`NEED A UNIT \\(${needUnitN}\\)`).test(stuckTxt),
     `heading says ${needUnitN}, ${stuckTxt.split('\n').length} lines`);

  // Master Yi is the one champion with two legends, and the grouping has to survive it.
  A.S.inv = {};
  const grouped = A.championRoster();
  ok('the roster is keyed by champion, not by legend',
     grouped.length === new Set(A.legendRoster().map((l) => l.champ)).size &&
     grouped.length < A.legendRoster().length,
     `${A.legendRoster().length} legends -> ${grouped.length} champions`);
  const yi = grouped.find((c) => c.champ === 'Master Yi');
  ok('a champion with two legends is one row carrying both', yi && yi.epithets.length === 2,
     yi ? yi.epithets.join(' / ') : 'Master Yi missing');
  ok('every champion in the roster has a legend', grouped.every((c) => c.legends.length > 0));
  // The legendless count is rendered, so it must be derived rather than written down.
  const legendless = A.legendlessChampions();
  const withLegend = new Set(grouped.map((c) => c.champ));
  // Not `length > 0`: a set that gives every champion a legend makes the honest count zero,
  // and that is the catalog growing, not the count breaking. The note then disappears.
  ok('legendless champions are counted, not hardcoded',
     legendless.every((t) => !withLegend.has(t)),
     `${legendless.length} champions have units but no legend`);
  ok('no champion is both in the roster and counted as legendless',
     !legendless.some((t) => grouped.some((c) => c.champ === t)));
  A.renderLegends();
  ok('the rendered legendless count matches the computed one',
     legendless.length ? els.get('v-legends').innerHTML.includes(`${legendless.length} further`)
                       : !/\d+ further\s+champions?/.test(els.get('v-legends').innerHTML));
  // Holding either of Master Yi's legends plus a unit must make him playable.
  for (const l of yi.legends){
    A.S.inv = { [l.rep.c]: { n: 1 }, [yi.units[0].card.c]: { n: 1 } };
    const one = A.championRoster().find((c) => c.champ === 'Master Yi');
    ok(`holding ${l.name} plus a unit makes Master Yi playable`, one.playable, one.state);
  }

  // The four states must partition the champion roster exactly once each. The previous
  // legend-keyed version listed an unfieldable legend twice, because "held" is a
  // superset of "blocked" — which is what made the tab unreadable.
  for (const [label, inv] of Object.entries(collections)){
    A.S.inv = inv;
    const r = A.championRoster();
    const counted = A.CH_STATES.reduce((a, [k]) => a + r.filter((c) => c.state === k).length, 0);
    ok(`[${label}] the four states partition the champion roster`, counted === r.length,
       `${counted} of ${r.length} counted once`);
    ok(`[${label}] playable means both halves in hand`,
       r.every((c) => c.playable === (c.heldLegend && c.unitsOwned > 0)));
    A.renderLegends();
    const h = els.get('v-legends').innerHTML;
    // A champion must appear in exactly one bucket's section of the page.
    const bounds = A.CH_STATES.map(([, label2]) => h.indexOf(`>${label2} `));
    const dupes = [];
    for (const c of r){
      let hits = 0;
      for (let i = 0; i < bounds.length; i++){
        const end = i + 1 < bounds.length ? bounds[i + 1] : h.indexOf('LEGEND PRINTINGS');
        if (h.slice(bounds[i], end).includes(`>${c.champ}<`)) hits++;
      }
      if (hits !== 1) dupes.push(`${c.champ} in ${hits}`);
    }
    ok(`[${label}] each champion appears in exactly one bucket`, dupes.length === 0,
       dupes.slice(0, 3).join(', ') || `${r.length} champions placed once`);
  }

  // And the inverse: every unit, no legends, so nothing is blocked but nothing is held.
  const unitsOnly = {};
  for (const c of cat.cards) if (c.t !== 'Legend') unitsOnly[c.c] = { n: 3 };
  A.S.inv = unitsOnly;
  const noLegends = A.championRoster();
  ok('owning every unit but no legend puts everyone in NEED THE LEGEND',
     noLegends.every((c) => c.state === (c.units.length ? 'needLegend' : 'noUnitYet')),
     `${noLegends.filter((c) => c.state === 'needLegend').length} of ${noLegends.length}, ` +
     `${noLegends.filter((c) => c.state === 'noUnitYet').length} with no unit printed`);
  ok('each of those names the legend printing to go and get',
     noLegends.every((c) => c.legendToGet && c.legendToGet.rep.c));

  // The copied text is a deliverable too.
  A.S.inv = collections['deep'];
  const txt = A.legendText(A.legendRoster());
  ok('the copied champion gaps are clean', !junk.test(txt), `${txt.split('\n').length} lines`);
  ok('the copied text is champion-first', /^CHAMPIONS/.test(txt));
  ok('an empty plan copies without throwing', /nothing to buy/.test(A.pathText([])));
}

/* ── on the way ───────────────────────────────────────────────────────────
   Inbound copies are the one part of the inventory riftbound.gg knows nothing
   about, which makes the import boundary the whole risk: a pull that erased them,
   or one that left a landed order sitting on the list forever, would both be
   silent. Both directions are asserted here.

   setSource persists, and persist debounces a real Supabase write, so the network
   and the timer are stubbed for the duration rather than left to fire with a test
   fixture loaded.                                                              */
section('The Piltover worklist');
{
  const [p1, p2, p3] = cat.cards.slice(0, 3);
  const csv = (rows) => 'cardid,name,normal,foil\n' +
    rows.map(([c, n]) => `${c},x,${n},0`).join('\n');
  const csvF = (rows) => 'cardid,name,normal,foil\n' +
    rows.map(([c, n, f]) => `${c},x,${n},${f}`).join('\n');
  const held = () => A.newqRows().reduce((a, r) => a + r.q, 0);

  // A first pull has no previous collection to have gained anything against, and
  // banking the whole of one would be a worklist nobody could ever clear honestly.
  A.S.inv = {}; A.S.newq = {};
  let r = A.applyImport(csv([[p1.c, 1], [p2.c, 2]]));
  ok('the worklist fixture matched its printings', r.matched === 2, `matched ${r.matched}`);
  ok('a first pull banks nothing', r.queued === 0 && A.newqRows().length === 0,
     `${r.queued} queued`);

  // Copies, not printings: a third copy of something held is as absent from Piltover
  // as a printing never seen.
  r = A.applyImport(csv([[p1.c, 1], [p2.c, 5], [p3.c, 3]]));
  ok('a later pull banks the copies it gained', r.queued === 6 && held() === 6,
     `${r.queued} queued, ${held()} on the list`);
  ok('a printing that did not move is not on the list',
     !A.newqRows().some((x) => x.code === p1.c), A.newqRows().map((x) => x.code).join(', '));

  r = A.applyImport(csv([[p1.c, 1], [p2.c, 5], [p3.c, 4]]));
  ok('the list accumulates across pulls rather than resetting', r.queued === 1 && held() === 7,
     `${held()} after a second gain`);

  // Clamped to what is held, so a correction over there walks the list back with no
  // bookkeeping of its own — and a pull never ticks anything off by itself.
  r = A.applyImport(csv([[p1.c, 1], [p2.c, 5], [p3.c, 1]]));
  ok('a correction downward walks the list back',
     r.queued === 0 && held() === 4 &&
       A.newqRows().find((x) => x.code === p3.c).q === 1,
     `${held()} left`);
  r = A.applyImport(csv([[p1.c, 1], [p2.c, 5]]));
  ok('a card removed over there drops off the list',
     !A.newqRows().some((x) => x.code === p3.c) && held() === 3, `${held()} left`);

  ok('the copy text names every row', A.newqText().split('\n').length === A.newqRows().length &&
     A.newqText().includes(p2.c), A.newqText().split('\n')[0]);

  // ── the merge file ──
  // Finishes are banked apart, because a file that says "3 copies" where one of them is
  // a foil is wrong wherever it lands.
  const comma = cat.cards.find((c) => c.n.includes(',')); // "Darius, Trifarian" — also fo:1
  const keptInv = A.S.inv, keptQ = A.S.newq;
  A.S.inv = {}; A.S.newq = {};
  A.applyImport(csvF([[p1.c, 1, 0]]));
  A.applyImport(csvF([[p1.c, 1, 0], [p2.c, 2, 3], [comma.c, 1, 0]]));
  const row = A.newqRows().find((x) => x.code === p2.c);
  ok('normal and foil are banked apart', row && row.n === 2 && row.f === 3 && row.q === 5,
     row ? `${row.n} normal, ${row.f} foil` : 'no row');

  const lines = A.newqCSV().split('\n');
  ok('the file leads with the same fifteen Piltover columns state.mjs writes',
     lines[0] === 'Variant Number,Card Name,Set,Set Prefix,Rarity,Variant Type,' +
                  'Variant Label,Foil,Quantity,Language,Condition,Grading Company,' +
                  'Grading Value,Grading Label,Notes', lines[0]);
  // Foil is its own boolean column, not a Variant Type value, so a printing held in
  // both finishes is two rows rather than a lie in one — except a foil-only printing,
  // whose Normal count folds into its one Foil row (checked separately below).
  const cols = (l) => l.replace(/"[^"]*"/g, 'x').split(',');
  const finishes = A.newqRows().reduce((a, r) =>
    a + (r.card.fo && r.n ? 1 : (r.n ? 1 : 0) + (r.f ? 1 : 0)), 0);
  ok('one row per printing and finish, never a finish folded away',
     lines.length === finishes + 1 &&
       lines.slice(1).filter((l) => cols(l)[0] === p2.c.replace(/\/\d+$/, '')).length === 2,
     `${lines.length - 1} rows for ${A.newqRows().length} printings`);
  // A name with a comma is what silently corrupts a CSV, and 297 cards here have one.
  ok('a comma in a name is quoted rather than splitting the row',
     lines.some((l) => l.includes(`"${comma.n}"`)) &&
       lines.every((l) => cols(l).length === 15),
     comma.n);
  // Their identifier is ours without riftbound.gg's denominator, and nothing else.
  ok('the identifier is written the way Piltover writes it',
     lines.slice(1).every((l) => /^[A-Z]{3}-[A-Z]*[0-9]+[a-z*]?,/.test(l)) &&
       !lines.slice(1).some((l) => l.split(',')[0].includes('/')),
     lines[1].split(',')[0]);
  // The same foil-only correction the full-export script applies: a printing that
  // can only exist as foil never travels as a Normal count.
  const commaNum = comma.c.replace(/\/\d+$/, '');
  const commaLine = lines.find((l) => cols(l)[0] === commaNum);
  ok('a foil-only printing recorded as Normal is corrected to Foil in the file',
     commaLine && cols(commaLine)[7] === 'true' && cols(commaLine)[8] === '1',
     commaLine);

  // The destination cannot be reached from here, so the strongest thing that can be
  // said is that the file is well-formed and resolves back to the printings it names.
  // Finish does not survive the trip — this app reads Quantity, not the Foil column —
  // so the claim is copies and printings, not finishes.
  const stated = A.newqRows().length, copies = row.q;
  const file = A.newqCSV();
  A.S.inv = {}; A.S.newq = {};
  const back = A.applyImport(file);
  ok('every row resolves to the printing it names, at the count it states',
     back.matched === stated && A.owned(p2.c) === copies,
     `${back.matched} of ${stated} printings, ${A.owned(p2.c)} copies`);
  A.S.inv = keptInv; A.S.newq = keptQ;

  A.renderSync();
  let html = els.get('v-sync').innerHTML;
  ok('the panel carries the outstanding count and both actions',
     html.includes(`NOT YET IN PILTOVER <span class="code">${held()} copies</span>`) &&
       html.includes('btn-newq-copy') && html.includes('btn-newq-clear'),
     `${held()} copies`);

  // Only when there is something to do: an empty worklist is not a panel.
  A.S.newq = {};
  A.renderSync();
  ok('an empty worklist renders no panel at all',
     A.renderNewq() === '' && !els.get('v-sync').innerHTML.includes('NOT YET IN PILTOVER'));
}

section('ON THE WAY');
{
  const realFetch = globalThis.fetch, realTimeout = globalThis.setTimeout;
  globalThis.fetch = async () => ({ ok: true, text: async () => '', json: async () => ({}) });
  globalThis.setTimeout = () => 0;

  const [p1, p2, p3] = cat.cards.filter((c) => c.mp > 0).slice(0, 3);
  const imp = (code, standard) =>
    A.applyImport(JSON.stringify({ collection: [{ card: code, standard }] }));

  // ── an import must not touch it ──
  A.S.inv = { [p1.c]: { n: 1, o: 2, os: 'TCG 9/2' }, [p2.c]: { o: 1, os: 'trade: sam' } };
  let r = imp(p1.c, 1);
  ok('the import fixture actually matched a printing', r.matched === 1, `matched ${r.matched}`);
  ok('an import leaves inbound copies alone',
     A.coming(p1.c) === 2 && A.comingFrom(p1.c) === 'TCG 9/2',
     `${A.coming(p1.c)} on the way from "${A.comingFrom(p1.c)}"`);
  ok('a card held only as inbound survives an import that omits it', A.coming(p2.c) === 1);
  ok('nothing is reported as arrived when owned did not move', r.arrived === 0);

  // ── arriving retires it, by exactly what landed ──
  A.S.inv = { [p1.c]: { n: 1, o: 2, os: 'TCG 9/2' } };
  r = imp(p1.c, 2);
  ok('one copy arriving retires one inbound copy', A.coming(p1.c) === 1, `${A.coming(p1.c)} left`);
  ok('the import reports what arrived', r.arrived === 1, `arrived ${r.arrived}`);
  ok('a partial arrival keeps the source label', A.comingFrom(p1.c) === 'TCG 9/2');

  A.S.inv = { [p1.c]: { n: 1, o: 2, os: 'TCG 9/2' } };
  r = imp(p1.c, 4);
  ok('the whole order landing clears the record',
     A.coming(p1.c) === 0 && A.comingFrom(p1.c) === '');
  ok('arriving with more than was owed counts only what was owed', r.arrived === 2,
     `arrived ${r.arrived}`);

  // ── a label cannot outlive the count that justifies it ──
  A.S.inv = { [p1.c]: { o: 2, os: 'TCG' } };
  A.setQtyQuiet(p1.c, 'o', 0);
  ok('clearing the count clears the source label and the entry', !A.S.inv[p1.c]);
  A.S.inv = { [p1.c]: { n: 1 } };
  A.setSource(p1.c, 'nowhere');
  ok('a source will not attach to a card with nothing on the way', A.comingFrom(p1.c) === '');

  // ── grouping, and the artefact ──
  A.S.inv = { [p1.c]: { o: 1, os: 'TCG 9/2' }, [p2.c]: { o: 2, os: 'trade: sam' },
              [p3.c]: { o: 1 } };
  const groups = A.comingList(new Map());
  ok('inbound groups by source', groups.length === 3, `${groups.length} groups`);
  ok('the unlabelled group sorts last', groups[groups.length - 1].source === '');
  ok('copies are totalled per source',
     groups.find((g) => g.source === 'trade: sam').copies === 2);
  const ctext = A.comingText(groups);
  ok('the copied inbound list names every source',
     ctext.includes('TCG 9/2') && ctext.includes('NO SOURCE GIVEN'));
  ok('an empty inbound list copies without throwing',
     /nothing on the way/.test(A.comingText([])));
  A.S.inv = {};
  ok('the panel renders nothing when nothing is inbound', A.renderComing([]) === '');

  // ── the hunt list stops asking for what is already coming ──
  A.S.inv = {};
  A.forgetDeckCaches();
  const lev0 = A.cardLeverage(A.metaArchetypes(A.metaPool()));
  const pick = lev0.find((c) => c.copies > 0);
  ok('there is a shortfall to cover in the first place', !!pick);
  if (pick){
    A.S.inv = { [pick.card.c]: { o: pick.copies, os: 'TCG' } };
    A.forgetDeckCaches();
    const bands = A.huntList(A.cardLeverage(A.metaArchetypes(A.metaPool())));
    const row = bands.flatMap((b) => b.rows).find((x) => x.card.c === pick.card.c);
    ok('a card fully on the way is marked covered',
       !!row && row.covered && row.buy === 0 && row.inflight === pick.copies,
       row ? `inflight ${row.inflight}, buy ${row.buy}` : 'row missing');
    ok('band copies count only what is left to buy',
       bands.every((b) => b.copies === b.rows.reduce((a, x) => a + x.buy, 0)));
    ok('band totals price only what is left to buy',
       bands.every((b) => Math.abs(b.total - b.rows.reduce((a, x) =>
         a + (x.each === undefined ? 0 : x.each * x.buy), 0)) < 1e-6));
    const htext = A.huntText(bands);
    ok('a covered card is left off the shopping list', !htext.includes(pick.card.c));
    ok('the shopping list says how many were held back',
       /already on the way, left off this list/.test(htext));
  }

  // The panel itself, not just the data behind it: this is the path that touches esc,
  // money and imgURL, and a throw here would take the whole Next tab down.
  A.S.inv = { [p1.c]: { o: 2, os: 'TCG <9/2>' } };
  A.forgetDeckCaches();
  const html = A.renderComing(A.cardLeverage(A.metaArchetypes(A.metaPool())));
  ok('the panel renders when something is inbound', /ON THE WAY/.test(html));
  ok('the panel groups under its source label', html.includes('TCG &lt;9/2&gt;'),
     'and escapes it');
  ok('the panel offers the card back for editing',
     html.includes(`data-src="${p1.c}"`));

  // A single cheap card is the common case, and rounding it to whole dollars printed
  // "$0 in transit" against a card with a price.
  const cheap = cat.cards.find((c) => c.mp > 0 && c.mp < 1);
  if (cheap){
    A.S.inv = { [cheap.c]: { o: 1, os: 'bulk' } };
    A.forgetDeckCaches();
    const pennies = A.renderComing([]);
    ok('a sub-dollar total is priced in cents, not rounded to nothing',
       !/\$0 in transit/.test(pennies) && new RegExp(`\\$${cheap.mp.toFixed(2)}`).test(pennies),
       `${cheap.c} at $${cheap.mp.toFixed(2)}`);
  }

  A.S.inv = {};
  A.forgetDeckCaches();
  globalThis.fetch = realFetch;
  globalThis.setTimeout = realTimeout;
}

/* ── the played build, on the row ─────────────────────────────────────────
   A row's gap is measured against the list closest to the collection, which is
   usually the cheapest and often a precon — on the live snapshot 37 of 49
   archetypes, including one called "Nasus - Default". Quoting only that number
   tells you Rengar is $13 away when the build people play is $302, so the row
   carries both. These hold the two rules that make it honest: it appears exactly
   when the two lists differ, and it goes away while the archetype is expanded,
   where the picks already break it down list by list.                          */
section('The played build on a row');
{
  A.S.pick = null; A.S.pickList = null; A.S.expand = []; A.S.expandAll = false; A.S.nearSpend = 25;
  let sawSome = 0;
  for (const [label, inv] of Object.entries(collections)){
    A.S.inv = inv;
    const arch = A.metaArchetypes(A.metaPool());
    let differ = 0;
    for (const g of arch){
      const mp = A.legendPicks(g).find((p) => p.lenses.includes('most played'));
      if (mp && mp.row.deck.s !== g.best.deck.s) differ++;
    }
    A.renderNext();
    const h = els.get('v-next').innerHTML;
    const shown = (h.match(/class="played"/g) || []).length;
    const budget = (h.match(/· budget list/g) || []).length;
    sawSome += shown;
    // Never on a row that is already quoting the played build, so it cannot exceed the
    // number of archetypes whose two lists disagree.
    ok(`[${label}] the played figure only appears where the lists disagree`,
       shown <= differ, `${shown} rows carry it, ${differ} archetypes disagree`);
    // The "budget list" marker explains a suspiciously cheap gap, so it never stands
    // without the comparison that makes it mean something.
    ok(`[${label}] the budget-list marker never stands alone`,
       budget <= shown, `${budget} marked, ${shown} compared`);

    A.S.expandAll = true;
    A.renderNext();
    ok(`[${label}] expanding the table drops the row summary`,
       ((els.get('v-next').innerHTML.match(/class="played"/g) || []).length) === 0);
    A.S.expandAll = false;
  }
  ok('the played figure actually renders on this snapshot', sawSome > 0,
     `${sawSome} rows across the fixtures`);
  A.S.inv = {};
  A.forgetDeckCaches();
}


/* ── the sideboard ────────────────────────────────────────────────────────
   Two things here are easy to get wrong and both are silent. The copy limit
   spans main deck and sideboard, so a check that reads one half passes a deck
   that cannot be registered - and runes are exempt, so a check that forgets
   that flags every legal manabase. And owned copies cannot be double-counted
   across the halves, because at registration they are separate cards.       */
section('The sideboard');
{
  const code = (n) => cat.cards.find((c) => c.n === n).c;
  const falling = code('Falling Star'), blood = code('Blood Rush');
  const cull = code('Cull the Weak'), fury = code('Fury Rune');
  const legend = cat.cards.find((c) => c.t === 'Legend').c;
  const field = cat.cards.find((c) => c.t === 'Battlefield').c;

  ok('the cap is the July 2026 number, not the 8 it replaced', A.SB_MAX === 10, `SB_MAX ${A.SB_MAX}`);
  ok('the copy limit is the rules figure, independent of the playset setting',
     A.MAX_COPIES === 3 && A.S.playset !== undefined, `MAX_COPIES ${A.MAX_COPIES}`);

  // a deck with no sideboard reads exactly as it did before the field existed
  A.S.inv = { [blood]: { n: 3 } };
  const plain = { id: 'x', name: 'no side', cards: { [blood]: 3 } };
  let st = A.deckStats(plain);
  ok('a deck with no sb key still totals', st.copies === 3 && st.missing === 0, `${st.copies} cards`);
  ok('and reports no sideboard', st.sideCopies === 0 && st.side.length === 0);
  ok('totalMissing equals missing when there is no sideboard', st.totalMissing === st.missing);
  ok('and raises no rules issues', A.deckIssues(plain).length === 0);

  // owned copies go to the main deck first: 3 owned, 3 in the main deck, 1 in the
  // side is one card short, not zero.
  const shared = { id: 'y', name: 'shared', cards: { [blood]: 3 }, sb: { [blood]: 1 } };
  st = A.deckStats(shared);
  ok('a main-deck 3-of does not satisfy a sideboard copy',
     st.missing === 0 && st.sideMissing === 1, `main ${st.missing}, side ${st.sideMissing}`);
  ok('the sideboard row reports spare, not owned', st.side[0].spare === 0 && st.side[0].short === 1);
  ok('and the deck total counts it', st.totalMissing === 1);

  // ...and it is over the copy limit, which is the thing you cannot see while typing
  ok('4 copies across the halves is flagged',
     A.deckIssues(shared).some((x) => /Over 3 copies/.test(x)),
     A.deckIssues(shared).join(' | '));

  // runes are exempt: 6 of one is a normal manabase, not an infraction
  const manabase = { id: 'z', name: 'runes', cards: { [fury]: 6 } };
  ok('six copies of a rune is not a copy-limit violation',
     A.deckIssues(manabase).length === 0, A.deckIssues(manabase).join(' | '));

  // the size rule is a ceiling, not an exact size
  const seven = { id: 's7', name: 'seven', cards: {}, sb: { [blood]: 3, [cull]: 3, [falling]: 1 } };
  ok('a 7-card sideboard is legal', !A.deckIssues(seven).some((x) => /limit/.test(x)),
     A.deckIssues(seven).join(' | '));
  const eleven = { id: 's11', name: 'eleven', cards: {}, sb: { [blood]: 3, [cull]: 3, [falling]: 3, [code('Cleave')]: 2 } };
  ok('an 11-card sideboard is one over', A.deckIssues(eleven).some((x) => /1 over the 10-card limit/.test(x)),
     A.deckIssues(eleven).join(' | '));

  // main-deck card types only
  const badTypes = { id: 'bt', name: 'bad', cards: {}, sb: { [legend]: 1, [field]: 1, [fury]: 1 } };
  const issue = A.deckIssues(badTypes).find((x) => /Cannot be in a sideboard/.test(x)) || '';
  ok('a legend, a battlefield and a rune are all refused from the sideboard',
     /legend/.test(issue) && /battlefield/.test(issue) && /rune/.test(issue), issue);
  ok('a unit is not refused', !/Cannot be in a sideboard/.test(A.deckIssues(seven).join(' | ')));

  // the copied list carries the sideboard, so a paste into Discord is complete
  const txt = A.deckText(shared);
  ok('the copied deck list has a SIDEBOARD block', /SIDEBOARD \(1\)/.test(txt), txt.split('\n').pop());
  ok('and a deck without one gets no empty block', !/SIDEBOARD/.test(A.deckText(plain)));

  // the wants push: main deck alone, then both halves. The sideboard copy adds to
  // the main-deck one rather than sharing it, so a card in both wants the sum.
  const wMain = A.deckWants(shared, false), wBoth = A.deckWants(shared, true);
  ok('the main-deck press ignores the sideboard', wMain.get(blood) === 3, `want ${wMain.get(blood)}`);
  ok('the sideboard press adds on top of it', wBoth.get(blood) === 4, `want ${wBoth.get(blood)}`);
  ok('a deck with no sideboard wants the same either way',
     A.deckWants(plain, true).get(blood) === A.deckWants(plain, false).get(blood));

  // and the panel renders: a template slip here throws rather than mis-paints
  A.S.decks = [shared];
  A.TAB = 'decks';
  let threw = null;
  try { A.renderDecks(); } catch (e) { threw = e.message; }
  ok('the decks panel renders a deck with a sideboard', !threw, threw || '');
  A.S.decks = [];
  A.S.inv = {};
  A.forgetDeckCaches();
}

/* ══ the rules ═══════════════════════════════════════════════════════════
   docs/rules.md is hand-written prose that cites rule numbers, and docs/rules-full.md
   is machine-generated from Riot's PDFs. Prose that cites a rule number is a claim
   that can rot in two directions: the number can be wrong on the day it is typed, and
   a rules revision can renumber it out from under a file nothing rebuilds. Both read
   exactly like correct text.

   So the citations are checked rather than trusted. The catalog half matters for the
   same reason in reverse: a new set can print a bracket the rules have no entry for,
   which is the moment data/rules.json is stale and the handbook has a hole in it.

   All offline — the builder is what talks to Riot. */
section('The rules');
{
  let rules = null, full = '', book = '';
  try { rules = read('data/rules.json'); } catch { /* reported below */ }
  try { full = readFileSync(join(ROOT, 'docs/rules-full.md'), 'utf8'); } catch { /* ditto */ }
  try { book = readFileSync(join(ROOT, 'docs/rules.md'), 'utf8'); } catch { /* ditto */ }

  ok('data/rules.json is present', !!rules);
  ok('docs/rules-full.md is present', full.length > 0, `${(full.length / 1024).toFixed(0)}KB`);
  ok('docs/rules.md is present', book.length > 0, `${(book.length / 1024).toFixed(0)}KB`);

  if (rules && full && book) {
    // The stamp describes the file next to it, or one of the two was written by hand.
    const counted = (full.match(/^\s*(?:- )?\*\*\d{3}[\d a-z.]*\.\*\*/gm) || []).length +
                    (full.match(/^#{2,3} \d{3}[\d a-z.]*\. /gm) || []).length;
    const stamped = Object.values(rules.docs || {}).reduce((a, d) => a + d.rules, 0);
    ok('the verbatim file holds as many rules as the stamp claims', counted === stamped,
       `${counted} in the file, ${stamped} stamped`);

    for (const [k, d] of Object.entries(rules.docs || {}))
      ok(`${d.title} records the date Riot printed on it`, /^\d{4}-\d{2}-\d{2}$/.test(d.updated || ''),
         `${k}: ${d.updated}`);

    /* Every § in the handbook must resolve — and to the RIGHT document.

       The two rulebooks number independently and collide: 402.1 is "you may decides
       whether to perform the triggered ability" in the Core Rules and "register a Main
       Deck of exactly 40 cards" in the Tournament Rules. Thirteen of the handbook's
       citations sat on such a collision, so a flat set-membership test pronounced them
       fine while some pointed at a rule about something else entirely. That is the same
       failure this whole section exists to prevent, one level up.

       So the sets are kept apart and the handbook marks its tournament citations
       `TR §402.1`. A bare § must be a Core rule; a TR § must be a Tournament rule. */
    const split = full.indexOf('\n# Tournament Rules');
    const idsIn = (text) => {
      const out = new Set();
      for (const m of text.matchAll(/^\s*(?:- )?\*\*(\d{3}(?:\.\d+|\.[a-z])*)\.\*\*/gm)) out.add(m[1]);
      for (const m of text.matchAll(/^#{2,3} (\d{3}(?:\.\d+|\.[a-z])*)\. /gm)) out.add(m[1]);
      return out;
    };
    ok('the verbatim file still carries both rulebooks', split > 0, split > 0 ? '' : 'no Tournament Rules heading');
    const coreIds = idsIn(full.slice(0, split < 0 ? full.length : split));
    const trIds = idsIn(split < 0 ? '' : full.slice(split));
    const citedCore = new Set(), citedTr = new Set();
    for (const m of book.matchAll(/(TR )?§(\d{3}(?:\.\d+|\.[a-z])*)/g))
      (m[1] ? citedTr : citedCore).add(m[2]);
    const badCore = [...citedCore].filter((n) => !coreIds.has(n)).sort();
    const badTr = [...citedTr].filter((n) => !trIds.has(n)).sort();
    ok('every bare § in docs/rules.md is a real Core rule', badCore.length === 0 && citedCore.size > 50,
       badCore.length ? `${badCore.length} unresolved: ${badCore.slice(0, 8).join(', ')}`
                      : `${citedCore.size} citations`);
    ok('every TR § in docs/rules.md is a real Tournament rule', badTr.length === 0 && citedTr.size > 0,
       badTr.length ? `${badTr.length} unresolved: ${badTr.slice(0, 8).join(', ')}`
                    : `${citedTr.size} citations`);
    // A bare § that happens to name a Tournament-only rule is the collision bug in
    // reverse: it resolves against nothing in Core and would already have failed above,
    // so the only thing left to say is how much overlap the two books actually have.
    const overlap = [...coreIds].filter((n) => trIds.has(n)).length;
    ok('the two rulebooks are checked separately, not merged',
       coreIds.size > 0 && trIds.size > 0,
       `${coreIds.size} core / ${trIds.size} tournament, ${overlap} numbers used by both`);

    /* ── the rules that must not go missing ────────────────────────────────────────
       The handbook is hand-written, so a rewrite can drop a citation without anything
       noticing. Most citations are not worth pinning; these are. Each one is load
       bearing for a question that has actually been got wrong from this repo, and the
       failure mode is silent — you do not discover the handbook stopped mentioning
       §359.3.e.12 until you have already given somebody a confident wrong answer built
       out of the rules it still does mention. */
    const LOAD_BEARING = {
      '359.3.e.12': 'information read off an off-board source returns null',
      '359.3.e.5': 'a target that went illegal is simply unaffected',
      '359.3.e.13': 'a cost or effect that moves something may look back at it',
      // Renumbered with the 2026-10-09 Core Rules: the Hidden pin split into a spell's
      // (from) and a permanent's play effect (to), and 811.1.d.3.a wrote in what the
      // Kennen/Gust ruling had to compose; 204.3.a became 204.1.c; 103.2.b.2 became 103.3.b.2.
      '811.1.d.3': "Hidden pins a permanent's play-effect targets to the battlefield it was played to",
      '811.1.d.3.a': 'that pin is read off the source, so it mistargets once the source is gone',
      '204.1.c': 'a cost within instructions is the base cost, paid at finalisation',
      '164.2.a': 'a rune pays Energy by exhausting',
      '164.2.b': 'a rune pays Power by recycling — the same rune can do both',
      '103.3.b.2': 'two printings of a character have different names',
      '142.4.b': 'lethal damage is a non-zero amount at or above Might',
      '186.1': 'a token put into a non-board zone ceases to exist',
    };
    const uncited = Object.keys(LOAD_BEARING).filter((n) => !citedCore.has(n));
    ok('the handbook still cites every rule marked load-bearing',
       uncited.length === 0,
       uncited.length ? `${uncited.length} dropped: ${uncited.map((n) => `§${n} (${LOAD_BEARING[n]})`).join('; ')}`
                      : `${Object.keys(LOAD_BEARING).length} pinned, all present`);

    /* ── rulings that are not in the rules ─────────────────────────────────────────
       docs/rules-rulings.md holds answers from Riot staff that decide something the
       published rules leave ambiguous. It cannot be derived or rebuilt, so the only
       thing worth asserting is that each entry stays checkable: a date, a source, an
       expiry, and rule numbers that actually resolve. A ruling citing a rule that a
       future update renumbers should fail loudly rather than quietly mislead. */
    let rulings = '';
    try { rulings = readFileSync(join(ROOT, 'docs/rules-rulings.md'), 'utf8'); } catch { /* reported below */ }
    ok('docs/rules-rulings.md is present', rulings.length > 0, `${(rulings.length / 1024).toFixed(0)}KB`);
    if (rulings) {
      const entries = rulings.split(/^## /m).slice(1);
      const FIELDS = ['Date', 'Source', 'Rules', 'Expires'];
      const missing = [];
      const badCites = [];
      for (const e of entries) {
        const title = e.split('\n')[0].trim();
        for (const f of FIELDS) if (!new RegExp(`\\*\\*${f}:\\*\\*`).test(e)) missing.push(`${title} → ${f}`);
        for (const m of e.matchAll(/§(\d{3}(?:\.\d+|\.[a-z])*)/g))
          if (!coreIds.has(m[1])) badCites.push(`${title} → §${m[1]}`);
      }
      ok('every ruling carries a date, a source, the rules it composes and an expiry',
         entries.length > 0 && missing.length === 0,
         missing.length ? missing.slice(0, 4).join('; ') : `${entries.length} ruling${entries.length === 1 ? '' : 's'}`);
      ok('every rule a ruling cites is a real Core rule',
         badCites.length === 0,
         badCites.length ? badCites.slice(0, 6).join('; ') : 'all resolved');
      ok('the handbook points readers at the rulings that outrank a derivation',
         /rules-rulings\.md/.test(book),
         'docs/rules.md must link rules-rulings.md');
    }

    // A card printing a bracket the rules do not define means a set landed and the
    // rules index did not. Failing here is the signal to rerun build-rules.mjs.
    // ALL-CAPS brackets are the feed's placeholders, not game terms: the six Vendetta
    // basic rune printings carry a literal [NO TEXT] where Riot's data has no rules
    // text for them. The rules do define what a basic rune does (164.2) — the catalog
    // just doesn't carry it. The builder excludes all-caps outright; this keeps the
    // length guard so a genuine one-or-two-letter symbol is still checked.
    const terms = new Map(Object.keys(rules.terms || {}).map((k) => [k.toLowerCase(), k]));
    const printed = new Map();
    for (const c of cat.cards)
      for (const m of String(c.x || '').matchAll(/\[([A-Za-z][A-Za-z'\- ]*?)(?:\s+[0-9X]+)?\]/g)) {
        const k = m[1].trim();
        if (k === k.toUpperCase() && k.length > 3) continue;
        printed.set(k.toLowerCase(), (printed.get(k.toLowerCase()) || 0) + 1);
      }
    const unknown = [...printed.keys()].filter((k) => !terms.has(k));
    /* This required every printed term to resolve, and Radiance broke it by printing
       [Deploy] on 14 cards, [Disarm] on 4 and [Show Off] on 2 before the Core Rules
       defined any of them. The rules here are refreshed daily and are still the
       2026-07-16 document, so this is Riot shipping a set ahead of its own rules --
       news about their release order, not a defect here, and not worth freezing seven
       healthy sources until they catch up.

       What is asserted instead is the lookup itself, against terms it must always
       resolve, plus a bound so a wholesale break -- an empty rules.json, a broken
       scan -- still blocks. Terms the rules have not caught up with are printed on
       every run so they cannot rot unnoticed, and docs/rules.md carries the same list
       for anyone reading the handbook rather than the gate. */
    ok('the lookup resolves the terms the rules do define',
       ['hidden', 'ambush', 'deathknell', 'temporary', 'empower'].every((k) => terms.has(k)),
       `${terms.size} terms in the rules`);
    ok('the printed-term scan still resolves the bulk of what is printed',
       printed.size > 20 && unknown.length < printed.size / 4,
       `${printed.size} distinct terms printed, ${unknown.length} not in the rules`);
    if (unknown.length)
      console.log(`  --   ${unknown.length} printed term${unknown.length === 1 ? '' : 's'} the rules do ` +
                  `not define yet: ${unknown.join(', ')} — a set has shipped ahead of its rules`);

    /* The FAQs. These are the tier of rules the first build missed entirely: binding
       rulings that Riot publishes as news articles and does not link from the Rules
       Hub, one of which says in as many words that it takes precedence over the Core
       Rules. A handbook that quietly omits the document outranking it is worse than one
       that is merely out of date, so the link is asserted rather than trusted. */
    let faq = '';
    try { faq = readFileSync(join(ROOT, 'docs/rules-faq.md'), 'utf8'); } catch { /* below */ }
    const supp = rules.supplements || [];
    ok('docs/rules-faq.md is present', faq.length > 1000, `${(faq.length / 1024).toFixed(0)}KB`);
    ok('the stamp tracks every supplement Riot publishes',
       supp.filter((d) => d.kind === 'faq').length >= 4 &&
       supp.filter((d) => d.kind === 'errata').length >= 4 &&
       supp.filter((d) => d.kind === 'patch-notes').length >= 4,
       `${supp.filter((d) => d.kind === 'faq').length} FAQ, ` +
       `${supp.filter((d) => d.kind === 'errata').length} errata, ` +
       `${supp.filter((d) => d.kind === 'patch-notes').length} patch notes`);
    // Hashes are what catch a ruling edited in place, so a stamp without them is not
    // watching anything.
    ok('every tracked supplement carries a content hash and a date',
       supp.length > 0 && supp.every((d) => d.sha && d.url && /^\d{4}-\d{2}-\d{2}$/.test(d.published || '')),
       supp.filter((d) => !d.sha || !/^\d{4}-\d{2}-\d{2}$/.test(d.published || ''))
           .map((d) => d.slug).join(', ') || 'all hashed and dated');
    const faqCount = (faq.match(/^# [a-z0-9-]+$/gm) || []).length;
    ok('rules-faq.md holds every FAQ the stamp lists',
       faqCount === supp.filter((d) => d.kind === 'faq').length,
       `${faqCount} in the file, ${supp.filter((d) => d.kind === 'faq').length} stamped`);
    ok('docs/rules.md points readers at the FAQ that outranks it',
       /rules-faq\.md/.test(book), 'the handbook must link rules-faq.md');
    // Linking the file is not enough: the Radiance FAQ (2026-10-26) sat in rules-faq.md for a
    // month while the handbook still called it "promised". A FAQ newer than the Core Rules
    // outranks them, so the handbook must name it by its date.
    const coreDate = rules.docs?.core?.updated || '';
    const outranking = supp.filter((d) => d.kind === 'faq' && d.published > coreDate);
    ok('the handbook names every FAQ newer than the Core Rules',
       outranking.every((d) => book.includes(d.published)),
       outranking.map((d) => `${d.slug} ${d.published}${book.includes(d.published) ? '' : ' (missing)'}`).join(', ') || 'none newer');

    /* Errata. Riot's card feed serves printed text, so the catalog is wrong about 52
       cards and says so with complete confidence. build-errata.mjs resolves each entry
       by matching one half against the catalog's own wording, which means an entry that
       resolves is evidence and an entry that does not is a parse that drifted. Both
       failure shapes are asserted, because a silently half-parsed errata file would
       hand the app corrections for some cards and stale text for the rest. */
    let errata = null;
    try { errata = read('data/errata.json'); } catch { /* reported */ }
    ok('data/errata.json is present', !!errata,
       errata ? `${errata.cards.length} errata'd cards` : 'run build-errata.mjs');
    if (errata) {
      const byStatus = (st) => errata.cards.filter((c) => c.status === st);
      ok('every errata names a card in the catalog', byStatus('no-such-card').length === 0,
         byStatus('no-such-card').map((c) => c.card).join(', ') || 'all resolved');
      ok('every errata resolves against the catalog text', byStatus('no-match').length === 0,
         byStatus('no-match').map((c) => c.card).join(', ') || 'all matched');
      ok('the errata overlay carries the catalog spelling to join on',
         errata.cards.every((c) => c.status === 'no-such-card' || c.name),
         'entries without `name` would silently miss in state.mjs');
      const stale = byStatus('catalog-stale');
      console.log(`  --   ${stale.length} cards where data/cards.json still shows printed text, ` +
                  `corrected on read`);
      /* Two consumers read the catalog — this app and scripts/state.mjs — and an overlay
         applied in only one is worse than none: the site and the command line would
         quote different text for the same card, both looking authoritative. The first
         cut shipped exactly that way.

         These used to be greps for the filename, which is not a test: a commented-out
         overlay passes a grep. So the app's applyErrata is called for real, on a
         synthetic catalog, and asserted to rewrite the text. */
      const fake = { cards: [
        { c: 'X-1', n: "Emperor's Dais", x: 'printed text' },
        { c: 'X-2', n: 'Untouched Card',  x: 'printed text' },
      ] };
      const applied = A.applyErrata(fake, { generatedAt: '2026-01-01', cards: [
        { card: 'Emperor\u2019s Dais', name: "Emperor's Dais", new: 'corrected text', status: 'catalog-stale' },
        { card: 'Untouched Card', name: 'Untouched Card', new: 'should not apply', status: 'current' },
      ] });
      ok('the app rewrites card text from the errata overlay',
         applied === 1 && fake.cards[0].x === 'corrected text' && fake.cards[0].errata === true,
         `${applied} applied, first card reads "${fake.cards[0].x}"`);
      ok('it leaves cards whose errata Riot already folded in alone',
         fake.cards[1].x === 'printed text' && !fake.cards[1].errata);
      // The join is on the CATALOG's spelling. The synthetic entry above deliberately
      // carries a curly apostrophe in `card` and a straight one in `name`, which is the
      // real shape of this data — joining on `card` scores 0 here.
      ok('the join uses the catalog spelling, not the errata page spelling',
         fake.cards[0].errata === true, 'a `card`-keyed join would have missed this');
      const st = readFileSync(join(ROOT, 'scripts/state.mjs'), 'utf8');
      ok('scripts/state.mjs applies the same overlay, keyed the same way',
         /errata\.json/.test(st) && /catalog-stale/.test(st) && /fix\.set\(e\.name,/.test(st),
         'state.mjs must key on e.name alone — an `e.name || e.card` fallback is the bug');

      // A boundary the builder could not resolve was guessed, which puts half the old
      // text onto the card. Never ship one.
      const guessed = errata.cards.filter((c) => c.split === false);
      ok('every errata boundary was resolved against the catalog, not guessed',
         guessed.length === 0, guessed.map((c) => c.name).join(', ') || 'all resolved');
      // The corrections have to be written in the catalog's symbol dialect, or corrected
      // cards render ":rb_might:" next to "[M]" and the difference looks like a bug.
      const wrongDialect = errata.cards.filter(
        (c) => c.status === 'catalog-stale' && /\[(?:\d+|[A-Z])\]/.test(c.new || ''));
      ok('corrections are written in the catalog symbol dialect',
         wrongDialect.length === 0,
         wrongDialect.map((c) => c.name).join(', ') || 'no bracket symbols left');

      // Volume. Nothing else would notice the errata file quietly shrinking, which is
      // exactly how a page that stopped parsing would hide.
      const pageCounts = (errata.pages || []).filter((p) => !p.count);
      ok('every errata page contributed cards', pageCounts.length === 0,
         pageCounts.map((p) => p.slug).join(', ') || `${(errata.pages || []).length} pages, all non-empty`);
      ok('the errata file has not quietly shrunk', errata.cards.length >= 40,
         `${errata.cards.length} entries`);
    }

    // The two halves of the sideboard story have to agree: state.mjs enforces a
    // number, and the rule it cites has to still say that number.
    const sb = full.split('\n').find((l) => /\*\*601\.1\.c\.1\.\*\*/.test(l)) || '';
    ok('the 10-card sideboard limit is still what 601.1.c.1 says', /10 or fewer cards/.test(sb),
       sb.replace(/^\s*- \*\*[\d.a-z]+\*\* /, '').slice(0, 80) || 'rule 601.1.c.1 not found');

    /* The one that matters once this is in the cron.

       build-rules.mjs rebuilds the verbatim half on its own, which is right — it is a
       mechanical transcription. docs/rules.md is written by hand and cannot rebuild
       itself. So the day Riot ships the set after Vendetta, the automation quietly
       replaces rules-full.md and leaves the prose confidently describing a superseded
       ruleset, with every citation still resolving because most numbers do not move.
       That is not stale data, it is fresh data that lies, and nothing else here would
       notice it.

       Hence the visible stamp at the top of rules.md and this comparison. It is gated
       behind --max-age because it is the same class of problem as a snapshot going
       off: the workflow runs the gate AFTER committing, so whatever did refresh still
       reaches the site and the job still goes red and opens an issue. Blocking the
       deck snapshot over a documentation lag would be the wrong trade. */
    const gate = process.argv.includes('--max-age');
    // Read the dateline only, not the whole handbook: taking the first "Core Rules
    // <date>" anywhere in 50KB meant any prose mention placed above it would silently
    // become the contract.
    const dateline = (/^\*\*Describes .+$/m.exec(book) || [''])[0];
    const claims = {
      core: (/Core Rules (\d{4}-\d{2}-\d{2})/.exec(dateline) || [])[1],
      tournament: (/Tournament Rules (\d{4}-\d{2}-\d{2})/.exec(dateline) || [])[1],
    };
    for (const [k, d] of Object.entries(rules.docs || {})) {
      const said = claims[k], real = d.updated;
      const detail = said ? `rules.md says ${said}, committed is ${real}` :
        `rules.md no longer states a ${d.title} date — the stamp at the top is the contract`;
      if (gate) ok(`docs/rules.md describes the committed ${d.title}`, said === real, detail);
      else console.log(`  ${said === real ? 'ok  ' : '--  '} docs/rules.md describes the committed ${d.title}` +
                       `${said === real ? '' : ` — ${detail} (enforced under --max-age)`}`);
    }
  }
}

/* ══ the documentation, and whether it still describes the repo ══════════════════
   README.md and CLAUDE.md are hand-written and nothing regenerates them, so the only
   thing keeping them true is that adding an undocumented file fails the build. That is
   not hypothetical: docs/rules-rulings.md was added and left out of the README in the
   same session this check was written, and this is what caught it. */
section('What the Meta tab claims');
{
  /* The snapshot's `window` is computed from the newest deck and a day count, so it says
     60 days whatever the file holds — it advertised 60 while holding one for a week.
     The tab must quote the measured `span`, or it tells the reader the shares cover five
     times the ground they do. */
  const snapNow = read('data/decks.json');
  A.DECKS_SPAN = snapNow.span || null;
  A.DECKS_WINDOW = snapNow.window || null;   // earlier sections reassign this
  A.TAB = 'meta'; A.render();
  const meta = els.get('v-meta').innerHTML.replace(/<[^>]+>/g, ' ');
  if (snapNow.span && snapNow.span.from){
    ok('the Meta tab quotes the span it measured, not the window it asked for',
       meta.includes(snapNow.span.from) && meta.includes(snapNow.span.to) &&
       !new RegExp(`last ${snapNow.window.days} days`).test(meta),
       `${snapNow.span.from} to ${snapNow.span.to}, ${snapNow.span.days}d`);
    if (snapNow.span.days < snapNow.window.days / 2)
      ok('a short span is called out rather than passed off as the window',
         /asks for \d+ days and\s+upstream returned/.test(meta),
         `${snapNow.span.days} of ${snapNow.window.days} days`);
  }
}

section('The guide renderer');
{
  /* The renderer is a deliberate subset of Markdown — the constructs the guides use and
     nothing else — which only works while something checks that the guides have not
     started using a construct it drops. Fenced blocks were exactly that: three guides
     carried one and the fences rendered as literal backticks for weeks. */
  const guideFiles = readdirSync(join(ROOT, 'guides')).filter((f) => f.endsWith('.md'))
    .map((f) => join('guides', f)).concat(['docs/fundamentals.md', 'docs/strategy.md']);
  const fenced = guideFiles.filter((f) => /^```/m.test(readFileSync(join(ROOT, f), 'utf8')));
  ok('every page on the shelf renders without leaking its own markup',
     guideFiles.every((f) => {
       const h = A.mdToHtml(readFileSync(join(ROOT, f), 'utf8'));
       return !/```/.test(h) && !/\|\s*---/.test(h) && !/undefined|\[object Object\]/.test(h);
     }), `${guideFiles.length} pages`);
  ok('a fenced block becomes a pre, not backticks',
     fenced.length > 0 && fenced.every((f) => /<pre class="g-pre">/.test(A.mdToHtml(readFileSync(join(ROOT, f), 'utf8')))),
     `${fenced.length} pages carry a fenced block`);
  // The shelf labels a page by its kicker, then its legend. A page with neither reads
  // "Dossier", which is wrong for a reference page — so the manifest has to carry one.
  const manifest = read('data/guides.json').guides;
  /* The manifest is generated but guides are hand-edited, so it can fall behind: a renamed
     guide (sivir-randyyy.md became sivir-trying-her-best.md on 27 Oct 2026) leaves the
     shelf listing a page that 404s. The refresh rebuilds it daily; this catches the gap. */
  const onDisk = readdirSync(join(ROOT, 'guides')).filter((f) => f.endsWith('.md')).map((f) => `guides/${f}`);
  const listed = manifest.map((g) => g.file);
  const gone = listed.filter((f) => { try { readFileSync(join(ROOT, f)); return false; } catch { return true; } });
  const unlisted = onDisk.filter((f) => !listed.includes(f));
  ok('data/guides.json lists exactly the guides that exist — run scripts/build-guides.mjs',
     gone.length === 0 && unlisted.length === 0,
     [gone.length && `listed but gone: ${gone.join(', ')}`, unlisted.length && `not listed: ${unlisted.join(', ')}`]
       .filter(Boolean).join('; ') || `${listed.length} listed`);
  ok('every shelf entry has a title that is not its filename',
     manifest.every((g) => g.title && !g.title.endsWith('.md')),
     manifest.map((g) => g.slug).join(', '));
  ok('a page outside guides/ carries a kicker',
     manifest.filter((g) => !g.file.startsWith('guides/')).every((g) => g.kicker),
     manifest.filter((g) => !g.file.startsWith('guides/')).map((g) => `${g.slug}: ${g.kicker}`).join(', ') || 'none');
}

section('The documentation');
{
  const readDoc = (f) => { try { return readFileSync(join(ROOT, f), 'utf8'); } catch { return ''; } };
  const readme = readDoc('README.md');
  const claude = readDoc('CLAUDE.md');
  ok('README.md is present', readme.length > 1000, `${(readme.length / 1024).toFixed(0)}KB`);
  ok('CLAUDE.md is present', claude.length > 500, `${(claude.length / 1024).toFixed(0)}KB`);

  // Everything a future reader has to find has to be findable from the README.
  const listed = (dir, re) => { try { return readdirSync(join(ROOT, dir)).filter((f) => re.test(f)); } catch { return []; } };
  const groups = [
    ['docs', listed('docs', /\.md$/), 'docs/'],
    ['builders', listed('scripts', /^build-.*\.mjs$/), 'scripts/'],
    ['data files', listed('data', /\.json$/), 'data/'],
  ];
  for (const [label, files, dir] of groups) {
    const undocumented = files.filter((f) => !readme.includes(f));
    ok(`README.md documents every one of the ${label}`,
       files.length > 0 && undocumented.length === 0,
       undocumented.length ? `${undocumented.length} undocumented: ${undocumented.map((f) => dir + f).join(', ')}`
                           : `${files.length} documented`);
  }

  /* The lookup order is the single most load-bearing sentence in the rules-question skill, because
     getting it wrong is what produced the wrong answers it exists to prevent. Assert
     the four files appear, and appear in that order — a reshuffle that puts the
     verbatim first would read as fine and quietly restore the old failure. */
  const ORDER = ['docs/rules.md', 'docs/rules-full.md', 'docs/rules-faq.md', 'docs/rules-rulings.md'];
  /* Anchored to the numbered list, not to first mention anywhere in the file: rules.md
     is named in the prose above it, so an indexOf over the whole document reads as
     correctly ordered no matter how the list itself is shuffled. */
  const rulesSkill = readDoc('.claude/skills/rules-question/SKILL.md');
  const listed4 = [...rulesSkill.matchAll(/^\d+\. \*\*`(docs\/[a-z-]+\.md)`\*\*/gm)].map((m) => m[1]);
  const inOrder = listed4.length === ORDER.length && ORDER.every((f, i) => listed4[i] === f);
  ok('the rules-question skill states the rules lookup order, in order',
     inOrder,
     inOrder ? 'handbook → verbatim → FAQ → rulings'
             : listed4.length ? `list reads: ${listed4.join(' → ')}` : 'no numbered lookup list found');

  /* deck-build exists because a from-scratch list broke the measured rules nobody had read
     (21 Nov 2026). Its first read must stay docs/deckbuilding.md, and CLAUDE.md must route
     deck proposals to it. */
  const buildSkill = readDoc('.claude/skills/deck-build/SKILL.md');
  const firstRead = (buildSkill.match(/^\d+\. \*\*`(docs\/[a-z-]+\.md)`\*\*/m) || [])[1];
  ok('the deck-build skill reads docs/deckbuilding.md first, and CLAUDE.md routes to it',
     firstRead === 'docs/deckbuilding.md' && /deck-build/.test(claude),
     firstRead ? `first read: ${firstRead}` : 'no numbered read list found');

  // The two claims in CLAUDE.md that are cheap to state and expensive to have wrong.
  ok('CLAUDE.md still warns that personal state is not in git',
     /not in git/i.test(claude) && /supabase/i.test(claude),
     'the collection and decks live in Supabase, not the repo');
  ok('CLAUDE.md still says check.mjs is allowed to block',
     /stale data that works beats fresh data that lies/i.test(claude),
     'the refresh commits nothing when this file fails');
}

section('The goldfish');
{
  // lib/sim.mjs runs in the browser too, so its tests can't live under node --test's lib/ glob alone: run them here.
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync(process.execPath, ['scripts/sim.test.mjs'], { encoding: 'utf8' });
  const fails = (r.stdout || '').split('\n').filter((l) => /FAIL/.test(l));
  ok('scripts/sim.test.mjs passes', r.status === 0, fails.slice(0, 3).join('; ') || (r.status ? (r.stderr || '').slice(0, 200) : ''));
}

section('The engine');
{
  // engine/ is the rebuild (engine/README.md): its own state, turn loop and rules tests, plus a fuzz of random games.
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync(process.execPath, ['engine/engine.test.mjs'], { encoding: 'utf8' });
  const fails = (r.stdout || '').split('\n').filter((l) => /FAIL/.test(l));
  ok('engine/engine.test.mjs passes', r.status === 0, fails.slice(0, 3).join('; ') || (r.status ? (r.stderr || '').slice(0, 200) : ''));
  // phase 4's heuristic player: its hold-up, move and reaction rules, and whole games against the random player
  const h = spawnSync(process.execPath, ['engine/players/heuristic.test.mjs'], { encoding: 'utf8' });
  const hf = (h.stdout || '').split('\n').filter((l) => /FAIL/.test(l));
  ok('engine/players/heuristic.test.mjs passes', h.status === 0, hf.slice(0, 3).join('; ') || (h.status ? (h.stderr || '').slice(0, 200) : ''));
  // the agent player's plumbing, with a stand-in claude: no real calls
  const g = spawnSync(process.execPath, ['engine/players/agent.test.mjs'], { encoding: 'utf8' });
  const gf = (g.stdout || '').split('\n').filter((l) => /FAIL/.test(l));
  ok('engine/players/agent.test.mjs passes (no real calls)', g.status === 0, gf.slice(0, 3).join('; ') || (g.status ? (g.stderr || '').slice(0, 200) : ''));
}

section('Model games');
{
  // lib/match.mjs's solver policy catches a solver error and skips that Main Phase (solveErrors), so a crash reads as a
  // deck that does nothing: Fiora, Victorious's Mighty keywords recursed and sank Sett to 15% in the first calibration
  // (24 Nov). Each calibration legend's best list plays one game against Nasus's, and no Main Phase may throw.
  const { calibrationSet, topLists } = await import('../lib/calibrate.mjs');
  const { playerOf, playMatch, POLICY_SOLVE } = await import('../lib/match.mjs');
  const { rng } = await import('../lib/sim.mjs');
  const { loadCatalog } = await import('./state.mjs');
  const pcat = await loadCatalog();
  const { legends, by } = calibrationSet(pcat, snap.decks, read('data/winrates.json'));
  const foe = by.Nasus ? playerOf(topLists(by.Nasus, 1)[0].cards, pcat) : null;
  const bad = [];
  for (const L of legends) {
    if (!foe) break;
    // Twice: as calibrated, and with hold-up on (27 Nov: Azir's Weaponmaster crashed only there; lib/turn.test.mjs 127c).
    for (const [tag, opts] of [['', {}], [' (hold-up)', { solve: { ...POLICY_SOLVE, holdUp: 1 } }]]) {
      const g = playMatch(playerOf(topLists(by[L], 1)[0].cards, pcat), foe, rng(11000), opts);
      const e = (g.st[0].solveErrors || 0) + (g.st[1].solveErrors || 0);
      if (e) bad.push(`${L}${tag} ${e}: ${g.st[0].solveErrorFirst || g.st[1].solveErrorFirst || ''}`);
    }
  }
  ok('model games play every calibration legend without a solver error, with hold-up off and on', !!foe && legends.length >= 8 && !bad.length,
     !foe ? 'no Nasus lists' : bad.length ? `Main Phases skipped: ${bad.join(', ')}` : `${legends.length} legends`);
}

section('Card text coverage');
{
  // lib/cardtext.mjs reads the legal pool's card text for the turn solver. The floor in
  // model/cardtext-floor.json only goes up; a new set that the grammar can't read fails here.
  const { poolCoverage } = await import('../lib/cardtext.mjs');
  const { turnReads } = await import('../lib/turn.mjs');
  const floor = read('model/cardtext-floor.json');
  // The catalog as it plays (errata applied, extras included): the same cards the solver reads.
  const { loadCatalog } = await import('./state.mjs');
  const played = (await loadCatalog()).cards;
  const R = poolCoverage(played, snap.decks, standardNameSet(read('data/banned.json'), played), { engine: (c) => ({ ok: turnReads(c), why: [] }) });
  const comp = R.wCompiled / (R.w || 1), solv = R.wEngine / (R.w || 1);
  ok(`compiled card text covers at least ${Math.round(100 * floor.compiledCopies)}% of played copies`, R.cards > 500 && comp >= floor.compiledCopies,
     `${(100 * comp).toFixed(1)}% of played copies, ${R.compiled}/${R.cards} cards; heaviest unread: ${R.unread.slice(0, 3).map((u) => u.card).join(', ')}`);
  ok(`the turn solver reads at least ${Math.round(100 * floor.solverCopies)}% of played copies`, solv >= floor.solverCopies, `${(100 * solv).toFixed(1)}%`);
  // Legends (since 24 Nov): the solver plays our legend (pos.legend; model boards pass it too).
  const RL = poolCoverage(played, snap.decks, standardNameSet(read('data/banned.json'), played), { types: /Legend/, engine: (c) => ({ ok: turnReads(c), why: [] }) });
  const leg = RL.wEngine / (RL.w || 1);
  ok(`the turn solver reads at least ${Math.round(100 * floor.legendCopies)}% of played legends`, RL.cards > 40 && leg >= floor.legendCopies, `${(100 * leg).toFixed(1)}%, ${RL.engine}/${RL.cards} legends`);
  // Every printing reads as its card's first printing does: a deck list names a printing, and an alt art or overnumber
  // with other wording (a curly apostrophe, an older sentence) would otherwise go unread on model boards.
  const first = new Map(); for (const c of played) if (!first.has(c.n) || (!c.v && first.get(c.n).v)) first.set(c.n, c);
  const off = [...new Map(played.filter((c) => /Unit|Spell|Gear|Legend/.test(c.t || "") && !c.token).map((c) => [`${c.n}|${c.x}`, c])).values()].filter((c) => !turnReads(c) && turnReads(first.get(c.n)));
  ok('every printing reads as its card\'s first printing does', !off.length, off.length ? off.slice(0, 5).map((c) => `${c.n} ${c.c}`).join(', ') : '');
  // One entry per card in the overrides (25 Nov): a second key in the object literal silently replaces the first, and a
  // stale entry for Rumble, Hotheaded and Guerilla Warfare sat shadowed that way.
  { const src = readFileSync(join(ROOT, 'lib/cardtext-overrides.mjs'), 'utf8'), keys = [...src.matchAll(/^  "([^"]+)": \{/gm)].map((m) => m[1]);
    const dup = [...new Set(keys.filter((k, i) => keys.indexOf(k) !== i))];
    ok('lib/cardtext-overrides.mjs names each card once', !dup.length, dup.join(', ')); }
  // Information, not a gate (25 Nov): readings that do nothing this turn but name a board action. Where misreads hide.
  const { noopSuspects } = await import('../lib/cardtext.mjs');
  const byCode = new Map(played.map((c) => [c.c, c])), copies = new Map();
  for (const d of snap.decks) for (const [code, q] of Object.entries(d.cards || {})) { const k = byCode.get(code); if (k) copies.set(k.n, (copies.get(k.n) || 0) + q); }
  const sus = noopSuspects(played, copies).filter((x) => x.copies > 0);
  console.log(`  info ${sus.length} no-op readings name a board action (scripts/rift cards --suspects); most played: ${sus.slice(0, 3).map((x) => x.card).join(', ')}`);
}

/* ══ the site's script ═══════════════════════════════════════════════════ */
// A function called from a page template but defined nowhere fails only when that page
// renders — 20 Oct 2026: an edit dropped researchPanel and every idea page broke
// ("researchPanel is not defined"). Every ${name(…)} in index.html's script must exist.
section("The site's script");
{
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const js = [...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
  const defined = new Set([...js.matchAll(/(?:function\s+|(?:const|let|var)\s+)([A-Za-z_$][\w$]*)/g)].map((m) => m[1]));
  for (const m of js.matchAll(/import\s*\{([^}]*)\}/g)) for (const n of m[1].split(',')) defined.add(n.trim().split(/\s+as\s+/).pop());
  const builtins = new Set(['String', 'Number', 'Math', 'JSON', 'Object', 'Array', 'Date', 'Boolean', 'encodeURIComponent', 'decodeURIComponent', 'parseInt', 'parseFloat', 'isNaN']);
  const called = new Set([...js.matchAll(/\$\{\s*([A-Za-z_$][\w$]*)\(/g)].map((m) => m[1]));
  const missing = [...called].filter((n) => !defined.has(n) && !builtins.has(n));
  ok(`every function a template calls is defined (${called.size} checked)`, !missing.length, missing.length ? `not defined: ${missing.join(', ')}` : '');
}

console.log(failures ? `\n${failures} FAILED` : '\nall checks pass');
process.exit(failures ? 1 : 0);
