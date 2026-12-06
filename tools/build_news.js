#!/usr/bin/env node
/* Builds the Social › News feed (2026.12.06-f). Run daily by .github/workflows/news.yml, which publishes
   the result to the `news` branch; the app reads it from raw.githubusercontent.com.
     node tools/build_news.js [previous.json] [out.json]
   Sources (all public, no keys):
   • ScienceDaily: Nutrition, and Diet & Weight Loss (RSS)
   • Medical Xpress: Nutrition & Healthy Eating (RSS)
   • Harvard T.H. Chan Nutrition Source (RSS, explainers on eating methods)
   • PubMed: human randomized trials, meta-analyses and systematic reviews with diet/nutrition in the
     title, added in the last 10 days (NCBI E-utilities)
   A source that fails keeps its items from the previous run, so one bad day never empties the tab.
   Reddit was dropped: since May 2026 it refuses requests that aren't signed in with a registered app. */
const fs = require("fs");

const UA = "FuelNutritionNews/1.0 (+https://github.com/jacob-hoffman03/Nutrition-Application)";
const RSS = [
  {name: "ScienceDaily", url: "https://www.sciencedaily.com/rss/health_medicine/nutrition.xml"},
  {name: "ScienceDaily", url: "https://www.sciencedaily.com/rss/health_medicine/diet_and_weight_loss.xml"},
  {name: "Medical Xpress", url: "https://medicalxpress.com/rss-feed/nutrition-healthy-eating-news/"},
  {name: "Harvard Nutrition Source", url: "https://nutritionsource.hsph.harvard.edu/feed/", keepDays: 400}
];
const KEEP_DAYS = 30, MAX_ITEMS = 100;

async function get(url, type){
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
  try{
    const r = await fetch(url, {headers: {"User-Agent": UA, "Accept": type}, signal: ctl.signal});
    if(!r.ok) throw new Error("HTTP " + r.status);
    return await r.text();
  } finally { clearTimeout(t); }
}

const ENT = {amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…"};
function text(s){
  return String(s || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] != null ? ENT[n.toLowerCase()] : m)
    .replace(/<[^>]*>/g, " ")          /* tags that were entity-encoded */
    .replace(/\s+/g, " ").trim();
}
const tag = (xml, name) => { const m = xml.match(new RegExp("<" + name + "\\b[^>]*>([\\s\\S]*?)</" + name + ">", "i")); return m ? m[1] : ""; };
const clip = (s, n) => s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s;

function parseRss(xml, src){
  const out = [];
  for(const m of xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)){
    const it = m[0];
    const t = text(tag(it, "title")), u = text(tag(it, "link")) || text(tag(it, "guid"));
    const d = Date.parse(text(tag(it, "pubDate")) || text(tag(it, "dc:date")));
    if(!t || !/^https:\/\//.test(u) || isNaN(d)) continue;
    out.push({t: clip(t, 220), u, s: src.name, d: new Date(d).toISOString(), x: clip(text(tag(it, "description")), 320), k: "news", tag: ""});
  }
  return out;
}

async function pubmed(){
  const term = "(diet[ti] OR dietary[ti] OR nutrition[ti] OR nutrient*[ti] OR protein intake[ti] OR fasting[ti] OR calorie*[ti])"
    + " AND (randomized controlled trial[pt] OR meta-analysis[pt] OR systematic review[pt]) AND humans[mh] AND \"last 10 days\"[edat]";
  const base = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/";
  const ids = JSON.parse(await get(base + "esearch.fcgi?db=pubmed&retmode=json&retmax=25&sort=pub_date&term=" + encodeURIComponent(term), "application/json")).esearchresult.idlist;
  if(!ids.length) return [];
  const sum = JSON.parse(await get(base + "esummary.fcgi?db=pubmed&retmode=json&id=" + ids.join(","), "application/json")).result;
  const now = Date.now();
  return ids.map(id => sum[id]).filter(Boolean).map(r => {
    const pt = (r.pubtype || []).join(" ");
    const kind = /Meta-Analysis/.test(pt) ? "Meta-analysis" : /Randomized Controlled Trial/.test(pt) ? "Trial" : /Systematic Review/.test(pt) ? "Review" : "Study";
    const added = Date.parse(((r.history || []).find(h => h.pubstatus === "entrez") || {}).date || "") || Date.parse(r.sortpubdate) || now;
    return {t: clip(text(r.title).replace(/\.$/, ""), 220), u: "https://pubmed.ncbi.nlm.nih.gov/" + r.uid + "/", s: text(r.source),
      d: new Date(Math.min(added, now)).toISOString(), x: "", k: "research", tag: kind};
  }).filter(x => x.t);
}

(async () => {
  const prevPath = process.argv[2], outPath = process.argv[3] || "news.json";
  let prev = {items: []};
  try{ if(prevPath) prev = JSON.parse(fs.readFileSync(prevPath, "utf8")); }catch(e){}
  if(!Array.isArray(prev.items)) prev.items = [];

  const jobs = RSS.map(src => ({src, run: () => get(src.url, "application/rss+xml, application/xml, text/xml").then(x => parseRss(x, src))}))
    .concat([{src: {name: "PubMed"}, run: pubmed}]);
  const sources = [], fresh = [];
  for(const j of jobs){
    try{ const items = await j.run(); fresh.push(...items.map(x => Object.assign(x, {_keep: j.src.keepDays}))); sources.push({name: j.src.name, ok: true, n: items.length}); }
    catch(e){
      /* keep what we had from this source */
      const old = prev.items.filter(x => x.s === j.src.name || (j.src.name === "PubMed" && x.k === "research"));
      fresh.push(...old); sources.push({name: j.src.name, ok: false, n: old.length, err: String(e.message || e).slice(0, 80)});
    }
  }
  const seen = new Set(), now = Date.now();
  const items = fresh
    .filter(x => now - Date.parse(x.d) < (x._keep || KEEP_DAYS) * 864e5)
    .sort((a, b) => Date.parse(b.d) - Date.parse(a.d))
    .filter(x => { const k = x.u.replace(/[?#].*$/, ""); if(seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, MAX_ITEMS)
    .map(({_keep, ...x}) => x);
  /* evergreen explainers are useful but shouldn't crowd the news: at most 4 */
  let harvard = 0;
  const out = {updated: new Date().toISOString(), sources, items: items.filter(x => x.s !== "Harvard Nutrition Source" || ++harvard <= 4)};
  fs.writeFileSync(outPath, JSON.stringify(out, null, 1) + "\n");
  console.log(sources.map(s => (s.ok ? "✓ " : "✗ ") + s.name + " " + s.n + (s.err ? " (" + s.err + ")" : "")).join("\n"));
  console.log(out.items.length + " items → " + outPath);
  if(!sources.some(s => s.ok)) process.exit(1);
})();
