/* Fuel 2026.12.02-n: no "Couldn't save — storage error" on a fresh install.
   The one-time setup saves at the bottom of core.js run before app.js loads. save() used to
   stamp day goals with goalTotal() from app.js first, which threw on fresh storage (a new
   home-screen app, cleared Safari data, or data imported into a new install). Every launch
   showed the error and the setup flag was never written, so it failed again next time.
   1. Fresh storage: boots with no warning; the setup flags are written.
   2. Imported data with no setup flags: no warning, the data is saved, flags are written.
   3. A later save still stamps the day's goal once app.js is loaded.
   4. A real storage failure (not quota) still warns, and names the error. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();
let pass = 0, fail = 0;
function ok(cond, name){ if(cond){ pass++; } else { fail++; console.log("FAIL:", name); } }
const sleep = ms => new Promise(r => setTimeout(r, ms));

function boot(store){
  /* jsdom ignores a replaced window.localStorage, so seed its real one and wrap setItem */
  const shim = `<script>(function(){var s=${JSON.stringify(store)};localStorage.clear();for(var k in s)localStorage.setItem(k,s[k]);var o=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(window.__failSet)throw Object.assign(new Error("denied"),{name:"SecurityError"});return o.call(this,k,v);};window.__warns=[];new MutationObserver(function(rs){rs.forEach(function(r){if(r.type==="childList"&&r.target.id==="saveWarn")r.addedNodes.forEach(function(n){if(n.data)window.__warns.push(n.data);});});}).observe(document,{subtree:true,childList:true,attributes:true,characterData:true});})();</script>`;
  const dom = new JSDOM(html.replace(/<script/, shim + "<script"), { runScripts: "dangerously", url: "https://x.test/", pretendToBeVisual: true });
  const w = dom.window, errors = [];
  w.addEventListener("error", e => errors.push(e.message || String(e.error)));
  w.console.error = () => {};
  return { w, errors };
}
const warnText = w => { const b = w.document.getElementById("saveWarn"); return b && !b.hidden ? b.textContent : ""; };
const flags = w => JSON.parse(w.localStorage.getItem("fuel.flags.v1") || "{}");
/* every warning shown during boot (a later save in boot.js can hide it again before we look) */
const warnsSeen = w => w.__warns || [];

(async () => {
  try {
    /* 1. fresh storage */
    {
      const { w, errors } = boot({});
      await sleep(400);
      ok(errors.length === 0, "fresh boot: no JS errors" + (errors.length ? " :: " + errors.slice(0, 3).join(" | ") : ""));
      ok(warnText(w) === "", "fresh boot: no save warning, got: " + warnText(w));
      ok(!warnsSeen(w).some(s => /storage error/.test(s)), "fresh boot: the storage error never shows during boot, saw: " + warnsSeen(w).join(" | "));
      ok(flags(w).mealSplit1 === 1, "fresh boot: the meal-time setup flag is written (was never set, so it failed every launch)");
      ok(!!w.localStorage.getItem("fuel.v1"), "fresh boot: state saved");
    }

    /* 2. imported data, no setup flags (iOS keeps a home-screen app's storage apart from Safari's) */
    {
      const t = new Date(), ds = t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
      const y = new Date(t.getTime() - 864e5), ys = y.getFullYear() + "-" + String(y.getMonth() + 1).padStart(2, "0") + "-" + String(y.getDate()).padStart(2, "0");
      const state = {
        zeroResetDone: 1,
        goals: { maintenance: 2600, surplus: 250, protein: 170, carbs: 330, fat: 80, water: 72, waterV: 1, mode: "custom", nutrTargets: {}, profile: { units: "imp", sex: "m", age: 25, heightIn: 70, weightLb: 180, activityKey: "moderate" } },
        days: {
          [ys]: { meals: { breakfast: [{ id: "a1", n: "Oats", cal: 300, p: 10, c: 54, f: 6, q: 1, t: y.getTime() }], lunch: [], dinner: [], snacks: [] } },
          [ds]: { meals: { breakfast: [{ id: "a2", n: "Eggs", cal: 140, p: 12, c: 1, f: 10, q: 1, t: t.getTime() }], lunch: [], dinner: [], snacks: [] } }
        },
        customFoods: [], favorites: [], weights: [{ d: ds, w: 180 }], pmWeights: []
      };
      const { w, errors } = boot({ "fuel.v1": JSON.stringify(state) });
      await sleep(400);
      ok(errors.length === 0, "imported data: no JS errors" + (errors.length ? " :: " + errors.slice(0, 3).join(" | ") : ""));
      ok(warnText(w) === "", "imported data: no save warning on screen, got: " + warnText(w));
      ok(!warnsSeen(w).some(s => /storage error/.test(s)), "imported data: the storage error never shows during boot, saw: " + warnsSeen(w).join(" | "));
      ok(flags(w).mealSplit1 === 1, "imported data: setup flag written, so the setup doesn't rerun every launch");
      const saved = JSON.parse(w.localStorage.getItem("fuel.v1"));
      ok(saved.days[ds] && saved.days[ds].meals.breakfast.length === 1, "imported data: today's food is still there after boot");

      /* 3. once app.js is loaded, a save stamps the day's goal again */
      w.eval("save()");
      const after = JSON.parse(w.localStorage.getItem("fuel.v1"));
      /* 2026.12.03: the fixture's weigh-in was stored as {lb:180}, a shape Fuel never writes; it used to
         block the formula, so the custom 2600 survived. It's {w:180} now, so the stats set the goal. */
      const want = w.eval("goalTotal()");
      ok(want > 2600 && after.days[ds].goal === want, "a later save stamps today's goal (" + want + "), got " + after.days[ds].goal);
      ok(after.days[ys].goal === 2850, "a past day without a goal gets one stamped, got " + after.days[ys].goal);

      /* 4. a real storage failure still warns and names the error */
      w.__failSet = true;
      const r = w.eval("save()");
      ok(r === false, "a failing setItem returns false");
      ok(/Couldn't save — storage error \(SecurityError\)/.test(warnText(w)), "the warning names the error: " + warnText(w));
      w.__failSet = false;
      w.eval("save()");
      ok(warnText(w) === "", "the next good save clears the warning");
    }
  } catch (e) {
    fail++; console.log("FAIL: exception", e && e.stack || e);
  }
  console.log(`save_boot.js: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
