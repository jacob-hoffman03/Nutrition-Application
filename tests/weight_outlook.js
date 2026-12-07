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
  /* 2026.12.03-c: the title is the live read next to its icon ("Gaining", "Losing", "Steady"; a finished
     day "Gained", "Lost", "Steady"); the amount ("+0.14 lb") sits in the open body and, small and gray, next to the title */
  const top = () => $("woHead").textContent;
  const val = () => $("woVal").textContent;
  ok(top() === "Gain or lose", "nothing to read yet: the title is Gain or lose");

  console.log("no maintenance yet");
  ev(`S.goals.maintenance = 0; renderDiary();`);
  ok(box() && box().dataset.dir === "none" && /Set your maintenance/.test(box().textContent) && val() === "Set up", "asks for maintenance first");
  const order = [...$("view-diary").children].map(e => e.id || e.className);
  const pair = $("diaryPair");
  ok(order.indexOf("diaryPair") > order.indexOf("card progcard") && order.indexOf("diaryPair") < order.indexOf("dayCost"), "sits under the intake card, above the day's food: " + order.slice(0, 6).join(" | "));
  ok(pair && pair.classList.contains("dpair") && pair.children[0] === box() && pair.children[1] === $("energyCard"), "side by side with Energy today, in one pair");
  ok(box().querySelector(".dh-l") && box().querySelector(".dh-r") && $("energyCard").querySelector(".dh-l") && $("energyCard").querySelector(".dh-r"), "both headers split the same way, so the tiles match");
  ok(box().classList.contains("dcard") && !!box().querySelector(".dhead .dchev") && !box().classList.contains("open"), "a drop-down card like Energy today, closed to start");
  box().querySelector(".dhead").click();
  ok(box().classList.contains("open") && ev("S.diaryPanels.outlook") === 1, "tap opens it and it stays open next time");
  box().querySelector(".dhead").click();
  ok(!box().classList.contains("open"), "tap again closes it");

  console.log("nothing logged yet");
  ev(`S.goals.maintenance = 2500; S.goals.surplus = 250; S.goals.mode = "lean"; S.days = {}; save(); renderDiary();`);
  ok(top() === "Gain or lose" && val() === "Nothing logged" && /burn about 2,500/.test(box().textContent) && /2,750 for your plan/.test(box().textContent), "an empty day keeps the Gain or lose title and says what holds you steady instead of 'losing'");
  ok($("woAmt").textContent === "" && d.defaultView.getComputedStyle($("woAmt")).display === "none", "no amount next to Gain or lose");

  console.log("today, part way through");
  ev(`S.customFoods = [{n:"Meal", s:"1 plate", cal:500, p:40, c:50, f:15, nutrs:[], kind:"food"}];
      S.goals.maintenance = 2500; S.goals.surplus = 250; S.goals.mode = "lean"; S.days = {}; save();
      const dd = day(); dd.meals.breakfast = [snapEntry(findFood("Meal"), 2)]; save(); renderDiary();`);
  ok(top() === "Losing" && /If you stop eating now/.test(box().textContent), "1,000 eaten of 2,500: the title says Losing, if you stop now");
  ok(val() === "−0.43 lb", "−1,500 kcal ≈ −0.43 lb: " + val());
  /* 2026.12.04-i: the amount sits next to the title, small and gray */
  const amt = $("woAmt");
  ok(amt && amt.textContent === "−0.43 lb" && amt.previousElementSibling === $("woHead") && amt.classList.contains("wo-amt"), "the amount sits right after the title: " + (amt && amt.textContent));
  ok(amt.getAttribute("aria-hidden") === "true", "screen readers hear the amount once, from the header's label");
  ok(!!$("woIcon").querySelector("svg") && box().dataset.dir === "lose", "the icon stays, pointing down");
  ok(/^Losing −0\.43 lb, if you stop eating now, details$/.test(box().querySelector(".dhead").getAttribute("aria-label")), "screen readers hear the read, the amount and that it's a projection: " + box().querySelector(".dhead").getAttribute("aria-label"));
  /* 2026.12.05-a: the projection note lives in the drop-down; the folded tile stays one line */
  ok(!$("woProj") && !/stop eating/i.test(box().querySelector(".dhead").textContent), "the folded tile has no projection note on it");
  ok(/^If you stop eating now, today takes off about 0\.43 lb\./.test(box().querySelector(".wo-lead").textContent), "the drop-down opens on a plain sentence: " + box().querySelector(".wo-lead").textContent);
  ok(/Eaten1,000 kcal/.test(box().textContent) && /Burnedyour maintenance2,500 kcal/.test(box().textContent) && /Balance−1,500 kcal · −0\.43 lb/.test(box().querySelector(".wo-row.wo-main").textContent) && /Eat about 1,750 kcal more to reach your plan \(1,500 just to break even\)\./.test(box().textContent), "eaten, burned and balance as rows, and what's left for the plan in words");
  ok(/Your plan\+250 kcal a day\+0\.5 lb\/wk/.test(box().textContent), "your plan's pace: +0.5 lb/week");

  console.log("live: logging more flips it");
  ev(`day().meals.dinner = [snapEntry(findFood("Meal"), 4)]; save(); renderDiary();`);
  ok(box().dataset.dir === "gain" && top() === "Gaining" && val() === "+0.14 lb", "3,000 eaten: gaining +0.14 lb: " + top() + " " + val());
  ok(!/break even/.test(box().textContent), "no break-even line once you're over");
  ev(`day().meals.dinner = [snapEntry(findFood("Meal"), 3)]; save(); renderDiary();`);
  ok(top() === "Steady" && box().dataset.dir === "even", "2,500 eaten: Steady: " + top());
  ok(/^[+−]0\.\d\d lb$/.test($("woAmt").textContent), "Steady shows its small amount too: " + $("woAmt").textContent);
  box().querySelector(".dhead").click();
  ok(box().classList.contains("open") && d.defaultView.getComputedStyle($("woAmt")).display === "none", "the open tile hides the small amount (the big number shows it)");
  box().querySelector(".dhead").click();

  console.log("pace over the last 7 finished days");
  ev(`for(let i=1;i<=7;i++){ const dt=new Date(); dt.setDate(dt.getDate()-i); const k=dstr(dt); S.days[k]=emptyDay(); S.days[k].meals.lunch=[snapEntry(findFood("Meal"), 6)]; } save(); renderDiary();`);
  ok(/What you’ve eatenlast 7 full days\+1\.0 lb\/wk/.test(box().textContent), "+500 kcal/day for 7 days → +1.0 lb/wk: " + (box().querySelectorAll(".wo-rows")[1] || {}).textContent);

  ev(`(()=>{ const dt=new Date(); dt.setDate(dt.getDate()-3); const k=dstr(dt); S.days[k].meals.lunch=[snapEntry(findFood("Meal"), 0.5)]; })(); save(); renderDiary();`);
  ok(/1 partly logged left out/.test(box().textContent) && /\+1\.0 lb\/wk/.test(box().textContent), "a half-logged day (250 kcal) is left out, not read as a big deficit: " + (box().querySelector(".wo-rows") || {}).textContent);

  console.log("a finished day, in kg");
  ev(`dayOffset = -1; renderDiary();`);
  ok(top() === "Gained" && /This day/.test(box().textContent) && val() === "+0.14 lb", "yesterday: gained +0.14 lb this day: " + top() + " " + val());
  ok(!/stop eating/.test(box().querySelector(".dhead").getAttribute("aria-label")) && !/stop eating/i.test(box().textContent), "a finished day is a result, so no projection wording");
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
