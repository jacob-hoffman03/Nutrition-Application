/* Today's goal is always your current goal (2026.12.12-a). A goal stamped on today earlier (food
   logged and then deleted, or a goal change while today was empty) used to stay on the day, so
   Diary and Analysis judged today against an old goal while the Calorie Goal page and Autopilot
   showed the new one. Past days still keep the goal they were logged under. Boots the real app. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();

let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ FAIL: " + n); } };
const tick = (ms = 150) => new Promise(r => setTimeout(r, ms));

const PROF = { sex: "male", age: 30, heightIn: 70, weightLb: 170, bodyFat: 0, waistIn: 0, activityKey: "moderate", units: "imp" };
const empty = () => ({ meals: { breakfast: [], lunch: [], dinner: [], snacks: [], supplements: [], drinks: [] }, waterOz: 0 });
const state = {
  days: {}, customFoods: [], favorites: [], weights: [], pmWeights: [], zeroResetDone: 1,
  goals: { maintenance: 2500, surplus: 250, protein: 150, carbs: 300, fat: 80, mode: "bulk", profile: { ...PROF }, nutrTargets: {}, adaptiveHist: [] },
  profile: { name: "T", img: "" }, streaks: {}
};

(async () => {
  const errors = [];
  const dom = new JSDOM(html, { url: "https://x.test/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) {
      w.fetch = () => new Promise(() => {});
      /* today carries a stale stamp from an old 2,000 kcal goal, with nothing logged */
      const td = (() => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); })();
      const s = JSON.parse(JSON.stringify(state));
      s.days[td] = Object.assign(empty(), { goal: 2000, mac: { p: 100, c: 200, f: 50 }, maint: 2000, act: "light" });
      w.localStorage.setItem("fuel.v1", JSON.stringify(s));
      w.addEventListener("error", e => errors.push(e.message));
    } });
  const w = dom.window, ev = x => w.eval(x);
  await tick();
  const T = ev("todayStr()");
  ok(ev(`S.days[todayStr()] && S.days[todayStr()].goal`) === 2000 || ev(`!(S.days[todayStr()]||{}).goal`), "booted with today's stale 2,000 kcal stamp (or it was already cleared on save)");

  console.log("1. an empty today with a stale stamp follows your goal");
  const G = ev("goalTotal()");
  ok(G > 2000, "your goal is above the stale 2,000: " + G);
  ok(ev("dayGoal(todayStr())") === G, "today's goal is your goal, not the stale 2,000: " + ev("dayGoal(todayStr())"));
  ok(ev("dayDial(todayStr()).t") === G, "the dial reads the same goal");
  const curMac = () => ev("JSON.stringify({p:+S.goals.protein||0, c:+S.goals.carbs||0, f:+S.goals.fat||0})");
  ok(JSON.stringify(ev("dayMacGoals(todayStr())")) === curMac() && ev("dayMacGoals(todayStr()).p") !== 100, "today's macro targets are your current ones, not the stale 100 g protein");
  ev("save()");
  ok(!ev("S.days[todayStr()].goal") && !ev("S.days[todayStr()].mac") && !ev("S.days[todayStr()].maint"), "saving drops the stale stamp from an empty today");

  console.log("2. log, delete, change the goal: today follows the new goal");
  ev(`S.days[todayStr()].meals.lunch.push({id:"x1", n:"Rice", s:"1 cup", q:1, cal:600, p:10, c:120, f:5, kind:"food"}); save();`);
  ok(ev("S.days[todayStr()].goal") === ev("goalTotal()"), "logging stamps today with your goal");
  ev(`S.days[todayStr()].meals.lunch = []; save();`);
  const before = ev("goalTotal()");
  ev(`S.goals.surplus = (+S.goals.surplus||0) + 250; S.goals.protein = 170; save();`);
  const G2 = ev("goalTotal()");
  ok(G2 === before + 250 && ev("dayGoal(todayStr())") === G2, "after the change today's goal is the new " + G2 + ": " + ev("dayGoal(todayStr())"));
  ok(ev("dayMacGoals(todayStr()).p") === 170, "and the new protein target");
  ok(!ev("S.days[todayStr()].goal"), "the empty day carries no old stamp to resurface at midnight");
  ev(`S.days[todayStr()].meals.lunch.push({id:"x2", n:"Rice", s:"1 cup", q:1, cal:600, p:10, c:120, f:5, kind:"food"}); save();`);
  ev(`S.goals.surplus = (+S.goals.surplus||0) - 100;`);
  ok(ev("dayGoal(todayStr())") === G2 - 100, "on a logged today, a goal change shows before the next save");

  console.log("3. past days keep the goal they were logged under");
  const Y = ev("addDays(todayStr(), -1)");
  ev(`S.days[${JSON.stringify(Y)}] = Object.assign(${JSON.stringify(empty())}, {goal: 2400, mac:{p:140,c:260,f:70}}); S.days[${JSON.stringify(Y)}].meals.lunch.push({id:"y1", n:"Rice", s:"1 cup", q:1, cal:2300, p:100, c:300, f:60, kind:"food"}); save();`);
  ok(ev(`dayGoal(${JSON.stringify(Y)})`) === 2400, "yesterday keeps its stamped 2,400");
  ok(ev(`dayMacGoals(${JSON.stringify(Y)}).p`) === 140, "and its stamped protein target");

  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
