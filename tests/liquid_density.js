/* Liquid density in the food form (2026.12.01-p).
   1. Olive oil in tbsp: density follows the name (0.91), so 14.8 mL is 13.5 g, and the Oil chip matches.
   2. A typed density out of range shows a hint under the box and blocks Save with a clear message.
   3. Typing the right number again saves the food. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();
let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 80));
(async () => {
  const errors = [];
  const dom = new JSDOM(html, { url: "https://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) { w.addEventListener("error", e => errors.push(String(e.message)));
      w.localStorage.setItem("fuel.flags.v1", JSON.stringify({ zeroReset: 1, calcNet: 1, snap1: 1, liq1: 1 })); } });
  const w = dom.window, d = w.document; await tick();
  const ev = x => w.eval(x), $ = id => d.getElementById(id);
  const alerts = []; w.alert = m => alerts.push(String(m)); w.confirm = () => true;
  const setVal = (id, v) => { $(id).value = v; $(id).dispatchEvent(new w.Event("input")); };
  $("newCustomBtn").click();
  setVal("cName", "Olive Oil Extra Virgin");
  setVal("cServ", "1 tbsp");
  setVal("cCal", "119");
  ok($("cDens").value === "0.91", "density follows the name: " + $("cDens").value);
  ok(/Oil 0\.91/.test(d.querySelector("#cDensChips .chip.sel") ? d.querySelector("#cDensChips .chip.sel").textContent : ""), "the Oil chip is picked, matching the box");
  ok(Math.abs(parseFloat($("cGrams").value) - 13.5) < 0.1, "14.8 mL × 0.91 = 13.5 g: " + $("cGrams").value);
  setVal("cDens", "15");
  ok($("cDensHint").style.display !== "none" && /not a density/.test($("cDensHint").textContent), "a density of 15 gets a hint under the box");
  ok(!d.querySelector("#cDensChips .chip.sel"), "no chip is picked for 15");
  $("cSave").click();
  ok(alerts.length === 1 && /Olive oil is 0\.91/.test(alerts[0]) && !ev(`findFood("Olive Oil Extra Virgin")`), "Save is blocked with the reason");
  setVal("cDens", "0.91");
  ok($("cDensHint").style.display === "none", "the hint clears when the number is right");
  $("cSave").click();
  const f = ev(`findFood("Olive Oil Extra Virgin")`);
  ok(f && f.dens === 0.91 && Math.abs(f.g - 13.5) < 0.1 && Math.abs(f.mlS - 14.8) < 0.1, "saved: 14.8 mL at 0.91 g/mL = 13.5 g");
  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
