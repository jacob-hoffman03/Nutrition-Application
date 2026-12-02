/* Weight outlook at the top of the diary (2026.12.02-c).
   Live from what you've eaten vs your maintenance: gaining / losing / holding steady,
   with the amount in your weight unit (3,500 kcal per lb), how much more holds you even,
   your 7-day pace per week and month, your plan's pace, and your scale trend. */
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
  const box = () => $("wOutlook");
  const top = () => box().querySelector(".wo-h b").textContent;
  const val = () => box().querySelector(".wo-v b").textContent;

  console.log("no maintenance yet");
  ev(`S.goals.maintenance = 0; renderDiary();`);
  ok(box() && box().dataset.dir === "none" && /Set your maintenance/.test(box().textContent), "asks for maintenance first");
  ok(box().parentElement.firstElementChild.classList.contains("topbar") && box().previousElementSibling.classList.contains("topbar"), "sits right under the top bar");

  console.log("nothing logged yet");
  ev(`S.goals.maintenance = 2500; S.goals.surplus = 250; S.goals.mode = "lean"; S.days = {}; save(); renderDiary();`);
  ok(top() === "Nothing logged yet" && /burn about 2,500/.test(box().textContent) && /2,750 for your plan/.test(box().textContent), "an empty day says what holds you steady instead of 'losing'");

  console.log("today, part way through");
  ev(`S.customFoods = [{n:"Meal", s:"1 plate", cal:500, p:40, c:50, f:15, nutrs:[], kind:"food"}];
      S.goals.maintenance = 2500; S.goals.surplus = 250; S.goals.mode = "lean"; S.days = {}; save();
      const dd = day(); dd.meals.breakfast = [snapEntry(findFood("Meal"), 2)]; save(); renderDiary();`);
  ok(top() === "Losing" && /stop eating now/.test(box().textContent), "1,000 eaten of 2,500: losing, if you stop now");
  ok(val() === "−0.43 lb", "−1,500 kcal ≈ −0.43 lb: " + val());
  ok(/1,000 eaten − 2,500 burned = −1,500 kcal/.test(box().textContent) && /eat 1,500 more to break even, 1,750 for your plan/.test(box().textContent), "spells out the math and the break-even");
  ok(/Your plan · \+250 kcal\/day/.test(box().textContent) && /\+0\.5 lb\/wk/.test(box().textContent), "your plan's pace: +0.5 lb/week");

  console.log("live: logging more flips it");
  ev(`day().meals.dinner = [snapEntry(findFood("Meal"), 4)]; save(); renderDiary();`);
  ok(box().dataset.dir === "gain" && top() === "Gaining" && val() === "+0.14 lb", "3,000 eaten: gaining +0.14 lb: " + top() + " " + val());
  ok(!/break even/.test(box().textContent), "no break-even line once you're over");
  ev(`day().meals.dinner = [snapEntry(findFood("Meal"), 3)]; save(); renderDiary();`);
  ok(top() === "Holding steady" && box().dataset.dir === "even", "2,500 eaten: holding steady");

  console.log("pace over the last 7 finished days");
  ev(`for(let i=1;i<=7;i++){ const dt=new Date(); dt.setDate(dt.getDate()-i); const k=dstr(dt); S.days[k]=emptyDay(); S.days[k].meals.lunch=[snapEntry(findFood("Meal"), 6)]; } save(); renderDiary();`);
  ok(/last 7 full days/.test(box().textContent) && /\+1\.0 lb\/wk · \+4\.3 lb\/mo/.test(box().textContent), "+500 kcal/day for 7 days → +1.0 lb/wk, +4.3 lb/mo: " + (box().querySelector(".wo-rows") || {}).textContent);

  ev(`(()=>{ const dt=new Date(); dt.setDate(dt.getDate()-3); const k=dstr(dt); S.days[k].meals.lunch=[snapEntry(findFood("Meal"), 0.5)]; })(); save(); renderDiary();`);
  ok(/1 partly logged left out/.test(box().textContent) && /\+1\.0 lb\/wk/.test(box().textContent), "a half-logged day (250 kcal) is left out, not read as a big deficit: " + (box().querySelector(".wo-rows") || {}).textContent);

  console.log("a finished day, in kg");
  ev(`dayOffset = -1; renderDiary();`);
  ok(top() === "Gained" && /this day/.test(box().textContent) && val() === "+0.14 lb", "yesterday: gained +0.14 lb this day: " + top() + " " + val());
  ev(`S.goals.profile.units = "met"; renderDiary();`);
  ok(ev(`wIsMet()`) && val() === "+0.06 kg", "metric profile shows kg (+0.14 lb = +0.06 kg): " + val());
  ev(`S.goals.profile.units = "imp";`);
  ev(`dayOffset = 0; renderDiary();`);

  ev(`paintSigned()`);
  ok(!box().querySelector(".sgn-neg, .sgn-pos"), "the app-wide red/green number coloring stays out: gaining isn't bad on a bulk");
  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
