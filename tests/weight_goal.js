/* Weight goal system (2026.11.30-i): one goal state for every surface.
   Pins:
   1. Setting a goal starts it from today's weight, dated today (the card used to show
      that weight next to the date of the first-ever weigh-in).
   2. A goal you reach or pass in its direction is "reached" everywhere: never
      "trending away", never "2 lb to go", the ring is full.
   3. One week count for the same goal on every surface.
   4. The calorie plan is checked: a goal below your weight on a bulk, or a gain goal on
      Maintain, says so. The badge names the real plan (custom surplus included).
   5. The trend rate shows without a goal; the month milestone is a checkpoint (not a
      replacement) while a goal is set, and is dated from today. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ FAIL: " + n); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 80));

(async () => {
  const errors = [];
  const dom = new JSDOM(html, { url: "https://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) { w.addEventListener("error", e => errors.push(String(e.message))); w.localStorage.setItem("fuel.flags.v1", JSON.stringify({ zeroReset: 1, calcNet: 1 })); } });
  const w = dom.window, ev = x => w.eval(x), doc = w.document;
  const t = id => (doc.getElementById(id) || {textContent: ""}).textContent.replace(/\s+/g, " ").trim();
  await tick();
  /* +0.5 lb/wk for four weeks, a little noise */
  ev(`S.goals.profile = Object.assign(S.goals.profile, {sex:"m", age:24, ageAsOf:todayStr(), heightIn:70, weightLb:160, activityKey:"moderate"});
    const T = todayStr(); S.weights = []; for(let i=28;i>=1;i-=2) S.weights.push({d:addDays(T,-i), w:Math.round((160 + (28-i)*0.07 + (i%4 ? 0.3 : -0.3))*10)/10});
    commitGoals("t"); aiSetRate(0.5); save(); renderProgress();`);
  const cur = ev("curBodyWeight()");

  console.log("no goal");
  ok(/lb\/wk/.test(t("roadRateVal")), "the trend rate shows without a goal (" + t("roadRateVal") + ")");
  ok(/Use as goal/.test(t("wtGoalProg")), "with no goal the month milestone can become your goal");

  console.log("setting a goal");
  ev(`document.getElementById("wtGoalEditInput").value = "170"; document.getElementById("wtGoalEditSave").click();`);
  ok(ev("S.goals.weight") === 170 && ev("S.goals.weightStart") === cur && ev("S.goals.weightStartD") === ev("todayStr()"), "the goal starts from today's weight, dated today");
  const today = new w.Date(ev("todayStr()") + "T12:00:00").toLocaleDateString(undefined, {month: "short", day: "numeric"});
  ok(t("roadStartDate") === today && t("roadNetVal") === "+0.0 lb", "the card's start shows that weight with today's date (" + t("roadStartDate") + ")");
  const weeks = ev("goalProjection().rangeTxt").replace("≈", "");
  ok(t("trajSub").includes(weeks) && t("roadSummary").includes(weeks) && t("wtGoalProg").includes(weeks) && ev("wtStatusText()").includes(weeks), "one week count everywhere (" + weeks + ")");
  ok(/Checkpoint in a month/.test(t("wtGoalProg")) && !/Use as goal/.test(t("wtGoalProg")), "with a goal set, the milestone is a checkpoint, not a replacement");
  const msDate = ev("suggestedMilestone().dateStr"), in30 = new w.Date(ev("addDays(todayStr(),30)") + "T12:00:00").toLocaleDateString(undefined, {month: "short", day: "numeric"});
  ok(msDate === in30, "the milestone is a month from today (" + msDate + ")");

  console.log("reached and passed");
  ev(`S.goals.weight = 160; S.goals.weightStart = 158; S.goals.weightStartD = addDays(todayStr(),-30); save(); renderProgress();`);
  ok(ev("weightGoalState().reached") && ev("trendState().vsGoal") === "at", "a gain goal you've passed is reached");
  ok(/Reached/.test(t("roadGoalEta")) && t("roadToGoVal") === "Done" && /You reached 160\.0 lb/.test(t("roadSummary")), "the card says reached, not 'to go'");
  ok(t("trajHead") === "Goal reached" && !/away/.test(t("trajSub")) && !/away/.test(ev("wtStatusText()")), "nothing says 'trending away'");
  ok(new RegExp("Goal reached · " + (ev("curBodyWeight()") - 160).toFixed(1).replace(".", "\\.") + " lb past it").test(t("wtGoalProg")) && doc.querySelector(".wgoalbar.done") && /100%/.test(t("wtGoalProg")), "the sheet says how far past (from the 7-day average), with a full green bar");
  ok(doc.getElementById("wtFill").getAttribute("data-lvl") === "100" && doc.getElementById("wtHero").getAttribute("data-st") === "reached", "the gauge is full and gold"); /* 2026.12.06-b: the liquid gauge replaced the ring */
  ok(/Use as goal/.test(t("wtGoalProg")), "a reached goal offers a next goal");
  ev(`S.goals.weight = curBodyWeight(); S.goals.weightStart = 158; save(); renderProgress();`);
  ok(/At your goal/.test(ev("wtStatusText()")) && t("trajHead") === "Goal reached", "exactly at goal reads the same everywhere");

  console.log("goal vs calorie plan");
  ev(`setWeightGoal(155); renderProgress();`);
  ok(/works against a lower goal/.test(t("roadSummary")) && /works against a lower goal/.test(t("wtGoalProg")), "a lower goal on a bulk explains the plan works against it");
  ok(/lose/.test(t("wtGoalProg")), "a lower goal reads 'to lose'");
  ev(`aiSetRate(0); setWeightGoal(170); renderProgress();`);
  ok(/set to Maintain/.test(t("roadSummary")) && t("roadPill") === "Maintain", "a gain goal on Maintain says to pick a gain rate");
  ev(`S.goals.mode = "custom"; S.goals.surplusMode = "custom"; S.goals.surplus = 400; commitGoals("t"); save(); renderProgress();`);
  ok(/^Bulk · \+0\.8 lb\/wk$/.test(t("roadPill")), "the badge names a custom surplus by its pace (" + t("roadPill") + ")");
  ev(`S.weights = S.weights.slice(-2); save(); renderProgress();`);
  ok(/Plan/.test(t("roadGoalEta")) && /plan's pace/.test(t("trajSub")), "with too few weigh-ins, the plan's pace gives an estimate");

  console.log("clearing");
  ev(`document.getElementById("wtGoalEditClear").click();`);
  ok(ev("S.goals.weight") === 0 && !ev("S.goals.weightStartD"), "clearing the goal clears its start");
  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
