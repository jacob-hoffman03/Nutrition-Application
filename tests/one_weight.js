/* One current weight (2026.12.12).
   Every screen shows the same current weight: the 7-day average of the weigh-ins that count.
   Progress used to show the latest weigh-in, the Weight page the chart's trend line and BMI the
   7-day average, so one month of data read 180.6, 181.0 and 181.1 lb on three screens.
   Change since start compares that average with the average of your first week, not two single
   mornings (which read +0.0 lb beside a +0.2 lb/wk trend).
   The Weight page belongs to Progress, so the tab bar lights Progress's tab (Diary) whichever page
   led to it; it used to keep Profile lit when opened after a Profile page. */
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
  const t = id => ($(id) || {textContent: ""}).textContent.replace(/\s+/g, " ").trim();
  await tick(150);

  /* a month of daily weigh-ins gaining ~0.2 lb a week, with ±0.8 lb of water swing; the last
     morning is a low one, so the latest reading sits well under the average */
  ev(`Object.assign(S.goals.profile, {units:"imp", sex:"m", age:30, ageAsOf:todayStr(), heightIn:70, weightLb:180, activityKey:"moderate"});
      commitGoals("t");
      const T = todayStr(); S.weights = [];
      const swing = [0.8, -0.4, 0.3, -0.8, 0.5, -0.2, 0.6];
      for(let i=30;i>=1;i--) S.weights.push({d:addDays(T,-i), w:Math.round((180 + (30-i)*0.03 + swing[i%7])*10)/10});
      S.weights[S.weights.length-1].w = 180.0;
      save(); showView("diary"); showView("progress"); renderProgress();`);
  await tick();

  console.log("one current weight");
  const avg = ev(`goalWeight().lb`), latest = ev(`sortedWeights().slice(-1)[0].w`);
  ok(Math.abs(avg - latest) >= 0.3, "the test data's latest reading differs from the 7-day average (" + latest + " vs " + avg.toFixed(2) + ")");
  ok(ev(`curBodyWeight()`) === avg, "curBodyWeight() is the 7-day average");
  ok(t("wtCircleNum") === avg.toFixed(1), "Progress shows the 7-day average: " + t("wtCircleNum"));
  ok(/7-day avg/.test(t("wtCircleDate")), "Progress says it's an average: " + t("wtCircleDate"));
  ok(t("roadCurVal") === avg.toFixed(1) + " lb", "the Progress panel's Current tile matches: " + t("roadCurVal"));
  ev(`openWtDetail()`); await tick();
  ok(t("wtTrendNum") === avg.toFixed(1), "the Weight page headline matches: " + t("wtTrendNum"));
  ok(t("wtDetailDate").indexOf(latest.toFixed(1)) >= 0 && /7-DAY AVG/.test(t("wtdEyebrow")), "the Weight page still names the latest reading: " + t("wtDetailDate"));
  ok(Math.abs(ev(`bodyStats().wLb`) - avg) < 1e-9, "BMI and body stats use the same weight");
  const ai = ev(`aiWeightQ(null).t`);
  ok(ai.indexOf(avg.toFixed(1)) >= 0 && /7-day average/.test(ai), "the helper leads with the same weight");

  console.log("change since start");
  const start = ev(`startWeight()`);
  ok(start.n >= 2 && Math.abs(start.lb - ev(`(()=>{ const ws = goodWeights().good; const f = ws.filter(p => p.d < addDays(ws[0].d, 7)); return f.reduce((a,p)=>a+p.w,0)/f.length; })()`)) < 1e-9, "start is the average of the first week's readings (" + start.n + ")");
  const ch = ev(`weightTrend().change`);
  ok(Math.abs(ch - (avg - start.lb)) < 1e-9, "Total change is the 7-day average minus the start average: " + ch.toFixed(2));
  ok(ch > 0.3, "it shows the month's real gain (" + ch.toFixed(2) + "), not a single low morning's");
  ev(`renderProgress()`);
  const net = (avg - start.lb).toFixed(1);
  ok(t("roadNetVal") === "+" + net + " lb", "the panel's change since start matches: " + t("roadNetVal"));
  ok(t("roadStartVal") === start.lb.toFixed(1) + " lb", "the panel's start is the first-week average: " + t("roadStartVal"));
  ev(`setWeightGoal(190); renderProgress();`);
  ok(Math.abs(ev(`S.goals.weightStart`) - Math.round(avg*10)/10) < 1e-9, "a new goal starts from the 7-day average");
  ok(t("roadNetVal") === "+0.0 lb", "and change since that goal's start is zero on the day it's set");
  ev(`setWeightGoal(0)`);

  console.log("short history");
  ev(`const T = todayStr(); S.weights = [{d:addDays(T,-3), w:170}, {d:addDays(T,-2), w:171}, {d:addDays(T,-1), w:172}]; save(); renderProgress();`);
  ok(ev(`startWeight().lb`) === 170 && Math.abs(ev(`weightTrend().change`) - 1) < 1e-9, "under a week of weigh-ins: the 7-day average (171) minus the first reading (170)");
  ok(t("wtCircleNum") === "171.0", "Progress shows that average");

  console.log("the Weight page lights Progress's tab");
  const lit = () => [...d.querySelectorAll(".tab.active")].map(b => b.dataset.v).join(",");
  ev(`showView("diary"); showView("progress"); openWtDetail();`);
  ok(lit() === "diary", "from Progress: Diary (Progress's tab) stays lit");
  ev(`showView("profile"); showView("body"); openWtDetail();`);
  ok(ev("curView") === "weight" && lit() === "diary", "from a Profile page: still Progress's tab, not Profile (" + lit() + ")");
  ev(`showView("profile"); openWtDetail();`);
  ok(lit() === "diary", "straight from Profile: still Progress's tab (" + lit() + ")");
  ev(`showView("profile"); showView("settings")`);
  ok(lit() === "profile", "other sub-pages keep the tab they came from (" + lit() + ")");

  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
