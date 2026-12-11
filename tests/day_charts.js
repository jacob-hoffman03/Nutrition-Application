/* Day-by-day panel + weight-dot context + maintenance sparkline.
   Panel (2026.10.18-d): mirrors This week — Carbs/Water/Sodium categories,
   7-day window, < > paging. Runs on Jay's real export (fuel-data-8): the
   current window (Oct 12-18) contains Oct 15's 8,085 mg sodium day ("8.1k")
   and his flat-127 fed week; the weight chart (All range) must show BOTH dot
   kinds; the sparkline renders from his real 17-entry adaptiveHist. */
const fs = require("fs"), path = require("path"), os = require("os");
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nxdc-"));
fs.writeFileSync(path.join(tmp, "harness.html"), html.replace('persistence:"local"', 'persistence:"memory"'));

let pass = 0, fail = 0;
function ok(c, m){ if(c){ pass++; } else { fail++; console.log("  FAIL", m); } }

const EXPORT = JSON.parse(require("./_harness").fixtureOrSkip("day_charts"));

const dom = new JSDOM(fs.readFileSync(path.join(tmp, "harness.html"), "utf8"), {
  url: "https://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
  beforeParse(w){
    w.localStorage.setItem("fuel.flags.v1", JSON.stringify({ zeroReset: 1, calcNet: 1 }));
    w.localStorage.setItem("fuel.v1", JSON.stringify(EXPORT));
  }
});
const w = dom.window;
const sleep = ms => new Promise(r=>setTimeout(r, ms));

(async ()=>{
  await sleep(500);
  const ev = x => w.eval(x);
  const doc = w.document;

  /* --- This week (2026.12.04): six metric squares pick one chart; one calendar week for all --- */
  ev('S.weekMetric = "c"; weekOffset = 0; renderProgress()');
  const bars = () => doc.getElementById("bars7");
  ok(doc.querySelectorAll("#weekTiles [data-wkm]").length === 6, "six metric squares: Calories, Protein, Carbs, Fat, Water, Sodium");
  ok(bars().querySelectorAll(".bcol").length === 7, "chart renders 7 day columns, got " + bars().querySelectorAll(".bcol").length);
  ok(doc.getElementById("anaUnit").textContent === "g", "Carbs picked: unit g");
  ok(/average|today so far|no logged days/.test(doc.getElementById("anaAvg").textContent), "avg line populated: '" + doc.getElementById("anaAvg").textContent + "'");
  ok(/\u2013/.test(doc.getElementById("anaRange").textContent), "the card names this week's dates: " + doc.getElementById("anaRange").textContent);
  ok(doc.getElementById("pgWkNext").disabled === true && doc.getElementById("pgWkPrev").disabled === false, "nav state: next disabled at current week, prev enabled");
  ok(doc.querySelector('#weekTiles [data-wkm="c"]').classList.contains("on"), "Carbs square marked on");

  /* --- Sodium --- */
  doc.querySelector('#weekTiles [data-wkm="sod"]').click();
  ok(bars().innerHTML.includes("8.1k"), "sodium bars show Oct 15's 8,085 mg as 8.1k");
  ok(doc.getElementById("anaUnit").textContent === "mg", "sodium unit is mg");
  ok(/Sodium averaged/.test(doc.getElementById("dbNote").textContent), "vs-last-week note renders for sodium: '" + doc.getElementById("dbNote").textContent + "'");

  /* --- Water --- */
  ev('S.weekMetric = "wtr"; paintWeek()');
  ok(bars().querySelectorAll(".bcol").length === 7 && doc.getElementById("anaUnit").textContent === "oz", "water renders 7 columns, unit oz");

  /* --- Paging back one week: Oct 5 - Oct 11 --- */
  ev('S.weekMetric = "c"; weekOffset = 1; paintWeek()');
  const lbl = doc.getElementById("anaRange").textContent;
  ok(lbl.includes("Oct 5") && lbl.includes("Oct 11"), "backtrack label names the week, got '" + lbl + "'");
  ok(bars().querySelector(".bdn").textContent === "5", "first column is Monday Oct 5");
  ok(doc.getElementById("pgWkNext").disabled === false, "next re-enables after paging back");
  ev("weekOffset = 0; paintWeek()");

  /* --- Weight chart dots (All range so Sep light days are in view) --- */
  ev("wRange = 0");
  ev("paintWeightChart(sortedWeights())");
  const svg = doc.getElementById("weightChart").innerHTML;
  /* 2026.12.10-e: Health style: one dot style; a light or full day before is named in the readout */
  const dots = (svg.match(/class="hl-dot w-dot"/g) || []).length;
  ok(dots >= 1, "weigh-in dots drawn, got " + dots);
  const tips = ev("JSON.stringify(document.getElementById('weightChart')._tip.pts.map(p=>p.fr))");
  ok(JSON.parse(tips).some(f => f >= 0 && f <= 0.6), "a light day before is known for the readout");
  const wlg = doc.getElementById("wGoalLegend");
  ok(wlg.style.display !== "none" && wlg.textContent.includes("morning weigh-in"), "the key is visible");

  /* --- Maintenance sparkline in the Autopilot card --- */
  ev("paintAutoZone()");
  const az = doc.getElementById("autoZoneP").innerHTML;
  ok(az.includes("Maintenance trend"), "sparkline block renders in Autopilot");
  ok(/Sep 29/.test(az) && /Oct 17/.test(az), "sparkline spans his real history dates (Sep 29 -> Oct 17)");

  w.close();
  console.log(`day_charts: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error("ERR", e); process.exit(1); });
