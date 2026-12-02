/* Plan-fit ring, scrolling grocery picker, load-time data repair (2026.12.02-a).
   - A thin ring on a food's picture: green good fit / amber fine / red little help for the
     plan you're on (bulk, lean bulk, maintain). Supplements and 0 kcal items get none.
   - Groceries → Add to list shows every food in its own scroll box, not the first 8.
   - Load repairs numbers saved as text, nameless foods, and duplicate grocery rows. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 80));

const foods = [
  {n:"Chicken breast", s:"4 oz (113 g)", g:113, cal:120, p:26, c:0, f:1.5, nutrs:[], kind:"food", groc:true},
  {n:"Peanut butter", s:"2 tbsp (32 g)", g:32, cal:190, p:7, c:7, f:16, nutrs:[], kind:"food", groc:true},
  {n:"Zucchini", s:"1 cup (124 g)", g:124, cal:21, p:1.5, c:4, f:0.4, nutrs:[{n:"Fiber", amt:1.2, u:"g"}], kind:"food", groc:true},
  {n:"Olive oil", s:"1 tbsp (13.5 g)", g:13.5, cal:119, p:0, c:0, f:13.5, nutrs:[], kind:"food", groc:true},
  {n:"Oats", s:"1 cup dry (80 g)", g:80, cal:300, p:10, c:54, f:5, nutrs:[{n:"Fiber", amt:8, u:"g"}], kind:"food", groc:true},
  {n:"Creatine", s:"1 scoop (5 g)", g:5, cal:0, p:0, c:0, f:0, nutrs:[], kind:"supp"}
];
for(let i = 1; i <= 12; i++) foods.push({n:"Pantry item " + i, s:"1 serving (50 g)", g:50, cal:100 + i, p:3, c:15, f:3, nutrs:[], kind:"food", groc:true});

(async () => {
  const errors = [];
  const store = {
    goals: {maintenance:2600, surplus:300, mode:"lean", protein:160, carbs:300, fat:70, profile:{}},
    zeroResetDone: 1, days: {}, favorites: [], weights: [], pmWeights: [],
    customFoods: foods.concat([
      {n:"Broken number", s:"1 bar (40 g)", g:"40", cal:"200", p:"20", c:"22", f:"x", nutrs:null, kind:"food"},
      {n:"", cal:10}, null
    ]),
    groceries: [{n:"Oats", qty:1}, {n:"Oats", qty:"2"}, {n:""}, {n:"Zucchini", qty:0, done:true}]
  };
  const dom = new JSDOM(html, {
    url: "https://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) {
      w.addEventListener("error", e => errors.push(String(e.message)));
      w.localStorage.setItem("fuel.flags.v1", JSON.stringify({ zeroReset: 1, calcNet: 1, snap1: 1, liq1: 1, testPurge: 1, ggAbbr: 1, crabFix: 1 }));
      w.localStorage.setItem("fuel.v1", JSON.stringify(store));
    }
  });
  const w = dom.window, d = w.document;
  await tick();
  const ev = x => w.eval(x), $ = id => d.getElementById(id);

  console.log("data repair on load");
  ok(ev(`findFood("Broken number").cal`) === 200 && ev(`findFood("Broken number").g`) === 40 && ev(`findFood("Broken number").f`) === 0, "numbers saved as text become numbers; junk becomes 0");
  ok(ev(`Array.isArray(findFood("Broken number").nutrs)`), "missing nutrient list becomes an empty list");
  ok(ev(`S.customFoods.every(f => f && f.n)`), "nameless foods are dropped");
  ok(ev(`JSON.stringify(S.groceries.map(i => [i.n, i.qty, i.done]))`) === JSON.stringify([["Oats", 3, false], ["Zucchini", 1, true]]), "duplicate grocery rows merge, nameless ones go, qty is at least 1: " + ev(`JSON.stringify(S.groceries)`));

  console.log("plan fit: lean bulk");
  const fit = (n, ph) => ev(`(planFit(findFood(${JSON.stringify(n)})${ph ? `, "${ph}"` : ""})||{}).k`);
  ok(ev(`goalPhase()`) === "lean", "the goal reads as lean bulk");
  ok(fit("Chicken breast") === "good", "chicken breast: good fit for lean bulk");
  ok(fit("Oats") === "ok", "oats: fine (fiber)");
  ok(fit("Olive oil") === "low", "olive oil: little help for lean bulk");
  ok(fit("Creatine") === undefined, "supplements get no ring");
  console.log("plan fit: bulk and maintain");
  ok(fit("Peanut butter", "bulk") === "good" && fit("Zucchini", "bulk") === "low" && fit("Oats", "bulk") === "good", "bulk: peanut butter and oats good, zucchini little help");
  ok(fit("Chicken breast", "maintain") === "good" && fit("Zucchini", "maintain") === "good" && fit("Olive oil", "maintain") === "low", "maintain: protein or fiber per calorie");

  console.log("rings on pictures");
  ev(`setFoodPhoto("Chicken breast", "data:image/gif;base64,R0lGODlhAQABAAAAACw=")`);
  ev(`renderFoods()`);
  const row = n => d.querySelector(`#foodResults .arow2[data-n="${n}"] .athumb`);
  ok(row("Chicken breast") && row("Chicken breast").dataset.fit === "good", "Foods page: chicken's picture has a green ring");
  ok(row("Olive oil").dataset.fit === "low" && /Little help for Lean bulk/.test(row("Olive oil").title), "olive oil's ring is red and says why");
  ok(!!d.querySelector("#foodsFitLegend .fitlegend") && /Lean bulk/.test($("foodsFitLegend").textContent), "a key under the sort chips");
  ok($("foodCardLabel").textContent === "Foods · " + (foods.length - 1 + 1), "every food listed: " + $("foodCardLabel").textContent);
  ev(`openSheet("lunch"); openDetail(findFood("Chicken breast"))`);
  ok($("dThumb").dataset.fit === "good" && /Good fit for Lean bulk · 21\.7 g protein per 100 kcal/.test($("dFit").textContent), "detail sheet: ring plus the reason in words: " + $("dFit").textContent);
  ev(`closeSheet()`);

  console.log("groceries: scroll through every food");
  ev(`renderGrocPick()`);
  const picks = () => d.querySelectorAll("#grocPick .grow").length;
  const pool = ev(`grocPickPool().length`);
  ok(pool >= 17 && picks() === pool, "all " + pool + " foods listed, not 8 (" + picks() + ")");
  ok($("grocPick").classList.contains("gpickscroll"), "in their own scroll box");
  ok(/\d+ foods · scroll for more/.test($("grocPickHead").textContent) && !!d.querySelector("#grocPickHead .fitlegend"), "a count and the ring key above: " + $("grocPickHead").textContent);
  ok(!!d.querySelector('#grocPick .gthumbph[data-fit], #grocPick .gthumb[data-fit]'), "grocery pictures carry the ring");
  $("grocSearch").value = "pantry"; ev(`renderGrocPick()`);
  ok(picks() === 13 && /12 foods match/.test($("grocPickHead").textContent), "a search narrows it and says so (12 foods + add-as-plain-item row): " + picks() + " · " + $("grocPickHead").textContent);
  $("grocSearch").value = ""; ev(`renderGrocPick()`);

  console.log("supplement rows");
  ev(`openSheet("supplements"); openDetail(findFood("Creatine")); document.getElementById("confirmAdd").click(); document.getElementById("trayAdd").click(); renderDiary();`);
  const kc = [...d.querySelectorAll("#meals .logrow")].find(r => /Creatine/.test(r.textContent));
  ok(kc && kc.querySelector(".kc").textContent === "", "a 0 kcal supplement doesn't show a stray 0");

  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
