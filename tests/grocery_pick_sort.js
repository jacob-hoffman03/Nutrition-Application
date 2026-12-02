/* Add to list picker: sort your foods (2026.12.01-j).
   Chips: Recent, A–Z, Bulk, Lean, Balanced, Protein ↓, Carbs ↓, Fat ↓, Calories ↓.
   The goal sorts are the same as the Foods page's, and the choice is remembered. */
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
      w.localStorage.setItem("fuel.flags.v1", JSON.stringify({ zeroReset: 1, calcNet: 1, snap1: 1, liq1: 1 }));
    }
  });
  const w = dom.window, d = w.document;
  await tick();
  const ev = x => w.eval(x);
  ev(`S.customFoods = [
    {n:"Chicken breast", s:"4 oz (113 g)", g:113, cal:120, p:26, c:0, f:1.5, nutrs:[], kind:"food", groc:true},
    {n:"Olive oil", s:"1 tbsp (14 g)", g:14, cal:119, p:0, c:0, f:13.5, nutrs:[], kind:"food", groc:true},
    {n:"Banana", s:"1 medium (118 g)", g:118, cal:105, p:1.3, c:27, f:0.4, nutrs:[], kind:"food", groc:true},
    {n:"Greek yogurt", s:"1 container (170 g)", g:170, cal:100, p:17, c:6, f:0, nutrs:[], kind:"food", groc:true},
    {n:"Cheddar", s:"1 oz (28 g)", g:28, cal:114, p:7, c:0.4, f:9.4, nutrs:[], kind:"food", groc:true}
  ];
  S.goals.maintenance = 2600; S.goals.surplus = 500; S.goals.mode = "bulk"; S.goals.protein = 150; S.goals.carbs = 350; S.goals.fat = 80;
  S.groceries = []; save();`);
  ev(`renderGroceries();`);
  const names = () => [...d.querySelectorAll("#grocPick .gname")].map(x => x.textContent);
  const chips = () => [...d.querySelectorAll("#grocPickChips .chip")].map(c => c.textContent);
  const pick = k => d.querySelector(`#grocPickChips .chip[data-gp="${k}"]`).click();

  console.log("chips");
  ok(chips().length === 9 && chips()[0] === "Recent" && chips()[2] === "Bulk" && chips()[5] === "Protein ↓", "nine chips: " + chips().join(", "));
  ok(d.querySelector('#grocPickChips .chip[data-gp="recent"]').classList.contains("sel"), "Recent is the default");

  console.log("sorts");
  pick("p");
  ok(names()[0] === "Chicken breast" && names()[1] === "Greek yogurt", "Protein ↓: " + names().join(", "));
  pick("bulk");
  ok(names()[0] === "Olive oil", "Bulk puts calorie-dense olive oil first: " + names().join(", "));
  ok(/kcal\/g/.test(d.querySelector("#grocPick .gsub").textContent), "a bulk row says why: " + d.querySelector("#grocPick .gsub").textContent);
  pick("lean");
  ok(names()[0] === "Chicken breast", "Lean puts the most protein per calorie first: " + names().join(", "));
  pick("bal");
  ok(names().length === 5, "Balanced still lists every food");
  pick("name");
  ok(names()[0] === "Banana" && names()[4] === "Olive oil", "A–Z: " + names().join(", "));
  pick("f");
  ok(names()[0] === "Olive oil", "Fat ↓ puts olive oil first");
  pick("cal");
  ok(names()[0] === "Chicken breast" && names()[1] === "Olive oil", "Calories ↓: chicken 120 kcal, then olive oil 119: " + names().join(", "));
  pick("c");
  ok(names()[0] === "Banana", "Carbs ↓ puts banana first");
  pick("recent");
  ok(names().length === 5, "Recent is back");

  console.log("remembered and searchable");
  pick("p");
  ok(JSON.parse(w.localStorage.getItem("fuel.grocPickSort.v1")).s === "p", "the choice is saved");
  d.getElementById("grocSearch").value = "e";
  d.getElementById("grocSearch").dispatchEvent(new w.Event("input"));
  ok(names()[0] === "Chicken breast" && names().every(n => /e/i.test(n)), "sorting still works with a search: " + names().join(", "));
  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
