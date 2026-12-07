/* Losing weight (the cut) and the 4-week weight trend (2026.12.04-c).
   1. The weight rate reads the last 4 weeks: 3 months of gaining then a flat month reads flat,
      while "Total change" still covers everything.
   2. A loss rate (−0.5 / −1 lb a week) is a deficit under maintenance: the goal, mode, plan,
      target band, phase and the Profile hero all say so. Protein stays at 2.2 g/kg.
   3. The calorie floor: never under 1,200 kcal (women) or 1,500 (men), with a check that says so;
      a pace over 1% of body weight a week is flagged.
   4. The diary on a cut: the dial reads GOAL / DEFICIT, the zones are On track / Over target /
      Past maintenance, Gain or lose plans the deficit, a sick day goes back to maintenance with
      carbs and fat scaled up, and the day plan sizes to the cut.
   5. The Calorie Check's Apply and Auto-tune grow or shrink a deficit, never past the floor. */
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
      w.localStorage.setItem("fuel.flags.v1", JSON.stringify({ zeroReset: 1, calcNet: 1 }));
    }
  });
  const w = dom.window, d = w.document;
  await tick();
  const ev = x => w.eval(x);
  w.alert = () => {}; w.confirm = () => true;
  const profile = (o) => ev(`S.goals.profile = Object.assign(defProfile(), {ageAsOf:todayStr(), units:"lb", auto:false}, ${JSON.stringify(o)}); S.goals.profile.updatedAt = todayStr();`);
  const flatWeights = (lb, n) => ev(`S.weights = []; for(let i=${n||20};i>=0;i--) S.weights.push({d:addDays(todayStr(),-i), w:${lb}});`);

  console.log("the weight rate reads the last 4 weeks");
  profile({sex:"male", age:30, heightIn:70, weightLb:180, activityKey:"moderate"});
  /* 90 days gaining 0.5 lb a week, then 28 days flat, with a little day-to-day noise */
  ev(`S.weights = []; for(let i=118;i>=0;i--){ const day = 118-i, base = 170 + Math.min(day, 90)/7*0.5, noise = [0.4,-0.3,0][i%3];
      S.weights.push({d:addDays(todayStr(),-i), w:Math.round((base+noise)*10)/10}); } commitGoals("test");`);
  let tr = ev("weightTrend()");
  ok(Math.abs(tr.rateWk) < 0.15, "3 months gaining then a flat month -> the rate is flat now (" + tr.rateWk.toFixed(2) + " lb/wk; the whole history read about +0.4)");
  ok(tr.allSpanD === 118 && tr.spanD >= 14 && tr.spanD <= 28, "spanD is the rate's window (" + tr.spanD + "d), allSpanD all of it (" + tr.allSpanD + "d)");
  ok(Math.abs(tr.change - 6.4) < 1, "total change still covers every weigh-in (" + tr.change.toFixed(1) + " lb)");
  ok(ev("trendState().conf") === "solid" && ev("trendState().dir") === "flat", "4 weeks of daily weigh-ins is a solid, flat trend");
  ok(ev("rateConfidence()") && Math.abs(ev("rateConfidence().rateWk")) < 0.15, "the projection's confidence reads the same window");
  ev(`S.weights = S.weights.slice(0, 40);`); /* the gaining part only, under 6 weeks */
  tr = ev("weightTrend()");
  ok(tr.rateWk > 0.35 && tr.rateWk < 0.65, "a steady gain reads as that gain (" + tr.rateWk.toFixed(2) + " lb/wk)");
  ev(`S.weights = S.weights.slice(0, 15);`); /* under 4 weeks: read whole */
  tr = ev("weightTrend()");
  ok(tr.rateWk != null && tr.allSpanD === 14, "a short history is read whole");

  console.log("a loss rate is a deficit");
  flatWeights(180); ev(`commitGoals("test")`);
  const m = ev("S.goals.maintenance");
  ok(m === Math.round((10*180*0.45359237 + 6.25*70*2.54 - 5*30 + 5)*1.465), "maintenance is Mifflin × activity (" + m + ")");
  ok(d.querySelectorAll('#goalMode .chip[data-r="-1"], #goalMode .chip[data-r="-0.5"]').length === 2, "the Calorie Goal page offers −1.0 and −0.5 lb/wk");
  d.querySelector('#goalMode .chip[data-r="-1"]').click();
  ok(ev("S.goals.mode") === "cut" && ev("S.goals.surplus") === -500 && ev("goalTotal()") === m - 500, "−1 lb/wk -> a 500 kcal deficit: " + ev("goalTotal()") + " kcal");
  ok(d.querySelector("#goalMode .chip.sel") && d.querySelector("#goalMode .chip.sel").dataset.r === "-1", "the −1 chip shows as picked");
  ok(ev("weightPlan().label") === "Cut" && Math.abs(ev("weightPlan().rateWk") + 1) < 0.01, "the plan is a cut at −1 lb/wk");
  ok(ev("goalPhase()") === "cut" && ev("PHASE_LABEL[goalPhase()]") === "Cut" && ev("PHASE_SORT[goalPhase()]") === "lean", "the phase is Cut and foods sort by protein per calorie");
  const bd = ev("targetRateBand()");
  ok(bd[0] < bd[1] && bd[1] < 0, "the target band is a loss band (" + bd.map(v => v.toFixed(2)).join(" to ") + " %/wk)");
  ok(ev("S.goals.protein") === Math.round(180*0.45359237*2.2), "protein stays at 2.2 g/kg (" + ev("S.goals.protein") + " g)");
  ok(Math.abs(ev("S.goals.protein*4 + S.goals.carbs*4 + S.goals.fat*9") - (m - 500)) < 15, "macros add up to the cut goal");
  ev("renderSettings()");
  ok(d.getElementById("pfHeroMode").textContent === "Cut" && /− 500 deficit/.test(d.getElementById("pfHeroSub").textContent), "the Profile hero says Cut, maintenance − 500 deficit");
  ev("paintGoalHow()");
  ok(/Loss rate/.test(d.getElementById("goalHowRows").textContent) && /−500/.test(d.getElementById("goalHowRows").textContent), "How it's set shows the loss rate and −500");
  ok(ev("goalChecks().length") === 0, "a −1 lb/wk cut at 180 lb raises no checks: " + ev("goalChecks().map(c=>c.t).join(' | ')"));
  ev(`setWeightGoal(170)`);
  ok(ev("weightGoalState().planWeeks") === 10 && ev("weightGoalState().planNote") === "", "a lower weight goal gets a plan ETA (10 wk at −1 lb/wk), no warning");
  ev(`setWeightGoal(190)`);
  ok(/works against a higher goal/.test(ev("weightGoalState().planNote")) && ev("goalChecks().some(c=>/above your weight now/.test(c.t))"), "a higher weight goal on a cut is flagged");
  ev(`setWeightGoal(0)`);

  console.log("the calorie floor and the pace check");
  profile({sex:"female", age:30, heightIn:64, weightLb:140, activityKey:"sedentary"});
  flatWeights(140); ev(`commitGoals("test")`);
  const mf = ev("S.goals.maintenance");
  ok(mf - 500 < 1200, "a small, sedentary woman: maintenance " + mf + " − 500 would be under 1,200");
  ok(ev("goalTotal()") === 1200 && ev("goalFloored()") && ev("effSurplus()") === 1200 - mf, "the goal stops at the 1,200 kcal floor");
  ok(ev("goalChecks().some(c=>/1,200 kcal/.test(c.t) && /NIH/.test(c.t))"), "and the Calorie Goal page says so");
  profile({sex:"male", age:30, heightIn:70, weightLb:180, activityKey:"moderate"});
  flatWeights(180); ev(`S.goals.surplus = -1000; S.goals.surplusMode = "custom"; S.goals.mode = "cut"; commitGoals("test")`);
  ok(ev("goalTotal()") === m - 1000, "a custom 1,000 kcal deficit above the floor stands (" + ev("goalTotal()") + ")");
  ok(ev("goalChecks().some(c=>/over 1% of your weight/.test(c.t))"), "2 lb/wk at 180 lb is over 1% a week, and flagged");
  ev(`S.goals.surplus = -1500; commitGoals("test")`);
  ok(ev("goalTotal()") === 1500 && ev("goalFloored()"), "a man's floor is 1,500 kcal");
  d.querySelector('#goalMode .chip[data-r="-1"]').click();

  console.log("the diary on a cut");
  ev(`S.days[todayStr()] = emptyDay(); S.days[todayStr()].meals.lunch.push({n:"Test lunch", cal:1200, p:90, c:100, f:40}); save(); renderDiary();`);
  let st = ev("statusInfo()");
  ok(st.cut && st.cls === "ontrack" && /left in today's target/.test(st.det), "under the goal -> On track: " + st.det);
  ok(d.getElementById("maintKH").textContent === "GOAL " && d.getElementById("surpPctH").textContent === "−500", "the dial reads GOAL … · DEFICIT −500");
  ok(ev("dayDial(todayStr()).def") === 500 && ev("dayDial(todayStr()).m") === m - 500, "dayDial: the goal is the outer arc, 500 is the deficit");
  ok(ev("weightOutlook(todayStr()).plan") === -500, "Gain or lose plans the −500 balance");
  ev(`S.days[todayStr()].meals.dinner.push({n:"Test dinner", cal:${m - 500 - 1200 + 100}, p:20, c:20, f:10}); renderDiary();`);
  st = ev("statusInfo()");
  ok(st.cls === "ontrack" && /still inside the 110%/.test(st.det), "100 over the goal (inside 110%) is still On track, like the week squares (2026.12.06-q): " + st.det);
  ev(`S.days[todayStr()].meals.dinner[0].cal += 250; renderDiary();`);
  st = ev("statusInfo()");
  ok(st.cls === "cutover" && /still losing/.test(st.det), "past 110% of the goal, under maintenance -> Over target, still losing");
  ok(d.getElementById("zoneName").textContent === "OVER TARGET", "the zone name says OVER TARGET");
  ev(`S.days[todayStr()].meals.snacks.push({n:"Test snack", cal:600, p:5, c:60, f:30}); renderDiary();`);
  st = ev("statusInfo()");
  ok(st.cls === "cutpast" && /gaining day/.test(st.det), "past maintenance -> Past maintenance, a gaining day");
  ev(`S.days[todayStr()].energy = 1; S.days[todayStr()].sick = 1;`);
  ok(ev("dayGoal(todayStr())") === m && ev("dayDial(todayStr()).def") === 0, "a sick day's goal goes back to maintenance");
  ok(ev("dayMacGoals(todayStr()).c") > ev("S.goals.carbs") && ev("dayMacGoals(todayStr()).p") === ev("S.goals.protein"), "its carbs and fat scale up to it; protein stays");
  ok(/Deficit waits/.test(ev("sickDayHtml(todayStr())")), "and it says the deficit waits");
  ev(`delete S.days[todayStr()].energy; delete S.days[todayStr()].sick; S.days[todayStr()] = emptyDay();`);
  ev(`S.customFoods.push({n:"Chicken breast",s:"4 oz (113 g)",cal:187,p:35,c:0,f:4,nutrs:[]},
    {n:"Jasmine rice",s:"1 cup cooked (158 g)",cal:205,p:4,c:45,f:0.4,nutrs:[]},
    {n:"Greek yogurt nonfat",s:"1 container (170 g)",cal:100,p:17,c:6,f:0,nutrs:[]},
    {n:"Broccoli",s:"1 cup (91 g)",cal:31,p:2.6,c:6,f:0.3,nutrs:[{n:"Dietary Fiber",amt:2.4,u:"g"}]},
    {n:"Banana",s:"1 medium (118 g)",cal:105,p:1.3,c:27,f:0.4,nutrs:[]},
    {n:"Old fashioned oats",s:"1/2 cup dry (40 g)",cal:150,p:5,c:27,f:3,nutrs:[]}); save();`);
  const plan = ev("(()=>{ const p = dayPlan(); return {label:p.label, why:p.why, kcal:p.total ? p.total.kcal : 0, K:p.K}; })()");
  ok(plan.label === "Cut" && /^Cut:/.test(plan.why), "the day plan is a Cut plan: " + plan.why);
  ok(plan.kcal > 0 && plan.kcal <= plan.K * 1.06, "and stays inside the target (" + Math.round(plan.kcal) + " of " + plan.K + ")");

  console.log("Calorie Check and Auto-tune move the deficit");
  ev(`S.goals.calib = false; S.goals.lastAutoTune = ""; flatW = 0; S.weights = []; for(let i=27;i>=0;i--) S.weights.push({d:addDays(todayStr(),-i), w:180}); commitGoals("test"); paintCalCheck();`);
  ok(/Slower than plan/.test(d.getElementById("calCheckOut").textContent) && d.getElementById("calCheckApply").style.display !== "none", "flat for 4 weeks on a −1 lb/wk cut -> Slower than plan, with Apply");
  d.getElementById("calApplyBtn").click();
  ok(ev("S.goals.surplus") === -650 && ev("S.goals.mode") === "cut" && ev("goalTotal()") === m - 650, "Apply grows the deficit to 650 (it used to stop at 0)");
  ev(`S.goals.surplus = -500; S.goals.mode = "cut"; S.auto = {}; commitGoals("test");
      trendState = () => ({dir:"flat", vsGoal:"none", conf:"solid", rateWk:0, spanD:28, n:28});
      completeDayCals = () => ({cals: Array(10).fill(goalTotal())});
      autoCheckStall();`);
  ok(ev("S.auto.props[0] && S.auto.props[0].kind") === "cutstall" && ev("S.auto.props[0].to") === -650, "Auto-tune: flat while eating to the goal -> propose 150 more deficit");
  ev(`autoApplyProp(S.auto.props[0].id)`);
  ok(ev("S.goals.surplus") === -650 && ev("S.goals.mode") === "cut", "applying it keeps the cut");
  ev(`trendState = () => ({dir:"down", vsGoal:"none", conf:"solid", rateWk:-2.6, spanD:28, n:28}); completeDayCals = () => ({cals: Array(10).fill(goalTotal())}); autoCheckStall();`);
  ok(ev("S.auto.props[0].kind") === "cutfast" && ev("S.auto.props[0].to") === -550, "losing over 1% a week -> propose 100 less deficit");
  ev(`S.goals.surplus = -1100; S.auto = {}; commitGoals("test"); trendState = () => ({dir:"flat", vsGoal:"none", conf:"solid", rateWk:0, spanD:28, n:28}); autoCheckStall();`);
  ok(!(ev("S.auto.props.length") > 0), "never proposes past the calorie floor");

  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
