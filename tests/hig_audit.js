/* Apple Human Interface Guidelines pass (2026.12.04-g). Pins the rules Fuel now follows:
   - text is at least 11 pt (HIG Typography: the smallest iOS size), except labels drawn inside a
     graphic (ring, dial and wheel numbers, chart axes, count badges), which scale with it;
   - the small round buttons can be tapped across at least 44 pt (HIG Buttons and Accessibility: 44×44
     by default, 28×28 at the very least), by an invisible ::after around the glyph;
   - every button has a press state, a focus ring for keyboards, and Reduce Motion stops animation;
   - every button in the page has a name VoiceOver can read. */
const fs = require("fs"), path = require("path");
const { JSDOM } = require("jsdom");
const ROOT = path.join(__dirname, "..");
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ FAIL: " + n); } };
const css = fs.readFileSync(path.join(ROOT, "styles.css"), "utf8");
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");

console.log("text size");
const GRAPHIC = /\.oh-pct|\.oh-lbl|swnum|\.pf-satpct|\.dlbl|\.hl-ax|\.ginfo\.sm|\.mbadge|\.mcell \.mx/;
const small = [];
css.replace(/([^{}]+)\{([^{}]*)\}/g, (m, sel, body) => {
  const f = body.match(/font-size:\s*([0-9.]+)px/);
  if (f && +f[1] < 11 && !GRAPHIC.test(sel)) small.push(sel.trim().replace(/\/\*[\s\S]*?\*\//g, "").trim() + " " + f[1] + "px");
  return m;
});
ok(small.length === 0, "no text under 11 px outside a graphic" + (small.length ? ": " + small.join("; ") : ""));

console.log("tap targets");
/* the size the phone layout gives each control: the last plain rule that sets it */
const size = sel => {
  let w = 0, h = 0;
  const re = new RegExp("(?:^|[}\\s,])" + sel.replace(/[.#]/g, "\\$&") + "\\{([^}]*)\\}", "g");
  let m; while ((m = re.exec(css))) { const W = m[1].match(/(?:^|[;\s])width:\s*(\d+)px/), H = m[1].match(/(?:^|[;\s])height:\s*(\d+)px/); if (W) w = +W[1]; if (H) h = +H[1]; }
  return { w, h };
};
const grow = sel => {
  const m = css.match(new RegExp(sel.replace(/[.#]/g, "\\$&") + "::after\\{inset:([^;}]+)"));
  if (!m) return null;
  const v = m[1].trim().split(/\s+/).map(x => -parseFloat(x));
  const [t, r, b, l] = v.length === 1 ? [v[0], v[0], v[0], v[0]] : v.length === 2 ? [v[0], v[1], v[0], v[1]] : v.length === 3 ? [v[0], v[1], v[2], v[1]] : v;
  return { x: l + r, y: t + b };
};
const hit = (sel, base) => { const s = base || size(sel), g = grow(sel); return g ? { w: s.w + g.x, h: s.h + g.y } : null; };
const madd = hit(".madd"), logdel = hit(".logdel"), mcopy = hit(".mcopy"), ginfo = hit(".ginfo");
ok(madd && madd.h >= 44 && madd.w >= 40, "+ on each meal: " + JSON.stringify(madd));
ok(logdel && logdel.h >= 44 && logdel.w >= 44, "× on each logged item: " + JSON.stringify(logdel));
ok(mcopy && mcopy.h >= 44 && mcopy.w >= 28, "copy-a-meal (8 px from +, so it can't grow 44 wide): " + JSON.stringify(mcopy));
ok(ginfo && ginfo.h >= 44 && ginfo.w >= 44, "the (i) buttons: " + JSON.stringify(ginfo));
ok(/\.wknavrow \.wknav\{padding:8px 4px;\}/.test(css) && /#wkPrev::after\{inset:-3px -1px -3px -16px;\}/.test(css) && /#wkNext::after\{inset:-3px -16px -3px -1px;\}/.test(css), "week arrows fit their row and grow outward, away from the days");
ok(/\.madd, \.mcopy, \.logdel, \.wknav, \.wlink\{position:relative;\}/.test(css), "each grown control is the box its ::after sizes against");

console.log("feedback and motion");
ok(/:where\(button:not\(:disabled\)\):active\{opacity:\.7;\}/.test(css), "every button dims while pressed (and its own :active look still wins)");
ok(/:where\([^)]*button[^)]*\):focus-visible\{outline:2px solid var\(--acc-ink\)/.test(css), "keyboard focus shows a ring (in the theme colour's readable shade, 2026.12.05-a)");
ok(/@media \(prefers-reduced-motion: reduce\)\{\s*\*, \*::before, \*::after\{animation-duration:\.01ms !important;[^}]*transition-duration:\.01ms !important/.test(css), "Reduce Motion stops animations and transitions everywhere");
ok(/:where\(button, a, label, summary, input, select, textarea, \[role=button\]\)\{touch-action:manipulation;\}/.test(css), "taps don't wait for a double-tap zoom (and drag handles keep their own touch-action)");

console.log("VoiceOver names");
const doc = new JSDOM(html).window.document;
/* a switch's knob is decoration (aria-hidden; the row is the switch); three buttons get their words when shown */
const FILLED = ["toastBtn", "calApplyBtn", "mMedalHint"];
const nameless = [...doc.querySelectorAll("button")].filter(b => b.getAttribute("aria-hidden") !== "true" && FILLED.indexOf(b.id) < 0 && !(b.textContent.trim() || b.getAttribute("aria-label") || b.getAttribute("title") || b.getAttribute("aria-labelledby")));
const sw = [...doc.querySelectorAll(".wdet, .ghow-tgl")].filter(r => r.querySelector(".wtgl[aria-hidden=true]"));
ok(sw.length >= 4 && sw.every(r => r.getAttribute("role") === "switch" && r.hasAttribute("aria-checked") && r.getAttribute("tabindex") === "0"), "every on/off row is a switch VoiceOver can read and flip: " + sw.map(r => r.id).join(", "));
ok(nameless.length === 0, "every button in the page has a name (" + doc.querySelectorAll("button").length + " buttons)" + (nameless.length ? ": " + nameless.map(b => b.id || b.className || b.outerHTML.slice(0, 50)).join(", ") : ""));

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
