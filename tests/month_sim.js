/* A month of real use (2026.12.05-e).
   Plays out 30 days on a moving clock with the app open, through the same code the buttons run:
   foods made in the form, meals logged from the add sheet (detail → Add, and one-tap favourites),
   morning weigh-ins, workouts from the workout sheet, supplements, water, Energy, a sick day, copy a
   meal, close a day, lock a day, groceries. After every day it opens every page and checks the
   numbers agree with each other and with the data underneath:
   - no page error, and no NaN / undefined / Infinity / [object Object] on any page
   - the diary's Eaten, the day's totals and the sum of the logged entries are the same number
   - the week ring, the Gain or lose tile and the dial agree with the day's goal
   - nothing saves an empty day; every saved entry has finite calories and macros
   - Progress shows the 7-day average weight; the trend, Autopilot and the medal case stay finite
   Then: the app left open past midnight shows the new day when you come back to it; a reload, and
   an export → erase → import round trip, bring back exactly the same data. */
const { JSDOM } = require("jsdom");
const H = require("./_harness"), html = H.appHtml();

let pass = 0, fail = 0;
const fails = [];
const ok = (cond, name) => { if (cond) { pass++; } else { fail++; fails.push(name); console.log("  ✗ FAIL: " + name); } };
const okLoud = (cond, name) => { ok(cond, name); if (cond) console.log("  ✓ " + name); };
const tick = ms => new Promise(r => setTimeout(r, ms || 60));

/* the month starts 30 days before the real today, at 6:30 in the morning */
const DAY = 864e5;
const start = new Date(); start.setHours(6, 30, 0, 0);
const BACK = +process.env.SIM_BACK || 30; /* SIM_BACK=45 moves the month earlier (e.g. across a clock change) */
const T0 = start.getTime() - BACK * DAY;
let OFF = 0; /* the fake clock: real time + OFF */

function boot(store) {
  const errors = [];
  const dom = new JSDOM(html, {
    url: "https://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) {
      const RD = w.Date;
      class FD extends RD {
        constructor(...a) { if (a.length === 0) super(RD.now() + OFF); else super(...a); }
        static now() { return RD.now() + OFF; }
      }
      w.Date = FD;
      w.addEventListener("error", e => errors.push(String(e.message)));
      w.confirm = () => true; w.alert = () => {}; w.prompt = () => null;
      if (store) for (const k in store) w.localStorage.setItem(k, store[k]);
      else w.localStorage.setItem("fuel.flags.v1", JSON.stringify({ zeroReset: 1, calcNet: 1, snap1: 1, liq1: 1 }));
      w.HTMLAnchorElement.prototype.click = function () { w.__downloaded = this.href; };
    }
  });
  const w = dom.window, d = w.document;
  return { w, d, ev: x => w.eval(x), $: id => d.getElementById(id), errors };
}
const at = (day, hh, mm) => { OFF = (T0 + day * DAY + ((hh - 6.5) * 3600 + (mm || 0) * 60) * 1000) - Date.now(); };

const VIEWS = ["diary", "foods", "progress", "profile", "goals", "body", "analysis", "settings", "health", "groceries", "medals", "snaps", "worksched", "quit", "info"];
const BAD_TEXT = /\bNaN\b|undefined|Infinity|\[object Object\]|null kcal|null g\b/;

(async () => {
  at(0, 6, 30);
  let A = boot(); await tick(200);
  let { w, d, ev, $, errors } = A;
  const input = (el, v) => { el.value = v; el.dispatchEvent(new w.Event("input", { bubbles: true })); el.dispatchEvent(new w.Event("change", { bubbles: true })); };

  console.log("setup: profile and goal, foods from the form");
  ev(`Object.assign(S.goals.profile, {units:"imp", sex:"m", age:29, heightIn:70, weightLb:180, activityKey:"moderate"});
      S.goals.mode = "lean"; S.profile = S.profile || {}; S.profile.name = "Sam"; commitGoals("profile"); save(); renderAll();`);
  const goal0 = ev(`goalTotal()`);
  okLoud(goal0 > 2300 && goal0 < 3600, "a 29-year-old 5'10\" 180 lb moderately active man on a lean bulk gets a sensible goal: " + goal0);
  const FOODS = [
    ["Oatmeal", "1 cup cooked", 234, 166, 6, 28, 3.6], ["Eggs", "2 large", 100, 143, 12.6, 0.7, 9.5], ["Banana", "1 medium", 118, 105, 1.3, 27, 0.4],
    ["Chicken breast", "4 oz (113 g)", 113, 187, 35, 0, 4], ["White rice", "1 cup cooked", 158, 205, 4.3, 45, 0.4], ["Broccoli", "1 cup", 91, 31, 2.5, 6, 0.3],
    ["Greek yogurt", "1 cup (227 g)", 227, 150, 23, 9, 0], ["Salmon", "6 oz (170 g)", 170, 350, 34, 0, 22], ["Pasta", "2 oz dry (56 g)", 56, 200, 7, 42, 1],
    ["Protein bar", "1 bar", 60, 210, 20, 23, 7], ["Peanut butter", "2 tbsp (32 g)", 32, 190, 7, 7, 16], ["Bagel", "1 bagel", 105, 280, 11, 55, 1.5]
  ];
  for (const [n, s, g, cal, p, c, f] of FOODS) {
    $("newCustomBtn").click(); await tick(20);
    input($("cName"), n); input($("cGrams"), String(g)); input($("cCal"), String(cal)); input($("fProt"), String(p)); input($("fCarb"), String(c)); input($("fFat"), String(f));
    const sv = d.getElementById("cServ") || d.getElementById("cServing"); if (sv) input(sv, s);
    $("cSave").click(); await tick(30);
    if (d.getElementById("csheet").classList.contains("open")) { $("cSave").click(); await tick(30); } /* a second tap confirms a soft warning */
  }
  ev(`S.customFoods.push({n:"Creatine", s:"5 g", g:5, cal:0, p:0, c:0, f:0, nutrs:[], kind:"supp"}); save();`);
  okLoud(FOODS.every(([n]) => ev(`!!findFood(${JSON.stringify(n)})`)), "every food made in the form can be found (" + ev(`S.customFoods.length`) + " saved)");
  okLoud(errors.length === 0, "no errors in setup" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));

  /* log a food the way a tap does: + on a meal, the food, the amount, Add */
  const logFood = async (meal, name, qty) => {
    ev(`openSheet(${JSON.stringify(meal)}); openDetail(findFood(${JSON.stringify(name)}));`);
    const q = $("dQty"); input(q, String(qty));
    $("confirmAdd").click(); await tick(10);
    ev(`closeSheet()`);
  };
  const W0 = 180;
  const PLAN = [
    ["breakfast", [["Oatmeal", 1.5], ["Eggs", 1], ["Banana", 1]]],
    ["lunch", [["Chicken breast", 2], ["White rice", 1.5], ["Broccoli", 1]]],
    ["snacks", [["Greek yogurt", 1], ["Protein bar", 1]]],
    ["dinner", [["Salmon", 1], ["Pasta", 2], ["Broccoli", 1]]]
  ];
  const hours = { breakfast: [7, 15], lunch: [12, 30], snacks: [15, 40], dinner: [19, 10] };
  let medalsPrev = 0, sickDay = 9, lockDay = 4, skipDay = 13, lightDays = [20, 21], heavyDays = [6, 27];

  console.log("30 days");
  for (let day = 0; day < 30; day++) {
    at(day, 6, 50);
    ev(`dayOffset = 0; weekOff = 0; showView("diary"); renderAll();`);
    const T = ev(`todayStr()`);
    /* morning weigh-in, on Progress: a slow lean-bulk climb with day-to-day water noise */
    if (day % 7 !== 3) {
      const wt = (W0 + day * 0.035 + [0.6, -0.4, 0.2, -0.7, 0.9, -0.2, 0.1][day % 7]).toFixed(1);
      ev(`showView("progress")`); input($("weightInput"), wt); $("weightDate").value = T; $("weightAdd").click(); await tick(10);
      ok(ev(`(S.weights||[]).some(p=>p.d===todayStr() && Math.abs(p.w-${wt})<0.01)`), `day ${day}: the weigh-in ${wt} lb is saved for today`);
      ev(`showView("diary")`);
    }
    if (day === skipDay) { /* a day with nothing logged at all */ }
    else {
      for (const [meal, items] of PLAN) {
        const [hh, mm] = hours[meal]; at(day, hh, mm + (day % 3) * 7);
        let list = items;
        if (lightDays.includes(day) && meal === "dinner") list = [["Salmon", 0.5]];
        if (heavyDays.includes(day) && meal === "snacks") list = items.concat([["Peanut butter", 2], ["Bagel", 1]]);
        if (day === sickDay && meal !== "breakfast") list = [["Banana", 1]];
        for (const [n, q] of list) await logFood(meal, n, q);
      }
      at(day, 8, 0); ev(`logSupp("Creatine", todayStr())`);
      /* water: two bottles' worth through the day */
      ev(`(()=>{ const dd = day(); addWaterOz(dd, 24); addWaterOz(dd, 32); save(); })()`);
      /* training on Mon/Wed/Fri-ish days, at 17:30, from the workout sheet */
      if (day % 2 === 0 && day !== sickDay) {
        at(day, 17, 30);
        ev(`woOpen({ds:todayStr()}); woDetail(${JSON.stringify(day % 4 === 0 ? "Bench press" : "Squat")});`); await tick(10);
        const rows = [...d.querySelectorAll("#woSets [data-f='r']")];
        if (rows.length) {
          rows.slice(0, 3).forEach((r, i) => { input(r, "8"); const wIn = r.closest("[data-i], .woset, tr, div").querySelector("[data-f='w']"); if (wIn) input(wIn, String(135 + day)); });
          $("woLog").click(); await tick(10);
        } else ev(`woClose()`);
      }
      /* energy, and one sick day */
      at(day, 21, 0);
      ev(`pickEnergy(${day === sickDay ? 1 : 2 + (day % 4)})`); await tick(10);
      if (day === 2) { /* copy yesterday's lunch into today's snacks, from the copy button */
        const n0 = ev(`S.days[todayStr()].meals.snacks.length`), want = ev(`S.days[addDays(todayStr(),-1)].meals.lunch.length`);
        ev(`dayOffset = 0; openCopySheet("snacks")`); await tick(30);
        const pick = [...d.querySelectorAll(".copyrow")].find(b => b.dataset.k === ev(`addDays(todayStr(),-1)`)) || null;
        ok(!!pick, "day 2: Copy meal offers yesterday");
        if (pick) { pick.click(); await tick(30); }
        ev(`document.querySelectorAll(".sheet.open").forEach(s=>s.classList.remove("open"))`);
        okLoud(ev(`S.days[todayStr()].meals.snacks.length`) >= n0 + 1, "day 2: Copy meal adds the copied foods (" + n0 + " → " + ev(`S.days[todayStr()].meals.snacks.length`) + ")");
      }
      if (day % 5 === 4) { ev(`openCloseSheet()`); await tick(20); const cb = d.getElementById("closeConfirm"); ok(!!cb, `day ${day}: the Close day sheet opens`); if (cb) { cb.click(); await tick(20); } ok(!!ev(`S.days[todayStr()].closed`), `day ${day}: Close day closes the day`); }
      if (day === sickDay) ok(ev(`dayGoal(todayStr())`) === ev(`dayMaint(todayStr())`) + ev(`dayWorkBurn(todayStr())`), "the sick day's goal is that day's maintenance (the surplus waits)");
      if (day === lockDay) ev(`setLocked(todayStr(), true); save();`);
    }
    if (day === 15) { ev(`addGroc("Oatmeal", 2); addGroc("Salmon", 1); save();`); }
    if (day === 18) { ev(`toggleFav("Protein bar"); save();`); at(day, 16, 0); ev(`quickLog(findFood("Protein bar"))`); await tick(10); }

    /* ---- the day's checks, on every page ---- */
    at(day, 22, 30);
    ev(`renderAll()`);
    for (const v of VIEWS) {
      try { ev(`showView(${JSON.stringify(v)})`); } catch (e) { ok(false, `day ${day}: ${v} opens without throwing (${e.message})`); continue; }
      await tick(5);
      const el = d.getElementById("view-" + v); const txt = el ? el.textContent : "";
      const m = txt.match(BAD_TEXT);
      ok(!m, `day ${day}: the ${v} page shows no broken value` + (m ? ` — "…${txt.slice(Math.max(0, m.index - 50), m.index + 20).replace(/\s+/g, " ")}…"` : ""));
    }
    ev(`showView("diary")`);
    const st = JSON.parse(ev(`JSON.stringify((()=>{ const k=todayStr(), dd=S.days[k]; const ents = dd ? MEALS.flatMap(m=>(dd.meals[m]||[])) : [];
      return { sum: ents.reduce((a,e)=>a+(+e.cal||0),0), tot: totals(k).cal, shown: document.getElementById("calEaten").textContent,
        bad: ents.filter(e=>![e.cal,e.p,e.c,e.f].every(x=>x==null || isFinite(+x))).map(e=>e.n), ring: dayRing(k).label, goal: dayGoal(k),
        empty: Object.keys(S.days).filter(x=>!dayHasData(S.days[x]) && Object.keys(S.days[x]).every(y=>y==="meals"||y==="waterOz")).length }; })())`));
    ok(Math.abs(st.sum - st.tot) < 0.51, `day ${day}: the day's total (${st.tot}) is the sum of its entries (${st.sum})`);
    ok(+st.shown.replace(/,/g, "") === Math.round(st.tot), `day ${day}: the diary's Eaten (${st.shown}) is the day's total (${Math.round(st.tot)})`);
    ok(st.bad.length === 0, `day ${day}: every entry has finite numbers (${st.bad.join(", ")})`);
    ok(st.empty === 0, `day ${day}: no empty day records saved (${st.empty})`);
    ok(st.goal > 1000 && st.goal < 5000, `day ${day}: the day's goal is sensible (${st.goal})`);
    if (day !== skipDay) ok(new RegExp(Math.round(Math.min(1, st.tot / ev(`statusInfo(todayStr()).tCal`)) * 100) + "% of goal").test(st.ring), `day ${day}: the week ring says the same % of goal as the day (${st.ring})`);
    if (day !== skipDay) { ev(`showView("analysis"); renderAnalysis();`); const at = d.getElementById("view-analysis").textContent.replace(/,/g, ""); ok(at.indexOf(String(Math.round(st.tot))) >= 0, `day ${day}: Nutrition Analysis shows the day's ${Math.round(st.tot)} kcal`); ev(`showView("diary")`); }
    const outl = ev(`document.getElementById("woAmt").textContent`);
    ok(day === skipDay || /^[+−-]?\d+\.\d\d lb$/.test(outl.trim()), `day ${day}: the Gain or lose tile reads a weight (${outl})`);
    const mc = ev(`Object.keys(S.medals||{}).length + Object.keys(S.medalCase||{}).length`);
    ok(mc >= medalsPrev, `day ${day}: medals never go backwards (${medalsPrev} → ${mc})`); medalsPrev = mc;
    if (errors.length) { ok(false, `day ${day}: page errors: ` + errors.slice(0, 3).join(" | ")); errors.length = 0; }
  }

  console.log("after the month");
  const T = ev(`todayStr()`);
  okLoud(ev(`Object.keys(S.days).filter(k=>dayHasData(S.days[k])).length`) >= 28, "29 logged days are saved (" + ev(`Object.keys(S.days).filter(k=>dayHasData(S.days[k])).length`) + ")");
  ev(`showView("progress"); renderProgress();`);
  const lastW = ev(`goalWeight().lb`), lastRaw = ev(`sortedWeights().slice(-1)[0].w`); /* 2026.12.12: the one current weight, the 7-day average */
  okLoud($("wtCircleNum").textContent === lastW.toFixed(1), "Progress shows the 7-day average (" + lastW.toFixed(1) + " lb)");
  const ap = JSON.parse(ev(`JSON.stringify(adaptiveCalc())`) || "null");
  okLoud(ap && Object.values(ap).every(v => typeof v !== "number" || isFinite(v)), "the data-learned maintenance numbers are all finite (" + JSON.stringify(ap).slice(0, 140) + ")");
  const tdee = ap && (ap.value || ap.tdee);
  okLoud(!!(ap && ap.ok && tdee > 1800 && tdee < 4200) || !!(ap && ap.reason), "after a month it has an estimate or says why not: " + (tdee ? Math.round(tdee) : ap && ap.reason));
  okLoud(Object.keys(ev(`medalCase()`)).length > 0, "medals were earned over the month (" + Object.keys(ev(`medalCase()`)).length + ")");
  okLoud(ev(`Object.keys(S.days).filter(k=>S.days[k].closed).length`) >= 5, "the closed days stay closed (" + ev(`Object.keys(S.days).filter(k=>S.days[k].closed).length`) + ")");
  /* the empty day (13) breaks the streak: days 14–29 = 16 in a row; the locked day doesn't count as logged */
  okLoud(ev(`streak()`) === 16, "the logging streak restarts after the empty day: " + ev(`streak()`) + " (want 16)");
  ev(`showView("profile")`);
  okLoud(/28 days logged · 16-day streak/.test($("pfSub").textContent), "Profile says 28 days logged · 16-day streak: " + $("pfSub").textContent);
  ev(`showView("diary"); dayOffset = 0; renderDiary();`);
  okLoud(/56/.test($("dkWaterV").textContent), "the Drinks card shows the day's 56 oz of water: " + $("dkWaterV").textContent);
  okLoud(ev(`(S.days[todayStr()].meals.supplements||[]).length`) === 1, "one creatine logged today, not doubled");
  okLoud(ev(`(S.days[addDays(todayStr(),0)]||{}).sick`) === undefined, "only the sick day is a sick day");
  okLoud(ev(`isLocked(addDays(todayStr(), ${lockDay - 29}))`), "the locked day stays locked");
  okLoud(ev(`(S.groceries||[]).length`) >= 2, "groceries kept their items");
  okLoud(ev(`S.favorites.indexOf("Protein bar")>=0`), "the favourite stuck");
  const wkDays = ev(`Object.keys(S.days).filter(k=>(S.days[k].workouts||[]).length).length`);
  okLoud(wkDays >= 12, "workouts logged on about half the days (" + wkDays + ")");
  okLoud(ev(`JSON.stringify(S).length`) < 400000, "a month of data stays small (" + Math.round(ev(`JSON.stringify(S).length`) / 1024) + " KB)");
  okLoud(!!w.localStorage.getItem("fuel.snap") || Object.keys(w.localStorage).some(k => /snap/.test(k)), "an automatic snapshot exists");

  if (process.env.SIM_DUMP) {
    const ks = []; for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); ks.push([k, w.localStorage.getItem(k).length]); }
    console.log("STORAGE", JSON.stringify(ks));
    console.log("S KEYS", ev(`JSON.stringify(Object.keys(S).map(k=>[k, JSON.stringify(S[k]||null).length]).sort((a,b)=>b[1]-a[1]).slice(0,25))`));
    console.log("GOALS KEYS", ev(`JSON.stringify(Object.keys(S.goals).map(k=>[k, JSON.stringify(S.goals[k]||null).length]).sort((a,b)=>b[1]-a[1]).slice(0,12))`));
    console.log("DAY KEYS", ev(`JSON.stringify(Object.keys(S.days[todayStr()]))`), ev(`JSON.stringify(S.days[todayStr()]).length`));
  }
  console.log("metric, then back");
  ev(`S.goals.profile.units = "met"; save(); renderAll();`);
  let badM = [];
  for (const v of VIEWS) { ev(`showView(${JSON.stringify(v)})`); await tick(5); const t = d.getElementById("view-" + v).textContent; const m = t.match(BAD_TEXT); if (m) badM.push(v + ": …" + t.slice(Math.max(0, m.index - 40), m.index + 15).replace(/\s+/g, " ")); }
  okLoud(badM.length === 0, "every page reads cleanly in metric" + (badM.length ? " — " + badM.slice(0, 3).join(" | ") : ""));
  ev(`showView("progress"); renderProgress();`);
  const kg = ev(`wDisp(goalWeight().lb).toFixed(1)`);
  okLoud($("wtCircleNum").textContent === kg && /kg/.test($("wtCircleUnit").textContent), "Progress shows the 7-day average as " + kg + " kg: " + $("wtCircleNum").textContent + " " + $("wtCircleUnit").textContent);
  okLoud(ev(`sortedWeights().slice(-1)[0].w`) === lastRaw, "switching units never rewrites the stored weights");
  ev(`S.goals.profile.units = "imp"; save(); renderAll(); showView("diary");`);
  okLoud(errors.length === 0, "no errors switching units" + (errors.length ? ": " + errors.slice(0, 2).join(" | ") : ""));

  console.log("left open past midnight");
  ev(`dayOffset = 0; showView("diary"); renderAll();`);
  const before = $("dayTitle").textContent + "|" + $("daySub").textContent;
  at(30, 7, 5);
  Object.defineProperty(d, "visibilityState", { value: "visible", configurable: true });
  d.dispatchEvent(new w.Event("visibilitychange")); w.dispatchEvent(new w.Event("pageshow")); w.dispatchEvent(new w.Event("focus"));
  await tick(30);
  const newDay = ev(`todayStr()`), after = $("daySub").textContent;
  okLoud(newDay !== T && after.indexOf(String(new Date(newDay + "T12:00:00").getDate())) >= 0, "coming back the next morning shows the new day (" + before + " → " + after + ")");
  okLoud(ev(`document.querySelector("#weekStrip .wday.sel .wn").textContent.trim()`) === String(new Date(newDay + "T12:00:00").getDate()), "and the week strip moves to it");
  /* looking at a past day when the date changes: that day stays on screen, with its week */
  at(30, 23, 50); ev(`dayOffset = -9; weekOff = 0; renderAll();`);
  const pastDs = ev(`viewDate()`);
  at(31, 7, 0); ev(`__dayCheck()`);
  okLoud(ev(`viewDate()`) === pastDs, "a past day you were looking at stays on screen when the date changes (" + pastDs + ")");
  okLoud(ev(`!!document.querySelector("#weekStrip .wday.sel")`), "and the week strip still shows its week, with it selected");
  at(30, 23, 55); ev(`dayOffset = 0; weekOff = 0; renderAll();`); OFF -= 0; /* back to the 30th for the checks below */

  console.log("the overdue-meal reminder learned your times");
  at(30, 7, 20); await logFood("breakfast", "Oatmeal", 1);
  at(30, 15, 0); ev(`dayOffset = 0; renderDiary();`);
  okLoud($("nudgeBar").classList.contains("show") && /Lunch is overdue/.test($("nudgeBar").textContent), "no lunch by 3 PM: \"Lunch is overdue\" (" + $("nudgeBar").textContent.trim().slice(0, 60) + ")");
  okLoud(/12:[0-5]\d\s?PM/.test($("nudgeBar").textContent), "and it knows you usually eat around 12:30–12:50");
  $("nudgeBar").querySelector(".nlog").click(); await tick(20);
  okLoud(ev(`sheet.classList.contains("open") && sheetMeal`) === "lunch", "Log opens the add sheet for lunch");
  ev(`closeSheet()`);
  /* take the morning's oatmeal back out so the round trip below compares the month as it was */
  ev(`S.days[todayStr()].meals.breakfast = []; save();`);
  /* 2026.12.12-a: today is blank again and carries no goal stamp, so a reload drops it like any
     blank day (normalizeData); compare the month without it */
  ev(`if(!dayHasData(S.days[todayStr()])) delete S.days[todayStr()]; save();`);

  console.log("reload, export, erase, import");
  const keys = {}; for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); keys[k] = w.localStorage.getItem(k); }
  const snapS = ev(`JSON.stringify(S.days)`), snapW = ev(`JSON.stringify(S.weights)`), snapF = ev(`JSON.stringify(S.customFoods.map(f=>f.n).sort())`);
  const R = boot(keys); await tick(200);
  okLoud(R.ev(`JSON.stringify(S.days)`) === snapS && R.ev(`JSON.stringify(S.weights)`) === snapW, "a reload brings back every day and weigh-in exactly");
  okLoud(R.errors.length === 0, "no errors on reload" + (R.errors.length ? ": " + R.errors.slice(0, 2).join(" | ") : ""));
  /* export */
  let exported = null;
  R.w.Blob = class { constructor(parts) { exported = parts.join(""); } };
  R.w.URL.createObjectURL = () => "blob:x"; R.w.URL.revokeObjectURL = () => {};
  R.$("exportBtn").click(); await tick(10);
  okLoud(!!exported && JSON.parse(exported).days && JSON.parse(exported).__side, "Export writes the whole diary plus the side data");
  /* erase */
  R.$("wipeBtn").click(); await tick(50);
  okLoud(R.ev(`Object.keys(S.days).length`) === 0 && R.ev(`S.weights.length`) === 0 && R.ev(`JSON.stringify(S.customFoods.map(f=>f.n).sort())`) === snapF, "Erase empties the diary and weigh-ins and keeps every food");
  /* import the export */
  const file = new R.w.File([exported], "fuel-data.json", { type: "application/json" });
  Object.defineProperty(R.$("importFile"), "files", { value: [file], configurable: true });
  R.$("importFile").dispatchEvent(new R.w.Event("change")); await tick(300);
  okLoud(R.ev(`JSON.stringify(S.days)`) === snapS, "Import brings every day back exactly");
  okLoud(R.ev(`JSON.stringify(S.weights)`) === snapW && R.ev(`JSON.stringify(S.customFoods.map(f=>f.n).sort())`) === snapF, "and every weigh-in and food");
  okLoud(R.ev(`isLocked(addDays(todayStr(), ${lockDay - 30}))`), "the locked day comes back too (it lives outside the diary)");
  okLoud(R.errors.length === 0, "no errors through export, erase and import" + (R.errors.length ? ": " + R.errors.slice(0, 2).join(" | ") : ""));

  console.log("storage full");
  {
    /* the month's app: 7 snapshots on the phone, plus a progress photo. Then storage fills up. */
    const LS = w.localStorage, proto = Object.getPrototypeOf(LS), realSet = proto.setItem;
    const used = () => { let n = 0; for (let i = 0; i < LS.length; i++) { const k = LS.key(i); n += k.length + (LS.getItem(k) || "").length; } return n; };
    const snaps0 = Object.keys(LS).filter(k => k.indexOf("fuel.snap.") === 0).length;
    ev(`S.profile.photos = S.profile.photos || []; S.profile.photos.push({d:todayStr(), img:"data:image/jpeg;base64,"+"A".repeat(3000)});`);
    const LIMIT = used() + 2000; /* room for a little more, not for the photo */
    proto.setItem = function (k, v) { const cur = (this.getItem(k) || "").length; if (used() - cur + k.length + String(v).length > LIMIT) { throw new w.DOMException("full", "QuotaExceededError"); } return realSet.call(this, k, v); };
    const okSave = ev(`save()`);
    proto.setItem = realSet;
    const snaps1 = Object.keys(LS).filter(k => k.indexOf("fuel.snap.") === 0).length;
    okLoud(okSave === true, "the save still goes through when storage is full");
    okLoud(snaps1 < snaps0, "it makes room by dropping old snapshots (" + snaps0 + " → " + snaps1 + ")");
    okLoud(ev(`S.profile.photos.length`) === 1 && JSON.parse(LS.getItem(ev("KEY"))).profile.photos.length === 1, "and keeps your progress photo");
    okLoud(/snapshot/.test($("saveWarn") ? $("saveWarn").textContent : ev(`document.body.textContent`)), "it says what it removed");
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  if (fails.length) console.log("first failures:\n  " + fails.slice(0, 25).join("\n  "));
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log("CRASH " + (e && e.stack || e)); process.exit(1); });
