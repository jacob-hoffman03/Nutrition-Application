/* Create/edit custom food form (2026.12.01).
   1. Fractions are amounts, not units: "1/2 cup" and "1 1/2 cup" never read as 1 g,
      so the "serving is only 1 g" warning no longer pops up when saving.
   2. Amount chips (¼ ⅓ ½ ⅔ ¾ 1 1½ 2 3) beside Serving Size replace the number and keep the unit.
   3. A food needs a serving size with an amount; a duplicate name is refused on create.
   4. Nutrition Facts: the label rows, plus "More vitamins & minerals" (Vitamin A, C, E, K,
      B vitamins, Phosphorus, Magnesium, Zinc, Selenium, Copper, Manganese, Iodine) with %DV entry.
      They save with the food and load back when you edit it.
   5. Editing a food shows its own serving unit (1/2 cup → cup selected). */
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
  const ev = x => w.eval(x);
  const $ = id => d.getElementById(id);
  const alerts = [];
  w.alert = m => alerts.push(String(m));
  w.confirm = () => true;
  const chip = (box, label) => [...d.querySelectorAll(box + " .chip")].find(c => (c.dataset.u || c.dataset.q || c.textContent.trim()) === label);

  console.log("serving amounts");
  ok(Math.abs(ev('servingGrams("1/2 cup")') - 118.294) < 0.01, "1/2 cup is about 118 g (not 1 g): " + ev('servingGrams("1/2 cup")'));
  ok(Math.abs(ev('servingGrams("1 1/2 cup")') - 354.882) < 0.01, "1 1/2 cup is about 355 g");
  ok(ev('servingGrams("1½ cup")') === ev('servingGrams("1 1/2 cup")'), "1½ cup reads the same as 1 1/2 cup");
  ok(ev('servingGrams("100 g")') === 100 && ev('servingGrams("4 oz (113 g)")') === 113, "grams and label grams still read");
  ok(ev('servingGrams("1 serving")') === null, "a serving with no weight is left unchecked");
  ok(ev('fmtAmount({n:"x", s:"1/2 cup"}, 1)') === "½ cup" && ev('fmtAmount({n:"x", s:"1 1/2 cup"}, 1)') === "1½ cups", "fmtAmount shows ½ cup and 1½ cups");

  console.log("create form");
  $("newCustomBtn").click();
  chip("#cFoodUnitChips", "cup").click();
  chip("#cQtyChips", "½").click();
  ok($("cServ").value === "½ cup", "tapping ½ after cup makes “½ cup”: " + $("cServ").value);
  $("cName").value = "Test Cooked Rice";
  $("cGrams").value = "93";
  $("cCal").value = "170"; $("fProt").value = "4"; $("fCarb").value = "37"; $("fFat").value = "0.4";
  $("fSod").value = "2";
  $("fVitA").value = "0"; $("fVitC").value = "";
  $("fMag").value = "25";
  ok(d.querySelectorAll("#cFoodNutrBox details.cmore .cfrow").length === 18, "More section lists 18 vitamins & minerals");
  $("cSave").click();
  let rec = ev('S.customFoods.find(f=>f.n==="Test Cooked Rice")');
  ok(!!rec && rec.s === "½ cup", "saved with serving “½ cup” and no serving-size warning: " + JSON.stringify(alerts));
  ok(alerts.length === 0, "no popup on save");
  ok(rec && rec.nutrs.some(x => x.n === "Magnesium" && x.amt === 25 && x.u === "mg"), "Magnesium saved with the food");
  ok(rec && !rec.nutrs.some(x => x.n === "Vitamin A"), "an empty More row is not saved");

  console.log("validation");
  $("newCustomBtn").click();
  $("cName").value = "Test Cooked Rice";
  $("cCal").value = "170";
  $("cServ").value = "";
  $("cSave").click();
  ok(alerts.some(a => /serving size with an amount/.test(a)), "a blank serving size is refused");
  $("cServ").value = "cup";
  $("cSave").click();
  ok(alerts.some(a => /serving size with an amount/.test(a)), "a serving size with no amount is refused");
  const before = alerts.length;
  $("cServ").value = "1 cup"; $("cGrams").value = "186";
  $("cSave").click();
  ok(alerts.slice(before).some(a => /already have a food called/.test(a)), "a duplicate name is refused on create");
  ok(ev('S.customFoods.filter(f=>f.n==="Test Cooked Rice").length') === 1, "only one food with that name");
  $("cX").click();

  console.log("edit");
  ev('editCustomFood("Test Cooked Rice")');
  ok(d.querySelector("#cFoodUnitChips .chip.sel").dataset.u === "cup", "edit selects the serving's unit (cup)");
  ok($("cServ").value === "½ cup", "edit keeps the amount: " + $("cServ").value);
  ok($("fMag").value === "25", "edit loads the saved magnesium back");
  ok(d.querySelector("details.cmore").open, "edit opens More when it has vitamins & minerals");
  $("cX").click();

  console.log("\n" + pass + " passed, " + fail + " failed");
  if (errors.length) console.log("script errors: " + errors.join("; "));
  process.exit(fail || errors.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
