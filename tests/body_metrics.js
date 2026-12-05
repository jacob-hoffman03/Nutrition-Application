/* Body metrics and profile data (2026.12.01-h).
   1. BMI: exact units, the 7-day average weight the calorie goal uses, category read from the
      rounded number shown, WHO adult classes, NICE lower cut-offs, CDC teen percentiles (checked
      against the P5/P85/P95 columns printed in the CDC file), and the 65+ note.
   2. Waist-to-height (NICE), relative fat mass (Woolcott & Bergman 2018), FFMI (Kouri 1995).
   3. Protein above BMI 30 uses the weight at BMI 30, unless the waist is under half the height.
   4. Profile inputs are read back only when changed: no phantom weigh-ins for metric users,
      no height drift, no "5 ft 12 in"; kg weigh-ins read back exactly. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 80));
const near = (a, b, eps) => Math.abs(a - b) <= (eps == null ? 0.01 : eps);

(async () => {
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
  const ev = x => w.eval(x), $ = id => d.getElementById(id);
  const setP = o => ev(`S.goals.profile = Object.assign(S.goals.profile, ${JSON.stringify(o)}, {ageAsOf: todayStr()}); save();`);
  const bs = (p, wt) => ev(`bodyStatsFrom(Object.assign({ageAsOf: todayStr()}, ${JSON.stringify(p)}), ${JSON.stringify(wt)})`);

  console.log("1. BMI math");
  ok(near(ev(`bmiValue(180, 70)`), 25.827, 0.001), "180 lb at 5′10″ = 25.83 (exact kg/m²): " + ev(`bmiValue(180, 70)`).toFixed(3));
  ok(Math.abs(ev(`bmiValue(180, 70)`) - 180 / (70 * 70) * 703) > 0.001, "differs from the ×703 shortcut, which ran slightly low");
  const b1 = bs({sex:"m", age:30, heightIn:70}, {lb:180, n:7});
  ok(b1.bmiR === 25.8 && b1.cat === "over" && b1.label === "Overweight", "25.8 is Overweight (WHO)");
  const edgeLb = ev(`lbAtBmi(24.96, 70)`);
  const b2 = bs({sex:"m", age:30, heightIn:70}, {lb:edgeLb, n:7});
  ok(b2.bmiR === 25 && b2.cat === "over", "24.96 shows as 25.0, so it reads Overweight, never “25.0 Healthy”");
  ok(bs({sex:"m", age:30, heightIn:70}, {lb:ev(`lbAtBmi(36, 70)`), n:7}).label === "Obesity class 2", "36 is Obesity class 2");
  const lower = bs({sex:"f", age:30, heightIn:64, bmiScale:"lower"}, {lb:ev(`lbAtBmi(24, 64)`), n:7});
  const std = bs({sex:"f", age:30, heightIn:64}, {lb:ev(`lbAtBmi(24, 64)`), n:7});
  ok(std.cat === "healthy" && lower.cat === "over", "BMI 24: Healthy on standard cut-offs, Overweight on NICE's lower ones");
  ok(near(lower.rangeLb[1], ev(`lbAtBmi(22.9, 64)`), 0.001) && near(std.rangeLb[1], ev(`lbAtBmi(24.9, 64)`), 0.001), "healthy range ends at 22.9 (lower) vs 24.9 (standard)");
  ok(bs({sex:"m", age:70, heightIn:70}, {lb:170, n:3}).mode === "older", "70 years old gets the 65+ reading");

  console.log("2. under 20: CDC percentiles");
  const lms = ev(`lmsAt("m", 180.5)`);
  ok(near(ev(`bmiAtZ(Z_P5, lmsAt("m", 180.5))`), 16.55481067, 0.001), "boy 15.0 y: 5th percentile 16.555 (CDC file 16.55481067)");
  ok(near(ev(`bmiAtZ(Z_P85, lmsAt("m", 180.5))`), 23.45117065, 0.001), "85th percentile 23.451 (CDC 23.45117065)");
  ok(near(ev(`bmiAtZ(Z_P95, lmsAt("m", 180.5))`), 26.83688026, 0.001), "95th percentile 26.837 (CDC 26.83688026)");
  ok(near(ev(`normCdf(bmiZ(19.85766121, lmsAt("m", 180.5)))`) * 100, 50, 0.01), "the CDC median (19.858) sits at the 50th percentile");
  ok(lms && lms.L < 0, "LMS values loaded");
  const teen = bs({sex:"m", age:15, heightIn:68}, {lb:ev(`lbAtBmi(25, 68)`), n:7});
  ok(teen.mode === "teen" && teen.cat === "over" && teen.pct > 85 && teen.pct < 95, "a 15-year-old boy at BMI 25 is Overweight (" + Math.round(teen.pct) + "th percentile), where adult cut-offs would say Overweight too only by chance");
  const teenF = bs({sex:"f", age:13, heightIn:62}, {lb:ev(`lbAtBmi(17, 62)`), n:7});
  ok(teenF.cat === "healthy", "a 13-year-old girl at BMI 17 is Healthy (adult cut-offs would wrongly say Underweight): " + Math.round(teenF.pct) + "th percentile");
  ok(bs({age:15, heightIn:68}, {lb:150, n:7}).needSex, "a teen without sex set is asked for it instead of guessing");

  console.log("3. waist, body fat, FFMI");
  const wh = bs({sex:"m", age:30, heightIn:70, waistIn:33}, {lb:180, n:7});
  ok(near(wh.whtr, 33/70, 1e-9) && wh.whtrZone === "healthy", "waist 33 in at 70 in = 0.47, healthy (NICE 0.4–0.49)");
  ok(bs({sex:"m", age:30, heightIn:70, waistIn:36}, {lb:180, n:7}).whtrZone === "increased", "0.51 is increased risk");
  ok(bs({sex:"m", age:30, heightIn:70, waistIn:43}, {lb:180, n:7}).whtrZone === "high", "0.61 is further increased risk");
  ok(near(wh.bf, Math.round((64 - 20 * 70 / 33) * 10) / 10, 1e-9) && wh.bfSrc === "rfm", "relative fat mass for a man: 64 − 20 × 70/33 = " + wh.bf + "%");
  const whf = bs({sex:"f", age:30, heightIn:64, waistIn:30}, {lb:140, n:7});
  ok(near(whf.bf, Math.round((64 - 20 * 64 / 30 + 12) * 10) / 10, 1e-9), "for a woman, +12: " + whf.bf + "%");
  const meas = bs({sex:"m", age:30, heightIn:70, waistIn:33, bodyFat:15}, {lb:180, n:7});
  ok(meas.bf === 15 && meas.bfSrc === "measured", "a measured body fat beats the estimate");
  const ffm = 180 * 0.45359237 * 0.85, hM = 70 * 0.0254, ffmi = ffm / (hM * hM);
  ok(near(meas.ffmi, ffmi, 1e-6) && near(meas.ffmiN, ffmi + 6.3 * (1.8 - hM), 1e-6), "FFMI " + meas.ffmi.toFixed(2) + ", normalized " + meas.ffmiN.toFixed(2) + " (Kouri: + 6.3 × (1.8 − height))");

  console.log("4. protein above BMI 30");
  setP({units:"imp", sex:"m", age:30, heightIn:70, waistIn:0, bodyFat:0, activityKey:"moderate"});
  ev(`S.weights = [{d:todayStr(), w:260}]; syncWeightFromLog(260, todayStr()); save();`);
  const cap = ev(`lbAtBmi(30, 70)`);
  ok(ev(`proteinRefWeight().capped`) && near(ev(`proteinRefWeight().lb`), cap, 1e-6), "260 lb at 5′10″ (BMI 37) uses the BMI-30 weight, " + cap.toFixed(1) + " lb");
  ok(ev(`S.goals.protein`) === Math.round(cap * 0.45359237 * 2.2), "protein = 2.2 g/kg of that: " + ev(`S.goals.protein`) + " g");
  setP({waistIn:32});
  ev(`commitGoals("test")`);
  ok(!ev(`proteinRefWeight().capped`) && ev(`S.goals.protein`) === Math.round(260 * 0.45359237 * 2.2), "with a waist under half the height (muscle), no cap: " + ev(`S.goals.protein`) + " g");

  console.log("5. profile inputs keep your data");
  ev(`S.goals.profile.units = "met"; S.goals.profile.heightIn = 70.5; S.goals.profile.waistIn = 0;
      S.weights = [{d:addDays(todayStr(), -3), w:168.3}]; syncWeightFromLog(168.3, addDays(todayStr(), -3)); save();`);
  ev(`showView("goals"); renderGoals(); commitGoalsInputs(); save();`);
  ok(ev(`S.weights.length`) === 1 && ev(`S.goals.profile.weightLb`) === 168.3, "opening Goals as a metric user adds no weigh-in and keeps 168.3 lb");
  ok(ev(`S.goals.profile.heightIn`) === 70.5, "height stays 70.5 in (was drifting to 70.47)");
  ok($("pfHtCm").value === "179.1", "shown as 179.1 cm: " + $("pfHtCm").value);
  ev(`S.goals.profile.units = "imp"; renderGoals();`);
  ok($("pfHtFt").value === "5" && $("pfHtIn").value === "10.5", "imperial shows 5 ft 10.5 in: " + $("pfHtFt").value + " ft " + $("pfHtIn").value + " in");
  ev(`commitGoalsInputs()`);
  ok(ev(`S.goals.profile.heightIn`) === 70.5, "and saving keeps 70.5 (was rounded to 71)");
  ev(`S.goals.profile.heightIn = 71.96; renderGoals();`);
  ok($("pfHtFt").value === "6" && $("pfHtIn").value === "0", "71.96 in shows as 6 ft 0 in, never 5 ft 12 in");
  $("pfHtFt").value = "5"; $("pfHtIn").value = "9.5"; ev(`commitGoalsInputs()`);
  ok(ev(`S.goals.profile.heightIn`) === 69.5, "typing 5 ft 9.5 in saves 69.5");
  ev(`S.goals.profile.units = "met"; renderGoals();`);
  $("pfWeight").value = "80"; ev(`commitGoalsInputs(); save(); renderGoals();`);
  const last = ev(`sortedWeights().slice(-1)[0]`);
  ok(last.d === ev(`todayStr()`) && near(last.w, 80 / 0.45359237, 0.01) && ev(`wDisp(sortedWeights().slice(-1)[0].w)`) === 80, "typing 80 kg logs today's weigh-in, which reads back as exactly 80 kg");
  $("weightInput").value = "76.3"; $("weightDate").value = ev(`addDays(todayStr(), -1)`); ev(`wtSlot = "am";`); $("weightAdd").click();
  ok(ev(`wDisp(S.weights.find(x=>x.d===addDays(todayStr(), -1)).w)`) === 76.3, "a 76.3 kg weigh-in reads back as 76.3 kg");

  console.log("6. the BMI card");
  ev(`showView("progress");`); /* leave Goals first, the way the app does before units change */
  ev(`S.goals.profile.units = "imp"; S.goals.profile.heightIn = 70; S.goals.profile.waistIn = 33; S.goals.profile.bmiScale = "";
      S.weights = [-6,-5,-4,-3,-2,-1,0].map((o,i)=>({d:addDays(todayStr(), o), w:[184,186,185,187,186,188,180][i]})); syncWeightFromLog(180, todayStr()); save();
      showView("progress"); renderProgress();`);
  const avg7 = (184 + 186 + 185 + 187 + 186 + 188 + 180) / 7;
  ok($("bmiVal").textContent === ev(`bmiValue(${avg7}, 70)`).toFixed(1), "the card uses the 7-day average (" + avg7.toFixed(1) + " lb), not today's 180: BMI " + $("bmiVal").textContent);
  ok(/Overweight · BMI 25–29\.9/.test($("bmiVerdict").textContent), "verdict: " + $("bmiVerdict").textContent);
  const lbl = [...d.querySelectorAll("#bmiLbls span")].map(x => x.textContent + "@" + parseFloat(x.style.left));
  ok(lbl.indexOf("18.5@14") >= 0 && lbl.indexOf("25@40") >= 0 && lbl.indexOf("30@60") >= 0 && lbl.indexOf("35@80") >= 0, "scale labels sit on their boundaries (15–40 scale): " + lbl.join(" "));
  ok(/Waist ÷ height/.test($("bodyComp").textContent) && /relative fat mass/.test($("bodyComp").textContent) && /FFMI/.test($("bodyComp").textContent), "body composition rows show");
  ok(/muscle, not belly fat/.test($("wtContext").textContent), "BMI over 25 with a waist under half the height reads as muscle: " + $("wtContext").textContent.slice(0, 80));
  ok(/7-day average of 7 weigh-ins/.test($("bmiNote").textContent), "it says which weight it used");
  ev(`showView("profile"); renderProfile && renderProfile();`);
  const tiles = [...d.querySelectorAll("#pfMetrics .pf-met")].map(x => x.textContent);
  ok(tiles.some(t => t === $("bmiVal").textContent + "BMI"), "the Profile tile shows the same BMI: " + tiles.find(t => /BMI/.test(t)));
  ev(`S.goals.profile.bmiScale = "lower"; save(); renderProgress();`);
  ok(/lower NICE cut-offs/.test($("bmiVerdict").textContent) && [...d.querySelectorAll("#bmiLbls span")].map(x => x.textContent).join(",") === "18.5,23,27.5,32.5,37.5", "lower cut-offs move the scale and the verdict: " + $("bmiVerdict").textContent);

  console.log("7. water in your units");
  ev(`S.goals.profile.units = "met"; save(); showView("diary"); renderDiary();`);
  ok(ev(`waterFmt(8)`) === "240 mL" && ev(`waterFmt(16.907)`) === "500 mL", "metric: 8 fl oz shows as 240 mL, 16.9 fl oz as 500 mL");
  /* 2026.12.04-g: bottles are saved Water drinks; a metric user's bottle is saved in mL */
  ev(`S.bottles = [{id:"b9", name:"Nalgene", oz:16.907}]; normalizeData(S); save();`);
  ok(ev(`(findFood("Nalgene")||{}).s`) === "500 mL" && ev(`drinkType(findFood("Nalgene"))`) === "water" && !ev(`S.bottles.length`), "an old bottle becomes a saved Water drink of 500 mL");
  ev(`const dd = S.days[todayStr()] || (S.days[todayStr()] = emptyDay()); dd.waterOz = 0; dd.waterHist = []; dd.meals.drinks = [buildEntry(findFood("Nalgene"), 1)]; save(); renderDiary();`);
  ok(near(ev(`fluidOz(todayStr())`), 500 / 29.5735, 0.06) && /^500 /.test($("waterLabel").textContent) && /mL/.test($("waterLabel").textContent), "logging it counts 16.9 fl oz and the diary reads " + $("waterLabel").textContent);
  ev(`showView("progress"); renderProgress();`);
  ok(/mL/.test($("stWater").textContent), "Progress water reads in mL: " + $("stWater").textContent);
  ok(/500 mL/.test(ev(`aiWaterQ("", null, todayStr()).t`)), "the helper answers in mL: " + ev(`aiWaterQ("", null, todayStr()).t`).replace(/<[^>]+>/g, ""));
  ev(`S.goals.profile.units = "imp"; save(); renderDiary();`);
  ok(/oz/.test($("waterLabel").textContent) && ev(`waterFmt(8)`) === "8 oz", "imperial stays in fl oz");

  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
