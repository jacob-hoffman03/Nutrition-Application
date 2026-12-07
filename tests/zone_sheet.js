/* The dial's zones and "What the colors mean" (2026.12.06-q).
   On an iPhone, a gain plan at 2,535 of a 2,664 goal read "Past maintenance" in yellow, while the week
   squares counted the day on goal in green. The sheet called the same zone "Building", and "Well
   over" was yellow, the same as a zone still short of the target. Now:
   - the dial's zones follow the shared on-goal band (goalBand) on every plan
   - the sheet lists the dial's own zones: the same names, colours and ranges, with yours marked
   - well over is dark green everywhere: the dial, the sheet, the week ring, the top arc (the user's call:
     past the goal is not a warning) */
const { JSDOM } = require("jsdom");
const H = require("./_harness"), html = H.appHtml();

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
  const w = dom.window, d = w.document, ev = x => w.eval(x), $ = id => d.getElementById(id);
  await tick(150);

  const T = ev(`todayStr()`);
  const plan = (maint, sur) => ev(`S.goals.maintenance = ${maint}; S.goals.surplus = ${sur}; S.days["${T}"] = emptyDay();
    S.days["${T}"].meals.lunch.push({id:"z", n:"Meal", cal:1, p:150, c:300, f:80, kind:"food"}); save(); renderAll();`);
  const eat = cal => { ev(`S.days["${T}"].meals.lunch[0].cal = ${cal}; delete S.days["${T}"].goal; delete S.days["${T}"].maint; save(); renderDiary(); renderZoneSheet();`); return ev(`statusInfo()`); };
  const rows = () => [...$("zoneBody").querySelectorAll(".zonerow")].map(r => ({
    name: r.querySelector("b").firstChild.textContent.trim(), range: r.querySelector(".zrange").textContent,
    col: r.querySelector(".zdot").style.background, cur: r.classList.contains("cur") }));
  const RED = /e8484d|232, 72, 77/, YEL = /f2b200|242, 178, 0/, GRN = /22b573|34, 181, 115/, DEEP = /0f7f4b|15, 127, 75/;
  const curName = () => (rows().find(r => r.cur) || {}).name;

  console.log("the iPhone case: a gain plan, 2,164 maintenance + 500");
  plan(2164, 500);
  let st = eat(2535);
  ok(st.cls === "ontrack" && st.title === "On track", "2,535 of 2,664 (95%) is On track, the same day the week squares count on goal: " + st.det);
  ok(ev(`calOnGoal("${T}", 2535)`), "calOnGoal agrees");
  let r = rows();
  ok(r.map(x => x.name).join("|") === "Calorie deficit|Past maintenance|On track|Well over target", "the sheet names the dial's own zones: " + r.map(x => x.name).join(", "));
  ok(RED.test(r[0].col) && YEL.test(r[1].col) && GRN.test(r[2].col) && DEEP.test(r[3].col), "colours: red, yellow, green, dark green (well over isn't yellow like a zone still short)");
  ok(r[1].range === "2,164 – 2,398 cal" && r[2].range === "2,398 – 3,064 cal" && r[3].range === "over 3,064 cal", "ranges come from the band: " + r.slice(1).map(x => x.range).join(", "));
  ok(curName() === "On track" && /You're here/.test($("zoneBody").textContent), "the zone you're in is marked");
  ok(/22b573|34, 181, 115/.test($("ringSurp").style.stroke), "the top surplus arc is green inside the zone, not only at 100%");
  ok($("flagSur").classList.contains("on"), "the surplus line is green too");

  st = eat(2300);
  ok(st.cls === "surplus" && st.title === "Past maintenance" && curName() === "Past maintenance", "2,300: past maintenance, short of the zone, yellow");
  ok(YEL.test($("ringSurp").style.stroke) && !$("flagSur").classList.contains("on"), "the arc and surplus line stay yellow and plain");
  st = eat(2000);
  ok(st.cls === "deficit" && curName() === "Calorie deficit", "2,000: under maintenance, Calorie deficit");
  st = eat(3200);
  ok(st.cls === "over" && st.title === "Well over target" && curName() === "Well over target", "3,200: Well over target");
  ok(DEEP.test(st.grad.split(",").pop()) && DEEP.test($("ringSurp").style.stroke), "its dial colours end in dark green, and the top arc is dark green");
  ok($("flagSur").classList.contains("on"), "the +1,036 surplus line stays green");
  ok(DEEP.test(rows()[3].col), "and its sheet row is dark green");
  ok(!$("zoneBody").querySelector(".zonenow .neg"), "the sheet's \"+536 cal past your target\" isn't painted green as a gain");

  console.log("maintain: 2,164");
  plan(2164, 0);
  st = eat(2000);
  ok(st.cls === "ontrack", "2,000 (92%) is On track, not a red Calorie deficit");
  r = rows();
  ok(r.map(x => x.name).join("|") === "Calorie deficit|On track|Well over target", "no Past maintenance row on maintain");
  ok(r[1].range === "1,948 – 2,380 cal" && !/surplus/.test($("zoneBody").querySelector(".zonefoot").textContent), "90–110%, and the footer has no + 0 surplus");
  st = eat(1900);
  ok(st.cls === "deficit" && curName() === "Calorie deficit", "1,900 (88%): Calorie deficit");
  st = eat(2400);
  ok(st.cls === "over" && curName() === "Well over target" && DEEP.test(rows()[2].col), "2,400 (111%): Well over target, dark green");

  console.log("a cut: 2,754 − 500 = 2,254");
  plan(2754, -500);
  st = eat(2300);
  ok(st.cut && st.cls === "ontrack" && /still inside the 110%/.test(st.det), "2,300 (102%) is On track, inside the 110% the week squares count");
  r = rows();
  ok(r.map(x => x.name).join("|") === "Well under target|On track|Over today's target|Past maintenance", "cut rows: " + r.map(x => x.name).join(", "));
  ok(RED.test(r[0].col) && GRN.test(r[1].col) && YEL.test(r[2].col) && RED.test(r[3].col), "colours: red, green, yellow, red");
  ok(r[2].range === "2,479 – 2,754 cal" && curName() === "On track", "Over today's target starts at 110% (2,479)");
  st = eat(2600);
  ok(st.cls === "cutover" && curName() === "Over today's target", "2,600: Over today's target");
  st = eat(2900);
  ok(st.cls === "cutpast" && curName() === "Past maintenance", "2,900: Past maintenance");

  console.log("the week ring");
  plan(2164, 500);
  const Y = ev(`addDays(todayStr(), -1)`);
  ev(`S.days["${Y}"] = emptyDay(); S.days["${Y}"].meals.lunch.push({id:"y", n:"Meal", cal:3300, p:150, c:300, f:80, kind:"food"}); save();`);
  ok(ev(`dayVerdict("${Y}")`).col === ev(`CLR.deep`), "a finished well-over day's ring is dark green");

  ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
