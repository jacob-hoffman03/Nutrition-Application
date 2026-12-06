/* The tab bar (2026.12.06-d): the original flat look, laid out as Diary and Progress on the left, the +
   in the middle with a thick Foods button under it whose shape loops up around the + (2026.12.06-e), and
   Profile centred in the right half, showing your photo once you have one. */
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
  const left = [...d.querySelectorAll(".dock .inner > .tab")].map(t => t.dataset.v);
  ok(left.join() === "diary,progress", "Diary, then Progress, on the left: " + left.join());
  const center = d.querySelector(".dock-center");
  ok(center && center.children[0] === $("tabFab") && center.children[1].matches(".tab.dock-foods[data-v=foods]"), "the + in the middle with Foods under it");
  ok(/Foods/.test(center.children[1].textContent), "the button says Foods");
  const right = [...d.querySelectorAll(".dock-solo > .tab")].map(t => t.dataset.v);
  ok(right.join() === "profile", "only Profile on the right");
  ok([...dock.querySelectorAll("button")].map(b => b.dataset.v || b.id).join() === "diary,progress,tabFab,foods,profile", "reading order: Diary, Progress, +, Foods, Profile");
  ok(/grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\) 96px minmax\(0,2fr\)/.test(css), "two tabs left, Profile's half right: the + stays centred");
  ok(/\.dock-solo\{[^}]*justify-content:center/.test(css), "Profile is centred in its half");
  ok(/\.dock \.tabfab\{position:absolute; z-index:2; left:50%; top:4px; margin:0 0 0 -27px;\}/.test(css), "the + keeps its raised spot, above Foods");
  const loops = [...center.querySelectorAll("svg.dock-loop")];
  ok(loops.length === 2 && loops.every(l => l.getAttribute("aria-hidden") === "true" && /A33 33 0 1 1/.test(l.querySelector("path").getAttribute("d"))), "Foods' shape loops around the + (a wide and a small-phone drawing, hidden from VoiceOver)");
  ok(/\.dock-loop\{[^}]*pointer-events:none/.test(css), "the loop never steals taps from the +");
  ok(/\.dock \.dock-foods\.active ~ \.dock-loop\{fill:var\(--acc\);\}/.test(css), "on Foods the loop fills with the theme colour");
  ok(/max-width:340px\)\{[^\n]*\.dock-loop\.dl-w\{display:none;\} \.dock-loop\.dl-n\{display:block;\}/.test(css), "small phones get the narrower loop");
  ok(!/\.dock \.tab\.active::before\{display:none/.test(css), "the original accent dash marks the active tab");
  ok(/\.dock \.dock-foods::after\{content:""; position:absolute;[^}]*bottom:-4px;\}/.test(css), "Foods has a full-size tap target");

  console.log("switching pages");
  for (const v of ["foods", "progress", "profile", "diary"]) {
    d.querySelector('.tab[data-v="' + v + '"]').click(); await tick();
    const lit = [...d.querySelectorAll(".tab.active")].map(t => t.dataset.v).join();
    ok(ev("curView") === v && lit === v, v + " opens and is the one lit");
  }
  ok(!$("sheet").classList.contains("open"), "the add sheet starts closed");
  $("tabFab").click(); await tick();
  ok($("sheet").classList.contains("open"), "the + still opens the add sheet");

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
