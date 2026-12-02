/* Liquid foods (2026.12.01-d).
   1. A drink is measured by its label's volume (mL or US fl oz). Its grams are volume × density,
      so per-100 g, the Bulk score and the day plan all keep working.
   2. The food form: Weight / Liquid switch, mL or fl oz input, density with presets. A named drink
      in cups starts as a liquid (1 cup of milk = 236.6 mL × 1.03 g/mL).
   3. Logging: mL and fl oz units appear only for liquids; the entry keeps its mL snapshot and reads
      back as "240 mL" even if the food is edited later.
   4. Edit loads the liquid state back. Solid foods never show mL. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 80));

(async () => {
  const errors = [];
  const dom = new JSDOM(html, {
    url: "https://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) {
      w.addEventListener("error", e => errors.push(String(e.message)));
      w.localStorage.setItem("fuel.flags.v1", JSON.stringify({ zeroReset: 1, calcNet: 1 }));
    }
  });
  const w = dom.window, d = w.document;
  await tick();
  const ev = x => w.eval(x), $ = id => d.getElementById(id);
  const alerts = []; w.alert = m => alerts.push(String(m)); w.confirm = () => true;
  const close = (a, b, eps) => Math.abs(a - b) <= (eps || 0.05);

  console.log("volume and density");
  ok(ev(`liquidDensity("Whole milk").d`) === 1.03 && ev(`liquidDensity("Olive oil").d`) === 0.91, "milk 1.03 and olive oil 0.91 g/mL (FSANZ specific gravities)");
  ok(ev(`liquidDensity("Chicken breast")`) === null, "solid foods have no liquid density");
  ok(ev(`massVolume("1 cup (240 mL)")`) === 240 && ev(`massVolume("8 fl oz")`) === 236.6 && ev(`massVolume("250 mL")`) === 250, "volumes read from 240 mL, 8 fl oz, 250 mL");
  ok(ev(`massVolume("1 cup oats")`) === 236.6, "(a cup is a volume; the form only treats it as a liquid for drinks)");
  ok(ev(`massVolume("1 bagel")`) === null, "a bagel has no volume");

  console.log("create a liquid");
  $("newCustomBtn").click();
  $("cName").value = "Whole milk"; $("cName").dispatchEvent(new w.Event("input"));
  $("cServ").value = "1 cup"; $("cServ").dispatchEvent(new w.Event("input"));
  ok($("cLiqSec").style.display !== "none" && $("cMl").value === "236.6", "a named drink in cups opens the liquid section with 236.6 mL");
  ok($("cDens").value === "1.03" && $("cGrams").value === "243.7" && $("cGrams").readOnly, "density 1.03 and grams 243.7, worked out for you");
  $("cCal").value = "149"; $("fProt").value = "8"; $("fCarb").value = "12"; $("fFat").value = "8";
  [...d.querySelectorAll("#cMlUnitChips .chip")].find(c => c.dataset.mu === "floz").click();
  ok(Math.abs(parseFloat($("cMl").value) - 8) < 0.01, "switching to fl oz converts the amount: " + $("cMl").value);
  $("cSave").click();
  let f = ev(`findFood("Whole milk")`);
  ok(f && close(f.mlS, 236.6, 0.1) && f.dens === 1.03 && close(f.g, 243.7, 0.1), "saved: 236.6 mL, density 1.03, 243.7 g");
  ok(alerts.length === 0, "no warning on save: " + alerts.join(" | "));

  console.log("log it in mL and fl oz");
  ev(`openSheet("breakfast"); openDetail(findFood("Whole milk"))`);
  const units = [...d.querySelectorAll("#dUnits .chip")].map(c => c.textContent);
  ok(units.includes("mL") && units.includes("fl oz"), "the logging sheet offers mL and fl oz: " + units.join(", "));
  [...d.querySelectorAll("#dUnits .chip")].find(c => c.textContent === "mL").click();
  ev(`dQty = 240; updateDetail();`);
  ok(close(ev(`dServings()`), 240 / 236.6, 0.001), "240 mL = " + ev(`dServings()`).toFixed(3) + " servings");
  $("confirmAdd").click(); $("trayAdd").click();
  const e = ev(`S.days[todayStr()].meals.breakfast.slice(-1)[0]`);
  ok(e.eq && e.eq.u === "ml" && e.eq.q === 240 && e.mlS === 236.6, "the entry keeps 240 mL and its own volume");
  ok(ev(`entryAmount(S.days[todayStr()].meals.breakfast.slice(-1)[0])`) === "240 mL", "the diary reads “240 mL”");
  ok(Math.round(e.cal) === Math.round(149 * 240 / 236.6), "calories follow the volume: " + Math.round(e.cal) + " kcal");

  console.log("fl oz logging");
  ev(`openSheet("lunch"); openDetail(findFood("Whole milk"))`);
  [...d.querySelectorAll("#dUnits .chip")].find(c => c.textContent === "fl oz").click();
  ev(`dQty = 16; updateDetail();`);
  ok(close(ev(`dServings()`), 16 * 29.5735 / 236.6, 0.001), "16 fl oz = " + ev(`dServings()`).toFixed(3) + " servings");
  ev(`S.lastServ["Whole milk"] = {q:16, u:"floz"};`);
  ok(/^8 fl oz$/.test(ev(`fmtAmount(findFood("Whole milk"), 1)`)) && /^16 fl oz$/.test(ev(`fmtAmount(findFood("Whole milk"), 2)`)), "the food's last unit (fl oz) shows in amounts: 1 serving = 8 fl oz, 2 = 16 fl oz");

  console.log("snapshots and edits");
  ev(`const r = S.customFoods.find(x=>x.n==="Whole milk"); r.mlS = 500; r.g = 515; save();`);
  ok(ev(`entryAmount(S.days[todayStr()].meals.breakfast.slice(-1)[0])`) === "240 mL", "editing the milk later doesn't change the logged 240 mL");
  ev(`editCustomFood("Whole milk")`);
  ok($("cLiqSec").style.display !== "none" && $("cMl").value === "500" && $("cDens").value === "1.03", "edit loads the liquid state: 500 mL, 1.03");
  $("cX").click();

  console.log("solid foods");
  ev(`S.customFoods.push({n:"Chicken breast", s:"4 oz (113 g)", g:113, cal:187, p:35, c:0, f:4, nutrs:[]});`);
  ev(`openDetail(findFood("Chicken breast"))`);
  ok(!/mL|fl oz/.test([...d.querySelectorAll("#dUnits .chip")].map(c => c.textContent).join(" ")), "a solid food never offers mL or fl oz");
  $("newCustomBtn").click();
  $("cName").value = "Brown rice"; $("cName").dispatchEvent(new w.Event("input"));
  $("cServ").value = "1/2 cup dry (45 g)"; $("cServ").dispatchEvent(new w.Event("input"));
  ok($("cLiqSec").style.display === "none" && $("cGrams").value === "45", "rice in cups stays a weight: grams 45, no liquid section");
  $("cX").click();

  console.log("plan and per-100 g still work with a liquid");
  ok(ev(`goalFoodScore(findFood("Whole milk"), "bulk")`) > -Infinity && Number.isFinite(ev(`foodKcalPerGram(findFood("Whole milk"))`)), "the Bulk score reads the milk's calories per gram");

  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
