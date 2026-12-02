/* More meal options, swipe right (2026.12.02-b).
   Each meal in the day plan (Foods page) and in the Log food sheet is a row of cards:
   the plan's plate first, then other options built around a different main food, sized
   to the same calories so picking one keeps the day on target. A "1 of 5 · swipe →"
   counter sits above each row. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 80));

const SEED = `S.customFoods.push(
 {n:"Chicken breast",s:"4 oz (113 g)",cal:187,p:35,c:0,f:4,nutrs:[]},
 {n:"80/20 Ground beef",s:"4 oz (113 g)",cal:287,p:19,c:0,f:23,nutrs:[]},
 {n:"Salmon",s:"4 oz (113 g)",cal:230,p:25,c:0,f:14,nutrs:[]},
 {n:"Turkey breast deli",s:"2 oz (56 g)",cal:60,p:12,c:1,f:1,nutrs:[]},
 {n:"Jasmine rice",s:"1 cup cooked (158 g)",cal:205,p:4,c:45,f:0.4,nutrs:[]},
 {n:"Sweet potato",s:"1 medium (130 g)",cal:112,p:2,c:26,f:0.1,nutrs:[{n:"Dietary Fiber",amt:4,u:"g"}]},
 {n:"Pasta",s:"2 oz dry (56 g)",cal:200,p:7,c:42,f:1,nutrs:[]},
 {n:"Old fashioned oats",s:"1/2 cup dry (40 g)",cal:150,p:5,c:27,f:3,nutrs:[{n:"Dietary Fiber",amt:4,u:"g"}]},
 {n:"Eggs",s:"1 large (50 g)",cal:72,p:6,c:0.4,f:5,nutrs:[]},
 {n:"Greek yogurt nonfat",s:"1 container (170 g)",cal:100,p:17,c:6,f:0,nutrs:[]},
 {n:"Plain bagel",s:"1 bagel (105 g)",cal:270,p:10,c:53,f:1.5,nutrs:[]},
 {n:"Banana",s:"1 medium (118 g)",cal:105,p:1.3,c:27,f:0.4,nutrs:[]},
 {n:"Broccoli",s:"1 cup (91 g)",cal:31,p:2.6,c:6,f:0.3,nutrs:[{n:"Dietary Fiber",amt:2.4,u:"g"}]},
 {n:"Green beans",s:"1 cup (125 g)",cal:44,p:2.4,c:10,f:0.3,nutrs:[{n:"Dietary Fiber",amt:4,u:"g"}]},
 {n:"Trail mix",s:"1/4 cup (38 g)",cal:175,p:5,c:17,f:11,nutrs:[]},
 {n:"Peanut butter",s:"2 tbsp (32 g)",cal:190,p:7,c:7,f:16,nutrs:[]});
 S.goals.maintenance=2600; S.goals.surplus=250; S.goals.mode="lean"; S.goals.protein=170; S.goals.fat=80; S.goals.carbs=330; save();`;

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
  w.alert = () => {}; w.confirm = () => true;
  ev(SEED);

  console.log("the plan builds other options for each meal");
  const dp = ev("dayPlan()");
  const dinner = dp.meals.find(m => m.slot === "dinner");
  ok(dinner.alts.length >= 2, "dinner has " + dinner.alts.length + " other options");
  const mains = [dinner.items[0].f.n].concat(dinner.alts.map(a => a.items[0].f.n));
  ok(new Set(mains).size === mains.length, "each option is built around a different main: " + mains.join(" / "));
  ok(dinner.alts.every(a => Math.abs(a.kcal - dinner.kcal) <= dinner.kcal * 0.2), "options land near the plan's calories (" + Math.round(dinner.kcal) + "): " + dinner.alts.map(a => Math.round(a.kcal)).join(", "));
  ok(dinner.alts.every(a => a.isAlt && !a.isPlan && a.items.every(it => it.serv > 0)), "options are tagged as options, with real amounts");
  ok(dp.meals.every(m => (m.alts || []).length <= ev("DP_ALTS")), "no more than " + ev("DP_ALTS") + " extra per meal");

  console.log("Foods page: swipe right through each meal");
  ev(`renderFoods()`); $("dpToggle").click();
  const rows = [...d.querySelectorAll("#dpBody .dp-row")];
  ok(rows.length === 4, "one row per meal");
  const dRow = rows[2];
  const dCards = dRow.querySelectorAll(".mealidea");
  ok(dCards.length === dinner.alts.length + 1, "dinner row has " + dCards.length + " cards");
  ok(/Lean bulk plan/i.test(dCards[0].textContent) && /Option 2/.test(dCards[1].textContent), "plan first, then Option 2…");
  const count = dRow.previousElementSibling.querySelector(".swipecount");
  ok(count && /^1 of \d+ · swipe/.test(count.textContent), "counter: " + (count && count.textContent));
  const altName = dinner.alts[0].items[0].f.n;
  dCards[1].querySelector(".mc-add").click();
  ok(ev(`(S.days[todayStr()].meals.dinner||[]).some(e => e.n === ${JSON.stringify(altName)})`), "Add on Option 2 logs that option (" + altName + ")");
  ok(![...d.querySelectorAll("#dpBody .dp-slot")].some(x => /Dinner/.test(x.textContent)), "dinner leaves the plan once it's logged");

  console.log("Log food sheet: more meals to swipe through");
  ev(`openSheet("lunch")`); await tick();
  const sc = [...d.querySelectorAll("#sheetSmart .mealrow .mealidea")];
  ok(sc.length > 3 && sc.length <= ev("SHEET_MEAL_MAX"), sc.length + " lunch options (was 3 at most)");
  ok(/plan/i.test(sc[0].textContent) && /Option 2/.test(sc[1].textContent), "your plan's lunch, then its other options");
  ok(/1 of \d+ · swipe/.test(d.querySelector("#sheetSmart .swipecount").textContent), "the sheet shows the counter too");
  sc[2].querySelector(".mc-add").click();
  ok(ev(`(S.days[todayStr()].meals.lunch||[]).length`) > 0, "adding Option 3 logs lunch");

  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
