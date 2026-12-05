/* Week strip goal rings (2026.12.05-c).
   - each day's number has a ring that fills with what you ate against that day's goal, in the dial's
     verdict colour; a day with nothing logged has the empty track, a day to come a dotted one
   - the dot under the date is gone: the ring says whether the day has data
   - looking at a day never saves an empty record, and empty records saved before are dropped on load */
const { JSDOM } = require("jsdom");
const H = require("./_harness"), html = H.appHtml();

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 80));

async function boot(seed) {
  const errors = [];
  const dom = new JSDOM(html, {
    url: "https://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) {
      w.addEventListener("error", e => errors.push(String(e.message)));
      w.localStorage.setItem("fuel.flags.v1", JSON.stringify({ zeroReset: 1, calcNet: 1, snap1: 1, liq1: 1 }));
      if (seed) w.localStorage.setItem("fuel.v1", JSON.stringify(seed));
    }
  });
  const w = dom.window;
  await tick(150);
  return { w, d: w.document, ev: x => w.eval(x), errors };
}

(async () => {
  let { d, ev, errors } = await boot();
  const T = ev("todayStr()"), Y = ev(`addDays(todayStr(), -1)`), Y2 = ev(`addDays(todayStr(), -2)`);
  ev(`S.goals.maintenance = 2400; S.goals.surplus = 250; S.profile = S.profile || {};
      S.days["${Y}"] = emptyDay(); S.days["${Y}"].meals.lunch.push({id:"a", n:"Meal", cal:2650, p:150, c:300, f:80, kind:"food"});
      S.days["${Y2}"] = emptyDay(); S.days["${Y2}"].meals.lunch.push({id:"b", n:"Meal", cal:1200, p:60, c:100, f:40, kind:"food"});
      save(); renderAll();`);
  await tick();

  console.log("rings around the day numbers");
  const btn = ks => [...d.querySelectorAll("#weekStrip .wday")].find(b => (b.getAttribute("aria-label") || "").indexOf(String(new Date(ks + "T12:00:00").getDate())) >= 0 && b.querySelector(".wring"));
  const ringOf = ks => ev(`dayRing("${ks}")`);
  ok(d.querySelectorAll("#weekStrip .wday .wn .wring").length === 7, "every day in the strip has a ring");
  const ry = ringOf(Y);
  ok(/wr-fill/.test(ry.svg) && /stroke="#22b573"/.test(ry.svg), "a day at its goal: full ring, green");
  ok(/100% of goal/.test(ry.label), "it reads 100% of goal for VoiceOver");
  const r2 = ringOf(Y2);
  ok(/wr-fill/.test(r2.svg) && !/stroke="#22b573"/.test(r2.svg) && !/stroke="#fff"/.test(r2.svg), "a day well short: part ring in the warning colour");
  ok(/45% of goal/.test(r2.label), "and says how far it got (" + r2.label + ")");
  const r3 = ringOf(ev(`addDays(todayStr(), -3)`));
  ok(/wr-trk/.test(r3.svg) && !/wr-fill/.test(r3.svg), "a day with nothing logged: just the empty track");
  const rf = ringOf(ev(`addDays(todayStr(), 1)`));
  ok(/wr-fut/.test(rf.svg), "a day to come: dotted");
  const rt = ringOf(T);
  ok(!/wr-fill/.test(rt.svg), "today with nothing yet: no fill");
  ev(`S.days[todayStr()] = emptyDay(); S.days[todayStr()].meals.lunch.push({id:"c", n:"Meal", cal:600, p:30, c:60, f:20, kind:"food"}); save();`);
  ok(/stroke="#fff"/.test(ringOf(T).svg), "today part way: white, no verdict while you're still eating");

  console.log("no dot under the date");
  ok(d.querySelectorAll("#weekStrip .wdot, #weekStrip .wdots").length === 0, "the strip has no dots");

  console.log("looking at a day doesn't save an empty one");
  const D5 = ev(`addDays(todayStr(), -5)`);
  ev(`delete S.days["${D5}"]; dayOffset = -5; renderAll(); openCopySheet("lunch");`); await tick();
  ok(!ev(`!!S.days["${D5}"]`), "opening Copy meal on an empty day adds no record");
  ev(`closeSheet()`);
  ev(`openCloseSheet()`); await tick();
  ok(!ev(`!!S.days["${D5}"]`), "opening Close day on an empty day adds no record");
  ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));

  console.log("empty records saved before are dropped on load");
  const st = JSON.parse(ev(`JSON.stringify(S)`));
  st.days["2026-01-01"] = { meals: { breakfast: [], lunch: [], dinner: [], snacks: [], supplements: [], drinks: [] }, waterOz: 0 };
  st.days["2026-01-02"] = { meals: { breakfast: [], lunch: [], dinner: [], snacks: [], supplements: [], drinks: [] }, waterOz: 0, energy: 3 };
  st.days["2026-01-03"] = { meals: { breakfast: [], lunch: [], dinner: [], snacks: [], supplements: [], drinks: [] }, waterOz: 16 };
  ({ ev, errors } = await boot(st));
  ok(!ev(`!!S.days["2026-01-01"]`), "a bare empty day is dropped");
  ok(ev(`!!S.days["2026-01-02"]`), "a day with energy logged stays");
  ok(ev(`!!S.days["2026-01-03"]`), "a day with water stays");
  ok(ev(`S.days["${Y}"].meals.lunch.length`) === 1, "logged days are untouched");
  ok(errors.length === 0, "no page errors after reload");

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
