/* Workout panel (2026.12.02-i).
   1. The diary's meal card is three panels that look alike: Breakfast–Dinner, Snacks +
      Supplements, Workout.
   2. Log an exercise like a food: starter list (machine, barbell…), sets × reps × weight,
      effort, a photo that stays with the exercise, cardio minutes/distance, edit, undo,
      repeat a past day, PRs, metric units.
   3. Growth, recovery and adherence scores, worked by hand below.
   4. Apple Health workouts: calories, heart rate and distance from the export, shown on
      their day, with the exercises logged during them grouped under them.
   5. (2026.12.02-k) A Health strength workout asks what it trained and counts estimated sets
      for growth and recovery; an import names the new workouts and they glow once. */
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
  const input = (el, v) => { el.value = v; el.dispatchEvent(new w.Event("input", { bubbles: true })); };
  ev(`S.customFoods.push({n:"Chicken breast", s:"4 oz (113 g)", g:113, cal:187, p:35, c:0, f:4, nutrs:[], kind:"food"});
    S.goals.maintenance = 2600; S.goals.surplus = 250; S.goals.mode = "lean"; S.goals.protein = 150; S.goals.carbs = 330; S.goals.fat = 80;
    S.goals.profile.activityKey = "moderate"; S.goals.profile.sex = "m"; S.goals.profile.weightLb = 180; S.goals.profile.units = "imp";
    S.weights = []; S.exercises = []; S.days = {}; dayOffset = 0; save(); renderDiary();`);
  const T = ev("todayStr()"), A = ev("addDays(todayStr(),-3)"), B = ev("addDays(todayStr(),-1)"), C = ev("addDays(todayStr(),-2)");

  console.log("three panels");
  const cards = [...d.querySelectorAll("#meals > .card.mealcard:not(#waterCard)")]; /* Drinks is a fourth panel, above Workout (2026.12.04-h) */
  ok(cards.length === 3 && [...d.querySelectorAll("#meals > .card.mealcard")].map(c=>c.id||"").indexOf("waterCard") < [...d.querySelectorAll("#meals > .card.mealcard")].map(c=>c.id||"").indexOf("woCard"), "the diary shows three meal-style panels, and Drinks sits above Workout, got " + cards.length);
  ok(cards[0] && /Breakfast/.test(cards[0].textContent) && /Lunch/.test(cards[0].textContent) && /Dinner/.test(cards[0].textContent) && !/Snacks/.test(cards[0].textContent), "panel 1: Breakfast, Lunch, Dinner");
  ok(cards[1] && /Snacks/.test(cards[1].textContent) && /Supplements/.test(cards[1].textContent) && !/Dinner/.test(cards[1].textContent), "panel 2: Snacks and Supplements");
  ok(cards[2] && cards[2].id === "woCard" && /Workout/.test(cards[2].textContent) && /0 workouts/.test(cards[2].querySelector(".mkcal").textContent), "panel 3: Workout, with a workout count where meals show kcal");
  ok(d.querySelectorAll("#meals [data-add]").length === 5 && !cards[2].querySelector("[data-add]"), "the five food + buttons still work; the workout + is its own");
  ok(d.querySelectorAll("#woBody").length === 1 && d.querySelectorAll("#wkBody").length === 1, "no id clash with the weight outlook card");

  console.log("log an exercise like a food");
  cards[2].querySelector("[data-woadd]").click();
  ok($("wkSheet").classList.contains("open") && $("wkTitle").textContent === "Add workout", "+ opens the Add workout sheet");
  ok(d.querySelector('#woTabs .segtab.sel').dataset.wt === "strength", "with nothing logged yet it opens on the Strength list");
  ok([...d.querySelectorAll("#woResults [data-won]")].some(r => r.dataset.won === "Leg press") && /Machine · Quads, Glutes/.test(d.querySelector('#woResults [data-won="Leg press"]').textContent), "starter list: equipment and muscles per exercise");
  input($("woSearch"), "machine chest");
  const found = [...d.querySelectorAll("#woResults [data-won]")].map(r => r.dataset.won);
  ok(found.includes("Chest press machine") && found.includes("Pec deck fly") && !found.includes("Bench press") && !found.includes("Leg press"), "search matches equipment and muscles: “machine chest” → " + found.join(", "));
  input($("woSearch"), "");
  d.querySelector('#woResults [data-won="Bench press"]').click();
  ok($("wkTitle").textContent === "Log workout" && $("woName").value === "Bench press" && /Chest · Barbell/.test($("woSub").textContent), "tapping it opens the log form");
  const rows = () => [...d.querySelectorAll("#woSets .wosrow:not(.wohdr)")];
  ok(rows().length === 3 && /Weight \(lb\)/.test($("woSets").textContent), "three empty sets to start, in lb");
  rows().forEach(r => { input(r.querySelector('[data-f="r"]'), "8"); input(r.querySelector('[data-f="w"]'), "185"); });
  d.querySelector('#woRir [data-rir="1.5"]').click();
  ok(/≈ <b>234\.3 lb<\/b> 1-rep max/.test($("woCalc").innerHTML), "best set ≈ 1-rep max (Epley 185 × (1 + 8/30) = 234.3): " + $("woCalc").textContent);
  ok(/3 hard sets for chest/.test($("woCalc").textContent), "and how many hard sets it gives the chest");
  $("woTime").value = "18:00"; $("woTime").dispatchEvent(new w.Event("input"));
  const dataUrl = "data:image/jpeg;base64,AAAA";
  ev(`WS.draft.img = ${JSON.stringify(dataUrl)}`);
  $("woLog").click();
  let e = ev(`S.days[todayStr()].workouts[0]`);
  ok(e && e.n === "Bench press" && e.sets.length === 3 && e.sets[0].r === 8 && e.sets[0].w === 185 && e.rir === 1.5 && e.t === "18:00" && e.p.join() === "chest", "logged: 3 × 8 @ 185 lb, 1–2 reps left, chest");
  ok(!$("wkSheet").classList.contains("open"), "the sheet closes");
  let card = $("woCard");
  ok(/1 workout/.test(card.querySelector(".mkcal").textContent) && card.querySelector(".worow .nmsub").textContent === "3 × 8 · 185 lb" && /3 sets/.test(card.textContent), "the panel shows just the work: “3 × 8 · 185 lb”, 3 sets (equipment lives in the form)");
  ok(ev(`S.exercises.length`) === 1 && ev(`S.exercises[0].img`) === dataUrl && card.querySelector(".worow img") && card.querySelector(".worow img").getAttribute("src") === dataUrl, "the photo stays with the exercise and shows on the row");
  $("toastBtn").click();
  ok(ev(`S.days[todayStr()].workouts.length`) === 0 && ev(`S.exercises.length`) === 0, "Undo takes the log and the new exercise back out");

  console.log("PRs, edit, metric, cardio");
  const bench = (ds, sets, t, rir) => ev(`(()=>{ const k=${JSON.stringify(ds)}; if(!S.days[k]) S.days[k]=emptyDay(); const e={id:uid(), n:"Bench press", k:"s", eq:"barbell", p:["chest"], s:["triceps","shoulders"], t:${JSON.stringify(t || "18:00")}, sets:${JSON.stringify(sets)}, rir:${rir == null ? 1.5 : rir}}; (S.days[k].workouts||(S.days[k].workouts=[])).push(e); save(); return e.id; })()`);
  const six = w8 => Array.from({ length: 6 }, () => ({ r: 8, w: w8 }));
  bench(A, six(185)); bench(B, six(190));
  ev(`dayOffset = -1; renderDiary();`);
  ok($("woCard").querySelector(".wopr"), "beating every earlier log of that exercise marks a PR");
  ev(`dayOffset = -3; renderDiary();`);
  ok(!$("woCard").querySelector(".wopr"), "the first log of an exercise isn't a PR");
  ev(`dayOffset = -1; renderDiary();`);
  const bid = ev(`S.days[addDays(todayStr(),-1)].workouts[0].id`);
  $("woCard").querySelector(`[data-woid="${bid}"]`).click();
  ok($("wkTitle").textContent === "Edit workout" && rows().length === 6 && $("woLog").textContent === "Save changes", "tapping a row opens it to edit");
  input(rows()[5].querySelector('[data-f="r"]'), "6");
  $("woLog").click();
  ok(ev(`S.days[addDays(todayStr(),-1)].workouts.length`) === 1 && ev(`S.days[addDays(todayStr(),-1)].workouts[0].id`) === bid && ev(`S.days[addDays(todayStr(),-1)].workouts[0].sets[5].r`) === 6, "Save changes edits it in place");
  ev(`S.days[addDays(todayStr(),-1)].workouts[0].sets[5].r = 8; save();`);
  ev(`S.goals.profile.units = "met"; dayOffset = 0; save(); renderDiary();`);
  ev(`woOpen({ds:todayStr()}); woDetail("Leg press");`);
  ok(/Weight \(kg\)/.test($("woSets").textContent), "metric units: weights in kg");
  input(rows()[0].querySelector('[data-f="r"]'), "10"); input(rows()[0].querySelector('[data-f="w"]'), "100");
  $("woLog").click();
  ok(Math.abs(ev(`S.days[todayStr()].workouts[0].sets[0].w`) - 220.46) < 0.01 && /1 × 10 · 100 kg/.test($("woCard").textContent), "100 kg is stored as 220.46 lb and shown as 100 kg: " + $("woCard").querySelector(".worow .nmsub").textContent);
  ev(`woOpen({ds:todayStr()}); woDetail("Running");`);
  ok($("woDur") && /Distance \(km\)/.test($("wkBody").textContent) && !$("woSets"), "cardio asks for minutes, distance (km) and heart rate instead of sets");
  input($("woDur"), "30"); input($("woDist"), "5");
  ok(/About <b>430 kcal<\/b> \(10\.5 MET\)/.test($("woCalc").innerHTML) && /6:00 per km/.test($("woCalc").textContent), "5 km in 30 min: ACSM running VO2 → 10.5 MET × 81.6 kg × 0.5 h ≈ 430 kcal, 6:00 per km: " + $("woCalc").textContent);
  $("woLog").click();
  e = ev(`S.days[todayStr()].workouts.find(x=>x.n==="Running")`);
  ok(e && e.k === "c" && Math.abs(e.dist - 3.107) < 0.001 && e.dur === 30 && e.pace === "run", "stored as 3.107 miles, 30 min");
  ok(/~430 kcal/.test($("woCard").textContent) && /30 min/.test($("woCard").textContent), "the row shows ~430 kcal and 30 min");
  ev(`S.goals.profile.units = "imp"; S.days[todayStr()].workouts = []; S.exercises = []; save(); renderDiary();`);

  console.log("growth score");
  /* A (3 days ago) and B (yesterday): 6 hard sets of bench at 6 PM, then 4 chicken breasts (140 g protein) at dinner */
  const dinner = ds => ev(`(()=>{ const k=${JSON.stringify(ds)}; const e=snapEntry(findFood("Chicken breast"), 4); S.days[k].meals.dinner.push(e); save(); })()`);
  dinner(A); dinner(B);
  const g = ev(`woGrowth(addDays(todayStr(),-1))`);
  const part = (o, k) => o.parts.find(p => p.k === k);
  ok(part(g, "stim").got === 1 && part(g, "freq").got === 1, "12 hard chest sets this week on 2 days: sets 35/35, twice a week 10/10");
  ok(part(g, "prot").got === 1 && /140 of 131 g ✓/.test(part(g, "prot").why), "140 g protein vs 1.6 g/kg × 81.6 kg = 131 g: 20/20");
  ok(part(g, "post").got === 1 && /140 g protein by 8:00 PM ✓/.test(part(g, "post").why), "after: dinner (usual 6:30 PM) is within 2 h of the 6 PM workout: 8/8");
  ok(part(g, "pre").got === 0 && /Trained fasted/.test(part(g, "pre").why), "before: nothing in the 4 h before = trained fasted: 0/7");
  ok(part(g, "energy").got === 0, "748 kcal is far under the day's goal: 0/10");
  ok(part(g, "sleep").got === null, "no Health import and no hours entered: sleep is left out, not counted as zero");
  ok(g.score === 81, "growth = (35 + 10 + 20 + 0 + 8 + 0) / 90 = 81, got " + g.score);

  console.log("before and after: the Gain or lose tile glows");
  ev(`dayOffset = -1; renderDiary();`);
  ok($("wOutlook").classList.contains("fuel-short") && $("wOutlook").querySelector(".wf-badge"), "trained fasted yesterday: the tile glows red, with a dumbbell badge");
  { const bd = $("wOutlook").querySelector(".wf-badge"), dr = $("wOutlook").querySelector(".dhead .dh-r");
    ok(bd && bd.previousElementSibling && bd.previousElementSibling.id === "woAmt" && dr.querySelector(".dchev"), "the badge sits right after the reading, and the chevron stays (2026.12.05-d)");
    ev(`renderDiary()`); ok($("wOutlook").querySelectorAll(".wf-badge").length === 1, "a repaint keeps one badge, never two"); }
  ok(/Workout fuel/.test($("woBody").textContent) && $("woBody").querySelector(".wf-r.wf-low") && $("woBody").querySelector(".wf-r.wf-ok"), "inside: Before and After steps, before short, after ✓ (2026.12.06-n: marks, no bars)");
  ok(/under-ate around your workout/.test($("wOutlook").querySelector(".dhead").getAttribute("aria-label")), "screen readers hear why it glows");
  /* a protein shake at 4:30 PM, 90 minutes before training (the id carries the time it was logged) */
  ev(`(()=>{ const k = addDays(todayStr(),-1), e = snapEntry(findFood("Chicken breast"), 1); e.id = new Date(k+"T16:30:00").getTime().toString(36)+"abcde"; S.days[k].meals.snacks.push(e); save(); renderDiary(); })()`);
  const fu = ev(`woFuel(addDays(todayStr(),-1))[0]`);
  ok(fu.before.got === 1 && fu.before.p === 35 && fu.after.by === 21 * 60 + 30, "35 g at 4:30 PM covers before, and stretches the window after to 5 h later (9:30 PM)");
  ok($("wOutlook").classList.contains("fuel-ok") && !$("wOutlook").classList.contains("fuel-short"), "fed before and after: the glow stops (a quiet green badge stays)");
  ok(ev(`woGrowth(addDays(todayStr(),-1)).score`) === 89, "growth = (35 + 10 + 20 + 7 + 8) / 90 = 89, got " + ev(`woGrowth(addDays(todayStr(),-1)).score`));
  ev(`dayOffset = 0; renderDiary();`);
  ok(!/fuel-/.test($("wOutlook").className), "no workout today: no glow");
  ev(`(()=>{ const k = todayStr(); if(!S.days[k]) S.days[k] = emptyDay(); S.days[k].workouts = [{id:uid(), n:"Lat pulldown", k:"s", eq:"machine", p:["back"], s:["biceps"], t:woHHMM(Math.max(0, woNowMin()-20)), sets:[{r:10,w:120},{r:10,w:120},{r:10,w:120}], rir:1.5}]; save(); renderDiary(); })()`);
  ok($("wOutlook").classList.contains("fuel-due") && /Get 20 g protein by/.test($("woBody").textContent), "a workout 20 min ago with no protein yet: it glows amber with “Get 20 g protein by …”");
  const fl = $("woCard").querySelector(".wofuel.wof-due");
  ok(fl && /^Get 20 g protein by \d/.test(fl.textContent.trim()), "the Workout panel shows one line to act on: " + (fl && fl.textContent));
  fl.click();
  ok($("wOutlook").classList.contains("open"), "tapping it opens the Gain or lose card's timeline");
  $("wOutlook").querySelector(".dhead").click();
  ev(`(()=>{ const e = snapEntry(findFood("Chicken breast"), 1); S.days[todayStr()].meals.snacks.push(e); save(); renderDiary(); })()`);
  ok(!$("wOutlook").classList.contains("fuel-due") && ev(`woFuel(todayStr())[0].after.got`) === 1, "logging 35 g protein now clears the due glow");
  ev(`S.days[todayStr()] = emptyDay(); save(); renderDiary();`);
  ev(`S.days[addDays(todayStr(),-1)].alc = {shot:0, beer:6, cocktail:0}; save();`);
  ok(ev(`woGrowth(addDays(todayStr(),-1)).score`) === 79, "6 drinks = 84 g alcohol = 1.03 g/kg: −10 (Parr 2014) → 79, got " + ev(`woGrowth(addDays(todayStr(),-1)).score`));
  ev(`delete S.days[addDays(todayStr(),-1)].alc; save();`);
  ok(ev(`woGrowth(addDays(todayStr(),-12))`) === null, "no training in the 7 days before: no growth score");

  console.log("recovery score");
  const r = ev(`woRecovery(addDays(todayStr(),-2))`);
  const fr = part(r, "fresh");
  ok(fr && Math.abs(fr.got - (0.525 + 0.7625 * 2) / 3) < 0.001, "15 h after 6 chest sets: chest 47.5% loaded, triceps/shoulders (½ sets) 24% → fresh " + (fr && fr.got.toFixed(3)));
  ok(part(r, "fuel").got === 0.5, "yesterday's food: protein hit, calories short → half");
  ok(r.score === 63, "recovery = (0.683 × 35 + 7.5) / 50 = 63, got " + r.score);
  ok(r.mus.find(x => x.m === "chest") && !r.mus.find(x => x.m === "chest").ok && /Chest ready/.test(fr.why), "chest isn't ready until 48 h after 6+ sets: " + fr.why);
  ok(ev(`woRecovery(addDays(todayStr(),-30))`) === null, "no workouts in 14 days: no recovery score");

  console.log("adherence");
  const ad = ev(`woAdherence(addDays(todayStr(),-1))`);
  ok(ad.target === 4 && ad.done === 2 && ad.pHit === 2 && ad.pN === 2, "Moderate activity → 4 a week; 2 training days, protein hit on both");
  ok(ad.score === 65, "adherence = 70% × 2/4 + 30% × 2/2 = 65, got " + ad.score);
  ok(ev(`trainDay(addDays(todayStr(),-1)).done`) === true && !ev(`trainDay(addDays(todayStr(),-2)).done`), "training days feed the rest of the app (trainDay)");
  ok(/2 sessions in the last 7 days/.test(ev(`insightTrainingWeek().title`)), "the Progress training insight counts them");
  ok(ev(`dayHasData({meals:{}, workouts:[{n:"x"}]})`) === true, "a workout-only day counts as a logged day");

  console.log("the panel's scores and the Training sheet");
  ev(`dayOffset = -1; renderDiary();`);
  card = $("woCard");
  ok(/1 workout · 89 growth/.test(card.querySelector(".mkcal").textContent), "on a training day the header reads “1 workout · 89 growth”: " + card.querySelector(".mkcal").textContent);
  const meters = [...card.querySelectorAll(".wostrip .wostat")].map(x => x.textContent);
  ok(meters.length === 3 && /^Growth\s*89$/.test(meters[0]) && /^Recovery/.test(meters[1]) && /^Week\s*\d\/\d$/.test(meters[2]) && card.querySelector('.wostat u[style*="width:89%"]') && !card.querySelector(".wofuel"), "three meters — Growth 89, Recovery, Week — and no fuel line when fed before and after: " + meters.join(" | "));
  card.querySelector(".wostrip").click();
  ok($("infoSheet").classList.contains("open") && $("infoTitle").textContent === "Training" && /Muscle growth/.test($("infoBody").textContent) && /Schoenfeld/.test($("infoBody").textContent), "tapping it opens the Training sheet with the parts and sources");
  $("infoBody").querySelector('[data-wot="-1"]').click();
  ok(ev(`S.goals.woPerWk`) === 3 && /3 workouts a week/.test($("infoBody").textContent), "the weekly target can be set: 4 → 3");
  ok(/Before and after training/.test($("infoBody").textContent) && $("infoBody").querySelector(".wf-r .wf-mk") && !$("infoBody").querySelector(".wf-line, .wf-bar"), "the sheet shows the same two steps, no time strip or bars");
  /* 2026.12.02-o: the score squares are tabs; each tab is a grid of squares plus folds */
  {
    const ib = $("infoBody"), panes = ib.querySelector(".wopanes");
    const tabs = [...ib.querySelectorAll(".wotile[data-wotab]")];
    ok(tabs.length === 3 && tabs.map(t => t.dataset.wotab).join() === "growth,recovery,adherence", "three score squares are the tabs: " + tabs.map(t => t.dataset.wotab).join());
    ok(panes && panes.dataset.tab === "growth" && ib.querySelector('.wotile.on[data-wotab="growth"]'), "a training day opens on Growth: " + (panes && panes.dataset.tab));
    const gSq = [...ib.querySelectorAll('[data-pane="growth"] .wosqs > .wosq')].map(x => x.querySelector("span").textContent);
    ok(gSq.length >= 5 && gSq[0] === "Hard sets" && gSq.indexOf("Protein") >= 0 && gSq.indexOf("Sleep") >= 0, "growth points show as squares with short names: " + gSq.join(", "));
    ok(/^\d+\/35$/.test(ib.querySelector('[data-pane="growth"] .wosq b').textContent), "each square shows points out of its max: " + ib.querySelector('[data-pane="growth"] .wosq b').textContent);
    const folds = [...ib.querySelectorAll('[data-pane="growth"] details.wofold > summary')].map(s => s.textContent);
    ok(folds.some(t => /^Sets per muscle/.test(t)) && folds.some(t => /^Before and after training/.test(t)), "muscles and the food timeline fold away: " + folds.join(" | "));
    ok(ib.querySelectorAll('[data-pane="growth"] .womsq').length >= 1 && /Chest/.test(ib.querySelector('[data-pane="growth"] .womsqs').textContent), "sets per muscle are squares: " + ib.querySelector('[data-pane="growth"] .womsqs').textContent.slice(0, 40));
    const tipOk = ib.querySelector(".wf-tip");
    ok(tipOk && /Fed before and after ✓/.test(tipOk.textContent) && tipOk.classList.contains("wf-tip-ok"), "a fed-before-and-after tip is marked good (it showed red): " + (tipOk && tipOk.className));
    const scrollBefore = ib.scrollTop;
    tabs[1].click();
    ok(panes.dataset.tab === "recovery" && ib.querySelector('.wotile.on[data-wotab="recovery"]') && !ib.querySelector('.wotile.on[data-wotab="growth"]') && ib.scrollTop === scrollBefore, "tapping Recovery switches the tab in place");
    ok(ib.querySelectorAll('[data-pane="recovery"] .wosq').length >= 2, "recovery points are squares too");
    tabs[2].click();
    ok(panes.dataset.tab === "adherence" && /This week/.test(ib.querySelector('[data-pane="adherence"] .wosqs').textContent), "Adherence shows this week as a square");
    $("infoBody").querySelector('[data-wot="1"]').click();
    ok(ev(`S.goals.woPerWk`) === 4 && $("infoBody").querySelector(".wopanes").dataset.tab === "adherence", "changing the target keeps you on Adherence");
    $("infoBody").querySelector('[data-wot="-1"]').click();
    const sq = $("infoBody").querySelector('[data-pane="growth"] .wosq');
    sq.click();
    ok(sq.classList.contains("full"), "tapping a square shows its whole line");
    const goSleep = $("infoBody").querySelector('[data-pane="growth"] .wosq[data-go="recovery"]');
    if(goSleep){
      goSleep.click();
      ok($("infoBody").querySelector(".wopanes").dataset.tab === "recovery", "the Sleep square on Growth takes you to the hours on Recovery");
    } else ok(true, "(sleep known for that night)");
  }
  ev(`closeInfoSheet(); dayOffset = -2; renderDiary();`);
  ok(/0 workouts · 63 recovery/.test($("woCard").querySelector(".mkcal").textContent), "on a rest day it shows recovery instead: " + $("woCard").querySelector(".mkcal").textContent);

  console.log("sleep you tap in until Apple Health syncs");
  $("woCard").querySelector(".wostrip").click();
  ok($("infoBody").querySelector(".wopanes").dataset.tab === "recovery", "a rest day opens the sheet on Recovery");
  ok($("infoBody").querySelector('[data-pane="recovery"] .woslp') && /not imported yet/.test($("infoBody").querySelector(".woslp").textContent), "no Health sleep for that night: the Recovery tab asks for your hours");
  $("infoBody").querySelector('[data-wslp="6"]').click();
  ok(ev(`S.days[addDays(todayStr(),-2)].sleepH`) === 6 && $("infoBody").querySelector('[data-wslp="6"].sel'), "tapping 6 h saves it");
  const rs = ev(`woRecovery(addDays(todayStr(),-2))`);
  ok(part(rs, "sleep").got === 0.5 && /you entered/.test(part(rs, "sleep").why) && rs.score === 59, "6 h counts half in recovery: (23.9 + 12.5 + 7.5) / 75 = 59, got " + rs.score);
  $("infoBody").querySelector('[data-wslp="6"]').click();
  ok(ev(`S.days[addDays(todayStr(),-2)].sleepH`) === undefined && ev(`woRecovery(addDays(todayStr(),-2)).score`) === 63, "tapping it again clears it");
  ev(`closeInfoSheet();`);

  console.log("repeat a past day");
  ev(`dayOffset = 0; renderDiary();`);
  $("woCard").querySelector("[data-wocopy]").click();
  ok($("wkTitle").textContent === "Repeat a workout" && d.querySelectorAll("#wkBody [data-wrep]").length === 2, "⧉ lists the days with workouts");
  d.querySelector(`#wkBody [data-wrep="${B}"]`).click();
  ok(ev(`S.days[todayStr()].workouts.length`) === 1 && ev(`S.days[todayStr()].workouts[0].sets.length`) === 6 && ev(`S.days[todayStr()].workouts[0].id`) !== bid, "one tap copies that day's exercises with their sets");
  $("toastBtn").click();
  ok(ev(`S.days[todayStr()].workouts.length`) === 0, "…and Undo removes them");

  console.log("Apple Health workouts");
  const Tz = (k, h, m) => k + " " + String(h).padStart(2, "0") + ":" + String(m || 0).padStart(2, "0") + ":00 -0500";
  const xml = '<?xml version="1.0"?>\n<HealthData locale="en_US">\n <ExportDate value="' + Tz(T, 9) + '"/>\n'
    + ' <Record type="HKQuantityTypeIdentifierStepCount" sourceName="Watch" unit="count" startDate="' + Tz(B, 8) + '" endDate="' + Tz(B, 8, 30) + '" value="5000"/>\n'
    + ' <Workout workoutActivityType="HKWorkoutActivityTypeTraditionalStrengthTraining" duration="50" durationUnit="min" sourceName="Watch" startDate="' + Tz(B, 17, 30) + '" endDate="' + Tz(B, 18, 20) + '">\n'
    + '  <MetadataEntry key="HKIndoorWorkout" value="1"/>\n'
    + '  <WorkoutStatistics type="HKQuantityTypeIdentifierActiveEnergyBurned" startDate="' + Tz(B, 17, 30) + '" endDate="' + Tz(B, 18, 20) + '" sum="310.4" unit="Cal"/>\n'
    + '  <WorkoutStatistics type="HKQuantityTypeIdentifierHeartRate" startDate="' + Tz(B, 17, 30) + '" endDate="' + Tz(B, 18, 20) + '" average="128.2" minimum="80" maximum="165" unit="count/min"/>\n'
    + ' </Workout>\n'
    + ' <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="30" durationUnit="min" totalDistance="5" totalDistanceUnit="km" totalEnergyBurned="1255.2" totalEnergyBurnedUnit="kJ" sourceName="Watch" startDate="' + Tz(A, 7) + '" endDate="' + Tz(A, 7, 30) + '"/>\n'
    + '</HealthData>\n';
  const res = ev(`(()=>{ const p = hlParser(); const x = ${JSON.stringify(xml)}; for(let i=0;i<x.length;i+=61) p.push(x.slice(i,i+61)); return p.finish(); })()`);
  const lift = res.workouts.find(x => /Strength/.test(x.t)), run = res.workouts.find(x => x.t === "Running");
  ok(lift && lift.k === 310 && lift.h === 128 && lift.hx === 165 && lift.m === 50, "newer exports: calories and heart rate from WorkoutStatistics (310 kcal, 128 avg, 165 max)");
  ok(run && run.k === 300 && run.km === 5, "older exports: totalEnergyBurned in kJ (1,255 kJ = 300 kcal) and distance on the Workout tag");
  ev(`hlSave(${JSON.stringify(res)}); dayOffset = -1; renderDiary();`);
  card = $("woCard");
  const hl = card.querySelector(".worow.wohl");
  ok(hl && /Traditional Strength Training/.test(hl.textContent) && hl.querySelector(".nmsub").textContent === "5:30 PM · 310 kcal" && /50 min/.test(hl.querySelector(".kc").textContent) && /Health/.test(hl.textContent), "the Health workout shows on its day, at a glance: " + (hl && hl.querySelector(".nmsub").textContent));
  ok(/1 workout ·/.test(card.querySelector(".mkcal").textContent) && card.querySelector(`.worow.woin[data-woid="${bid}"]`), "the bench logged at 6 PM sits under it as one workout");
  ev(`dayOffset = -3; renderDiary();`);
  ok(/Running/.test($("woCard").textContent) && /2 workouts/.test($("woCard").querySelector(".mkcal").textContent) && /3\.11 mi/.test($("woCard").textContent), "a morning run and an evening lift are 2 workouts; distance in miles");
  $("woCard").querySelector(".wohl [data-wohide]").click();
  ok(ev(`S.days[addDays(todayStr(),-3)].woHide.length`) === 1 && !/Running/.test($("woCard").textContent), "× hides a Health workout from that day");
  $("toastBtn").click();
  ok(/Running/.test($("woCard").textContent), "…and Undo brings it back");
  ev(`dayOffset = -1; renderDiary();`);
  $("woCard").querySelector(".wostrip").click();
  ok(/Apple Health 310/.test($("infoBody").textContent) || /About 310 kcal/.test($("infoBody").textContent), "calories burned come from Health when it has them: " + (($("infoBody").textContent.match(/About [^.]*\./) || [""])[0]));
  ev(`closeInfoSheet(); dayOffset = 0; renderDiary();`);

  console.log("Apple Health strength workouts count for growth and recovery (2026.12.02-k)");
  ok(ev(`woHlStrength(addDays(todayStr(),-1))[0].st`) === "logged" && !$("woCard").querySelector(".wosplit"), "a Health lift with exercises logged during it uses those, no question asked");
  const res2 = JSON.parse(JSON.stringify(res));
  res2.workouts.push({ d: C + " 07:00", t: "Functional Strength Training", m: 45, k: 250, h: 120 });
  ev(`hlSave(${JSON.stringify(res2)}); dayOffset = -2; renderDiary();`);
  const key = C + " 07:00";
  card = $("woCard");
  const sp = card.querySelector(".wosplit");
  ok(sp && /What did you train\?/.test(sp.textContent) && /~11 hard sets/.test(sp.textContent) && sp.querySelectorAll("[data-wosp]").length === 6, "a Health lift with nothing logged asks what it trained: 45 min → (45 − 5) / 3.5 ≈ 11 hard sets: " + (sp && sp.textContent));
  const chestBefore = ev(`woMuscleWeek(addDays(todayStr(),-2)).sets.chest || 0`);
  const stim = () => ev(`woGrowth(addDays(todayStr(),-2)).parts.find(p=>p.k==="stim")`);
  ok(chestBefore === 6 && stim().why === "Chest 6/10" && Math.abs(stim().got - 0.6) < 0.001, "before: only the 6 bench sets logged this week count (Chest 6/10)");
  sp.querySelector('[data-wosp="push"]').click();
  ok(ev(`S.days[addDays(todayStr(),-2)].woSplit[${JSON.stringify(key)}]`) === "push", "one tap: Push");
  const mw = ev(`woMuscleWeek(addDays(todayStr(),-2))`);
  ok(Math.abs((mw.sets.chest || 0) - chestBefore - 4.5) < 0.01 && mw.est.chest === 1 && mw.sets.triceps >= 3.5 && mw.sets.shoulders >= 3.5, "Push splits the sets: chest 11.4 × 0.4 → 4.5, shoulders and triceps 3.5 each");
  ok(/Push: about 11 hard sets for chest, shoulders and triceps/.test($("toastMsg").textContent), "toast: " + $("toastMsg").textContent);
  card = $("woCard");
  ok(!card.querySelector(".wosplit") && card.querySelector(`.wohl[data-wohl="${key}"] .wospl`) && /Push/.test(card.querySelector(`.wohl[data-wohl="${key}"] .wospl`).textContent), "the question folds away; the row wears a Push tag");
  ok(/^Shoulders ~6\.5\/10 · Triceps ~6\.5\/10 \(~ includes sets estimated from Apple Health strength time\)$/.test(stim().why) && Math.abs(stim().got - (1 + 0.65 + 0.65) / 3) < 0.001, "after: chest 6 + 4.5 = 10.5 ✓, shoulders and triceps ~6.5 → (1 + .65 + .65) / 3 = 0.77: " + stim().why);
  ok(ev(`woRecovery(addDays(todayStr(),-2)).mus.some(x=>x.m==="chest") && woRecovery(addDays(todayStr(),-2)).mus.some(x=>x.m==="triceps")`), "Recovery tracks chest and triceps from it");
  $("toastBtn").click();
  ok(ev(`!(S.days[addDays(todayStr(),-2)].woSplit)`) && $("woCard").querySelector(".wosplit"), "Undo clears it and asks again");
  card = $("woCard");
  card.querySelector(`.wohl[data-wohl="${key}"]`).click();
  const hd = $("wkBody").querySelector(".wohlhd");
  ok($("wkSheet").classList.contains("open") && hd && /Functional Strength Training/.test(hd.textContent) && /7:00 AM–7:45 AM · 250 kcal · 120 bpm avg/.test(hd.textContent), "tapping the Health row opens Add workout with what Health recorded: " + (hd && hd.querySelector("small").textContent));
  hd.querySelector('[data-wosp="pull"]').click();
  ok(ev(`S.days[addDays(todayStr(),-2)].woSplit[${JSON.stringify(key)}]`) === "pull" && $("wkBody").querySelector('.wohlhd [data-wosp="pull"].sel') && /hard sets of pull/.test($("wkBody").querySelector(".wohlhd").textContent), "the sheet sets it too, and shows it selected");
  $("wkBody").querySelector('.wohlhd [data-wosp="pull"]').click();
  ok(ev(`!(S.days[addDays(todayStr(),-2)].woSplit)`), "tapping it again clears it");
  $("wkBody").querySelector('.wohlhd [data-wosp="legs"]').click();
  ev(`woClose()`);
  ev(`S.days[addDays(todayStr(),-2)].workouts = [{id:"zz1", n:"Squat", k:"s", t:"07:20", eq:"barbell", p:["quads","glutes"], s:[], sets:[{r:5,w:225},{r:5,w:225}]}]; renderDiary();`);
  ok(ev(`woHlStrength(addDays(todayStr(),-2))[0].st`) === "logged" && Math.abs(ev(`woMuscleWeek(addDays(todayStr(),-2)).sets.quads || 0`) - ev(`woMuscleWeek(addDays(todayStr(),-3)).sets.quads || 0`) - 2) < 0.01, "log what you did during it and those sets replace the estimate (2 squat sets, not 4)");
  ev(`S.days[addDays(todayStr(),-2)].workouts = []; delete S.days[addDays(todayStr(),-2)].woSplit; renderDiary();`);
  res2.workouts.push({ d: C + " 18:00", t: "Core Training", m: 12 });
  ev(`hlSave(${JSON.stringify(res2)}); renderDiary();`);
  const core = ev(`woHlStrength(addDays(todayStr(),-2)).find(x=>/Core/.test(x.w.n))`);
  ok(core && core.st === "est" && core.sp === "core" && core.hs.abs === 2, "Core Training needs no tap: 12 min → 2 core sets");

  console.log("importing Apple Health after a workout");
  const next = JSON.parse(JSON.stringify(res2));
  next.workouts.push({ d: T + " 06:30", t: "Running", m: 25, km: 4, k: 280 });
  const added = ev(`woOnImport(${JSON.stringify(res2)}, ${JSON.stringify(next)})`);
  ok(added && added.length === 1 && /From Apple Health: Running 2\.49 mi added to today/.test($("toastMsg").textContent) && $("toastBtn").textContent === "View", "the import names what came in: " + $("toastMsg").textContent);
  const first = ev(`woOnImport(null, ${JSON.stringify(res)})`);
  ok(first && first.length === 1 && /Strength 50 min added to yesterday/.test($("toastMsg").textContent), "a first import only names the last two days' workouts: " + $("toastMsg").textContent);
  ok(ev(`woOnImport(${JSON.stringify(next)}, ${JSON.stringify(next)})`) === null, "nothing new, no toast");
  ev(`woOnImport(${JSON.stringify(res2)}, ${JSON.stringify(next)}); hlSave(${JSON.stringify(next)}); showView("health"); dayOffset = -3;`);
  $("toastBtn").click();
  ok(ev(`curView`) === "diary" && ev(`dayOffset`) === 0 && $("woCard").querySelector(`.wohl.wonew[data-wohl="${T} 06:30"]`), "View opens today's diary with the new run glowing");
  ok(/Running/.test($("woCard").textContent) && /1 workout/.test($("woCard").querySelector(".mkcal").textContent), "and the run counts as today's workout");

  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
