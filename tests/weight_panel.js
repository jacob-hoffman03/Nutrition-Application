/* The weight panel and chart redesign (2026.12.06-b).
   Panel: a liquid gauge fills toward the target, the ring lights a segment per weigh-in this week,
   one status colours everything (on pace / a bit fast or slow / holding / off course / reached /
   building / no target), the track shows where the plan says you'd be, and the tiles are toned by
   whether each number heads toward the target.
   Chart: a time-aware trend line over the whole history, a stem from the trend to every weigh-in
   (green toward the goal, red away), dots even without a calorie goal, and a dashed projection. */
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
  const st = () => $("wtHero").getAttribute("data-st");

  console.log("no weigh-ins, no target");
  ev(`showView("progress")`); await tick();
  ok(st() === "none" && $("wtFill").getAttribute("data-lvl") === "0", "an empty gauge and 'No target'");
  ok($("roadWiVal").textContent === "0/7" && $("wtWeek").querySelectorAll("circle").length === 7, "seven empty weigh-in segments");

  console.log("five weeks of bulking at the plan's pace");
  ev(`Object.assign(S.goals.profile, {units:"imp", sex:"m", age:24, ageAsOf:todayStr(), heightIn:70, weightLb:150, activityKey:"moderate"});
      commitGoals("t"); aiSetRate(0.5);
      const T = todayStr(); S.weights = [];
      for(let i=35;i>=0;i--){ if(i%6===4) continue; S.weights.push({d:addDays(T,-i), w:Math.round((150 + (35-i)*0.07 + (i%2 ? 0.4 : -0.4))*10)/10}); }
      S.goals.weight = 158; S.goals.weightStart = 150; S.goals.weightStartD = addDays(T,-35); save(); renderProgress();`);
  await tick();
  const lvl = +$("wtFill").getAttribute("data-lvl");
  ok(lvl > 20 && lvl < 50, "the gauge fills to the share of the way there: " + lvl + "%");
  ok(/% there/.test($("wtCirclePct").textContent), "the gauge says how far: " + $("wtCirclePct").textContent);
  ok(["good", "warn"].includes(st()), "status reads the pace: " + st() + " (" + $("roadStatus").textContent + ")");
  ok(/to gain/.test($("roadToGoLbl").textContent), "the side says what's left to gain");
  const have = ev(`weekDays(0).filter(x => S.weights.some(p => p.d===x.k)).length`);
  ok($("roadWiVal").textContent === have + "/7" && $("wtWeek").querySelectorAll("circle.on").length === have, "the ring and the tile count this week's weigh-ins: " + have);
  ok(!$("roadPlanTick").hidden && /plan/.test($("roadPlanNote").textContent), "the plan marker shows with ahead / behind: " + $("roadPlanNote").textContent);
  ok(Math.abs(parseFloat($("roadTrackFill").style.width) - lvl) < 1 && $("roadPin").style.left === $("roadTrackFill").style.width, "the track fill and pin sit at the gauge's level");
  ok($("wtTileNet").getAttribute("data-t") === "good", "a gain toward a higher target is toned good");
  ok($("wtSpark").querySelector(".sp-line") && $("wtSpark").querySelectorAll(".sp-dot").length >= 10, "the sparkline draws 3 weeks of weigh-ins and the trend");

  console.log("status colours");
  ev(`S.goals.weight = 140; S.goals.weightStart = 150; save(); renderProgress();`); await tick();
  ok(st() === "bad" && /Off course/.test($("roadStatus").textContent), "gaining toward a lower target is off course");
  ok($("wtTileNet").getAttribute("data-t") === "bad", "and the change tile is toned against it");
  ev(`S.goals.weight = 152; S.goals.weightStart = 150; save(); renderProgress();`); await tick();
  ok(st() === "reached" && $("wtFill").getAttribute("data-lvl") === "100", "past the target: gold and full");
  ev(`S.goals.weight = 0; S.goals.weightStart = 0; S.goals.weightStartD = ""; save(); renderProgress();`); await tick();
  ok(st() === "none" && /Tap/.test($("wtCirclePct").textContent), "no target: the gauge asks you to set one");

  console.log("the chart");
  ev(`S.goals.weight = 158; S.goals.weightStart = 150; S.goals.weightStartD = addDays(todayStr(),-35); save(); renderProgress(); openWtDetail(); wRange = 30; renderProgress();`); await tick();
  const svg = $("weightChart");
  const stems = svg.querySelectorAll("line.wstem");
  ok(stems.length >= 10, "a stem from the trend to each weigh-in: " + stems.length);
  /* 2026.12.10-e: Health style: faint stems in the theme colour (they were green/red), the detail in the readout */
  ok([...stems].every(l => l.getAttribute("stroke") === ev("THEME.ink")), "stems are one colour, like Health's day ranges");
  ok([...svg.querySelectorAll("line")].some(l => l.getAttribute("stroke-dasharray") === "5,5"), "a dashed projection carries the trend forward");
  ok(/your pace|plan's pace/.test($("wGoalLegend").textContent) && /morning weigh-in/.test($("wGoalLegend").textContent) && /trend/.test($("wGoalLegend").textContent), "the key names the weigh-ins, the trend and the projection");
  ok(/above the trend|below the trend|on the trend/.test($("wRead").textContent), "the readout says where the newest weigh-in sat against the trend: " + $("wRead").textContent);
  ok($("wTrendStats").querySelectorAll(".hl-stat").length === 4 && /Lowest/.test($("wTrendStats").textContent) && /Pace/.test($("wTrendStats").textContent), "Health-style tiles under the chart");
  /* 2026.12.12: the headline is the one current weight (the 7-day average), the same as Progress and BMI */
  ok(Math.abs(parseFloat($("wtTrendNum").textContent) - ev(`goalWeight().lb`)) < 0.051 && $("wtTrendNum").textContent === $("wtCircleNum").textContent, "the Weight page headline is the 7-day average, the same as Progress: " + $("wtTrendNum").textContent);
  ok(!svg.querySelector("#wtAreaG") && svg.querySelector("path.w-trend"), "one trend line, no shaded area (Health style)");
  const first = ev(`S.weights.slice().sort((a,b)=>a.d<b.d?-1:1)[0].d`);
  ev(`wRange = 365; renderProgress();`); await tick();
  const al = svg.getAttribute("aria-label");
  ok(!/\d{4}/.test(al), "a year's range with 5 weeks of weigh-ins starts near the first one: " + al);

  console.log("the trend line");
  const flat = ev(`JSON.stringify(wTrendLine([{d:"2026-01-01",w:150},{d:"2026-01-02",w:150},{d:"2026-01-03",w:150}]).map(p=>p.w))`);
  ok(flat === "[150,150,150]", "steady weigh-ins give a steady line");
  const gap = ev(`(function(){ const a = wTrendLine([{d:"2026-01-01",w:150},{d:"2026-01-02",w:150},{d:"2026-01-03",w:150},{d:"2026-01-04",w:152}]).pop().w,
      b = wTrendLine([{d:"2026-01-01",w:150},{d:"2026-01-02",w:150},{d:"2026-01-03",w:150},{d:"2026-01-08",w:152}]).pop().w; return [a, b]; })()`);
  ok(gap[1] > gap[0] && gap[0] > 150 && gap[1] < 152, "a weigh-in after a gap moves the trend further, never past it: " + gap.map(v => v.toFixed(2)).join(" vs "));
  const one = ev(`wTrendLine([{d:"2026-01-01",w:150},{d:"2026-01-02",w:156},{d:"2026-01-03",w:150}])[0].w`);
  ok(one > 150 && one < 152, "one odd morning early on doesn't set the start: " + one.toFixed(2));

  ok(!errors.length, "no page errors " + errors.join("; "));
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
