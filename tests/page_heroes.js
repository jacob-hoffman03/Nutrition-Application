/* Page header panels (2026.12.05-b).
   - the accent panel on top of Diary, Progress, Profile and Calorie Goal runs edge to edge and up under
     the status bar; the page's header sits on its colour
   - the card under it tucks up over its bottom edge: Gain / Energy on Diary, BMI on Progress,
     About you on Profile
   - a panel moved down by rearranging (or hidden while rearranging) is an ordinary card again
   - Nutrition Analysis opens from the bottom of Profile; the Diary panel has no link to it */
const fs = require("fs"), path = require("path");
const { JSDOM } = require("jsdom");
const H = require("./_harness"), html = H.appHtml();
const css = fs.readFileSync(path.join(__dirname, "..", "styles.css"), "utf8");

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 80));
const has = s => css.indexOf(s) >= 0;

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

  console.log("Diary: your name and medals ride on the intake panel; the tiles tuck under it");
  const pc = d.querySelector("#view-diary > .progcard");
  ok(pc && pc.firstElementChild && pc.firstElementChild.classList.contains("pstrip"), "the name and medals strip is the panel's first row");
  ok($("pAvatar") && $("pMedals") && pc.contains($("pAvatar")) && pc.contains($("pMedals")), "avatar and medals are inside the panel");
  ok(pc.nextElementSibling && pc.nextElementSibling.id === "diaryPair", "Gain / Energy come right after the panel");
  ok($("diaryPair").nextElementSibling && $("diaryPair").nextElementSibling.id === "nudgeBar", "the overdue-meal nudge sits under the tiles");
  ok(has("#view-diary > .progcard{margin:calc(-1 * var(--vtop)) -14px 0;"), "the panel runs edge to edge and up to the top");
  ok(has("#view-diary > .progcard + .dpair{position:relative; z-index:2; margin-top:calc(-1 * var(--hero-tuck));}"), "the tiles tuck up over the panel's bottom edge");

  console.log("Nutrition Analysis: from the bottom of Profile, not the Diary panel");
  ok(!$("analysisLink") && !pc.querySelector(".pinlink, .analysislink"), "no Nutrition Analysis link on the Diary panel");
  ok(!/\.pinlink|\.analysislink/.test(css), "its old styles are gone");
  const row = $("analysisRow");
  ok(row && /Nutrition Analysis/.test(row.textContent), "Profile has a Nutrition Analysis row");
  ok(row && row.parentElement === $("settingsRow").parentElement && row.parentElement.lastElementChild === row, "it's the last row, under Settings");
  ok(row && $("view-profile").lastElementChild.contains(row), "in the last card on Profile");
  ev(`showView("profile")`); row.click(); await tick();
  ok(ev("curView") === "analysis", "the row opens Nutrition Analysis");
  ok(d.querySelector(".tab.active") && d.querySelector(".tab.active").dataset.v === "profile", "the Profile tab stays lit");
  $("analysisBack").click(); await tick();
  ok(ev("curView") === "profile", "Back returns to Profile");

  console.log("Progress: the title bar sits on the Weight panel; BMI tucks under it");
  ok(d.querySelector("#progOverview > .punit:first-child").getAttribute("data-pid") === "body", "Weight is always first");
  ok(has("body:not(.reordering) #view-progress:has(> #progOverview > .punit[data-pid=\"body\"]:first-child) > .topbar,"), "the clear title bar only while Weight is showing");
  ok(has("body:not(.reordering) #progOverview > .punit[data-pid=\"body\"]:first-child > .pg-details{margin:calc(-1 * var(--hero-tuck)) 0 0 !important;}"), "BMI lines up with the cards below");
  ev(`showView("progress"); setProgEdit(true)`); await tick();
  ok(d.body.classList.contains("reordering"), "Edit turns the clear title bar back to the normal one");
  ev(`setProgEdit(false)`); await tick();

  console.log("signed numbers look the same however the page was drawn (2026.12.06-a)");
  ev(`S.weights = [{d:"2026-11-01",w:150},{d:"2026-11-08",w:151.2}]; save(); showView("progress")`); await tick();
  const look = () => [$("roadPill").innerHTML, $("roadNetVal").className, $("roadNetVal").innerHTML].join(" | ");
  const full = look();
  ev(`renderProgress()`); await tick(); /* a weigh-in repaints Progress only */
  ok(look() === full, "a Progress-only repaint matches a full one: " + look());
  ok(!$("roadPill").querySelector(".neg"), "the plan pill never gets a chip inside it");
  ok(!$("roadNetVal").querySelector(".neg") && $("roadNetVal").closest(".nosign"), "the change tile colours itself (no chip inside it)");
  ev(`document.getElementById("stAvgCal").textContent = "+5.0 lb"`); await tick();
  ok(!!$("stAvgCal").querySelector(".neg"), "any later repaint gets its signed numbers wrapped too");
  /* 2026.12.06-p: the colour follows the plan: a loss is progress on a cut */
  ev(`window.__sp = S.goals.surplus; S.goals.surplus = -500; document.getElementById("stAvgCal").textContent = "−0.8 lb"`); await tick();
  ok(!!$("stAvgCal").querySelector(".sgn-pos"), "on a cut, −0.8 lb reads as progress (green)");
  ev(`S.goals.surplus = 300; paintSigned()`);
  ok(!!$("stAvgCal").querySelector(".sgn-neg"), "switch to a gain and the same number turns red, without a redraw");
  ev(`S.goals.surplus = 0; paintSigned()`);
  ok(!!$("stAvgCal").querySelector(".sgn-0") && !$("stAvgCal").querySelector(".sgn-pos, .sgn-neg"), "maintaining: no colour either way");
  ev(`S.goals.surplus = window.__sp; paintSigned()`);
  ev(`S.weights = []; save(); renderAll()`); await tick();

  console.log("Profile: your photo and name sit on the Your plan panel; About you tucks under it");
  const first = d.querySelector("#profPanels > .punit:first-child"), second = first.nextElementSibling;
  ok(first.getAttribute("data-pid") === "goals" && second.getAttribute("data-pid") === "body", "Your plan then About you by default");
  ok(has("#profPanels > .punit[data-pid=\"goals\"]:first-child{margin:calc(-1 * (var(--vtop) + 76px)) -14px 0;"), "the plan panel runs edge to edge under the header");
  ok(has("#profPanels > .punit[data-pid=\"goals\"]:first-child + .punit[data-pid=\"body\"]{position:relative; z-index:2; margin-top:calc(-1 * var(--hero-tuck));}"), "About you tucks up over its bottom edge");
  ok(has(":not(:has(#profReorderBtn.on)) > .pf-head{position:relative; z-index:2; height:58px;"), "the header turns white only when the plan panel is first and showing");
  /* 2026.12.06-a: Profile rearranges with the same drag list and ✓ as Progress */
  ev(`showView("profile")`); $("profReorderBtn").click(); await tick();
  const prow = d.querySelectorAll("#profReorder .pr-row");
  ok(prow.length === 5 && prow[0].querySelector(".pr-handle") && !d.querySelector("#profReorder button"), "Profile's list is the drag-handle rows Progress uses, no ↑ / ↓ buttons");
  ok($("profReorderBtn").classList.contains("psave") && $("profReorderBtn").querySelector("svg"), "Edit turns into the round ✓");
  const kd = new w.KeyboardEvent("keydown", {key:"ArrowDown", bubbles:true});
  prow[0].querySelector(".pr-handle").dispatchEvent(kd);
  $("profReorderBtn").click(); await tick();
  ok(!ev("profEditing") && $("profReorderBtn").textContent === "Edit", "✓ saves and closes");
  ok(JSON.stringify(ev("S.profOrder")).indexOf('["body","goals"') === 0, "the order moved by the handle is the one saved");
  ok(d.querySelector("#profPanels > .punit:first-child").getAttribute("data-pid") === "body", "moving Your plan down takes it off the top (so it's an ordinary card)");

  console.log("Calorie Goal: the panel runs under the title bar");
  ok(!$("view-goals").querySelector(".goalbig").getAttribute("style"), "no inline margin left on the panel");
  ok(has("#view-goals > .goalbig{margin:calc(-1 * (var(--vtop) + 39px)) -14px 0;"), "it runs edge to edge");

  console.log("dark mode: the panels keep their light colours");
  ok(has("#profPanels > .punit[data-pid=\"goals\"]:first-child{") && /#profPanels > \.punit\[data-pid="goals"\]:first-child\{[^}]*color-scheme:light/.test(css), "the plan panel keeps light colours in dark");
  ok(/:not\(:has\(#profReorderBtn\.on\)\) > \.pf-head\{[^}]*color-scheme:light/.test(css), "so does the header on it");

  console.log("buttons fit what they hold (2026.12.05-d)");
  ok(has(".dhead .dchev, .xrow .chev2{display:inline-flex; align-items:center; justify-content:center; width:1.1em; height:1.1em;"), "chevrons turn inside a square box");
  ok(/@media \(max-width:350px\)\{[^@]*#mCaseGroups \.casegrid\{grid-template-columns:repeat\(3/.test(css), "small phones: three medals across");
  ok(has(".dpair:not(:has(.dcard.open)) #wOutlook .wf-badge{width:16px; height:16px;") && !/\.wf-badge\{position:absolute/.test(css), "the badge isn't pinned to the tile's corner any more");
  ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""));
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
