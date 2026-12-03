/* Every screen and info sheet opens without an error, on a lived-in diary (2026.12.02-ae).
   Boots the real app in jsdom with a month of logs, weigh-ins, a combo, a workout and an
   Apple Health export from today, then opens each view, each day of the week strip, each info
   sheet and the main sheets, and fails on any uncaught error or console.error. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();

let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ FAIL: " + n); } };
const tick = (ms = 120) => new Promise(r => setTimeout(r, ms));

const PROF = { sex: "male", age: 30, heightIn: 70, weightLb: 170, bodyFat: 0, waistIn: 0, activityKey: "moderate", units: "imp" };
const dstr = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const back = n => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() - n); return dstr(d); };
const food = (n, cal, p, c, f) => ({ id: n + Math.random().toString(36).slice(2, 7), n, s: "1 serving", qty: 1, cal, p, c, f, t: 12 * 60 });

const days = {};
for (let i = 0; i <= 30; i++) {
  days[back(i)] = { meals: {
    breakfast: [food("Oats", 450, 20, 70, 9)], lunch: [food("Chicken breast", 300, 50, 0, 6)],
    dinner: i ? [food("Rice", 600, 12, 130, 2)] : [], snacks: i % 3 ? [food("Greek yogurt", 150, 15, 10, 4)] : [], supplements: []
  }, waterOz: 60 };
}
days[back(0)].meals.lunch.push(Object.assign(food("Bagel combo", 820, 38, 70, 40), { ing: [{ n: "Bacon", a: "5 slices", k: 230 }, { n: "Egg", a: "1", k: 70 }] }));
days[back(1)].wo = [{ id: "w1", n: "Bench press", k: "s", sets: [{ r: 8, w: 135 }, { r: 8, w: 135 }], t: "18:00" }];
const state = {
  days, zeroResetDone: 1, favorites: [], pmWeights: [], streaks: {},
  weights: Array.from({ length: 20 }, (_, i) => ({ d: back(i * 1.5 | 0), w: 170 + (i % 3) * 0.4 })),
  customFoods: [
    { n: "Bacon", s: "1 slice", g: 8, cal: 46, p: 3, c: 0, f: 3.5, kind: "food" },
    { n: "Egg", s: "1 large", g: 50, cal: 70, p: 6, c: 0.5, f: 5, kind: "food" },
    { n: "Bagel combo", s: "1 bagel", cal: 820, p: 38, c: 70, f: 40, kind: "food", mk: 1, prAuto: 1,
      ing: [{ n: "Bacon", q: 5, u: "serv", snap: { s: "1 slice", cal: 46, p: 3, c: 0, f: 3.5, kind: "food" } }, { n: "Egg", q: 1, u: "serv", snap: { s: "1 large", cal: 70, p: 6, c: 0.5, f: 5, kind: "food" } }] }
  ],
  goals: { maintenance: 2500, surplus: 250, protein: 150, carbs: 300, fat: 80, mode: "bulk", profile: { ...PROF }, nutrTargets: {}, adaptiveHist: [] },
  profile: { name: "Sweep", img: "" }
};
function health() {
  const hd = {};
  for (let i = 1; i <= 40; i++) hd[back(i)] = { st: 8000 + i * 10, ae: i % 2 ? 600 : 500, be: 1700, aw: 1, hrn: 300, hra: 70, hrl: 52, hrh: 150, rhr: 58, hrv: 45, slp: 7.2, wo: i % 2, wom: 50, ex: 40, sh: 10 };
  hd[back(0)] = { st: 6000, ae: 800, be: 900, aw: 1, ex: 55, wo: 1, wom: 55 };
  return { v: 2, exportDate: back(0) + " 13:05:00 -0700", days: hd, events: [], workouts: [{ d: back(0) + " 10:00", t: "Traditional Strength Training", m: 55, k: 380, h: 128 }] };
}

(async () => {
  const errors = [];
  const dom = new JSDOM(html, { url: "https://x.test/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) {
      w.fetch = () => new Promise(() => {});
      w.addEventListener("error", e => errors.push("error: " + (e.message || e.error)));
      const ce = w.console.error.bind(w.console);
      w.console.error = (...a) => { errors.push("console.error: " + a.map(String).join(" ")); };
      w.localStorage.setItem("fuel.v1", JSON.stringify(state));
      w.localStorage.setItem("fuel.health.v1", JSON.stringify(health()));
    } });
  const w = dom.window, ev = x => w.eval(x);
  w.alert = () => {}; w.confirm = () => false;
  await tick(250);
  const step = (label, code) => {
    const n = errors.length;
    try { ev(code); } catch (e) { errors.push(label + ": " + e.message); }
    ok(errors.length === n, label + (errors.length > n ? " — " + errors.slice(n).join(" | ").slice(0, 200) : ""));
  };

  console.log("views");
  ["diary", "analysis", "foods", "goals", "progress", "profile", "settings", "health", "groceries", "medals", "snaps", "worksched", "quit"]
    .forEach(v => step("opens " + v, `showView(${JSON.stringify(v)})`));
  step("opens a Health metric", `openHMetric("kcal")`);
  step("back to the diary", `showView("diary")`);

  console.log("the diary, day by day");
  for (let i = 0; i <= 8; i++) step("diary " + (i ? i + " days back" : "today"), `dayOffset = -${i}; renderDiary();`);
  step("back to today", `dayOffset = 0; renderDiary();`);

  console.log("info sheets");
  ["activity", "adh", "advanced", "alcphase", "badges", "bloat", "bmi", "calcheck", "calorie", "energy", "fatigue", "goaldetail", "health", "insights",
   "macros", "medals", "milestone", "nicphase", "nutrients", "quitalc", "quitliver", "quitlung", "quitnic", "schedule", "snapshots", "streakinfo", "supps",
   "training", "water", "waterinfo", "wtgoal", "scores:adh", "scores:fatigue", "scores:bloat"].forEach(k => step("info " + k, `openInfo(${JSON.stringify(k)})`));

  console.log("sheets");
  ["breakfast", "lunch", "dinner", "snacks", "supplements"].forEach(m => step("log sheet " + m, `openSheet(${JSON.stringify(m)})`));
  step("custom food form", `openCustomFromSheet("Test food")`);
  step("edit a combo", `editCustomFood && editCustomFood("Bagel combo")`);
  step("zone sheet", `renderZoneSheet()`);
  step("close-day sheet", `openCloseSheet()`);

  console.log("smooth: the Health export is read once per change, not per call");
  {
    const gi = w.Storage.prototype.getItem; let n = 0;
    w.Storage.prototype.getItem = function (k) { if (k === "fuel.health.v1") n++; return gi.call(this, k); };
    ev(`showView("diary"); renderDiary(); renderDiary(); showView("progress"); showView("diary");`);
    ok(n <= 2, "a diary and Progress draw read it at most twice (was 500+): " + n);
    ok(ev("hlLive() && hlLive().extra") > 0 && ev("dayGoal(todayStr()) > goalTotal()"), "…and still see today's live export");
    n = 0;
    ev(`(function(){ const h = hlLoad(); h.days[todayStr()].ae = 400; hlSave(h); })(); renderDiary();`);
    ok(ev("hlLive().ae") === 400, "a new import is picked up straight away");
    w.Storage.prototype.getItem = gi;
  }

  ok(errors.length === 0, "no errors anywhere" + (errors.length ? ": " + errors.slice(0, 5).join(" | ") : ""));
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
