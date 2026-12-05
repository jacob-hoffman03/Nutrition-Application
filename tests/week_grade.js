/* Week grade (2026.12.04-i): one letter for the week, next to the dates on Progress.
   Each metric with a goal scores its finished days (half: share of days on goal; half: how close
   each day came), weighted into 0–100 and read on the common US plus/minus scale. */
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

  console.log("the scale");
  const cases = [[100, "A+"], [97, "A+"], [96, "A"], [93, "A"], [92, "A-"], [90, "A-"], [89, "B+"], [87, "B+"], [86, "B"], [83, "B"], [82, "B-"], [80, "B-"],
    [79, "C+"], [77, "C+"], [76, "C"], [73, "C"], [72, "C-"], [70, "C-"], [69, "D+"], [67, "D+"], [66, "D"], [63, "D"], [62, "D-"], [60, "D-"], [59, "F"], [0, "F"]];
  const bad = cases.filter(([s, l]) => ev(`gradeLetter(${s})`) !== l);
  ok(!bad.length, "A+ 97 · A 93 · A- 90 · B+ 87 … D- 60 · F under 60, at every edge" + (bad.length ? ": " + JSON.stringify(bad) : ""));

  console.log("the header");
  const head = d.querySelector(".pg-wkhead"), g = $("wkGrade");
  ok(g && g.tagName === "BUTTON" && g.previousElementSibling === $("anaRange") && head.contains(g), "the grade sits right after the dates, before the ‹ › buttons");
  ev(`S.days = {}; weekOffset = 1; save(); paintWeek();`);
  ok(g.hidden, "no logged days: no grade");

  console.log("a week on goal");
  ev(`S.goals.maintenance = 2500; S.goals.surplus = 0; S.goals.mode = "lean"; S.goals.protein = 160; S.goals.carbs = 250; S.goals.fat = 70;
      S.customFoods = [{n:"Day", s:"1 day", cal:2500, p:160, c:250, f:70, nutrs:[], kind:"food"},
                       {n:"Half", s:"1 day", cal:2500, p:80, c:250, f:70, nutrs:[], kind:"food"}];
      window.__fill = (food) => { weekDays(1).forEach(x => { S.days[x.k] = {meals:{breakfast:[snapEntry(findFood(food), 1)], lunch:[], dinner:[], snacks:[], drinks:[], supplements:[]}}; }); save(); paintWeek(); };
      __fill("Day");`);
  const full = ev(`weekGrade(weekDays(1), weekDays(1).map(x=>dayTotals(x.k)))`);
  ok(full && full.score === 100 && full.letter === "A+", "every day on goal: A+, 100: " + JSON.stringify(full && {s: full.score, l: full.letter}));
  ok(!g.hidden && g.textContent === "A+" && g.classList.contains("hi"), "the header shows A+ in green: " + g.textContent + " " + g.className);
  ok(/^Week grade A\+, 100 of 100/.test(g.getAttribute("aria-label")), "screen readers hear the letter and the score: " + g.getAttribute("aria-label"));
  ok(full.parts.some(p => p.k === "cal") && full.parts.some(p => p.k === "p") && full.parts.every(p => p.n === 7), "it grades every finished day of the week, per metric");

  console.log("half the protein every day");
  ev(`__fill("Half");`);
  const half = ev(`weekGrade(weekDays(1), weekDays(1).map(x=>dayTotals(x.k)))`);
  const pp = half.parts.find(p => p.k === "p");
  ok(pp && Math.round(pp.pct) === 25, "80 g of a 160 g goal every day: 0 days on goal (0) and half the goal (0.5), so 25: " + (pp && pp.pct));
  const ws = half.parts.reduce((a, p) => a + p.w, 0);
  ok(half.score === Math.round(half.parts.reduce((a, p) => a + p.pct * p.w, 0) / ws) && half.score < 90 && half.score > 70, "the week drops to " + half.score + " (" + half.letter + ")");
  ok(g.textContent === half.letter && half.letter !== "A+", "the header follows: " + g.textContent);

  console.log("this week, today not over");
  ev(`S.days = {}; weekOffset = 0; save(); const dd = day(); dd.meals.breakfast = [snapEntry(findFood("Day"), 1)]; save(); paintWeek();`);
  const nDone = (new Date().getDay() + 6) % 7;
  ok(g.hidden, "only today logged (" + nDone + " finished days without food): no grade until a day is over");

  console.log("tap for the details");
  ev(`weekOffset = 1; __fill("Half");`);
  g.click(); await tick(20);
  ok($("infoSheet").classList.contains("open") && $("infoTitle").textContent === "Week grade", "tapping the grade opens how it's scored");
  const body = $("infoBody").textContent;
  ok(new RegExp(half.letter.replace("+", "\\+") + " · " + half.score + " of 100").test(body), "it leads with the letter and score");
  ok($("infoBody").querySelectorAll(".wg-rows .wo-row").length === half.parts.length && /Protein/.test(body) && /counts 25%/.test(body) && /A\+ 97–100/.test(body) && /F under 60/.test(body), "lists each metric, its weight and the scale");
  ok(/CollegeVine/.test(body) && $("infoBody").querySelector("details.isrc") && /CollegeVine/.test($("infoBody").querySelector("details.isrc").textContent), "the grade-scale source folds into Research and sources");
  $("infoX").click();

  const css = d.defaultView.getComputedStyle(g);
  ok(parseFloat(css.fontSize) >= 11, "the letter is at least 11 px: " + css.fontSize);
  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
