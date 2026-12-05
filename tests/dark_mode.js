/* Dark mode (2026.12.04-j): Settings › Appearance picks Light (default), Dark or Auto. Every colour in
   styles.css that only works on white is a light-dark(light, dark) pair, so the light theme is exactly
   what it was; js/theme.js holds the rules (fuelDarkColor) and tools/dark_css.js applies them. */
const { JSDOM } = require("jsdom");
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const html = require("./_harness").appHtml();
const { fuelDarkColor: dk } = require(path.join(ROOT, "js/theme.js"));
const { transform } = require(path.join(ROOT, "tools/dark_css.js"));

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 80));

/* the light half of every light-dark() pair */
function lightOnly(s){
  let out = "", i = 0;
  for(;;){
    const j = s.indexOf("light-dark(", i);
    if(j<0){ out += s.slice(i); break; }
    out += s.slice(i, j);
    let k = j + "light-dark".length, d = 0, comma = -1;
    for(; k < s.length; k++){ const ch = s[k]; if(ch==="(") d++; else if(ch===")"){ d--; if(!d) break; } else if(ch==="," && d===1 && comma<0) comma = k; }
    out += comma<0 ? s.slice(j, k+1) : s.slice(j + "light-dark(".length, comma).trim();
    i = k + 1;
  }
  return out;
}

(async () => {
  console.log("the colour rules");
  ok(dk("#fff", "bg") === "#1c1c1e", "a white card turns #1c1c1e (Apple's dark card)");
  ok(dk("#f3f3f5", "page") === "#000000", "the page turns black");
  ok(dk("#fff", "fg") === "#fff", "white text (on the accent, on buttons) stays white");
  ok(/^#e[0-9a-f]{5}$/.test(dk("#111114", "fg")), "black text turns near-white: " + dk("#111114", "fg"));
  const muted = dk("#68686f", "fg"); ok(muted !== "#68686f" && parseInt(muted.slice(1,3),16) > 150, "muted grey text gets lighter: " + muted);
  ok(dk("#22b573", "fg") === "#22b573" && dk("#e8484d", "bg") === "#e8484d" && dk("#5b5bf0", "bg") === "#5b5bf0", "vivid colours (green, red, the accent) stay as they are");
  const gi = dk("#0e7a4a", "fg"); ok(gi !== "#0e7a4a" && parseInt(gi.slice(3,5),16) > 180, "dark green ink text turns a light green: " + gi);
  const soft = dk("#fdeaea", "bg"); ok(parseInt(soft.slice(1,3),16) < 80 && parseInt(soft.slice(1,3),16) > parseInt(soft.slice(3,5),16), "a pale red tint turns a deep red tint: " + soft);
  ok(dk("rgba(255,255,255,.16)", "bg") === "rgba(255,255,255,.16)", "see-through white on a coloured card stays");
  ok(dk("rgba(0,0,0,.35)", "bg") === "rgba(0,0,0,.35)" && dk("rgba(17,17,20,.14)", "shadow") === "rgba(17,17,20,.14)", "scrims and shadows stay");
  ok(/^rgba\(255,255,255,0\.09\)$/.test(dk("rgba(17,17,20,.06)", "bg")), "a faint dark hairline turns a faint light one: " + dk("rgba(17,17,20,.06)", "bg"));

  console.log("the stylesheet");
  const css = fs.readFileSync(path.join(ROOT, "styles.css"), "utf8");
  const t = transform(css);
  ok(t.found.length === 0, "every colour has its dark twin (node tools/dark_css.js fixes this)" + (t.found.length ? ": " + t.found.slice(0, 5).join("; ") : ""));
  ok((css.match(/light-dark\(/g) || []).length > 300, "300+ colours carry a dark twin");
  ok(!/light-dark\([^,()]*\)/.test(lightOnly(css).replace(/\/\*[\s\S]*?\*\//g, "")), "every pair has both halves");
  ok(/:root\{color-scheme:light;\}/.test(css) && /:root\.dark\{color-scheme:dark;\}/.test(css), "the page declares light, and dark under html.dark");
  ok(/:root\.dark :is\(\.progcard, \.bodycard, \.pfhero, \.goalbig\)\{color-scheme:light;\}/.test(css), "the accent card on each page keeps its light insides (white day circle, white pills)");

  console.log("the app");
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
  const ev = x => w.eval(x), $ = id => d.getElementById(id), root = d.documentElement;
  ok(d.querySelector('head script') && /theme\.js|fuelLook/.test(d.head.innerHTML), "the look is set in <head>, before the page draws (no white flash)");
  ok(ev(`fuelLook.get()`) === "light" && !root.classList.contains("dark"), "Light is the default: nothing changes until you pick Dark");
  ok(ev(`tc("#0e7a4a")`) === "#0e7a4a" && ev(`MAC_COLOR.c`) === "#232329" && ev(`CLR.goodInk`) === "#0e7a4a", "in light, JS colours are exactly the old ones");

  const chips = [...d.querySelectorAll("#pfLook .chip")];
  ok(chips.map(c => c.dataset.look).join() === "light,dark,auto" && $("pfLook").closest("#view-settings"), "Settings has Light / Dark / Auto");
  ev(`showView("settings")`);
  ok(chips[0].classList.contains("sel") && chips[0].getAttribute("aria-checked") === "true", "Light shows as picked");

  ev(`window.__draws = 0; const _r = renderAll; renderAll = function(){ __draws++; return _r.apply(this, arguments); };`);
  chips[1].click(); await tick(20);
  ok(root.classList.contains("dark") && root.style.colorScheme === "dark", "Dark: <html> gets class dark and color-scheme dark");
  ok(w.localStorage.getItem("fuel.look") === "dark", "the pick is saved on this phone");
  ok(chips[1].classList.contains("sel") && !chips[0].classList.contains("sel") && chips[1].getAttribute("aria-checked") === "true", "Dark shows as picked");
  ok(ev(`__draws`) >= 1, "switching redraws the page, so colours baked into charts follow");
  ok(ev(`tc("#0e7a4a")`) !== "#0e7a4a" && ev(`MAC_COLOR.c`) !== "#232329" && ev(`CLR.goodInk`) !== "#0e7a4a", "in dark, JS ink and macro colours turn light");
  ok(/light-dark\(/.test(root.style.getPropertyValue("--acc-soft")), "the accent tint has a dark twin too: " + root.style.getPropertyValue("--acc-soft"));

  const draws = ev(`__draws`);
  chips[1].click(); await tick(20);
  ok(ev(`__draws`) === draws, "picking the same look again doesn't redraw");

  chips[2].click(); await tick(20);
  ok(ev(`fuelLook.get()`) === "auto" && !root.classList.contains("dark"), "Auto with a light phone is light (jsdom has no dark setting)");
  chips[0].click(); await tick(20);
  ok(!root.classList.contains("dark") && w.localStorage.getItem("fuel.look") === "light", "back to Light");

  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
