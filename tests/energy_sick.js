/* Energy today and sick days (2026.12.03-c).
   1. Five faces drawn like the helper's, coloured red (Sick) → yellow (Okay) → green (Great).
      The tile's title is the reading: "Energy today" until you pick, then "Energy 4". A pick closes
      the drop-down; the same face again clears it.
   2. Sick is the one face that changes the day, and only when you pick it (an old "1" from before
      faces changes nothing). On a sick day: the goal is maintenance (carbs and fat trimmed, protein
      kept), the dial says "Sick day", Gain or lose's plan waits, water goes up, the overdue-meal
      nudge stays quiet, and meal ideas, the Foods day plan and the helper lean to easy foods and
      fluids from your own foods, with fried, spicy and fizzy foods dropped. Undo puts it back. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 80));

const SEED = `
  S.goals.profile = {sex:"male", age:30, heightIn:70, weightLb:170, bodyFat:0, waistIn:0, activityKey:"moderate", units:"imp"};
  S.goals.maintenance = 2600; S.goals.surplus = 300; S.goals.mode = "lean";
  S.goals.protein = 160; S.goals.carbs = 350; S.goals.fat = 80;
  const F = (n,s,cal,p,c,f)=>({n,s,cal,p,c,f,nutrs:[]});
  S.customFoods = [F("Chicken noodle soup","1 cup (245 g)",120,6,15,3.5), F("Saltine crackers","5 crackers (15 g)",63,1.4,11,1.3),
    F("Pepperoni pizza","1 slice (107 g)",298,13,34,12), F("Fried chicken","1 thigh (110 g)",330,22,11,22),
    F("Chicken breast","4 oz (113 g)",187,35,0,4), F("Jasmine rice","1 cup cooked (158 g)",205,4.3,45,0.4),
    F("Broccoli","1 cup (91 g)",31,2.5,6,0.3), F("Banana","1 medium (118 g)",105,1.3,27,0.4),
    F("Honey ginger tea","1 cup (240 g)",64,0,17,0), F("Eggs","1 large (50 g)",72,6.3,0.4,4.8), F("Sourdough toast","1 slice (50 g)",130,5,26,1)];
  const f = n => S.customFoods.find(x=>x.n===n), T = todayStr();
  S.days = {};
  for(let i=1;i<=12;i++){
    const k = addDays(T,-i), d = S.days[k] = emptyDay();
    const put = (m, n, q)=>d.meals[m].push(aiEntry(f(n), q, k));
    put("breakfast","Eggs",3); put("breakfast","Sourdough toast",2);
    if(i%2){ put("lunch","Pepperoni pizza",2); } else { put("lunch","Chicken breast",1.5); put("lunch","Jasmine rice",1.5); if(i%4===0) put("lunch","Broccoli",1); }
    if(i%3===0){ put("dinner","Fried chicken",2); put("dinner","Jasmine rice",1); } else { put("dinner","Chicken noodle soup",2); put("dinner","Saltine crackers",1); }
    if(i%2===0){ put("snacks","Banana",1); put("snacks","Honey ginger tea",1); }
  }
  save();`;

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
  ev(SEED); ev(`renderDiary()`);
  const card = () => $("energyCard"), faces = () => [...$("energyDots").querySelectorAll(".eface")];
  const T = ev(`todayStr()`);

  console.log("faces");
  ok(faces().length === 5 && faces().map(b => b.querySelector(".ef-l").textContent).join() === "Sick,Low,Okay,Good,Great", "five faces, Sick to Great: " + faces().map(b => b.textContent).join());
  const ec = faces().map(b => b.style.getPropertyValue("--ec").trim().toLowerCase());
  ok(ec[0] === ev(`CLR.bad`) && ec[2] === ev(`CLR.mid`) && ec[4] === ev(`CLR.good`) && ec[1] !== ec[0] && ec[3] !== ec[4], "coloured on the app's one scale, red → yellow → green: " + ec.join(" "));
  ok(faces().every(b => b.querySelector("svg .ef-f")) && !!faces()[3].querySelector('rect') && !!faces()[4].querySelector('path[d^="M34 62"]'), "drawn like the helper's face (its eyes and smiles)");
  ok(faces().every(b => /^\d of 5, \w+$/.test(b.getAttribute("aria-label")) && b.getAttribute("aria-pressed") === "false"), "each face is a labelled button");

  console.log("the title is the reading");
  ok($("energyHead").textContent === "Energy today" && $("energyLabel").textContent === "Not logged", "nothing picked: Energy today");
  card().querySelector(".dhead").click();
  ok(card().classList.contains("open"), "tap opens the drop-down");
  faces()[3].click();
  ok(ev(`S.days[todayStr()].energy`) === 4 && !ev(`S.days[todayStr()].sick`), "Good saves 4, no sick day");
  ok($("energyHead").textContent === "Energy 4" && card().dataset.lvl === "4" && card().style.getPropertyValue("--el").trim() === faces()[3].style.getPropertyValue("--ec").trim(), "the title reads Energy 4 and the icon takes the face's colour");
  ok(faces()[3].classList.contains("on") && faces()[3].getAttribute("aria-pressed") === "true" && $("energyDots").classList.contains("picked"), "the picked face is marked, the rest fade");
  await tick(520);
  /* 2026.12.12-a: with yesterday logged it stays open to show what yesterday says (tests/energy_week.js);
     with nothing to read it closes, as before */
  ok(card().classList.contains("open") && /yesterday/i.test($("energyWhy").textContent), "with yesterday logged, the drop-down stays open to read it");
  ev(`window.__keepDays = S.days; S.days = {}; save(); renderDiary();`);
  if(!card().classList.contains("open")) card().querySelector(".dhead").click();
  faces()[3].click();
  await tick(520);
  ok(!card().classList.contains("open") && ev(`S.diaryPanels.energy`) === 0, "with nothing about yesterday, the drop-down closes once you pick");
  ev(`S.days = window.__keepDays; save(); renderDiary();`);
  faces()[3].click();
  ok(ev(`S.days[todayStr()].energy`) === undefined && $("energyHead").textContent === "Energy today" && !card().dataset.lvl, "the same face again clears it");

  console.log("a 1 from before faces changes nothing");
  ev(`S.days[todayStr()].energy = 1; save(); renderDiary();`);
  ok(!ev(`daySick(todayStr())`) && ev(`dayDial(todayStr()).sur`) === 300, "energy 1 without picking Sick isn't a sick day");
  ev(`delete S.days[todayStr()].energy; save(); renderDiary();`);

  console.log("before: an ordinary day");
  const water0 = ev(`waterCalc(todayStr()).target`);
  ev(`overdueMeal = ()=>({m:"lunch", at:720}); renderNudge(true);`);
  ok($("nudgeBar").classList.contains("show"), "(an overdue lunch nudges on an ordinary day)");
  const lunch0 = ev(`mealIdeas("lunch", todayStr(), 4).map(m=>m.items.map(x=>x.f.n))`);
  ok(lunch0.some(m => m.indexOf("Pepperoni pizza") >= 0 || m.indexOf("Fried chicken") >= 0), "(ordinary ideas include pizza or fried chicken: " + JSON.stringify(lunch0) + ")");
  ok(ev(`dayPlan(todayStr()).K`) === 2900 && ev(`dayPlan(todayStr()).label`) === "Lean bulk", "(the day plan aims at 2,900 for a lean bulk)");

  console.log("Sick");
  faces()[0].click();
  ok(ev(`S.days[todayStr()].energy`) === 1 && ev(`S.days[todayStr()].sick`) === 1 && ev(`daySick(todayStr())`), "Sick saves 1 and marks the day");
  ok($("energyHead").textContent === "Energy 1" && $("energyLabel").textContent === "Sick day", "Energy 1 · Sick day");
  ok($("toast").style.display !== "none" && /Sick day/.test($("toastMsg").textContent) && $("toastBtn").textContent === "Undo", "a toast says what changed, with Undo: " + $("toastMsg").textContent);
  const dl = ev(`dayDial(todayStr())`);
  ok(dl.m === 2600 && dl.sur === 0 && dl.t === 2600 && ev(`dayGoal(todayStr())`) === 2600, "the surplus waits: today's goal is maintenance, 2,600: " + JSON.stringify(dl));
  const mg = ev(`dayMacGoals(todayStr())`), k = (2600 - 640) / (2900 - 640);
  ok(mg.p === 160 && mg.c === Math.round(350 * k) && mg.f === Math.round(80 * k), "protein stays, carbs and fat trimmed in proportion: " + JSON.stringify(mg));
  ok($("flagSur").textContent === "Sick day", "the dial says Sick day where the surplus line was");
  ok(/Sick day: your surplus waits/.test($("woBody").textContent), "Gain or lose: the surplus waits, fluids first");
  const wc = ev(`waterCalc(todayStr())`);
  ok(wc.target > water0 && wc.adds.some(a => a.k === "sick" && Math.round(a.ml) === Math.round(wc.baseMl * 0.12)), "water goes up one degree of fever's worth (+12%): " + water0 + " → " + wc.target);
  ev(`renderNudge(true)`);
  ok(!$("nudgeBar").classList.contains("show"), "no 'lunch is overdue' on a sick day");
  ok(/Surplus waits/.test($("energyNote").textContent) && /Only today/.test($("energyNote").textContent), "the Energy card lists what changed: " + $("energyNote").textContent);
  ok(/like Honey ginger tea, Chicken noodle soup, /.test($("energyNote").textContent), "with your easy foods, fluids first");

  console.log("sick-day meals, from your own foods");
  const ideas = ev(`mealIdeas("lunch", todayStr(), 4)`);
  const names = ideas.map(m => m.items.map(x => x.f.n));
  ok(ideas.length > 0 && names.every(m => m.indexOf("Pepperoni pizza") < 0 && m.indexOf("Fried chicken") < 0), "no pizza or fried chicken: " + JSON.stringify(names));
  ok(names[0].indexOf("Chicken noodle soup") >= 0 && /you've had this 8 times/.test(ideas[0].why), "soup leads: your soup and crackers (8 dinners) counts as a meal you repeat: " + ideas[0].why);
  ok(ev(`mealIdeas("lunch", todayStr(), 4)[0].items.every(x=>sickEase(x.f)>=1)`) && /^Sick day: /.test(ideas[0].why), "the first idea is all easy foods and says why: " + ideas[0].why);
  const bfast = ev(`mealIdeas("breakfast", todayStr(), 4).map(m=>m.items.map(x=>x.f.n))`);
  ok(bfast.length && bfast.every(m => m.every(n => ["Pepperoni pizza", "Fried chicken"].indexOf(n) < 0)), "breakfast ideas stay easy too: " + JSON.stringify(bfast));
  const dp = ev(`dayPlan(todayStr())`);
  ok(dp.sick && dp.label === "Sick day" && dp.K === 2600 && /^Sick day/.test(dp.why), "the Foods day plan is a sick day plan sized to maintenance: " + dp.label + " " + dp.K);
  const planNames = [].concat(...dp.meals.map(m => m.items.map(x => x.f.n)));
  ok(planNames.length && planNames.every(n => ["Pepperoni pizza", "Fried chicken"].indexOf(n) < 0), "and it leaves out the heavy foods: " + planNames.join(", "));
  const bp = dp.meals.find(m => m.slot === "breakfast");
  ok(bp && bp.items.some(x => x.f.n === "Eggs") && !bp.items.some(x => x.f.n === "Chicken breast"), "breakfast keeps your usual eggs, not chicken breast for its protein");
  ok(dp.meals.filter(m => m.slot !== "snacks").every(m => m.items.some(x => /soup|tea/i.test(x.f.n))), "every meal has soup or tea: fluids first");
  ok([].concat(...dp.meals.map(m => m.items)).filter(x => x.f.n === "Chicken noodle soup").every(x => x.serv <= 3) && dp.total.kcal >= 2600 * 0.8 && dp.total.kcal <= 2600, "about your usual amounts (no five bowls of soup), 80–100% of maintenance: " + Math.round(dp.total.kcal));
  ok(ev(`sickEase({n:"Rice cake", cal:35})`) === 1 && ev(`sickEase({n:"Chocolate chip cookie", cal:200})`) === -1 && ev(`sickEase({n:"Cookies & cream protein bar", cal:200, p:20})`) >= 0 && ev(`sickEase({n:"Ginger ale", cal:120})`) >= 1, "easy, heavy and in-between foods are told apart");
  ok(dp.meals.every(m => /^about [\d,]+ kcal planned for /.test(m.fit) || /^your usual amounts, [\d,]+ of the ~[\d,]+ kcal for \w+: eat what you can$/.test(m.fit)), "a plate under its share says both numbers: " + dp.meals.map(m => m.fit).join(" / "));
  ev(`openSheet("lunch")`); await tick();
  ok(/Sick day · easy meals for lunch/.test($("sheetSmart").textContent), "the Add food sheet says so");
  ev(`closeSheet()`);
  const ai = ev(`aiSuggest("what should i eat for lunch")`);
  ok(/sick day/.test(ai.t) && (ai.cards || []).length && ai.cards.every(c => c.items.every(x => ["Pepperoni pizza", "Fried chicken"].indexOf(x.f.n) < 0)), "the helper suggests easy meals: " + ai.t.replace(/<[^>]+>/g, ""));

  console.log("undo, and only the day you pick");
  $("toastBtn").click();
  ok(!ev(`daySick(todayStr())`) && ev(`S.days[todayStr()].energy`) === undefined && ev(`dayDial(todayStr()).sur`) === 300 && $("flagSur").textContent !== "Sick day", "Undo puts the day back");
  ev(`dayOffset = -1; renderDiary();`);
  faces()[0].click();
  const y = ev(`addDays(todayStr(),-1)`);
  ok(ev(`daySick("${y}")`) && ev(`dayDial("${y}").sur`) === 0 && !ev(`daySick(todayStr())`), "a past day can be marked; today stays as it is");
  ev(`dayOffset = 0; renderDiary();`);
  ok($("energyLabel").textContent === "Not logged · yesterday was a sick day" && ev(`dayDial(todayStr()).sur`) === 300, "today asks, gently, after a sick day");
  const t = ev(`talkFeel("i feel sick today", "tired", talkTopic("i feel sick today")).t`);
  ok(/tap <b>Sick<\/b> on Energy today/.test(t), "telling the helper you're sick points to the Sick face, and doesn't set it");
  ok(!ev(`daySick(todayStr())`), "…nothing is set for you");
  ok(/Sick/.test(ev(`infoContent("energy").b`)) && /Rennard/.test(ev(`infoContent("energy").b`)), "the info sheet explains Sick and the research");

  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
