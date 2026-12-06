/* The dock (2026.12.06-c): Diary and Progress share a glass capsule on the left, the + stays in the
   middle with a Foods capsule under it, and Profile is its own round button on the right showing
   your photo once you have one. Every button still switches pages and lights the way it did. */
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
  const left = [...d.querySelectorAll(".dock-group > .tab")].map(t => t.dataset.v);
  ok(left.join() === "diary,progress", "Diary, then Progress, on the left: " + left.join());
  const center = d.querySelector(".dock-center");
  ok(center && center.children[0] === $("tabFab") && center.children[1].matches(".tab.dock-foods[data-v=foods]"), "the + in the middle with Foods under it");
  ok(/Foods/.test(center.children[1].textContent), "the capsule says Foods");
  const right = [...d.querySelectorAll(".dock-solo > .tab")].map(t => t.dataset.v);
  ok(right.join() === "profile", "only Profile on the right");
  ok([...dock.querySelectorAll("button")].map(b => b.dataset.v || b.id).join() === "diary,progress,tabFab,foods,profile", "reading order: Diary, Progress, +, Foods, Profile");
  ok(/grid-template-columns:minmax\(0,1fr\) auto minmax\(0,1fr\)/.test(css), "equal sides keep the + centred");
  ok(/\.dock \.tabfab\{position:relative; z-index:2;/.test(css), "the + sits above the content fade");
  ok(/\.dock \.dock-foods::after\{content:""; position:absolute; inset:-4px -2px;\}/.test(css), "Foods has a full-size tap target");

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
