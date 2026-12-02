/* Log food: the food's own measure (2026.12.01-m).
   A "⅔ cup (63 g)" granola gets a "cup" unit next to serving / g / oz, quick amounts
   (¼ ⅓ ½ ⅔ ¾ 1 1½ 2), and an "= …" line in the other measure. ½ cup = 0.75 servings = 210 kcal,
   and the diary reads "½ cup". Plus the compact diary: fiber in the macro row, dots inline. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 80));
const near = (a, b, e) => Math.abs(a - b) <= (e == null ? 0.001 : e);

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
  ev(`S.customFoods = [
    {n:"G&G Granola Almond French Vanilla", s:"2/3 cup (63 g)", g:63, cal:280, p:5, c:43, f:9, nutrs:[], kind:"food"},
    {n:"G&G Almond Butter Creamy", s:"2 tbsp (32 g)", g:32, cal:190, p:7, c:7, f:17, nutrs:[], kind:"food"},
    {n:"Banana", s:"1 medium (118 g)", g:118, cal:105, p:1.3, c:27, f:0.4, nutrs:[], kind:"food"},
    {n:"Shake", s:"1 serving", cal:200, p:30, c:10, f:3, nutrs:[], kind:"food"}
  ]; S.days = {}; S.lastServ = {}; save();`);
  const units = () => [...d.querySelectorAll("#dUnits .chip")].map(c => c.textContent);
  const unitChip = l => [...d.querySelectorAll("#dUnits .chip")].find(c => c.textContent === l);
  const frac = v => d.querySelector(`#dFracs .chip[data-fq="${v}"]`);

  console.log("which foods get their own measure");
  ok(ev(`JSON.stringify(foodHH(findFood("G&G Granola Almond French Vanilla")))`) === JSON.stringify({q: 2/3, unit: "cup"}), "⅔ cup granola → cup");
  ok(ev(`foodHH(findFood("G&G Almond Butter Creamy")).unit`) === "tbsp", "2 tbsp almond butter → tbsp");
  ok(ev(`foodHH(findFood("Banana"))`) === null && ev(`foodHH(findFood("Shake"))`) === null, "1 medium banana and 1 serving don't need one");

  console.log("½ cup of granola");
  ev(`openSheet("breakfast"); openDetail(findFood("G&G Granola Almond French Vanilla"));`);
  ok(JSON.stringify(units()) === JSON.stringify(["serving", "cup", "g", "oz"]), "units: " + units().join(", "));
  ok($("dEquiv").textContent === "= ⅔ cup", "1 serving shows “= ⅔ cup”");
  unitChip("cup").click();
  ok(near(ev(`dQty`), 0.667) && $("dUnit").textContent === "cup", "switching to cup shows 0.67 cup");
  frac("0.5").click();
  ok(near(ev(`dServings()`), 0.75) && $("dKcal").textContent === "210 kcal", "½ cup = 0.75 servings = 210 kcal");
  ok($("dEquiv").textContent === "= 0.75 servings", "and says so: " + $("dEquiv").textContent);
  $("confirmAdd").click(); $("trayAdd").click();
  const e = ev(`S.days[todayStr()].meals.breakfast[0]`);
  ok(near(e.qty, 0.75) && Math.round(e.cal) === 210 && e.eq.u === "hh" && e.eq.q === 0.5, "logged 0.75 servings, 210 kcal");
  ok(ev(`entryAmount(S.days[todayStr()].meals.breakfast[0])`) === "½ cup" && /½ cup/.test($("meals").textContent), "the diary reads “½ cup”");
  ev(`openSheet("breakfast"); openDetail(findFood("G&G Granola Almond French Vanilla"));`);
  ok(ev(`dUnit`) === "hh" && ev(`dQty`) === 0.5, "next time it opens at ½ cup");
  frac("0.6666666667").click();
  ok($("dKcal").textContent === "280 kcal", "⅔ cup = exactly 1 serving = 280 kcal");

  console.log("tablespoons and quick amounts");
  ev(`openDetail(findFood("G&G Almond Butter Creamy"))`);
  unitChip("tbsp").click(); ev(`dQty = 1; updateDetail();`);
  ok($("dKcal").textContent === "95 kcal", "1 tbsp of a 2 tbsp serving = 95 kcal");
  unitChip("serving").click(); frac("1.5").click();
  ok($("dKcal").textContent === "285 kcal" && $("dEquiv").textContent === "= 3 tbsp", "1½ servings = 285 kcal = 3 tbsp: " + $("dEquiv").textContent);
  unitChip("g").click();
  ok($("dFracs").style.display === "none", "quick amounts hide for grams");
  ev(`openDetail(findFood("Shake"))`);
  ok(JSON.stringify(units()) === JSON.stringify(["serving"]) && $("dFracs").style.display !== "none", "a plain serving still gets the quick amounts");
  frac("0.5").click();
  ok($("dKcal").textContent === "100 kcal", "½ serving = 100 kcal");
  ev(`closeSheet()`);

  console.log("compact diary");
  ev(`renderDiary()`);
  ok(d.querySelectorAll(".macro4 .mcard").length === 4 && /Fiber/.test(d.querySelector(".macro4").textContent) && !d.querySelector(".fiberbar"), "fiber is the fourth tile in one row");
  ok(!!d.querySelector(".logrow .nmline .fbadges"), "a food's dots sit on its amount line");

  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
