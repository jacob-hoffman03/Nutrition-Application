/* No zoom on tap (2026.11.30-i): iOS zooms into text boxes with text under 16px and
   leaves the page zoomed and shifted. Pins: the viewport stops automatic zoom, an
   iOS-only rule gives every text box 16px text, and that rule's selector covers every
   text box on the page. */
const fs = require("fs"), path = require("path");
const { JSDOM } = require("jsdom");
const ROOT = path.join(__dirname, "..");
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log("  ✓ " + n); } else { fail++; console.log("  ✗ FAIL: " + n); } };
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8"), css = fs.readFileSync(path.join(ROOT, "styles.css"), "utf8");
const vp = (html.match(/<meta name="viewport" content="([^"]+)"/) || [])[1] || "";
ok(/maximum-scale=1/.test(vp) && /width=device-width/.test(vp), "viewport stops automatic zoom (" + vp + ")");
const m = css.match(/@supports \(-webkit-touch-callout: none\)\{\s*([^{]+)\{font-size:16px !important;\}/);
ok(!!m, "an iOS-only rule sets 16px text on text boxes");
const doc = new JSDOM(html).window.document;
const boxes = [...doc.querySelectorAll("input, select, textarea")].filter(el => !/^(checkbox|radio|range|color|file|hidden)$/.test(el.getAttribute("type") || ""));
const sel = m ? m[1].trim() : "input";
const missed = boxes.filter(el => !el.matches(sel)).map(el => el.id || el.outerHTML.slice(0, 40));
ok(boxes.length > 20 && missed.length === 0, "the rule covers all " + boxes.length + " text boxes" + (missed.length ? " (missed: " + missed.join(", ") + ")" : ""));
const g = fs.readFileSync(path.join(ROOT, "js/gestures.js"), "utf8");
ok(/addEventListener\("focusout"/.test(g) && /scrollTo\(0, 0\)/.test(g), "the page snaps back after the keyboard closes");
console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
