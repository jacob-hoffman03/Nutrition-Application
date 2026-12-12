/* Your stats + your data (2026.12.03).
   The ask: "improve profile > data match so user intake is accurate and it gives a spot on goal
   based on collected data and starting data", plus a full Profile / Settings structure.
   1. Logs and weigh-ins that add up move the goal toward them (capped, partial weight); the
      Calorie Goal page's How it's set rows add up to the goal; the switch turns it off and on.
   2. A log that can't be true (less than the body burns at rest) is never used.
   3. A one-off weigh-in is held: not your weight, not in the goal, shown on About you with
      It's right / Delete it.
   4. Navigation and structure: Profile › About you, Calorie Goal › Based on you, Done, the
      panels (an order saved with "groceries" keeps its place as Tools), Settings › Units,
      progress photos on Progress, typed stats re-derive the goal. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();

let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ FAIL: " + n); } };
const tick = (ms = 120) => new Promise(r => setTimeout(r, ms));
const dstr = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const back = n => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() - n); return dstr(d); };
let uid = 0;
const food = (n, cal) => ({ id: "f" + (uid++), n, s: "1 serving", qty: 1, cal: Math.round(cal), p: Math.round(cal * 0.25 / 4), c: Math.round(cal * 0.5 / 4), f: Math.round(cal * 0.25 / 9), t: 12 * 3600e3 });

function mkState(o) {
  const intake = o.intake, rate = o.rate || 0, days = {}, weights = [];
  for (let i = 1; i <= 21; i++) days[back(i)] = { meals: { breakfast: [food("Oats", intake * 0.3)], lunch: [food("Chicken", intake * 0.35)], dinner: [food("Rice", intake * 0.35)], snacks: [], supplements: [] }, waterOz: 60 };
  for (let i = 21; i >= 1; i--) weights.push({ d: back(i), w: Math.round((170 - rate / 7 * i) * 10) / 10 });
  weights.push({ d: back(0), w: o.today != null ? o.today : 170 });
  return {
    days, weights, zeroResetDone: 1, favorites: [], pmWeights: [], streaks: {}, customFoods: [],
    goals: { maintenance: 0, surplus: 0, protein: 0, carbs: 0, fat: 0, mode: "maintain", nutrTargets: {}, adaptiveHist: [],
      profile: { sex: "m", age: 30, ageAsOf: back(0), heightIn: 70, weightLb: 170, bodyFat: 0, waistIn: 0, activityKey: "moderate", units: "imp" } },
    profile: { name: "Match" }, profOrder: o.profOrder
  };
}
async function boot(state) {
  const errors = [];
  const dom = new JSDOM(html, { url: "https://x.test/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) {
      w.fetch = () => new Promise(() => {});
      w.addEventListener("error", e => errors.push(e.message || String(e.error)));
      w.console.error = (...a) => errors.push(a.map(String).join(" "));
      w.localStorage.setItem("fuel.v1", JSON.stringify(state));
    } });
  const w = dom.window;
  w.alert = () => {}; w.confirm = () => true;
  await tick(250);
  return { w, d: w.document, ev: x => w.eval(x), errors };
}
const nums = el => [...el.querySelectorAll(".ghow-row em")].map(e => parseInt(e.textContent.replace(/[^\d−+-]/g, "").replace("−", "-"), 10) || 0);

(async () => {
  console.log("1. A log that adds up moves the goal toward it");
  {
    const { d, ev, errors } = await boot(mkState({ intake: 2900, rate: 0.25 }));
    ev(`commitGoals("t"); save();`);
    const cb = JSON.parse(ev(`JSON.stringify(calibrationCalc())`)), F = ev(`formulaGoal().maintenance`);
    ok(cb.state === "ok" && cb.D > F, "21 full days at 2,900 kcal, gaining ¼ lb a week: the data is believable (" + cb.D + " vs stats " + F + ")");
    ok(Math.abs(cb.adj) <= 400 && cb.adj > 0 && cb.adj < cb.D - F, "the goal moves part of the way, capped: +" + cb.adj + " of " + (cb.D - F));
    ok(ev(`S.goals.derived.src`) === "formula+data" && ev(`S.goals.maintenance`) === F + cb.adj, "maintenance = your stats + the data adjustment: " + ev(`S.goals.maintenance`));
    ev(`showView("goals")`);
    const r = nums(d.getElementById("goalHowRows"));
    ok(r.length === 4 && r[0] + r[1] + r[2] === r[3] && r[3] === ev(`goalTotal()`), "How it's set: stats + data + gain rate = Eat daily (" + r.join(", ") + ")");
    ok(d.getElementById("calibTgl").classList.contains("on") && d.getElementById("calibRow").getAttribute("aria-checked") === "true", "the switch shows on");
    ok(/you burned about/.test(d.getElementById("goalHowNote").textContent) && /Maintaining: day-to-day swings/.test(d.getElementById("goalHowNote").textContent) && !/Lean gain/.test(d.getElementById("goalHowNote").textContent), "the note says what the data shows, and on Maintain gives maintain guidance, not the lean-gain range (2026.12.06-j)");
    d.getElementById("calibRow").click();
    ok(ev(`S.goals.calib`) === false && ev(`S.goals.maintenance`) === F && ev(`S.goals.derived.src`) === "formula", "switch off: the goal is your stats only (" + F + ")");
    ok(!d.getElementById("calibTgl").classList.contains("on") && /stats only/.test(d.getElementById("goalHowNote").textContent), "and the page says so");
    d.getElementById("calibRow").click();
    ok(ev(`S.goals.calib`) === true && ev(`S.goals.maintenance`) === F + cb.adj, "switch on again: the adjustment is back");
    ev(`showView("body")`);
    const bm = d.getElementById("bodyMatch").textContent;
    ok(/Goal tuned to your data/.test(bm) && /Your data says/.test(bm) && /Days logged in full21 of 21/.test(bm), "About you › Data match: tuned, what the data says, 21 of 21 full days");
    ok(new RegExp("Weight your goal uses" + ev(`wDisp(goalWeight().lb).toFixed(1)`) + " lb").test(bm) && /7-day average of 7 weigh-ins · last counted weigh-in today/.test(bm), "the weight the goal uses, and where it comes from: " + (bm.match(/Weight your goal uses[\d.]+ lb/) || [""])[0]);
    ok(!errors.length, "no script errors" + (errors.length ? ": " + errors.slice(0, 2).join(" | ") : ""));
  }

  console.log("2. A log that can't be true is never used");
  {
    const { d, ev, errors } = await boot(mkState({ intake: 1500, rate: 0 }));
    ev(`commitGoals("t"); save();`);
    const cb = JSON.parse(ev(`JSON.stringify(calibrationCalc())`)), F = ev(`formulaGoal().maintenance`);
    ok(cb.state === "low" && cb.D < cb.lo, "1,500 kcal a day with a flat weight is less than the body burns at rest: " + cb.D + " < " + cb.lo);
    ok(ev(`S.goals.maintenance`) === F && ev(`S.goals.derived.src`) === "formula", "the goal stays on your stats: " + F);
    ev(`showView("body")`);
    const bm = d.getElementById("bodyMatch").textContent;
    ok(/don't add up yet/.test(bm) && /isn't logged/.test(bm), "About you says your log and weight don't add up, and why");
    ev(`showView("profile")`);
    ok(/don't add up/.test(d.getElementById("pfMatch").textContent) && d.getElementById("pfMatch").classList.contains("warn"), "the Profile card flags it too");
    ev(`showView("goals")`);
    ok(/Not used/.test(d.getElementById("goalHowRows").textContent), "How it's set: your data row says not used");
    ok(!errors.length, "no script errors" + (errors.length ? ": " + errors.slice(0, 2).join(" | ") : ""));
  }

  console.log("3. A one-off weigh-in is held");
  {
    const { d, ev, errors } = await boot(mkState({ intake: 2700, rate: 0, today: 182.4 }));
    ev(`commitGoals("t"); save();`);
    ok(ev(`goodWeights().held && goodWeights().held.d`) === back(0), "today's 182.4 after weeks at 170 is held");
    ok(ev(`curBodyWeight()`) === 170 && Math.abs(ev(`goalWeight().lb`) - 170) < 0.01, "it isn't your weight, and the goal doesn't use it");
    ev(`showView("progress")`);
    ok(d.getElementById("wtCircleNum").textContent === "170.0" && /1 held/.test(d.getElementById("wtCircleDate").textContent), "Progress shows 170.0 and that one reading is held");
    ev(`showView("profile")`);
    ok(/held/.test(d.getElementById("pfMatch").textContent) && /^170\.0 lb/.test(d.getElementById("pfMetrics").textContent), "Profile: the card says a weigh-in is held; its weight tile is 170.0");
    d.getElementById("pfBody").click();
    ok(ev(`curView`) === "body", "tapping About you opens it");
    const row = [...d.querySelectorAll("#bodyMatch .bm-row")].find(x => /Held for a check/.test(x.textContent));
    ok(!!row && /182\.4 lb/.test(row.textContent) && /\+12\.4 lb/.test(row.textContent), "the held row shows the reading and how far off it is");
    row.querySelector('[data-bm="okw"]').click();
    ok(!ev(`goodWeights().held`) && ev(`goodWeights().good.slice(-1)[0].w`) === 182.4 && ev(`curBodyWeight()`) === ev(`goalWeight().lb`) && ev(`curBodyWeight()`) > 170, "It's right: the reading counts from now on (182.4 joins the 7-day average: " + ev(`curBodyWeight().toFixed(1)`) + ")");
    ok(ev(`S.weights.find(p=>p.d===todayStr()).ok`) === 1, "and is marked so it stays counted");
    ok(!/Held for a check/.test(d.getElementById("bodyMatch").textContent), "the held row is gone");
    d.getElementById("bodyBack").click();
    ok(ev(`curView`) === "profile", "back returns to Profile");
    ok(!errors.length, "no script errors" + (errors.length ? ": " + errors.slice(0, 2).join(" | ") : ""));
  }
  {
    const { d, ev } = await boot(mkState({ intake: 2700, rate: 0, today: 158 }));
    ev(`showView("body")`);
    const del = d.querySelector('#bodyMatch [data-bm="delw"]');
    ok(!!del, "a reading far below is held too, with Delete it");
    del.click(); await new Promise(r => setTimeout(r, 5)); /* answered through the ask sheet (2026.12.04-k) */
    ok(!ev(`S.weights.some(p=>p.d===todayStr())`) && ev(`curBodyWeight()`) === 170, "Delete it removes it; your weight stays 170");
  }

  console.log("4. Structure and navigation");
  {
    const { d, ev, errors } = await boot(mkState({ intake: 2700, rate: 0, profOrder: ["streaks", "groceries", "goals", "health"] }));
    ok(ev(`JSON.stringify(profOrder())`) === JSON.stringify(["streaks", "tools", "goals", "body", "health"]), "a saved order keeps its place: groceries → Tools, About you lands after Your plan: " + ev(`JSON.stringify(profOrder())`));
    const inView = (id, v) => !!d.getElementById(id) && !!d.getElementById(id).closest("#view-" + v);
    ok(inView("pfAge", "body") && inView("pfAct", "body") && inView("pfWeight", "body"), "your stats live on About you");
    ok(inView("pfUnits", "settings") && inView("exportBtn", "settings") && inView("infoRow", "settings"), "Settings: units, data, help");
    ok(inView("medalCaseRow", "profile") && inView("schedRow", "profile") && inView("grocRow", "profile"), "Profile › Tools: groceries, medals, work schedule");
    ok(inView("photoStrip", "progress"), "progress photos are on Progress");
    ok(inView("goalHowRows", "goals") && inView("formulaEq", "goals"), "Calorie Goal: How it's set, with the math");
    ev(`showView("profile")`);
    ok(d.querySelectorAll("#pfMetrics .pf-met").length === 3 && /Weight|7-day avg/.test(d.getElementById("pfMetrics").textContent) && /Maintenance/.test(d.getElementById("pfMetrics").textContent), "the About you card shows weight, BMI and maintenance");
    ok(d.getElementById("pfBodySub").textContent === "Male · 30 yrs · 5 ft 10 in · Moderate", "and who the goal is for: " + d.getElementById("pfBodySub").textContent);
    ok([...d.querySelectorAll("#profPanels .pfsec")].map(x => x.textContent).join(",") === "Habits,Tools,Your plan,About you,Apple Health", "each panel has its label, in your order");
    d.getElementById("pfGoalsHero").click();
    ok(ev(`curView`) === "goals", "Your plan opens Calorie Goal");
    ok(/Male · 30 yrs/.test(d.getElementById("goalBodyVal").textContent), "Based on you lists your stats");
    d.getElementById("goalBodyRow").click();
    ok(ev(`curView`) === "body", "Based on you opens About you");
    d.getElementById("bodyBack").click();
    ok(ev(`curView`) === "goals", "back returns to Calorie Goal");
    ev(`showView("body")`);
    const before = ev(`S.goals.maintenance`);
    const age = d.getElementById("pfAge"); age.value = "45"; age.dispatchEvent(new d.defaultView.Event("change"));
    ok(ev(`S.goals.profile.age`) === 45 && ev(`S.goals.maintenance`) < before, "typing a new age re-derives the goal right away: " + before + " → " + ev(`S.goals.maintenance`));
    d.getElementById("bodyDone").click();
    ok(ev(`curView`) !== "body", "Done leaves About you");
    ev(`S.goals.profile.units = "imp"; save(); showView("settings")`);
    d.querySelector('#pfUnits [data-u="met"]').click();
    ok(ev(`S.goals.profile.units`) === "met" && ev(`wUnit()`) === "kg", "Settings › Units switches to metric");
    ev(`showView("body")`);
    ok(d.getElementById("pfWeightUnit").textContent === "kg" && d.getElementById("htMetRow").style.display === "flex", "About you then shows kg and cm");
    ev(`openInfo("aboutyou")`);
    ok(/Data match/.test(d.getElementById("infoBody").textContent), "About you has its own info sheet");
    ok(!errors.length, "no script errors" + (errors.length ? ": " + errors.slice(0, 2).join(" | ") : ""));
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
