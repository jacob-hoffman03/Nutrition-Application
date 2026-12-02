/* Supplement timing (2026.12.01-k, js/supps.js).
   1. Only your saved supplements are ever suggested; with none, nothing is.
   2. Each one gets a slot (morning / midday / evening / night) and a meal from research rules,
      your habit (3+ logs at the same time), or your own "When to take" choice. Iron, caffeine,
      casein and melatonin keep their research timing.
   3. Notes from your data: protein gap today, the share of a nutrient your food gave over 7 days,
      creatine days taken, a fat-containing meal already eaten.
   4. Supplements ride along on breakfast–dinner meal ideas and log to Supplements when added.
   5. The Supplements sheet shows the plan with one-tap logging; the diary shows what's due. */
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
  w.alert = () => {}; w.confirm = () => true;

  console.log("1. nothing until you add your own");
  ev(`S.customFoods = [{n:"Oats", s:"1/2 cup dry (40 g)", g:40, cal:150, p:5, c:27, f:3, nutrs:[], kind:"food"}]; save();`);
  ok(ev(`suppPlan(todayStr()).none`) === true, "no saved supplements: no plan, no suggestions");
  ev(`renderDiary()`);
  ok(!d.querySelector(".supnext"), "the diary shows nothing for supplements");
  ev(`openSheet("supplements")`);
  ok(/Add the supplements and vitamins you take/.test($("sheetSmart").textContent) && !/Creatine|Vitamin D3/.test($("sheetSmart").textContent), "the Supplements sheet explains how to add yours, naming no products");
  ev(`closeSheet()`);

  ev(`(()=>{
    S.customFoods = [
      {n:"Oats", s:"1/2 cup dry (40 g)", g:40, cal:150, p:5, c:27, f:3, nutrs:[], kind:"food"},
      {n:"Chicken breast", s:"4 oz (113 g)", g:113, cal:120, p:26, c:0, f:1.5, nutrs:[], kind:"food"},
      {n:"Ground beef", s:"4 oz (112 g)", g:112, cal:280, p:19, c:0, f:22, nutrs:[], kind:"food"},
      {n:"Rice", s:"1 cup cooked (158 g)", g:158, cal:205, p:4, c:45, f:0.4, nutrs:[], kind:"food"},
      {n:"ON Creatine Monohydrate", s:"1 scoop (5 g)", g:5, cal:0, p:0, c:0, f:0, nutrs:[{n:"Creatine",amt:5,u:"g"}], kind:"supp", unit:"scoop"},
      {n:"Vitamin D3 50 mcg", s:"1 softgel", cal:0, p:0, c:0, f:0, nutrs:[{n:"Vitamin D",amt:50,u:"mcg"}], kind:"supp", unit:"softgel"},
      {n:"Sunshine drops", s:"1 dropper (mL)", cal:0, p:0, c:0, f:0, nutrs:[{n:"Vitamin D3",amt:25,u:"mcg"}], kind:"supp", unit:"dropper (mL)"},
      {n:"Kirkland Fish Oil 1000 mg", s:"1 softgel", cal:10, p:0, c:0, f:1, nutrs:[], kind:"supp", unit:"softgel"},
      {n:"Iron 18 mg", s:"1 tablet", cal:0, p:0, c:0, f:0, nutrs:[{n:"Iron",amt:18,u:"mg"}], kind:"supp", unit:"tablet"},
      {n:"Magnesium Glycinate", s:"2 capsules", cal:0, p:0, c:0, f:0, nutrs:[{n:"Magnesium",amt:200,u:"mg"}], kind:"supp", unit:"capsule"},
      {n:"Chelated Zinc 50 mg", s:"1 tablet", cal:0, p:0, c:0, f:0, nutrs:[{n:"Zinc",amt:50,u:"mg"}], kind:"supp", unit:"tablet"},
      {n:"Gold Standard Whey", s:"1 scoop (31 g)", g:31, cal:120, p:24, c:3, f:1.5, nutrs:[], kind:"supp", unit:"scoop"}
    ];
    S.goals.maintenance = 2600; S.goals.surplus = 300; S.goals.mode = "lean"; S.goals.protein = 170; S.goals.carbs = 330; S.goals.fat = 80;
    S.days = {};
    const F = n => S.customFoods.find(f=>f.n===n);
    for(let i = 10; i >= 1; i--){ const k = addDays(todayStr(), -i), dd = S.days[k] = emptyDay();
      dd.meals.breakfast.push(snapEntry(F("Oats"), 2)); dd.meals.lunch.push(snapEntry(F("Chicken breast"), 1.5), snapEntry(F("Rice"), 2));
      dd.meals.dinner.push(snapEntry(F("Ground beef"), 2), snapEntry(F("Rice"), 2));
      if(i <= 4){ const e = snapEntry(F("ON Creatine Monohydrate"), 1); e.t = new Date(k+"T21:15:00").getTime(); dd.meals.supplements.push(e);
                  const fe = snapEntry(F("Iron 18 mg"), 1); fe.t = new Date(k+"T21:30:00").getTime(); dd.meals.supplements.push(fe); }
    }
    save();
  })()`);

  console.log("2. where each one goes");
  const rule = n => ev(`suppRule(findFood(${JSON.stringify(n)})).key`);
  ok(rule("ON Creatine Monohydrate") === "creatine" && rule("Gold Standard Whey") === "protein" && rule("Kirkland Fish Oil 1000 mg") === "omega3", "recognized by name: creatine, protein powder, fish oil");
  ok(rule("Sunshine drops") === "vitd", "recognized by what's in it: a vitamin D dropper with no telling name");
  const plan = ev(`suppPlan(todayStr())`);
  const slot = n => plan.items.find(i => i.f.n === n);
  ok(ev(`suppFattiestMeal()`) === "dinner", "your fattiest meal is dinner (ground beef)");
  ok(slot("Vitamin D3 50 mcg").meal === "dinner" && slot("Vitamin D3 50 mcg").slot === "evening", "vitamin D goes with dinner, the meal with the most fat");
  ok(slot("Kirkland Fish Oil 1000 mg").meal === "dinner", "fish oil too");
  ok(slot("Magnesium Glycinate").slot === "night", "magnesium at night");
  ok(slot("Chelated Zinc 50 mg").slot === "evening", "zinc with dinner");
  ok(slot("ON Creatine Monohydrate").slot === "night" && slot("ON Creatine Monohydrate").src === "habit", "creatine follows your habit (4 logs around 9 pm)");
  ok(slot("Iron 18 mg").slot === "morning" && slot("Iron 18 mg").src === "research", "iron keeps its research timing (morning) despite night logs");
  ev(`findFood("Magnesium Glycinate").when = "midday"; save();`);
  ok(ev(`suppPlan(todayStr()).items.find(i=>i.f.n==="Magnesium Glycinate").slot`) === "midday", "your own When to take wins");
  ev(`delete findFood("Magnesium Glycinate").when; save();`);

  console.log("3. notes from your data");
  const vd = ev(`suppPlan(todayStr()).items.find(i=>i.f.n==="Vitamin D3 50 mcg")`);
  ok(vd.notes.some(n => /food gave 0% of your Vitamin D target over the last 7 days/.test(n)) && vd.prio === 2, "vitamin D: your food gave 0% over 7 days, so it ranks higher");
  const wh = ev(`suppPlan(todayStr()).items.find(i=>i.f.n==="Gold Standard Whey")`);
  ok(wh.gap === 170 && /170 g short of protein today; one serving adds 24 g/.test(wh.notes[0]), "protein powder: 170 g short today: " + wh.notes[0]);
  ok(/Taken 4 of the last 7 days/.test(ev(`suppPlan(todayStr()).items.find(i=>i.f.n==="ON Creatine Monohydrate").notes[0]`)), "creatine: taken 4 of the last 7 days");

  console.log("4. with meals");
  const forDinner = ev(`suppsForMeal("dinner", todayStr()).map(i=>i.f.n)`);
  ok(forDinner.indexOf("Vitamin D3 50 mcg") >= 0 && forDinner.indexOf("Kirkland Fish Oil 1000 mg") >= 0 && forDinner.indexOf("Chelated Zinc 50 mg") >= 0, "dinner carries D3, fish oil and zinc: " + forDinner.join(", "));
  ok(forDinner.indexOf("Iron 18 mg") < 0 && forDinner.indexOf("Gold Standard Whey") < 0, "never iron (away from meals) or protein powder");
  ev(`openSheet("dinner")`);
  const card = d.querySelector("#sheetSmart .mealidea");
  ok(card && /Supplement/.test(card.textContent) && /Vitamin D3 50 mcg/.test(card.textContent), "the dinner idea lists the supplements, tagged Supplement");
  card.querySelector(".mc-add").click();
  const sup = ev(`(S.days[todayStr()].meals.supplements||[]).map(e=>e.n)`), din = ev(`(S.days[todayStr()].meals.dinner||[]).map(e=>e.n)`);
  ok(sup.indexOf("Vitamin D3 50 mcg") >= 0 && din.indexOf("Vitamin D3 50 mcg") < 0 && din.length > 0, "adding the meal logs food to Dinner and supplements to Supplements");
  ok(ev(`suppsForMeal("dinner", todayStr()).length`) === 0, "taken today: not suggested again");

  console.log("5. the Supplements sheet and the diary");
  ev(`openSheet("supplements")`);
  ok(/Your supplement plan/.test($("sheetSmart").textContent) && /Morning/.test($("sheetSmart").textContent) && /Night/.test($("sheetSmart").textContent), "the sheet shows the plan by time of day");
  ok(d.querySelectorAll("#sheetSmart .sp-row.done").length >= 3, "taken ones show ✓");
  const plus = d.querySelector('#sheetSmart .sp-add[data-sp="Magnesium Glycinate"]');
  plus.click();
  ok(ev(`S.days[todayStr()].meals.supplements.some(e=>e.n==="Magnesium Glycinate")`), "+ logs it to Supplements");
  ok(!d.querySelector('#sheetSmart .sp-add[data-sp="Magnesium Glycinate"]'), "and the row turns to ✓");
  ev(`closeSheet(); renderDiary();`);
  const box = d.querySelector(".supnext");
  ok(!!box && (d.querySelectorAll(".sn-chip").length + d.querySelectorAll(".sn-later").length) >= 1, "the diary shows what's due or coming later: " + (box && box.textContent));
  ok(!!box && [...box.querySelectorAll(".sn-chip, .sn-later")].every(c => c.parentElement.classList.contains("sn-scroll") && c.closest(".sn-row")), "2026.12.02-o: chips sit in one swipeable row per label (they wrapped under it)");
  const chip = d.querySelector(".sn-chip");
  if(chip){ const nm = chip.dataset.sn; chip.click(); ok(ev(`S.days[todayStr()].meals.supplements.some(e=>e.n===${JSON.stringify(nm)})`), "tapping a due chip logs " + nm); }
  else ok(true, "(nothing due at this hour)");

  console.log("6. the form and the helper");
  ev(`$("newCustomBtn").click()`);
  [...d.querySelectorAll("#cKindChips .chip")].find(c => c.dataset.kind === "supp").click();
  $("cName").value = "Nordic Omega-3"; $("cName").dispatchEvent(new w.Event("input"));
  ok(/Auto: with a meal that has fat/.test($("cWhenNote").textContent), "the form explains the Auto timing: " + $("cWhenNote").textContent.slice(0, 60));
  [...d.querySelectorAll("#cWhenChips .chip")].find(c => c.dataset.w === "evening").click();
  $("cServ").value = "1 softgel"; $("cSave").click();
  ok(ev(`findFood("Nordic Omega-3").when`) === "evening", "When to take is saved with the supplement");
  const a = ev(`aiAnswer("what supplements should i take now").t`);
  ok(/Due now|Nothing due right now/.test(a) && /Already taken today/.test(a), "the helper answers from your plan: " + a.replace(/<[^>]+>/g, "").slice(0, 120));

  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
