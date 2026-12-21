#!/usr/bin/env node
// Regenerates data/tiers.json: riftbound.gg's weekly meta tier list, per Legend.
//
//   node scripts/build-tiers.mjs
//
// Source: the HTML of https://riftbound.gg/tier-list/. There is no API for this one —
// it is a WordPress page — so this is a scrape, and a brittle one. It is worth it
// because a curated weekly Tier 1-5 list is the honest answer to "which decks are
// actually good", the thing this app otherwise refuses to invent a number for. The
// app crosses it with the collection on the Next tab; Meta shows it as-is, cited.
//
// The parse keys on two stable-ish shapes in their markup:
//
//   <p><strong>Tier N</strong></p>                     marks a tier
//   <figcaption class="wp-element-caption"><a href="GUIDE">Champion</a> …</figcaption>
//                                                       one Legend, in rank order
//
// Champions are named plainly (Kennen, Master Yi, Kai'Sa, Rek'Sai, Lee Sin), which is
// how the Legends tab names them too, so the join in the app is by champion. The one
// champion with two legends — Master Yi, Wuju Bladesman vs Wuju Master — is told apart
// by the epithet in its guide slug, so that is parsed out where a "-guide" URL carries
// it and left null otherwise.
//
// If the fetch or the parse comes up short the script exits non-zero and writes
// nothing, so a redesign of their page fails the daily job loudly instead of shipping
// an empty or half-read tier list. check.mjs asserts the file has a plausible legend
// count for the same reason.

import { readFile, writeFile } from "node:fs/promises";

const PAGE = "https://riftbound.gg/tier-list/";
// The weekly report used to be linked from the tier list itself. On 2026-09-17 that
// page stopped carrying the links — it now points at per-legend /meta/<code>-<champ>/
// pages instead — while the reports themselves carried on being published under the
// same slug on the metagame index. Without a second look here the file loses its set,
// its week and its citation, and the Meta panel shows a tier list it cannot source.
const METAGAME = "https://riftbound.gg/metagame/";
const UA = "Mozilla/5.0 (rift.jayegger.com tier builder; +https://rift.jayegger.com)";
const MIN_LEGENDS = 20;   // the list has run ~50; well under this means the parse broke

/* From about 1 Dec 2026 the tier-list page is no longer a curated weekly list: riftbound.gg
   replaced it with an automatic one, drawn in the browser from dotgg's meta snapshot
   (api.dotgg.gg/cgfw/getmetasnapshot, the same API family the deck and card builders read).
   It grades each legend S to D on results over the last 30 days (field share, win rate,
   top cuts at big events; `tier_reason` says why) and leaves legends without enough data
   ungraded. So the page HTML has no tiers to scrape (a loading skeleton), and the honest
   source is the snapshot itself. Graded legends only: an ungraded one is unknown, not
   "low tier". Letters are stored as numbers so every sort keeps working: S 0, A 1, B 2,
   C 3, D 4, and `label` carries the letter. The page scrape below stays as the fallback. */
const SNAPSHOT = "https://api.dotgg.gg/cgfw/getmetasnapshot?game=riftbound";
const LETTERS = ["S", "A", "B", "C", "D"];
const MIN_GRADED = 10;   // 21 Dec 2026: 18 graded of 56 legends. Far fewer means the snapshot changed shape.

export function tiersFromSnapshot(snap, legendByCode = new Map()) {
  const graded = (snap?.archetypes || []).filter((a) => LETTERS.includes(a.tier));
  const out = graded
    .map((a) => {
      const parts = String(a.name || "").split(" - ").map((s) => s.trim()).filter((s) => s && s !== "Starter");
      const champion = parts[0];
      const epithet = legendByCode.get(String(a.leader || "").toUpperCase()) || parts.slice(1).join(" - ") || null;
      return { champion, tier: LETTERS.indexOf(a.tier), label: a.tier, score: a.tier_score ?? null, share: a.share ?? 0,
               guide: a.slug ? `https://riftbound.gg/meta/${a.slug}/` : null, epithet, reason: a.tier_reason || null };
    })
    .filter((x) => x.champion)
    .sort((x, y) => x.tier - y.tier || (y.score ?? 0) - (x.score ?? 0) || y.share - x.share);
  const rankIn = new Map();
  return out.map(({ score, share, ...x }) => ({ ...x, rank: rankIn.set(x.tier, (rankIn.get(x.tier) || 0) + 1).get(x.tier) }));
}

const decode = (s) => String(s || "")
  .replace(/&#8217;|&#039;|&#39;/g, "'").replace(/&#8211;|&#8212;/g, "-")
  .replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").trim();

// "kennen-heart-of-the-tempest-guide" + champion "Kennen" -> "Heart of the Tempest".
// Only the "-guide" slugs carry an epithet; "-best-decks-cards", "-champion-spotlight-…"
// and "#anchor" links do not, and those return null.
/* The links on the tier list changed shape on 2026-09-17, from
   "/kennen-heart-of-the-tempest-guide/" to "/meta/ven-155-kennen/". The new one is
   better for this purpose: it carries the legend's own collector code, so the epithet
   comes from the catalog instead of being parsed out of a slug. That matters for
   exactly one thing and it is the thing this field exists for — Master Yi has two
   legends in two different tiers, and OGS-019 tells them apart where "master-yi"
   cannot. Falls back to the old slug parse, since nothing says the links will not
   change back. */
function epithetFromMeta(url, legendByCode) {
  const m = /riftbound\.gg\/meta\/([a-z]{3}-\d{3}[a-z]?)-/i.exec(url || "");
  return m ? legendByCode.get(m[1].toUpperCase()) || null : null;
}

function epithetFromGuide(url, champion) {
  const m = /riftbound\.gg\/([a-z0-9-]+)-guide\/?$/.exec(url || "");
  if (!m) return null;
  let slug = m[1];
  const champSlug = champion.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (slug.startsWith(champSlug + "-")) slug = slug.slice(champSlug.length + 1);
  else return null;
  if (!slug) return null;
  return slug.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
}

const main = async () => {
  // Legend names by collector code, for the epithet the new links encode.
  const legendByCode = new Map();
  try {
    const cat = JSON.parse(await readFile(new URL("../data/cards.json", import.meta.url), "utf8"));
    for (const c of cat.cards || []) {
      if (c.t !== "Legend") continue;
      const code = String(c.c).split("/")[0].toUpperCase();
      if (!legendByCode.has(code)) legendByCode.set(code, c.n);
    }
  } catch { /* no catalog yet; the slug fallback still works */ }

  // The automatic list first (see SNAPSHOT above); the page scrape only if the snapshot fails.
  let snapTiers = null, snapSet = null;
  try {
    const sr = await fetch(SNAPSHOT, { headers: { "User-Agent": UA, Origin: "https://riftbound.gg" } });
    if (!sr.ok) throw new Error(`${sr.status} ${sr.statusText}`);
    const snap = await sr.json();
    const st = tiersFromSnapshot(snap, legendByCode);
    if (st.length < MIN_GRADED) throw new Error(`only ${st.length} graded legends (expected ${MIN_GRADED}+)`);
    snapTiers = st;
    try {
      const cat = JSON.parse(await readFile(new URL("../data/cards.json", import.meta.url), "utf8"));
      snapSet = (cat.sets || []).find((s) => s.id === snap.set_code)?.name || null;
    } catch { /* set name stays unknown */ }
    console.log(`meta snapshot: ${st.length} graded legends, set ${snapSet || snap.set_code}, window ${snap.window}`);
  } catch (e) {
    console.log(`meta snapshot unusable (${e.message}); falling back to the page`);
  }

  let html = "";
  const tiers = snapTiers || [];
  let listSet = snapSet;
  if (!snapTiers) {
  process.stdout.write("fetching tier list… ");
  const r = await fetch(PAGE, { headers: { "User-Agent": UA, "Accept-Language": "en-US" } });
  if (!r.ok) throw new Error(`${r.status} ${r.statusText} for ${PAGE}`);
  html = await r.text();
  html = html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "");
  console.log(`${(html.length / 1024).toFixed(0)}kb`);

  // Narrow to the tier list itself. Since Radiance (2026-11-06) the page carries two
  // lists under "<h2>Radiance Metagame</h2>" and "<h2>Vendetta Metagame</h2>" — the new
  // set's, and the last set's kept "for your reference" — and the current list opens
  // with an "S Tier" above Tier 1. The old anchor (first "Tier 1" marker) skipped the
  // S tier entirely and shipped the list without its best deck. So anchor on the first
  // "<Set> Metagame" heading, which also names the set, and fall back to the first tier
  // marker when there is no such heading (the pre-Radiance shape).
  const TIER_MARK = /<strong>\s*(?:Tier\s*(S|[0-9]+)|(S|[0-9]+)\s*Tier)\s*<\/strong>/i;
  const head = /<h2[^>]*>\s*([A-Za-z][A-Za-z' ]*?)\s+Metagame\s*<\/h2>/i.exec(html);
  let start;
  if (head) { listSet = decode(head[1]); start = head.index + head[0].length; }
  else {
    start = html.search(TIER_MARK);
    if (start < 0) throw new Error("no tier marker and no '<Set> Metagame' heading — page structure changed");
  }
  const after = html.slice(start);
  const stop = after.search(/Tier\s+Explanations|<h2/i);
  const block = stop > 0 ? after.slice(0, stop) : after;

  // Tier S is stored as 0 so every numeric sort and comparison keeps working; `label`
  // is what to print ("S", "1", "2", …).
  const token = new RegExp(TIER_MARK.source + `|<figcaption class="wp-element-caption">([\\s\\S]*?)<\\/figcaption>`, "gi");
  let tier = null, label = null, rank = 0, m;
  while ((m = token.exec(block))) {
    const mark = m[1] || m[2];
    if (mark) { label = mark.toUpperCase(); tier = label === "S" ? 0 : Number(label); rank = 0; continue; }
    if (tier == null) continue;
    const cap = m[3];
    const a = /<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(cap);
    const champion = decode((a ? a[2] : cap).replace(/<[^>]+>/g, "").replace(/[\u{1F000}-\u{1FAFF}←-⇿☀-➿]/gu, ""));
    if (!champion) continue;
    const guide = a ? a[1] : null;
    const epithet = epithetFromMeta(guide, legendByCode) ?? epithetFromGuide(guide, champion);
    tiers.push({ champion, tier, label, rank: ++rank, guide, epithet });
  }

  // Any other "<strong>…Tier…</strong>" in the block is a tier name this parse does not
  // know (an "A Tier", a "Tier 1+"), and the legends under it would be filed in the tier
  // above. Fail rather than guess.
  const unknown = [...block.matchAll(/<strong>([^<]*\bTier\b[^<]*)<\/strong>/gi)]
    .map((x) => x[1].trim()).filter((s) => !TIER_MARK.test(`<strong>${s}</strong>`));
  if (unknown.length) throw new Error(`unrecognised tier marker(s): ${unknown.join(", ")}`);
  if (!tiers.length || tiers[0].rank !== 1 || block.search(/<figcaption/i) < block.search(TIER_MARK))
    throw new Error("legends appear before the first tier marker — page structure changed");

  if (tiers.length < MIN_LEGENDS) throw new Error(`only ${tiers.length} legends parsed (expected >= ${MIN_LEGENDS})`);
  }

  // The set the list is for, and that set's most recent weekly report. Report slugs have
  // read "…-best-decks-for-<set>-week-<n>-report" and, since Radiance, "…-for-<set>-week-<n>"
  // and "…-for-<set>-post-ban-metagame-week-<n>". Only reports for the list's own set
  // count: taking the highest week across every set cited Vendetta week 4 for a Radiance
  // list for five days.
  let set = listSet, report = null, week = -1;
  const REPORT = /href="(https:\/\/riftbound\.gg\/riftbound-meta-tier-list-best-decks-for-([a-z]+)-(?:[a-z0-9-]*?-)?week-(\d+)(?:-report)?\/?)"/gi;
  const scanReports = (src) => {
    for (const rm of src.matchAll(REPORT)) {
      const rset = rm[2][0].toUpperCase() + rm[2].slice(1);
      if (listSet && rset.toLowerCase() !== listSet.toLowerCase()) continue;
      const w = Number(rm[3]);
      if (w > week) { week = w; report = rm[1]; set = rset; }
    }
  };
  scanReports(html);
  if (!report) {
    // Second source, and a failure here costs the citation rather than the file.
    try {
      const mr = await fetch(METAGAME, { headers: { "User-Agent": UA, "Accept-Language": "en-US" } });
      if (mr.ok) {
        scanReports((await mr.text()).replace(/<script[\s\S]*?<\/script>/g, ""));
        if (report) console.log(`  report link came from ${METAGAME} — the tier page no longer carries one`);
      }
    } catch { /* citation is optional; the tiers are not */ }
  }
  if (!set) {
    const sm = /updated for [^.]*?Set\s*\d+\s*-\s*([A-Za-z]+)/i.exec(html);
    if (sm) set = sm[1];
  }

  const dupes = tiers.filter((t, i) => tiers.findIndex((x) => x.champion === t.champion) !== i)
                     .map((t) => t.champion);

  const out = {
    generatedAt: new Date().toISOString().slice(0, 10),
    source: snapTiers ? SNAPSHOT : PAGE,
    set: set || null,
    report: report || null,
    // The automatic list isn't a week's report, so it carries no week; the newest report for the set stays the citation.
    week: !snapTiers && week >= 0 ? week : null,
    note: (snapTiers
      ? "riftbound.gg's automatic tier list (dotgg's meta snapshot, the data behind riftbound.gg/tier-list/): legends graded S to D on the last 30 days of results; legends without enough data are ungraded and left out. Stored as numbers, S 0, A 1, B 2, C 3, D 4; `label` is the letter; `reason` is theirs. "
      : "riftbound.gg's curated weekly tier list, scraped from the page HTML. Tier S (stored as 0) is best, then 1, 2, …; `label` is the printed name. ") +
          "Ranks are within a tier. The app joins these to archetypes by champion; Master Yi has two legends and is split by the epithet.",
    tiers,
  };
  await writeFile(new URL("../data/tiers.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");

  const byTier = new Map();
  for (const t of tiers) byTier.set(t.tier, (byTier.get(t.tier) || 0) + 1);
  console.log(`\n${tiers.length} legends over ${byTier.size} tiers` +
              (set ? `, for ${set}${week >= 0 ? ` week ${week}` : ""}` : ""));
  for (const [k, n] of [...byTier].sort((a, b) => a[0] - b[0])) {
    const names = tiers.filter((t) => t.tier === k).map((t) => t.champion);
    const lab = tiers.find((t) => t.tier === k).label;
    console.log(`  Tier ${lab}: ${n.toString().padStart(2)}  ${names.slice(0, 8).join(", ")}${names.length > 8 ? ", …" : ""}`);
  }
  if (dupes.length) console.log(`\nchampions in two tiers (expected for Master Yi): ${[...new Set(dupes)].join(", ")}`);
  const noGuide = tiers.filter((t) => !t.guide).map((t) => t.champion);
  if (noGuide.length) console.log(`no guide link: ${noGuide.join(", ")}`);
};

main().catch((e) => {
  console.error("\nbuild-tiers failed:", e.message);
  process.exit(1);
});
