/* Grocery item or not (2026.11.30-j).
   Pins: the create/edit food form has a Grocery item switch (on by default; a food from
   a fast-food place starts off, and a new food follows your other foods from the same
   place until you flip it); the logging screen has the same switch; only grocery items
   show in Groceries suggestions, staples and the food list; a suggestion can be switched
   off from Groceries with Undo. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ FAIL: " + n); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 80));

(async () => {
  const errors = [];
  const dom = new JSDOM(html, { url: "https://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) { w.addEventListener("error", e => errors.push(String(e.message))); w.localStorage.setItem("fuel.flags.v1", JSON.stringify({ zeroReset: 1, calcNet: 1 })); } });
  const w = dom.window, ev = x => w.eval(x), doc = w.document, $ = id => doc.getElementById(id);
  await tick();
  w.confirm = () => true; w.alert = () => {};
  const on = id => $(id).classList.contains("on");
  const type = (id, v) => { $(id).value = v; $(id).dispatchEvent(new w.Event("input")); };

  console.log("creating foods");
  ev(`resetCustomForm(); csheet.classList.add("open");`);
  ok(on("cGrocTgl") && $("cGrocRow").getAttribute("aria-checked") === "true", "a new food starts as a grocery item");
  type("cName", "Chicken breast"); type("cServ", "4 oz"); type("cCal", "187"); $("fProt").value = "35";
  ev(`document.getElementById("cSave").click()`); await tick(5); /* the ask sheet answers a microtask later (2026.12.04-k) */
  ok(ev(`S.customFoods.find(f=>f.n==="Chicken breast").groc`) === true, "saved with groc: true");
  ev(`resetCustomForm(); csheet.classList.add("open");`);
  type("cName", "Big Mac"); type("cLoc", "McDonald's");
  ok(!on("cGrocTgl"), "a food from McDonald's starts switched off");
  type("cServ", "1 item"); type("cGrams", "219"); type("cCal", "563"); $("fProt").value = "26"; $("fCarb").value = "44"; $("fFat").value = "33";
  ev(`document.getElementById("cSave").click()`); await tick(5); /* the ask sheet answers a microtask later (2026.12.04-k) */
  ok(ev(`S.customFoods.find(f=>f.n==="Big Mac").groc`) === false, "saved with groc: false");
  ev(`resetCustomForm(); csheet.classList.add("open");`);
  type("cName", "Burrito"); type("cLoc", "The Stand");
  $("cGrocRow").click();
  ok(!on("cGrocTgl"), "the switch flips by tap");
  type("cServ", "1 burrito"); type("cGrams", "350"); type("cCal", "650"); $("fProt").value = "30"; $("fCarb").value = "70"; $("fFat").value = "25";
  ev(`document.getElementById("cSave").click()`); await tick(5); /* the ask sheet answers a microtask later (2026.12.04-k) */
  ev(`resetCustomForm(); csheet.classList.add("open");`);
  type("cName", "Nachos"); type("cLoc", "The Stand");
  ok(!on("cGrocTgl"), "a new food from the same place follows your earlier choice (The Stand = not grocery)");
  $("cGrocRow").click(); type("cLoc", "the stand ");
  ok(on("cGrocTgl"), "once you flip it yourself, typing the place doesn't override you");
  ev(`csheet.classList.remove("open")`);
  ev(`editCustomFood("Big Mac")`);
  ok(!on("cGrocTgl") && /Edit/.test(doc.querySelector("#csheet h2").textContent), "editing a food shows its setting");
  ev(`csheet.classList.remove("open")`);

  console.log("logging screen");
  ev(`openSheet("lunch"); openDetail(findFood("Chicken breast"));`);
  ok(on("dGrocTgl"), "the logging screen shows the switch");
  $("dGrocRow").click();
  ok(!on("dGrocTgl") && ev(`isGrocery("Chicken breast")`) === false, "flipping it there saves it on the food");
  $("dGrocRow").click();
  ok(ev(`isGrocery("Chicken breast")`) === true, "and back");
  ev(`S.customFoods.push({n:"Taco Bell, Bean Burrito", s:"1 burrito (198 g)", cal:350, p:13, c:55, f:9, nutrs:[]}); openDetail(findFood("Taco Bell, Bean Burrito"))`);
  ok(!on("dGrocTgl"), "a fast-food chain item you log starts off");
  ev(`closeSheet()`);

  console.log("Groceries");
  ev(`(()=>{ const T = todayStr();
    for(let i=0;i<5;i++){ const k = addDays(T,-i); S.days[k] = S.days[k] || emptyDay();
      S.days[k].meals.lunch.push(aiEntry(findFood("Chicken breast"), 1, k), aiEntry(findFood("Big Mac"), 1, k), aiEntry(findFood("Burrito"), 1, k));
      S.days[k].meals.dinner.push({id:uid(), n:"Sandwich from the deli", s:"manual entry", qty:1, cal:450, p:0, c:0, f:0, kind:"food"}); }
    save(); renderGroceries(); })()`);
  const sugg = [...doc.querySelectorAll("#grocSugg .gname")].map(x => x.textContent);
  ok(sugg.includes("Chicken breast") && !sugg.includes("Big Mac") && !sugg.includes("Burrito") && !sugg.includes("Sandwich from the deli"), "suggestions only list grocery items: " + sugg.join(", "));
  const staples = $("grocStaples").textContent;
  ok(!/Big Mac|Burrito|Sandwich/.test(staples), "staples skip fast food and quick adds");
  const pick = [...doc.querySelectorAll("#grocPick .gname")].map(x => x.textContent);
  ok(pick.includes("Chicken breast") && !pick.includes("Big Mac") && !pick.includes("Burrito"), "the food list in Groceries skips non-grocery foods");
  doc.querySelector('#grocSugg [data-gact="notgroc"][data-n="Chicken breast"]').click();
  ok(ev(`isGrocery("Chicken breast")`) === false && ![...doc.querySelectorAll("#grocSugg .gname")].some(x => x.textContent === "Chicken breast"), "'Not a grocery' on a suggestion switches it off");
  ok(/won't show in Groceries/.test($("toastMsg").textContent), "with a toast");
  $("toastBtn").click();
  ok(ev(`isGrocery("Chicken breast")`) === true, "Undo puts it back");
  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
