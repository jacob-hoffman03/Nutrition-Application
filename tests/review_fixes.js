/* The app review (2026.12.04-k): what was broken or confusing, and the fixes.
   - the app asks with its own bottom sheet, never the browser's confirm() / alert() / prompt()
   - Add logs a food in one tap; the tray is only for building a meal of several foods
   - Erase data wipes every key and everything the page still held
   - a tab always opens to its root; Back from a sub-page returns to the page that opened it
   - the weight chart's range always holds the data, the goal line is labeled, ranges read right
   - Stats counts night weigh-ins; the quit counters agree; one tap switches a work day
   - Comeback Kid needs a real comeback; All Set unlocks from About you
   - Autopilot shows the new target right after a weigh-in
   - the helper's protein picks are foods with protein; Copy meal looks on both sides of the day
   - sideways chip rows fade where there's more */
const fs = require("fs"), path = require("path");
const { JSDOM } = require("jsdom");
const H = require("./_harness"), html = H.appHtml();

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 80));
const allErrors = [];

async function boot(o) {
  o = o || {};
  const errors = [];
  const dom = new JSDOM(html, {
    url: "https://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) {
      w.addEventListener("error", e => { errors.push(String(e.message)); allErrors.push(String(e.message)); });
      if (!o.fresh) w.localStorage.setItem("fuel.flags.v1", JSON.stringify({ zeroReset: 1, calcNet: 1, snap1: 1, liq1: 1 }));
      w.__asked = [];
      w.confirm = m => { w.__asked.push(m); return true; };
      w.alert = m => { w.__asked.push("ALERT " + m); };
    }
  });
  const w = dom.window, d = w.document;
  await tick(150);
  return { w, d, ev: x => w.eval(x), $: id => d.getElementById(id), errors };
}

(async () => {
  console.log("no browser pop-ups left in the app's code");
  {
    const js = fs.readdirSync(path.join(H.ROOT, "js")).filter(f => f.endsWith(".js"))
      .map(f => [f, fs.readFileSync(path.join(H.ROOT, "js", f), "utf8")]);
    const hits = [];
    /* comments may name them (block comments span lines: blank them, keeping the line numbers) */
    js.forEach(([f, src]) => src.replace(/\/\*[\s\S]*?\*\//g, c => c.replace(/[^\n]/g, " ")).split("\n").forEach((ln, i) => {
      const code = ln.replace(/(^|[^:"'])\/\/.*$/, "$1");
      if (/(^|[^.\w$])(window\.)?(confirm|alert|prompt)\s*\(/.test(code)) hits.push(f + ":" + (i + 1));
    }));
    ok(hits.length === 0, "no confirm(), alert() or prompt() calls: " + (hits.join(", ") || "none"));
  }

  console.log("the app's own ask sheet");
  {
    const { w, d, ev, $ } = await boot();
    w.__realAsk = true;
    const sh = $("askSheet");
    ok(sh && sh.getAttribute("role") === "alertdialog" && sh.getAttribute("aria-modal") === "true" && sh.getAttribute("aria-labelledby") === "askTitle", "a modal alert dialog, named by its title");
    let p = ev(`fuelAsk({title:"Erase all data?", msg:"Gone for good.", ok:"Erase everything", danger:true})`);
    await tick(60);
    ok(sh.classList.contains("open") && $("askTitle").textContent === "Erase all data?" && $("askMsg").textContent === "Gone for good." && $("askOk").textContent === "Erase everything", "the title, the message and a button that says what it does");
    ok($("askOk").classList.contains("danger") && d.activeElement === $("askNo"), "a destructive button is red, and Cancel has focus");
    $("askNo").click();
    ok((await p) === false && !sh.classList.contains("open"), "Cancel answers no and puts it away");
    p = ev(`fuelAsk({msg:"Sure?"})`); await tick(60);
    d.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    ok((await p) === false && !sh.classList.contains("open"), "Escape is Cancel");
    p = ev(`fuelAsk({title:"Muscle goal", input:{value:"5", type:"number", inputmode:"decimal"}})`); await tick(60);
    ok(!$("askInput").hidden && $("askInput").value === "5" && d.activeElement === $("askInput"), "a question with a box shows its value, focused");
    $("askInput").value = "7";
    $("askInput").dispatchEvent(new w.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    ok((await p) === "7", "Enter answers with what was typed");
    p = ev(`fuelTell("Saved.")`); await tick(60);
    ok(sh.classList.contains("open") && $("askNo").hidden && $("askInput").hidden, "a notice has one button");
    $("askOk").click();
    ok((await p) === true && !sh.classList.contains("open"), "OK puts it away");
    const a = ev(`fuelAsk({msg:"first"})`), b = ev(`fuelAsk({msg:"second"})`); await tick(60);
    ok($("askMsg").textContent === "first", "one question at a time");
    $("askOk").click(); await tick(60);
    ok($("askMsg").textContent === "second", "the next one waits its turn");
    $("askNo").click();
    ok((await a) === true && (await b) === false, "each gets its own answer");
    ok(w.__asked.length === 0, "the browser's pop-ups were never used");

    console.log("deleting a food asks in the sheet");
    ev(`S.customFoods = [{n:"Old Bar", s:"1 bar", cal:200, p:10, c:20, f:8, nutrs:[], kind:"food"}]; save(); renderAll();`);
    p = ev(`delCustomFood("Old Bar")`); await tick(60);
    ok(sh.classList.contains("open") && /Old Bar/.test($("askTitle").textContent + $("askMsg").textContent), "it names the food: " + $("askTitle").textContent);
    $("askNo").click(); await p; await tick(20);
    ok(ev(`S.customFoods.some(f=>f.n==="Old Bar")`), "Cancel keeps it");
  }

  console.log("logging: Add logs in one tap; the tray builds a meal");
  {
    const { ev, $ } = await boot();
    ev(`S.customFoods = [{n:"Greek Yogurt", s:"1 cup", cal:150, p:20, c:8, f:4, nutrs:[], kind:"food"},
                         {n:"Granola", s:"1/2 cup", cal:200, p:5, c:30, f:7, nutrs:[], kind:"food"}]; save(); renderAll();`);
    const n = name => ev(`MEALS.reduce((a,m)=>a+((day().meals[m]||[]).filter(e=>e.n===${JSON.stringify(name)}).length),0)`);
    ev(`openSheet("breakfast"); openDetail(findFood("Greek Yogurt"));`);
    ok(/^Add to \w+ · 150 kcal$/.test($("confirmAdd").textContent), "the button says what one tap does: " + $("confirmAdd").textContent);
    $("confirmAdd").click(); await tick();
    ok(!$("sheet").classList.contains("open") && n("Greek Yogurt") === 1, "one tap logs it and closes the sheet");
    ok(/Logged Greek Yogurt · 150 kcal/.test($("toastMsg").textContent) && $("toastBtn").textContent === "Undo", "and says so, with Undo: " + $("toastMsg").textContent);
    $("toastBtn").click(); await tick(20);
    ok(n("Greek Yogurt") === 0, "Undo takes it back out");

    ev(`openSheet("breakfast"); openDetail(findFood("Greek Yogurt"));`);
    $("dAnother").click(); await tick(20);
    ok($("sheet").classList.contains("open") && $("sheetDetail").style.display === "none" && ev(`tray.length`) === 1 && n("Greek Yogurt") === 0, "+ Add another food keeps it in the tray, back at the search");
    ev(`openDetail(findFood("Granola"))`);
    ok(/^Add 2 foods · 350 kcal$/.test($("confirmAdd").textContent), "the button counts the meal: " + $("confirmAdd").textContent);
    $("confirmAdd").click(); await tick();
    ok(n("Greek Yogurt") === 1 && n("Granola") === 1 && !$("sheet").classList.contains("open") && /Logged 2 foods · 350 kcal/.test($("toastMsg").textContent), "Add logs the whole meal at once");

    ev(`openSheet("breakfast"); openDetail(findFood("Granola"));`);
    $("dAnother").click(); await tick(20);
    ev(`openDetail(findFood("Greek Yogurt"))`);
    $("sheetX").click(); await tick(20);
    ok(!$("sheet").classList.contains("open"), "× closes the sheet from a food's page (it used to step back to the search)");
    ok(/1 food not logged/.test($("toastMsg").textContent) && $("toastBtn").textContent === "Log" && n("Granola") === 1, "a food left in the tray isn't lost silently: " + $("toastMsg").textContent);
    $("toastBtn").click(); await tick(20);
    ok(n("Granola") === 2, "Log logs it after all");
  }

  console.log("Erase data erases everything");
  {
    const { w, ev, $ } = await boot();
    ev(`S.goals.profile.units="met"; S.goals.profile.sex="m"; S.goals.profile.age=30; S.goals.profile.heightIn=70; S.goals.profile.activityKey="moderate";
        for(let i=20;i>=0;i--) S.weights.push({d:addDays(todayStr(),-i), w:180-i*0.2});
        S.pmWeights.push({d:todayStr(), w:181}); S.goals.weight = 170; syncWeightFromLog(180, todayStr()); commitGoals("profile");
        save(); renderAll(); showView("progress");`);
    w.localStorage.setItem("fuel.look", "dark");
    w.localStorage.setItem("fuel_ncat_collapsed", "[\"vitamins\"]");
    w.localStorage.setItem("fuel.quit.nicotine.v1", JSON.stringify({ start: new Date(Date.now() - 3 * 864e5).toISOString() }));
    w.localStorage.setItem("fuel.snap.2026-12-01", "{}");
    ev(`fuelLook.apply()`);
    ok(/\bkg\b/.test($("view-progress").textContent), "Progress shows the weight before, in kg");
    $("wipeBtn").click(); await tick(250);
    const keys = []; for (let i = 0; i < w.localStorage.length; i++) keys.push(w.localStorage.key(i));
    ok(keys.every(k => ["fuel.v1", "fuel.flags.v1", "fuel.erased"].indexOf(k) >= 0), "every fuel key is gone; only the fresh start is saved (left: " + keys.join(", ") + ")");
    ok(!keys.some(k => k.indexOf("fuel.snap.") === 0), "no snapshot of the empty app appears after erasing");
    ok(ev(`S.weights.length`) === 0 && ev(`(S.pmWeights||[]).length`) === 0 && !(ev(`S.goals.weight`) > 0) && ev(`S.goals.profile.units`) === "imp", "the data in memory starts over too");
    ok(!w.document.documentElement.classList.contains("dark"), "the look goes back to Light");
    ok(ev(`curView`) === "diary" && ev(`window.__navHist.length`) === 0, "back on the Diary with no history to swipe into");
    ev(`showView("progress")`); await tick(20);
    ok(!/178|179|180|181|170\.0|kg/.test($("view-progress").textContent), "Progress no longer shows the old start, current or target weight, or kg");
  }

  console.log("tabs open to their root; Back returns to the opener");
  {
    const { d, ev, $ } = await boot();
    const lit = () => [...d.querySelectorAll(".tab.active")].map(t => t.dataset.v).join();
    const tab = v => d.querySelector('.tab[data-v="' + v + '"]').click();
    /* 2026.12.06-g: Progress left the tab bar; it opens from the arrow on Diary, and Diary stays lit */
    tab("diary"); await tick(20); $("diaryToProg").click(); await tick(20);
    ok(ev(`curView`) === "progress" && lit() === "diary" && ev(`window.__navHist.join()`) === "diary", "Progress opens from Diary's arrow, Diary lit, and Back leads to Diary");
    ev(`showView("body")`); await tick(20);
    ok(ev(`curView`) === "body" && lit() === "diary", "About you opened from Progress keeps Diary lit");
    ok(ev(`window.__goBack()`) && ev(`curView`) === "progress" && ev(`window.__goBack()`) && ev(`curView`) === "diary", "Back walks About you › Progress › Diary");
    tab("profile"); await tick(20);
    ok(ev(`curView`) === "profile" && lit() === "profile" && ev(`window.__navHist.length`) === 0, "the Profile tab opens Profile itself, with no history behind it");
    $("pfBody").click(); await tick(20);
    ok(ev(`curView`) === "body" && lit() === "profile", "About you from Profile");
    $("bodyBack").click(); await tick(20);
    ok(ev(`curView`) === "profile", "Back returns to Profile (it used to land on Progress)");
    tab("diary"); await tick(20); tab("profile"); await tick(20);
    ok(ev(`curView`) === "profile" && ev(`window.__navHist.length`) === 0, "switching tabs leaves nothing to swipe back into");
  }

  console.log("weight chart");
  {
    const { ev, $ } = await boot();
    ev(`S.weights=[{d:todayStr(), w:164.4}]; S.goals.weight=175; S.goals.profile.units="imp"; save(); renderProgress(); openWtDetail();`);
    for (const r of [7, 30, 90, 365, 0]) {
      ev(`wRange=${r}; renderProgress();`);
      const svg = $("weightChart");
      const ys = [...svg.querySelectorAll("text")].map(t => parseFloat(t.textContent.replace(/[^\d.]/g, ""))).filter(v => v >= 100 && v <= 300 && Number.isInteger(v));
      const dot = svg.querySelector("circle"), grid = [...svg.querySelectorAll("line")].filter(l => !l.getAttribute("stroke-dasharray")).map(l => +l.getAttribute("y1"));
      const cy = dot ? +dot.getAttribute("cy") : NaN;
      ok(ys.length >= 2 && Math.min(...ys) <= 164.4 && Math.max(...ys) >= 175 && cy >= Math.min(...grid) && cy <= Math.max(...grid),
        "range " + (r || "All") + ": the axis (" + Math.min(...ys) + "–" + Math.max(...ys) + ") holds the weigh-in and the goal, dot inside the grid");
      ok([...svg.querySelectorAll("text")].some(t => /^Goal 175\.0 lb$/.test(t.textContent)), "range " + (r || "All") + ": the goal line is labeled");
      const al = svg.getAttribute("aria-label") || "", m = al.match(/, (.+?) to (.+?), goal/);
      ok(m && m[1] !== m[2], "range " + (r || "All") + ": the dates span the range: " + (m ? m[1] + " to " + m[2] : al));
      /* 2026.12.06-b: a range longer than your history starts near your first weigh-in, not a year back */
      if (r === 365) ok(!/\d{4}/.test(al) && m && m[1] !== m[2], "a year's range with one weigh-in opens near it, not on empty months: " + al);
    }
  }

  console.log("Stats counts night weigh-ins");
  {
    const { ev, $ } = await boot();
    ev(`for(let i=10;i>=0;i--){ S.weights.push({d:addDays(todayStr(),-i), w:170+i*0.1}); S.pmWeights.push({d:addDays(todayStr(),-i), w:172+i*0.1}); }
        save(); renderProgress(); paintWtStats();`);
    const t = $("wStatTiles").textContent;
    ok(/Morning/.test(t) && /Night/.test(t) && /Night weigh-ins\s*11/.test(t), "a Night group with its own count: " + t.slice(0, 160));
    ok(/Day adds\s*\+2\.0 lb/.test(t), "night minus that morning: +2.0 lb");
    ev(`S.weights = []; save(); paintWtStats();`);
    ok(/Night weigh-ins/.test($("wStatTiles").textContent), "nights alone still show");
  }

  console.log("quit counters agree");
  {
    const { w, ev, d } = await boot();
    w.localStorage.setItem("fuel.quit.nicotine.v1", JSON.stringify({ start: new Date(Date.now() - 1.5 * 864e5).toISOString() }));
    const prof = ev(`pfStreakHTML("nicotine")`);
    ok(/<b>1<\/b><span>day<\/span>/.test(prof) && /aria-label="1 day nicotine-free/.test(prof), "Profile: 1 day nicotine-free (it said “1 days”)");
    ev(`qtRenderTracker("nicotine")`);
    const tr = d.getElementById("qtNic");
    ok(tr && tr.querySelector(".qt-daynum").textContent === "1" && tr.querySelector(".qt-daylbl").textContent === "DAY FREE", "the tracker's big number is the same 1 day free");
    ok(/Day 2/.test(tr.textContent), "the phase line still says which day you're on (Day 2)");
    w.localStorage.setItem("fuel.quit.nicotine.v1", JSON.stringify({ start: new Date(Date.now() - 3.2 * 864e5).toISOString() }));
    ok(/<b>3<\/b><span>days<\/span>/.test(ev(`pfStreakHTML("nicotine")`)), "3 days");
  }

  console.log("work schedule: one tap switches a day");
  {
    const { d, ev, $ } = await boot();
    ev(`S.workDays = []; save(); showView("worksched"); renderWorkSched();`);
    const first = () => d.querySelector("#wStrip .wday");
    const day0 = ev(`WD_ORDER[0]`);
    ok(first().getAttribute("role") === "switch" && first().getAttribute("aria-checked") === "false", "each day is a switch, off");
    first().click(); await tick(20);
    ok(ev(`workDays().indexOf(WD_ORDER[0])>=0`) && first().getAttribute("aria-checked") === "true" && first().classList.contains("on"), "the first tap turns it on (it used to only select it)");
    ok(ev(`wsSel`) === day0 && $("wDetTgl").getAttribute("aria-checked") === "true", "the row below follows the day you tapped");
    $("wDetTgl").click(); await tick(20);
    ok(!ev(`workDays().indexOf(WD_ORDER[0])>=0`) && first().getAttribute("aria-checked") === "false", "the row's switch turns it back off");
  }

  console.log("medal rules");
  {
    const { ev } = await boot({ fresh: true });
    ev(`S.customFoods=[{n:"Snack",s:"1",cal:150,p:3,c:20,f:6,nutrs:[],kind:"food"}]; day().meals.snacks.push(snapEntry(findFood("Snack"),1)); save(); renderDiary(); checkMedals();`);
    await tick(30);
    ok(!ev(`medalEarned("comeback-1")`), "a new phone's first log isn't a comeback");
    ev(`const k = addDays(todayStr(), -7); S.days[k] = emptyDay(); S.days[k].meals.lunch.push(snapEntry(findFood("Snack"),1)); save(); checkMedals();`);
    ok(ev(`medalEarned("comeback-1")`), "logging after 6 empty days is");
    ok(!ev(`medalEarned("profile-1")`), "All Set waits for About you");
    ev(`const p = S.goals.profile; p.sex="m"; p.age=30; p.heightIn=70; p.weightLb=170; p.activityKey="moderate"; save(); checkMedals();`);
    ok(ev(`medalEarned("profile-1")`), "and unlocks once it's filled in (it needed a name and photo no step asked for)");
    ok(!ev(`document.getElementById("totemWrap")`) && ev(`document.getElementById("medalLive").getAttribute("role")`) === "status", "medals arrive as a status toast, not a card over the page");
  }

  console.log("Autopilot shows the new target right after a weigh-in");
  {
    const { ev, $ } = await boot();
    ev(`S.goals.profile.sex="m"; S.goals.profile.age=30; S.goals.profile.heightIn=70; S.goals.profile.activityKey="moderate";
        S.weights=[{d:addDays(todayStr(),-1), w:170}]; syncWeightFromLog(170, addDays(todayStr(),-1)); commitGoals("profile"); save(); renderAll(); showView("progress");`);
    await tick();
    const sq = () => $("autoSqs").textContent.replace(/\s+/g, " ");
    const before = ev(`Math.round(goalTotal())`);
    ok(sq().indexOf(before.toLocaleString("en-US")) >= 0, "before: " + before);
    ev(`openWtDetail()`); $("weightInput").value = "176"; $("weightAdd").click(); await tick();
    const after = ev(`Math.round(goalTotal())`);
    ok(after !== before && sq().indexOf(after.toLocaleString("en-US")) >= 0 && sq().indexOf(before.toLocaleString("en-US")) < 0, "after: the card reads " + after + ", not " + before + ": " + sq());
  }

  console.log("the helper's protein picks");
  {
    const { ev } = await boot();
    ev(`S.goals.maintenance = 2500; S.goals.protein = 150; S.goals.mode = "custom";
        S.customFoods = [{n:"Water", s:"1 cup", cal:0, p:0, c:0, f:0, nutrs:[], kind:"food"},
                         {n:"Vitamin D", s:"1 capsule", cal:0, p:0, c:0, f:0, nutrs:[], kind:"supp"},
                         {n:"Whey Shake", s:"1 scoop", cal:120, p:24, c:3, f:1, nutrs:[], kind:"supp"},
                         {n:"Granola", s:"1/2 cup", cal:200, p:5, c:30, f:7, nutrs:[], kind:"food"},
                         {n:"Greek Yogurt", s:"1 cup", cal:150, p:20, c:8, f:4, nutrs:[], kind:"food"},
                         {n:"Chicken Breast", s:"6 oz", cal:280, p:52, c:0, f:6, nutrs:[], kind:"food"},
                         {n:"Apple", s:"1 medium", cal:95, p:0.5, c:25, f:0.3, nutrs:[], kind:"food"}];
        for(let i=1;i<=5;i++){ const k=addDays(todayStr(),-i); S.days[k]=emptyDay(); ["Water","Vitamin D","Apple"].forEach(n=>S.days[k].meals.snacks.push(snapEntry(findFood(n),1))); }
        day().meals.breakfast.push(snapEntry(findFood("Granola"),1)); save(); renderAll();`);
    const r = ev(`aiSuggest("help me hit my protein")`);
    const list = (r.cards && r.cards[0] && r.cards[0].list || []).map(f => f.n);
    ok(list.length && list.indexOf("Water") < 0 && list.indexOf("Vitamin D") < 0 && list.indexOf("Apple") < 0, "no water, capsules or foods without protein: " + list.join(", "));
    ok(list[0] === "Chicken Breast" && list.indexOf("Greek Yogurt") > 0, "most protein first: " + list.join(", "));
    ok(/145 g<\/b> of protein left/.test(r.t), "it says how much protein is left: " + r.t);
    ok(r.cards[0].prot === true && /g protein/.test(ev(`aiCardHTML(${JSON.stringify(r.cards[0])})`)), "each pick shows its protein");
    ev(`S.customFoods = S.customFoods.filter(f=>f.p<5); S.days = {}; save();`);
    const r2 = ev(`aiSuggest("I need more protein")`);
    ok(/none of your foods has much protein yet/i.test(r2.t) && !(r2.cards || []).length, "with none, it says so instead of offering water: " + r2.t.replace(/<[^>]+>/g, ""));
  }

  console.log("Copy meal looks on both sides of the day");
  {
    const { d, ev, $ } = await boot();
    ev(`S.customFoods=[{n:"Salmon", s:"6 oz", cal:350, p:34, c:0, f:22, nutrs:[], kind:"food"}]; S.days = {};
        day().meals.dinner.push(snapEntry(findFood("Salmon"),1)); save(); renderDiary();`);
    ev(`openCopySheet("dinner")`);
    ok(/only day with dinner logged within 2 weeks/.test($("copyBody").textContent), "today's dinner is the only one: it says so instead of “nothing logged”: " + $("copyBody").textContent);
    ev(`closeCopySheet(); dayOffset = -1; renderDiary(); openCopySheet("dinner");`);
    const row = d.querySelector("#copyBody .copyrow");
    ok(row && row.dataset.k === ev(`todayStr()`) && /^Today · /.test(row.querySelector(".cd").textContent), "from yesterday, today's dinner is offered: " + (row && row.textContent));
    row.click(); await tick(20);
    ok(ev(`S.days[addDays(todayStr(),-1)].meals.dinner.length`) === 1 && ev(`S.days[todayStr()].meals.dinner.length`) === 1, "and copies into yesterday");
    ev(`dayOffset = 0; S.days = {}; save(); renderDiary(); openCopySheet("lunch");`);
    ok(/No lunch logged within 2 weeks of this day/.test($("copyBody").textContent), "nothing anywhere: " + $("copyBody").textContent);
    ev(`dayOffset = 0; renderDiary();`);
  }

  console.log("sideways chip rows show there's more");
  {
    const { w, $ } = await boot();
    const row = $("foodSortChips");
    ok(row.classList.contains("xfade"), "the Foods sort chips fade at their edges");
    Object.defineProperty(row, "scrollWidth", { configurable: true, get: () => 900 });
    Object.defineProperty(row, "clientWidth", { configurable: true, get: () => 340 });
    let left = 0;
    Object.defineProperty(row, "scrollLeft", { configurable: true, get: () => left, set: v => { left = v; } });
    row.dispatchEvent(new w.Event("scroll"));
    ok(row.classList.contains("xf-r") && !row.classList.contains("xf-l"), "at the start, only the right edge fades");
    left = 200; row.dispatchEvent(new w.Event("scroll"));
    ok(row.classList.contains("xf-r") && row.classList.contains("xf-l"), "in the middle, both");
    left = 560; row.dispatchEvent(new w.Event("scroll"));
    ok(!row.classList.contains("xf-r") && row.classList.contains("xf-l"), "at the end, only the left");
  }

  ok(allErrors.length === 0, "no script errors (" + allErrors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
