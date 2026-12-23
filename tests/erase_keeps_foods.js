/* Erase data starts over but keeps the foods you added (2026.12.23-a): foods, combos, supplements and
   drinks, with photos, stars and usual amounts. Everything else goes, the next launch leaves the foods
   alone, and a phone that can't store the change loses nothing. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();

let pass = 0, fail = 0;
const ok = (c, name) => { if (c) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 150));
const errors = [];

async function boot(store) {
  const asked = [], told = [];
  const w = new JSDOM(html, { url: "https://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) {
      w.addEventListener("error", e => errors.push(String(e.message)));
      for (const k in store) w.localStorage.setItem(k, store[k]);
      w.confirm = m => { asked.push(m); return true; };
      w.alert = m => { told.push(m); };
    } }).window;
  await tick();
  return { w, ev: x => w.eval(x), $: id => w.document.getElementById(id), asked, told };
}
const dump = w => { const o = {}; for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); o[k] = w.localStorage.getItem(k); } return o; };

const IMG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
/* "G&G Eggs" is one of the names the old one-time fresh start deletes foods by */
const eggs = { n: "G&G Eggs", s: "1 large (50 g)", cal: 70, p: 6, c: 0, f: 5, g: 50, kind: "food", nutrs: [], img: IMG, pr: 4, ps: 12, loc: "Target", groc: true, createdAt: 1000 };
const FOODS = [eggs,
  { n: "Bagel", s: "1 bagel (95 g)", cal: 260, p: 10, c: 52, f: 1, g: 95, kind: "food", nutrs: [], createdAt: 2000 },
  { n: "Egg bagel", s: "1 sandwich", cal: 330, p: 16, c: 52, f: 6, g: 145, kind: "food", nutrs: [], mk: 1, createdAt: 3000,
    ing: [{ n: "G&G Eggs", q: 1, u: "serv", snap: { cal: 70, p: 6, c: 0, f: 5, g: 50 } }, { n: "Bagel", q: 1, u: "serv", snap: { cal: 260, p: 10, c: 52, f: 1, g: 95 } }] },
  { n: "Creatine", s: "5 g", cal: 0, p: 0, c: 0, f: 0, g: 5, kind: "supp", unit: "g", when: "morning", nutrs: [{ n: "Creatine", amt: 5, u: "g" }], createdAt: 4000 },
  { n: "Cold brew", s: "12 fl oz", cal: 5, p: 0, c: 0, f: 0, g: 355, mlS: 355, dens: 1, kind: "drink", dt: "coffee", caf: 200, nutrs: [], createdAt: 5000 }];
const day = { meals: { breakfast: [{ n: "G&G Eggs", qty: 2, cal: 140, p: 12, c: 0, f: 10, g: 100, t: Date.now() }], lunch: [], dinner: [], snacks: [], supplements: [], drinks: [] }, waterOz: 20 };
const store = () => ({
  "fuel.v1": JSON.stringify({ zeroResetDone: 1, goals: { maintenance: 2500, surplus: 250, protein: 160, weight: 180, profile: { units: "met", sex: "m", age: 30, heightIn: 70, weightLb: 170, activityKey: "moderate" } },
    days: { "2026-12-01": day }, customFoods: FOODS, favorites: ["Bagel", "Gone food"], weights: [{ d: "2026-12-01", w: 170 }], pmWeights: [],
    lastServ: { "Bagel": { q: 2, u: "serv" }, "Gone food": { q: 9, u: "serv" } }, groceries: [{ n: "Bagel", qty: 1 }], exercises: [{ n: "My press", k: "s" }],
    profile: { name: "Someone", img: "", theme: "#123456", photos: [{ d: "2026-12-01", img: IMG }] }, medalCase: { "first-log": { d: "2026-12-01", n: 1, ld: "2026-12-01" } }, waterV2: 1 }),
  "fuel.flags.v1": JSON.stringify({ zeroReset: 1, testPurge: 1, ggAbbr: 1, crabFix: 1, mealSplit1: 1, foodFresh1: 1, snap1: 1, liq1: 1, imgDedup: 1 }),
  "fuel.quit.nicotine.v1": JSON.stringify({ start: "2026-12-01T00:00:00Z" }), "fuel.snap.2026-12-01": "{}", "fuel.look": "dark", "other.app": "x" });
const foodsOf = ev => ev(`JSON.stringify(S.customFoods)`);

(async () => {
  console.log("erase keeps the foods, and only the foods");
  const a = await boot(store()), before = foodsOf(a.ev);
  ok(JSON.parse(before).length === 5, "five saved foods to start with");
  a.$("wipeBtn").click(); await tick(250);
  ok(foodsOf(a.ev) === before, "food, combo, supplement and drink are all still there, unchanged (photo, price, store, ingredients)");
  ok(a.ev(`JSON.stringify([S.favorites, S.lastServ])`) === JSON.stringify([["Bagel"], { Bagel: { q: 2, u: "serv" } }]), "with their stars and usual amounts, and none for foods that no longer exist");
  ok(a.ev(`Object.values(S.days).every(d=>!dayHasData(d)) && !S.weights.length && !(S.groceries||[]).length && !(S.exercises||[]).length && !S.profile.photos.length`), "the diary, weigh-ins, grocery list, exercises and progress photos are gone");
  ok(a.ev(`goalTotal()`) === 0 && a.ev(`S.goals.profile.units`) === "imp" && a.ev(`S.profile.name`) !== "Someone" && !a.ev(`medalEarned("first-log")`), "goals, stats, name and earned medals start over");
  const left = dump(a.w);
  ok(!left["fuel.quit.nicotine.v1"] && !left["fuel.snap.2026-12-01"] && !left["fuel.look"], "so do the quit streak, old snapshots and the look");
  ok(left["other.app"] === "x", "keys that aren't Fuel's are left alone");
  ok(/combos, supplements and drinks stay \(5 in all\)/.test(a.asked[0] || ""), "the question says what stays: " + a.asked[0]);
  a.ev(`showView("foods")`); await tick(50);
  ok(["G&G Eggs", "Bagel", "Egg bagel", "Creatine", "Cold brew"].every(n => a.$("view-foods").textContent.includes(n)), "the Foods page lists all five");

  console.log("the next launch, straight after erasing");
  const b = await boot(left);
  ok(foodsOf(b.ev) === before, "every food survives a relaunch (no one-time migration runs over them)");
  ok(b.ev(`!S.weights.length && goalTotal()===0`), "and nothing old comes back");

  console.log("storage refuses the change");
  const c = await boot(store()), had = dump(c.w), P = Object.getPrototypeOf(c.w.localStorage), real = P.setItem;
  P.setItem = function (k, v) { if (k === "fuel.v1") throw new c.w.DOMException("full", "QuotaExceededError"); return real.call(this, k, v); };
  c.$("wipeBtn").click(); await tick(100);
  P.setItem = real;
  const now = dump(c.w);
  ok(["fuel.v1", "fuel.quit.nicotine.v1", "fuel.snap.2026-12-01"].every(k => now[k] === had[k]) && c.ev(`S.weights.length`) === 1, "nothing is deleted");
  ok(c.told.some(t => /Nothing was deleted/.test(t)), "and it says so");

  ok(errors.length === 0, "no errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
