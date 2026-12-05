/* Drinks (2026.12.04-f): the Water panel grew into Drinks — water, caffeine and alcohol from
   everything you log, checked against your body, sleep, training and goals. Drinks save like
   foods (kind "drink": type, volume, caffeine, ABV) and log to their own Drinks slot. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 80));
const near = (a, b, t) => Math.abs(a - b) <= (t == null ? 0.05 : t);

(async () => {
  const errors = [], alerts = [];
  const dom = new JSDOM(html, {
    url: "https://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) {
      w.addEventListener("error", e => errors.push(String(e.message)));
      w.localStorage.setItem("fuel.flags.v1", JSON.stringify({ zeroReset: 1, calcNet: 1, snap1: 1, liq1: 1 }));
      w.alert = m => alerts.push(String(m));
      w.confirm = () => true;
    }
  });
  const w = dom.window, d = w.document;
  await tick();
  const ev = x => w.eval(x), $ = id => d.getElementById(id), J = JSON.stringify;
  ok(typeof $("drinkAdd").onclick === "function" && $("dkCafV").textContent !== "", "on load the Drinks card is drawn (the diary redraws once drinks.js is in)");
  ev(`S.days = {}; S.customFoods = []; S.favorites = []; S.exercises = []; S.goals.maintenance = 2600; S.goals.surplus = 0;
      S.goals.profile.sex = "m"; S.goals.profile.weightLb = 176; S.goals.profile.activityKey = "moderate"; S.goals.bedtime = "23:00";
      dayOffset = 0; save(); renderDiary();`);
  const T = ev("todayStr()"), Y = ev("addDays(todayStr(),-1)");
  const ent = o => J(Object.assign({ id: "x" + Math.random().toString(36).slice(2), qty: 1, cal: 0, p: 0, c: 0, f: 0 }, o));
  const put = (ds, m, o) => ev(`(()=>{ const k=${J(ds)}; if(!S.days[k]) S.days[k]=emptyDay(); (S.days[k].meals.${m} || (S.days[k].meals.${m} = [])).push(${ent(o)}); save(); })()`);

  console.log("what kind of drink");
  const dt = o => ev(`drinkType(${J(o)})`);
  ok(dt({ n: "Celsius" }) === "energy" && dt({ n: "Red Bull" }) === "energy" && dt({ n: "Iced latte" }) === "coffee" && dt({ n: "Green tea" }) === "coffee", "energy drinks and coffee/tea by name");
  ok(dt({ n: "Protein shake" }) === "shake" && dt({ n: "Sparkling water" }) === "water" && dt({ n: "Orange juice" }) === "soft", "shakes, water and juice");
  ok(dt({ n: "IPA" }) === "alcohol" && dt({ n: "Margarita" }) === "alcohol" && dt({ n: "Red wine" }) === "alcohol", "beer, cocktails and wine are alcohol");
  ok(dt({ n: "Ginger ale" }) !== "alcohol" && dt({ n: "Root beer" }) !== "alcohol" && dt({ n: "Non-alcoholic beer" }) !== "alcohol", "ginger ale, root beer and NA beer aren't alcohol");
  ok(dt({ n: "Beer-battered fish" }) === null && dt({ n: "Vodka sauce" }) === null && dt({ n: "Coffee cake" }) === null && dt({ n: "Energy bar" }) === null, "foods named after drinks aren't drinks");
  ok(dt({ n: "Morning cup", kind: "drink", dt: "coffee" }) === "coffee" && dt({ n: "Ginger beer", kind: "drink", dt: "soft" }) === "soft", "the type you saved wins over the name");
  ok(ev(`hyIsAlc({n:"Beer-battered fish"})`) === false && ev(`hyIsAlc({n:"Root beer"})`) === false && ev(`hyIsAlc({n:"Corona", abv:4.6})`) === true, "the water math's alcohol check skips the same foods (it used to count them)");

  console.log("caffeine: the label, your number, or a typical amount");
  const caf = o => { const r = ev(`drinkCaf(${ent(o)})`); return r ? r.mg : 0; };
  ok(caf({ n: "Coffee", s: "8 fl oz" }) === 95 || caf({ n: "Coffee", s: "8 fl oz" }) === 96, "8 oz brewed coffee ≈ 96 mg (USDA): " + caf({ n: "Coffee", s: "8 fl oz" }));
  ok(caf({ n: "Red Bull", mlS: 250 }) === 80 && near(caf({ n: "Monster", s: "16 fl oz" }), 160, 2), "Red Bull 80 mg, Monster 160 mg");
  ok(caf({ n: "Double espresso" }) === 128 && caf({ n: "Latte", s: "16 fl oz" }) === 128 && caf({ n: "Latte", s: "12 fl oz" }) === 64, "espresso by the shot: a double 128, a 16 oz latte two shots, a 12 oz one");
  ok(near(caf({ n: "Green tea", s: "8 fl oz" }), 28, 1) && near(caf({ n: "Coke", s: "12 fl oz" }), 34, 2), "green tea ≈ 28, cola ≈ 34");
  ok(caf({ n: "Decaf coffee", s: "8 fl oz" }) === 0 && caf({ n: "Chamomile tea" }) === 0 && caf({ n: "Coffee cake" }) === 0, "decaf, herbal tea and coffee cake: none");
  ok(caf({ n: "Coffee", s: "8 fl oz", nutrs: [{ n: "Caffeine", amt: 140, u: "mg" }] }) === 140, "a label's number wins");
  ok(caf({ n: "Cold brew", s: "16 fl oz", caf: 205 }) === 205 && caf({ n: "Coffee", s: "8 fl oz", caf: 0 }) === 0, "the number saved on the drink wins; 0 means none");
  ok(caf({ n: "C4 Pre-workout", kind: "supp" }) === 200, "a pre-workout scoop ≈ 200 mg");
  ok(ev(`drinkCaf(${ent({ n: "Coffee", s: "8 fl oz" })}).est`) === true && ev(`drinkCaf(${ent({ n: "Coffee", caf: 100 })}).est`) === false, "typical amounts are marked as estimates");

  console.log("alcohol: US standard drinks (14 g)");
  const std = o => { const r = ev(`drinkAlc(${ent(o)})`); return r ? r.std : 0; };
  ok(near(std({ n: "Beer", s: "12 fl oz" }), 1, 0.02) && near(std({ n: "Red wine", s: "5 fl oz" }), 1, 0.02) && near(std({ n: "Vodka shot", s: "1.5 fl oz" }), 1, 0.02), "12 oz beer, 5 oz wine, 1.5 oz spirits: one drink each");
  ok(near(std({ n: "IPA", mlS: 473, abv: 7 }), 1.87, 0.02), "a 16 oz 7% IPA: 1.9 drinks (from its volume and ABV)");
  ok(near(std({ n: "Margarita" }), 1.5) && near(std({ n: "Long Island iced tea" }), 3) && near(std({ n: "Beer", s: "12 fl oz", qty: 3 }), 3, 0.05), "cocktails by their usual pour; 3 beers, 3 drinks");
  ok(std({ n: "Ginger ale", s: "12 fl oz" }) === 0, "ginger ale has none");

  console.log("one alcohol count for the whole app");
  put(T, "drinks", { n: "Beer", s: "12 fl oz", qty: 2, cal: 300, c: 26, p: 3 });
  ok(near(ev(`alcData(S.days[todayStr()]).std`), 2, 0.05), "alcData counts drinks you log (it only saw the old tally before)");
  ok(near(ev(`hyDay(todayStr()).alcStd`), 2, 0.05) && ev(`waterCalc(todayStr()).adds.some(a=>a.k==="alc" && Math.round(a.ml)===280)`), "water adds 140 mL per drink, once");
  ok(ev(`hyDay(todayStr()).drinkOz`) === 0, "beer doesn't count toward water");
  ev(`S.days[todayStr()].alc = {shot:1, beer:0, cocktail:0}; save();`);
  ok(near(ev(`alcData(S.days[todayStr()]).std`), 3, 0.05), "an old tally still adds on top");
  ev(`delete S.days[todayStr()].alc; save();`);
  ok(ev(`woAlcPen(todayStr(), 80).pts`) === 0 && near(ev(`woAlcPen(todayStr(), 80).std`), 2, 0.05), "recovery reads the logged beers (2 drinks at 80 kg = 0.35 g/kg: no points)");
  put(T, "drinks", { n: "Vodka shot", s: "1.5 fl oz", qty: 4 });
  ok(ev(`woAlcPen(todayStr(), 80).pts`) === 10, "6 drinks at 80 kg (1.05 g/kg) cost 10 recovery points");
  const a = ev(`alcDay(todayStr())`);
  ok(near(a.std, 6, 0.1) && a.lim.binge === 5 && a.lim.day === 2 && a.lim.week === 15, "alcDay: 6 drinks, men's limits (2 a day, 5 a binge, 15 a week)");
  ok(a.hrv === 39 && near(a.gkg, 1.05, 0.03) && a.fatigue > 0 && near(a.waterOz, 6 * 140 / 29.5735, 0.2), "…1.05 g/kg: HRV −39% band, tomorrow's fatigue, +water");
  ev(`S.goals.profile.sex = "f"; save();`);
  ok(ev(`alcDay(todayStr()).lim.binge`) === 4 && ev(`alcDay(todayStr()).lim.week`) === 8, "women's limits: 4 a binge, 8 a week");
  ev(`S.goals.profile.sex = "m"; S.days = {}; save();`);

  console.log("caffeine and your bedtime");
  const at = (ds, h, m) => ev(`new Date(${J(ds)}+"T00:00:00").getTime()`) + (h * 60 + (m || 0)) * 60000;
  put(Y, "drinks", { n: "Coffee", s: "8 fl oz", t: at(Y, 9) });
  put(Y, "drinks", { n: "Coffee", s: "8 fl oz", t: at(Y, 16) });
  put(Y, "drinks", { n: "Celsius", s: "12 fl oz", t: at(Y, 11) });
  let c = ev(`cafDay(${J(Y)})`);
  ok(near(c.mg, 96 + 96 + 199, 3) && c.bed.src === "you" && c.bed.h === 23, "three doses ≈ 391 mg, bedtime 11 pm (your setting)");
  ok(c.late.length === 2 && c.late.some(x => x.n === "Coffee") && c.late.some(x => x.n === "Celsius"), "a 4 pm coffee (inside 8.8 h of bed) and an 11 am Celsius (inside 13.2 h) are late; the 9 am coffee isn't");
  ok(ev(`dkMsClock(${c.coffeeBy})`) === "2:10 PM" && ev(`dkMsClock(${c.bigBy})`) === "9:50 AM", "last coffee by 2:10 PM, a big dose by 9:50 AM");
  ok(ev(`cafLate(${J(c.list[2])}, ${J(Y)})`) === true && ev(`cafLate(${J(c.list[0])}, ${J(Y)})`) === false, "the fatigue model uses the same cut-offs");
  ev(`S.goals.bedtime = "01:00"; save();`);
  ok(ev(`dkBed(${J(Y)}).h`) === 25 && ev(`cafDay(${J(Y)}).late.length`) === 0 && ev(`dkMsClock(cafDay(${J(Y)}).coffeeBy)`) === "4:10 PM", "a 1 am bedtime: nothing was late, and the coffee cut-off is 4:10 PM");
  ev(`delete S.goals.bedtime; save();`);
  ok(ev(`dkBed(${J(Y)}).src`) === "default" && ev(`dkBed(${J(Y)}).h`) === 23, "no setting and no Apple Health: 11 pm");
  ev(`localStorage.setItem("fuel.health.v1", JSON.stringify({v:1, days:Object.fromEntries([0,1,2,3,4].map(i=>[addDays(${J(Y)},-i), {slp:7, bed:[23.5,24,24.25,23.75,24.5][i]}])), workouts:[]})); hlTouch();`);
  ok(ev(`dkBed(${J(Y)}).src`) === "health" && ev(`dkBed(${J(Y)}).h`) === 24 && ev(`dkBed(${J(Y)}).n`) === 5, "Apple Health: the middle of your last nights (midnight)");
  ev(`localStorage.removeItem("fuel.health.v1"); hlTouch(); S.goals.bedtime = "23:00"; save();`);
  const wk = ev(`cafWeek(${J(T)})`);
  ok(wk.withCaf === 1 && wk.ok === 0 && wk.n === 1, "7 days: 1 day with caffeine, 0 on track (it had late doses)");

  console.log("water from workouts");
  ev(`S.days = {}; save();`);
  const base = ev(`waterCalc(todayStr()).target`);
  ev(`(()=>{ const k=todayStr(); S.days[k]=emptyDay(); S.days[k].workouts=[{id:"w1", k:"c", n:"Run", dur:60, t:"07:00"}]; save(); })()`);
  const wc = ev(`waterCalc(todayStr())`), wa = wc.adds.find(x => x.k === "workout");
  ok(wa && near(wa.ml, 500 * (176 * 0.45359237 / 75), 2) && /60 min/.test(wa.label), "an hour's run adds 0.5 L scaled to 80 kg (≈532 mL): " + (wa && Math.round(wa.ml)));
  ok(wc.target > base, "and the target goes up: " + base + " → " + wc.target + " cups");
  ev(`S.days[todayStr()].workouts.push({id:"w2", k:"c", n:"Ride", dur:240, t:"12:00"}); save();`);
  ok(near(ev(`waterCalc(todayStr()).adds.find(x=>x.k==="workout").ml`), 1500, 0.5), "capped at 1.5 L a day");
  ev(`S.days = {}; save(); renderDiary();`);

  console.log("save a drink like a food");
  ev(`openSheet("drinks")`); await tick();
  ok(ev(`sheetTab`) === "drinks" && d.querySelector('#sheetTabs .segtab.sel').dataset.t === "drinks" && $("sheetTitle").textContent === "Add drink", "+ on Drinks opens the add sheet on the Drinks tab");
  ok(/No drinks yet/.test($("sheetResults").textContent) && $("sheetCreate").textContent === "+ Create new drink", "nothing saved yet: it says so, and offers to create one");
  $("sheetCreate").click(); await tick();
  ok($("csheet").classList.contains("open") && d.querySelector('#cKindChips .chip.sel').dataset.kind === "drink" && $("cDrinkSec").style.display === "" && $("cVolChips").style.display === "none", "Create new drink opens the form as a Drink, measured by volume");
  ok($("cServ").value === "12 fl oz" && near(+$("cMl").value, 12, 0.01) && $("cCookSec").style.display === "none" && $("cFoodNutrSec").style.display === "", "it starts as a 12 fl oz can with Nutrition Facts, no raw/cooked");
  const typeIn = (id, v) => { $(id).value = v; $(id).dispatchEvent(new w.Event("input", { bubbles: true })); };
  typeIn("cName", "Celsius");
  ok(d.querySelector("#cDtChips .chip.sel").dataset.dt === "energy" && /about 199 mg|about 200 mg/.test($("cCafHint").textContent), "the name picks Energy and shows the typical caffeine: " + $("cCafHint").textContent);
  typeIn("cCaf", "200"); typeIn("cCal", "10");
  $("cSave").click(); await tick();
  let cel = ev(`S.customFoods.find(f=>f.n==="Celsius")`);
  ok(cel && cel.kind === "drink" && cel.dt === "energy" && cel.caf === 200 && near(cel.mlS, 354.9, 0.2) && cel.g > 350, "saved: kind drink, Energy, 200 mg, 355 mL (and its grams)");
  ok(ev(`sheet.classList.contains("open")`) && /Energy drinks/.test($("sheetResults").textContent) && /Celsius/.test($("sheetResults").textContent), "back on the Drinks tab, Celsius sits under Energy drinks");

  /* a beer whose calories are too low for its alcohol */
  $("sheetCreate").click(); await tick();
  typeIn("cName", "Hazy IPA");
  ok(d.querySelector("#cDtChips .chip.sel").dataset.dt === "alcohol" && $("cAbvSec").style.display === "" && $("cAbv").value === "6.5", "an IPA: Alcohol, with 6.5% filled in");
  typeIn("cServ", "16 fl oz");
  ok(near(+$("cMl").value, 16, 0.01) && /1\.7 standard drinks/.test($("cDrinkNote").textContent), "16 fl oz: the volume follows the serving, and it says 1.7 standard drinks: " + $("cDrinkNote").textContent);
  typeIn("cCal", "100");
  let asked = "";
  w.confirm = m => { asked = String(m); return false; };
  $("cSave").click(); await tick();
  ok(/from the alcohol alone/.test(asked) && !ev(`S.customFoods.some(f=>f.n==="Hazy IPA")`), "100 kcal can't be right for 24 g of alcohol (170 kcal): it asks first");
  w.confirm = () => true;
  typeIn("cCal", "240"); typeIn("fCarb", "18");
  $("cSave").click(); await tick();
  const ipa = ev(`S.customFoods.find(f=>f.n==="Hazy IPA")`);
  ok(ipa && ipa.dt === "alcohol" && ipa.abv === 6.5 && ev(`foodIssues(S.customFoods.find(f=>f.n==="Hazy IPA")).length`) === 0, "240 kcal saves, and the data check counts the alcohol's calories (no false \"doesn't match\")");

  /* edit brings it all back */
  ev(`closeSheet(); editCustomFood("Hazy IPA")`); await tick();
  ok(d.querySelector('#cKindChips .chip.sel').dataset.kind === "drink" && d.querySelector("#cDtChips .chip.sel").dataset.dt === "alcohol" && $("cAbv").value === "6.5" && $("cDrinkSec").style.display === "", "editing opens it as a Drink with its type and ABV");
  ev(`closeCustom()`);

  console.log("logging lands in Drinks");
  ev(`openSheet("breakfast"); openDetail(findFood("Celsius"))`); await tick();
  ok(ev(`dMeal`) === "drinks" && [...d.querySelectorAll("#dMeals .micon span")].map(x => x.textContent).join(",") === "Drinks,Breakfast,Lunch,Dinner,Snacks", "a drink defaults to Drinks, even from Breakfast, and can still go to a meal");
  ev(`S.customFoods.push({n:"Banana", s:"1 medium", g:118, cal:105, p:1, c:27, f:0, kind:"food"}); save(); openSheet("drinks"); openDetail(findFood("Banana"))`); await tick();
  ok(ev(`dMeal`) === "snacks" && ![...d.querySelectorAll("#dMeals .micon span")].some(x => x.textContent === "Drinks"), "a banana picked from Drinks goes to Snacks; foods don't get a Drinks slot");
  ev(`closeSheet()`);
  ev(`openSheet("breakfast"); quickLog(findFood("Celsius")); closeSheet();`); await tick();
  ok(ev(`S.days[todayStr()].meals.drinks.length`) === 1 && ev(`S.days[todayStr()].meals.breakfast.length`) === 0, "one-tap re-log puts it in Drinks");
  const e0 = ev(`S.days[todayStr()].meals.drinks[0]`);
  ok(e0.dt === "energy" && e0.caf === 200 && e0.kind === "drink" && e0.mlS > 0, "the entry keeps its type, caffeine and volume");

  console.log("the Drinks card");
  ev(`S.diaryPanels.water = 1; syncDiaryPanels(); renderDiary();`);
  const wcard = $("waterCard");
  ok(wcard.querySelector(".mlbl").textContent === "Drinks" && $("drinkAdd") && wcard.classList.contains("open"), "the header says Drinks, with a +");
  ok(/^200/.test($("dkCafV").textContent) && /mg/.test($("dkCafV").textContent) && near(parseFloat($("dkCafFill").style.width), 50, 0.5), "Caffeine meter: 200 mg, half of 400");
  ok(/^0/.test($("dkAlcV").textContent) && /^\d+/.test($("dkWaterV").textContent), "Alcohol 0, Water filled in");
  ok(near(ev(`fluidOz(todayStr())`), 12, 0.1), "the Celsius counts 12 oz toward water");
  /* 2026.12.04-g: under the meters, what you logged as ordinary log rows: no groups, chips or nudge */
  const rows = [...wcard.querySelectorAll("#drinkList > .logrow")];
  ok(rows.length === 1 && rows[0].querySelector(".nmt").textContent === "Celsius" && /12 fl oz · 200 mg caffeine/.test(rows[0].querySelector(".nmsub").textContent) && rows[0].querySelector(".kc").textContent === "10" && rows[0].querySelector('.logdel[data-m="drinks"]'), "a logged drink is a food-style row: name, amount · caffeine, kcal, ×");
  ok(!wcard.querySelector(".dkg, .dkgh, #drinkQuick, #drinkNudge, #bottleRow, #bottleMgr, #waterUndo"), "no type groups, chips, nudge line or bottle buttons on the card");
  ev(`S.days[todayStr()].meals.drinks.push(buildEntry(findFood("Hazy IPA"), 1)); save(); renderDiary();`);
  ok(/^1\.7/.test($("dkAlcV").textContent) && /16 fl oz · 1\.7 drinks/.test(wcard.querySelectorAll("#drinkList > .logrow")[1].textContent), "the IPA row says 1.7 drinks and the Alcohol meter reads 1.7");
  ev(`S.days[todayStr()].meals.drinks.pop(); save(); renderDiary();`);
  wcard.querySelector('#drinkList .logdel').click();
  ok(ev(`S.days[todayStr()].meals.drinks.length`) === 0 && /Removed Celsius/.test($("toastMsg").textContent), "× removes a drink, with Undo");
  $("toastBtn").click();
  ok(ev(`S.days[todayStr()].meals.drinks.length`) === 1, "…and Undo puts it back");
  ok(d.querySelectorAll("#meals > .card.mealcard:not(#waterCard)").length === 3 && !d.querySelector('#meals .msec[data-sec="drinks"]'), "the meal panels are unchanged: Drinks isn't a sixth meal section");
  ok(near(ev(`totals(todayStr()).cal`), 10, 0.01), "a drink's calories count in the day");
  put(T, "breakfast", { n: "Coffee", s: "8 fl oz" });
  ev(`renderDiary()`);
  ok(/Also counted: Coffee \(Breakfast\)/.test($("drinkList").textContent) && /^29[56]/.test($("dkCafV").textContent), "a coffee logged at breakfast still counts: 296 mg");
  ev(`openDrinksInfo()`);
  ok(d.querySelector("#infoBody .irow.dknow") && /Last coffee by|caffeine|bed/i.test(d.querySelector("#infoBody .irow.dknow").textContent), "the tip that used to sit on the card leads the (i) sheet: " + (d.querySelector("#infoBody .irow.dknow") || {}).textContent);
  if(typeof closeInfo === "function") ev(`closeInfo()`); else ev(`document.getElementById("infoSheet").classList.remove("open")`);

  $("drinkAdd").click(); await tick();
  ok(wcard.classList.contains("open") && ev(`sheet.classList.contains("open")`) && ev(`sheetTab`) === "drinks", "+ opens the Drinks tab without folding the card");
  ev(`closeSheet()`);
  ev(`S.diaryPanels.water = 0; syncDiaryPanels(); renderDiary();`);
  ok(!wcard.classList.contains("open") && $("drinkBadge").classList.contains("on") && $("drinkBadge").textContent === "1", "folded, the cup is badged with the 1 drink inside");

  console.log("the Drinks sheet");
  $("waterInfo").click(); await tick();
  ok($("infoTitle").textContent === "Drinks" && $("dkBedIn") && $("dkBedIn").value === "23:00", "(i) opens Drinks, with your bedtime");
  const ib = $("infoBody").textContent;
  ok(/29[56] mg today/.test(ib) && /a coffee by 2:10 PM/.test(ib) && /239–479 mg/.test(ib), "today's caffeine, your last-coffee time, and 3–6 mg/kg at your weight (80 kg): " + ib.slice(0, 400));
  const src = $("infoBody").querySelector("details.isrc");
  ok(src && /Gardiner/.test(src.textContent) && /EFSA/.test(src.textContent) && /Parr/.test(src.textContent) && /Pietilä/.test(src.textContent), "the research is folded under Research and sources");
  ok([...$("infoBody").querySelectorAll(":scope > details.ifold summary")].map(x => x.textContent).join(",") === "Water,Caffeine,Alcohol", "today's numbers fold as three topics: Water, Caffeine, Alcohol");
  $("dkBedIn").value = "22:00"; $("dkBedIn").dispatchEvent(new w.Event("change"));
  ok(ev(`S.goals.bedtime`) === "22:00" && /a coffee by 1:10 PM/.test($("infoBody").textContent), "change your bedtime and the cut-off moves: 1:10 PM");
  $("dkBedAuto").click();
  ok(ev(`S.goals.bedtime`) === undefined, "Use Apple Health clears your own setting");
  ev(`typeof closeInfo==="function" && closeInfo()`);

  console.log("bottles are saved drinks (2026.12.04-g)");
  const PIC = "data:image/png;base64,iVBORw0KGgo=";
  ev(`S.goals.profile.units = "imp"; S.customFoods.push({n:"Gym bottle", s:"1 serving", cal:0, p:0, c:0, f:0, kind:"food"});
      S.bottles = [{id:"b1", name:"Gym bottle", oz:32}, {id:"b2", name:"Desk bottle", oz:24, img:${J(PIC)}}, {id:"b0", name:"Glass", oz:8}]; normalizeData(S); save();`);
  const desk = ev(`findFood("Desk bottle")`);
  ok(desk && desk.kind === "drink" && desk.dt === "water" && desk.s === "24 fl oz" && near(desk.mlS, 709.8, 0.1) && desk.cal === 0 && desk.img === PIC, "a bottle becomes a saved Water drink: 24 fl oz, 0 kcal, its photo kept");
  ok(ev(`findFood("Glass of water").s`) === "8 fl oz" && ev(`findFood("Gym bottle").kind`) === "food" && ev(`S.bottles.length`) === 0, "Glass is saved as Glass of water; a name you already use is left alone; the bottle list empties");
  ev(`S.bottles = [{id:"b2", name:"Desk bottle", oz:24}]; normalizeData(S);`);
  ok(ev(`S.customFoods.filter(f=>f.n==="Desk bottle").length`) === 1, "running it again never doubles a bottle");
  ev(`S.customFoods = S.customFoods.filter(f=>f.n!=="Glass of water"); S.bottles = [{id:"b0", name:"Glass", oz:8}]; normalizeData(S);`);
  ok(!ev(`findFood("Glass of water")`) && ev(`S.bottles.length`) === 0, "the untouched starter Glass isn't carried over (a new install stays blank)");
  ok(ev(`dkSheetFoods()[0].n`) === "Desk bottle", "it's first on the add sheet's Drinks tab, under Water");
  ok(ev(`aiWaterOz("drank my desk bottle")`) === 24 && ev(`aiWaterOz("log a bottle")`) === 24, "the helper's “a bottle” and bottle names use your saved Water drinks");

  console.log("logged like any food");
  ev(`S.days[todayStr()].meals.drinks = [buildEntry(findFood("Desk bottle"), 1)]; S.days[todayStr()].meals.breakfast = []; S.days[todayStr()].waterOz = 0; save(); renderDiary();`);
  let r0 = d.querySelector("#drinkList > .logrow");
  ok(r0 && r0.querySelector(".lthumb img") && r0.querySelector(".lthumb img").getAttribute("src") === PIC && r0.querySelector(".nmt").textContent === "Desk bottle" && r0.querySelector(".nmsub").textContent === "24 fl oz" && r0.querySelector(".kc").textContent === "", "its row has the photo, name and amount; no kcal number for water");
  ok(near(ev(`fluidOz(todayStr())`), 24, 0.1), "and it counts 24 oz toward water");
  ev(`S.days[todayStr()].waterOz = 16; S.days[todayStr()].waterHist = [16]; save(); renderDiary();`);
  r0 = d.querySelector("#drinkList > .logrow");
  ok(r0.querySelector(".nmt").textContent === "Water" && r0.querySelector(".nmsub").textContent === "16 oz" && near(ev(`fluidOz(todayStr())`), 40, 0.1), "water logged the older way (taps, the helper) is one Water row on top");
  ok($("drinkBadge").textContent === "2", "the folded badge counts it");
  r0.querySelector(".logdel").click();
  ok(ev(`S.days[todayStr()].waterOz`) === 0 && /Removed 16 oz of water/.test($("toastMsg").textContent), "× clears it, with Undo");
  $("toastBtn").click();
  ok(ev(`S.days[todayStr()].waterOz`) === 16 && ev(`S.days[todayStr()].waterHist.length`) === 1, "…and Undo puts it back");
  ev(`S.days[todayStr()].meals.drinks = []; S.days[todayStr()].waterOz = 0; S.days[todayStr()].meals.breakfast = []; save(); renderDiary();`);
  ok(/Tap \+ to log water, coffee or any drink/.test($("drinkList").textContent), "with nothing logged, one line says what + does");

  console.log("Drinks sits inside the meals, above Workout (2026.12.04-h)");
  ev(`renderDiary(); renderDiary();`);
  const order = [...d.querySelectorAll("#meals > .card")].map(c => c.id);
  ok(order.indexOf("waterCard") >= 0 && order.indexOf("waterCard") === order.indexOf("woCard") - 1, "after two redraws Drinks is still there, right above Workout: " + order.join(","));
  ev(`S.customFoods.push({n:"Milk", s:"1 cup (240 mL)", g:248, mlS:240, dens:1.03, cal:150, p:8, c:12, f:8, kind:"food"},
      {n:"Choc shake", s:"1 shake", g:278, mlS:300, cal:270, p:32, c:15, f:9, kind:"drink", dt:"shake", ing:[{n:"Milk", q:1}]});
      S.days[todayStr()].meals.drinks = [buildEntry(findFood("Choc shake"), 1)]; save(); renderDiary();
      window.__combo = 0; comboOpenEntry = (function(o){ return function(e){ window.__combo++; return o(e); }; })(comboOpenEntry);`);
  const shakeRow = d.querySelector("#drinkList .logrow.hasing");
  shakeRow.querySelector(".nmt").dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
  ok(shakeRow.closest("#meals") && ev(`window.__combo`) === 1, "a drink made of foods opens its sheet once per tap, not twice: " + ev(`window.__combo`));
  ev(`typeof comboClose==="function" ? comboClose() : 0; S.days[todayStr()].meals.drinks = []; save(); renderDiary();`);

  console.log("deleted foods are listed once");
  ev(`S.deletedFoods = ["Old bar", "Old bar", "Kale"]; normalizeData(S); markFoodDeleted("Kale"); markFoodDeleted("Tofu");`);
  ok(J(ev(`S.deletedFoods`)) === J(["Old bar", "Kale", "Tofu"]), "duplicates are dropped on load and never added again: " + J(ev(`S.deletedFoods`)));

  console.log("the log sheet for a drink");
  ev(`openSheet("drinks"); openDetail(findFood("Desk bottle"));`);
  const units = [...$("dUnits").querySelectorAll(".chip")].map(b => b.textContent);
  ok($("sheetTitle").textContent === "Log drink" && /24 fl oz \(710 mL\)/.test($("dSub").textContent), "it's titled Log drink and gives the size in mL, not grams: " + $("dSub").textContent);
  ok(units.filter(u => u === "fl oz").length === 1, "one fl oz unit, not two: " + units.join(", "));
  ev(`closeSheet()`);

  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
