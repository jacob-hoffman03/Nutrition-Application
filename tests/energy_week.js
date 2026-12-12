/* Energy: the last 7 days and what yesterday says (2026.12.12-a, js/energy.js).
   1. Under the faces, a bar per day for the last 7 days, as tall as the face picked and in its colour;
      a day with no pick is an empty stub. The header gives the average and how many days were logged.
   2. Once today's face is picked, Fuel reads yesterday (and last night's sleep): Good/Great lists what
      went right to repeat; Okay/Low/Sick lists the likely reasons with what to do today. Only logged
      data counts; what's missing is named. With 3+ good and 3+ other mornings it adds your own pattern. */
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
  S.customFoods = [F("Chicken breast","4 oz (113 g)",187,35,0,4), F("Jasmine rice","1 cup cooked (158 g)",205,4.3,45,0.4),
    F("Olive oil","1 tbsp (14 g)",120,0,0,14), F("IPA <b>x</b>","12 fl oz (355 g)",200,2,15,0)];
  S.days = {}; save();`;
/* a day: eaten on goal (about 2,900 kcal, 160+ g protein, 350 g carbs) or short, with drinks */
const DAY = `
  function seedDay(k, o){
    o = o || {};
    const f = n => S.customFoods.find(x=>x.n===n), d = S.days[k] = emptyDay();
    const s = o.short ? 0.5 : 1;
    d.meals.lunch.push(aiEntry(f("Chicken breast"), 2.5*s, k)); d.meals.lunch.push(aiEntry(f("Jasmine rice"), 4*s, k));
    d.meals.dinner.push(aiEntry(f("Chicken breast"), 2.5*s, k)); d.meals.dinner.push(aiEntry(f("Jasmine rice"), 3.8*s, k));
    d.meals.dinner.push(aiEntry(f("Olive oil"), 4*s, k));
    if(o.beer) for(let i=0;i<o.beer;i++) d.meals.dinner.push(aiEntry(f("IPA <b>x</b>"), 1, k));
    if(o.energy) d.energy = o.energy;
    if(o.sleep) d.sleepH = o.sleep;
    d.waterOz = o.dry ? 20 : 140;
    return d;
  }`;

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
  ev(SEED); ev(DAY);
  const T = ev(`todayStr()`), Y = ev(`addDays(todayStr(),-1)`);
  const card = () => $("energyCard"), faces = () => [...$("energyDots").querySelectorAll(".eface")];
  const open = () => { if(!card().classList.contains("open")) card().querySelector(".dhead").click(); };
  const why = () => $("energyWhy").textContent;

  console.log("the last 7 days");
  ev(`[5,4,0,2,1,3].forEach((e,i)=>{ const k = addDays(todayStr(), -(6-i)); seedDay(k, {energy:e||0}); }); save(); renderDiary();`);
  open();
  const cols = () => [...$("energyWeek").querySelectorAll(".ewk-d")];
  ok(cols().length === 7, "seven days");
  const bars = cols().map(c => c.querySelector(".ewk-b"));
  ok(bars[0].style.height === "100%" && bars[1].style.height === "80%" && bars[3].style.height === "40%" && bars[4].style.height === "20%", "a bar is as tall as the face picked: " + bars.map(b => b.style.height).join(" "));
  ok(bars[0].style.getPropertyValue("--ec").trim() === ev(`energyColor(5)`) && bars[4].style.getPropertyValue("--ec").trim() === ev(`energyColor(1)`), "each in its face's colour (green Great, red Sick)");
  ok(bars[2].classList.contains("none") && bars[6].classList.contains("none"), "a day without a pick is an empty stub, today included until you pick");
  ok(cols()[6].classList.contains("cur"), "today is marked");
  ok(/Average 3\.0 · 5 of 7 logged/.test($("energyWeek").textContent), "average and days logged: " + $("energyWeek").querySelector(".ewk-h span").textContent);
  const aria = $("energyWeek").querySelector(".ewk-g").getAttribute("aria-label");
  ok(/^Energy, last 7 days: /.test(aria) && /Great/.test(aria) && /not logged/.test(aria), "VoiceOver reads the week: " + aria);
  ok(/Pick how you feel/.test(why()), "before a pick: one line on what picking does");

  console.log("a good morning: what to repeat");
  ev(`seedDay(addDays(todayStr(),-1), {energy:3}); S.days[todayStr()] = S.days[todayStr()] || emptyDay(); S.days[todayStr()].sleepH = 7.5; save(); renderDiary();`);
  open(); faces()[4].click();
  ok(ev(`S.days[todayStr()].energy`) === 5, "Great saved");
  await tick(520);
  ok(card().classList.contains("open"), "the drop-down stays open to show it");
  ok(/Great start/.test(why()) && /worth repeating/.test(why()), "leads with what to repeat: " + $("energyWhy").querySelector(".ein-h").textContent);
  ok(/Slept 7 h 30 min/.test(why()), "last night's sleep");
  ok(/Ate on goal/.test(why()) && /Hit protein/.test(why()), "yesterday's calories and protein against that day's own goals");
  ok(/Drank enough/.test(why()), "yesterday's water");
  ok($("energyWhy").querySelectorAll(".ein-r.good").length >= 3 && !$("energyWhy").querySelector(".ein-do"), "rows marked green, no to-do list");
  ok(cols()[6].querySelector(".ewk-b").style.height === "100%", "today's bar fills in once picked");

  console.log("a low morning: likely reasons and what to do");
  ev(`seedDay(addDays(todayStr(),-1), {short:1, beer:4, dry:1}); S.days[todayStr()].sleepH = 5.5; save(); renderDiary();`);
  open(); faces()[1].click(); await tick(520);
  ok(/dragged you down/.test(why()), "Low asks what dragged you down");
  ok(/[\d.]+ drinks yesterday/.test(why()) && /Ebrahim/.test(why()), "alcohol, with why");
  ok(/Short night: 5 h 30 min/.test(why()), "short sleep");
  const rows = [...$("energyWhy").querySelectorAll(".ein-r")].map(r => r.querySelector("b").textContent);
  ok(rows.length <= 4 && $("energyWhy").querySelectorAll(".ein-r.bad").length >= 2, "at most four reasons, the biggest first: " + rows.join(" | "));
  ok($("energyWhy").querySelectorAll(".ein-do li").length >= 1 && /Today/.test(why()), "then what to do today");
  ok(!/Great start/.test(why()), "no praise on a low morning");

  console.log("sick");
  faces()[0].click(); await tick(520);
  ok(/Sorry you’re sick/.test(why()) && /Fluids first/.test(why()), "Sick: what may have worn you down, fluids first");
  ok(/Prather/.test(why()), "under 6 h of sleep and colds (Prather et al. 2015)");
  faces()[0].click();

  console.log("only what's logged");
  ev(`delete S.days[todayStr()].sleepH; S.days[addDays(todayStr(),-1)].waterOz = 0; save(); renderDiary();`);
  open(); faces()[2].click(); await tick(520);
  ok(/Not logged: last night’s sleep, yesterday’s water/.test(why()), "missing data is named, not guessed: " + ($("energyWhy").querySelector(".ein-miss")||{}).textContent);
  ok(!/Slept/.test(why()), "no sleep row without sleep");
  ok(!/<b>x<\/b>/.test($("energyWhy").innerHTML.replace(/&lt;b&gt;x&lt;\/b&gt;/g, "")), "food names are escaped");

  console.log("your own pattern");
  ev(`for(let i=2;i<=12;i++){ const k = addDays(todayStr(),-i), good = i%2===0; seedDay(addDays(k,-1), {}); const d = S.days[k] || seedDay(k, {}); d.energy = good ? 5 : 2; d.sleepH = good ? 8 : 5.5; } save(); renderDiary();`);
  open(); faces()[3].click(); faces()[3].click(); faces()[2].click(); await tick(520);
  const pat = $("energyWhy").querySelector(".ein-pat");
  ok(!!pat && /Before your Good and Great mornings: 8 h 00 min of sleep/.test(pat.textContent) && /not proof/.test(pat.textContent), "the strongest link in your own data: " + (pat && pat.textContent));

  console.log("past days and empty days");
  ev(`S.days = {}; save(); renderDiary();`);
  open(); faces()[3].click(); await tick(520);
  ok(!card().classList.contains("open"), "nothing about yesterday: the drop-down closes as before");
  ok(/Nothing from yesterday/.test(why()), "and says there's nothing to go on");

  console.log("iPhone SE width");
  ok(/grid-template-columns:repeat\(7, minmax\(0,1fr\)\)/.test(d.querySelector("style").textContent + [...d.querySelectorAll("style")].map(s => s.textContent).join("")), "seven columns that shrink to fit");

  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
