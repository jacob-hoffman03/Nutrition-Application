/* Grocery list sort (2026.12.01-i).
   Sort chips above the list: By aisle (default), A–Z, Price ↓, Added order.
   Checked items always go to the bottom. The choice is remembered. */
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
  const ev = x => w.eval(x), $ = id => d.getElementById(id);

  ev(`S.customFoods = [
    {n:"Zucchini", s:"1 cup (124 g)", g:124, cal:21, p:1.5, c:4, f:0.4, nutrs:[], kind:"food", pr:2.5, ps:4, groc:true},
    {n:"Apples", s:"1 medium (182 g)", g:182, cal:95, p:0.5, c:25, f:0.3, nutrs:[], kind:"food", pr:4, ps:6, groc:true},
    {n:"Bread", s:"1 slice (28 g)", g:28, cal:80, p:3, c:15, f:1, nutrs:[], kind:"food", pr:3.5, ps:20, groc:true},
    {n:"Chicken breast", s:"4 oz (113 g)", g:113, cal:120, p:26, c:0, f:1.5, nutrs:[], kind:"food", pr:12, ps:8, groc:true}
  ]; S.groceries = [];
  save();`);
  ev(`addGroc("Zucchini", 1); addGroc("Apples", 2); addGroc("Bread", 1); addGroc("Chicken breast", 1);`);
  ev(`renderGroceries();`);
  const names = () => [...d.querySelectorAll("#grocList .gname")].map(x => x.textContent);
  const chips = () => [...d.querySelectorAll("#grocSortChips .chip")].map(c => c.textContent);
  const pick = k => d.querySelector(`#grocSortChips .chip[data-gs="${k}"]`).click();

  console.log("sort chips");
  ok(JSON.stringify(chips()) === JSON.stringify(["By aisle", "A–Z", "Price ↓", "Added order"]), "four sort chips: " + chips().join(", "));
  ok(d.querySelector('#grocSortChips .chip[data-gs="aisle"]').classList.contains("sel"), "By aisle is the default");

  console.log("A–Z");
  pick("name");
  ok(JSON.stringify(names()) === JSON.stringify(["Apples", "Bread", "Chicken breast", "Zucchini"]), "A–Z: " + names().join(", "));
  ok(!d.querySelector(".gcat"), "a flat list when sorting, no aisle headings");

  console.log("price");
  pick("price");
  const p = names();
  ok(JSON.stringify(p) === JSON.stringify(["Chicken breast", "Apples", "Bread", "Zucchini"]), "price ↓ by line total (Chicken $12, Apples 2 × $4 = $8, Bread $3.50, Zucchini $2.50): " + p.join(", "));

  console.log("added order");
  pick("added");
  ok(JSON.stringify(names()) === JSON.stringify(["Zucchini", "Apples", "Bread", "Chicken breast"]), "added order: " + names().join(", "));

  console.log("checked items sink");
  ev(`grocItems().find(i=>i.n==="Apples").done = true; save(); renderGroceries();`);
  pick("name");
  ok(names()[names().length - 1] === "Apples", "a checked item goes to the bottom under A–Z");
  pick("aisle");
  ok(!!d.querySelector(".gcat") && names().indexOf("Apples") > names().indexOf("Zucchini"), "under By aisle, a checked item sinks below the unchecked ones in its aisle");

  console.log("remembered");
  pick("price");
  ok(JSON.parse(w.localStorage.getItem("fuel.grocSort.v1")).s === "price", "the choice is saved");
  ev(`grocSort = "aisle";`);
  ev(`renderGroceries();`);
  ok(d.querySelector('#grocSortChips .chip[data-gs="aisle"]').classList.contains("sel"), "in-memory reset falls back to the aisle view");

  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
