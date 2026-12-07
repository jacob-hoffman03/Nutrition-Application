/* What a new user's first month turned up (2026.12.06-p), each kept fixed.
   A month played through the app's own controls (a 34-year-old on a −1 lb/week cut) found:
   1. medals earned too early or from data nobody tracked (Locked In on day one; Low Sugar Day and
      Salt Smart from foods with no sugar or sodium listed; a cap earned at breakfast; three tiers of
      one medal named three times in one toast)
   2. the first real weigh-in filed as a night weight, because About you had saved one that morning
   4. the dial saying "On track" at 10:40 pm on 65% of a cut
   5. the Foods page saying "Today's calories are covered" with 883 kcal left
   6. "Bulk" on an apple and broccoli for someone cutting
   7. Close day saying "over the last 4 weeks" with two weeks of weigh-ins
  10. an F for the week from one day, and "2/7 weigh-ins" red on a Tuesday morning
  11. the "Logged…" toast sitting on the Close day button
  12. "Day closed — nice work" on a day well under target
   (3, plan-coloured signed numbers, is in page_heroes.js.) */
const { JSDOM } = require("jsdom");
const fs = require("fs"), path = require("path");
const html = require("./_harness").appHtml();

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 60));

let OFF = 0;
const at = (y, mo, d, hh, mm) => { OFF = new Date(y, mo - 1, d, hh, mm || 0).getTime() - Date.now(); };

(async () => {
  at(2026, 11, 18, 7, 0); /* a Wednesday */
  const errors = [];
  const dom = new JSDOM(html, {
    url: "https://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) {
      const RD = w.Date;
      class FD extends RD {
        constructor(...a) { if (a.length === 0) super(RD.now() + OFF); else super(...a); }
        static now() { return RD.now() + OFF; }
      }
      w.Date = FD;
      w.addEventListener("error", e => errors.push(String(e.message)));
      w.confirm = () => true;
      w.localStorage.setItem("fuel.flags.v1", JSON.stringify({ zeroReset: 1, calcNet: 1, snap1: 1, liq1: 1 }));
    }
  });
  const w = dom.window, d = w.document;
  await tick(150);
  const ev = x => w.eval(x), $ = id => d.getElementById(id);
  const input = (el, v) => { el.value = v; el.dispatchEvent(new w.Event("input", { bubbles: true })); el.dispatchEvent(new w.Event("change", { bubbles: true })); };

  console.log("2. the first weigh-in after About you");
  ev(`showView("body")`);
  d.querySelector('#pfSex .chip[data-x="m"]').click();
  input($("pfAge"), "34"); input($("pfHtFt"), "5"); input($("pfHtIn"), "11"); input($("pfWeight"), "205");
  d.querySelector('#pfAct .chip[data-k="moderate"]').click();
  $("bodyDone").click(); await tick();
  ok(ev(`(S.weights||[]).some(p=>p.d===todayStr() && p.w===205 && p.src==="profile")`), "About you's weight is saved for today, marked as typed");
  ev(`showView("progress")`); await tick();
  input($("weightInput"), "205.5"); $("weightAdd").click(); await tick();
  ok(ev(`S.weights.filter(p=>p.d===todayStr()).map(p=>p.w).join()`) === "205.5" && !ev(`(S.pmWeights||[]).length`), "the first scale reading replaces it as the morning weigh-in, not a night one");
  at(2026, 11, 18, 21, 0);
  ok(ev(`wtSlotDefault(todayStr())`) === "pm", "a second reading in the evening still defaults to Night");
  at(2026, 11, 18, 9, 30);
  ok(ev(`wtSlotDefault(todayStr())`) === "am", "but before noon it's still the morning");

  /* a −1 lb/week cut */
  ev(`showView("goals")`);
  d.querySelector('#goalMode .chip[data-r="-1"]').click(); $("goalsDone").click(); await tick();
  ok(ev(`S.goals.surplus`) < 0 && ev(`S.goals.mode`) === "cut", "the plan is a cut: " + ev(`goalTotal()`) + " kcal");
  ev(`S.customFoods.push(
      {n:"Plain bowl", s:"1 bowl", g:400, cal:400, p:30, c:40, f:12, nutrs:[]},
      {n:"Label bowl", s:"1 bowl", g:400, cal:400, p:30, c:40, f:12, nutrs:[{n:"Total Sugars",amt:2,u:"g"},{n:"Sodium",amt:300,u:"mg"}]},
      {n:"Apple", s:"1 medium", g:182, cal:95, p:0.5, c:25, f:0.3, nutrs:[]},
      {n:"Broccoli", s:"1 cup", g:91, cal:31, p:2.5, c:6, f:0.3, nutrs:[]},
      {n:"Almonds", s:"1 oz (28 g)", g:28, cal:164, p:6, c:6, f:14, nutrs:[]},
      {n:"Chicken breast", s:"6 oz (170 g)", g:170, cal:280, p:52, c:0, f:6, nutrs:[]}); save();`);

  console.log("1. medals");
  const md = id => `MDEF.find(m=>m.id==="${id}")`;
  ev(`S.days[todayStr()] = emptyDay(); S.days[todayStr()].meals.breakfast.push(snapEntry(findFood("Plain bowl"), 5)); save();`);
  ok(ev(`adherenceStats().pct`) === 100 && ev(`${md("adherence-1")}.test()`) === false, "one day on goal is 100% adherence, but Locked In waits for 10 logged days");
  ok(ev(`${md("nosugar-1")}.test()`) === false, "Low Sugar Day isn't earned at breakfast");
  at(2026, 11, 18, 21, 0);
  ev(`S.days[todayStr()].meals.dinner.push(snapEntry(findFood("Plain bowl"), 1)); save();`);
  ok(ev(`${md("nosugar-1")}.test()`) === false && ev(`${md("sugar-1")}.test()`) === false, "nor from foods that list no sugar (0 g means untracked, not low)");
  ev(`S.days[todayStr()].meals = emptyDay().meals; S.days[todayStr()].meals.breakfast.push(snapEntry(findFood("Label bowl"), 3)); S.days[todayStr()].meals.dinner.push(snapEntry(findFood("Label bowl"), 2)); save();`);
  ok(ev(`${md("nosugar-1")}.test()`) === true, "labelled foods under 15 g of sugar, dinner in, evening: earned");
  ok(ev(`mStreak(ds=>mDayHasLog(ds)&&mLabelled(ds)&&mDayEnded(ds)&&mNutrG(ds,"Sodium")<=2.3)`) === 1, "Salt Smart counts this labelled low-sodium day (1 of 3)");
  ev(`mtList = []; document.getElementById("medalToast").classList.remove("show"); medalToast(["customs-1","customs-5","customs-15"].map(id=>MDEF.find(m=>m.id===id)))`);
  const say = $("medalLive").querySelector(".sr-only").textContent;
  ok(/^Medal earned: Mad Scientist, Rare\.$/.test(say), "three tiers earned together name the top one once: " + say);
  ev(`medalToastHide()`);

  console.log("4. the dial in the evening");
  ev(`S.days[todayStr()].meals = emptyDay().meals; S.days[todayStr()].meals.breakfast.push(snapEntry(findFood("Plain bowl"), 2)); save();`);
  at(2026, 11, 18, 13, 0);
  ok(ev(`statusInfo(todayStr()).cls`) === "ontrack", "at lunch, under target is on track: " + ev(`statusInfo(todayStr()).title`));
  ev(`S.days[todayStr()].meals.dinner.push(snapEntry(findFood("Plain bowl"), 1)); save();`);
  at(2026, 11, 18, 22, 40);
  const pct = Math.round(ev(`totals(todayStr()).cal / goalTotal() * 100`));
  ok(pct < 75 && ev(`statusInfo(todayStr()).cls`) === "cutlow", "at 10:40 pm with dinner in, " + pct + "% of a cut reads " + ev(`statusInfo(todayStr()).title`));

  console.log("5. the Foods page plan");
  ev(`["lunch","snacks"].forEach(m=>S.days[todayStr()].meals[m].push(snapEntry(findFood("Apple"), 1))); save(); showView("foods"); renderDayPlan();`);
  const left = Math.round(ev(`dayPlan(todayStr()).K`));
  ok(left >= 150 && new RegExp(left.toLocaleString("en-US") + " kcal left today").test($("dpSub").textContent), "every meal has food but " + left + " kcal are left: " + $("dpSub").textContent);

  console.log("12. closing the day");
  ev(`showView("diary"); dayOffset = 0; renderDiary(); openCloseSheet();`); await tick();
  ok(!/last 4 weeks/.test($("closeBody").textContent), "no 4-week claim without the weigh-ins for it");
  $("closeConfirm").click(); await tick();
  ok($("toastMsg").textContent === "Day closed — under your target", "a day under target closes without 'nice work': " + $("toastMsg").textContent);

  console.log("11. the toast above an open sheet");
  const css = fs.readFileSync(path.join(__dirname, "..", "styles.css"), "utf8");
  ok(/body:has\(\.sheet\.open\) #toast\{top:/.test(css), "with a sheet open, the toast moves to the top");

  console.log("7. the trend's real span");
  ev(`S.weights = []; for(let i=15;i>=0;i--) S.weights.push({d:addDays(todayStr(),-i), w:+(207-i*-0.11).toFixed(1)}); save();`);
  ok(ev(`trendState().conf`) === "solid" && ev(`trendWeeks()`) === 2, "15 days of weigh-ins is a 2-week trend");
  ev(`delete S.days[todayStr()].closed; save(); openCloseSheet();`); await tick();
  ok(/over the last 2 weeks/.test($("closeBody").textContent), "Close day says so: " + ($("closeBody").textContent.match(/moved.*?weeks\./) || [""])[0]);
  ev(`closeCloseSheet()`);

  console.log("6. food tags");
  const tags = n => ev(`foodBadgeHTML(findFood(${JSON.stringify(n)}))`).replace(/<[^>]+>/g, " ").trim().replace(/\s+/g, " ");
  ok(tags("Apple") === "" && tags("Broccoli") === "", "an apple and broccoli get no tag (they were 'Bulk', broccoli 'Bulk Lean')");
  ok(tags("Almonds") === "Calorie-dense", "almonds are calorie-dense (5.9 kcal a gram)");
  ok(tags("Chicken breast") === "High protein", "chicken breast is high protein");

  console.log("10. early in the week");
  at(2026, 11, 17, 8, 0); /* Tuesday */
  ev(`S.days = {}; const mon = addDays(todayStr(),-1); S.days[mon] = emptyDay(); S.days[mon].meals.breakfast.push(snapEntry(findFood("Apple"), 1));
      S.weights = [{d:mon, w:205}, {d:todayStr(), w:204.8}]; save(); weekOffset = 0; showView("progress"); renderProgress(); paintWeek();`); await tick();
  ok($("wkGrade").hidden, "one finished day under target: no grade yet (it was an F)");
  ok($("wtTileWi").getAttribute("data-t") === "good", "2 weigh-ins by Tuesday morning is every chance so far: " + $("wtTileWi").getAttribute("data-t"));
  at(2026, 11, 20, 8, 0); /* Friday: Mon–Thu finished */
  ev(`["-3","-2","-1"].forEach(o=>{ const k = addDays(todayStr(), +o); S.days[k] = emptyDay(); S.days[k].meals.breakfast.push(snapEntry(findFood("Plain bowl"), 5)); }); save(); renderProgress(); paintWeek();`); await tick();
  ok(!$("wkGrade").hidden, "with 3+ finished days the grade shows: " + $("wkGrade").textContent);
  ok($("wtTileWi").getAttribute("data-t") === "warn", "2 weigh-ins of 4 chances by Friday morning is amber: " + $("wtTileWi").getAttribute("data-t"));
  at(2026, 11, 22, 20, 0); /* Sunday evening */
  ev(`renderProgress()`); await tick();
  ok($("wtTileWi").getAttribute("data-t") === "bad", "still 2 by Sunday evening is red: " + $("wtTileWi").getAttribute("data-t"));

  at(2026, 11, 21, 8, 0); /* a new user's first Saturday */
  ev(`S.weights = [{d:todayStr(), w:205}]; save(); renderProgress();`); await tick();
  ok($("wtTileWi").getAttribute("data-t") === "good", "a first weigh-in on a Saturday is 1 of 1 chances, not 1 of 6: " + $("wtTileWi").getAttribute("data-t"));

  ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
