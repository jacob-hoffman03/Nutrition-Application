/* Day-to-day vs tracking rules (2026.12.01-g).
   A day counts in averages and hit rates once it's over, or once you close it. Today's
   half-logged day used to count as a full day, so every average sagged each morning.
   1. Adherence leaves an unfinished today out, unless it's already a hit.
   2. Rolling averages (protein, sodium, "/ 7d") use the last finished days.
   3. The weekly review is the last 7 finished days (its label), judges each day against
      the goal it was logged under, and never names today as the worst day.
   4. This week's chart: the total includes today, the average uses finished days.
   5. Closing the day makes it count straight away. */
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

  /* 10 finished days at exactly 2,500 kcal / 160 g protein, then today half-logged at 800 / 40 g */
  ev(`(()=>{
    S.customFoods = [{n:"Meal", s:"1 plate (400 g)", g:400, cal:500, p:32, c:50, f:15, nutrs:[{n:"Sodium",amt:400,u:"mg"},{n:"Dietary Fiber",amt:5,u:"g"}], kind:"food"},
                     {n:"Snack", s:"1 bar (50 g)", g:50, cal:200, p:10, c:20, f:8, nutrs:[{n:"Sodium",amt:100,u:"mg"}], kind:"food"}];
    S.goals.maintenance = 2300; S.goals.surplus = 200; S.goals.mode = "lean"; S.goals.protein = 160; S.goals.carbs = 300; S.goals.fat = 80;
    S.days = {};
    for(let i = 10; i >= 1; i--){ const k = addDays(todayStr(), -i), dd = S.days[k] = emptyDay();
      dd.meals.breakfast.push(snapEntry(S.customFoods[0], 1)); dd.meals.lunch.push(snapEntry(S.customFoods[0], 2)); dd.meals.dinner.push(snapEntry(S.customFoods[0], 2)); dd.goal = 2500; }
    const t = S.days[todayStr()] = emptyDay(); t.meals.breakfast.push(snapEntry(S.customFoods[1], 4)); /* 800 kcal, 40 g */
    save();
  })()`);

  console.log("1. adherence");
  const a = ev(`adherenceStats()`);
  ok(a.pct === 100 && a.n === 10, "10 of 10 finished days hit; today's 800 kcal isn't a miss yet: " + JSON.stringify(a));

  console.log("2. rolling averages");
  ok(Math.round(ev(`rollingAvg("p", 7).avg`)) === 160 && ev(`rollingAvg("p", 7).n`) === 7, "protein / 7d = 160 g over 7 finished days");
  ok(Math.round(ev(`rollingAvg("sodium", 7).avg`)) === 2000, "sodium / 7d = 2,000 mg (today's 400 mg left out)");
  ev(`showView("progress"); renderProgress();`);
  ok($("stAvgCal").textContent === "2,500" && $("stAvgP").textContent === "160g", "Progress ministats: 2,500 kcal, 160g");

  console.log("3. weekly review");
  const r = ev(`weeklyReviewData()`);
  ok(r.ok && r.n === 7 && r.avgCal === 2500 && r.adh === 100, "last 7 finished days, 2,500 avg, 100% at goal: " + JSON.stringify({n:r.n, avg:r.avgCal, adh:r.adh}));
  ok(r.worst && r.worst.pct === 100, "today isn't the worst day: " + JSON.stringify(r.worst));
  ev(`S.goals.surplus = 700; save();`); /* goal raised to 3,000 today */
  const r2 = ev(`weeklyReviewData()`);
  ok(r2.adh === 100 && r2.goal === 2500, "raising the goal today doesn't re-judge last week (goal 2,500, 100%)");
  ok(ev(`dayHit(addDays(todayStr(), -3))`), "a past day is still a hit against its own goal");

  ev(`S.goals.protein = 220; save();`); /* protein target raised today */
  ok(ev(`dayHit(addDays(todayStr(), -3))`) && ev(`dayMacGoals(addDays(todayStr(), -3)).p`) === 160, "raising protein to 220 g today keeps last week's days judged at 160 g");
  ok(ev(`dayMacGoals(todayStr()).p`) === 220, "today uses the new 220 g target");
  ev(`dayOffset = -3; showView("analysis"); renderAnalysis();`);
  ok(/\/ 160 g/.test($("aMacros").textContent), "Analysis for that day shows its own 160 g target: " + $("aMacros").textContent.replace(/\s+/g, " ").slice(0, 60));
  ok($("aChip").textContent === "Goal hit", "a past day exactly on goal reads “Goal hit”, not “0 under”: " + $("aChip").textContent);
  ev(`dayOffset = -4; renderAnalysis();`);
  ev(`window.__din = S.days[addDays(todayStr(), -4)].meals.dinner; S.days[addDays(todayStr(), -4)].meals.dinner = []; renderAnalysis();`);
  ok($("aChip").textContent === "1,000 under", "a past day short of goal reads “1,000 under”, not “to go”: " + $("aChip").textContent);
  ev(`S.days[addDays(todayStr(), -4)].meals.dinner = window.__din;`);
  ok(!/to go/.test($("aMacros").textContent) && !/today's calories/.test($("aSplit").textContent), "past-day macro rings and split don't say 'to go' or 'today'");
  ev(`dayOffset = 0;`);

  const ai = ev(`aiDaySummary(addDays(todayStr(), -2)).t`);
  ok(/You hit your calorie goal exactly/.test(ai) && /of 2,500/.test(ai) && !/left/.test(ai), "the helper talks about a past day in the past tense, against its own 2,500 goal: " + ai.replace(/<[^>]+>/g, ""));
  ok(/\/ 160 g/.test(ev(`aiMacros(addDays(todayStr(), -2)).t`)), "and its macros against that day's 160 g protein");

  console.log("4. this week's chart (2026.12.04: one calendar week, Mon–Sun, for every metric)");
  ev(`S.weekMetric = "sod"; weekOffset = 0; paintWeek();`);
  const nDone = (new Date().getDay() + 6) % 7; /* finished days this week: Monday … yesterday, all seeded at 2,000 mg */
  ok($("anaTotal").textContent.replace(/,/g, "") === String(nDone * 2000 + 400), "total includes today so far (" + nDone + " × 2,000 + 400): " + $("anaTotal").textContent);
  ok(nDone ? new RegExp("^2,000/day average · " + nDone + " full days? \\+ today so far").test($("anaAvg").textContent)
           : /^today so far/.test($("anaAvg").textContent), "average uses the finished days only: " + $("anaAvg").textContent);
  ok($("anaUnit").textContent === "mg" && $("weekTiles").querySelector('[data-wkm="sod"]').classList.contains("on"), "the Sodium square is picked and the chart reads mg");

  console.log("5. closing the day");
  ev(`S.days[todayStr()].closed = Date.now(); save();`);
  ok(ev(`dayDone(todayStr())`) && ev(`adherenceStats().n`) === 11, "a closed day counts at once (11 days)");
  ok(ev(`rollingAvg("p", 7).n`) === 7 && Math.round(ev(`rollingAvg("p", 7).avg`)) === Math.round((6 * 160 + 40) / 7), "and joins the 7-day window");

  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
