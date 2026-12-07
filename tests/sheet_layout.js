/* Fuel 2026.12.02-p: one layout across the app (from the Training sheet).
   1. Day scores: Adherence, Fatigue and Bloat are tabs; a tab switches in place and never
      leaks into the Training sheet's remembered tab.
   2. Each score sheet: a caption, squares, reasons as cards, detail folded.
   3. Text sheets: each "Label: detail" paragraph folds under its label; the lead line and
      safety notes stay open. The calorie goal shows its numbers as squares.
   4. Groceries: List, Add and Running low are tabs with counts.
   5. Medal case: rarity squares filter the collection.
   6. Progress weekly review is a grid of squares; the custom food form folds its optional part.
   7. Quit tracker: the nicotine card no longer shows the alcohol note.
   8. The diary dial (q, r): two full circles; maintenance and surplus over the top, the zone and
      the three scores under the bottom. */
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
  ev(`S.customFoods.push(
    {n:"Meal", s:"1 plate", g:400, cal:900, p:50, c:100, f:30, nutrs:[{n:"Sodium", amt:2600, u:"mg"}], kind:"food"},
    {n:"Oats", s:"1 cup", g:80, cal:300, p:10, c:54, f:5, nutrs:[], kind:"food", pr:4, ps:10});
    S.goals.maintenance = 2600; S.goals.surplus = 250; S.goals.mode = "lean"; S.goals.protein = 150; S.goals.carbs = 330; S.goals.fat = 80;
    S.goals.profile.activityKey = "moderate"; S.goals.profile.sex = "m"; S.goals.profile.weightLb = 180; S.weights = [];
    S.days = {}; save();`);
  const log = (m, n, q, ds) => ev(`(()=>{ const k=${JSON.stringify(ds)}||todayStr(); if(!S.days[k]) S.days[k]=emptyDay(); const e=snapEntry(findFood(${JSON.stringify(n)}), ${q||1}); e.t=Date.now(); S.days[k].meals.${m}.push(e); save(); })()`);
  for (let i = 1; i <= 6; i++) log("lunch", "Meal", 4, ev(`addDays(todayStr(),-${i})`));
  log("lunch", "Meal", 1);
  ev(`renderDiary()`);
  const ib = () => $("infoBody");

  console.log("day scores: three tabs");
  ev(`openInfo("scores")`);
  ok($("infoTitle").textContent === "Day scores" && ib().querySelectorAll(".wotile").length === 3, "the sheet opens with three score squares");
  ok(ib().querySelector('.wopane.on[data-pane="adh"]') && ib().querySelector(".wopanes").dataset.tab === "adh", "Adherence is the first tab");
  ib().querySelector('[data-wotab="fatigue"]').click();
  ok(ib().querySelector('.wopane.on[data-pane="fatigue"]') && !ib().querySelector('.wopane.on[data-pane="adh"]'), "tapping Fatigue shows only its pane");
  ok(ib().querySelector('[data-wotab="fatigue"]').classList.contains("on") && ib().querySelector('[data-wotab="fatigue"]').getAttribute("aria-pressed") === "true", "…and marks its square");
  ok(ev(`woInfoTab`) === null, "a score tab never becomes the Training sheet's tab");
  ev(`openInfo("training")`);
  ok(/^(growth|recovery|adherence)$/.test(ib().querySelector(".wopanes").dataset.tab), "the Training sheet still opens on one of its own tabs");

  console.log("score sheets: caption, squares, cards, folds");
  ev(`openInfo("adh")`);
  ok(ib().querySelector(".wocap") && ib().querySelectorAll(".wosqs .wosq").length >= 3, "Adherence: a caption and its numbers as squares");
  ok([...ib().querySelectorAll(".wofold > summary")].some(s => /Where it's heading/.test(s.textContent)), "where it's heading folds");
  ok(/Misses: 6 over/.test(ib().textContent), "the misses line stays: " + (ib().querySelector(".womiss") || {}).textContent);
  ev(`openInfo("bloat")`);
  ok(ib().querySelector(".wosq.wide") && ib().querySelector(".wofacts .wofact"), "Bloat: one wide square and the reasons as cards");
  const fact = ib().querySelector(".wofact");
  ok(fact && fact.querySelector("b") && !/ — /.test(fact.querySelector("b").textContent), "a reason's card leads with the what; the why sits under it: " + (fact && fact.querySelector("b").textContent));
  const em = fact && fact.querySelector("em");
  if (em) { fact.click(); ok(fact.classList.contains("full"), "tapping a card shows its whole why"); }
  ok(ib().querySelector("details.isrc"), "the method folds under How it's worked out");
  ev(`openInfo("fatigue")`);
  ok(/Fatigue today/.test(ib().textContent) && ib().querySelector(".wosq.wide"), "Fatigue: caption names the day, one wide square");

  console.log("text sheets fold by topic");
  ev(`openInfo("athlete")`);
  const folds = [...ib().querySelectorAll(":scope > details.ifold")];
  ok(folds.length >= 4, "How your number works: " + folds.length + " topics fold under their labels");
  ok(ib().firstElementChild.classList.contains("irow"), "the lead line stays open");
  ok(folds.some(f => /Macros/.test(f.querySelector("summary").textContent)) && /2\.2 g\/kg/.test(ib().textContent), "a fold keeps its text (Macros: 2.2 g/kg)");
  ok(folds.every(f => /^[A-Z]/.test(f.querySelector(".wofold-b").textContent.trim())), "the text under each label starts with a capital");
  ev(`openInfo("health")`);
  ok(ib().querySelector(":scope > .ikeep") && /Not medical advice/.test(ib().querySelector(":scope > .ikeep").textContent), "the safety note stays open");
  ev(`openInfo("water")`);
  ok(ib().querySelectorAll(".wosqs .wosq").length === 2 && [...ib().querySelectorAll("details.ifold summary")].some(s => /What raises it/.test(s.textContent)), "Water target: squares, then topics");
  ev(`S.goals.profile.age = 25; S.goals.profile.heightIn = 70; S.goals.profile.units = "imp"; commitGoals("t"); openInfo("goaldetail")`);
  const gt = ev(`Math.round(goalTotal()).toLocaleString()`);
  ok(ib().querySelectorAll(".wosqs .wosq").length === 3 && ib().querySelector(".wosq.wide").textContent.includes(gt), "calorie goal: daily goal (" + gt + "), maintenance and surplus as squares");

  console.log("groceries: tabs");
  ev(`S.groceries = []; save(); showView("groceries")`);
  ok(d.querySelector('#grocTabs [data-vtab="add"]').classList.contains("on") && d.querySelector('.card[data-vpane="add"]').classList.contains("vshow"), "an empty list opens on Add");
  ok(!d.querySelector('.card[data-vpane="list"]').classList.contains("vshow"), "…with the list card hidden");
  ev(`S.groceries.push({n:"Oats", qty:2}); save(); renderGroceries()`);
  ok($("grocTabList").textContent === "2" || $("grocTabList").textContent === "1", "the List square counts what's left: " + $("grocTabList").textContent);
  ok($("grocTabListSub").textContent === "$8.00", "…and the predicted total: " + $("grocTabListSub").textContent);
  d.querySelector('#grocTabs [data-vtab="list"]').click();
  ok(d.querySelector('.card[data-vpane="list"]').classList.contains("vshow") && !d.querySelector('.card[data-vpane="add"]').classList.contains("vshow"), "tapping List shows the list");
  ok(+$("grocTabAdd").textContent >= 2, "the Add square counts your foods: " + $("grocTabAdd").textContent);
  ev(`showView("diary"); showView("groceries")`);
  ok(d.querySelector('#grocTabs [data-vtab="list"]').classList.contains("on"), "coming back keeps your tab");

  console.log("medal case: rarity squares");
  ev(`showView("medals")`);
  ok(d.querySelectorAll("#mCaseBar .rtab").length === 6 && d.querySelector('#mCaseBar [data-rtab="all"]').classList.contains("on"), "All plus five rarities, All first");
  const allGroups = d.querySelectorAll("#mCaseGroups .casegrid").length;
  d.querySelector('#mCaseBar [data-rtab="rare"]').click();
  ok(allGroups === 5 && d.querySelectorAll("#mCaseGroups .casegrid").length === 1 && /Rare/.test($("mCaseGroups").textContent), "tapping Rare shows only rare medals");
  d.querySelector('#mCaseBar [data-rtab="all"]').click();

  console.log("weekly review, custom food form, quit tracker");
  ev(`showView("progress"); paintWeeklyReview()`);
  ok($("wkrevRows").classList.contains("wosqs") && $("wkrevRows").querySelectorAll(".wosq").length >= 4, "the weekly review is a grid of squares");
  ev(`resetCustomForm()`);
  ok($("cMore") && $("cMore").open === false && $("cMore").contains($("cPrice")) && $("cMore").contains($("cLoc")) && $("cMore").contains($("cGrocRow")), "a new food: price, store and groceries fold away");
  ev(`editCustomFood("Oats")`);
  ok($("cMore").open === true && $("cPrice").value === "4", "editing a food with a price opens the fold so you see it");
  ev(`document.querySelectorAll(".sheet.open").forEach(s=>s.classList.remove("open"))`);
  ev(`showView("quit")`);
  const nic = $("qtNic"), alc = $("qtAlc");
  ok(nic && !/social drinker/.test(nic.textContent) && /lungs/.test(nic.textContent), "the nicotine card has its own note");
  ok(alc && /social drinker/.test(alc.textContent), "the alcohol card keeps its note");

  console.log("diary dial: the zone arc under the score arcs (2026.12.02-q)");
  ev(`showView("diary"); renderDiary()`);
  const pctTxt = $("progPct").textContent, zDash = parseFloat($("spFill").getAttribute("stroke-dasharray"));
  ok(/^\d+%$/.test(pctTxt) && Math.abs(zDash - parseInt(pctTxt, 10)) <= 0.5, "the zone arc fills to the % of goal eaten: " + pctTxt + " → dash " + zDash);
  ok($("zoneName").textContent === "DEFICIT" && /^#e8484d$/i.test($("zoneG0").getAttribute("stop-color")), "under maintenance: DEFICIT, red (the shared scale) toward orange");
  const mx = +$("spMark").getAttribute("x1"), my = +$("spMark").getAttribute("y1");
  const ang = Math.atan2(my - 164, mx - 160) * 180 / Math.PI, want = ev("ZONE_ARC.a0") - (ev("ZONE_ARC.a0") - ev("ZONE_ARC.a1")) * ev(`S.goals.maintenance/(S.goals.maintenance+S.goals.surplus)`);
  ok(Math.abs(ang - want) < 0.5 && Math.abs(Math.hypot(mx - 160, my - 164) - 130) < 0.5, "the tick sits on the arc at maintenance: " + ang.toFixed(1) + "° (want " + want.toFixed(1) + "°)");
  ok(/^\d\/5$/.test($("tiredNumH").textContent) && $("tiredWheelH").getAttribute("role") === "button" && $("tiredWheelH").getAttribute("tabindex") === "0", "score arcs read like 2/5 and are focusable buttons");

  console.log("diary dial: two full circles (2026.12.02-r)");
  const P = (dAttr) => { const m = dAttr.match(/^M([\d.]+) ([\d.]+)A([\d.]+) [\d.]+ 0 0 (\d) ([\d.]+) ([\d.]+)$/); return m && { x0: +m[1], y0: +m[2], r: +m[3], sweep: +m[4], x1: +m[5], y1: +m[6] }; };
  const top = P($("ringMaint").getAttribute("d")), bot = P($("spFill").getAttribute("d")), sTop = P($("ringSurp").getAttribute("d")), fat = P($("tiredArcH").getAttribute("d")), adh = P($("adhArcH").getAttribute("d"));
  /* 2026.12.02-ab: the top arc sits midway between the two bottom circles, and both halves stop short of the middle line */
  ok(Math.abs(top.r - (bot.r + fat.r) / 2) < 0.01 && top.sweep === 1 && bot.sweep === 0 && fat.sweep === 0, "maintenance over the top, midway between the zone and the score circles: r " + top.r);
  const capT = 13, capZ = 7, capS = 4; /* round caps reach half the stroke past each end */
  ok(164 - (top.y0 + capT) >= 7 && (bot.y0 - capZ) - 164 >= 7 && (fat.y0 - capS) - 164 >= 7 && Math.abs((bot.y0 - capZ) - (fat.y0 - capS)) < 0.5, "top and bottom stop short of the middle line with a clear gap, the two bottom circles level");
  ok(Math.abs(top.y0 - top.y1) < 0.01 && Math.abs(bot.y0 - bot.y1) < 0.01 && Math.abs(fat.y0 - adh.y1) < 0.01, "both sides match");
  ok(sTop.sweep === 1 && sTop.r === top.r && Math.abs(sTop.x0 - top.x0) < 0.01 && Math.abs(sTop.x1 - top.x1) < 0.01, "the surplus lies over the maintenance line, the same size (2026.12.02-x)");
  ok(!$("dial").querySelector(".ring > svg") && $("dial").querySelector(".ring #ringCenter") && $("dial").querySelector(".ring #aiFace"), "the middle keeps the numbers and the helper face, with no old ring circles");
  const mFr = ev(`totals(todayStr()).cal / S.goals.maintenance`), mPct = Math.round(mFr * 100);
  ok($("maintPctH").textContent === mPct + "%" && Math.abs(parseFloat($("ringMaint").getAttribute("stroke-dasharray")) - mFr * 100) < 0.01, "the maintenance arc fills to " + mPct + "% and says so");
  ok($("surpPctH").textContent === "0%" && $("ringSurp").classList.contains("dnone"), "under maintenance the surplus arc is empty (no dot)");
  $("calArcs").dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
  ok($("infoTitle").textContent === "Your calorie goal", "tapping the top half opens your calorie goal");
  ev(`document.querySelectorAll(".sheet.open").forEach(s=>s.classList.remove("open"))`);

  ev(`S.days[todayStr()].meals.lunch.push(snapEntry(findFood("Meal"), 3)); save(); renderDiary()`);
  ok($("zoneName").textContent === "WELL OVER TARGET" && $("spMark").style.display === "", "far past the goal (over 115%): WELL OVER TARGET, the band the week squares count (2026.12.06-j)");
  ok($("maintPctH").textContent === "100%" && $("ringMaint").getAttribute("stroke-dasharray") === "100.00 100", "on a bulk, maintenance stops at 100%; the rest is surplus");
  ok(parseInt($("surpPctH").textContent, 10) >= 100 && $("ringSurp").getAttribute("stroke-dasharray") === "100.00 100" && /0f7f4b|15, 127, 75/.test($("ringSurp").style.stroke), "past 115% the surplus arc is full and dark green, like WELL OVER TARGET (2026.12.06-q): " + $("surpPctH").textContent);
  ev(`S.goals.surplus = 0; save(); renderDiary()`);
  ok($("surpPctH").textContent === "OFF" && $("ringSurp").classList.contains("dnone") && +$("maintPctH").textContent.replace("%", "") > 100, "maintaining: SURPLUS OFF, maintenance shows the whole goal (" + $("maintPctH").textContent + ")");

  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
