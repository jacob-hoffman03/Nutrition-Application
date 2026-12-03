/* Combos: foods made of your foods (2026.12.02-aa) and past-day maintenance for water and gain-or-lose.
   Boots the real app in jsdom and drives the food form the way a tap would. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();

let pass = 0, fail = 0;
const ok = (c, n) => { if (c) pass++; else { fail++; console.log("  ✗ FAIL: " + n); } };
const tick = (ms = 150) => new Promise(r => setTimeout(r, ms));
const near = (a, b, t = 0.6) => Math.abs(a - b) <= t;

const PROF = { sex: "male", age: 30, heightIn: 70, weightLb: 170, bodyFat: 0, waistIn: 0, activityKey: "moderate", units: "imp" };
const FOODS = [
  { n: "Bacon", s: "1 slice (8 g)", g: 8, cal: 43, p: 3, c: 0.1, f: 3.3, kind: "food", nutrs: [{ n: "Sodium", amt: 137, u: "mg" }], pr: 6, ps: 12, createdAt: 1 },
  { n: "Egg", s: "1 large (50 g)", g: 50, cal: 72, p: 6.3, c: 0.4, f: 4.8, kind: "food", nutrs: [{ n: "Sodium", amt: 71, u: "mg" }], createdAt: 2 },
  { n: "Cheese", s: "1 slice (21 g)", g: 21, cal: 80, p: 5, c: 1, f: 6, kind: "food", nutrs: [{ n: "Calcium", amt: 150, u: "mg" }], createdAt: 3 },
  { n: "Bagel", s: "1 bagel (105 g)", g: 105, cal: 270, p: 10, c: 53, f: 1.5, kind: "food", nutrs: [{ n: "Sodium", amt: 450, u: "mg" }, { n: "Dietary Fiber", amt: 2, u: "g" }], createdAt: 4 }
];
const state = extra => Object.assign({ zeroResetDone: 1,
  days: {}, customFoods: JSON.parse(JSON.stringify(FOODS)), favorites: [], weights: [], pmWeights: [],
  goals: { maintenance: 2500, surplus: 250, protein: 150, carbs: 300, fat: 80, mode: "bulk", profile: { ...PROF }, nutrTargets: {}, adaptiveHist: [] },
  profile: { name: "T", img: "" }, streaks: {}
}, extra || {});

function boot(st) {
  const dom = new JSDOM(html, { url: "https://x.test/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) { w.fetch = () => new Promise(() => {}); w.localStorage.setItem("fuel.v1", JSON.stringify(st)); } });
  const w = dom.window;
  w.alerts = []; w.alert = m => w.alerts.push(String(m)); w.confirm = () => true;
  return w;
}

async function main() {
  const w = boot(state());
  await tick();
  const d = w.document, $ = id => d.getElementById(id), ev = x => w.eval(x);
  const pickFood = n => { const b = [...d.querySelectorAll("#cIngResults [data-ifood]")].find(x => x.dataset.ifood === n); if (b) b.click(); return !!b; };

  console.log("building a bacon, egg and cheese bagel from your foods");
  $("newCustomBtn").click();
  d.querySelector('#cKindChips [data-kind="combo"]').click();
  ok(d.querySelector('#cKindChips [data-kind="combo"]').textContent === "Combo" && d.querySelector("#csheet h2").textContent === "Create Combo", "the type is called Combo, and so is the form");
  ok($("csheet").classList.contains("combo") && $("cComboSec").style.display === "" && $("cFoodNutrSec").style.display === "none", "Combo shows ingredients and hides the label fields");
  ok($("cServ").value === "1 serving", "the serving starts as 1 serving");
  $("cIngAdd").click();
  ok(!$("cIngPick").hidden, "+ Add ingredient opens the picker");
  ok(pickFood("Bacon") && pickFood("Egg") && pickFood("Cheese") && pickFood("Bagel"), "your foods are listed to pick from");
  for (let i = 0; i < 4; i++) pickFood("Bacon"); /* tapping again adds another serving */
  $("cIngPickX").click();
  ok($("cIngPick").hidden && d.querySelectorAll("#cIngList .cing").length === 4, "four ingredients, bacon once");
  ok(ev("cIng.find(x=>x.n==='Bacon').q") === 5, "five taps = 5 slices of bacon");
  ok(/5 slices · 40 g · 215 kcal/.test(d.querySelector('#cIngList .cing[data-i="0"] [data-ih]').textContent), "the row reads 5 slices · 40 g · 215 kcal: " + d.querySelector('#cIngList .cing[data-i="0"] [data-ih]').textContent);
  const want = 43 * 5 + 72 + 80 + 270;
  ok(new RegExp("^" + want).test($("cIngTot").textContent.replace(/\s/g, "")), "the totals add up live: " + want + " kcal");
  $("cName").value = "BEC bagel"; $("cServ").value = "1 sandwich"; $("cServ").dataset.dirty = "1";
  $("cSave").click();
  const bec = ev("JSON.stringify(S.customFoods.find(f=>f.n==='BEC bagel'))");
  const B = bec ? JSON.parse(bec) : {};
  ok(B.cal === want && near(B.p, 3 * 5 + 6.3 + 5 + 10) && near(B.f, 3.3 * 5 + 4.8 + 6 + 1.5) && near(B.c, 0.5 + 0.4 + 1 + 53), "saved with the ingredients added up: " + B.cal + " kcal");
  ok(B.g === 8 * 5 + 50 + 21 + 105, "its weight is the ingredients' grams: " + B.g + " g");
  const na = (B.nutrs || []).find(x => x.n === "Sodium"), ca = (B.nutrs || []).find(x => x.n === "Calcium"), fib = (B.nutrs || []).find(x => x.n === "Dietary Fiber");
  ok(na && near(na.amt, 137 * 5 + 71 + 450, 0.01) && ca && ca.amt === 150 && fib && fib.amt === 2, "every nutrient adds up, not just calories (sodium " + (na && na.amt) + " mg)");
  ok(B.groc === false && B.mk === 1 && B.s === "1 sandwich", "kept off the grocery list (its ingredients are the groceries)");
  ok(near(ev("foodUnitCost(S.customFoods.find(f=>f.n==='BEC bagel'))"), 2.5, 0.01) && B.prAuto === true, "cost comes from the ingredients: 5 slices of a $6 / 12 pack = $2.50");
  ok(!("loc" in B), "no location of its own");
  ok(!$("csheet").classList.contains("open"), "the form closes on save");

  console.log("logging it is one entry that remembers what went in");
  ev(`(function(){ const e = snapEntry(findFood("BEC bagel"), 1); day().meals.breakfast.push(e); save(); renderDiary(); })()`);
  const E = JSON.parse(ev("JSON.stringify(day().meals.breakfast[0])"));
  ok(E.cal === want && E.n === "BEC bagel", "one entry, the whole sandwich's calories");
  ok(E.ing && E.ing.length === 4 && E.ing[0].n === "Bacon" && E.ing[0].a === "5 slices", "the entry keeps its ingredients: " + JSON.stringify(E.ing && E.ing[0]));
  const row = [...d.querySelectorAll("#meals .logrow")].find(r => /BEC bagel/.test(r.textContent));
  const tags = row ? [...row.querySelectorAll(".ingtag")].map(t => t.textContent) : [];
  ok(tags.join("|") === "Bacon|Egg|Cheese|Bagel" && row.classList.contains("hasing"), "the diary row shows its ingredients as small tags under the name: " + tags.join(", "));
  row.click();
  ok($("infoSheet").classList.contains("open") && $("infoTitle").textContent === "BEC bagel", "tapping the logged food opens what's in it");
  const irows = [...d.querySelectorAll("#infoBody .ingsheet-row")].map(r => r.textContent);
  ok(irows.length === 4 && /Bacon5 slices215 kcal/.test(irows[0]) && /Bagel1 bagel270 kcal/.test(irows[3]), "each ingredient with its amount and calories: " + irows[0]);
  ok(!!d.querySelector('#infoBody [data-ingedit="BEC bagel"]'), "with a button to edit the food");
  $("infoSheet").classList.remove("open");
  ev(`openSheet("lunch"); openDetail(findFood("BEC bagel"))`);
  const dt = () => [...d.querySelectorAll("#dIngs .ingtag")].map(t => t.textContent);
  ok($("dIngs").style.display === "" && dt()[0] === "Bacon 5 slices" && dt().length === 4, "logging it shows the ingredients under the name: " + dt().join(", "));
  $("dPlus").click();
  ok(dt()[0] === "Bacon 10 slices", "and they follow the amount: 2 servings = " + dt()[0]);
  ev(`openDetail(findFood("Egg"))`);
  ok($("dIngs").style.display === "none", "a plain food shows no ingredient tags");
  ev(`document.querySelectorAll(".sheet.open").forEach(s=>s.classList.remove("open"))`);
  ev(`(function(){ const e = snapEntry(findFood("BEC bagel"), 2); ok2 = e.ing[0].a; })()`);
  ok(ev("ok2") === "10 slices", "two sandwiches = 10 slices of bacon");
  ok(/combo of 4 foods/.test(ev(`foodRowSub(findFood("BEC bagel"))`)), "the Foods page says it's a combo of 4 foods");

  console.log("change an ingredient: the food follows, the log doesn't");
  ev(`editCustomFood("Bacon")`);
  $("cCal").value = "50";
  $("cSave").click();
  ok(ev(`findFood("BEC bagel").cal`) === 50 * 5 + 72 + 80 + 270, "BEC bagel picks up the new bacon: " + ev(`findFood("BEC bagel").cal`));
  ok(near(ev(`foodUnitCost(findFood("BEC bagel"))`), 2.5, 0.01), "its price still follows the bacon's");
  ev(`editCustomFood("Bacon")`); $("cPrice").value = "12"; $("cSave").click();
  ok(near(ev(`foodUnitCost(findFood("BEC bagel"))`), 5, 0.01), "a dearer pack of bacon ($12) makes the sandwich $5.00 on its own");
  ok(ev("day().meals.breakfast[0].cal") === want, "yesterday's... the logged entry keeps what it was logged with");
  ev(`editCustomFood("Bacon")`);
  $("cName").value = "Thick bacon";
  $("cSave").click();
  ok(ev(`findFood("BEC bagel").ing[0].n`) === "Thick bacon", "a renamed ingredient is renamed inside the food too");

  console.log("editing the food opens its ingredients");
  ev(`editCustomFood("BEC bagel")`);
  ok($("csheet").classList.contains("combo") && d.querySelectorAll("#cIngList .cing").length === 4 && $("cMk").value === "1", "opens as a Combo with its four ingredients");
  ok(w.getComputedStyle($("cMore")).display === "none", "no price, store or grocery section: those belong to the single foods");
  $("cIngAdd").click();
  ok(![...d.querySelectorAll("#cIngResults [data-ifood]")].some(b => b.dataset.ifood === "BEC bagel"), "a food can't be picked as its own ingredient");
  $("cIngPickX").click();
  $("cMk").value = "2"; $("cMk").dispatchEvent(new w.Event("input"));
  ok(/1 of 2/.test($("cIngTotHd").textContent), "Makes 2 shows per serving (1 of 2)");
  $("cSave").click();
  ok(ev(`findFood("BEC bagel").cal`) === Math.round((50 * 5 + 72 + 80 + 270) / 2 * 10) / 10, "Makes 2 halves every number per serving");

  console.log("a whole logged meal becomes the ingredients in one tap");
  ev(`(function(){ const dd = day(); dd.meals.lunch = [snapEntry(findFood("Egg"), 2), snapEntry(findFood("Bagel"), 1)]; save(); })()`);
  $("newCustomBtn").click();
  d.querySelector('#cKindChips [data-kind="combo"]').click();
  $("cIngAdd").click();
  const lunchBtn = d.querySelector('#cIngMeals [data-imeal="lunch"]');
  ok(!!lunchBtn && /Egg, Bagel/.test(lunchBtn.textContent), "today's lunch is offered with what's in it");
  lunchBtn.click();
  ok(ev("cIng.length") === 2 && ev("cIng[0].n") === "Egg" && ev("cIng[0].q") === 2, "both foods added at the amounts logged (2 eggs)");
  ok(near(ev("comboCalc(cIng, 1).cal"), 72 * 2 + 270), "and they add up");

  console.log("a new ingredient made on the spot comes back into the food");
  $("cName").value = "Egg bagel";
  $("cIngAdd").click();
  $("cIngSearch").value = "Hot sauce"; $("cIngSearch").dispatchEvent(new w.Event("input"));
  $("cIngNew").click();
  ok(!$("csheet").classList.contains("combo") && $("cName").value === "Hot sauce" && /New ingredient/.test(d.querySelector("#csheet h2").textContent), "a plain food form opens, named from your search");
  $("cServ").value = "1 tsp (5 g)"; $("cServ").dataset.dirty = "1"; $("cGrams").value = "5"; $("cGrams").dataset.dirty = "1"; $("cCal").value = "0";
  $("cSave").click();
  ok(ev(`!!findFood("Hot sauce")`), "the new food is saved to your foods");
  ok($("csheet").classList.contains("open") && $("csheet").classList.contains("combo") && $("cName").value === "Egg bagel", "you're back on the food you were building");
  ok(ev("cIng.length") === 3 && ev("cIng[2].n") === "Hot sauce", "with the new food added");
  $("cIngAdd").click();
  $("cIngSearch").value = "Mayo"; $("cIngSearch").dispatchEvent(new w.Event("input"));
  $("cIngNew").click();
  $("cX").click();
  ok($("csheet").classList.contains("open") && $("cName").value === "Egg bagel" && ev("cIng.length") === 3, "closing a new ingredient goes back to the food, nothing lost");
  $("cX").click();
  ok(!$("csheet").classList.contains("open"), "closing again closes the form");

  console.log("deleting an ingredient keeps the food working");
  const before = ev(`findFood("BEC bagel").cal`);
  ev(`delCustomFood("Cheese")`);
  ev(`editCustomFood("BEC bagel")`); $("cSave").click();
  ok(ev(`findFood("BEC bagel").cal`) === before, "BEC bagel still adds up with cheese's saved numbers");

  console.log("checks on save");
  $("newCustomBtn").click();
  d.querySelector('#cKindChips [data-kind="combo"]').click();
  $("cName").value = "Empty"; w.alerts.length = 0; $("cSave").click();
  ok(/at least one ingredient/i.test(w.alerts.join(" ")) && !ev(`!!findFood("Empty")`), "needs at least one ingredient");
  $("cX").click();

  console.log("a past day keeps the maintenance it was logged under");
  {
    const w2 = boot(state());
    await tick();
    const e2 = x => w2.eval(x);
    e2(`(function(){ const y = addDays(todayStr(), -1); S.days[y] = emptyDay(); S.days[y].meals.breakfast.push(snapEntry(findFood("Bagel"), 1)); save(); })()`);
    const m0 = e2("S.goals.maintenance");
    ok(m0 > 0 && e2(`S.days[addDays(todayStr(), -1)].maint`) === Math.round(m0), "yesterday is stamped with its maintenance (" + m0 + ")");
    e2(`S.goals.maintenance = 3200; S.goals.profile.activityKey = "very"; save();`);
    ok(e2(`waterCalc(addDays(todayStr(), -1)).tdee`) === Math.round(m0) && e2(`waterCalc(todayStr()).tdee`) === 3200, "yesterday's water target uses the old maintenance, today's the new 3,200");
    ok(e2(`waterCalc(addDays(todayStr(), -1)).target`) < e2(`waterCalc(todayStr()).target`), "so changing your goal doesn't move yesterday's water target");
    ok(e2(`weightOutlook(addDays(todayStr(), -1)).maint`) === Math.round(m0) && e2(`weightOutlook(todayStr()).maint`) === 3200, "gain or lose reads the same maintenance per day");
    const yGoal = e2(`S.days[addDays(todayStr(), -1)].goal`);
    ok(e2(`weightOutlook(addDays(todayStr(), -1)).plan`) === Math.max(0, yGoal - Math.round(m0)), "and the plan that day (its goal − its maintenance)");
  }

  console.log("a logged combo uses up its foods in Groceries (2026.12.02-ae)");
  {
    /* BEC bagel now makes 2: one logged serving is half the recipe (2.5 slices) */
    const before = n => { const s = ev(`grocLogStats(14)[${JSON.stringify(n)}]`); return s ? s.serv : 0; };
    const b0 = before("Thick bacon"), g0 = before("Bagel");
    ev(`(function(){ const t = todayStr(); S.days[t] = S.days[t] || emptyDay(); S.days[t].meals.lunch.push(snapEntry(findFood("BEC bagel"), 4)); save(); })()`);
    const last = 'S.days[todayStr()].meals.lunch.slice(-1)[0]';
    ok(ev(`${last}.ing.find(x=>x.n==="Thick bacon").v`) === 10, "four servings of a recipe that makes 2 record 10 slices of bacon");
    ok(near(before("Thick bacon") - b0, 10, 0.01) && near(before("Bagel") - g0, 2, 0.01), "Groceries counts 10 more bacon and 2 more bagels");
    ev(`${last}.ing.forEach(x=>delete x.v); save();`);
    ok(near(before("Thick bacon") - b0, 10, 0.01), "a combo logged before -ae is worked out from its recipe");
    ok(ev(`grocSuggestions().some(x=>x.n==="Thick bacon")`), "so bacon shows up in what's running low");
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
