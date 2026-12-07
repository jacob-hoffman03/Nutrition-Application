/* The status bar (2026.12.06-i): the app draws up under the iPhone status bar and Dynamic Island
   (black-translucent), so the accent panels fill the screen to its top with no black strip or blur band.
   The clock there is always white, so when no accent panel is under it #sbBand paints the strip in the
   accent colour (light look only). jsdom has no layout, so the panels' positions are stubbed. */
const fs = require("fs"), path = require("path");
const { JSDOM } = require("jsdom");
const H = require("./_harness"), html = H.appHtml();
const css = fs.readFileSync(path.join(__dirname, "..", "styles.css"), "utf8");
const gestures = fs.readFileSync(path.join(__dirname, "..", "js", "gestures.js"), "utf8");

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
  const SAT = 59;
  const place = (el, top, bottom) => { el.getBoundingClientRect = () => ({ top, bottom, left: 0, right: 390, width: 390, height: bottom - top }); };
  const solid = () => d.body.classList.contains("sb-solid");
  place($("sbBand"), 0, SAT);

  console.log("the app runs under the status bar");
  const meta = d.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  ok(meta && meta.content === "black-translucent", "status bar style is black-translucent: no opaque black strip above the app");
  ok(/viewport-fit=cover/.test(d.querySelector('meta[name="viewport"]').content), "the page covers the whole screen, Dynamic Island area included");
  ok(/\.view\{display:none; padding:calc\(env\(safe-area-inset-top, 24px\) \+ 34px\)/.test(css), "every page's content still starts below the island");

  console.log("the strip behind the clock");
  const band = $("sbBand");
  ok(band && band.getAttribute("aria-hidden") === "true", "one strip, hidden from VoiceOver");
  ok(/#sbBand\{position:fixed; top:0; left:0; right:0; z-index:27; height:env\(safe-area-inset-top, 0px\); pointer-events:none;/.test(css), "exactly the status bar's height, across the screen, never takes taps");
  ok(/#sbBand\{[^}]*background:light-dark\(var\(--acc\), transparent\)/.test(css), "accent in the light look, clear in the dark look (everything under it is already dark)");
  ok(/body\.sb-solid #sbBand\{opacity:1;\}/.test(css), "shown only when no accent panel is under the clock");
  ok(/\.ai-panel\{background:linear-gradient\(light-dark\(var\(--acc\), transparent\), light-dark\(var\(--acc\), transparent\)\) top \/ 100% env\(safe-area-inset-top, 0px\) no-repeat, var\(--card\);\}/.test(css), "the chat box, which slides over the status bar, carries the same strip");

  console.log("when it shows");
  ev("showView('diary')");
  const hero = d.querySelector("#view-diary > .progcard");
  place(hero, 0, 560); ev("paintStatusBand()");
  ok(!solid(), "Diary at the top: the intake panel runs up behind the clock, no strip");
  place(hero, 4, 564); ev("paintStatusBand()");
  ok(!solid(), "still none while the page fades in from 4pt down");
  place(hero, -400, 160); $("view-diary").dispatchEvent(new w.Event("scroll")); await tick(10);
  ok(!solid(), "scrolling while the panel is still behind the clock: no strip");
  place(hero, -540, 20); $("view-diary").dispatchEvent(new w.Event("scroll")); await tick(10);
  ok(solid(), "scrolled past the panel: the strip appears (a scroll anywhere repaints it)");
  place(hero, -400, 160); $("dSum").classList.add("show"); await tick(10);
  ok(solid(), "the Diary summary bar slid in: the strip sits above it");
  $("dSum").classList.remove("show"); await tick(10);
  ok(!solid(), "summary bar gone with the panel back behind the clock: no strip");

  ev("showView('foods')");
  ok(solid(), "Foods (a light title bar): the strip shows as soon as the page opens");
  ev("showView('progress')");
  const body = d.querySelector("#progOverview .bodycard");
  if (body) { place(body, 0, 520); ev("paintStatusBand()"); ok(!solid(), "Progress: the Weight panel runs up behind the clock"); }
  ev("showView('goals')");
  place(d.querySelector("#view-goals > .goalbig"), 0, 420); ev("paintStatusBand()");
  ok(!solid(), "Calorie Goal: its panel runs up behind the clock");
  place(d.querySelector("#view-goals > .goalbig"), 20, 440); ev("paintStatusBand()");
  ok(solid(), "a panel that doesn't reach the top doesn't count");
  ev("showView('diary')"); place(hero, 0, 560); ev("paintStatusBand()");
  ok(!solid(), "back on Diary: clear again");

  console.log("pull to refresh");
  ok(/\(p\/120\)\.toFixed\(3\)\+" \* env\(safe-area-inset-top, 0px\)\)\)"/.test(gestures) && /calc\(10px \+ env\(safe-area-inset-top, 0px\)\)/.test(gestures), "the refresh circle comes down below the Dynamic Island, not behind it");

  ok(!errors.length, "no script errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
