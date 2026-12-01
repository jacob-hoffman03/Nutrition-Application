/* Meal builder (js/meals.js, 2026.11.30-g): whole meals put together from the
   foods you log. Pins:
   1. Only your own logged foods, never a built-in food you haven't used.
   2. Needs a few logged meals first; with too little data there are no ideas.
   3. Repeated meals are found; meals are also GROWN from foods you pair:
      chicken + rice (lunch) and rice + soy sauce (dinner) -> chicken + rice + soy sauce.
   4. Time of day: breakfast ideas use breakfast foods only.
   5. Portions (strict, 2026.11.30-h): exactly the amount you log most often at that
      meal, shown in the food's own units ("6 oz", "1½ cups cooked"); never resized.
      The calories left only rank ideas and say how a meal fits.
   8. Blank slate: nothing is suggested until you've logged your own meals, and the
      built-in food list never shows in search.
   9. Photos: a food's photo is saved once and shows on meal ideas and in the diary
      after the meal is added.
   6. A meal already eaten today drops down the list.
   7. The Add food sheet shows the ideas, ± changes a portion, Add meal logs every
      food with one Undo. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 80));

function boot() {
  const errors = [];
  const dom = new JSDOM(html, {
    url: "https://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) {
      w.addEventListener("error", e => errors.push(String(e.message)));
      w.localStorage.setItem("fuel.flags.v1", JSON.stringify({ zeroReset: 1, calcNet: 1 }));
    }
  });
  return { w: dom.window, errors };
}

/* foods and a month of meals: chicken+rice at lunch, tofu+rice+soy sauce at dinner,
   eggs+toast breakfasts, yogurt+berries breakfasts. Chicken, rice and soy sauce are
   never logged all together. */
const SEED = `
  const F = (n,s,cal,p,c,f)=>({n,s,cal,p,c,f,nutrs:[]});
  S.customFoods = [F("Chicken breast","4 oz (113 g)",187,35,0,4), F("Jasmine rice","1 cup cooked (158 g)",205,4.3,45,0.4),
    F("Soy sauce","1 tbsp (16 g)",9,1.3,0.8,0.1), F("Tofu","1/2 block (200 g)",180,20,4,10), F("Broccoli","1 cup (91 g)",31,2.5,6,0.3),
    F("Eggs","1 large (50 g)",72,6.3,0.4,4.8), F("Sourdough toast","1 slice (50 g)",130,5,26,1),
    F("Greek yogurt","1 cup (227 g)",130,23,9,0), F("Blueberries","1 cup (148 g)",84,1.1,21,0.5)];
  const f = n => S.customFoods.find(x=>x.n===n), T = todayStr();
  S.days = {};
  for(let i=1;i<=12;i++){
    const k = addDays(T,-i), d = S.days[k] = emptyDay();
    const put = (m, n, q)=>d.meals[m].push(aiEntry(f(n), q, k));
    if(i%2){ put("breakfast","Eggs",3); put("breakfast","Sourdough toast",2); } else { put("breakfast","Greek yogurt",1); put("breakfast","Blueberries",1); }
    put("lunch","Chicken breast",1.5); put("lunch","Jasmine rice",1.5); if(i%3===0) put("lunch","Broccoli",1);
    put("dinner","Tofu",1); put("dinner","Jasmine rice",1); put("dinner","Soy sauce",1);
  }
  save();`;

(async () => {
  const { w, errors } = boot();
  await tick();
  const ev = x => w.eval(x);

  console.log("not enough data");
  ok(errors.length === 0, "no script errors on boot (" + errors.join("; ") + ")");
  ok(ev("mealIdeas('lunch', todayStr(), 3).length") === 0, "no logged meals -> no ideas");
  const r0 = ev("aiAnswer('what should I eat for lunch')");
  ok(/More data needed/.test(r0.t), "the helper says more data is needed");

  ev(SEED);
  console.log("ideas from your own foods");
  const names = ideas => ideas.map(m => m.items.map(i => i.f.n));
  const lunch = ev("mealIdeas('lunch', todayStr(), 3)");
  ok(lunch.length >= 1, "lunch ideas appear once a few lunches are logged (" + lunch.length + ")");
  const allFoods = lunch.concat(ev("mealIdeas('dinner', todayStr(), 3)"), ev("mealIdeas('breakfast', todayStr(), 3)")).flatMap(m => m.items.map(i => i.f.n));
  ok(allFoods.every(n => ev("S.customFoods.some(f=>f.n===" + JSON.stringify(n) + ")")), "every food in every idea is one of your own");
  const grown = lunch.find(m => { const n = m.items.map(i => i.f.n); return n.includes("Chicken breast") && n.includes("Jasmine rice") && n.includes("Soy sauce"); });
  ok(!!grown, "chicken + rice + soy sauce is put together though never logged together: " + JSON.stringify(names(lunch)));
  ok(grown && grown.items[0].f.n === "Chicken breast" && grown.items[grown.items.length - 1].f.n === "Soy sauce", "the plate reads protein, carb, ..., sauce");
  ok(grown && /eat together/.test(grown.why), "the reason says it's built from foods you eat together");
  const anchors = lunch.map(m => m.anchor);
  ok(new Set(anchors).size === anchors.length, "one idea per main protein (variety)");

  console.log("time of day");
  const bf = ev("mealIdeas('breakfast', todayStr(), 3)");
  ok(bf.length >= 2, "two breakfast ideas");
  ok(bf.every(m => m.items.every(i => ["Eggs","Sourdough toast","Greek yogurt","Blueberries"].includes(i.f.n))), "breakfast ideas only use breakfast foods: " + JSON.stringify(names(bf)));
  ok(bf.some(m => /6 times for breakfast/.test(m.why)), "a breakfast you repeat says how often");

  console.log("portions: exactly what you log, in your units");
  ev(`S.goals.profile = Object.assign(S.goals.profile, {sex:"m", age:25, ageAsOf:todayStr(), heightIn:70, weightLb:165, activityKey:"moderate"}); commitGoals("t"); aiSetRate(0.5);`);
  const eggs = ev("mealIdeas('breakfast', todayStr(), 3)").find(m => m.items.some(i => i.f.n === "Eggs"));
  const egg = eggs && eggs.items.find(i => i.f.n === "Eggs"), toast = eggs && eggs.items.find(i => i.f.n === "Sourdough toast");
  ok(egg && egg.serv === 3 && egg.amt === "3 large" && toast.amt === "2 slices", "eggs and toast come in exactly as logged: " + (eggs && eggs.items.map(i => i.amt + " " + i.f.n).join(" + ")));
  const L = ev("mealIdeas('lunch', todayStr(), 3)");
  const B = ev("mbBudget('lunch', todayStr(), mbStats(mbBaskets()))");
  ok(B.K > 0 && B.P > 0, "a lunch budget comes from what's left of the goal (" + B.K + " kcal, " + B.P + " g)");
  const ch = L.find(m => m.items.some(i => i.f.n === "Chicken breast"));
  const chI = ch.items.find(i => i.f.n === "Chicken breast"), riceI = ch.items.find(i => i.f.n === "Jasmine rice");
  ok(chI.serv === 1.5 && chI.amt === "6 oz", "chicken is your logged 1.5 servings = 6 oz, not resized (" + chI.amt + ")");
  ok(riceI && riceI.amt === "1½ cups cooked", "rice reads in cups (" + (riceI && riceI.amt) + ")");
  ok(!ch.items.find(i => i.f.n === "Soy sauce") || ch.items.find(i => i.f.n === "Soy sauce").amt === "1 tbsp", "sauce comes in at your amount (1 tbsp)");
  ok(/fits|leaves about|more than/.test(ch.fit), "the fit line says how it sits against what's left: " + ch.fit);
  ev("S.goals.maintenance = 0; S.goals.surplus = 0;");
  const plain = ev("mealIdeas('lunch', todayStr(), 3)").find(m => m.items.some(i => i.f.n === "Chicken breast"));
  ok(plain && plain.items.find(i => i.f.n === "Chicken breast").serv === 1.5 && /amounts you usually log/.test(plain.fit), "no goal -> the amounts you usually log");
  ev(`commitGoals("t"); aiSetRate(0.5);`);
  ok(ev(`fmtAmount({n:"x", s:"1/2 cup dry (40 g)"}, 1)`) === "½ cup dry" && ev(`fmtAmount({n:"x", s:"4 oz (113 g)"}, 2)`) === "8 oz" && ev(`fmtAmount({n:"x", s:"1 tortilla (45 g)"}, 2)`) === "2 tortillas",
    "amounts read in the food's units (½ cup dry, 8 oz, 2 tortillas)");

  console.log("new combinations");
  ev(`(()=>{ const f = n => S.customFoods.find(x=>x.n===n); S.customFoods.push({n:"Salmon",s:"4 oz (113 g)",cal:233,p:25,c:0,f:14,nutrs:[]});
    for(let i=13;i<=16;i++){ const k = addDays(todayStr(),-i), d = S.days[k] = emptyDay(); d.meals.dinner.push(aiEntry(S.customFoods.find(x=>x.n==="Salmon"),1,k), aiEntry(f("Broccoli"),1,k)); } save(); })()`);
  const dn = ev("mealIdeas('dinner', todayStr(), 3)");
  const nw = dn.find(m => m.isNew);
  ok(nw && nw.items.some(i => i.f.n === "Salmon") && nw.items.some(i => i.f.n === "Jasmine rice") && /never together yet/.test(nw.why),
    "one idea pairs foods you eat but never together (salmon + rice): " + JSON.stringify(dn.map(m => (m.isNew ? "NEW " : "") + m.items.map(i => i.f.n).join("+"))));

  console.log("already eaten today");
  const topBefore = ev("mealIdeas('breakfast', todayStr(), 3)")[0].items.map(i => i.f.n).sort().join("+");
  ev(`(()=>{ const T = todayStr(); S.days[T] = emptyDay(); const top = mealIdeas('breakfast', T, 1)[0]; top.items.forEach(it=>S.days[T].meals.breakfast.push(aiEntry(it.f, it.serv, T))); save(); })()`);
  const topAfter = ev("mealIdeas('breakfast', todayStr(), 3)")[0].items.map(i => i.f.n).sort().join("+");
  ok(topBefore !== topAfter, "the breakfast you already ate today drops down (" + topBefore + " -> " + topAfter + ")");

  console.log("helper uses only your foods");
  let r = ev("aiAnswer('how many calories in a big mac')");
  ok(/isn't one of your saved foods/.test(r.t), "a built-in food you never logged is not looked up");
  r = ev("aiAnswer('what should I eat for dinner')");
  ok(r.cards && r.cards.length && r.cards[0].type === "log" && r.cards[0].items.length >= 2 && r.cards[0].note, "the helper suggests whole meals with a reason");

  console.log("the Add food sheet");
  ev("openSheet('lunch')");
  await tick(60);
  const doc = w.document;
  ok(/Meals for lunch/.test(doc.getElementById("sheetSmart").textContent) && doc.querySelectorAll("#sheetSmart .mealidea").length >= 1, "Add food shows Meals for lunch");
  ok(!/Fill the gap/.test(doc.getElementById("sheetSmart").textContent), "the single-food Fill the gap rows are gone");
  const card = doc.querySelector("#sheetSmart .mealidea");
  const before = card.querySelector(".mc-n small").textContent;
  card.querySelector('[data-ms="+"]').click();
  const after = doc.querySelector("#sheetSmart .mealidea .mc-n small").textContent;
  ok(before !== after, "± changes a portion, shown in its units (" + before + " -> " + after + ")");
  const n0 = ev("(S.days[todayStr()].meals.lunch||[]).length");
  const k = ev("sheetMealIdeas[0].items.length");
  doc.querySelector("#sheetSmart .mealidea .mc-add").click();
  ok(ev("(S.days[todayStr()].meals.lunch||[]).length") === n0 + k, "Add meal logs every food in it (" + k + ")");
  ok(!doc.getElementById("sheet").classList.contains("open") && /Logged lunch/.test(doc.getElementById("toastMsg").textContent), "the sheet closes with a Logged toast");
  doc.getElementById("toastBtn").click();
  ok(ev("(S.days[todayStr()].meals.lunch||[]).length") === n0, "one Undo takes the whole meal back off");
  console.log("photos follow the food");
  const IMG = "data:image/jpeg;base64,QUJD";
  ev(`setFoodPhoto("Chicken breast", ${JSON.stringify(IMG)}); save();`);
  ok(ev(`foodPhoto("Chicken breast")`) === IMG && ev(`S.customFoods.find(f=>f.n==="Chicken breast").img`) === IMG, "a photo is saved on the food itself");
  ev("openSheet('lunch')"); await tick(60);
  const withPhoto = [...doc.querySelectorAll("#sheetSmart .mealidea")].find(c => /Chicken breast/.test(c.textContent));
  ok(withPhoto && withPhoto.querySelector('.mc-th img') && withPhoto.querySelector('.mc-th img').getAttribute("src") === IMG, "the meal idea shows the food's photo");
  const n1 = ev("(S.days[todayStr()].meals.lunch||[]).length");
  const ci = [...doc.querySelectorAll("#sheetSmart .mealidea")].indexOf(withPhoto);
  withPhoto.querySelector(".mc-add").click();
  const added = ev("(S.days[todayStr()].meals.lunch||[]).slice(" + n1 + ").find(e=>e.n==='Chicken breast')");
  ok(added && ev("entryImg(S.days[todayStr()].meals.lunch.find(e=>e.n==='Chicken breast'))") === IMG, "after adding the meal, the diary entry shows the photo");
  ok(doc.querySelector("#meals .lthumb img") && doc.querySelector("#meals .lthumb img").getAttribute("src") === IMG, "and the diary row draws it");
  ev(`setFoodPhoto("Banana bread", ${JSON.stringify(IMG)})`);
  ok(ev(`S.foodPhotos["Banana bread"]`) === IMG && ev(`entryImg({n:"Banana bread"})`) === IMG, "a food that isn't saved keeps its photo by name");

  console.log("blank slate");
  ev(`openSheet('lunch'); [...document.querySelectorAll("#sheetTabs .segtab")].find(t=>t.dataset.t==="custom").click(); renderSheetResults("big mac");`);
  ok(doc.querySelectorAll("#sheetResults .arow2").length === 0 && !/Verified foods/.test(doc.getElementById("sheetResults").textContent) && /Create/.test(doc.getElementById("sheetResults").textContent),
    "searching a built-in food shows no rows, just Create it");
  ev(`renderSheetResults("jasmine")`);
  ok(/Jasmine rice/.test(doc.getElementById("sheetResults").textContent), "searching finds your own foods");
  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");

  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
