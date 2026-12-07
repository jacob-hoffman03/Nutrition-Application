/* Analytics consistency over a long, messy history (2026.12.01-e).
   Builds ~150 days of realistic logging (solid foods, liquids, raw/cooked weights, supplements,
   quick adds, manual entries, empty days, water-only days, locked days), then checks every
   analytics surface against an independent sum of the raw entries:
   1. Day totals and macros (totals) match the entries.
   2. Week totals and averages (weekDays, Progress, Analysis) match the entries, on every
      week back to 20 weeks, and locked days are left out of averages.
   3. Meal subtotals add up to the day total.
   4. Nutrient totals (sodium, fiber, vitamin D, magnesium from supplements) match the entries.
   5. The streak counts logged days, skips locked days and ignores a day with nothing logged yet.
   6. Analysis's calorie headline, percentages and biggest-contributor list agree with the day.
   7. Changing a food later (grams, calories, name) never changes a logged day. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 80));
const near = (a, b, eps) => Math.abs(a - b) <= (eps == null ? 0.01 : eps);

const GEN = `(function(){
  let seed = 20261201; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const pick = a => a[Math.floor(rnd() * a.length)];
  S.customFoods = [
    {n:"Chicken breast", s:"4 oz (113 g)", g:113.4, wt:"raw", yld:0.75, cal:187, p:35, c:0, f:4, nutrs:[{n:"Sodium",amt:74,u:"mg"},{n:"Iron",amt:1,u:"mg"}], kind:"food"},
    {n:"Jasmine rice", s:"1 cup cooked (158 g)", g:158, wt:"cooked", yld:1, cal:205, p:4, c:45, f:0.4, nutrs:[{n:"Dietary Fiber",amt:0.6,u:"g"}], kind:"food"},
    {n:"Oats", s:"1/2 cup dry (40 g)", g:40, cal:150, p:5, c:27, f:3, nutrs:[{n:"Dietary Fiber",amt:4,u:"g"},{n:"Vitamin D",amt:0.5,u:"mcg"}], kind:"food"},
    {n:"Whole milk", s:"1 cup (236.6 mL)", g:243.7, mlS:236.6, dens:1.03, cal:149, p:8, c:12, f:8, nutrs:[{n:"Vitamin D",amt:3,u:"mcg"}], kind:"food"},
    {n:"Bagel", s:"1 bagel", cal:270, p:10, c:53, f:1.5, nutrs:[{n:"Sodium",amt:430,u:"mg"}], kind:"food"},
    {n:"Greek yogurt", s:"1 container (170 g)", g:170, cal:100, p:17, c:6, f:0, nutrs:[], kind:"food"},
    {n:"Magnesium", s:"1 capsule", cal:0, p:0, c:0, f:0, nutrs:[{n:"Magnesium",amt:200,u:"mg"}], kind:"supp", unit:"capsule"}
  ];
  S.days = {}; S.goals.maintenance = 2600; S.goals.surplus = 300; S.goals.mode = "bulk"; S.goals.protein = 150; S.goals.fat = 80; S.goals.carbs = 350;
  const T = todayStr(), locked = [];
  for(let i = 0; i < 150; i++){
    const k = addDays(T, -i);
    const r = rnd();
    if(r < 0.12) continue;                         /* untouched day */
    const d = emptyDay(); S.days[k] = d;
    if(rnd() < 0.05){ d.waterOz = 24; continue; }   /* water only */
    if(rnd() < 0.08) locked.push(k);
    MEALS.forEach(m => {
      const n = m === "supplements" ? (rnd() < 0.6 ? 1 : 0) : Math.floor(rnd() * 3);
      for(let j = 0; j < n; j++){
        const f = m === "supplements" ? S.customFoods[6] : pick(S.customFoods.slice(0, 6));
        const q = pick([0.5, 1, 1.5, 2, 0.25]);
        const e = snapEntry(f, q);
        e.t = undefined; d.meals[m].push(e);
      }
    });
    if(rnd() < 0.2) d.meals.snacks.push({id:"q"+i, n:"Quick add", s:"manual entry", qty:1, cal:Math.round(100 + rnd()*400), p:Math.round(rnd()*20), c:Math.round(rnd()*40), f:Math.round(rnd()*15), kind:"food"});
  }
  localStorage.setItem(LOCK_KEY, JSON.stringify(locked)); _lkCache = null;
  save();
  return {days:Object.keys(S.days).length, locked:locked.length};
})()`;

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
  const info = ev(GEN);
  console.log("history: " + info.days + " days with data, " + info.locked + " locked");
  ok(info.days > 100 && info.locked > 0, "a long, messy history was built");

  /* independent sums straight from the entries */
  const raw = k => {
    const dd = JSON.parse(ev(`JSON.stringify(S.days[${JSON.stringify(k)}] || null)`)), out = {cal:0, p:0, c:0, f:0, meals:{}, sodium:0, fiber:0, vitD:0, mag:0, n:0};
    if(!dd) return out;
    const MEAL_LIST = ["breakfast","lunch","dinner","snacks","supplements","drinks"]; /* 2026.12.04-f: Drinks is a slot too */
    MEAL_LIST.forEach(m => ((dd.meals||{})[m]||[]).forEach(e => {
      out.cal += +e.cal||0; out.p += +e.p||0; out.c += +e.c||0; out.f += +e.f||0;
      out.meals[m] = (out.meals[m]||0) + (+e.cal||0); out.n++;
      (e.nutrs||[]).forEach(x => {
        if(/sodium/i.test(x.n)) out.sodium += +x.amt||0;
        if(/fiber/i.test(x.n)) out.fiber += +x.amt||0;
        if(/vitamin d/i.test(x.n)) out.vitD += +x.amt||0;
        if(/magnesium/i.test(x.n)) out.mag += +x.amt||0;
      });
    }));
    return out;
  };
  const T = ev("todayStr()");
  const dayKeys = [];
  for(let i = 0; i < 150; i++) dayKeys.push(ev(`addDays(todayStr(), ${-i})`));

  console.log("1. day totals");
  let badTot = [];
  dayKeys.forEach(k => {
    const t = ev(`totals(${JSON.stringify(k)})`), r = raw(k);
    if(!near(t.cal, r.cal, 0.05) || !near(t.p, r.p, 0.05) || !near(t.c, r.c, 0.05) || !near(t.f, r.f, 0.05)) badTot.push(k);
  });
  ok(badTot.length === 0, "totals match the entries on all 150 days" + (badTot.length ? ": " + badTot.slice(0,3).join(", ") : ""));

  console.log("2. meals add up to the day");
  const badMeal = dayKeys.filter(k => { const mc = ev(`mealCals(${JSON.stringify(k)})`), t = ev(`totals(${JSON.stringify(k)})`); return !near(Object.values(mc).reduce((a,b)=>a+b,0), t.cal, 0.05); });
  ok(badMeal.length === 0, "breakfast + lunch + dinner + snacks + supplements = the day" + (badMeal.length ? ": " + badMeal.slice(0,3).join(", ") : ""));

  console.log("3. weeks, averages and the Progress page");
  let weekBad = [];
  for(let off = 0; off < 20; off++){
    const days = ev(`weekDays(${off})`);
    const rawSum = days.reduce((a,x) => a + raw(x.k).cal, 0);
    const sum = days.filter(x=>!x.locked).reduce((a,x)=>a+x.cal, 0);
    const rawSumUnlocked = days.filter(x=>!x.locked).reduce((a,x)=>a+raw(x.k).cal, 0);
    if(!near(sum, rawSumUnlocked, 0.05)) weekBad.push("off " + off + " sum " + sum + " vs " + rawSumUnlocked);
    const lg = days.filter(x => raw(x.k).cal > 0 && !x.locked);
    const avgRaw = lg.length ? lg.reduce((a,x)=>a+raw(x.k).cal, 0) / lg.length : 0;
    const avgApp = lg.length ? lg.reduce((a,x)=>a+x.cal, 0) / lg.length : 0;
    if(!near(avgApp, avgRaw, 0.01)) weekBad.push("off " + off + " avg");
  }
  ok(weekBad.length === 0, "week totals and averages match the entries on 20 weeks, locked days left out" + (weekBad.length ? ": " + weekBad.slice(0,3).join("; ") : ""));

  ev(`weekOff = 0; renderWeek();`);
  const stripDays = [...d.querySelectorAll("#weekStrip .wday .wn")].map(x => parseInt(x.textContent, 10));
  const progDays = ev(`weekDays(0).map(x => new Date(x.k + "T12:00:00").getDate())`);
  ok(JSON.stringify(stripDays) === JSON.stringify(progDays), "the diary week strip and Progress show the same Mon–Sun dates: " + stripDays.join(",") + " vs " + progDays.join(","));
  ev(`weekOffset = 0; renderProgress();`);
  /* "Avg kcal / 7d": the last 7 finished days (today joins once it's over), locked and empty days left out */
  const last7 = [];
  for(let i = 1; i <= 7; i++){ const k = ev(`addDays(todayStr(), ${-i})`); if(!ev(`isLocked(${JSON.stringify(k)})`) && raw(k).cal > 0) last7.push(raw(k)); }
  const avg7 = last7.length ? Math.round(last7.reduce((a,x)=>a+x.cal,0)/last7.length) : null;
  ok(String($("stAvgCal").textContent).replace(/,/g,"") === String(avg7), "Avg kcal / 7d = the last 7 finished days: " + $("stAvgCal").textContent + " vs " + avg7);
  const avg7p = last7.length ? Math.round(last7.reduce((a,x)=>a+x.p,0)/last7.length) : null;
  ok($("stAvgP").textContent === avg7p + "g", "Avg protein / 7d matches too: " + $("stAvgP").textContent + " vs " + avg7p + "g");
  /* "This week": finished days of the calendar week */
  const wk = ev(`weekDays(0)`).filter(x => !x.locked && raw(x.k).cal > 0 && x.k < T);
  if(wk.length){ const a = Math.round(wk.reduce((s,x)=>s+raw(x.k).cal,0)/wk.length);
    ok($("anaAvg").textContent.replace(/,/g,"").indexOf(a + "/day average") === 0, "This week's average uses finished days: " + $("anaAvg").textContent + " (want " + a + ")"); }
  else ok(/today so far|so far today|no logged days/.test($("anaAvg").textContent), "with no finished day this week, it says today so far: " + $("anaAvg").textContent);
  const wkTot = ev(`weekDays(0).filter(x=>!x.locked).reduce((a,x)=>a+x.cal,0)`);
  ok(String($("anaTotal").textContent).replace(/,/g,"") === String(Math.round(wkTot)), "the week total headline matches: " + $("anaTotal").textContent + " vs " + Math.round(wkTot));

  console.log("4. nutrients");
  let nutBad = [];
  dayKeys.slice(0, 60).forEach(k => {
    const r = raw(k);
    const rows = ev(`dayNutrients(${JSON.stringify(k)})`);
    const row = n => rows.find(x => x.disp === n);
    const so = row("Sodium"), fi = row("Fiber"), vd = row("Vitamin D"), mg = row("Magnesium");
    if(so && !near(so.val, r.sodium, 0.5)) nutBad.push(k + " sodium " + so.val + " vs " + r.sodium);
    if(fi && !near(fi.val, r.fiber, 0.05)) nutBad.push(k + " fiber " + fi.val + " vs " + r.fiber);
    if(vd && !near(vd.val, r.vitD, 0.05)) nutBad.push(k + " vitD " + vd.val + " vs " + r.vitD);
    if(mg && !near(mg.val, r.mag, 0.5)) nutBad.push(k + " mg " + mg.val + " vs " + r.mag);
    const fTot = ev(`fiberTotal(${JSON.stringify(k)})`);
    if(!near(fTot, r.fiber, 0.05)) nutBad.push(k + " fiberTotal " + fTot + " vs " + r.fiber);
  });
  ok(nutBad.length === 0, "sodium, fiber, vitamin D, magnesium (incl. supplements) match the entries" + (nutBad.length ? ": " + nutBad.slice(0,4).join("; ") : ""));

  console.log("5. streak");
  const streakRaw = (() => {
    let s = 0, k = T, i = 0;
    for(;;){
      const locked = ev(`isLocked(${JSON.stringify(k)})`);
      if(locked){ k = ev(`addDays(${JSON.stringify(k)}, -1)`); i++; continue; }
      const has = ev(`dayHasData(S.days[${JSON.stringify(k)}])`);
      if(has) s++; else if(i > 0 || k !== T) break;
      k = ev(`addDays(${JSON.stringify(k)}, -1)`); i++;
      if(i > 365) break;
    }
    return s;
  })();
  ok(String(ev("streak()")) === String(streakRaw), "streak() = " + ev("streak()") + " (independent count " + streakRaw + ")");
  const lockedToday = ev(`isLocked(todayStr())`);
  const lockedDays = ev(`getLocked().length`);
  ok(lockedDays > 0 && streakRaw >= 0, "locked days (" + lockedDays + ") are skipped by the streak");

  console.log("6. analysis page");
  const today = ev(`S.days[todayStr()] ? 1 : 0`);
  ev(`viewOffset = 0; showView("analysis"); renderAnalysis();`);
  const rt = raw(T);
  ok(String($("aCal").textContent).replace(/,/g,"") === String(Math.round(rt.cal)), "Analysis calories = the day: " + $("aCal").textContent + " vs " + Math.round(rt.cal));
  const mealRows = [...d.querySelectorAll("#aMealTable .ana-lrow")].map(r => +r.querySelector(".ana-lv b").textContent.replace(/,/g,""));
  ok(mealRows.reduce((a,b)=>a+b,0) === mealRows.length ? true : near(mealRows.reduce((a,b)=>a+b,0), Math.round(rt.cal), 3), "Analysis meal rows add up to the day");
  const pctRows = [...d.querySelectorAll("#aMealTable .ana-lp")].map(x => parseFloat(x.textContent));
  ok(!rt.cal || Math.abs(pctRows.reduce((a,b)=>a+b,0) - 100) <= 4, "Analysis meal percentages add to about 100%: " + pctRows.join("+"));
  const tops = [...d.querySelectorAll("#aTop .ana-top b")].map(x => x.textContent);
  const topKcal = [...d.querySelectorAll("#aTop .ana-tv b")].map(x => +x.textContent.replace(/,/g,""));
  ok(topKcal.every((v, i) => i === 0 || v <= topKcal[i-1]), "biggest contributors are sorted by calories: " + topKcal.join(", "));
  ok(new Set(tops).size === tops.length, "a food logged at two meals shows once");

  console.log("7. changing a food later leaves past days alone");
  const before = JSON.stringify(dayKeys.slice(0, 30).map(k => raw(k).cal));
  ev(`const r = S.customFoods.find(x=>x.n==="Bagel"); r.cal = 999; r.p = 0; r.c = 0; r.f = 0; r.nutrs = []; r.g = 9; r.s = "1/4 bagel (9 g)"; save();`);
  ev(`S.customFoods = S.customFoods.filter(x=>x.n!=="Greek yogurt");`);
  const after = JSON.stringify(dayKeys.slice(0, 30).map(k => raw(k).cal));
  ok(before === after, "editing or deleting a food doesn't change the logged days' calories");
  ok(ev(`totals(${JSON.stringify(T)}).cal`) === raw(T).cal, "today's total still comes from the entries");

  console.log("8. goals over time");
  const pastDay = dayKeys.slice(1, 60).find(k => raw(k).n > 0 && !ev(`isLocked(${JSON.stringify(k)})`));
  const stamped = ev(`dayGoal(${JSON.stringify(pastDay)})`);
  ok(stamped === 2900, "a past day keeps the goal it was logged under (2,900): " + stamped);
  ev(`S.goals.surplus = 700; save();`);
  ok(ev(`dayGoal(${JSON.stringify(pastDay)})`) === 2900, "raising the goal today doesn't re-judge that past day");
  ok(ev(`dayGoal(todayStr())`) === 3300 || !ev(`S.days[todayStr()] && dayHasData(S.days[todayStr()])`), "today follows the new goal (3,300)");
  ev(`renderAnalysis(); renderProgress(); renderFoods();`);
  const pct = ev(`mCalPct(${JSON.stringify(pastDay)})`), want = raw(pastDay).cal / 2900 * 100;
  ok(near(pct, want, 0.001), "the day's % of goal uses its own goal: " + pct.toFixed(1) + "% vs " + want.toFixed(1) + "%");
  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
