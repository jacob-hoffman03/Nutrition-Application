/* Coffee and other zero-calorie drinks (2026.12.01-o).
   1. A drink named by its serving (1 tbsp) reads its volume in the unit the box is showing,
      even after you switched that box to fl oz (it showed 6 "mL" as 177 mL before).
   2. Calories: blank is refused, 0 is accepted (black coffee is 0-2 kcal).
   3. A zero-calorie food with no macros isn't flagged for a fix.
   4. Logging coffee by the tablespoon or in mL gives the right amount and 0 kcal. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();
let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 80));
const near = (a, b, e) => Math.abs(a - b) <= (e == null ? 0.05 : e);
(async () => {
  const errors = [];
  const dom = new JSDOM(html, { url: "https://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) { w.addEventListener("error", e => errors.push(String(e.message)));
      w.localStorage.setItem("fuel.flags.v1", JSON.stringify({ zeroReset: 1, calcNet: 1, snap1: 1, liq1: 1 })); } });
  const w = dom.window, d = w.document; await tick();
  const ev = x => w.eval(x), $ = id => d.getElementById(id);
  const alerts = []; w.alert = m => alerts.push(String(m)); w.confirm = () => true;
  const setVal = (id, v) => { $(id).value = v; $(id).dispatchEvent(new w.Event("input")); };

  console.log("the form");
  $("newCustomBtn").click();
  [...d.querySelectorAll("#cMlUnitChips .chip")].find(c => c.dataset.mu === "floz").click(); /* the box is on fl oz */
  setVal("cName", "Coffee Classic Roast");
  setVal("cServ", "1 tbsp");
  ok(near(parseFloat($("cMl").value), 0.5, 0.01), "1 tbsp shows as 0.5 fl oz, not 6: " + $("cMl").value);
  ok(near(parseFloat($("cGrams").value), 14.8, 0.1), "and is 14.8 g (14.8 mL at 1.00 g/mL): " + $("cGrams").value);
  $("cSave").click();
  ok(alerts.length === 1 && /Enter the calories/.test(alerts[0]) && !ev(`findFood("Coffee Classic Roast")`), "a blank calorie box is refused");
  setVal("cCal", "0"); setVal("fProt", ""); setVal("fCarb", ""); setVal("fFat", "");
  $("cSave").click();
  const c = ev(`findFood("Coffee Classic Roast")`);
  ok(c && c.cal === 0 && near(c.mlS, 14.8, 0.1) && near(c.g, 14.8, 0.1), "saved with 0 kcal and 14.8 mL");
  ok(ev(`foodIssues(findFood("Coffee Classic Roast")).length`) === 0, "a zero-calorie drink with no macros isn't flagged");

  console.log("logging it");
  ev(`S.days = {}; save(); openSheet("breakfast"); openDetail(findFood("Coffee Classic Roast"));`);
  const units = [...d.querySelectorAll("#dUnits .chip")].map(x => x.textContent);
  ok(units.indexOf("mL") >= 0 && units.indexOf("fl oz") >= 0, "mL and fl oz are offered: " + units.join(", "));
  [...d.querySelectorAll("#dUnits .chip")].find(x => x.textContent === "mL").click();
  ev(`dQty = 240; updateDetail();`);
  ok(near(ev(`dServings()`), 240 / 14.8, 0.01) && $("dKcal").textContent === "0 kcal", "240 mL = " + ev(`dServings()`).toFixed(1) + " servings, 0 kcal");
  $("confirmAdd").click(); $("trayAdd").click();
  const e = ev(`S.days[todayStr()].meals.breakfast[0]`);
  ok(e && e.cal === 0 && e.eq.u === "ml" && e.eq.q === 240, "the entry logs 240 mL at 0 kcal");
  ok(ev(`entryAmount(S.days[todayStr()].meals.breakfast[0])`) === "240 mL", "the diary reads “240 mL”");
  ok(ev(`totals(todayStr()).cal`) === 0, "the day's total stays 0");
  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
