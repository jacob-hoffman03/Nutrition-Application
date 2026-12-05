/* Folding log sections (2026.12.04-d).
   Every diary section (Breakfast, Lunch, Dinner, Snacks, Supplements, Workout) folds to its
   header with a tap. A folded header keeps its kcal/protein, shows how many entries are tucked
   away, and the choice is saved. The + and copy buttons still work and never fold anything. */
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
  const sec = k => d.querySelector(`#meals .msec[data-sec="${k}"]`);
  const key = (el, k) => el.dispatchEvent(new w.KeyboardEvent("keydown", { key: k, bubbles: true }));
  ev(`S.days = {}; S.exercises = []; S.logFold = {}; dayOffset = 0; save(); renderDiary();`);
  const T = ev("todayStr()");

  console.log("empty sections");
  ok(["breakfast","lunch","dinner","snacks","supplements"].every(k => sec(k) && !sec(k).classList.contains("canfold") && !sec(k).querySelector(".mfold")), "an empty meal has nothing to fold: no chevron, no button role");
  ok(d.querySelectorAll("#meals [data-add]").length === 5 && d.querySelectorAll("#meals [data-copy]").length === 5, "all five + and copy buttons are still there");

  console.log("fold a meal with food in it");
  ev(`S.days[${JSON.stringify(T)}] = emptyDay();
    S.days[${JSON.stringify(T)}].meals.breakfast.push({id:"e1", n:"Eggs", s:"2 eggs", qty:1, cal:140, p:12, c:1, f:10},
                                                      {id:"e2", n:"Toast", s:"1 slice", qty:1, cal:90, p:3, c:16, f:1});
    save(); renderDiary();`);
  let b = sec("breakfast"), hd = b.querySelector(".mname");
  ok(b.classList.contains("canfold") && !b.classList.contains("folded") && hd.getAttribute("aria-expanded") === "true" && hd.getAttribute("role") === "button" && hd.tabIndex === 0, "Breakfast can fold and starts open; its name is the button");
  ok(!b.querySelector(".mrow").hasAttribute("role") && !hd.querySelector("button"), "the row itself isn't a button, so + and copy stay separate controls");
  ok(b.querySelectorAll(".mbody > .logrow").length === 2, "its two entries sit in the section body");
  b.querySelector(".mlbl").click();
  ok(b.classList.contains("folded") && hd.getAttribute("aria-expanded") === "false" && hd.getAttribute("aria-label") === "Breakfast, folded", "tapping the header folds it");
  ok(ev(`S.logFold.breakfast`) === 1 && /"logFold":\{"breakfast":1\}/.test(w.localStorage.getItem(ev("KEY"))), "and the choice is saved");
  ok(b.querySelector(".mico .mbadge").textContent === "2" && /230 kcal · 15g P/.test(b.querySelector(".mkcal").textContent), "the folded header still says 230 kcal · 15g P and badges the icon with 2");
  ok(!sec("lunch").classList.contains("folded"), "other sections are untouched");

  console.log("buttons in a folded header");
  b.querySelector("[data-add]").click(); await tick();
  ok(b.classList.contains("folded") && ev(`S.logFold.breakfast`) === 1, "+ opens the add sheet without unfolding");
  ok(d.querySelector(".sheet.open"), "and the add sheet did open");
  ev(`closeSheet()`);

  console.log("it stays folded");
  ev(`renderDiary()`);
  b = sec("breakfast");
  ok(b.classList.contains("folded") && !b.classList.contains("bump"), "re-rendering keeps it folded (no bump without a new entry)");
  ev(`S.days[${JSON.stringify(T)}].meals.breakfast.push({id:"e3", n:"Banana", s:"1 medium", qty:1, cal:105, p:1, c:27, f:0}); save(); renderDiary();`);
  b = sec("breakfast");
  ok(b.classList.contains("folded") && b.classList.contains("bump") && b.querySelector(".mbadge").textContent === "3", "logging into a folded section keeps it folded, bumps the count to 3");
  ok(/335 kcal/.test(b.querySelector(".mkcal").textContent), "and the header total follows");
  ev(`dayOffset = -1; renderDiary(); dayOffset = 0; renderDiary();`);
  ok(!sec("breakfast").classList.contains("bump"), "changing days doesn't count as a new entry");

  console.log("unfold, keyboard");
  hd = sec("breakfast").querySelector(".mname");
  key(hd, "Enter");
  ok(!sec("breakfast").classList.contains("folded") && ev(`S.logFold.breakfast`) === undefined, "Enter on the header opens it again and clears the saved fold");
  key(hd, " ");
  ok(sec("breakfast").classList.contains("folded"), "Space folds it");
  sec("breakfast").querySelector(".mkcal").click();
  ok(!sec("breakfast").classList.contains("folded"), "a tap anywhere on the row (here the kcal) opens it");

  console.log("supplements and snacks");
  ev(`S.days[${JSON.stringify(T)}].meals.snacks.push({id:"s1", n:"Almonds", s:"1 oz", qty:1, cal:165, p:6, c:6, f:14}); save(); renderDiary();`);
  sec("snacks").querySelector(".mrow").click();
  ok(sec("snacks").classList.contains("folded") && ev(`S.logFold.snacks`) === 1, "Snacks folds the same way");
  ok(sec("snacks").closest(".card").querySelector('.msec[data-sec="supplements"]'), "Supplements shares the Snacks card");

  console.log("workout panel");
  const wo = () => $("woCard").querySelector('.msec[data-sec="workout"]');
  ok(wo() && wo().classList.contains("canfold"), "today's Workout panel has a body (the hint) and can fold");
  wo().querySelector(".mrow").click();
  ok(wo().classList.contains("folded") && ev(`S.logFold.workout`) === 1, "tapping Workout folds it");
  ev(`renderDiary()`);
  ok(wo().classList.contains("folded") && /0 workouts/.test(wo().querySelector(".mkcal").textContent), "it stays folded and still reads 0 workouts");
  $("woCard").querySelector("[data-woadd]").click(); await tick();
  ok(wo().classList.contains("folded"), "the workout + doesn't unfold it");
  ev(`woClose()`);

  console.log("no clash with the rest of the diary");
  ok(d.querySelectorAll("#meals > .card.mealcard:not(#waterCard)").length === 3, "still three panels (Drinks is a fourth, above Workout)");
  ok(d.querySelectorAll("#meals .msec").length === 6, "six sections: five meals and the workout");

  console.log("water folds like the log sections (2026.12.04-e)");
  const wc = $("waterCard"), wh = wc.querySelector(".dhead");
  ok(wc.classList.contains("mealcard") && wh.classList.contains("mrow") && wc.querySelector(".mico.wico svg") && wc.querySelector(".mname .mlbl").textContent === "Drinks" && wc.querySelector(".mname .mfold"), "Drinks (was Water, 2026.12.04-f) has a meal-style header: light blue circle with a cup, name, fold chevron");
  ok(wh.querySelector(".mkcal#waterLabel") && /oz|mL/.test($("waterLabel").textContent), "the amount sits where the meals show kcal: " + $("waterLabel").textContent);
  const wOpen = wc.classList.contains("open");
  wh.querySelector(".mlbl").click();
  ok(wc.classList.contains("open") === !wOpen && ev(`S.diaryPanels.water`) === (wOpen ? 0 : 1) && wh.getAttribute("aria-expanded") === String(!wOpen), "tapping the header folds or opens it, saved, and VoiceOver hears the state");
  if(!wc.classList.contains("open")) wh.click();
  ok(wc.classList.contains("open") && wc.querySelector(".ddetail #drinkStrip") && wc.querySelector(".ddetail #drinkList"), "open, the meters and what you drank are there");
  wh.click();
  ok(!wc.classList.contains("open") && ev(`S.diaryPanels.water`) === 0 && wh.getAttribute("aria-expanded") === "false", "folded, it's the header line alone");
  $("waterInfo").click();
  ok(!wc.classList.contains("open"), "the (i) opens its info without unfolding the card");
  ev(`typeof closeInfo==="function" && closeInfo()`);
  key($("waterInfo"), "Enter");
  ok(!wc.classList.contains("open"), "Enter on the (i) doesn't toggle the card either");
  ev(`typeof closeInfo==="function" && closeInfo()`);

  console.log("copy a meal from another day (2026.12.04-d: it has an Undo)");
  const Y = ev("addDays(todayStr(),-1)");
  ev(`S.days[${JSON.stringify(Y)}] = emptyDay();
    S.days[${JSON.stringify(Y)}].meals.dinner.push({id:"y1", n:"Salmon", s:"6 oz", qty:1, cal:350, p:34, c:0, f:22}, {id:"y2", n:"Mystery", s:"1", qty:1, p:1});
    save(); renderDiary();`);
  sec("dinner").querySelector("[data-copy]").click();
  const row = d.querySelector("#copyBody .copyrow");
  ok(row && /350 kcal/.test(row.textContent) && !/NaN/.test(row.textContent), "the day's total skips an entry with no calories instead of showing NaN: " + (row && row.textContent));
  row.click();
  ok(ev(`S.days[todayStr()].meals.dinner.length`) === 2 && /Copied 2 items to Dinner/.test($("toastMsg").textContent), "copying adds both and says so");
  ok(ev(`new Set(S.days[todayStr()].meals.dinner.map(e=>e.id)).size`) === 2 && !ev(`S.days[todayStr()].meals.dinner.some(e=>e.id==="y1"||e.id==="y2")`), "the copies get their own ids");
  $("toastBtn").click();
  ok(ev(`S.days[todayStr()].meals.dinner.length`) === 0 && ev(`S.days[${JSON.stringify(Y)}].meals.dinner.length`) === 2, "Undo takes the copies back out and leaves yesterday alone");

  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
