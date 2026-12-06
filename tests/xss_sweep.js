/* Nothing you store can turn into page code (2026.12.03).
   Every text field Fuel keeps (food names, servings, stores, notes, exercise and bottle names,
   grocery items, your name, chat history, Apple Health workout names) and every photo field is
   filled with HTML that breaks out of text and attributes. A backup file or Health export someone
   hands you could carry exactly this. The app is booted on that data and every screen, info sheet
   and main sheet is opened; any element the payload creates (data-xss) fails the test, as does
   any script error. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();

let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; } else { fail++; console.log("  ✗ FAIL: " + n); } };

/* The browser backs this up (2026.12.03): the page's security policy runs only Fuel's own script
   files and lets nothing be sent anywhere. jsdom doesn't enforce it, so it's checked as text, along
   with what it relies on: no inline scripts or on…= handlers, no network calls in Fuel's code. */
{
  const fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, "..");
  const page = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const code = fs.readdirSync(path.join(ROOT, "js")).filter(f => f.endsWith(".js")).map(f => fs.readFileSync(path.join(ROOT, "js", f), "utf8")).join("\n");
  const csp = (page.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || "";
  ok(/(^|; )script-src 'self'(;|$)/.test(csp), "policy: scripts only from Fuel's own files");
  /* 2026.12.06-f: Social › News reads one public feed file; nothing else can be reached */
  ok(/connect-src 'self' https:\/\/raw\.githubusercontent\.com;/.test(csp) && /object-src 'none'/.test(csp) && /base-uri 'none'/.test(csp) && /form-action 'none'/.test(csp), "policy: the app can only reach itself and the news feed file");
  ok(/img-src 'self' data: blob:(;|$)/.test(csp), "policy: pictures only from Fuel and on-device photos");
  ok(/<meta name="referrer" content="no-referrer">/.test(page), "no referrer is sent with links you open");
  ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(page), "no inline script blocks in the page");
  const handlers = (page + code).match(/<[^>]*\son[a-z]+\s*=\s*["'][^>]*>/gi) || [];
  ok(!handlers.length, "no inline on…= handlers (the policy would block them): " + handlers.slice(0, 2).join(" "));
  /* 2026.12.06-f: the one exception is Social › News reading the public feed file (js/social.js only) */
  const netFree = fs.readdirSync(path.join(ROOT, "js")).filter(f => f.endsWith(".js") && f !== "social.js").map(f => fs.readFileSync(path.join(ROOT, "js", f), "utf8")).join("\n");
  ok(!/\b(fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|importScripts)\s*\(/.test(netFree.replace(/\/\*[\s\S]*?\*\//g, "")), "Fuel's code makes no network calls (outside Social › News)");
  const soc = fs.readFileSync(path.join(ROOT, "js", "social.js"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  ok(!/\b(XMLHttpRequest|sendBeacon|WebSocket|EventSource|importScripts)\s*\(/.test(soc) && (soc.match(/\bfetch\s*\(/g) || []).length === 1 && /const r = await fetch\(url, \{cache: "no-cache"\}\)/.test(soc), "News makes one plain GET (no data sent)");
  /* 2026.12.03-b: nothing loads from another site either. The Poppins font is Fuel's own file (fonts/)
     with its license beside it, so opening the app asks nothing of Google or anyone else. */
  const css = fs.readFileSync(path.join(ROOT, "styles.css"), "utf8");
  ok((csp.match(/https?:\/\/[^\s;]+/g) || []).join() === "https://raw.githubusercontent.com", "policy: no other site is allowed for anything (only the news file's address, for connect)");
  ok(/(^|; )font-src 'self'(;|$)/.test(csp) && /(^|; )style-src 'self' 'unsafe-inline'(;|$)/.test(csp), "policy: fonts and styles only from Fuel");
  const outside = page.match(/<(?:link|script|img|iframe|source|video|audio)\b[^>]*\b(?:href|src)="(?:https?:)?\/\/[^"]*"[^>]*>/gi) || [];
  ok(!outside.length, "the page loads nothing from another site: " + outside.slice(0, 2).join(" "));
  ok(!/@import|url\(\s*["']?(?:https?:)?\/\//i.test(css), "the stylesheet loads nothing from another site");
  const faces = css.match(/@font-face\s*\{[^}]*\}/g) || [];
  ok(faces.length === 4, "four Poppins faces (400–700), got " + faces.length);
  faces.forEach(f => {
    const u = (f.match(/url\("([^"]+)"\)/) || [])[1] || "", w = (f.match(/font-weight:\s*(\d+)/) || [])[1];
    const file = path.join(ROOT, u);
    const woff2 = u.startsWith("fonts/") && fs.existsSync(file) && fs.readFileSync(file).subarray(0, 4).toString("latin1") === "wOF2";
    ok(woff2 && u.endsWith("-" + w + ".woff2") && /font-family:\s*"Poppins"/.test(f) && /font-display:\s*swap/.test(f), "Poppins " + w + " is Fuel's own woff2 file: " + u);
  });
  const pre = page.match(/<link rel="preload"[^>]*>/g) || [];
  ok(pre.length >= 1 && pre.every(l => { const m = l.match(/^<link rel="preload" href="(fonts\/[^"]+\.woff2)" as="font" type="font\/woff2" crossorigin>$/); return m && fs.existsSync(path.join(ROOT, m[1])); }), "preloaded fonts are Fuel's own files: " + pre.join(" "));
  const ofl = path.join(ROOT, "fonts", "OFL.txt");
  ok(fs.existsSync(ofl) && /SIL OPEN FONT LICENSE Version 1\.1/.test(fs.readFileSync(ofl, "utf8")) && /Copyright 2020 The Poppins Project Authors/.test(fs.readFileSync(ofl, "utf8")), "the font's license ships with it");
}
const tick = (ms = 120) => new Promise(r => setTimeout(r, ms));

const P = `"><i data-xss="t"></i><img src="x" data-xss="i">'`; /* breaks out of text and of "…" and '…' attributes */
const IMG = `x" data-xss="src`;                                    /* a photo field that breaks out of src="…" */
const GOOD = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const PROF = { sex: "male", age: 30, heightIn: 70, weightLb: 170, bodyFat: 0, waistIn: 0, activityKey: "moderate", units: "imp" };
const dstr = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const back = n => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() - n); return dstr(d); };

const F1 = "Bacon" + P, F2 = "Egg" + P, CB = "Bagel combo" + P;
const entry = (n, cal, i) => ({ id: "e" + i + P, n, s: "1 slice" + P, qty: 1, cal, p: 10, c: 10, f: 5, t: 9 * 3600e3, img: IMG, loc: "Home" + P });
const days = { "2026-13": { meals: {}, waterOz: 1 }, ["x\"><i>"]: { meals: {}, waterOz: 1 } };
for (let i = 0; i <= 20; i++) {
  days[back(i)] = { meals: { breakfast: [entry(F1, 400, i)], lunch: [entry(F2, 300, 100 + i)], dinner: i ? [entry("Rice" + P, 700, 200 + i)] : [],
    snacks: [], supplements: [Object.assign(entry("Creatine" + P, 0, 300 + i), { kind: "supp" })] }, waterOz: 40,
    workouts: i % 2 ? [] : [{ id: "w" + i + P, n: "Bench press" + P, k: "s", sets: [{ r: 8, w: 135 }], t: "18:00", note: P }] };
}
days[back(0)].meals.lunch.push(Object.assign(entry(CB, 900, 999), { ing: [{ n: F1, a: "5 slices" + P, k: 230, v: 5 }, { n: F2, a: "1" + P, k: 70, v: 1 }] }));
const state = {
  days, zeroResetDone: 1, favorites: [F1], pmWeights: [], streaks: {},
  weights: Array.from({ length: 15 }, (_, i) => ({ d: back(i * 1.3 | 0), w: 170 + (i % 3) * 0.4 })).concat([{ d: back(30) + P, w: 171 }, { d: back(31), w: "x" }]),
  customFoods: [
    { n: F1, s: "1 slice" + P, g: 8, cal: 46, p: 3, c: 0, f: 3.5, kind: "food", img: IMG, loc: "Fridge" + P, store: "Store" + P, pr: 6, ps: 12, nutrs: [{ n: "Sodium", amt: 137, u: "mg" }] },
    { n: F2, s: "1 large" + P, g: 50, cal: 70, p: 6, c: 0.5, f: 5, kind: "food", img: GOOD },
    { n: "Rice" + P, s: "1 cup" + P, g: 158, cal: 205, p: 4, c: 45, f: 0.4, kind: "food" },
    { n: "Creatine" + P, s: "1 scoop" + P, g: 5, cal: 0, p: 0, c: 0, f: 0, kind: "supp", img: IMG },
    { n: CB, s: "1 bagel" + P, cal: 900, p: 40, c: 80, f: 40, kind: "food", mk: 1, img: IMG,
      ing: [{ n: F1, q: 5, u: "serv", snap: { s: "1 slice" + P, cal: 46, p: 3, c: 0, f: 3.5, kind: "food", g: 8 } }, { n: F2, q: 1, u: "serv", snap: { s: "1 large" + P, cal: 70, p: 6, c: 0.5, f: 5, kind: "food", g: 50 } }] }
  ],
  groceries: [{ n: F1, qty: 2, done: false }, { n: "Paper towels" + P, qty: 1, done: true }],
  bottles: [{ id: "b1" + P, name: "Bottle" + P, oz: 24, img: IMG }],
  exercises: [{ id: "x1" + P, n: "Bench press" + P, eq: "barbell", mus: ["chest"], img: IMG, note: P }],
  goals: { maintenance: 2500, surplus: 250, protein: 150, carbs: 300, fat: 80, mode: "lean", profile: { ...PROF }, nutrTargets: {}, adaptiveHist: [] },
  profile: { name: "Sweep" + P, img: IMG, photos: [{ d: back(3), img: IMG }] }
};
function health() {
  const hd = {};
  for (let i = 1; i <= 30; i++) hd[back(i)] = { st: 8000, ae: 500, be: 1700, aw: 1, rhr: 58, hrv: 45, slp: 7.2, wo: 1, wom: 50, ex: 40 };
  hd[back(0)] = { st: 5000, ae: 600, be: 900, aw: 1 };
  return { v: 2, exportDate: back(0) + " 13:05:00 -0700", days: hd, events: [],
    workouts: [{ d: back(0) + " 10:00", t: "Strength" + P, m: 55, k: 380, h: 128 }, { d: back(2) + " 10:00", t: "Run" + P, m: 30, k: 300, h: 150 }] };
}

(async () => {
  const errors = [];
  const dom = new JSDOM(html, { url: "https://x.test/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) {
      w.fetch = () => new Promise(() => {});
      w.addEventListener("error", e => errors.push("error: " + (e.message || e.error)));
      w.console.error = (...a) => { errors.push("console.error: " + a.map(String).join(" ")); };
      w.localStorage.setItem("fuel.v1", JSON.stringify(state));
      w.localStorage.setItem("fuel.health.v1", JSON.stringify(health()));
      w.localStorage.setItem("fuel.ai.v1", JSON.stringify({ v: 1, msgs: [{ r: "u", t: "I ate " + P }, { r: "a", t: "Logged " + F1 }], alias: {}, facts: {} }));
    } });
  const w = dom.window, d = w.document, ev = x => w.eval(x);
  w.alert = () => {}; w.confirm = () => false;
  await tick(250);
  const seen = new Set();
  const step = (label, code) => {
    const n = errors.length;
    try { ev(code); } catch (e) { errors.push(label + ": " + e.message); }
    const hit = d.querySelector("[data-xss]");
    let where = "";
    if (hit) {
      const host = hit.closest("[id]");
      where = (host ? "#" + host.id : hit.parentNode && hit.parentNode.className) + " (" + hit.getAttribute("data-xss") + ")";
      hit.remove(); while (d.querySelector("[data-xss]")) d.querySelector("[data-xss]").remove();
    }
    ok(!hit || seen.has(where), label + " — stored text became page markup at " + where);
    if (hit) seen.add(where);
    ok(errors.length === n, label + " — " + errors.slice(n).join(" | ").slice(0, 200));
  };

  step("boot", "1");
  /* restoring the backup dropped the bad photo fields and kept the real one */
  ok(ev(`!findFood(${JSON.stringify(F1)}).img && !S.profile.img && !(S.bottles[0]||{}).img && !S.exercises[0].img && !(S.profile.photos||[]).length`), "bad photo fields are dropped on load");
  ok(ev(`findFood(${JSON.stringify(F2)}).img === ${JSON.stringify(GOOD)}`), "a real photo survives the load check");
  ok(ev(`S.weights.length === 15 && !S.days["2026-13"] && !S.days["x\\"><i>"]`), "weigh-ins and days with bad dates are dropped on load");
  const sweep = tag => {
    ["diary", "analysis", "foods", "goals", "progress", "profile", "settings", "health", "groceries", "medals", "snaps", "worksched", "quit", "body"]
      .forEach(v => step(tag + "view " + v, `typeof showView==="function" && (document.getElementById("view-${v}") ? showView(${JSON.stringify(v)}) : 0)`));
    step(tag + "health metric", `openHMetric("kcal")`);
    step(tag + "diary", `showView("diary")`);
    for (let i = 0; i <= 3; i++) step(tag + "diary day -" + i, `dayOffset = -${i}; renderDiary();`);
    step(tag + "today", `dayOffset = 0; renderDiary();`);
    ["calorie", "macros", "water", "waterinfo", "fatigue", "bloat", "adh", "training", "supps", "health", "insights", "goaldetail", "nutrients", "badges", "medals", "snapshots", "scores:adh"]
      .forEach(k => step(tag + "info " + k, `openInfo(${JSON.stringify(k)})`));
    ["breakfast", "lunch", "dinner", "snacks", "supplements"].forEach(m => step(tag + "log sheet " + m, `openSheet(${JSON.stringify(m)})`));
    step(tag + "food detail", `openDetail(findFood(${JSON.stringify(F1)}))`);
    step(tag + "edit food", `editCustomFood(${JSON.stringify(F1)})`);
    step(tag + "edit combo", `editCustomFood(${JSON.stringify(CB)})`);
    step(tag + "combo entry sheet", `comboOpenEntry(S.days[todayStr()].meals.lunch.slice(-1)[0])`);
    step(tag + "zone sheet", `renderZoneSheet()`);
    step(tag + "close day", `openCloseSheet()`);
    step(tag + "groceries tabs", `showView("groceries"); document.querySelectorAll("#view-groceries [data-gtab]").forEach(b=>b.click());`);
    step(tag + "photo box", `showView("progress"); typeof openPhotoBox==="function" && (renderPhotoStrip(), openPhotoBox(0))`);
    step(tag + "drinks info", `openDrinksInfo()`);
    step(tag + "workout list", `woOpen({ds: todayStr()})`);
    step(tag + "workout edit", `woOpen({ds: todayStr(), editId: S.days[todayStr()].workouts[0].id})`);
    step(tag + "workout repeat", `woOpen({ds: todayStr(), view: "repeat"})`);
    step(tag + "workout info", `woClose(); woOpenInfo(todayStr())`);
    step(tag + "helper log card", `document.getElementById("view-diary").insertAdjacentHTML("beforeend", "<div id='aiCardT'>"+aiLogCardHTML({items:[{f:findFood(${JSON.stringify(F1)}),serv:1},{f:findFood(${JSON.stringify(F2)}),serv:2}], meal:"lunch", photo:${JSON.stringify(IMG)}, ds:todayStr()})+"</div>")`);
    step(tag + "helper", `showView("diary"); typeof aiOpenUI==="function" && aiOpenUI(); typeof aiRenderHistory==="function" && aiRenderHistory();`);
    step(tag + "helper answers", `typeof aiAsk==="function" ? aiAsk("what did I eat today") : (typeof aiHandle==="function" ? aiHandle("what did I eat today") : 0)`);
  };
  sweep("");
  /* the draw-time check: a bad photo that reached memory some other way still draws nothing */
  ev(`S.customFoods.forEach(f=>{ f.img = ${JSON.stringify(IMG)}; }); S.bottles.forEach(b=>{ b.img = ${JSON.stringify(IMG)}; });
      S.exercises.forEach(x=>{ x.img = ${JSON.stringify(IMG)}; }); S.profile.img = ${JSON.stringify(IMG)};
      S.profile.photos = [{d: todayStr(), img: ${JSON.stringify(IMG)}}]; S.foodPhotos = {[${JSON.stringify(F2)}]: ${JSON.stringify(IMG)}};
      Object.values(S.days).forEach(d=>Object.values(d.meals).forEach(a=>a.forEach(e=>{ e.img = ${JSON.stringify(IMG)}; })));
      renderAll();`);
  sweep("in memory · ");
  ok(errors.length === 0, "no script errors anywhere" + (errors.length ? ": " + errors.slice(0, 4).join(" | ") : ""));
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
