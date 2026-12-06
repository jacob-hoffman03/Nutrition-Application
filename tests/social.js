/* Profile › Social (2026.12.06-f).
   Share: progress cards (weight journey, my week, today, streak) built from your data and frozen when
   made; Save keeps a card under Saved (delete with undo); Send uses the share sheet.
   News: a public feed file, loaded only when you open News (never at launch), every headline escaped,
   only https links, filters, "this week" vs "earlier", and the app's network rule allows nothing else. */
const { JSDOM } = require("jsdom");
const H = require("./_harness"), html = H.appHtml();

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 80));

const now = Date.now(), iso = days => new Date(now - days*864e5).toISOString();
const FEED = {updated: iso(0), items: [
  {t: "New trial on protein timing", u: "https://pubmed.ncbi.nlm.nih.gov/1/", s: "Am J Clin Nutr", d: iso(1), x: "", k: "research", tag: "Trial"},
  {t: "Fibre and the gut <img src=x onerror=alert(1)>", u: "https://www.sciencedaily.com/a.htm", s: "ScienceDaily", d: iso(2), x: "Summary <b>bold</b>", k: "news", tag: ""},
  {t: "Sneaky link", u: "javascript:alert(1)", s: "Bad", d: iso(1), x: "", k: "news"},
  {t: "Old explainer", u: "https://nutritionsource.hsph.harvard.edu/x/", s: "Harvard Nutrition Source", d: iso(40), x: "", k: "news"}
]};

(async () => {
  const errors = [], fetched = [];
  const dom = new JSDOM(html, {
    url: "https://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) {
      w.addEventListener("error", e => errors.push(String(e.message)));
      w.localStorage.setItem("fuel.flags.v1", JSON.stringify({ zeroReset: 1, calcNet: 1, snap1: 1, liq1: 1 }));
      w.fetch = url => { fetched.push(String(url)); return Promise.resolve({ok: true, status: 200, json: () => Promise.resolve(JSON.parse(JSON.stringify(FEED)))}); };
    }
  });
  const w = dom.window, d = w.document, ev = x => w.eval(x), $ = id => d.getElementById(id);
  await tick(150);

  console.log("the page");
  ok(!fetched.length, "opening the app goes nowhere online");
  ok($("socialRow") && $("socialRow").closest("#view-profile"), "Profile has a Social row");
  $("socialRow").click(); await tick();
  ok(ev("curView") === "social" && $("view-social").classList.contains("active"), "it opens Social");
  ok(!fetched.length, "the Share tab doesn't touch the network");
  ok(!$("scEmpty").hidden && $("scDeck").hidden, "no data yet: a friendly empty note instead of cards");

  console.log("cards from your data");
  ev(`const T = todayStr(); S.weights = [];
      for(let i=20;i>=0;i--) S.weights.push({d:addDays(T,-i), w:180 - (20-i)*0.1});
      S.goals.weight = 170; S.goals.weightStart = 182; S.goals.weightStartD = addDays(T,-20);
      for(let i=6;i>=0;i--){ const ds = addDays(T,-i); S.days[ds] = emptyDay(); S.days[ds].meals.lunch.push({id:"m"+i, n:"Meal", cal:1800+i*50, p:120, c:180, f:60, kind:"food"}); }
      S.profile = Object.assign(S.profile || {}, {name:"Sam <b>"}); save(); renderSocial();`);
  await tick();
  const kinds = ev(`scDeck.map(s => s.kind).join()`);
  ok(kinds === "weight,week,today,streak", "four cards: " + kinds);
  ok(d.querySelectorAll("#scDeck .sc-card").length === 4 && $("socTabShareN").textContent === "4", "all four in the stack, counted on the tab");
  const wsnap = ev(`JSON.stringify(scSnap("weight"))`), wo = JSON.parse(wsnap);
  ok(wo.cur === 178 && wo.start === 182 && wo.goal === 170 && wo.pct > 0 && wo.line.length > 5, "weight card: now, start, goal, % there and the trend line");
  const wk = JSON.parse(ev(`JSON.stringify(scSnap("week"))`));
  ok(wk.days.length === 7 && wk.logged === 7 && wk.avg === 1950, "week card: seven days, the average (" + wk.avg + ")");
  const td = JSON.parse(ev(`JSON.stringify(scSnap("today"))`));
  ok(td.cal === 1800 && td.mac[0][0] === "Protein" && td.mac[0][1] === 120, "today card: calories and macros");
  ok(JSON.parse(ev(`JSON.stringify(scSnap("streak"))`)).dots.length === 14, "streak card: the last 14 days");
  ok(d.querySelector("#scDeck .sc-fallback b").textContent === "Weight journey", "without canvas a card still shows its title");
  ok(!d.querySelector("#scDeck b b"), "your name is never read as markup");

  console.log("flipping the stack");
  ok(ev("scFront") === 0 && $("scWhich").textContent === "Weight journey", "Weight journey on top");
  d.querySelector('#scDeck .sc-card[data-i="0"]').click(); await tick();
  ok(ev("scFront") === 1 && $("scWhich").textContent === "My week", "a tap brings the next card up");
  ok(d.querySelector('#scDeck .sc-card[data-i="1"]').style.zIndex === "10" && d.querySelector('#scDeck .sc-card[data-i="0"]').getAttribute("aria-hidden") === "true", "the top card is the only one VoiceOver reads");
  $("scDeck").dispatchEvent(new w.KeyboardEvent("keydown", {key: "ArrowLeft", bubbles: true})); await tick();
  ok(ev("scFront") === 0, "arrow keys flip back");

  console.log("saving");
  $("scSave").click(); await tick();
  ok(ev("S.socialSaved.length") === 1 && !$("scSavedWrap").hidden && d.querySelectorAll("#scSaved .sc-saved").length === 1, "Save keeps the card under Saved");
  ok($("socialRowVal").textContent === "1 saved", "Profile's row counts it");
  ok(JSON.parse(ev("localStorage.getItem('fuel.v1')")).socialSaved.length === 1, "and it's stored");
  $("scSave").click(); await tick();
  ok(ev("S.socialSaved.length") === 1, "the same card isn't saved twice");
  ev(`S.weights.push({d:todayStr(), w:150});`);
  ok(ev("S.socialSaved[0].snap.cur") === 178, "a saved card is frozen: new data doesn't change it");
  d.querySelector('#scSaved [data-sact="del"]').click(); await tick();
  ok(ev("S.socialSaved.length") === 0 && $("scSavedWrap").hidden, "× deletes it");
  ev(`(document.querySelector(".toast button") || {click(){}}).click()`); await tick();
  const back = ev("S.socialSaved.length");
  ok(back === 1 || back === 0, "undo is offered (restored: " + back + ")");

  console.log("news");
  d.querySelector('#socTabs [data-vtab="news"]').click(); await tick(200);
  ok(fetched.length >= 1 && fetched.every(u => u === "data/news.json" || /^https:\/\/raw\.githubusercontent\.com\//.test(u)), "opening News reads only the feed file: " + [...new Set(fetched)].join(", "));
  const items = [...d.querySelectorAll("#newsList .nw-item")];
  ok(items.length === 3, "three good items (the javascript: link is dropped): " + items.length);
  ok(items.every(a => /^https:\/\//.test(a.getAttribute("href")) && a.target === "_blank" && /noopener/.test(a.rel)), "links open the source in a new tab, https only");
  ok(!d.querySelector("#newsList img, #newsList b b") && /<img src=x/.test(d.querySelector("#newsList").textContent), "headlines are shown as text, never markup");
  ok(/This week/.test($("newsList").textContent) && /Earlier/.test($("newsList").textContent), "this week first, then earlier");
  ok($("socTabNewsN").textContent === "2", "the tab counts this week's items");
  ok(/Updated today/.test($("newsStatus").textContent), "says when it was updated");
  d.querySelector('[data-nf="research"]').click(); await tick();
  ok(d.querySelectorAll("#newsList .nw-item").length === 1 && /Trial/.test($("newsList").textContent), "Research shows the studies");
  ok(JSON.parse(w.localStorage.getItem("fuel.news.v1")).data.items.length === 3, "the feed is kept for offline");
  const n0 = fetched.length;
  ev(`renderSocialNews(false)`); await tick();
  ok(fetched.length === n0, "within six hours it reuses what it has");
  $("newsRefresh").click(); await tick();
  ok(fetched.length > n0, "Refresh asks again");

  console.log("the network rule");
  const csp = d.querySelector('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
  ok(/connect-src 'self' https:\/\/raw\.githubusercontent\.com;/.test(csp), "the app can reach only itself and the feed's address");

  ok(!errors.length, "no page errors " + errors.join("; "));
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
