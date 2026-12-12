/* Data reliability (2026.12.01-c).
   1. Grams per serving is required for food, filled in from an exact weight in the serving
      ("4 oz", "(40 g)"), never guessed from a cup; a serving/grams mismatch is flagged.
   2. Raw vs cooked: the form suggests the label state and a USDA cooking yield from the name;
      logging can take the other weight ("150 g cooked" of a raw-labelled food) and converts.
   3. Every logged entry is a snapshot: grams, raw/cooked, price, amount as typed. Editing the
      food afterwards doesn't change the day, and the diary shows the entry's own amount.
   4. Goal checks: macros vs calorie goal, protein g/kg for the goal, fat %, goal vs surplus,
      target weight vs direction.
   5. Per-100 g view and sorting on the Foods page; a data-check banner for foods that need a fix.
   6. Old data is upgraded once: foods get grams from their serving text, entries get grams.
   7. Analysis contributors group a food logged at several meals into one row. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 80));

function boot(seed) {
  const errors = [];
  const dom = new JSDOM(html, {
    url: "https://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) {
      w.addEventListener("error", e => errors.push(String(e.message)));
      w.localStorage.setItem("fuel.flags.v1", JSON.stringify({ zeroReset: 1, calcNet: 1 }));
      if (seed) w.localStorage.setItem("fuel.v1", JSON.stringify(seed));
    }
  });
  return { w: dom.window, errors };
}

(async () => {
  /* ---- 6. one-time upgrade of old data ---- */
  {
    const probe = boot(); await tick();
    const KEY = probe.w.eval("KEY");
    const ds = probe.w.eval("todayStr()");
    const old = JSON.parse(probe.w.eval("JSON.stringify(S)")); /* a real saved state, then old-style foods and entries */
    probe.w.close();
    old.customFoods = [{ n: "Oats", s: "1/2 cup dry (40 g)", cal: 150, p: 5, c: 27, f: 3, nutrs: [] }, { n: "Rolled oats", s: "1 cup", cal: 300, p: 10, c: 54, f: 5, nutrs: [] }, { n: "Milk", s: "1 cup", cal: 149, p: 8, c: 12, f: 8, nutrs: [] }];
    old.days = { [ds]: { meals: { breakfast: [{ id: "x1", n: "Oats", s: "1/2 cup dry (40 g)", qty: 2, cal: 300, p: 10, c: 54, f: 6, kind: "food" }], lunch: [], dinner: [], snacks: [], supplements: [] } } };
    if (KEY) {
      const errors = [];
      const dom = new JSDOM(html, { url: "https://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
        beforeParse(w) { w.addEventListener("error", e => errors.push(String(e.message))); w.localStorage.setItem("fuel.flags.v1", JSON.stringify({ zeroReset: 1, calcNet: 1 })); w.localStorage.setItem(KEY, JSON.stringify(old)); } });
      await tick();
      const ev = x => dom.window.eval(x);
      console.log("data upgrade");
      ok(ev(`findFood("Oats").g`) === 40, "a food gets grams per serving from its serving text (40 g)");
      ok(ev(`findFood("Rolled oats").g`) === undefined, "a dry cup with no weight is not guessed");
      ok(ev(`findFood("Milk").mlS`) === 236.6 && ev(`findFood("Milk").g`) === 243.7, "a named drink in cups becomes a liquid: 236.6 mL × 1.03 = 243.7 g");
      ok(ev(`S.days[todayStr()].meals.breakfast[0].g`) === 40, "an old entry gets the food's grams");
      ok(ev(`foodIssues(findFood("Rolled oats")).includes("needs grams per serving")`), "the dry cup food is flagged for a fix");
      ok(errors.length === 0, "no errors on upgrade (" + errors.join("; ") + ")");
      dom.window.close();
    } else ok(false, "found the storage key");
  }

  const { w, errors } = boot(); await tick();
  const d = w.document, ev = x => w.eval(x), $ = id => d.getElementById(id);
  const alerts = []; w.alert = m => alerts.push(String(m)); w.confirm = m => { alerts.push(String(m)); return true; };

  console.log("grams and yields");
  ok(ev(`massGrams("4 oz")`) === 113.4 && ev(`massGrams("1/2 cup dry (40 g)")`) === 40 && ev(`massGrams("1 cup")`) === null, "exact weights only: 4 oz = 113.4 g, (40 g) = 40, a cup = unknown");
  ok(ev(`cookYield("Chicken breast","4 oz").y`) === 0.75 && ev(`cookYield("Chicken breast","4 oz").state`) === "raw", "chicken breast: raw label, ~75% cooked yield");
  ok(ev(`cookYield("Jasmine rice","1 cup cooked (158 g)").state`) === "cooked" && ev(`cookYield("Jasmine rice","1/4 cup dry (45 g)").y`) === 3, "rice: the serving says cooked or dry; dry rice triples");
  ok(ev(`cookYield("Turkey breast deli","2 oz")`) === null && ev(`cookYield("Black beans","1/2 cup (130 g)")`) === null && ev(`cookYield("Black beans dried","1/4 cup (45 g)").y`) === 2.4, "deli meat and canned beans aren't cooked again; dried beans are");
  /* names that hold a meat or grain word but aren't that raw food (2026.12.12) */
  for (const n of ["Rice milk", "Rice vinegar", "Fried rice", "Rice Krispies", "Chicken broth", "Chicken salad", "Bacon bits", "Turkey bacon",
                   "Chicken stock", "Rice flour", "Brown rice syrup", "Hamburger bun", "Pork rinds", "Canadian bacon", "Rice pudding"])
    ok(ev(`cookYield(${JSON.stringify(n)},"1 serving")`) === null, n + ": no raw/cooked yield");
  ok(ev(`cookYield("Bacon","2 slices").y`) === 0.3 && ev(`cookYield("Thick cut bacon","1 slice").label`) === "Bacon", "plain bacon still cooks down to ~30%");
  ok(ev(`cookYield("Chicken thighs","4 oz").y`) === 0.72 && ev(`cookYield("Brown rice","1/4 cup dry (45 g)").y`) === 2.8 && ev(`cookYield("Wild rice","1/4 cup dry").y`) === 2.8, "chicken thighs, brown and wild rice still match");

  console.log("create form");
  $("newCustomBtn").click();
  $("cName").value = "Chicken breast"; $("cName").dispatchEvent(new w.Event("input"));
  $("cServ").value = "4 oz"; $("cServ").dispatchEvent(new w.Event("input"));
  ok($("cGrams").value === "113.4", "grams fill in from “4 oz”: " + $("cGrams").value);
  ok(d.querySelector("#cWtChips .chip.sel").dataset.wt === "raw" && $("cYld").value === "75", "Raw is suggested with 75 g cooked per 100 g raw");
  $("cServ").value = "1 cup"; $("cServ").dispatchEvent(new w.Event("input"));
  ok($("cGrams").value === "" && /cup of oats/.test($("cGHint").textContent), "a cup leaves grams blank and says why");
  $("cServ").value = "4 oz"; $("cServ").dispatchEvent(new w.Event("input"));
  $("cCal").value = "120"; $("fProt").value = "26"; $("fFat").value = "1.5";
  $("cGrams").value = ""; $("cGrams").dataset.dirty = "1";
  $("cSave").click();
  ok(alerts.some(a => /Enter grams per serving/.test(a)) && !ev(`findFood("Chicken breast")`), "saving without grams is refused");
  $("cGrams").value = "150"; $("cSave").click(); await tick(5); /* "Save anyway" is answered a microtask later (2026.12.04-k) */
  ok(alerts.some(a => /serving says 113.4 g but grams per serving is 150 g/.test(a)), "a serving/grams mismatch is flagged");
  let f = ev(`findFood("Chicken breast")`);
  ok(f && f.g === 150, "Save anyway keeps what you typed");
  ev(`editCustomFood("Chicken breast")`);
  ok($("cGrams").value === "150" && d.querySelector("#cWtChips .chip.sel").dataset.wt === "raw", "edit loads grams and raw");
  $("cGrams").value = "113.4"; $("cSave").click();
  f = ev(`findFood("Chicken breast")`);
  ok(f.g === 113.4 && f.wt === "raw" && f.yld === 0.75, "saved: 113.4 g, raw, yield 0.75");
  ev(`S.customFoods.push({n:"Jasmine rice", s:"1 cup cooked (158 g)", g:158, cal:205, p:4, c:45, f:0.4, nutrs:[], pr:4, ps:10},
     {n:"Bagel", s:"1 bagel", cal:270, p:10, c:53, f:1.5, nutrs:[]}); save();`);

  console.log("logging raw vs cooked");
  ev(`openSheet("dinner"); openDetail(findFood("Chicken breast"))`);
  const units = [...d.querySelectorAll("#dUnits .chip")].map(c => c.textContent);
  ok(units.includes("g cooked") && units.includes("oz cooked") && units.includes("g raw"), "units: " + units.join(", "));
  [...d.querySelectorAll("#dUnits .chip")].find(c => c.textContent === "g cooked").click();
  ev(`dQty = 150; updateDetail();`);
  ok($("dKcal").textContent === "212 kcal", "150 g cooked = 200 g raw = 212 kcal: " + $("dKcal").textContent);
  $("confirmAdd").click(); $("trayAdd").click();
  const e = ev(`S.days[todayStr()].meals.dinner.slice(-1)[0]`);
  ok(Math.round(e.cal) === 212, "the entry logs the same 212 kcal (" + Math.round(e.cal) + ")");
  ok(e.g === 113.4 && e.wt === "raw" && e.yld === 0.75 && e.eq.u === "gx" && e.eq.q === 150, "the entry is a snapshot: grams, raw, yield, amount as typed");
  ok(ev(`entryAmount(S.days[todayStr()].meals.dinner.slice(-1)[0])`) === "150 g cooked", "the diary reads “150 g cooked”");
  ok(/150 g cooked/.test($("meals").textContent), "and it's in the diary");

  console.log("snapshots survive edits");
  ev(`openSheet("lunch"); openDetail(findFood("Jasmine rice")); dQty = 2; updateDetail();`);
  $("confirmAdd").click(); $("trayAdd").click();
  const rice = () => ev(`S.days[todayStr()].meals.lunch.find(x=>x.n==="Jasmine rice")`);
  ok(rice().uc === 0.4 && Math.abs(ev(`entryCost(S.days[todayStr()].meals.lunch.find(x=>x.n==="Jasmine rice"))`) - 0.8) < 1e-9, "the entry keeps its price: 2 × $0.40");
  ev(`const r = S.customFoods.find(x=>x.n==="Jasmine rice"); r.cal = 999; r.pr = 40; r.s = "1/2 cup dry (45 g)"; r.g = 45; save(); renderDiary();`);
  ok(Math.round(rice().cal) === 410 && /2 cups cooked/.test(ev(`entryAmount(S.days[todayStr()].meals.lunch.find(x=>x.n==="Jasmine rice"))`)), "editing the food later doesn't change the logged day (410 kcal, 2 cups cooked)");
  ok(Math.abs(ev(`entryCost(S.days[todayStr()].meals.lunch.find(x=>x.n==="Jasmine rice"))`) - 0.8) < 1e-9, "or its cost");
  ev(`S.lastServ["Jasmine rice"] = {q:300, u:"g"};`);
  ok(!/300 g/.test(ev(`entryAmount(S.days[todayStr()].meals.lunch.find(x=>x.n==="Jasmine rice"))`)), "the diary amount ignores how you logged the food since");

  console.log("per 100 g and data check");
  ev(`showView("foods")`);
  d.querySelector('#foodSortChips .chip[data-s="p"]').click();
  d.querySelector('#foodSortChips .chip[data-per]').click();
  const rows = [...d.querySelectorAll("#foodResults .arow2")].map(r => r.dataset.n);
  ok(rows[0] === "Chicken breast" && rows[rows.length - 1] === "Bagel", "Protein ↓ per 100 g: chicken first, the food without grams last: " + rows.join(", "));
  ok(/per 100 g/.test(d.querySelector("#foodResults .arow2").textContent) && /Add grams per serving/.test(d.querySelector('#foodResults .arow2[data-n="Bagel"]').textContent), "rows show per-100 g numbers, or ask for grams");
  ok(/2 foods need a fix/.test($("foodsRestore").textContent), "the data check counts the food without grams and the rice edited to 999 kcal: " + $("foodsRestore").textContent.trim().slice(0, 60));
  $("foodsFixBtn").click();
  ok([...d.querySelectorAll("#foodResults .arow2")].map(r => r.dataset.n).sort().join() === "Bagel,Jasmine rice" && /needs grams per serving/.test($("foodResults").textContent) && /calories don't match the macros/.test($("foodResults").textContent), "Show lists just those foods and what's wrong with each");
  $("foodsFixBtn").click();
  d.querySelector('#foodSortChips .chip[data-per]').click();

  console.log("goal checks");
  ok(ev(`goalChecks().length`) === 0, "no goal, nothing to check");
  ev(`S.goals.maintenance = 2600; S.goals.surplus = 500; S.goals.mode = "bulk"; S.goals.protein = 110; S.goals.carbs = 450; S.goals.fat = 95; S.goals.profile.weightLb = 170; S.goals.weight = 160; save();`);
  const cs = ev(`goalChecks().map(x=>x.t).join(" | ")`);
  ok(/Protein is 1\.4 g\/kg/.test(cs) && /at least 1\.6 g\/kg/.test(cs), "low protein for a bulk is flagged");
  ok(/below your weight now/.test(cs), "a target weight below today's weight on a bulk is flagged");
  ok(!/add up to/.test(cs), "macros that add up to the goal aren't flagged (3,095 vs 3,100)");
  ev(`S.goals.fat = 40;`);
  ok(/add up to/.test(ev(`goalChecks().map(x=>x.t).join(" | ")`)) && /Fat is 12%/.test(ev(`goalChecks().map(x=>x.t).join(" | ")`)), "macros that don't add up, and fat under 20%, are flagged");
  ev(`S.goals.surplus = 0;`);
  ok(/no calorie surplus/.test(ev(`goalChecks().map(x=>x.t).join(" | ")`)), "a bulk with no surplus is flagged");
  ev(`updateMacroSplit()`);
  ok($("goalWarn").children.length >= 2, "the Goals page shows them");

  console.log("analysis contributors");
  ev(`const T = todayStr(); S.days[T].meals.snacks.push(buildEntry(findFood("Bagel"), 1)); S.days[T].meals.breakfast.push(buildEntry(findFood("Bagel"), 1)); save(); showView("analysis"); renderAnalysis();`);
  const tops = [...d.querySelectorAll("#aTop .ana-top")].map(r => r.textContent);
  ok(tops.filter(t => /Bagel/.test(t)).length === 1 && tops.some(t => /Bagel.*2 meals.*540/.test(t)), "one Bagel row for two meals, 540 kcal: " + tops.find(t => /Bagel/.test(t)));

  console.log("a blank nutrient amount (2026.12.04-d)");
  ev(`S.days[todayStr()].meals.snacks.push({id:"nb1", n:"Odd bar", s:"1 bar", qty:1, cal:"200", p:10, c:20, f:8,
      nutrs:[{n:"Dietary Fiber", u:"g"}, {n:"Fiber", amt:3, u:"g"}, {n:"Sodium", u:"mg"}, {n:"Caffeine", amt:null, u:"mg"}]});
    save(); showView("diary"); renderDiary();`);
  const fib = ev(`fiberTotal(todayStr())`);
  ok(Number.isFinite(fib) && !/NaN/.test($("valFiv").textContent), "a blank fiber row counts as 0, the Fiber tile stays a number: " + $("valFiv").textContent);
  const mm = ev(`mealMacros(todayStr()).snacks`);
  ok(mm && typeof mm.cal === "number" && Number.isFinite(mm.cal) && Number.isFinite(mm.sodium), "per-meal sums stay numbers even when an entry stores calories as text: " + JSON.stringify(mm && {cal: mm.cal, sodium: mm.sodium}));
  ev(`showView("analysis"); renderAnalysis();`);
  ok(!/NaN/.test($("nutrTable").textContent), "the nutrient table shows no NaN");

  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
