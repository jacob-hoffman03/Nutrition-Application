/* ============ HEALTH DATA (2026.11.30-a) ============
   Apple Health has no web API, so the data comes in the one way Apple lets it
   leave the phone: Health app › your picture › Export All Health Data, which
   saves export.zip. The file is read here, on the phone, as a stream (exports
   run to hundreds of MB) and boiled down to one small row per day under its own
   key, fuel.health.v1. Nothing is uploaded.

   Layout of the Health page follows how Apple's own Health app and Vitals app
   organize the same data: what needs attention first (the heart check), then
   categories (Heart, Activity, Vitals & sleep), each metric a one-line summary
   that opens into its chart. Every flag compares you with your own normal —
   wearables vary person to person, so personal baselines beat population
   cut-offs — plus a few fixed medical lines (resting HR 60–100, blood oxygen
   95–100%, heart-rate recovery ≤12 bpm). */

const HL_KEY = "fuel.health.v1";
const HL_KEEP = 400;            /* days kept; older rows are dropped on import */
const HL_WORN = 40;             /* heart-rate samples in a day that mean the watch was on */

/* Apple Health record types → short field names stored per day */
const HL_T_HR = "HKQuantityTypeIdentifierHeartRate";
const HL_T_SLEEP = "HKCategoryTypeIdentifierSleepAnalysis";
const HL_T_STAND = "HKCategoryTypeIdentifierAppleStandHour";
/* summed per day; iPhone and Watch both count steps, so each hour keeps only
   the biggest source (close to how Health itself de-duplicates) */
const HL_ADD = {
  HKQuantityTypeIdentifierStepCount:"st",
  HKQuantityTypeIdentifierActiveEnergyBurned:"ae",
  HKQuantityTypeIdentifierBasalEnergyBurned:"be",
  HKQuantityTypeIdentifierDistanceWalkingRunning:"di",
  HKQuantityTypeIdentifierFlightsClimbed:"fl",
  HKQuantityTypeIdentifierAppleExerciseTime:"ex"
};
/* averaged per day */
const HL_AVG = {
  HKQuantityTypeIdentifierRestingHeartRate:"rhr",
  HKQuantityTypeIdentifierWalkingHeartRateAverage:"whr",
  HKQuantityTypeIdentifierHeartRateVariabilitySDNN:"hrv",
  HKQuantityTypeIdentifierVO2Max:"vo2",
  HKQuantityTypeIdentifierHeartRateRecoveryOneMinute:"hrr",
  HKQuantityTypeIdentifierRespiratoryRate:"rr",
  HKQuantityTypeIdentifierOxygenSaturation:"spo",
  HKQuantityTypeIdentifierAtrialFibrillationBurden:"afb"
};
/* Apple Watch heart notifications */
const HL_EV = {
  HKCategoryTypeIdentifierHighHeartRateEvent:"high",
  HKCategoryTypeIdentifierLowHeartRateEvent:"low",
  HKCategoryTypeIdentifierIrregularHeartRhythmEvent:"irr"
};

/* ---------- storage ---------- */
function hlLoad(){
  try{
    const o = JSON.parse(localStorage.getItem(HL_KEY) || "null");
    if(!o || !o.days || typeof o.days!=="object" || !Object.keys(o.days).length) return null;
    hlDerive(o);
    return o;
  }catch(e){ return null; }
}
function hlSave(h){
  const out = {v:1, days:h.days, events:h.events||[], workouts:h.workouts||[], exportDate:h.exportDate||"",
    imported:h.imported||0, sources:h.sources||[], from:h.from||null};
  let keep = HL_KEEP;
  for(;;){
    try{ localStorage.setItem(HL_KEY, JSON.stringify(out)); return true; }
    catch(e){
      /* storage full: keep the newest days and try again — never at the cost of the diary */
      if(typeof isQuotaErr==="function" && !isQuotaErr(e)) return false;
      keep = Math.floor(keep/2); if(keep<30) return false;
      const ks = Object.keys(out.days).sort();
      ks.slice(0, Math.max(0, ks.length-keep)).forEach(k=>{ delete out.days[k]; });
    }
  }
}
/* lastFull: the export day itself is cut short (exported mid-day), so the
   newest full day is the one before it. autoFrom: where steady watch data starts. */
function hlDerive(h){
  const ks = Object.keys(h.days).sort();
  const ed = (h.exportDate||"").slice(0,10);
  let last = ed ? ks.filter(k=>k<ed).pop() : null;
  if(!last) last = ks[ks.length-1];
  h.first = ks[0];
  h.lastFull = last;
  h.autoFrom = hlAutoFrom(h.days, ks[0], last);
  return h;
}
/* Walks back from the newest day while the watch was worn, allowing short gaps
   (a charging day, a day off). The first gap longer than 4 days ends the stretch,
   so months of patchy or phone-only data before the watch don't water down the
   averages. */
function hlAutoFrom(days, first, last){
  const worn = k => days[k] && (days[k].hrn||0) >= HL_WORN;
  const step = k => days[k] && (days[k].st||0) > 0;
  let test = worn, any = false;
  for(const k in days){ if(worn(k)){ any = true; break; } }
  if(!any) test = step;
  let start = null, gap = 0;
  for(let k = last; k >= first; k = addDays(k, -1)){
    if(test(k)){ start = k; gap = 0; }
    else{ gap++; if(gap > 4 && start) break; if(gap > 60) break; }
  }
  return start || first;
}
function hlFrom(h){ return (h.from && h.from<=h.lastFull && h.from>=h.first) ? h.from : h.autoFrom; }
/* day keys of the trusted window; n = 7 / 30 / 0 (all) */
function hlKeys(h, n){
  const from = hlFrom(h), end = h.lastFull;
  let start = n ? addDays(end, -(n-1)) : from;
  if(start < from) start = from;
  const out = [];
  for(let k = start; k <= end; k = addDays(k, 1)) out.push(k);
  return out;
}

/* ---------- parsing ---------- */
function hlNum(s){ const v = parseFloat(s); return isFinite(v) ? v : NaN; }
function hlAttr(buf, name, from, to){
  const k = buf.indexOf(" "+name+"=\"", from);
  if(k<0 || k>to) return null;
  const s = k+name.length+3, e = buf.indexOf("\"", s);
  return (e<0 || e>to) ? null : buf.slice(s, e);
}
/* "2025-10-03 08:14:22 -0700" → epoch ms */
function hlMs(s){
  if(!s || s.length<19) return NaN;
  const t = Date.UTC(+s.slice(0,4), +s.slice(5,7)-1, +s.slice(8,10), +s.slice(11,13), +s.slice(14,16), +s.slice(17,19));
  const z = s.slice(19).trim();
  const off = /^[+-]\d{4}$/.test(z) ? (z[0]==="-"?-1:1)*(+z.slice(1,3)*60 + +z.slice(3,5)) : 0;
  return t - off*60000;
}
function hlConv(k, v, u){
  if(k==="ae" || k==="be") return u==="kJ" ? v/4.184 : v;
  if(k==="di") return u==="mi" ? v*1.609344 : u==="m" ? v/1000 : u==="ft" ? v*0.0003048 : u==="yd" ? v*0.0009144 : v;
  if(k==="ex") return u==="s" ? v/60 : u==="hr" ? v*60 : v;
  if(k==="spo" || k==="afb") return (u==="%" && v<=1) ? v*100 : v;
  if(u==="count/s") return v*60;
  return v;
}
function hlWoName(t){
  return String(t||"Workout").replace(/^HKWorkoutActivityType/, "").replace(/([a-z])([A-Z])/g, "$1 $2") || "Workout";
}
/* Streaming parser: push() text in any chunk sizes, finish() returns the per-day
   summary. Scans tag by tag (no DOM — a full XML parse of a 500 MB export would
   run the phone out of memory) and only slices out the attributes it needs. */
function hlParser(){
  const add = {}, avg = {}, hr = {}, sleep = {}, stand = {}, act = {}, wo = {}, woSeen = {}, srcs = {};
  const events = [], wlist = [];
  let carry = "", exportDate = "", cur = null, recs = 0, any = false;
  function bump(map, key, sub, v){ const o = map[key] || (map[key] = {}); o[sub] = (o[sub]||0) + v; }
  function rec(buf, i, j){
    const type = hlAttr(buf, "type", i, j); if(!type) return;
    let k;
    if(type===HL_T_HR){
      const v = hlConv("hr", hlNum(hlAttr(buf, "value", i, j)), hlAttr(buf, "unit", i, j));
      const s = hlAttr(buf, "startDate", i, j);
      if(!(v>20 && v<260) || !s) return;
      const day = s.slice(0,10), o = hr[day] || (hr[day] = {n:0, s:0, lo:1e9, hi:0});
      o.n++; o.s += v; if(v<o.lo) o.lo = v; if(v>o.hi) o.hi = v; recs++; return;
    }
    if((k = HL_ADD[type])){
      const v = hlConv(k, hlNum(hlAttr(buf, "value", i, j)), hlAttr(buf, "unit", i, j));
      const s = hlAttr(buf, "startDate", i, j), src = hlAttr(buf, "sourceName", i, j) || "?";
      if(!(v>0) || !s) return;
      bump(add[k] || (add[k] = {}), s.slice(0,13), src, v); srcs[src] = 1; recs++; return;
    }
    if((k = HL_AVG[type])){
      const v = hlConv(k, hlNum(hlAttr(buf, "value", i, j)), hlAttr(buf, "unit", i, j));
      const s = hlAttr(buf, "startDate", i, j);
      if(!(v>=0) || !s) return;
      const m = avg[k] || (avg[k] = {}), day = s.slice(0,10), o = m[day] || (m[day] = {n:0, s:0});
      o.n++; o.s += v; recs++; return;
    }
    if(type===HL_T_SLEEP){
      const val = hlAttr(buf, "value", i, j) || "";
      if(val.indexOf("Asleep")<0) return; /* in-bed and awake time don't count as sleep */
      const s = hlAttr(buf, "startDate", i, j), e = hlAttr(buf, "endDate", i, j);
      const mins = (hlMs(e)-hlMs(s))/60000;
      if(!(mins>0 && mins<1440)) return;
      bump(sleep, e.slice(0,10), hlAttr(buf, "sourceName", i, j) || "?", mins); recs++; return;
    }
    if(type===HL_T_STAND){
      if(hlAttr(buf, "value", i, j)!=="HKCategoryValueAppleStandHourStood") return;
      const s = hlAttr(buf, "startDate", i, j); if(!s) return;
      bump(stand, s.slice(0,10), hlAttr(buf, "sourceName", i, j) || "?", 1); return;
    }
    if((k = HL_EV[type])){
      const s = hlAttr(buf, "startDate", i, j); if(!s) return;
      const ev = {d: s.slice(0,16), k: k};
      recs++;
      if(buf.charCodeAt(j-1)===47) events.push(ev); else cur = ev; /* threshold arrives in a child MetadataEntry */
    }
  }
  function workout(buf, i, j){
    const s = hlAttr(buf, "startDate", i, j); if(!s) return;
    const key = s.slice(0,16); if(woSeen[key]) return; woSeen[key] = 1;
    let m = hlNum(hlAttr(buf, "duration", i, j));
    const du = hlAttr(buf, "durationUnit", i, j);
    if(du==="s") m /= 60; else if(du==="hr") m *= 60;
    if(!(m>0)) m = (hlMs(hlAttr(buf, "endDate", i, j)) - hlMs(s))/60000;
    if(!(m>0 && m<1440)) m = 0;
    const day = s.slice(0,10), o = wo[day] || (wo[day] = {n:0, m:0});
    o.n++; o.m += m; recs++;
    wlist.push({d:key, t:hlWoName(hlAttr(buf, "workoutActivityType", i, j)), m:Math.round(m)});
  }
  function summary(buf, i, j){
    const d = hlAttr(buf, "dateComponents", i, j); if(!d) return;
    const kj = hlAttr(buf, "activeEnergyBurnedUnit", i, j)==="kJ";
    let ae = hlNum(hlAttr(buf, "activeEnergyBurned", i, j)), mg = hlNum(hlAttr(buf, "activeEnergyBurnedGoal", i, j));
    if(kj){ ae /= 4.184; mg /= 4.184; }
    act[d] = {ae:ae, mg:mg, ex:hlNum(hlAttr(buf, "appleExerciseTime", i, j)), sh:hlNum(hlAttr(buf, "appleStandHours", i, j))};
  }
  function tag(buf, i, j){
    const c = buf.charCodeAt(i+1);
    if(c===82){ if(buf.startsWith("Record ", i+1)) rec(buf, i, j); return; }               /* R */
    if(c===47){ if(cur && buf.startsWith("/Record", i+1)){ events.push(cur); cur = null; } return; } /* / */
    if(c===77){                                                                              /* M */
      if(cur && buf.startsWith("MetadataEntry ", i+1) && hlAttr(buf, "key", i, j)==="HKHeartRateEventThreshold"){
        const v = hlNum(hlAttr(buf, "value", i, j)); if(v>0) cur.th = Math.round(v);
      }
      return;
    }
    if(c===87){ if(buf.startsWith("Workout ", i+1)) workout(buf, i, j); return; }          /* W */
    if(c===65){ if(buf.startsWith("ActivitySummary ", i+1)) summary(buf, i, j); return; }  /* A */
    if(c===69){ if(buf.startsWith("ExportDate ", i+1)) exportDate = hlAttr(buf, "value", i, j) || ""; return; } /* E */
    if(c===72){ if(buf.startsWith("HealthData", i+1)) any = true; }                         /* H */
  }
  function push(text){
    const buf = carry + text;
    let pos = 0;
    for(;;){
      const i = buf.indexOf("<", pos); if(i<0){ pos = buf.length; break; }
      const j = buf.indexOf(">", i); if(j<0){ pos = i; break; }
      tag(buf, i, j); pos = j+1;
    }
    carry = buf.slice(pos);
    if(carry.length > 1e6) carry = ""; /* a runaway tag can't eat memory */
  }
  function finish(){
    const days = {}, D = k => days[k] || (days[k] = {});
    const r = (v, dp) => { const f = Math.pow(10, dp||0); return Math.round(v*f)/f; };
    for(const k in add){
      const m = add[k];
      for(const dh in m){ const o = m[dh]; let b = 0; for(const s in o) if(o[s]>b) b = o[s]; const d = D(dh.slice(0,10)); d[k] = (d[k]||0) + b; }
    }
    /* the Watch's own daily ring totals beat anything re-added from samples */
    for(const day in act){
      const a = act[day]; if(!(a.ae>0 || a.ex>0 || a.sh>0)) continue;
      const d = D(day);
      if(a.ae>0) d.ae = a.ae;
      if(a.ex>=0) d.ex = a.ex;
      if(a.sh>=0) d.sh = a.sh;
      if(a.mg>0) d.mg = a.mg;
    }
    for(const day in stand){ const d = D(day); if(d.sh==null){ let b = 0; for(const s in stand[day]) b = Math.max(b, stand[day][s]); d.sh = b; } }
    for(const day in hr){ const o = hr[day], d = D(day); d.hrn = o.n; d.hra = o.s/o.n; d.hrl = o.lo; d.hrh = o.hi; }
    for(const k in avg) for(const day in avg[k]){ const o = avg[k][day]; D(day)[k] = o.s/o.n; }
    for(const day in sleep){ let b = 0; for(const s in sleep[day]) b = Math.max(b, sleep[day][s]); if(b>0) D(day).slp = b/60; }
    for(const day in wo){ const d = D(day); d.wo = wo[day].n; d.wom = wo[day].m; }
    const DP = {st:0, ae:0, be:0, mg:0, ex:0, sh:0, fl:0, di:2, hrn:0, hra:1, hrl:0, hrh:0, rhr:1, whr:1, hrv:1, vo2:1, hrr:1, rr:1, spo:1, afb:1, slp:2, wo:0, wom:0};
    for(const day in days){ const d = days[day]; for(const k in d) d[k] = r(d[k], DP[k]==null ? 1 : DP[k]); }
    const ks = Object.keys(days).sort();
    ks.slice(0, Math.max(0, ks.length-HL_KEEP)).forEach(k=>{ delete days[k]; });
    const keep0 = Object.keys(days).sort()[0] || "";
    events.sort((a,b)=>a.d<b.d?-1:1);
    wlist.sort((a,b)=>a.d<b.d?-1:1);
    return {v:1, days:days, events:events.filter(e=>e.d.slice(0,10)>=keep0), workouts:wlist.slice(-40),
      exportDate:exportDate, imported:Date.now(), sources:Object.keys(srcs).slice(0,8), recs:recs, isHealth:any||!!exportDate};
  }
  return {push:push, finish:finish, count:()=>recs};
}

/* ---------- reading the file (zip or xml) ---------- */
function hlU64(dv, o){ return dv.getUint32(o, true) + dv.getUint32(o+4, true)*4294967296; }
async function hlView(file, a, b){ return new DataView(await file.slice(a, b).arrayBuffer()); }
/* Finds apple_health_export/export.xml inside export.zip from the zip's central
   directory (zip64-aware: big exports pass 4 GB uncompressed). */
async function hlZipEntry(file){
  const size = file.size, tl = Math.min(size, 65557);
  const tail = await hlView(file, size-tl, size);
  let e = -1;
  for(let i = tail.byteLength-22; i>=0; i--){ if(tail.getUint32(i, true)===0x06054b50){ e = i; break; } }
  if(e<0) throw new Error("zip");
  let cdSize = tail.getUint32(e+12, true), cdOff = tail.getUint32(e+16, true);
  if(cdOff===0xFFFFFFFF || cdSize===0xFFFFFFFF || tail.getUint16(e+10, true)===0xFFFF){
    const li = e-20;
    if(li>=0 && tail.getUint32(li, true)===0x07064b50){
      const zo = hlU64(tail, li+8), z = await hlView(file, zo, zo+56);
      if(z.getUint32(0, true)===0x06064b50){ cdSize = hlU64(z, 40); cdOff = hlU64(z, 48); }
    }
  }
  const cd = await hlView(file, cdOff, cdOff+cdSize), dec = new TextDecoder();
  let p = 0, hit = null;
  while(p+46 <= cd.byteLength && cd.getUint32(p, true)===0x02014b50){
    const method = cd.getUint16(p+10, true);
    let comp = cd.getUint32(p+20, true), unc = cd.getUint32(p+24, true), off = cd.getUint32(p+42, true);
    const nl = cd.getUint16(p+28, true), xl = cd.getUint16(p+30, true), cl = cd.getUint16(p+32, true);
    const name = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset+p+46, nl));
    let x = p+46+nl; const xe = x+xl;
    while(x+4 <= xe){
      const id = cd.getUint16(x, true), sz = cd.getUint16(x+2, true);
      if(id===1){ let q = x+4;
        if(unc===0xFFFFFFFF){ unc = hlU64(cd, q); q += 8; }
        if(comp===0xFFFFFFFF){ comp = hlU64(cd, q); q += 8; }
        if(off===0xFFFFFFFF){ off = hlU64(cd, q); q += 8; } }
      x += 4+sz;
    }
    if(/(^|\/)export\.xml$/.test(name)){ hit = {method:method, comp:comp, off:off}; break; }
    p = xe+cl;
  }
  if(!hit) throw new Error("noxml");
  const lh = await hlView(file, hit.off, hit.off+30);
  if(lh.getUint32(0, true)!==0x04034b50) throw new Error("zip");
  const start = hit.off+30+lh.getUint16(26, true)+lh.getUint16(28, true);
  return {start:start, end:start+hit.comp, method:hit.method};
}
/* → {stream of bytes, total bytes for the progress bar, read counter} */
async function hlOpen(file){
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  const src = {read:0, total:0, stream:null};
  const counter = () => new TransformStream({transform(ch, ctl){ src.read += ch.byteLength; ctl.enqueue(ch); }});
  if(head[0]===0x50 && head[1]===0x4b){
    if(typeof DecompressionStream==="undefined") throw new Error("nodecomp");
    const z = await hlZipEntry(file);
    if(z.method!==0 && z.method!==8) throw new Error("zipmethod");
    src.total = z.end-z.start;
    let s = file.slice(z.start, z.end).stream().pipeThrough(counter());
    if(z.method===8) s = s.pipeThrough(new DecompressionStream("deflate-raw"));
    src.stream = s;
  }else{
    src.total = file.size;
    src.stream = file.stream().pipeThrough(counter());
  }
  return src;
}
/* Reads a File/Blob into the per-day summary. onProgress(fraction, records). */
async function hlReadExport(file, onProgress){
  const src = await hlOpen(file), rd = src.stream.getReader(), dec = new TextDecoder("utf-8"), p = hlParser();
  let lastUi = 0;
  for(;;){
    const r = await rd.read(); if(r.done) break;
    p.push(dec.decode(r.value, {stream:true}));
    const now = Date.now();
    if(onProgress && now-lastUi > 200){
      lastUi = now; onProgress(src.total ? Math.min(1, src.read/src.total) : 0, p.count());
      await new Promise(res=>setTimeout(res, 0)); /* let the progress bar paint */
    }
  }
  p.push(dec.decode());
  return p.finish();
}

/* ---------- metrics ---------- */
function hlMetric(){ return (typeof wIsMet==="function" && wIsMet()); }
const HL_M = {
  /* Heart */
  rhr:{n:"Resting heart rate", u:"bpm", dp:0, kind:"dot", better:-1, get:d=>d.rhr>0?d.rhr:null,
    about:"Measured by your watch while you're still. 60–100 bpm is the usual adult range (American Heart Association), and fit people often sit lower. It's most useful against your own normal: a rise of 5+ bpm that holds for days often follows illness, short sleep, alcohol, stress or hard training."},
  hr:{n:"Heart rate range", u:"bpm", dp:0, kind:"range", better:0, get:d=>d.hrn>0?d.hra:null,
    about:"The lowest, average and highest heart rate your watch recorded each day. Highs usually come from workouts, lows from sleep."},
  whr:{n:"Walking heart rate", u:"bpm", dp:0, kind:"dot", better:-1, get:d=>d.whr>0?d.whr:null,
    about:"Your average heart rate during everyday walking. It drifts down as cardio fitness improves."},
  hrv:{n:"Heart rate variability", u:"ms", dp:0, kind:"dot", better:1, get:d=>d.hrv>0?d.hrv:null,
    about:"How much the time between heartbeats varies (SDNN). Higher generally means better recovery, but normal levels differ a lot between people, so compare it only with your own. A drop of 20% or more for several days often lines up with poor sleep, stress, alcohol, hard training or getting sick."},
  vo2:{n:"Cardio fitness", u:"VO₂ max", dp:1, kind:"dot", better:1, get:d=>d.vo2>0?d.vo2:null,
    about:"Apple's estimate of VO₂ max (mL/kg/min) from outdoor walks, runs and hikes. The Health app rates it from Low to High for your age and sex (Heart › Cardio Fitness)."},
  hrr:{n:"Heart rate recovery", u:"bpm", dp:0, kind:"dot", better:1, get:d=>d.hrr>0?d.hrr:null,
    about:"How far your heart rate falls in the first minute after a workout ends. Bigger is better. In large exercise-test studies, a drop of 12 bpm or less was linked with higher risk. Ending a workout mid-effort versus after a cool-down changes this number a lot."},
  /* Activity */
  st:{n:"Steps", u:"steps", dp:0, kind:"bar", better:1, get:d=>d.st>0?d.st:null,
    about:"Steps from your iPhone and Apple Watch. When both count the same walk, each hour keeps only the bigger count, so steps aren't counted twice."},
  kcal:{n:"Calories burned", u:"kcal", dp:0, kind:"stack", better:0, get:d=>(d.ae>0&&d.be>0)?d.ae+d.be:null,
    about:"Active calories (movement and exercise) plus resting calories (what your body burns at rest), as estimated by Apple Watch. Wrist estimates can be well off; see Burn vs. Fuel below."},
  ae:{n:"Active calories", u:"kcal", dp:0, kind:"bar", better:1, get:d=>d.ae>0?d.ae:null,
    about:"Calories burned by movement and exercise, as estimated by Apple Watch (your Move ring)."},
  ex:{n:"Exercise", u:"min", dp:0, kind:"bar", better:1, get:d=>(d.ex!=null && (d.ex>0 || d.hrn>=HL_WORN))?d.ex:null,
    about:"Minutes of brisk activity or harder (your Exercise ring). US guidelines call for 150 minutes of moderate activity a week, about 22 minutes a day."},
  sh:{n:"Stand hours", u:"hr", dp:0, kind:"bar", better:1, get:d=>d.sh>0?d.sh:null,
    about:"Hours in which you stood and moved for at least a minute (your Stand ring)."},
  di:{n:"Walking + running distance", u:"", dp:1, kind:"bar", better:1, get:d=>d.di>0?(hlMetric()?d.di:d.di/1.609344):null,
    about:"Distance covered on foot, from your iPhone and Apple Watch."},
  fl:{n:"Flights climbed", u:"floors", dp:0, kind:"bar", better:1, get:d=>d.fl>0?d.fl:null,
    about:"Flights of stairs climbed, counted by the barometer in your iPhone and Apple Watch."},
  wo:{n:"Workouts", u:"min", dp:0, kind:"bar", better:1, get:d=>d.wom>0?d.wom:null,
    about:"Minutes of recorded workouts per day, from the Workout app or other fitness apps that write to Health."},
  /* Vitals & sleep */
  slp:{n:"Sleep", u:"hr", dp:1, kind:"bar", better:1, get:d=>d.slp>0?d.slp:null,
    about:"Time asleep from your watch or sleep app (time in bed doesn't count). Adults need at least 7 hours a night (CDC)."},
  rr:{n:"Respiratory rate", u:"br/min", dp:1, kind:"dot", better:0, get:d=>d.rr>0?d.rr:null,
    about:"Breaths per minute while you sleep. It's usually very steady, so a rise above your own normal can be an early sign of illness."},
  spo:{n:"Blood oxygen", u:"%", dp:0, kind:"dot", better:0, get:d=>d.spo>0?d.spo:null,
    about:"Oxygen saturation from the wrist sensor. Usual readings are 95–100%. Wrist readings are noisy (a loose band reads low), so look at the trend, not a single number."}
};
const HL_SECTIONS = [
  {id:"heart", t:"Heart", keys:["rhr","hr","whr","hrv","vo2","hrr"]},
  {id:"act", t:"Activity", keys:["st","kcal","ex","sh","di","fl","wo"]},
  {id:"vit", t:"Vitals & sleep", keys:["slp","rr","spo"]}
];
function hlDistU(){ return hlMetric() ? "km" : "mi"; }
function hlUnit(mk){ return mk==="di" ? hlDistU() : HL_M[mk].u; }

function hlMean(a){ return a.length ? a.reduce((x,y)=>x+y, 0)/a.length : null; }
function hlSd(a){ if(a.length<2) return 0; const m = hlMean(a); return Math.sqrt(a.reduce((x,y)=>x+(y-m)*(y-m), 0)/(a.length-1)); }
function hlPct(a, q){ const s = a.slice().sort((x,y)=>x-y); if(!s.length) return null; const i = (s.length-1)*q, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi]-s[lo])*(i-lo); }
function hlVals(h, keys, mk){ const g = HL_M[mk].get, out = []; keys.forEach(k=>{ const d = h.days[k]; if(d){ const v = g(d); if(v!=null) out.push(v); } }); return out; }
function hlFmt(v, dp){ return v==null || !isFinite(v) ? "–" : Number(v).toLocaleString(undefined, {minimumFractionDigits:dp||0, maximumFractionDigits:dp||0}); }
function hlDate(k, opt){ return new Date(k+"T12:00:00").toLocaleDateString(undefined, opt || {month:"short", day:"numeric"}); }
/* last 7 days vs the earlier days of the trusted window ("your normal") */
function hlBase(h, mk, nRecent){
  const keys = hlKeys(h, 0), cut = addDays(h.lastFull, -(nRecent||7)), g = HL_M[mk].get, rv = [], bv = [];
  keys.forEach(k=>{ const d = h.days[k]; if(!d) return; const v = g(d); if(v==null) return; (k>cut ? rv : bv).push(v); });
  if(!rv.length && !bv.length) return null;
  return {recent:hlMean(rv), recentN:rv.length, rv:rv, base:bv.length>=10 ? hlMean(bv) : null, sd:bv.length>=10 ? hlSd(bv) : null, n:bv.length};
}
/* the two numbers in the profile heart: total burn (or active if resting energy is missing) and steps */
function hlHeadline(h){
  const keys = hlKeys(h, 30), tot = hlVals(h, keys, "kcal"), act = hlVals(h, keys, "ae"), st = hlVals(h, keys, "st");
  const useTot = tot.length >= Math.max(1, act.length*0.5);
  return {days:keys.length, kcal:useTot ? hlMean(tot) : hlMean(act), kcalLbl:useTot ? "kcal burned" : "active kcal", steps:hlMean(st),
    rhr:hlMean(hlVals(h, hlKeys(h, 7), "rhr"))};
}

/* ---------- heart check ---------- */
const HL_SEV = {doctor:3, watch:2, info:1, good:0};
function hlFindings(h){
  const out = [], F = (sev, t, b) => out.push({sev:sev, t:t, b:b});
  const from = hlFrom(h), end = h.lastFull, inWin = k => k>=from && k<=end;
  const ev = (h.events||[]).filter(e=>inWin(e.d.slice(0,10)));
  const list = arr => arr.slice(-4).map(e=>hlDate(e.d.slice(0,10))).join(", ") + (arr.length>4 ? " and "+(arr.length-4)+" more" : "");
  const thOf = (arr, dflt) => { const t = arr.map(e=>e.th).filter(x=>x>0); return t.length ? Math.min.apply(null, t) : dflt; };
  const r0 = v => Math.round(v), r1 = v => Math.round(v*10)/10;

  const irr = ev.filter(e=>e.k==="irr");
  if(irr.length) F("doctor", irr.length+" irregular rhythm notification"+(irr.length>1?"s":""),
    "Your Apple Watch flagged an irregular rhythm that may be atrial fibrillation (AFib) on "+list(irr)+". Apple recommends talking to a doctor about these, even if you feel fine.");
  const hi = ev.filter(e=>e.k==="high"), hi30 = hi.filter(e=>e.d.slice(0,10) > addDays(end, -30));
  if(hi.length) F(hi30.length>=3 ? "doctor" : "watch", hi.length+" high heart rate alert"+(hi.length>1?"s":""),
    "Your heart rate stayed above "+thOf(hi, 120)+" bpm while you seemed to be resting for about 10 minutes ("+list(hi)+"). Caffeine, stress, dehydration, alcohol or illness can do this. "+
    (hi30.length>=3 ? "Three or more in a month with no clear reason is worth a doctor's visit." : "If it keeps happening with no clear reason, or comes with dizziness, chest pain or shortness of breath, see a doctor."));
  const lo = ev.filter(e=>e.k==="low");
  if(lo.length) F("watch", lo.length+" low heart rate alert"+(lo.length>1?"s":""),
    "Your heart rate stayed below "+thOf(lo, 40)+" bpm for about 10 minutes ("+list(lo)+"). This can be normal during sleep or if you're very fit. Dizziness, fainting or unusual tiredness are reasons to get it checked.");
  const afb = hlKeys(h, 0).map(k=>h.days[k] && h.days[k].afb).filter(v=>v!=null);
  if(afb.length){ const mx = Math.max.apply(null, afb);
    F(mx>0 ? "watch" : "good", "AFib History: up to "+r1(mx)+"%",
      mx>0 ? "Apple's AFib History estimated you were in AFib up to "+r1(mx)+"% of the time in a week. Keep your doctor in the loop about this number."
           : "Apple's AFib History found no time in AFib."); }

  const rb = hlBase(h, "rhr");
  if(rb && rb.recentN>=3){
    const rc = r0(rb.recent);
    if(rb.recent>100) F("doctor", "Resting heart rate above 100",
      "Your resting heart rate averaged "+rc+" bpm over the last 7 days. The normal adult range is 60–100 bpm (American Heart Association). A resting rate over 100 is worth a doctor's visit, sooner if you feel dizzy or short of breath or have chest pain.");
    else if(rb.recent>90) F("watch", "Resting heart rate near the top of normal",
      "Your resting heart rate averaged "+rc+" bpm over the last 7 days. That's inside 60–100 but at the high end. Illness, dehydration, stress, stimulants and low fitness all push it up.");
    else if(rb.recent<40) F("watch", "Very low resting heart rate",
      "Your resting heart rate averaged "+rc+" bpm over the last 7 days. Endurance athletes can sit this low. If that's not you, or you feel dizzy, faint or unusually tired, get it checked.");
    if(rb.base!=null){
      const dl = rb.recent-rb.base;
      if(dl>=5) F("watch", "Resting heart rate up "+r0(dl)+" bpm",
        "Last 7 days: "+rc+" bpm, against your normal of "+r0(rb.base)+" bpm since "+hlDate(from)+". A rise that holds for several days often comes with illness, short sleep, alcohol, hard training or stress. If nothing explains it and it stays up, mention it to a doctor.");
      else if(dl<=-3) F("good", "Resting heart rate down "+r0(-dl)+" bpm",
        "Last 7 days: "+rc+" bpm, against "+r0(rb.base)+" bpm before. A falling resting heart rate usually means your fitness is improving.");
    }
  }
  const hb = hlBase(h, "hrv");
  if(hb && hb.base && hb.recentN>=3){
    const pc = (hb.recent-hb.base)/hb.base*100;
    if(pc<=-20) F("watch", "Heart rate variability down "+r0(-pc)+"%",
      "Last 7 days averaged "+r0(hb.recent)+" ms, against your normal of "+r0(hb.base)+" ms. A drop like this often lines up with poor recovery: short sleep, stress, alcohol, hard training or getting sick.");
    else if(pc>=15) F("good", "Heart rate variability up "+r0(pc)+"%",
      "Last 7 days averaged "+r0(hb.recent)+" ms, against your normal of "+r0(hb.base)+" ms. That usually means you're recovering well.");
  }
  const wb = hlBase(h, "whr");
  if(wb && wb.base!=null && wb.recentN>=3){
    const dl = wb.recent-wb.base;
    if(dl>=5) F("info", "Walking heart rate up "+r0(dl)+" bpm",
      "Everyday walking took "+r0(wb.recent)+" bpm over the last 7 days, against "+r0(wb.base)+" bpm before. Heat, illness, poor sleep or less training can all do this.");
    else if(dl<=-3) F("good", "Walking heart rate down "+r0(-dl)+" bpm",
      "Everyday walking took "+r0(wb.recent)+" bpm over the last 7 days, against "+r0(wb.base)+" bpm before, a sign of improving fitness.");
  }
  const rrb = hlBase(h, "rr");
  if(rrb && rrb.base!=null && rrb.recentN>=3 && rrb.recent-rrb.base>=1.5) F("watch", "Breathing rate up while asleep",
    "Your sleeping respiratory rate averaged "+r1(rrb.recent)+" breaths/min over the last 7 days, against your normal of "+r1(rrb.base)+". A rise can come with illness or poor sleep.");
  const sp = hlBase(h, "spo");
  if(sp && sp.recentN>=3){
    if(sp.recent<90) F("doctor", "Low blood oxygen readings",
      "Your wrist readings averaged "+r0(sp.recent)+"% over the last 7 days. Usual readings are 95–100%. A loose watch can read low, but a steady average under 90% should be checked by a doctor.");
    else if(sp.recent<94) F("watch", "Blood oxygen below the usual range",
      "Your wrist readings averaged "+r0(sp.recent)+"% over the last 7 days (usual: 95–100%). Wear the watch snug and stay still during readings. If it stays low, or you're short of breath, see a doctor.");
  }
  const hrr = hlVals(h, hlKeys(h, 0), "hrr").slice(-5);
  if(hrr.length>=2){ const m = hlMean(hrr);
    if(m<=12) F("watch", "Slow heart rate recovery",
      "Your heart rate fell about "+r0(m)+" bpm in the first minute after your recent workouts. In large exercise-test studies, a drop of 12 bpm or less was linked with higher heart risk. Apple measures this as a workout ends, so stopping at full effort versus after a cool-down changes the number. Treat it as a question for your doctor, not a diagnosis."); }
  /* Vitals-style: two or more overnight/recovery signals off your normal at once */
  const last3 = hlKeys(h, 3), off = [];
  const offTest = (mk, dir, minDelta) => {
    const b = hlBase(h, mk, 3); if(!b || b.base==null || b.recentN<2) return;
    const lim = Math.max(2*(b.sd||0), minDelta);
    if(dir>0 ? b.recent-b.base>=lim : b.base-b.recent>=lim) off.push(mk);
  };
  if(last3.length===3){ offTest("rhr", 1, 4); offTest("hrv", -1, (hb&&hb.base?hb.base*0.2:10)); offTest("rr", 1, 1); }
  if(off.length>=2){
    const nm = {rhr:"resting heart rate", hrv:"heart rate variability", rr:"breathing rate"};
    F("watch", "Several signals off your normal at once",
      "Over the last 3 days your "+off.map(k=>nm[k]).join(" and ")+" were all outside your usual range together. Apple's Vitals app uses the same idea: two or more off at once can come before an illness, or follow alcohol or a very hard day.");
  }
  const sl = hlBase(h, "slp");
  if(sl && sl.recentN>=4 && sl.recent<6) F("watch", "Short sleep",
    "You averaged "+r1(sl.recent)+" hours asleep over the last 7 days. Adults need at least 7 (CDC). Short sleep raises resting heart rate and lowers HRV, so it can explain other flags here.");
  const k14 = hlKeys(h, 14), worn = k14.filter(k=>h.days[k] && (h.days[k].hrn||0)>=HL_WORN).length;
  if(hlVals(h, hlKeys(h, 0), "hr").length && worn < Math.min(10, k14.length)) F("info", "Watch worn "+worn+" of the last "+k14.length+" days",
    "These checks are only as good as the data. Wearing the watch most of the day, and to bed, gives steadier numbers.");
  out.sort((a,b)=>HL_SEV[b.sev]-HL_SEV[a.sev]);
  return out;
}
function hlStatus(h, fs){
  const hasHeart = hlVals(h, hlKeys(h, 0), "hr").length || hlVals(h, hlKeys(h, 0), "rhr").length || (h.events||[]).length;
  const doc = fs.filter(f=>f.sev==="doctor").length, wat = fs.filter(f=>f.sev==="watch").length;
  if(doc) return {cls:"doctor", t:"Talk to a doctor", short:"See a doctor"};
  if(wat) return {cls:"watch", t:wat+" thing"+(wat>1?"s":"")+" to watch", short:wat+" to watch"};
  if(!hasHeart) return {cls:"none", t:"No heart data yet", short:"No heart data"};
  return {cls:"good", t:"All clear", short:"All clear"};
}
const HL_ICO = {
  doctor:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5 2.8 19.5h18.4L12 3.5z"/><path d="M12 10v4.5"/><circle cx="12" cy="17" r=".6" fill="currentColor"/></svg>',
  watch:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5"/><circle cx="12" cy="16" r=".6" fill="currentColor"/></svg>',
  info:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5"/><circle cx="12" cy="8" r=".6" fill="currentColor"/></svg>',
  good:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="m8.3 12.3 2.7 2.7 4.8-5.4"/></svg>',
  none:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M8 12h8"/></svg>'
};
const HL_SEV_LBL = {doctor:"See a doctor", watch:"Watch", info:"Note", good:"Good"};

/* ---------- charts ---------- */
/* One small SVG per metric. Single series in the accent color; bars start at
   zero, heart-rate style values use dots on a fitted axis; the shaded band is
   your usual range. Over 45 days the columns become weekly averages so marks
   stay readable on a phone. Tap a column for its value. */
const hlCols = {};
function hlColsFor(h, mk, keys){
  const M = HL_M[mk], weekly = keys.length > 45, groups = [];
  if(weekly){ for(let e = keys.length; e > 0; e -= 7) groups.unshift(keys.slice(Math.max(0, e-7), e)); }
  else keys.forEach(k=>groups.push([k]));
  return groups.map(g=>{
    const ds = g.map(k=>h.days[k]).filter(Boolean), c = {k:g[0], k2:g[g.length-1], weekly:weekly};
    if(M.kind==="stack"){
      const both = ds.filter(d=>d.ae>0 && d.be>0);
      if(both.length){ c.a = hlMean(both.map(d=>d.ae)); c.b = hlMean(both.map(d=>d.be)); c.v = c.a+c.b; }
    }else if(M.kind==="range"){
      const hd = ds.filter(d=>d.hrn>0);
      if(hd.length){ c.lo = Math.min.apply(null, hd.map(d=>d.hrl)); c.hi = Math.max.apply(null, hd.map(d=>d.hrh)); c.v = hlMean(hd.map(d=>d.hra)); }
    }else{
      const vs = ds.map(M.get).filter(v=>v!=null);
      if(vs.length) c.v = hlMean(vs);
    }
    return c;
  });
}
function hlTicks(lo, hi, zero){
  if(zero) lo = 0;
  if(!(hi>lo)) hi = lo+1;
  const raw = (hi-lo)/3, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw/p;
  const st = (f<=1 ? 1 : f<=2 ? 2 : f<=2.5 ? 2.5 : f<=5 ? 5 : 10)*p;
  const a = Math.floor(lo/st)*st, b = Math.ceil(hi/st)*st, t = [];
  for(let v = a; v <= b+st/2; v += st) t.push(Math.round(v*100)/100);
  return t;
}
function hlChart(h, mk, keys, band){
  const M = HL_M[mk], cols = hlColsFor(h, mk, keys); hlCols[mk] = cols;
  const W = 320, HT = 136, L = 34, R = 6, T = 8, B = 20, pw = W-L-R, ph = HT-T-B, n = cols.length;
  const has = cols.filter(c=>c.v!=null);
  if(!has.length) return '<div class="empty">No readings in this period.</div>';
  let lo, hi;
  if(M.kind==="bar" || M.kind==="stack"){ lo = 0; hi = Math.max.apply(null, has.map(c=>c.v)); }
  else if(M.kind==="range"){ lo = Math.min.apply(null, has.map(c=>c.lo))-5; hi = Math.max.apply(null, has.map(c=>c.hi))+5; }
  else{ lo = Math.min.apply(null, has.map(c=>c.v)); hi = Math.max.apply(null, has.map(c=>c.v));
    if(band){ lo = Math.min(lo, band[0]); hi = Math.max(hi, band[1]); }
    const pad = Math.max((hi-lo)*0.15, mk==="spo" ? 1 : mk==="vo2"||mk==="rr" ? 0.5 : 2); lo -= pad; hi += pad; }
  const tk = hlTicks(lo, hi, M.kind==="bar" || M.kind==="stack"), y0 = tk[0], y1 = tk[tk.length-1];
  const Y = v => T + ph - (v-y0)/(y1-y0)*ph, cw = pw/n, X = i => L + cw*(i+0.5);
  const bw = Math.max(1.5, Math.min(18, cw-2));
  let s = '<svg class="hl-chart" viewBox="0 0 '+W+' '+HT+'" role="img" aria-label="'+esc(M.n)+' chart">';
  tk.forEach(v=>{ const y = Y(v).toFixed(1);
    s += '<line class="hl-grid" x1="'+L+'" x2="'+(W-R)+'" y1="'+y+'" y2="'+y+'"/>'
      + '<text class="hl-ax" x="'+(L-5)+'" y="'+(+y+3)+'" text-anchor="end">'+hlFmt(v, v%1 ? 1 : 0)+'</text>'; });
  if(band && M.kind!=="bar" && M.kind!=="stack"){
    const b0 = Math.max(Y(band[1]), T), b1 = Math.min(Y(band[0]), T+ph);
    if(b1>b0) s += '<rect class="hl-band" x="'+L+'" y="'+b0.toFixed(1)+'" width="'+pw+'" height="'+(b1-b0).toFixed(1)+'"/>';
  }
  s += '<rect class="hl-sel" x="-99" y="'+T+'" width="'+cw.toFixed(2)+'" height="'+ph+'" rx="3"/>';
  const top = (x, yTop, w, yBase, r) => { r = Math.min(r, w/2, Math.max(0, yBase-yTop));
    return 'M'+x.toFixed(2)+' '+yBase.toFixed(2)+'V'+(yTop+r).toFixed(2)+'Q'+x.toFixed(2)+' '+yTop.toFixed(2)+' '+(x+r).toFixed(2)+' '+yTop.toFixed(2)
      +'H'+(x+w-r).toFixed(2)+'Q'+(x+w).toFixed(2)+' '+yTop.toFixed(2)+' '+(x+w).toFixed(2)+' '+(yTop+r).toFixed(2)+'V'+yBase.toFixed(2)+'Z'; };
  if(M.kind==="bar"){
    cols.forEach((c,i)=>{ if(c.v==null) return; s += '<path class="hl-bar" d="'+top(X(i)-bw/2, Y(c.v), bw, Y(0), 3)+'"/>'; });
  }else if(M.kind==="stack"){
    cols.forEach((c,i)=>{ if(c.v==null) return;
      const yb = Y(c.b), gap = bw>4 ? 2 : 1;
      s += '<path class="hl-bar2" d="'+top(X(i)-bw/2, yb, bw, Y(0), 0)+'"/>';
      s += '<path class="hl-bar" d="'+top(X(i)-bw/2, Y(c.v), bw, yb-gap, 3)+'"/>'; });
  }else if(M.kind==="range"){
    cols.forEach((c,i)=>{ if(c.v==null) return;
      s += '<line class="hl-rng" x1="'+X(i).toFixed(2)+'" x2="'+X(i).toFixed(2)+'" y1="'+Y(c.hi).toFixed(1)+'" y2="'+Y(c.lo).toFixed(1)+'" style="stroke-width:'+Math.max(2, Math.min(8, bw)).toFixed(1)+'px"/>'
        + '<circle class="hl-dot" cx="'+X(i).toFixed(2)+'" cy="'+Y(c.v).toFixed(1)+'" r="'+(n>45?2:3)+'"/>'; });
  }else{
    let d = "", pen = false;
    cols.forEach((c,i)=>{ if(c.v==null){ pen = false; return; } d += (pen?"L":"M")+X(i).toFixed(2)+" "+Y(c.v).toFixed(1); pen = true; });
    s += '<path class="hl-line" d="'+d+'"/>';
    const r = n>31 ? 2.5 : 4;
    cols.forEach((c,i)=>{ if(c.v!=null) s += '<circle class="hl-dot" cx="'+X(i).toFixed(2)+'" cy="'+Y(c.v).toFixed(1)+'" r="'+r+'"/>'; });
  }
  const xl = n>2 ? [0, Math.floor((n-1)/2), n-1] : n===2 ? [0,1] : [0];
  xl.forEach((i,j)=>{ s += '<text class="hl-ax" x="'+X(i).toFixed(1)+'" y="'+(HT-5)+'" text-anchor="'+(n>2 ? (j===0?"start":j===2?"end":"middle") : "middle")+'">'+esc(hlDate(cols[i].k))+'</text>'; });
  cols.forEach((c,i)=>{ s += '<rect class="hl-hit" data-mk="'+mk+'" data-i="'+i+'" x="'+(L+cw*i).toFixed(2)+'" y="0" width="'+cw.toFixed(2)+'" height="'+(T+ph)+'"/>'; });
  return s + '</svg>';
}
function hlReadout(mk, i){
  const c = (hlCols[mk]||[])[i]; if(!c) return "";
  const M = HL_M[mk], u = hlUnit(mk);
  const when = c.weekly ? "Week of "+hlDate(c.k) : hlDate(c.k, {weekday:"short", month:"short", day:"numeric"});
  if(c.v==null) return when+" · no reading";
  const per = c.weekly && (M.kind==="bar" || M.kind==="stack") ? "/day" : "";
  if(M.kind==="stack") return when+" · "+hlFmt(c.v)+" kcal"+per+" ("+hlFmt(c.a)+" active + "+hlFmt(c.b)+" resting)";
  if(M.kind==="range") return when+" · "+hlFmt(c.lo)+"–"+hlFmt(c.hi)+" bpm, average "+hlFmt(c.v);
  return when+" · "+hlFmt(c.v, M.dp)+(u ? " "+u : "")+per;
}

/* ---------- rendering ---------- */
let hlBusy = null, hlErr = "", hlOpenRows = {};
function hlRange(){ const f = (typeof flagGet==="function") ? flagGet() : {}; return [7,30,0].indexOf(f.hlRange)>=0 ? f.hlRange : 30; }
const HL_HEART_PATH = "M100 172C42 128 4 98 4 56 4 25 27 4 56 4c19 0 34 10 44 25C110 14 125 4 144 4c29 0 52 21 52 52 0 42-38 72-96 116z";
function hlHeartSVG(empty){
  return '<svg class="pfh-svg" viewBox="0 0 200 178" aria-hidden="true"><defs>'
    + '<linearGradient id="pfhG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e8466e"/><stop offset="1" stop-color="#b01642"/></linearGradient></defs>'
    + (empty
      ? '<path d="'+HL_HEART_PATH+'" fill="#fdecf0" stroke="#e8466e" stroke-width="3" stroke-dasharray="7 6"/>'
      : '<path d="'+HL_HEART_PATH+'" fill="url(#pfhG)"/><ellipse cx="58" cy="44" rx="26" ry="15" fill="#fff" opacity=".16" transform="rotate(-28 58 44)"/>')
    + '</svg>';
}
function paintPfHealth(){
  const el = document.getElementById("pfHealth"); if(!el) return;
  const h = hlLoad();
  if(!h){
    el.classList.add("empty"); el.style.removeProperty("--beat");
    el.setAttribute("aria-label", "Health data: import your Apple Health export");
    el.innerHTML = '<span class="pfh-top"><span class="pfh-lbl">Health data</span><span class="pfh-chev">›</span></span>'
      + '<span class="pfh-heart">'+hlHeartSVG(true)+'<span class="pfh-center"><span class="pfh-add">Add your<br>Apple Health<br>data</span></span></span>'
      + '<span class="pfh-sub">Steps, calories burned and heart checks from your iPhone and Apple Watch</span>';
    return;
  }
  const a = hlHeadline(h), st = hlStatus(h, hlFindings(h));
  el.classList.remove("empty");
  /* the heart beats at your resting heart rate (no motion if reduce-motion is on) */
  if(a.rhr>30) el.style.setProperty("--beat", (60/a.rhr).toFixed(2)+"s"); else el.style.removeProperty("--beat");
  el.setAttribute("aria-label", "Health data. Daily average: "+hlFmt(a.kcal)+" "+a.kcalLbl+", "+hlFmt(a.steps)+" steps. Heart check: "+st.t+".");
  el.innerHTML = '<span class="pfh-top"><span class="pfh-lbl">Health data</span>'
    + '<span class="pfh-status s-'+st.cls+'">'+HL_ICO[st.cls]+esc(st.short)+'</span><span class="pfh-chev">›</span></span>'
    + '<span class="pfh-heart">'+hlHeartSVG(false)+'<span class="pfh-center">'
    + '<span class="pfh-stat"><b>'+hlFmt(a.kcal)+'</b><span>'+esc(a.kcalLbl)+'</span></span><i class="pfh-div"></i>'
    + '<span class="pfh-stat"><b>'+hlFmt(a.steps)+'</b><span>steps</span></span></span></span>'
    + '<span class="pfh-sub">Daily average · last '+a.days+' day'+(a.days===1?"":"s")+(a.rhr ? ' · resting '+hlFmt(a.rhr)+' bpm' : '')+'</span>';
}

function hlHowTo(){
  return '<ol class="hl-steps">'
    + '<li>Open the <b>Health</b> app on your iPhone.</li>'
    + '<li>Tap your picture (top right), then <b>Export All Health Data</b> › <b>Export</b>. It can take a few minutes.</li>'
    + '<li>Choose <b>Save to Files</b>.</li>'
    + '<li>Come back here, tap <b>Import</b> and pick <b>export.zip</b>.</li></ol>';
}
function hlMetricRow(h, mk, keys){
  const M = HL_M[mk], u = hlUnit(mk), vals = hlVals(h, keys, mk);
  if(!vals.length) return "";
  const all = hlVals(h, hlKeys(h, 0), mk);
  let val = hlMean(vals), sub = "";
  const band = all.length>=10 ? [hlPct(all, 0.1), hlPct(all, 0.9)] : null;
  if(M.kind==="range"){
    const ds = keys.map(k=>h.days[k]).filter(d=>d && d.hrn>0);
    sub = "Lowest "+hlFmt(Math.min.apply(null, ds.map(d=>d.hrl)))+", highest "+hlFmt(Math.max.apply(null, ds.map(d=>d.hrh)))+" bpm";
  }else if(band) sub = "Usual for you: "+hlFmt(band[0], M.dp)+"–"+hlFmt(band[1], M.dp);
  else sub = vals.length+" day"+(vals.length>1?"s":"")+" with readings";
  /* trend chip: last 7 days vs your earlier normal */
  let chip = "";
  const b = hlBase(h, mk);
  if(b && b.base!=null && b.recentN>=3){
    const dl = b.recent-b.base, rel = Math.abs(dl)/Math.max(1e-9, Math.abs(b.base));
    const min = {rhr:1, whr:1, hr:1, hrr:1, rr:0.3, spo:0.5, vo2:0.3}[mk];
    const flat = min!=null ? Math.abs(dl) < min : rel < 0.05;
    const dir = flat ? 0 : (dl>0 ? 1 : -1), tone = dir===0 || M.better===0 ? "flat" : (dir===M.better ? "up" : "down");
    const amt = (min!=null) ? hlFmt(Math.abs(dl), mk==="rr"||mk==="vo2" ? 1 : 0)+(u && u.length<5 ? " "+u : "") : Math.round(rel*100)+"%";
    chip = '<span class="hl-chip t-'+tone+'" title="Last 7 days vs your earlier average">'+(dir===0 ? "steady" : (dir>0?"▲ ":"▼ ")+amt)+'</span>';
  }
  let valTxt = hlFmt(val, M.dp), unitTxt = u+(M.kind==="bar"||M.kind==="stack" ? "/day" : "");
  if(mk==="wo"){
    /* a per-day average of workout minutes only counts days you trained; a count reads truer */
    const cnt = keys.reduce((a,k)=>a+((h.days[k]&&h.days[k].wo)||0), 0);
    valTxt = hlFmt(cnt); unitTxt = cnt===1 ? "workout" : "workouts"; chip = "";
    sub = "About "+hlFmt(val)+" min each"+(keys.length>=14 ? " · "+hlFmt(cnt/keys.length*7, 1)+" a week" : "");
  }
  const open = !!hlOpenRows[mk];
  let body = "";
  if(open){
    body = '<div class="hl-mbody"><div class="hl-read" data-read="'+mk+'">Tap a '+(keys.length>45?"week":"day")+' to see its value</div>'
      + hlChart(h, mk, keys, band);
    if(M.kind==="stack") body += '<div class="hl-key"><span><i class="k1"></i>Active</span><span><i class="k2"></i>Resting</span></div>';
    else if(band && M.kind!=="bar") body += '<div class="hl-key"><span><i class="kb"></i>Your usual range (8 in 10 days)</span></div>';
    if(keys.length>45) body += '<div class="hl-key"><span>Weekly averages</span></div>';
    if(mk==="wo" && (h.workouts||[]).length){
      const from = keys[0];
      const recent = h.workouts.filter(w=>w.d.slice(0,10)>=from).slice(-6).reverse();
      if(recent.length) body += '<div class="hl-wlist">'+recent.map(w=>'<div><span>'+esc(w.t)+'</span><span>'+esc(hlDate(w.d.slice(0,10)))+' · '+w.m+' min</span></div>').join("")+'</div>';
    }
    body += '<div class="hl-about">'+esc(M.about)+'</div></div>';
  }
  return '<div class="hl-m'+(open?" open":"")+'" data-m="'+mk+'">'
    + '<button class="hl-mhead" data-hl-toggle="'+mk+'" aria-expanded="'+open+'">'
    + '<span class="hl-mtx"><b>'+esc(M.n)+'</b><span>'+esc(sub)+'</span></span>'
    + '<span class="hl-mval"><b>'+valTxt+'</b><span>'+esc(unitTxt)+'</span></span>'
    + chip + '<span class="hl-mchev">›</span></button>' + body + '</div>';
}
function hlFuelCard(h, keys){
  const tot = hlVals(h, keys, "kcal");
  if(!tot.length) return "";
  const burn = hlMean(tot), maint = (S.goals && S.goals.maintenance>0) ? S.goals.maintenance : 0;
  const eaten = keys.filter(k=>S.days && S.days[k] && !isLocked(k) && dayHasData(S.days[k])).map(k=>totals(k).cal).filter(v=>v>0);
  const ate = hlMean(eaten);
  const row = (l, v, s) => '<div class="hl-frow"><span><b>'+l+'</b><span>'+s+'</span></span><b>'+v+'</b></div>';
  let note = "";
  if(maint>0){
    const gap = Math.round(burn-maint);
    note = Math.abs(gap) < 100
      ? "Apple's estimate and Fuel's maintenance agree within 100 kcal."
      : "Apple's estimate is "+hlFmt(Math.abs(gap))+" kcal "+(gap>0?"higher":"lower")+" than Fuel's. Wrist trackers can misjudge calorie burn by a lot, while Fuel's maintenance comes from how your weight actually moved with what you ate, so your calorie goal keeps using Fuel's number.";
  }else note = "Fuel will show its own maintenance here once you've set up your calorie goal.";
  return '<div class="card"><div class="cardttl"><b>Burn vs. Fuel</b></div>'
    + row("Apple Watch", hlFmt(burn)+" kcal", "calories burned per day, "+tot.length+" day"+(tot.length>1?"s":""))
    + (maint>0 ? row("Fuel maintenance", hlFmt(maint)+" kcal", "from your weigh-ins and food log") : "")
    + (ate ? row("You ate", hlFmt(ate)+" kcal", "per logged day, "+eaten.length+" day"+(eaten.length>1?"s":"")+" in this period") : "")
    + '<div class="hint">'+esc(note)+'</div></div>';
}
function renderHealth(){
  const box = document.getElementById("hlBody"); if(!box) return;
  if(hlBusy){
    box.innerHTML = '<div class="card hl-busy"><div class="cardttl"><b>Reading your export…</b></div>'
      + '<div class="gprog"><div class="gprogbar" id="hlProg" style="width:'+Math.round(hlBusy.pct*100)+'%"></div></div>'
      + '<div class="hint" id="hlProgTx">'+esc(hlBusy.tx||"Opening the file")+'</div>'
      + '<div class="hint">Keep Fuel open until this finishes. Big exports take a minute or two. Everything is read on this phone; nothing is uploaded.</div></div>';
    return;
  }
  const h = hlLoad();
  const err = hlErr ? '<div class="card hl-err">'+HL_ICO.watch+'<span>'+esc(hlErr)+'</span></div>' : "";
  if(!h){
    box.innerHTML = err + '<div class="card hl-intro">'
      + '<div class="pfh-heart sm">'+hlHeartSVG(true)+'</div>'
      + '<div class="cardttl"><b>Bring in your Apple Health data</b></div>'
      + '<div class="hint" style="margin-top:2px">Steps, calories burned, heart rate, HRV, sleep and the alerts your Apple Watch raised, checked against your own normal.</div>'
      + hlHowTo()
      + '<button class="hl-btn" data-hl-import="1">Import Apple Health export</button>'
      + '<div class="hint">Read on this phone only; nothing is uploaded. Re-import any time to update.</div></div>';
    return;
  }
  const n = hlRange(), keys = hlKeys(h, n), from = hlFrom(h), fs = hlFindings(h), st = hlStatus(h, fs);
  const ageDays = Math.round((new Date(todayStr()+"T12:00:00") - new Date((h.exportDate||"").slice(0,10)+"T12:00:00"))/864e5);
  let html = err;
  html += '<div class="segctl hl-seg" role="tablist">'
    + [[7,"7 days"],[30,"30 days"],[0,"All"]].map(o=>'<button class="segbtn'+(o[0]===n?" on":"")+'" role="tab" aria-selected="'+(o[0]===n)+'" data-hl-range="'+o[0]+'">'+o[1]+'</button>').join("")
    + '</div><div class="hl-span">'+esc(hlDate(keys[0]))+' – '+esc(hlDate(keys[keys.length-1]))+' · '+keys.length+' day'+(keys.length>1?"s":"")+(n===0 ? "" : ' · data from '+esc(hlDate(from)))+'</div>';
  if(ageDays>7) html += '<div class="card hl-err">'+HL_ICO.info+'<span>This export is from '+esc(hlDate((h.exportDate||"").slice(0,10)))+', '+ageDays+' days ago. <button class="linkbtn" data-hl-import="1">Import a fresh one</button> to bring it up to date.</span></div>';
  /* heart check first: what needs attention, then the detail */
  html += '<div class="card hl-check s-'+st.cls+'"><div class="hl-chhead"><span class="hl-chico">'+HL_ICO[st.cls]+'</span>'
    + '<span><b>Heart check: '+esc(st.t)+'</b><span>Last 7 days against your normal since '+esc(hlDate(from))+', plus your watch’s alerts</span></span></div>';
  if(fs.length) html += fs.map(f=>'<div class="hl-find"><span class="hl-sev s-'+f.sev+'">'+HL_ICO[f.sev]+esc(HL_SEV_LBL[f.sev])+'</span><b>'+esc(f.t)+'</b><p>'+esc(f.b)+'</p></div>').join("");
  else if(st.cls==="good") html += '<div class="hl-find"><p>Resting heart rate, heart rate variability, breathing rate, blood oxygen and your watch’s heart alerts all look normal for you.</p></div>';
  html += '<div class="hl-disc">Fuel looks for patterns; it can’t diagnose anything. Chest pain, fainting or severe shortness of breath: call emergency services.</div></div>';
  HL_SECTIONS.forEach(sec=>{
    const rows = sec.keys.map(mk=>hlMetricRow(h, mk, keys)).join("");
    if(!rows) return;
    html += '<div class="card hl-sec"><div class="cardttl"><b>'+esc(sec.t)+'</b>'+(sec.id==="heart" ? '<span class="hl-keytx">▲▼ last 7 days vs your normal</span>' : "")+'</div>'+rows+'</div>';
  });
  html += hlFuelCard(h, keys);
  const auto = !h.from || h.from===h.autoFrom;
  html += '<div class="card hl-data"><div class="cardttl"><b>Your data</b></div>'
    + '<label class="hl-from"><span><b>Count data from</b><span>'+(auto ? "Auto: your watch data looks steady from here" : "Set by you (auto would be "+esc(hlDate(h.autoFrom))+")")+'</span></span>'
    + '<input type="date" id="hlFrom" min="'+h.first+'" max="'+h.lastFull+'" value="'+from+'"></label>'
    + (auto ? "" : '<button class="linkbtn" data-hl-auto="1">Use auto-detected date</button>')
    + '<div class="hint">If your readings were off before a certain day (a new watch, wrong settings), move this date so averages and your “normal” only use good data.</div>'
    + '<div class="hl-meta">Export from '+esc(hlDate((h.exportDate||h.lastFull).slice(0,10), {month:"short", day:"numeric", year:"numeric"}))
    + ' · '+Object.keys(h.days).length+' days on file'+((h.sources||[]).length ? ' · '+esc(h.sources.join(", ")) : "")+'</div>'
    + '<button class="hl-btn" data-hl-import="1">Import a newer export</button>'
    + '<details class="hl-how"><summary>How to export from the Health app</summary>'+hlHowTo()+'</details>'
    + '<button class="linkbtn hl-clear" data-hl-clear="1">Remove health data from Fuel</button></div>';
  box.innerHTML = html;
}

/* ---------- import ---------- */
function hlErrText(e){
  const m = e && e.message;
  if(m==="nodecomp") return "This browser can't open zip files. In the Files app, tap export.zip to unzip it, then pick export.xml from the apple_health_export folder.";
  if(m==="noxml") return "Couldn't find export.xml inside that zip. Pick the export.zip the Health app saved.";
  if(m==="zip" || m==="zipmethod") return "That zip file couldn't be read. Try unzipping it in the Files app and picking export.xml instead.";
  if(m==="empty") return "That file has no steps, heart or activity data Fuel can use. Make sure it's the export from the Health app.";
  return "That doesn't look like an Apple Health export. Pick export.zip (or export.xml from inside it).";
}
async function hlImport(file){
  hlErr = ""; hlBusy = {pct:0, tx:"Opening "+(file.name||"the file")};
  renderHealth();
  try{
    const prev = hlLoad();
    const res = await hlReadExport(file, function(f, recs){
      hlBusy.pct = f;
      const bar = document.getElementById("hlProg"), tx = document.getElementById("hlProgTx");
      if(bar) bar.style.width = Math.round(f*100)+"%";
      if(tx) tx.textContent = Math.round(f*100)+"% · "+recs.toLocaleString()+" readings so far";
    });
    if(!res.isHealth || !Object.keys(res.days).length) throw new Error(res.isHealth ? "empty" : "bad");
    if(prev && prev.from) res.from = prev.from; /* keep a start date you chose */
    if(!hlSave(res)) throw new Error("storage");
  }catch(e){
    hlErr = (e && e.message==="storage") ? "Your phone's storage for Fuel is full, so the health data couldn't be saved." : hlErrText(e);
  }
  hlBusy = null;
  renderHealth();
  if(typeof curView!=="undefined" && curView==="profile") paintPfHealth();
  const v = document.querySelector(".view.active"); if(v && !hlErr) v.scrollTop = 0;
}

/* ---------- wiring ---------- */
(function(){
  if(typeof document==="undefined") return;
  const pf = document.getElementById("pfHealth");
  if(pf) pf.onclick = ()=>showView("health");
  const back = document.getElementById("healthBack");
  if(back) back.onclick = ()=>showView(viewReturn);
  const inf = document.getElementById("healthInfo");
  if(inf) inf.onclick = ()=>openInfo("health");
  const file = document.getElementById("hlFile");
  if(file) file.onchange = e=>{ const f = e.target.files && e.target.files[0]; e.target.value = ""; if(f) hlImport(f); };
  const box = document.getElementById("hlBody"); if(!box) return;
  box.addEventListener("click", function(e){
    const t = e.target;
    const imp = t.closest("[data-hl-import]");
    if(imp){ if(file && !hlBusy) file.click(); return; }
    const rg = t.closest("[data-hl-range]");
    if(rg){ if(typeof flagSet==="function") flagSet("hlRange", +rg.getAttribute("data-hl-range")); renderHealth(); return; }
    const tg = t.closest("[data-hl-toggle]");
    if(tg){ const mk = tg.getAttribute("data-hl-toggle"); hlOpenRows[mk] = !hlOpenRows[mk]; renderHealth(); return; }
    if(t.closest("[data-hl-auto]")){ const h = hlLoad(); if(h){ h.from = null; hlSave(h); renderHealth(); } return; }
    if(t.closest("[data-hl-clear]")){
      if(confirm("Remove your Apple Health data from Fuel? Your diary isn't touched, and you can import again any time.")){
        try{ localStorage.removeItem(HL_KEY); }catch(_){}
        hlErr = ""; hlOpenRows = {}; renderHealth();
      }
      return;
    }
    const hit = t.closest(".hl-hit");
    if(hit){
      const mk = hit.getAttribute("data-mk"), i = +hit.getAttribute("data-i");
      const rd = box.querySelector('[data-read="'+mk+'"]'); if(rd) rd.textContent = hlReadout(mk, i);
      const svg = hit.ownerSVGElement, sel = svg && svg.querySelector(".hl-sel");
      if(sel) sel.setAttribute("x", hit.getAttribute("x"));
    }
  });
  /* hover works the same as tap on a desktop browser */
  box.addEventListener("pointerover", function(e){
    if(e.pointerType==="touch") return;
    const hit = e.target.closest && e.target.closest(".hl-hit"); if(!hit) return;
    const mk = hit.getAttribute("data-mk"), rd = box.querySelector('[data-read="'+mk+'"]');
    if(rd) rd.textContent = hlReadout(mk, +hit.getAttribute("data-i"));
    const sel = hit.ownerSVGElement && hit.ownerSVGElement.querySelector(".hl-sel"); if(sel) sel.setAttribute("x", hit.getAttribute("x"));
  });
  box.addEventListener("change", function(e){
    if(e.target.id!=="hlFrom") return;
    const h = hlLoad(), v = e.target.value; if(!h || !v) return;
    h.from = (v===h.autoFrom) ? null : (v<h.first ? h.first : v>h.lastFull ? h.lastFull : v);
    hlSave(h); renderHealth();
  });
})();
