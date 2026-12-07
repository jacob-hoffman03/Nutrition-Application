/* Apple Health, today live (2026.12.02-ac): an export made today shows today so far on the Health
   page, and what you've moved above a usual day goes into the diary's "eat N more" — the goal on
   the dial stays the same. Boots the real app in jsdom. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();

let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ FAIL: " + n); } };
const tick = (ms = 150) => new Promise(r => setTimeout(r, ms));
const near = (a, b, t) => Math.abs(a - b) <= (t || 1);

const PROF = { sex: "male", age: 30, heightIn: 70, weightLb: 170, bodyFat: 0, waistIn: 0, activityKey: "moderate", units: "imp" };
const state = {
  days: {}, customFoods: [], favorites: [], weights: [], pmWeights: [], zeroResetDone: 1,
  goals: { maintenance: 2500, surplus: 250, protein: 150, carbs: 300, fat: 80, mode: "bulk", profile: { ...PROF }, nutrTargets: {}, adaptiveHist: [] },
  profile: { name: "T", img: "" }, streaks: {}
};

/* 30 full days: workout days move 600 active kcal, the rest 500 (usual 550, a quiet day 500) */
function health(ev, time, today, extra) {
  const td = ev("todayStr()"), days = {};
  for (let i = 1; i <= 30; i++) days[ev(`addDays(todayStr(), -${i})`)] = i % 2 ? { st: 9000, ae: 600, be: 1700, aw: 1, wo: 1, wom: 50, hrn: 300, hra: 70 } : { st: 7000, ae: 500, be: 1700, aw: 1, hrn: 300, hra: 70 };
  if (today) days[td] = today;
  return Object.assign({ v: 2, exportDate: td + " " + time + " -0700", days, events: [], workouts: [] }, extra || {});
}

(async () => {
  const dom = new JSDOM(html, { url: "https://x.test/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) { w.fetch = () => new Promise(() => {}); w.localStorage.setItem("fuel.v1", JSON.stringify(state)); } });
  const w = dom.window, d = w.document, ev = x => w.eval(x), $ = id => d.getElementById(id);
  await tick();
  const td = ev("todayStr()");
  const put = h => { w.localStorage.setItem("fuel.health.v1", JSON.stringify(h)); ev("hlTouch(); renderDiary()"); }; /* a write outside hlSave says so */
  ev(`S.days[todayStr()] = {meals:{breakfast:[{n:"Oats", s:"1 cup", q:1, cal:1500, p:50, c:200, f:40}], lunch:[], dinner:[], snacks:[], supplements:[]}}; save(); renderDiary();`);
  const eatenNow = ev("totals(todayStr()).cal");
  ok(near(eatenNow, 1500), "1,500 kcal logged today: " + eatenNow);
  const leftBefore = $("flagKcal").textContent, M = ev("S.goals.maintenance"), G = ev("goalTotal()"), P = G - M;
  const f = v => Math.round(v).toLocaleString("en-US");

  console.log("after a workout: export at 2:30 PM");
  const wo = { d: td + " 10:00", t: "Traditional Strength Training", m: 55, k: 380, h: 128 };
  put(health(ev, "14:30:00", { st: 8000, ae: 900, be: 1050, ex: 60, aw: 1, wo: 1, wom: 55 }, { workouts: [wo] }));
  const t = ev("hlLive()");
  ok(t && t.ds === td && t.at === "2:30 PM", "today's export is read as today, as of its time: " + (t && t.at));
  ok(t.ae === 900 && t.be === 1050 && t.st === 8000, "so-far numbers come from today's row");
  ok(near(t.usualA, 550) && near(t.paceA, 900 + 500 * 0.5), "pace = active so far + a quiet day's rest-of-day share: " + t.paceA);
  ok(t.extra === 600, "600 kcal above a usual day: " + t.extra);
  ok(near(t.pace, 1150 + 1050 + 1700 * 9.5 / 24, 1), "whole-day pace adds resting calories for the hours left: " + Math.round(t.pace));
  const h = ev("hlLoad()");
  ok(h.lastFull === ev("addDays(todayStr(), -1)") && ev("hlKeys(hlLoad(), 30).indexOf(todayStr())") === -1, "averages still stop at the last full day");

  const o = ev("weightOutlook(todayStr())");
  ok(o.extra === 600 && o.burn === M + 600 && near(o.bal, 1500 - M - 600), "the diary's burn today = maintenance + the extra: " + o.burn);
  ok(ev("goalTotal()") === G && ev("dayGoal(todayStr())") === G + 600, "your goal stays; today's goal adds the workout (2026.12.02-ad)");
  const body = $("woBody").textContent;
  ok(/Burned so far/.test(body) && /Apple Health, 2:30 PM/.test(body) && /1,950 kcal/.test(body), "Gain or lose shows burned so far with the export time");
  ok(/On pace today/.test(body) && /600 above a usual day/.test(body), "…and today's pace above a usual day");
  ok(body.indexOf("Eat about " + f(G + 600 - 1500) + " kcal more to reach your plan") >= 0, "eat N more for your plan counts the workout (goal + 600 − 1,500): " + (body.match(/Eat about [\d,]+ kcal more to reach your plan/) || [""])[0]);
  ok(body.indexOf(f(M) + " maintenance + 600 from moving more") >= 0, "the Burned row names the extra (2026.12.06-n)");

  ev(`showView("health")`); await tick();
  const card = d.querySelector("#hlBody .hl-today");
  ok(card && card === d.querySelector("#hlBody").querySelector(".card:not(.hl-err)"), "Health page opens with Today so far");
  const ct = card ? card.textContent : "";
  ok(/Today so far/.test(ct) && /as of 2:30 PM/.test(ct), "titled with the export time");
  ok(/Active900 kcal/.test(ct.replace(/\s+/g, "")) || /Active\s*900/.test(ct), "active so far");
  ok(/Steps\s*8,000/.test(ct) && /Exercise\s*60/.test(ct), "steps and exercise minutes so far");
  ok(/Strength/.test(ct) && /10:00 AM · 55 min · 380 kcal/.test(ct), "today's workout listed");
  ok(/On pace for 2,873 kcal/.test(ct) && /\+600 kcal more than a usual day/.test(ct), "on pace for the day, +600");
  ok(ct.indexOf("Eat about " + f(G + 600 - 1500) + " more today") >= 0 && ct.indexOf("1,500 eaten of " + f(G + 600)) >= 0 && ct.indexOf(f(G) + " goal + 600 workout") >= 0, "what's left to eat, same as the diary");

  console.log("the dial's workout stage (2026.12.02-ad)");
  ev(`showView("diary"); dayOffset = 0; renderDiary();`);
  ok($("flagKcal").textContent === f(G + 600 - 1500) + " kcal left" && leftBefore === f(G - 1500) + " kcal left", "kcal left counts the workout: " + leftBefore + " → " + $("flagKcal").textContent);
  ok($("flagSur").textContent === f(M + 600 - 1500) + " to surplus", "to surplus too: " + $("flagSur").textContent);
  ok($("workLblH").textContent.trim() === "·  WORKOUT" && $("workPctH").textContent === "0%", "the arc label gains Workout 0%");
  ok($("ringWork").classList.contains("dnone"), "the orange stage is empty while you're under maintenance");
  const chip = $("dWork");
  ok(!chip.hidden && chip.textContent === "+600 workout" && /2:30 PM/.test(chip.title), "the orange chip names it: " + chip.textContent);
  ev("save()"); /* an import saves right after (hlImport) */
  ok(ev("S.days[todayStr()].hlx") === 600 && ev("S.days[todayStr()].hlxAt") === "2:30 PM", "the extra is stamped on the day");
  ok(ev("statusInfo().mCal") === M + 600 && /today's burn/.test(ev("statusInfo().det")), "the zone measures against today's burn");
  ev(`S.days[todayStr()].meals.lunch.push({n:"Pasta", s:"1 plate", q:1, cal:${M + 300 - 1500}, p:30, c:150, f:20}); save(); renderDiary();`);
  ok(!$("ringMaint").classList.contains("dnone") && $("ringMaint").getAttribute("stroke-dasharray") === "100.00 100", "maintenance full at " + f(M + 300) + " eaten");
  ok($("ringWork").getAttribute("stroke-dasharray") === "50.00 100" && $("workPctH").textContent === "50%" && $("ringSurp").classList.contains("dnone"), "then the workout stage fills: 300 of 600 = 50%");
  ev(`S.days[todayStr()].meals.lunch[0].cal += 600; save(); renderDiary();`);
  ok($("ringWork").getAttribute("stroke-dasharray") === "100.00 100" && !$("ringSurp").classList.contains("dnone"), "then the surplus lays over it");
  ev(`S.days[todayStr()].meals.lunch.pop(); save(); renderDiary();`);
  ok(!ev("aiOpen"), "helper closed before the tap");
  chip.click(); await tick();
  ok(!ev("aiOpen"), "tapping the chip doesn't open the helper");
  ok(ev("S.days[todayStr()].hlxOff") === 1 && chip.textContent === "+600 workout · off" && chip.classList.contains("off"), "a tap leaves it out: " + chip.textContent);
  ok($("flagKcal").textContent === leftBefore && ev("dayGoal(todayStr())") === G && ev("weightOutlook(todayStr()).extra") === 0 && $("workPctH").textContent === "", "…and everything is back to your goal");
  chip.click(); await tick();
  ok(!ev("S.days[todayStr()].hlxOff") && $("flagKcal").textContent === f(G + 600 - 1500) + " kcal left", "a second tap counts it again");
  ev(`S.days[addDays(todayStr(), -1)] = {meals:{breakfast:[{n:"Oats", s:"1 cup", q:1, cal:2000, p:50, c:200, f:40}], lunch:[], dinner:[], snacks:[], supplements:[]}, goal:${G}, maint:${M}, hlx:400, hlxAt:"6:10 PM"}; dayOffset = -1; renderDiary();`);
  ok(ev("dayGoal(addDays(todayStr(), -1))") === G + 400 && chip.textContent === "+400 workout" && /6:10 PM/.test(chip.title), "a past day keeps its stamped workout: " + chip.textContent);
  ev(`dayOffset = 0; renderDiary();`);

  console.log("the helper answers for today");
  const ask = q => ev(`aiAnswer(${JSON.stringify(q)})`);
  let r = ev(`(function(){ const r = aiAnswer("how many calories did I burn today"); return r && (r.t || r.txt || ""); })()`);
  ok(/so far today/.test(r) && /1,950 kcal/.test(r) && /600 more than a usual day/.test(r), "burned today so far: " + String(r).replace(/<[^>]+>/g, "").slice(0, 120));
  r = ev(`(function(){ const r = aiAnswer("how many steps today"); return r && (r.t || r.txt || ""); })()`);
  ok(/8,000/.test(r) && /so far today/.test(r), "steps today so far");

  console.log("morning, before training");
  ev(`showView("diary")`);
  put(health(ev, "07:30:00", { st: 900, ae: 40, be: 530, aw: 1 }));
  const m = ev("hlLive()");
  ok(m && m.extra === 0 && ev("weightOutlook(todayStr()).burn") === M, "a quiet morning adds nothing: pace " + Math.round(m.paceA));
  ok(/About a usual day so far/.test($("woBody").textContent), "says it's a usual day so far");

  console.log("today's watch calories not synced yet");
  put(health(ev, "12:00:00", { st: 4000 }));
  const n = ev("hlLive()");
  ok(n && n.ae === null && n.extra === 0 && n.st === 4000, "steps show, calories wait for the watch");
  ev(`showView("health")`); await tick();
  ok(/Fitness app/.test(d.querySelector("#hlBody .hl-today").textContent), "says how to get the watch to sync");

  console.log("an export from yesterday");
  ev(`showView("diary")`);
  const old = health(ev, "21:00:00", null);
  old.exportDate = ev("addDays(todayStr(), -1)") + " 21:00:00 -0700";
  put(old);
  ok(ev("hlLive()") === null && ev("weightOutlook(todayStr()).extra") === 0, "nothing live from an older export");
  ok(!/Burned so far/.test($("woBody").textContent), "no live rows in Gain or lose");
  ev("save()");
  ok(ev("S.days[todayStr()].hlx") === undefined && $("dWork").hidden, "today's stamp goes with it, and the chip hides");
  ev(`showView("health")`); await tick();
  ok(!d.querySelector("#hlBody .hl-today"), "no Today card on the Health page");

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
