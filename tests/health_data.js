/* Health data (2026.11.30-a): the Apple Health export reader, run in plain
   Node (no jsdom). Builds a synthetic export.xml — iPhone-only months, then an
   Apple Watch from Oct 1 — and checks the per-day summary, step de-duplication
   across iPhone + Watch, ring totals, sleep, alerts, the auto start date, the
   heart check, and reading the same export out of a real zip (deflated and
   stored). Needs Node 22+ (zlib.crc32, DecompressionStream "deflate-raw"). */
const fs = require("fs"), path = require("path"), vm = require("vm"), zlib = require("zlib");

let pass = 0, fail = 0;
const ok = (c, name) => { if (c) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };

/* ---- load js/health.js with the few app helpers it leans on ---- */
const dstr = d => d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0");
const store = {};
const ctx = vm.createContext({
  console, Date, Math, JSON, Object, Array, Number, String, isFinite, parseFloat, Promise, setTimeout,
  TextDecoder, TransformStream, DecompressionStream, Blob, Uint8Array, DataView,
  addDays: (ds, n) => { const d = new Date(ds + "T12:00:00"); d.setDate(d.getDate() + n); return dstr(d); },
  todayStr: () => "2026-11-30",
  esc: s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c])),
  isQuotaErr: () => false,
  localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } }
});
const src = fs.readFileSync(path.join(__dirname, "..", "js", "health.js"), "utf8");
vm.runInContext(src + "\nthis.__hl = {hlParser, hlReadExport, hlDerive, hlFindings, hlStatus, hlHeadline, hlConv, hlMs, hlSave, hlLoad, hlKeys, hlChart, hlTrend, hlTile, hlFindRow, hlAgeFromDob, hlProfileDiff, hlWeighIns, hlActFit, hlContext, hlSleepNote, HL_KEY};", ctx);
const H = ctx.__hl;

/* ---- synthetic export ---- */
const pad = n => String(n).padStart(2, "0");
const T = (day, h, m) => day + " " + pad(h) + ":" + pad(m || 0) + ":00 -0700";
const days = [];
for (let d = new Date("2026-08-01T12:00:00"); dstr(d) <= "2026-11-29"; d.setDate(d.getDate() + 1)) days.push(dstr(d));
const watchOn = k => k >= "2026-10-01";
const recent = k => k >= "2026-11-22"; // last 7 full days before the export day
const rec = (type, src, unit, s, e, v, extra) => '  <Record type="' + type + '" sourceName="' + src + '" sourceVersion="1" unit="' + unit + '" creationDate="' + e + '" startDate="' + s + '" endDate="' + e + '" value="' + v + '"' + (extra ? ">\n" + extra + "\n  </Record>" : "/>");
let xml = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE HealthData [\n<!ELEMENT HealthData (ExportDate,Me,(Record|Workout)*)>\n<!ATTLIST Record type CDATA #REQUIRED>\n]>\n<HealthData locale="en_US">\n <ExportDate value="2026-11-29 09:00:00 -0700"/>\n <Me HKCharacteristicTypeIdentifierDateOfBirth="1990-12-15" HKCharacteristicTypeIdentifierBiologicalSex="HKBiologicalSexMale"/>\n';
for (const k of days) {
  for (let h = 8; h < 20; h++) {
    xml += rec("HKQuantityTypeIdentifierStepCount", "Jay’s iPhone", "count", T(k, h, 5), T(k, h, 40), 500) + "\n";
    if (watchOn(k)) xml += rec("HKQuantityTypeIdentifierStepCount", "Jay’s Apple Watch", "count", T(k, h, 2), T(k, h, 50), 520) + "\n";
  }
  if (!watchOn(k)) continue;
  /* RENPHO-style scale: a morning reading in kg (and a heavier evening one that must not win), body fat as a fraction */
  if (k >= "2026-11-01" && k !== "2026-11-12") {
    xml += rec("HKQuantityTypeIdentifierBodyMass", "RENPHO", "kg", T(k, 19), T(k, 19), 74) + "\n";
    xml += rec("HKQuantityTypeIdentifierBodyMass", "RENPHO", "kg", T(k, 7, 10), T(k, 7, 10), 72.5) + "\n";
    xml += rec("HKQuantityTypeIdentifierBodyFatPercentage", "RENPHO", "%", T(k, 7, 10), T(k, 7, 10), 0.182) + "\n";
  }
  if (k === "2026-11-12") xml += rec("HKQuantityTypeIdentifierBodyMass", "RENPHO", "kg", T(k, 18), T(k, 18), 73.5) + "\n"; // evening only: not a morning weigh-in
  if (k === "2026-10-05") xml += rec("HKQuantityTypeIdentifierHeight", "Health", "cm", T(k, 9), T(k, 9), 178) + "\n";
  for (let h = 0; h < 24; h++) xml += rec("HKQuantityTypeIdentifierBasalEnergyBurned", "Jay’s Apple Watch", "Cal", T(k, h), T(k, h, 59), 80) + "\n";
  for (let i = 0; i < 60; i++) xml += rec("HKQuantityTypeIdentifierHeartRate", "Jay’s Apple Watch", "count/min", T(k, Math.floor(i / 3), (i % 3) * 20), T(k, Math.floor(i / 3), (i % 3) * 20), i === 0 ? 48 : i === 59 ? 150 : 70) + "\n";
  xml += rec("HKQuantityTypeIdentifierRestingHeartRate", "Jay’s Apple Watch", "count/min", T(k, 0), T(k, 23, 59), recent(k) ? 67 : 60) + "\n";
  xml += rec("HKQuantityTypeIdentifierHeartRateVariabilitySDNN", "Jay’s Apple Watch", "ms", T(k, 3), T(k, 3, 1), recent(k) ? 38 : 50,
    '   <HeartRateVariabilityMetadataList>\n    <InstantaneousBeatsPerMinute bpm="61" time="3:00:01.00 AM"/>\n   </HeartRateVariabilityMetadataList>') + "\n";
  xml += rec("HKQuantityTypeIdentifierOxygenSaturation", "Jay’s Apple Watch", "%", T(k, 4), T(k, 4), 0.97) + "\n";
  /* sleep for the night ending on k: Watch core 6h + deep 1h (+ in-bed 8h that must not count); iPhone says 6.5h */
  const prev = ctx.addDays(k, -1);
  xml += rec("HKCategoryTypeIdentifierSleepAnalysis", "Jay’s Apple Watch", "", T(prev, 23), T(k, 5), "HKCategoryValueSleepAnalysisAsleepCore") + "\n";
  xml += rec("HKCategoryTypeIdentifierSleepAnalysis", "Jay’s Apple Watch", "", T(k, 5), T(k, 6), "HKCategoryValueSleepAnalysisAsleepDeep") + "\n";
  xml += rec("HKCategoryTypeIdentifierSleepAnalysis", "Jay’s iPhone", "", T(prev, 22, 30), T(k, 6, 30), "HKCategoryValueSleepAnalysisInBed") + "\n";
  xml += rec("HKCategoryTypeIdentifierSleepAnalysis", "Jay’s iPhone", "", T(prev, 23, 30), T(k, 6), "HKCategoryValueSleepAnalysisAsleepUnspecified") + "\n";
  if (k.endsWith("5")) xml += ' <Workout workoutActivityType="HKWorkoutActivityTypeTraditionalStrengthTraining" duration="45" durationUnit="min" sourceName="Jay’s Apple Watch" startDate="' + T(k, 17) + '" endDate="' + T(k, 17, 45) + '">\n  <WorkoutStatistics type="HKQuantityTypeIdentifierHeartRate"/>\n </Workout>\n';
}
xml += rec("HKCategoryTypeIdentifierIrregularHeartRhythmEvent", "Jay’s Apple Watch", "", T("2026-11-20", 2), T("2026-11-20", 3), "HKCategoryValueNotApplicable",
  '   <MetadataEntry key="HKMetadataKeySyncVersion" value="2"/>') + "\n";
xml += rec("HKCategoryTypeIdentifierHighHeartRateEvent", "Jay’s Apple Watch", "", T("2026-11-18", 14), T("2026-11-18", 14, 10), "HKCategoryValueNotApplicable",
  '   <MetadataEntry key="HKHeartRateEventThreshold" value="120 count/min"/>') + "\n";
xml += rec("HKCategoryTypeIdentifierHighHeartRateEvent", "Jay’s Apple Watch", "", T("2026-08-03", 14), T("2026-08-03", 14, 10), "HKCategoryValueNotApplicable") + "\n"; // before the watch window: not counted
for (const k of days) if (watchOn(k)) xml += ' <ActivitySummary dateComponents="' + k + '" activeEnergyBurned="500" activeEnergyBurnedGoal="600" activeEnergyBurnedUnit="Cal" appleMoveTime="0" appleMoveTimeGoal="0" appleExerciseTime="30" appleExerciseTimeGoal="30" appleStandHours="11" appleStandHoursGoal="12"/>\n';
  else xml += ' <ActivitySummary dateComponents="' + k + '" activeEnergyBurned="0" activeEnergyBurnedGoal="0" activeEnergyBurnedUnit="Cal" appleExerciseTime="0" appleStandHours="0"/>\n';
xml += "</HealthData>\n";

function parseText(text, chunk){
  const p = H.hlParser();
  for (let i = 0; i < text.length; i += chunk) p.push(text.slice(i, i + chunk));
  return H.hlDerive(p.finish());
}

(async () => {
  console.log("parser (97-char chunks — every tag gets split somewhere)");
  const h = parseText(xml, 97);
  const d = h.days["2026-11-10"], early = h.days["2026-09-10"];
  ok(h.isHealth, "recognized as a Health export");
  ok(h.exportDate.startsWith("2026-11-29"), "export date read");
  ok(d && d.st === 6240, "steps de-duplicated per hour (Watch 520 wins over iPhone 500 × 12h = 6,240), got " + (d && d.st));
  ok(early && early.st === 6000, "iPhone-only days keep the phone's steps (6,000), got " + (early && early.st));
  ok(d.ae === 500 && d.ex === 30 && d.sh === 11 && d.mg === 600, "Move/Exercise/Stand come from the Watch's ring totals");
  ok(d.be === 1920, "resting energy summed per hour (24 × 80 = 1,920), got " + d.be);
  ok(early.ae == null, "all-zero ring days (no watch yet) are not counted as 0 kcal");
  ok(d.hrn === 60 && d.hrl === 48 && d.hrh === 150, "heart rate: samples, low and high per day");
  ok(d.hra === 71, "heart rate: daily average (48 + 150 + 58 × 70) / 60 = 71, got " + d.hra);
  ok(d.rhr === 60 && h.days["2026-11-25"].rhr === 67, "resting heart rate per day");
  ok(d.hrv === 50, "HRV read from a record with child elements");
  ok(d.spo === 97, "blood oxygen fraction 0.97 stored as 97%");
  ok(d.slp === 7, "sleep: Watch core+deep 7h beats iPhone 6.5h, in-bed time ignored, got " + d.slp);
  ok(d.bed === 23, "bedtime (2026.12.04-f): the Watch's night started at 11 pm, kept from the source that won, got " + d.bed);
  ok(h.days["2026-11-15"].wo === 1 && h.days["2026-11-15"].wom === 45, "workout counted with minutes");
  ok(h.workouts.length && h.workouts[h.workouts.length - 1].t === "Traditional Strength Training", "workout type named for people");
  ok(h.events.length === 3, "three heart alerts kept, got " + h.events.length);
  const hiEv = h.events.find(e => e.k === "high" && e.d.startsWith("2026-11-18"));
  ok(hiEv && hiEv.th === 120, "high-rate alert threshold read from its MetadataEntry");
  ok(h.events.some(e => e.k === "irr"), "irregular rhythm alert read");
  ok(h.lastFull === "2026-11-28", "the export day (cut short) is left out, last full day " + h.lastFull);
  ok(h.autoFrom === "2026-10-01", "auto start date = first day of steady watch data, got " + h.autoFrom);

  console.log("averages, window and heart check");
  const a = H.hlHeadline(h);
  ok(a.days === 30, "profile heart uses the last 30 days");
  ok(Math.round(a.kcal) === 2420 && a.kcalLbl === "kcal burned", "heart center: 500 active + 1,920 resting = 2,420 kcal burned/day, got " + a.kcal);
  ok(Math.round(a.steps) === 6240, "heart center: 6,240 steps/day");
  ok(a.hr === 71, "heart beats at the 30-day average heart rate (71 bpm), got " + a.hr);
  const tr = H.hlTrend(h, "rhr");
  ok(tr && tr.txt === "\u25b2 7 bpm" && tr.tone === "down", "resting HR trend reads ▲ 7 bpm, marked as the bad direction");
  ok(H.hlTrend(h, "st").txt === "Steady", "flat steps read Steady");
  const tile = H.hlTile(h, "rhr", H.hlKeys(h, 30));
  ok(/data-hl-open="rhr"/.test(tile) && /▲ 7 bpm vs normal/.test(tile) && /hl-spark/.test(tile), "resting HR tile: opens its detail, says ▲ 7 bpm vs normal, has a sparkline");
  const f0 = H.hlFindings(h).find(f => /HRV/.test(f.t));
  ok(f0 && f0.num && f0.why && f0.act && f0.mk === "hrv", "findings carry numbers, a why, a what-to-do, and the metric they belong to");
  ok(H.hlKeys(h, 0)[0] === "2026-10-01" && H.hlKeys(h, 0).length === 59, "'All' covers Oct 1 – Nov 28");
  const fs1 = H.hlFindings(h), t = fs1.map(f => f.sev + ": " + f.t);
  ok(fs1[0].sev === "doctor" && /^Irregular rhythm alert$/.test(fs1[0].t), "irregular rhythm alert leads, as see-a-doctor");
  ok(t.some(x => /^watch: Resting heart rate is up 7 bpm/.test(x)), "resting heart rate up 7 bpm vs normal is flagged");
  ok(t.some(x => /^watch: HRV is down 24%/.test(x)), "HRV down 24% is flagged");
  ok(t.some(x => /^watch: High heart rate alert$/.test(x)), "only the in-window high alert counts (Aug one is before Oct 1)");
  ok(t.some(x => /^watch: Several signals are off together/.test(x)), "two signals off at once is called out");
  ok(!t.some(x => /blood oxygen|Short sleep/i.test(x)), "normal blood oxygen and 7h sleep raise nothing");
  ok(H.hlStatus(h, fs1).cls === "doctor", "overall status: talk to a doctor");
  h.from = "2026-11-21";
  ok(H.hlKeys(h, 30).length === 8, "a later start date narrows every window");
  ok(!H.hlFindings(h).some(f => /Resting heart rate is up/.test(f.t)), "too little 'normal' left to compare → no baseline flags");
  h.from = null;
  const svg = H.hlChart(h, "rhr", H.hlKeys(h, 30), [60, 67]);
  ok(/<svg/.test(svg) && (svg.match(/class="hl-dot"/g) || []).length === 30 && (svg.match(/class="hl-hit"/g) || []).length === 30, "resting HR chart: 30 dots, 30 tap targets");
  const svgAll = H.hlChart(h, "st", H.hlKeys(h, 0), null);
  ok((svgAll.match(/class="hl-bar"/g) || []).length === 9, "59 days of steps fold into 9 weekly bars");

  console.log("units and storage");
  ok(Math.abs(H.hlConv("ae", 418.4, "kJ") - 100) < 1e-9, "kJ → kcal");
  ok(Math.abs(H.hlConv("di", 1, "mi") - 1.609344) < 1e-9, "miles → km");
  ok(H.hlMs("2026-11-01 00:00:00 -0700") === Date.UTC(2026, 10, 1, 7), "timestamps keep their UTC offset");
  ok(H.hlSave(h) && H.hlLoad().lastFull === "2026-11-28", "saves under " + H.HL_KEY + " and loads back");
  ok(store[H.HL_KEY].length < 60000, "stored summary stays small (" + Math.round(store[H.HL_KEY].length / 1024) + " KB for " + Object.keys(h.days).length + " days)");

  console.log("profile connections (2026.11.30-d)");
  ok(h.me && h.me.dob === "1990-12-15" && /Male/.test(h.me.sex), "birthday and sex read from the Health app's profile");
  ok(h.ht === 70.1, "height 178 cm stored as 70.1 in, got " + h.ht);
  const m1 = h.days["2026-11-10"];
  ok(m1.bm === 159.8 && m1.bmt === "07:10", "weight: the 7:10 reading (72.5 kg = 159.8 lb) wins over the heavier evening one, got " + m1.bm + " at " + m1.bmt);
  ok(m1.bf === 18.2, "body fat 0.182 stored as 18.2%");
  const ag = H.hlAgeFromDob("1990-12-15");
  ok(ag && ag.age === 35 && ag.asOf === "2025-12-15", "age from birthday: 35, counted from the last birthday so it ticks up on Dec 15");
  ctx.effAge = p => p.age || 0;
  ctx.ACT_TIERS = [{key:"sedentary", pal:1.2, label:"Sedentary"}, {key:"light", pal:1.375, label:"Light"}, {key:"moderate", pal:1.465, label:"Moderate"}, {key:"active", pal:1.55, label:"Active"}, {key:"very", pal:1.725, label:"Very active"}, {key:"extra", pal:1.9, label:"Extra active"}];
  ctx.alcData = d => ({std: d.alc || 0});
  ctx.S = {goals:{profile:{units:"imp", sex:"", age:0, heightIn:70, weightLb:0, bodyFat:0, activityKey:"active"}}, weights:[{d:"2026-11-03", w:160}], days:{"2026-11-25":{alc:2}}};
  const diff = H.hlProfileDiff(h), dk = diff.map(x => x.k + (x.on ? "+" : "-")).join(",");
  ok(dk === "sex+,age+,bodyFat-", "offers sex and age (ticked: Fuel has none), body fat (unticked: it changes the formula); height already matches, got " + dk);
  const wi = H.hlWeighIns(h);
  ok(wi.length === 27 && !wi.some(w => w.d === "2026-11-03" || w.d === "2026-11-12"), "27 new morning weigh-ins: skips the day Fuel already has and the evening-only day, got " + wi.length);
  const fit = H.hlActFit(h);
  ok(fit && fit.tier.key === "sedentary" && Math.abs(fit.pal - 2420/1920) < 0.01 && fit.n === 30, "watch-measured activity: (1,920 + 500) ÷ 1,920 = ×1.26, nearest tier Sedentary over 30 worn days");
  const cx = H.hlContext(h);
  ok(cx.some(c => /Drinks logged on Nov 25/.test(c)), "context picks up drinks from the diary in the same week");
  const rf = H.hlFindings(h).find(f => /Resting heart rate is up/.test(f.t));
  ok(rf && rf.ctx && rf.ctx.length, "the resting heart rate flag carries that context");
  ok(/7\.0 h a night/.test(H.hlSleepNote()), "fatigue info gets the watch's sleep: " + H.hlSleepNote().slice(0, 60));
  delete ctx.S;

  console.log("non-Apple watch (2026.11.30-e: a real Fitbit/Google Health export read 1,700 instead of 2,000–3,000)");
  {
    /* 20 days: a Google Health watch writes heart rate and most active calories, the iPhone writes
       resting calories and a small active estimate, and Apple's Move ring (iPhone-only) is low.
       Days 15–20 the watch was off: iPhone only. */
    let gx = '<?xml version="1.0"?>\n<HealthData locale="en_US">\n <ExportDate value="2026-11-21 08:00:00 -0800"/>\n';
    const gday = i => "2026-11-" + pad(i);
    for (let i = 1; i <= 20; i++) {
      const k = gday(i), watchDay = i <= 14;
      for (let hh = 0; hh < 24; hh++) gx += rec("HKQuantityTypeIdentifierBasalEnergyBurned", "Jacob’s iPhone", "Cal", T(k, hh), T(k, hh, 59), 65) + "\n"; // 1,560 resting
      for (let hh = 9; hh < 19; hh++) {
        gx += rec("HKQuantityTypeIdentifierActiveEnergyBurned", "Jacob’s iPhone", "Cal", T(k, hh, 5), T(k, hh, 20), 15) + "\n";   // 150 a day
        if (watchDay) gx += rec("HKQuantityTypeIdentifierActiveEnergyBurned", "Google Health", "Cal", T(k, hh, 1), T(k, hh, 59), 90) + "\n"; // 900 a day
      }
      if (watchDay) for (let n = 0; n < 100; n++) gx += rec("HKQuantityTypeIdentifierHeartRate", "Google Health", "count/min", T(k, Math.floor(n / 5), (n * 3) % 60), T(k, Math.floor(n / 5), (n * 3) % 60), 75) + "\n";
      if (i === 5) gx += rec("HKCategoryTypeIdentifierSleepAnalysis", "Google Health", "", T(k, 2), T(k, 2, 16), "HKCategoryValueSleepAnalysisAsleepCore") + "\n"; // a 16-minute fragment
      gx += ' <ActivitySummary dateComponents="' + k + '" activeEnergyBurned="180" activeEnergyBurnedGoal="110" activeEnergyBurnedUnit="Cal" appleExerciseTime="0" appleStandHours="0"/>\n';
    }
    gx += "</HealthData>\n";
    const g = parseText(gx, 211);
    ok(g.days[gday(3)].ae === 900 && g.days[gday(3)].aw === 1, "the watch's 900 active kcal wins over the iPhone-only Move ring (180), got " + g.days[gday(3)].ae);
    ok(g.days[gday(17)].ae === 180 && !g.days[gday(17)].aw, "a phone-only day keeps its 180 but isn't marked as watch-measured");
    ok(g.days[gday(3)].ex == null && g.days[gday(3)].sh == null, "no Apple Watch: 0-minute Exercise/Stand rings are not shown as 0");
    ok(g.days[gday(5)].slp == null, "a 16-minute sleep fragment is not a night's sleep");
    const gh = H.hlHeadline(g);
    ok(Math.round(gh.kcal) === 2460 && gh.kcalN === 14, "calories burned = 1,560 + 900 = 2,460 a day over the 14 watch days (phone-only days left out), got " + Math.round(gh.kcal) + " over " + gh.kcalN);
    ok(H.hlChart(g, "kcal", H.hlKeys(g, 0), null).indexOf("hl-bar") > 0, "calories chart still draws");
  }

  console.log("reading the zip the Health app saves");
  const bytes = Buffer.from(xml, "utf8");
  function zip(method){
    const name = Buffer.from("apple_health_export/export.xml"), other = Buffer.from("apple_health_export/export_cda.xml");
    const files = [[other, Buffer.from("<cda/>")], [name, bytes]];
    const parts = [], cds = []; let off = 0;
    for (const [nm, raw] of files) {
      const data = method === 8 ? zlib.deflateRawSync(raw) : raw, crc = zlib.crc32(raw);
      const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(method, 8);
      lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nm.length, 26);
      const cd = Buffer.alloc(46); cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(method, 10);
      cd.writeUInt32LE(crc, 16); cd.writeUInt32LE(data.length, 20); cd.writeUInt32LE(raw.length, 24); cd.writeUInt16LE(nm.length, 28); cd.writeUInt32LE(off, 42);
      parts.push(lh, nm, data); cds.push(cd, nm); off += 30 + nm.length + data.length;
    }
    const cdBuf = Buffer.concat(cds), eo = Buffer.alloc(22);
    eo.writeUInt32LE(0x06054b50, 0); eo.writeUInt16LE(2, 8); eo.writeUInt16LE(2, 10); eo.writeUInt32LE(cdBuf.length, 12); eo.writeUInt32LE(off, 16);
    return Buffer.concat(parts.concat([cdBuf, eo]));
  }
  for (const [method, label] of [[8, "deflated"], [0, "stored"]]) {
    let last = 0, calls = 0;
    const z = H.hlDerive(await H.hlReadExport(new Blob([zip(method)]), f => { calls++; last = f; }));
    ok(z.days["2026-11-10"].st === 6240 && z.autoFrom === "2026-10-01" && z.events.length === 3, label + " zip: export.xml found and read the same as the plain file");
  }
  const plain = H.hlDerive(await H.hlReadExport(new Blob([bytes])));
  ok(plain.days["2026-11-10"].slp === 7, "plain export.xml reads too");
  const junk = await H.hlReadExport(new Blob(["just some text"]));
  ok(!junk.isHealth, "a file that isn't a Health export is recognized as such");

  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log("  ✗ CRASH: " + (e && e.stack || e)); process.exit(1); });
