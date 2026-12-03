/* Data that must never mix (2026.12.02-z): backup import, erase, the helper's undo and the diary
   panels. Boots the real app in jsdom. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();

let pass = 0, fail = 0;
const ok = (c, n) => { if (c) pass++; else { fail++; console.log("  ✗ FAIL: " + n); } };
const tick = (ms = 150) => new Promise(r => setTimeout(r, ms));

const PROF = { sex: "male", age: 30, heightIn: 70, weightLb: 170, bodyFat: 0, waistIn: 0, activityKey: "moderate", units: "imp" };
const state = (name, extra) => Object.assign({
  days: {}, customFoods: [], favorites: [], weights: [], pmWeights: [],
  goals: { maintenance: 2500, surplus: 250, protein: 150, carbs: 300, fat: 80, mode: "bulk", profile: { ...PROF }, nutrTargets: {}, adaptiveHist: [] },
  profile: { name, img: "" }, streaks: {}
}, extra || {});

function boot(seed) {
  const dom = new JSDOM(html, { url: "https://x.test/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) {
      w.fetch = () => new Promise(() => {});
      for (const k in seed) w.localStorage.setItem(k, seed[k]);
    } });
  const w = dom.window;
  w.alerts = []; w.alert = m => w.alerts.push(String(m)); w.confirm = () => true;
  return w;
}
function importFile(w, obj) {
  const f = new w.File([JSON.stringify(obj)], "fuel-data.json", { type: "application/json" });
  w.document.getElementById("importFile").onchange({ target: { files: [f], value: "" } });
}
const mem = (msgs) => JSON.stringify({ v: 1, msgs, alias: {}, facts: {} });

async function main() {
  console.log("import replaces, never combines");
  {
    const w = boot({
      "fuel.v1": JSON.stringify(state("Phone")),
      "fuel.ai.v1": mem([{ r: "u", t: "phone secret" }]),
      "fuel.health.v1": JSON.stringify({ v: 1, days: { "2026-11-01": { st: 5000 } } }),
      "fuel.lockedDays.v1": JSON.stringify(["2026-11-02"])
    });
    await tick();
    const ev = x => w.eval(x);
    ok(ev("isLocked('2026-11-02')") === true, "this phone's locked day is read at boot");
    importFile(w, Object.assign(state("Backup"), { __side: {
      "fuel.ai.v1": mem([{ r: "u", t: "backup chat" }]),
      "fuel.lockedDays.v1": JSON.stringify(["2026-10-05"]),
      "fuel.v1": JSON.stringify(state("Sneaky")),
      "other.app.key": "x"
    } }));
    await tick(300);
    ok(ev("S.profile.name") === "Backup", "the backup's diary is loaded");
    ok(w.alerts.some(a => /restored/i.test(a)), "says it was restored");
    ok(w.localStorage.getItem("fuel.health.v1") === null, "this phone's health data the backup lacks is gone (no mixing)");
    ok(w.localStorage.getItem("other.app.key") === null, "keys that aren't Fuel's are ignored");
    ok(JSON.parse(w.localStorage.getItem("fuel.v1")).profile.name === "Backup", "a side entry can't overwrite the diary");
    ok(ev("isLocked('2026-10-05')") === true && ev("isLocked('2026-11-02')") === false, "locked days follow the backup, not the cached old list");
    ev("aiSaveMem()");
    const m = JSON.parse(w.localStorage.getItem("fuel.ai.v1"));
    ok(m.msgs.length === 1 && m.msgs[0].t === "backup chat", "the helper's memory is the backup's, not written back from the old phone");
  }

  console.log("a restore that doesn't fit changes nothing");
  {
    const w = boot({ "fuel.v1": JSON.stringify(state("Phone")), "fuel.ai.v1": mem([{ r: "u", t: "keep me" }]) });
    await tick();
    const real = w.Storage.prototype.setItem;
    w.Storage.prototype.setItem = function (k, v) { if (k === "fuel.v1" && v.indexOf("Huge") >= 0) { const e = new Error("full"); e.name = "QuotaExceededError"; throw e; } return real.call(this, k, v); };
    importFile(w, Object.assign(state("Huge"), { __side: { "fuel.ai.v1": mem([{ r: "u", t: "from backup" }]) } }));
    await tick(300);
    ok(w.eval("S.profile.name") === "Phone", "the diary is unchanged");
    ok(JSON.parse(w.localStorage.getItem("fuel.ai.v1")).msgs[0].t === "keep me", "side data is unchanged");
    ok(w.alerts.some(a => /storage/i.test(a)) && !w.alerts.some(a => /restored/i.test(a)), "says it didn't fit instead of 'Backup restored'");
  }

  console.log("erase clears the helper's memory for good");
  {
    const w = boot({ "fuel.v1": JSON.stringify(state("Phone")), "fuel.ai.v1": mem([{ r: "u", t: "private" }]) });
    await tick();
    w.document.getElementById("wipeBtn").onclick();
    await tick();
    w.eval("aiSaveMem()");
    const raw = w.localStorage.getItem("fuel.ai.v1");
    ok(!raw || JSON.parse(raw).msgs.length === 0, "an erased conversation doesn't come back on the next save");
  }

  console.log("diary panels save into the current data");
  {
    const w = boot({ "fuel.v1": JSON.stringify(state("Phone")) });
    await tick();
    w.eval(`adoptState(${JSON.stringify(state("Other", { diaryPanels: { energy: 1 } }))}); resetSideCaches();`);
    ok(w.document.getElementById("energyCard").classList.contains("open"), "the new data's open panels show");
    w.document.querySelector('#energyCard .dhead').click();
    ok(w.eval("S.diaryPanels.energy") === 0 && JSON.parse(w.localStorage.getItem("fuel.v1")).diaryPanels.energy === 0, "closing it saves to the data in use");
  }

  console.log("two foods with one name become one (2026.12.02-aa)");
  {
    const old = { n: "Chicken breast", s: "4 oz (113 g)", g: 113, cal: 120, p: 26, c: 0, f: 1.5, kind: "food", img: "data:image/png;base64,AAAA" };
    const nu = { n: "Chicken breast", s: "4 oz (113 g)", g: 113, cal: 187, p: 35, c: 0, f: 4, kind: "food" };
    const w = boot({ "fuel.v1": JSON.stringify(state("Phone", { customFoods: [old, { n: "Rice", s: "1 cup (158 g)", g: 158, cal: 205, p: 4, c: 45, f: 0.4, kind: "food" }, nu] })) });
    await tick();
    const ev = x => w.eval(x);
    ok(ev("S.customFoods.filter(f=>f.n==='Chicken breast').length") === 1 && ev("S.customFoods.length") === 2, "one Chicken breast left, Rice untouched");
    ok(ev("findFood('Chicken breast').cal") === 187 && ev("myFoods().find(f=>f.n==='Chicken breast').cal") === 187, "every lookup gets the same (newest) numbers");
    ok(ev("findFood('Chicken breast').img") === old.img, "the older copy's photo carries over");
  }

  console.log("helper undo keeps weigh-ins logged since");
  {
    const w = boot({ "fuel.v1": JSON.stringify(state("Phone", { weights: [{ d: "2026-11-20", w: 171 }] })) });
    await tick();
    const ev = x => w.eval(x);
    ev("aiApplyFacts({weightLb: 168})");
    ok(ev("S.weights.some(x=>x.d===todayStr() && x.w===168)"), "the helper logs today's weigh-in");
    ev("S.weights.push({d: addDays(todayStr(), -1), w: 169}); save();");
    ev("aiUndo()");
    ok(!ev("S.weights.some(x=>x.d===todayStr())"), "undo takes today's weigh-in back off");
    ok(ev("S.weights.some(x=>x.d===addDays(todayStr(), -1) && x.w===169)") && ev("S.weights.some(x=>x.d==='2026-11-20')"), "weigh-ins logged meanwhile stay");
  }

  console.log("a past day shows the goals it was logged under (2026.12.02-ae)");
  {
    const meals = cal => ({ breakfast: [{ id: "a", n: "Oats", s: "1 cup", qty: 1, cal, p: 100, c: 200, f: 50 }], lunch: [], dinner: [], snacks: [], supplements: [] });
    const w = boot({ "fuel.v1": JSON.stringify(state("Phone", { zeroResetDone: 1, days: { "2026-01-05": { meals: { breakfast: [], lunch: [], dinner: [], snacks: [], supplements: [] }, waterOz: 0 } } })) });
    await tick();
    const ev = x => w.eval(x), $ = id => w.document.getElementById(id);
    ok(ev("S.days['2026-01-05']") === undefined, "an empty day saved by an older version is dropped at start");
    const y = ev("addDays(todayStr(), -1)");
    ev(`S.days[${JSON.stringify(y)}] = {meals:${JSON.stringify(meals(2000))}, goal:3000, maint:2700, mac:{p:180, c:350, f:90}}; save();`);
    ev("dayOffset = -1; renderDiary();");
    ok($("flagKcal").textContent === "1,000 kcal left", "kcal left is against that day's 3,000 goal, not today's: " + $("flagKcal").textContent);
    ok($("flagSur").textContent === "700 to surplus", "to surplus from that day's 2,700 maintenance: " + $("flagSur").textContent);
    ok(/180/.test($("valPg").textContent) && /350/.test($("valCg").textContent) && /90/.test($("valFg").textContent), "macro targets are that day's: " + $("valPg").textContent);
    ok(ev("statusInfo().tCal") === 3000 && ev("statusInfo().mCal") === 2700, "the zone uses the same goal");
    ev("dayOffset = 0; renderDiary();");
    ok($("flagKcal").textContent === ev("Math.round(goalTotal()).toLocaleString()") + " kcal left", "today is back on your current goal");
    const far = ev("addDays(todayStr(), -9)");
    ev("dayOffset = -9; renderDiary(); dayOffset = 0; renderDiary(); save();");
    ok(ev(`S.days[${JSON.stringify(far)}]`) === undefined, "browsing to an empty day doesn't add it to your data");
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
