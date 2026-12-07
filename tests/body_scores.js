/* Water, fatigue, bloat and adherence from your profile and your log (2026.12.02-f).
   1. Water: drinks you log as food count; fiber supplements, alcohol and a high-protein,
      salty day raise the target; powders get a one-tap "mixed in water", with undo.
   2. Fatigue: reads the day you're viewing, scales alcohol and meal size to you, counts
      caffeine and a run of under-fueled days, and says what's coming.
   3. Bloat: carbonation, sugar alcohols, creatine loading, fiber vs that day's own week,
      and tomorrow's scale after a salty day.
   4. Adherence: why misses missed, the run you're on, what today needs, and where it's heading.
   5. Each wheel opens its own sheet and follows the day you're looking at. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();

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
  const w = dom.window, d = w.document;
  await tick();
  const ev = x => w.eval(x), $ = id => d.getElementById(id);
  ev(`S.customFoods.push(
    {n:"Whole milk", s:"1 cup (240 mL)", g:247, mlS:240, dens:1.03, cal:150, p:8, c:12, f:8, nutrs:[], kind:"food"},
    {n:"Coffee", s:"12 fl oz", cal:5, p:0, c:0, f:0, nutrs:[{n:"Caffeine", amt:140, u:"mg"}], kind:"food"},
    {n:"Decaf coffee", s:"12 fl oz", cal:5, p:0, c:0, f:0, nutrs:[], kind:"food"},
    {n:"Olive oil", s:"1 tbsp (15 mL)", g:14, mlS:15, cal:120, p:0, c:0, f:14, nutrs:[], kind:"food"},
    {n:"Marinara sauce", s:"1/2 cup (125 mL)", g:125, mlS:125, cal:70, p:2, c:10, f:2, nutrs:[], kind:"food"},
    {n:"IPA beer", s:"12 fl oz", cal:200, p:2, c:18, f:0, nutrs:[], kind:"food"},
    {n:"Cola soda", s:"12 fl oz (355 mL)", mlS:355, cal:140, p:0, c:39, f:0, nutrs:[{n:"Sugars", amt:39, u:"g"}], kind:"food"},
    {n:"Psyllium husk fiber", s:"1 tbsp (6 g)", g:6, cal:20, p:0, c:5, f:0, nutrs:[{n:"Dietary Fiber", amt:5, u:"g"}], kind:"supp"},
    {n:"Whey protein", s:"1 scoop (31 g)", g:31, cal:120, p:24, c:3, f:1, nutrs:[], kind:"supp"},
    {n:"Creatine monohydrate", s:"1 scoop (5 g)", g:5, cal:0, p:0, c:0, f:0, nutrs:[], kind:"supp"},
    {n:"Protein bar", s:"1 bar (60 g)", g:60, cal:200, p:20, c:22, f:7, nutrs:[{n:"Sugar Alcohol", amt:18, u:"g"}], kind:"food"},
    {n:"Chicken breast", s:"4 oz (113 g)", g:113, cal:187, p:35, c:0, f:4, nutrs:[{n:"Sodium", amt:80, u:"mg"}], kind:"food"},
    {n:"Salty soup", s:"1 can (500 g)", g:500, cal:300, p:12, c:30, f:10, nutrs:[{n:"Sodium", amt:2200, u:"mg"}], kind:"food"},
    {n:"Meal", s:"1 plate", cal:500, p:40, c:50, f:15, nutrs:[{n:"Sodium", amt:500, u:"mg"}], kind:"food"});
    S.goals.maintenance = 2600; S.goals.surplus = 250; S.goals.mode = "lean"; S.goals.protein = 150; S.goals.carbs = 330; S.goals.fat = 80;
    S.goals.profile.activityKey = "moderate"; S.goals.profile.sex = "m"; S.goals.profile.weightLb = 180; S.weights = [];
    S.days = {}; save();`);
  const T = ev("todayStr()"), Y = ev("addDays(todayStr(),-1)");
  const log = (m, n, q, ds) => ev(`(()=>{ const k=${JSON.stringify(ds || T)}; if(!S.days[k]) S.days[k]=emptyDay(); const e=snapEntry(findFood(${JSON.stringify(n)}), ${q||1}); e.t=Date.now(); S.days[k].meals.${m}.push(e); save(); return e.id; })()`);
  const reset = () => ev(`S.days = {}; save();`);

  console.log("water: what counts toward it");
  ok(ev(`waterCalc(todayStr()).target`) === 9 && ev(`waterCalc(todayStr()).baseOz`) === 70, "base: 2,600 kcal × 1.0 mL × 80% = 2,080 mL ≈ 70 oz → 9 glasses");
  log("breakfast", "Whole milk"); log("breakfast", "Coffee");
  ok(Math.abs(ev(`hyDay(todayStr()).drinkOz`) - (240 + 354.9) / 29.5735) < 0.3, "milk (240 mL) and a 12 fl oz coffee count: " + ev(`hyDay(todayStr()).drinkOz`) + " oz");
  log("dinner", "Olive oil"); log("dinner", "Marinara sauce"); log("dinner", "IPA beer");
  ok(ev(`hyDay(todayStr()).drinks.length`) === 2, "olive oil, marinara and beer don't count as water");
  ev(`day().waterOz = 16; save(); renderDiary();`);
  ok(Math.abs(ev(`fluidOz(todayStr())`) - 36.1) < 0.3 && /^36 \//.test($("waterLabel").textContent), "the water card shows bottles + drinks: " + $("waterLabel").textContent);
  const wInfo = ev(`drinksInfo().b`);
  ok(/From your log/.test(wInfo) && /Water 16 oz/.test(wInfo) && /Whole milk/.test(wInfo) && /Killer 2014/.test(wInfo), "the (i) sheet lists where it came from, and that coffee counts");
  ok([...d.querySelectorAll("#drinkList > .logrow .nmt")].map(x => x.textContent).join(",") === "Water" && /Also counted: Whole milk \(Breakfast\), Coffee \(Breakfast\)/.test($("drinkList").textContent), "the card shows the water as a row and notes the milk and coffee");
  ok(Math.abs(ev(`dayTotals(todayStr()).waterRatio`) - ev(`fluidOz(todayStr())/(waterTarget(todayStr())*8)`)) < 1e-9, "everything that reads water (fatigue, medals, charts) sees the same total");

  console.log("water: what raises the target");
  reset();
  log("supplements", "Psyllium husk fiber");
  let wc = ev(`waterCalc(todayStr())`);
  ok(wc.adds.some(a => a.k === "fiber") && wc.target === 10, "a psyllium dose adds a full glass (8 oz): 9 → 10 glasses");
  ev(`S.days[todayStr()].alc = {shot:0, beer:2, cocktail:0}; save();`);
  wc = ev(`waterCalc(todayStr())`);
  ok(wc.adds.some(a => a.k === "alc" && Math.round(a.ml) === 280), "2 beers add ≈280 mL (≈5 oz each)");
  reset();
  log("lunch", "Chicken breast", 5);
  wc = ev(`waterCalc(todayStr())`);
  const sol = wc.adds.find(a => a.k === "solute");
  ok(sol && Math.round(sol.ml) === Math.round((175 - 100) * 5.7 / 800 * 1000) && /175 g protein/.test(sol.label), "175 g protein adds water for the extra urea: " + (sol && Math.round(sol.ml)) + " mL");
  log("lunch", "Chicken breast", 10);
  ok(Math.round(ev(`waterCalc(todayStr())`).adds.find(a => a.k === "solute").ml) === 946, "…capped at 32 oz");
  reset();
  log("lunch", "Meal");
  ok(!ev(`waterCalc(todayStr())`).adds.length, "a normal day adds nothing");
  log("supplements", "Creatine monohydrate");
  ok(!ev(`waterCalc(todayStr())`).adds.length, "creatine adds nothing (ISSN 2017)");

  console.log("water: powders mixed in water");
  const wid = log("supplements", "Whey protein");
  ev(`renderDiary()`);
  const chip = () => [...d.querySelectorAll("#waterFrom .wb-mixbtn")].find(b => b.dataset.id === wid);
  ok(chip() && /Whey protein/.test(chip().textContent) && /\+8 oz/.test(chip().textContent), "whey gets a “mixed in water? +8 oz” chip");
  ok([...d.querySelectorAll("#waterFrom .wb-mixbtn")].some(b => /Creatine/.test(b.textContent)), "creatine powder too");
  chip().click();
  ok(ev(`S.days[todayStr()].waterOz`) === 8 && !chip(), "one tap adds 8 oz and the chip goes away");
  ok(/Added 8 oz of water/.test($("toastMsg").textContent), "a toast says what it added: " + $("toastMsg").textContent);
  $("toastBtn").click();
  ok(ev(`S.days[todayStr()].waterOz`) === 0 && !!chip(), "Undo takes the water back and the chip returns");

  console.log("fatigue: the day you're viewing, scaled to you");
  reset();
  ok(ev(`tiredLevel(${JSON.stringify(Y)}).live`) === false && ev(`tiredLevel(todayStr()).live`) === true, "a past day is read as that day (as of 9 pm)");
  ev(`S.days[${JSON.stringify(Y)}] = emptyDay(); S.days[${JSON.stringify(Y)}].alc = {shot:0, beer:3, cocktail:0}; save();`);
  const big = ev(`tiredLevel(todayStr()).score`);
  ev(`S.goals.profile.sex = "f"; S.goals.profile.weightLb = 125; save();`);
  const small = ev(`tiredLevel(todayStr()).score`);
  ok(small > big && /hits harder at your size/.test(ev(`tiredLevel(todayStr()).why.join(" ")`)), "3 drinks weigh more on a 125 lb woman than a 180 lb man: " + small + " vs " + big);
  ok(ev(`alcBodyFactor()`) > 1.4 && /Widmark/.test(ev(`fatigueSectionHTML(todayStr())`)), "the sheet says how it's scaled");
  ev(`S.goals.profile.sex = "m"; S.goals.profile.weightLb = 180; S.days = {}; save();`);
  ev(`S.goals.maintenance = 4000; save();`);
  ok(ev(`bigMealKcal()`) === 1400, "a big meal at 4,000 kcal maintenance is 1,400+ (35%)");
  ev(`S.goals.maintenance = 2600; save();`);
  ok(Math.round(ev(`bigMealKcal()`)) === 910, "…and 910+ at 2,600");

  log("breakfast", "Coffee");
  /* 2026.12.03: plenty of water, so the after-2-pm "water under half" rule can't add to the score
     when the suite runs in the afternoon (this check failed after 2 pm) */
  ev(`S.days[todayStr()].meals.breakfast[0].t = Date.now() - 3600e3; S.days[todayStr()].waterOz = 400; save();`);
  const tc = ev(`tiredLevel(todayStr())`);
  /* 2026.12.03-b: measured against the same day with that cup made decaf, so the rules that depend on
     the hour cancel out (after 3 pm, 5 kcal eaten is "running on fumes": this failed after 3 pm) */
  /* 2026.12.04-f: a label's caffeine number now wins over the name, so the decaf cup drops the label's 140 mg too */
  const decafScore = ev(`(function(){ const e = S.days[todayStr()].meals.breakfast[0], n = e.n, nu = e.nutrs; e.n = "Decaf coffee"; e.nutrs = []; const s = tiredLevel(todayStr()).score; e.n = n; e.nutrs = nu; return s; })()`);
  ok(/Coffee at .* is still working/.test(tc.why.join(" ")) && tc.score === decafScore - 5, "coffee an hour ago is still lifting you (−5): " + tc.score + " vs " + decafScore + " decaf");
  reset();
  log("breakfast", "Decaf coffee");
  ok(ev(`cafEntries(todayStr()).length`) === 0, "decaf doesn't count as caffeine");

  reset();
  for (let i = 1; i <= 3; i++) ev(`(()=>{ const k = addDays(todayStr(), -${i}); S.days[k] = emptyDay(); S.days[k].meals.lunch = [snapEntry(findFood("Meal"), 3)]; })(); save();`);
  ok(/averaged 53% of your calorie goal over the last 3 days/.test(ev(`tiredLevel(todayStr()).why.join(" ")`)), "3 days at 1,500 of 2,850 kcal → a multi-day drag (RED-S)");

  console.log("bloat");
  reset();
  log("lunch", "Meal"); log("lunch", "Cola soda");
  ok(/bubbles are swallowed gas/.test(ev(`bloatScore(todayStr()).why.join(" ")`)), "a soda adds carbonation");
  log("snacks", "Protein bar");
  ok(/18g sugar alcohols/.test(ev(`bloatScore(todayStr()).why.join(" ")`)), "18 g of sugar alcohols in a protein bar adds gas");
  log("supplements", "Creatine monohydrate", 2);
  ok(/10g creatine today/.test(ev(`bloatScore(todayStr()).why.join(" ")`)), "10 g of creatine at once → stomach upset (Ostojic 2008)");
  log("supplements", "Psyllium husk fiber");
  ok(/without much water/.test(ev(`bloatScore(todayStr()).why.join(" ")`)), "psyllium without its water");

  reset();
  for (let i = 1; i <= 4; i++) ev(`(()=>{ const k = addDays(todayStr(), -${i}); S.days[k] = emptyDay(); S.days[k].meals.lunch = [snapEntry(findFood("Meal"), 4)]; })(); save();`);
  log("lunch", "Meal", 2); log("dinner", "Salty soup", 1);
  const bl = ev(`bloatScore(todayStr())`);
  ok(/Tomorrow's weigh-in: 1,200 mg more salt than your usual 2,000 mg can hold up to 0\.8 lb of water/.test(bl.ahead.join(" ")), "a salty day warns about tomorrow's scale: " + bl.ahead[0]);

  ev(`for(let i=1;i<=4;i++){ const k = addDays(todayStr(), -i); S.days[k].meals.lunch.push(snapEntry(findFood("Psyllium husk fiber"), i===1 ? 6 : 1)); } save();`);
  const yb = ev(`bloatScore(addDays(todayStr(), -1))`);
  ok(/Fiber jumped to 30g vs your usual 5g/.test(yb.why.join(" ")), "yesterday's 30 g fiber is compared with the days before it (5 g), not with itself: " + yb.why.find(x => /Fiber/.test(x)));

  console.log("adherence");
  reset();
  const put = (i, n, q) => ev(`(()=>{ const k = addDays(todayStr(), -${i}); S.days[k] = emptyDay(); S.days[k].meals.lunch = [snapEntry(findFood(${JSON.stringify(n)}), ${q})]; })(); save();`);
  put(6, "Meal", 4);    /* 2,000: under */
  put(5, "Meal", 7);    /* 3,500: over */
  put(4, "Meal", 5.7);  /* 2,850: hit */
  put(3, "Meal", 5.7); put(2, "Meal", 5.7); put(1, "Meal", 5.7);
  const a = ev(`adherenceStats()`);
  ok(a.n === 6 && a.hit === 4 && a.pct === 67, "4 of 6 days: 67%");
  ok(a.under === 1 && a.over === 1 && a.run === 4, "1 under, 1 over, 4 hits in a row");
  ok(a.ifHit === 71 && a.ifMiss === 57, "next day: 71% if it hits, 57% if not");
  log("lunch", "Meal", 2);
  const td = ev(`adherenceToday()`);
  ok(Math.round(td.calNeed) === 1600 && Math.round(td.lo) === 2600 && Math.round(td.pNeed) === 55 && ev(`goalBand(todayStr()).lo`) === td.lo, "today: 1,600 kcal more and it counts: on a lean bulk the band starts at maintenance (2,600), not 90% of the goal (2026.12.06-j); 55 g protein still reported");
  const o = ev(`adherenceOutlook()`);
  ok(o.n === 6 && Math.abs(o.rate - ((2000 + 3500 + 2850 * 4) / 6 - 2600) * 7 / 3500) < 1e-9, "pace from your logged days: " + o.rate.toFixed(2) + " lb/wk vs plan " + o.plan.toFixed(2));
  ev(`S.goals.weight = 185; S.goals.weightStart = 175; S.weights = [{d: addDays(todayStr(), -7), w: 175}, {d: todayStr(), w: 180}]; save();`);
  const o2 = ev(`adherenceOutlook()`);
  ok(o2.weeks === Math.ceil(5 / o2.rate) && !!o2.eta, "with a weight goal: about " + o2.weeks + " weeks, around " + o2.eta);
  const ah = ev(`adhSectionHTML()`);
  ok(/Misses: 1 under your calories · 1 over/.test(ah) && /4 hits in a row/.test(ah) && /more and today counts/.test(ah) && /Where it's heading/.test(ah) && /you'd reach 185 lb/.test(ah), "the adherence sheet says all of it");

  console.log("dial arcs: a tap shows the full name; the name opens Day scores at its tab (2026.12.02-x)");
  /* 2026.12.02-q: the scores are SVG arcs around the calorie ring (no .click() on SVG) */
  const tap = id => $(id).dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
  const onTab = () => (d.querySelector("#infoBody .wopanes") || {}).dataset ? d.querySelector("#infoBody .wopanes").dataset.tab : "";
  ev(`renderDiary()`);
  const tipName = () => $("dtip").textContent, tipOn = () => $("dtip").classList.contains("on");
  const tipOpens = () => { $("dtip").dispatchEvent(new w.MouseEvent("click", { bubbles: true })); };
  tap("adhWheelH");
  ok(tipOn() && tipName() === "Adherence" && $("infoTitle").textContent !== "Day scores", "tapping the adherence arc shows its full name");
  tipOpens();
  ok($("infoTitle").textContent === "Day scores" && onTab() === "adh" && /Where it's heading/.test(d.querySelector('#infoBody [data-pane="adh"]').textContent), "…and the name opens Day scores at Adherence");
  ev(`document.querySelectorAll(".sheet.open").forEach(s=>s.classList.remove("open"))`);
  tap("tiredWheelH");
  ok(tipOn() && tipName() === "Fatigue", "tapping the fatigue arc shows its full name");
  tipOpens();
  ok(onTab() === "fatigue" && d.querySelector('#infoBody .wopane.on[data-pane="fatigue"]') && /Fatigue today/.test($("infoBody").textContent), "…and opens the Fatigue tab");
  ev(`document.querySelectorAll(".sheet.open").forEach(s=>s.classList.remove("open"))`);
  tap("bloatWheelH");
  ok(tipName() === "Bloat", "tapping the bloat arc shows Bloat");
  tipOpens();
  ok(onTab() === "bloat" && d.querySelector('#infoBody [data-wotab="bloat"]').classList.contains("on"), "…and opens the Bloat tab");
  ev(`document.querySelectorAll(".sheet.open").forEach(s=>s.classList.remove("open"))`);
  $("adhWheelH").dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  ok(tipOn() && tipName() === "Adherence", "Enter on a focused arc shows its name too");
  ev(`document.querySelectorAll(".sheet.open").forEach(s=>s.classList.remove("open"))`);
  tap("statusPill");
  ok($("zoneSheet").classList.contains("open"), "the long zone arc opens what the colors mean");
  ev(`document.querySelectorAll(".sheet.open").forEach(s=>s.classList.remove("open"))`);
  reset();
  ev(`(()=>{ const k = addDays(todayStr(), -1); S.days[k] = emptyDay(); S.days[k].meals.lunch = [snapEntry(findFood("Salty soup"), 2)]; })(); save();`);
  ev(`dayOffset = 0; renderDiary();`);
  const bToday = $("bloatNumH").textContent;
  ok($("bloatArcH").classList.contains("dnone"), "no bloat score: the arc draws nothing (no stray round dot)");
  ev(`dayOffset = -1; renderDiary();`);
  ok(bToday === "–" && /%$/.test($("bloatNumH").textContent), "the bloat arc follows the day you're viewing: today " + bToday + ", yesterday " + $("bloatNumH").textContent);
  const dash = parseFloat($("bloatArcH").getAttribute("stroke-dasharray"));
  ok(!$("bloatArcH").classList.contains("dnone") && Math.abs(dash - parseFloat($("bloatNumH").textContent)) < 0.01, "…and fills to its score: " + dash + " of 100");
  tap("tiredWheelH");
  tipOpens();
  ok(/Fatigue yesterday/.test($("infoBody").textContent) && /as of 9 pm/.test($("infoBody").textContent), "…and the fatigue tab shows yesterday's score");
  ev(`dayOffset = 0; renderDiary();`);

  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
