/* Goal sorts and the day plan (2026.12.01-b).
   1. Foods page and add sheet sort by Bulk (calorie-dense first), Lean (most protein
      per calorie first) and Balanced (closest to your macro split), with the reason
      under each food.
   2. dayPlan builds the rest of today from your own foods for your goal: Bulk, Lean
      bulk and Maintain each land near their calorie target with protein covered.
      A bulk plan leans on calorie-dense foods; a lean plan on lean proteins.
   3. The Foods page "Today's … plan" card shows each meal and adds one in a tap.
   4. The add sheet's meal ideas lead with the plan's meal for that slot, even with no
      logged meals yet. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 80));

const SEED = `S.customFoods.push(
 {n:"Chicken breast",s:"4 oz (113 g)",cal:187,p:35,c:0,f:4,nutrs:[]},
 {n:"80/20 Ground beef",s:"4 oz (113 g)",cal:287,p:19,c:0,f:23,nutrs:[]},
 {n:"Jasmine rice",s:"1 cup cooked (158 g)",cal:205,p:4,c:45,f:0.4,nutrs:[]},
 {n:"Old fashioned oats",s:"1/2 cup dry (40 g)",cal:150,p:5,c:27,f:3,nutrs:[{n:"Dietary Fiber",amt:4,u:"g"}]},
 {n:"Eggs",s:"1 large (50 g)",cal:72,p:6,c:0.4,f:5,nutrs:[]},
 {n:"Whole milk",s:"1 cup (244 g)",cal:149,p:8,c:12,f:8,nutrs:[]},
 {n:"Peanut butter",s:"2 tbsp (32 g)",cal:190,p:7,c:7,f:16,nutrs:[]},
 {n:"Olive oil",s:"1 tbsp (14 g)",cal:119,p:0,c:0,f:13.5,nutrs:[]},
 {n:"Broccoli",s:"1 cup (91 g)",cal:31,p:2.6,c:6,f:0.3,nutrs:[{n:"Dietary Fiber",amt:2.4,u:"g"}]},
 {n:"Banana",s:"1 medium (118 g)",cal:105,p:1.3,c:27,f:0.4,nutrs:[]},
 {n:"Greek yogurt nonfat",s:"1 container (170 g)",cal:100,p:17,c:6,f:0,nutrs:[]},
 {n:"Plain bagel",s:"1 bagel (105 g)",cal:270,p:10,c:53,f:1.5,nutrs:[]},
 {n:"Trail mix",s:"1/4 cup (38 g)",cal:175,p:5,c:17,f:11,nutrs:[]},
 {n:"Turkey breast deli",s:"2 oz (56 g)",cal:60,p:12,c:1,f:1,nutrs:[]},
 {n:"Fish oil",s:"1 softgel",cal:10,p:0,c:0,f:1,kind:"supp",unit:"softgel",nutrs:[]});
 S.goals.maintenance=2600; S.goals.protein=170; S.goals.fat=90; S.goals.carbs=380; save();`;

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
  w.alert = () => {}; w.confirm = () => true;

  console.log("blank slate");
  ok(ev("dayPlan().need") === "goal", "no goal yet -> the plan asks for one");
  ev(SEED);

  console.log("goal sorts");
  const top = s => ev(`sortByGoal(S.customFoods,"${s}").slice(0,3).map(f=>f.n)`);
  ok(top("lean")[0] === "Turkey breast deli" && top("lean").includes("Chicken breast"), "Lean puts the most protein per calorie first: " + top("lean"));
  ok(top("bulk").includes("Peanut butter") && top("bulk").includes("Olive oil") && !top("bulk").includes("Broccoli"), "Bulk puts calorie-dense foods first: " + top("bulk"));
  ok(ev(`sortByGoal(S.customFoods,"bulk").pop().kind`) === "supp", "supplements sink to the bottom of a goal sort");
  ok(top("bal")[0] === "Old fashioned oats", "Balanced puts the food closest to your macro split first: " + top("bal"));
  ok(/g protein per 100 kcal/.test(ev(`goalFoodReason(findFood("Chicken breast"),"lean")`)) && /kcal\/g/.test(ev(`goalFoodReason(findFood("Peanut butter"),"bulk")`)), "each sort says why");
  ev(`showView && showView("foods")`);
  const chip = d.querySelector('#foodSortChips .chip[data-s="bulk"]');
  ok(!!chip && !!d.querySelector('#foodSortChips .chip[data-s="lean"]') && !!d.querySelector('#foodSortChips .chip[data-s="bal"]'), "Foods page has Bulk, Lean and Balanced chips");
  chip.click();
  const rows = [...d.querySelectorAll("#foodResults .arow2")];
  ok(rows.length === 14 && rows[rows.length - 1].dataset.n === "Broccoli" || rows.slice(-3).some(r => r.dataset.n === "Broccoli"), "tapping Bulk re-sorts the list (broccoli near the bottom)");
  ok(/carbs \+ fat/.test(rows[0].textContent), "the row says why it's a bulk food: " + rows[0].textContent.trim().slice(0, 80));
  ok([...d.querySelectorAll('#sheetSort option')].some(o => o.value === "lean"), "the add sheet can sort for Lean too");

  console.log("day plan per goal");
  for (const [mode, sur] of [["bulk", 500], ["lean", 250], ["maintain", 0]]) {
    ev(`S.goals.mode="${mode}"; S.goals.surplus=${sur};`);
    const dp = ev("dayPlan()");
    const r = dp.total.kcal / dp.K;
    ok(dp.meals.length === 4 && r > 0.93 && r < 1.07, mode + ": " + Math.round(dp.total.kcal) + " of " + dp.K + " kcal");
    ok(dp.total.p >= dp.P * 0.9, mode + ": protein covered (" + Math.round(dp.total.p) + " of " + dp.P + " g)");
    ok(dp.meals.every(m => m.items.every(it => it.f.kind !== "supp" && it.serv > 0)), mode + ": only your foods, real amounts");
    const names = dp.meals.flatMap(m => m.items.map(it => it.f.n));
    if (mode === "bulk") ok(names.includes("Peanut butter") || names.includes("Olive oil") || names.includes("80/20 Ground beef"), "bulk plan uses calorie-dense foods: " + names.join(", "));
    if (mode === "lean") ok(!names.includes("Olive oil") && (names.includes("Chicken breast") || names.includes("Turkey breast deli")), "lean plan sticks to lean proteins: " + names.join(", "));
    ok(dp.meals.find(m => m.slot === "breakfast").items.every(it => !/rice|beef|olive/i.test(it.f.n)), mode + ": breakfast uses breakfast foods");
  }

  console.log("Foods page card");
  ev(`S.goals.mode="bulk"; S.goals.surplus=500; renderFoods();`);
  ok(/bulk plan/i.test(d.getElementById("dpTitle").textContent) && /you have left/.test(d.getElementById("dpSub").textContent), "card reads " + d.getElementById("dpTitle").textContent + " · " + d.getElementById("dpSub").textContent);
  d.getElementById("dpToggle").click();
  const rowsDp = [...d.querySelectorAll("#dpBody .dp-row")]; /* 2026.12.02-b: one swipe row per meal */
  const cards = rowsDp.map(r => r.querySelector(".mealidea"));
  ok(rowsDp.length === 4 && cards.every(c => /Bulk plan/i.test(c.textContent)), "Build my day shows 4 meals, each led by its Bulk plan plate");
  cards[0].querySelector(".mc-add").click();
  ok(ev(`(S.days[todayStr()].meals.breakfast||[]).length`) > 0, "Add logs the planned breakfast");
  ok(d.querySelectorAll("#dpBody .dp-row").length === 3 && !/Breakfast/.test([...d.querySelectorAll("#dpBody .dp-slot")].map(x => x.textContent).join()), "the plan re-builds around what you've logged");

  console.log("add sheet");
  ev(`openSheet("lunch")`); await tick();
  const first = d.querySelector("#sheetSmart .mealidea");
  ok(!!first && /Bulk plan/i.test(first.textContent), "meal ideas lead with your bulk plan's lunch, even with no meal history");
  first.querySelector(".mc-add").click();
  ok(ev(`(S.days[todayStr()].meals.lunch||[]).length`) > 0, "adding it logs lunch");

  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
