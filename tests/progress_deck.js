/* One on-goal rule and the Progress deck (2026.12.06-j).
   - goalBand / calOnGoal in core.js is the only place that decides whether a day's calories were on
     goal: the week squares, the weekly review, the Consistency heatmap, adherence and the dial's day
     colours must all count the same days (they used 90%+, 85–115% and ±10% before)
   - the dial has a "Well over target" state past the top of the band on a gain or maintain plan
   - the muscle estimate's lean share follows training and protein (Forbes; Bray 2012 overfeeding)
   - the Progress header is a swipeable deck: Weight, Energy, Macros, with a slider whose thumb
     follows the pages; Energy and Macros read the same numbers as the week tiles */
const fs = require("fs"), path = require("path");
const { JSDOM } = require("jsdom");
const H = require("./_harness"), html = H.appHtml();
const css = fs.readFileSync(path.join(__dirname, "..", "styles.css"), "utf8");
const gestures = fs.readFileSync(path.join(__dirname, "..", "js", "gestures.js"), "utf8");

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 80));

(async () => {
  const errors = [];
  const dom = new JSDOM(html, {
    url: "https://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) {
      w.addEventListener("error", e => errors.push(String(e.message)));
      w.localStorage.setItem("fuel.flags.v1", JSON.stringify({ zeroReset: 1, calcNet: 1, snap1: 1, liq1: 1 }));
    }
  });
  const w = dom.window, d = w.document, ev = x => w.eval(x), $ = id => d.getElementById(id);
  await tick(150);

  /* a lean-gain plan: maintenance 2,400 + 250 = a 2,650 goal. Three weeks of logs on a 7-day cycle:
     on goal, at maintenance (the band's floor), under, near the top, well over, on goal, far under */
  const CYCLE = [2650, 2400, 2300, 3000, 3200, 2700, 1500];
  ev(`S.goals.maintenance = 2400; S.goals.surplus = 250; S.goals.protein = 140; S.profile = S.profile || {};
      for(let i=1;i<=21;i++){ const ds = addDays(todayStr(), -i); S.days[ds] = emptyDay();
        S.days[ds].meals.lunch.push({id:"m"+i, n:"Meal", cal:${JSON.stringify(CYCLE)}[(i-1)%7], p:i%3 ? 150 : 100, c:300, f:80, kind:"food"}); }
      save(); renderAll();`);
  await tick();
  const dsAgo = i => ev(`addDays(todayStr(), -${i})`);
  /* the rule, written out here on its own, to check the app against */
  const mine = cal => cal >= 2400 && cal <= 2650 * 1.15;

  console.log("the band");
  const b = ev(`goalBand("${dsAgo(1)}")`);
  ok(b && b.kind === "gain" && b.t === 2650, "a gain day's band is measured against its 2,650 goal");
  ok(b.lo === 2400, "it starts at maintenance (2,400): under that nothing is gained");
  ok(Math.abs(b.hi - 3047.5) < 0.01, "it ends at 115% of the goal (3,047)");
  ok(CYCLE.every((c, i) => ev(`calOnGoal("${dsAgo(i + 1)}", ${c})`) === mine(c)), "calOnGoal matches the rule for every day in the cycle");
  ok(!ev(`calOnGoal("${dsAgo(1)}", 0)`), "nothing eaten is never on goal");

  console.log("every screen counts the same days");
  const want = n => { let k = 0; for (let i = 1; i <= n; i++) if (mine(CYCLE[(i - 1) % 7])) k++; return k; };
  ok([...Array(21)].every((_, i) => ev(`dayHit("${dsAgo(i + 1)}")`) === mine(CYCLE[i % 7])), "dayHit (adherence, medals, the helper) agrees day by day");
  const ad = ev(`adherenceStats()`);
  ok(ad.n === 13 && ad.hit === want(13), "adherence over 14 days: " + ad.hit + " of " + ad.n + " on goal");
  ok(ad.under === 3 && ad.over === 2, "its misses split into under (" + ad.under + ") and over (" + ad.over + ") by the same band");
  const wr = ev(`weeklyReviewData()`);
  ok(wr.ok && wr.n === 7 && wr.adh === Math.round(want(7) / 7 * 100), "the weekly review: " + wr.adh + "% on goal over the last 7 days");
  ev(`paintHeatmap()`);
  ok($("hmSum").textContent === Math.round(want(21) / 21 * 100) + "% on goal", "the Consistency heatmap: " + $("hmSum").textContent);
  ev(`weekOffset = 1; paintWeek();`); await tick();
  const days = ev(`weekDays(1)`), tots = days.map(x => ev(`dayTotals("${x.k}")`));
  w.__days = days; w.__tots = tots;
  const cs = ev(`weekMetricStats(__days, __tots, "cal")`);
  ok(cs.fin.length === 7 && cs.hits === 4, "last week's calorie squares: 4 of 7 on goal");
  ok(cs.rows.every(r => r.hit === mine(r.v)), "each square's verdict matches the rule");
  ok(cs.rows.filter(r => r.over).every(r => r.v === 3200), "only the 3,200 day is marked over");

  console.log("the dial and the week strip");
  const iOver = CYCLE.indexOf(3200) + 1, iOn = CYCLE.indexOf(2650) + 1, iLow = CYCLE.indexOf(1500) + 1;
  const stOver = ev(`statusInfo("${dsAgo(iOver)}")`);
  ok(stOver.cls === "over" && stOver.title === "Well over target", "3,200 on a 2,650 goal reads Well over target");
  ok(ev(`statusInfo("${dsAgo(CYCLE.indexOf(3000) + 1)}")`).cls !== "over", "3,000 (inside the band) doesn't");
  ok(ev(`dayVerdict("${dsAgo(iOn)}")`).col === ev(`CLR.good`), "an on-goal day's ring is green");
  ok(ev(`dayVerdict("${dsAgo(iOver)}")`).col === ev(`CLR.deep`), "a well-over day's ring is dark green, like the dial (2026.12.06-q)");
  ok(ev(`dayVerdict("${dsAgo(iLow)}")`).col !== ev(`CLR.good`), "a far-under day isn't green");
  ok(/on goal/.test(ev(`dayRing("${dsAgo(iOn)}")`).label), "VoiceOver hears \"on goal\" on the ring");

  console.log("maintain and cut plans use their own bands");
  const T = ev(`todayStr()`);
  ev(`S.goals.surplus = 0; save();`);
  const bm = ev(`goalBand("${T}")`);
  ok(bm.kind === "even" && Math.round(bm.lo) === 2160 && Math.round(bm.hi) === 2640, "maintain: 90–110% of 2,400");
  ok(ev(`goalBand("${dsAgo(1)}")`).kind === "gain", "a past day keeps the band of the plan it was logged under");
  ev(`S.days["${T}"] = emptyDay(); S.days["${T}"].meals.lunch.push({id:"t", n:"Meal", cal:2700, p:150, c:300, f:80, kind:"food"}); save();`);
  ok(ev(`statusInfo("${T}")`).cls === "over", "2,700 on maintain reads Well over target");
  ev(`S.days["${T}"].meals.lunch[0].cal = 2500; save();`);
  ok(ev(`statusInfo("${T}")`).cls !== "over" && ev(`calOnGoal("${T}", 2500)`), "2,500 on maintain is on goal");
  ev(`S.goals.surplus = -500; save();`);
  const bc = ev(`goalBand("${T}")`);
  ok(bc.kind === "cut" && Math.round(bc.lo) === 1425 && Math.round(bc.hi) === 2090, "cut: 75–110% of a 1,900 target");
  ok(!ev(`calOnGoal("${T}", 2300)`) && ev(`calOnGoal("${T}", 1800)`) && !ev(`calOnGoal("${T}", 1300)`), "on a cut 1,800 is on goal; 2,300 (over) and 1,300 (too far under) aren't");
  ev(`delete S.days["${T}"]; S.goals.surplus = 250; save(); renderAll();`); await tick();

  console.log("the muscle estimate");
  ev(`S.weights = []; for(let i=20;i>=0;i-=2) S.weights.push({d:addDays(todayStr(), -i), w:170 + (20-i)*0.08}); save();`);
  const ms = ev(`muscleStats()`);
  ok(ms.ok, "three weeks of weigh-ins give an estimate");
  ok(ms.sessWk === 0 && ms.lean <= 0.40, "no training logged: at most 40% of the gain counts as muscle (" + Math.round(ms.lean * 100) + "%)");
  ok(ms.muscle <= ms.dW * 0.4 + 1e-9 && ms.fat >= ms.dW * 0.6 - 1e-9, "muscle + fat add up to the scale's gain");
  ok(ms.avgSurPct > 0 && ms.avgSurPct < 20, "the surplus is measured against each day's maintenance (" + ms.avgSurPct.toFixed(1) + "%)");

  console.log("the Progress deck");
  const pages = [...d.querySelectorAll("#progPager > .pgr-pg")];
  ok(pages.map(p => p.id).join() === "pgrWeight,pgrEnergy,pgrMacros", "three pages: Weight, Energy, Macros");
  ok(pages.every(p => p.getAttribute("role") === "tabpanel"), "each page is a tab panel");
  const tabs = [...d.querySelectorAll("#progTabs [role=tab]")];
  ok($("progTabs").getAttribute("role") === "tablist" && tabs.length === 3, "the slider is a tab list with three stops");
  ok(tabs.every((t, i) => $(t.getAttribute("aria-controls")) === pages[i] && pages[i].getAttribute("aria-labelledby") === t.id), "each stop names its page and back");
  ok(!!$("wtHero") && $("wtHero").closest(".pgr-pg") === pages[0], "the weight panel you liked is the first page, unchanged");
  ok($("egRange").textContent === "Last week" && $("mcRange").textContent === "Last week", "Energy and Macros follow the week you're looking at");
  const avg = cs.avg;
  ok($("egAvg").textContent === Math.round(avg).toLocaleString(), "Energy's middle is the week tiles' average (" + $("egAvg").textContent + ")");
  ok($("egSub").textContent === "4 of 7 days on goal", "and the same on-goal count");
  ok(d.querySelectorAll("#egDial .eg-day.trk").length === 7, "the inner ring has one segment per day");
  ok([...d.querySelectorAll("#egDial .eg-day[stroke]")].filter(p => p.getAttribute("stroke") === ev(`CLR.good`)).length === 4, "four of them green, like the week strip's rings");
  ok(/AVERAGE \d+% OF GOAL/.test($("egDial").textContent), "the arc says how the week averaged against the goal");
  ok($("egTiles").querySelectorAll(".wt-tile").length === 3 && /Eating/.test($("egTiles").textContent) && /Scale/.test($("egTiles").textContent), "tiles: what your eating predicts, what the scale says, what you burn");
  const ps = ev(`weekMetricStats(__days, __tots, "p")`);
  ok($("mcP").textContent === Math.round(ps.avg) + "g", "Macros' middle is the week's protein average (" + $("mcP").textContent + ")");
  ok(d.querySelectorAll("#mcRings .mc-trk").length === 3 && d.querySelectorAll("#mcTiles .wt-tile").length === 3, "three rings and three tiles: protein, carbs, fat");
  ok(/short on \d of 7 days/.test($("mcNote").textContent), "the protein note counts the short days: " + $("mcNote").textContent);

  console.log("the slider follows the pages");
  const pg = $("progPager"); let sl = 0;
  Object.defineProperty(pg, "clientWidth", { configurable: true, get: () => 390 });
  Object.defineProperty(pg, "scrollLeft", { configurable: true, get: () => sl, set: v => { sl = v; } });
  pg.scrollTo = null;
  const sel = () => tabs.findIndex(t => t.getAttribute("aria-selected") === "true");
  ev(`pgrGo(2, false)`);
  ok(sl === 780 && sel() === 2 && $("progTabs").style.getPropertyValue("--pgr-x") === "2.0000", "go to Macros: the pages slide, the thumb sits on Macros");
  sl = 195; pg.dispatchEvent(new w.Event("scroll"));
  ok($("progTabs").style.getPropertyValue("--pgr-x") === "0.5000", "mid-swipe the thumb is half way between Weight and Energy");
  tabs[1].dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
  ok(sl === 390 && sel() === 1 && tabs[1].tabIndex === 0 && tabs[0].tabIndex === -1, "tap Energy: it slides there and takes the focus stop");
  $("progTabs").dispatchEvent(new w.KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
  ok(sl === 0 && sel() === 0, "the left arrow key steps back to Weight");
  ok(/\.pgr\{[^}]*scroll-snap-type:x mandatory/.test(css) && /\.pgr-pg\{[^}]*scroll-snap-stop:always/.test(css), "each page snaps into place, one at a time");
  ok(/\.pgr-thumb\{[^}]*translateX\(calc\(var\(--pgr-x\) \* 100%\)\)/.test(css), "the thumb is moved by --pgr-x");
  ok(/closest\("\.pgr"\); if\(pgr && pgr\.scrollLeft>4\) return;/.test(gestures), "swiping back through the pages doesn't trigger the edge swipe that leaves Progress");

  ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
