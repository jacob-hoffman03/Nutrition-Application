/* Nutrition Analysis page (redesign 2026.11.30-h).
   Pins: calories vs goal with a status chip; one part-to-whole bar by meal with a legend
   that names only meals with food (empty meals collapse to one line); distinct meal
   colours; three macro rings; today's calorie split against the goal split; the
   biggest contributors, largest first, with amounts in their units; empty states. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ FAIL: " + n); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 80));

(async () => {
  const errors = [];
  const dom = new JSDOM(html, { url: "https://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) { w.addEventListener("error", e => errors.push(String(e.message))); w.localStorage.setItem("fuel.flags.v1", JSON.stringify({ zeroReset: 1, calcNet: 1 })); } });
  const w = dom.window, ev = x => w.eval(x), doc = w.document;
  await tick();

  console.log("empty day");
  ev(`showView("analysis")`); await tick();
  ok(doc.querySelectorAll("#aSeg i").length === 0 && /Nothing logged yet/.test(doc.getElementById("aNote").textContent), "nothing logged -> empty bar and a prompt");
  ok(/No goal yet/.test(doc.getElementById("aChip").textContent), "no goal -> the chip says so");
  ok(/Log a meal/.test(doc.getElementById("aTop").textContent), "contributors has an empty state");

  console.log("a logged day");
  ev(`S.goals.profile = Object.assign(S.goals.profile, {sex:"m", age:25, ageAsOf:todayStr(), heightIn:70, weightLb:165, activityKey:"moderate"}); commitGoals("t");
    const F = (n,s,cal,p,c,f)=>({n,s,cal,p,c,f,nutrs:[]});
    S.customFoods = [F("Chicken breast","4 oz (113 g)",187,35,0,4), F("Jasmine rice","1 cup cooked (158 g)",205,4.3,45,0.4), F("Eggs","1 large (50 g)",72,6.3,0.4,4.8)];
    const T = todayStr(); S.days[T] = emptyDay();
    S.days[T].meals.breakfast.push(aiEntry(S.customFoods[2], 3, T));
    S.days[T].meals.dinner.push(aiEntry(S.customFoods[0], 2, T), aiEntry(S.customFoods[1], 1.5, T));
    save(); renderAnalysis();`);
  const goal = ev("goalTotal()"), cal = ev("totals(todayStr()).cal");
  ok(doc.getElementById("aCal").textContent === Math.round(cal).toLocaleString() && /of /.test(doc.getElementById("aGoal").textContent), "big number = calories eaten, of the goal");
  ok(new RegExp(Math.round(goal - cal).toLocaleString() + " to go").test(doc.getElementById("aChip").textContent) && doc.getElementById("aChip").classList.contains("ok"), "chip: kcal to go");
  const segs = [...doc.querySelectorAll("#aSeg i")];
  ok(segs.length === 2, "one bar segment per meal with food (2)");
  const legend = [...doc.querySelectorAll("#aMealTable .ana-lrow")].map(r => r.querySelector(".ana-ln").textContent);
  ok(legend.join(",") === "Breakfast,Dinner", "the legend names only meals with food: " + legend.join(","));
  ok(/Nothing logged yet: lunch, snacks/.test(doc.getElementById("aMealTable").textContent), "empty meals collapse to one line");
  ok(/Breakfast/.test(doc.getElementById("aSeg").getAttribute("aria-label")), "the bar has a text description");
  const cols = ev("Object.values(MEAL_SEG)");
  ok(new Set(cols).size === 6 && !cols.includes("#ffab3d") && cols.includes("#5aa2ff"), "six distinct colours: five meals plus Drinks in the water blue (the old four oranges are gone)");
  ok(doc.querySelectorAll("#aMacros .ana-mac").length === 3 && /Protein/.test(doc.getElementById("aMacros").textContent), "three macro rings");
  ok(doc.querySelectorAll("#aSplit .ana-srow").length === 2 && /Where today's calories came from/.test(doc.getElementById("aSplit").textContent), "today's calorie split against the goal split");
  const tops = [...doc.querySelectorAll("#aTop .ana-top b")].map(b => b.textContent).filter((x, i) => i % 2 === 0);
  ok(tops[0] === "Chicken breast" && tops.length === 3, "biggest contributors, largest first: " + tops.join(", "));
  ok(/8 oz/.test(doc.getElementById("aTop").textContent) && /1½ cups cooked/.test(doc.getElementById("aTop").textContent) && /3 large/.test(doc.getElementById("aTop").textContent), "amounts in each food's units");
  ok(/All nutrients/.test(doc.getElementById("view-analysis").textContent) && doc.getElementById("nutrTable").children.length > 0, "all nutrients still listed");
  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
