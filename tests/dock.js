/* The tab bar (2026.12.06-g): the original flat bar with three fused buttons. Middle: the + with a thick
   Foods button whose shape loops up around it. Left: Diary, a small version of the same shape whose circle
   is a ring of today's calories. Right: Profile, the same shape with your photo. Progress left the bar:
   an arrow beside the Diary dial opens it, and Diary stays lit there. */
const fs = require("fs"), path = require("path");
const { JSDOM } = require("jsdom");
const H = require("./_harness"), html = H.appHtml();
const css = fs.readFileSync(path.join(__dirname, "..", "styles.css"), "utf8");

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 60));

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
  const dock = d.querySelector("nav.tabbar.dock");

  console.log("layout");
  ok(dock && dock.getAttribute("aria-label") === "Main", "one labelled dock");
  const sides = [...d.querySelectorAll(".dock .inner > .dock-side")];
  ok(sides.length === 2 && sides[0].querySelector(".dock-mini[data-v=diary]") && sides[1].querySelector(".dock-mini[data-v=profile]"), "Diary alone on the left, Profile alone on the right");
  ok(!d.querySelector('.dock [data-v="progress"]'), "Progress is no longer in the bar");
  const center = d.querySelector(".dock-center");
  ok(center && center.children[0] === $("tabFab") && center.children[1].matches(".tab.dock-foods[data-v=foods]"), "the + in the middle with Foods under it");
  ok(/Foods/.test(center.children[1].textContent), "the button says Foods");
  ok([...dock.querySelectorAll("button")].map(b => b.dataset.v || b.id).join() === "diary,tabFab,foods,profile", "reading order: Diary, +, Foods, Profile");
  ok(/grid-template-columns:minmax\(0,1fr\) 96px minmax\(0,1fr\)/.test(css) && /\.dock-side\{[^}]*justify-content:center/.test(css), "equal halves, each button centred in its half: the + stays centred");
  ok(/\.dock \.tabfab\{position:absolute; z-index:2; left:50%; top:4px; margin:0 0 0 -27px;\}/.test(css), "the + keeps its raised spot, above Foods");
  const loops = [...center.querySelectorAll("svg.dock-loop")];
  ok(loops.length === 2 && loops.every(l => l.getAttribute("aria-hidden") === "true" && /A33 33 0 1 1/.test(l.querySelector("path").getAttribute("d"))), "Foods' shape loops around the + (a wide and a small-phone drawing, hidden from VoiceOver)");
  ok(/\.dock-loop\{[^}]*pointer-events:none/.test(css), "the loop never steals taps from the +");
  ok(/\.dock \.dock-foods\.active ~ \.dock-loop\{fill:var\(--acc\);\}/.test(css), "on Foods the loop fills with the theme colour");
  ok(/max-width:340px\)\{[^\n]*\.dock-loop\.dl-w\{display:none;\} \.dock-loop\.dl-n\{display:block;\}/.test(css), "small phones get the narrower loop");
  ok(/\.dock \.dock-foods::after\{content:""; position:absolute;[^}]*bottom:-4px;\}/.test(css), "Foods has a full-size tap target");
  ok(/\.tabbar\.dock\{padding-bottom:max\(6px, calc\(env\(safe-area-inset-bottom\) - 14px\)\);\}/.test(css), "lower on iPhone, still clear of the home indicator");

  console.log("the bar's curved edge (2026.12.06-h)");
  const bg = d.querySelector(".tabbar.dock > svg.dock-bg");
  ok(bg && bg.getAttribute("aria-hidden") === "true" && bg.querySelector(".db-fill") && bg.querySelector(".db-edge"), "the bar's background is a drawing (fill + edge line), hidden from VoiceOver");
  ok(/\.dock-bg\{[^}]*pointer-events:none/.test(css) && /\.tabbar\.dock \.inner\{position:relative; z-index:1;\}/.test(css), "it sits behind the buttons and never takes taps");
  ok(/\.tabbar\.dock\{position:relative; margin-top:-14px; background:none; border-top:none; box-shadow:none; -webkit-backdrop-filter:none; backdrop-filter:none;\}/.test(css), "the page runs 14pt behind the bar (shows through the curve), no flat bar or blur left");
  for (const [W, cx, a, b] of [[390, 195, 50, 116.5], [320, 160, 46, 97]]) {
    const p = JSON.parse(ev(`JSON.stringify(dockBgPath(${W}, 75, ${cx}, ${a}, ${b}))`));
    const nums = p.edge.match(/-?[\d.]+/g).map(Number), ys = nums.filter((v, i) => i % 2 === 1);
    ok(p.edge.startsWith("M0 14L") && p.edge.endsWith("L" + W + " 14") && p.edge.includes("L" + (cx + a) + " 0") && Math.min(...ys) === 0 && Math.max(...ys) === 14, W + "px: flat in the middle, 14pt lower at the sides");
    ok((p.edge.match(/C/g) || []).length === 2 && new RegExp("L" + (cx - b) + " 14C").test(p.edge), W + "px: an S-curve each side, reaching the bottom at the small circles' centres");
    ok(p.fill.startsWith(p.edge) && p.fill.endsWith("L" + W + " 75L0 75Z"), W + "px: filled down to the bottom");
  }

  console.log("the small fused buttons");
  for (const v of ["diary", "profile"]) {
    const b = d.querySelector(".dock-mini[data-v=" + v + "]"), loop = b.querySelector("svg.mini-loop");
    ok(loop && loop.getAttribute("aria-hidden") === "true" && /A24\.5 24\.5 0 1 1/.test(loop.querySelector("path").getAttribute("d")) && /A4 4 0 0 0/.test(loop.querySelector("path").getAttribute("d")), v + ": a circle fused to a pill, same curves as the + and Foods, smaller");
    ok(b.querySelector(".mini-circ") && b.querySelector(".mini-lbl").textContent === (v === "diary" ? "Diary" : "Profile"), v + ": the circle, and the name on the pill");
  }
  ok(/\.dock \.mini-loop\{[^}]*pointer-events:none/.test(css) && /\.dock \.dock-mini\.active \.mini-loop\{fill:var\(--acc\);\}/.test(css), "the page you're on fills solid");
  ok(/\.dock \.dock-mini::before\{display:none;\}/.test(css), "no leftover accent dash");
  const ringDash = () => $("dockRing").getAttribute("stroke-dasharray");
  ok(ringDash() === "0 100" && d.querySelector(".dock-ring").hasAttribute("data-empty"), "nothing eaten: an empty ring (no stray dot)");
  ev(`Object.assign(S.goals.profile, {units:"imp", sex:"m", age:30, ageAsOf:todayStr(), heightIn:70, weightLb:170, activityKey:"moderate"}); commitGoals("t");`);
  ok(ev("dayGoal(todayStr())") > 1000, "with a calorie goal set (" + ev("Math.round(dayGoal(todayStr()))") + ")");
  ev(`const T = todayStr(); S.days[T] = emptyDay(); S.days[T].meals.lunch.push({id:"r1", n:"Meal", cal:Math.round(dayGoal(T)/2), p:40, c:80, f:30, kind:"food"}); save(); renderAll();`); await tick();
  const half = parseFloat(ringDash());
  ok(half > 45 && half < 55 && !d.querySelector(".dock-ring").hasAttribute("data-empty"), "half your calories: half the ring (" + ringDash() + ")");
  ok(/^Diary, (49|50|51)% of today's calories$/.test(d.querySelector(".dock-mini[data-v=diary]").getAttribute("aria-label")), "VoiceOver hears it: " + d.querySelector(".dock-mini[data-v=diary]").getAttribute("aria-label"));
  ev(`S.days[todayStr()].meals.lunch[0].cal = Math.round(dayGoal(todayStr())*1.4); renderAll();`); await tick();
  ok(ringDash() === "100 100" && d.querySelector(".dock-ring").hasAttribute("data-full"), "past the goal the ring stays full");
  ev(`delete S.days[todayStr()]; save(); renderAll();`); await tick();

  console.log("switching pages");
  for (const v of ["foods", "profile", "diary"]) {
    d.querySelector('.dock .tab[data-v="' + v + '"]').click(); await tick();
    const lit = [...d.querySelectorAll(".tab.active")].map(t => t.dataset.v).join();
    ok(ev("curView") === v && lit === v, v + " opens and is the one lit");
  }
  ok(!$("sheet").classList.contains("open"), "the add sheet starts closed");
  $("tabFab").click(); await tick();
  ok($("sheet").classList.contains("open"), "the + still opens the add sheet");
  ev(`closeSheet && closeSheet()`); await tick();

  console.log("Progress from the Diary dial");
  ev(`showView("diary")`); await tick();
  const arrow = $("diaryToProg");
  ok(arrow && arrow.closest("#dial") && /Progress/.test(arrow.textContent) && arrow.getAttribute("aria-label") === "Open Progress", "an arrow named Progress beside the dial");
  ok(/\.dprog\{position:absolute; z-index:3; left:100%; top:13%; bottom:13%;/.test(css) && /\.prog-main\.dial\{width:min\(100%, 272px, calc\(100vw - 112px\)\);\}/.test(css), "it sits right of the dial, which leaves it room on small phones");
  /* 2026.12.06-k: a tall edge tab with its name running down it */
  ok(arrow.querySelector(".dprog-t .dprog-l") && arrow.querySelector(".dprog-t svg"), "an edge tab: an arrow over the word Progress");
  ok(/\.dprog\{[^}]*width:calc\(\(100vw - 100%\) \/ 2\);/.test(css) && /\.dprog-t\{position:absolute; top:0; right:0; bottom:0;/.test(css), "it reaches the screen's right edge, and the whole strip beside the dial takes the tap");
  ok(/\.dprog-t\{[^}]*border-radius:18px 0 0 18px;/.test(css), "rounded on the inside, flush with the edge");
  ok(/\.dprog-l\{writing-mode:vertical-rl; font-size:11px;/.test(css), "the name runs down the tab");
  ok(/touchmove[\s\S]{0,400}dx < -36/.test(fs.readFileSync(path.join(__dirname, "..", "js", "app.js"), "utf8")), "pulling it left past 36pt opens Progress too");
  arrow.click(); await tick();
  ok(ev("curView") === "progress", "the arrow opens Progress");
  ok([...d.querySelectorAll(".tab.active")].map(t => t.dataset.v).join() === "diary", "Diary stays lit on Progress");
  ok(!$("dtip").classList.contains("show"), "the tap doesn't also open a dial tip");
  ev(`showView("goals")`); await tick();
  ok([...d.querySelectorAll(".tab.active")].map(t => t.dataset.v).join() === "diary", "and on pages opened from Progress");
  ev(`showView("progress")`); await tick();
  $("progBack").click(); await tick();
  ok(ev("curView") === "diary", "Progress' ‹ goes back to Diary");

  console.log("your photo on Profile");
  ok(!$("dockAvatar").classList.contains("photo") && $("dockAvatar").querySelector("svg"), "no photo: the person icon");
  ev(`S.profile = S.profile || {}; S.profile.img = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="; renderProfileStrip();`);
  ok($("dockAvatar").classList.contains("photo") && $("dockAvatar").querySelector("img"), "with a photo: your photo");
  ev(`S.profile.img = "javascript:alert(1)"; renderProfileStrip();`);
  ok(!$("dockAvatar").querySelector("img"), "a bad image address is never drawn");

  ok(!errors.length, "no page errors " + errors.join("; "));
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
