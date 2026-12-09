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
let hlAWAny = false;            /* does this export have watch-measured active calories at all? (set by hlDerive) */

/* Apple Health record types → short field names stored per day */
const HL_T_HR = "HKQuantityTypeIdentifierHeartRate";
const HL_T_SLEEP = "HKCategoryTypeIdentifierSleepAnalysis";
const HL_T_STAND = "HKCategoryTypeIdentifierAppleStandHour";
const HL_T_MASS = "HKQuantityTypeIdentifierBodyMass";
const HL_T_FAT = "HKQuantityTypeIdentifierBodyFatPercentage";
const HL_T_HT = "HKQuantityTypeIdentifierHeight";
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
/* 2026.12.02-ae: bumps whenever the export is written or removed (here, by a backup restore or
   erase via resetSideCaches, or in another tab), so readers that keep the parsed export (the
   Workout panel, the diary's live burn) re-read it only then. They used to read and compare the
   whole export (~150 KB) on every call: 128 times per diary draw, 391 per Progress draw. */
let hlRev = 0;
function hlTouch(){ hlRev++; }
if(typeof window!=="undefined" && window.addEventListener) window.addEventListener("storage", e=>{ if(!e.key || e.key===HL_KEY) hlRev++; });
function hlLoad(){
  try{
    const o = JSON.parse(localStorage.getItem(HL_KEY) || "null");
    if(!o || !o.days || typeof o.days!=="object" || !Object.keys(o.days).length) return null;
    hlDerive(o);
    return o;
  }catch(e){ return null; }
}
function hlSave(h){
  const out = {v:h.v||1, days:h.days, events:h.events||[], workouts:h.workouts||[], exportDate:h.exportDate||"",
    imported:h.imported||0, sources:h.sources||[], from:h.from||null, me:h.me||null, ht:h.ht||0, synced:h.synced||null};
  let keep = HL_KEEP;
  for(;;){
    try{ localStorage.setItem(HL_KEY, JSON.stringify(out)); hlRev++; return true; }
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
  /* calories count only on days a watch measured them, when there are any (see HL_M.kcal) */
  hlAWAny = ks.some(k=>h.days[k].aw);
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
/* ---------- today, live (2026.12.02-ac) ----------
   An export made today carries today up to the minute it was made: the rings so far
   and every reading until then. Averages and heart checks still use full days only;
   today shows as "so far", with a pace for the whole day.
   Pace: active calories so far, plus what the rest of a usual day adds (your average
   on days without a workout, spread over 7 AM – 10 PM, the hours most moving happens),
   plus resting calories for the hours left. Your maintenance already counts a usual
   day's moving, so only the part above your usual active calories is extra. */
const HL_WAKE = [7, 22];
function hlToday(h){
  if(!h || !h.exportDate || typeof todayStr!=="function") return null;
  const ds = h.exportDate.slice(0,10);
  if(ds!==todayStr()) return null;
  const d = h.days[ds] || {}, wos = (h.workouts||[]).filter(w=>w && w.d && w.d.slice(0,10)===ds);
  if(!(d.st>0 || d.ae>0 || d.be>0 || d.ex>0) && !wos.length) return null;
  const hrs = Math.min(24, (+h.exportDate.slice(11,13)||0) + (+h.exportDate.slice(14,16)||0)/60);
  const keys = hlKeys(h, 30).filter(k=>k<ds);
  const watch = !!d.aw || !hlAWAny; /* calories count only when a watch measured them (see HL_M.kcal) */
  const aeAll = hlVals(h, keys, "ae"), tot = hlVals(h, keys, "kcal");
  const quiet = keys.map(k=>h.days[k]).filter(x=>x && !(x.wo>0) && HL_M.ae.get(x)!=null).map(x=>x.ae);
  const usualA = aeAll.length>=5 ? hlMean(aeAll) : null, baseA = quiet.length>=5 ? hlMean(quiet) : usualA;
  const left = Math.max(0, Math.min(1, (HL_WAKE[1]-hrs)/(HL_WAKE[1]-HL_WAKE[0])));
  const out = {ds, hrs, at:fmtClock(hrs*60), st:d.st||0, ex:d.ex||0, wos, watch,
    ae:watch && d.ae>0 ? d.ae : null, be:watch && d.be>0 ? d.be : null,
    usualA, paceA:null, extra:0, usual:tot.length>=5 ? hlMean(tot) : null, pace:null};
  if(out.ae!=null && usualA!=null){
    out.paceA = out.ae + baseA*left;
    const x = out.paceA - usualA;
    out.extra = x >= 50 ? Math.round(x/10)*10 : 0; /* under 50 kcal is noise in a wrist estimate */
    const beAvg = hlMean(keys.map(k=>h.days[k]).filter(x=>x && x.be>0 && (x.aw || !hlAWAny)).map(x=>x.be));
    if(out.be!=null && beAvg) out.pace = out.paceA + out.be + beAvg*(24-hrs)/24;
  }
  return out;
}
/* the diary's copy: parsed once per import (shares the Workout panel's cache) */
function hlLive(){
  const h = typeof woHealth==="function" ? woHealth() : hlLoad();
  return h ? hlToday(h) : null;
}

/* ---------- parsing ---------- */
function hlNum(s){ const v = parseFloat(s); return isFinite(v) ? v : NaN; }
function hlAttr(buf, name, from, to){
  const k = buf.indexOf(" "+name+"=\"", from);
  if(k<0 || k>to) return null;
  const s = k+name.length+3, e = buf.indexOf("\"", s);
  return (e<0 || e>to) ? null : buf.slice(s, e);
}
/* "2025-12-07" → "2025-12-08" (by the calendar, so a clock change can't skip or repeat a day) */
function hlNextDay(d){ return new Date(Date.UTC(+d.slice(0,4), +d.slice(5,7)-1, +d.slice(8,10)+1)).toISOString().slice(0,10); }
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
  const add = {}, avg = {}, hr = {}, sleep = {}, bed = {}, stand = {}, act = {}, wo = {}, woSeen = {}, srcs = {};
  const events = [], wlist = [], mass = {}, fat = {}, me = {dob:"", sex:""}, aeW = {};
  let carry = "", exportDate = "", cur = null, recs = 0, any = false, height = null, curWo = null;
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
      bump(add[k] || (add[k] = {}), s.slice(0,13), src, v); srcs[src] = 1; recs++;
      if(k==="ae" && !/iphone|ipad/i.test(src)) aeW[s.slice(0,10)] = 1; /* a watch (any brand) measured this day's active calories */
      return;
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
      /* 2026.12.08-b: a sample belongs to the night it starts in, and from 6 pm that's the night that ends
         the next morning. watchOS writes one sample per sleep stage; keyed by their end, the stages
         before midnight went to the night before (8 h read 6.67 h, and bedtime 11:50 PM for 10:30). */
      const sd = s.slice(0,10), hh = +s.slice(11,13) + (+s.slice(14,16))/60;
      const night = hh>=18 ? hlNextDay(sd) : sd, src = hlAttr(buf, "sourceName", i, j) || "?";
      bump(sleep, night, src, mins);
      /* 2026.12.04-f: when you fell asleep, as clock hours on the night's scale (23.5 = 11:30 pm,
         24.5 = 12:30 am), so the Drinks panel can time caffeine and alcohol from your own bedtime.
         Only 6 pm to 6 am counts: an afternoon nap isn't a bedtime. */
      const at = sd===night ? 24+hh : (sd<night && hlMs(e)-hlMs(s) < 864e5 ? hh : NaN);
      if(at>=18 && at<=30){ const o = bed[night] || (bed[night] = {}); if(!(o[src]<=at)) o[src] = at; }
      recs++; return;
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
      return;
    }
    /* 2026.11.30-d: body measurements — the same inputs your goal formula uses.
       A smart scale (RENPHO and others) writes weight and body fat here. */
    if(type===HL_T_MASS || type===HL_T_FAT || type===HL_T_HT){
      const s = hlAttr(buf, "startDate", i, j), u = hlAttr(buf, "unit", i, j);
      let v = hlNum(hlAttr(buf, "value", i, j));
      if(!s || !(v>0)) return;
      if(type===HL_T_HT){
        v = u==="cm" ? v/2.54 : u==="m" ? v*39.3701 : u==="ft" ? v*12 : v; /* → inches */
        if(v>36 && v<100 && (!height || s>height.s)) height = {s:s, v:v};
        recs++; return;
      }
      const day = s.slice(0,10), hm = s.slice(11,16);
      if(type===HL_T_MASS){
        v = u==="kg" ? v*2.20462 : u==="g" ? v/453.592 : u==="st" ? v*14 : v; /* → lb */
        if(!(v>50 && v<700)) return;
        const o = mass[day];
        if(!o || hm<o.t) mass[day] = {t:hm, v:v}; /* the day's first reading = its morning weigh-in */
      }else{
        if(u==="%" && v<=1) v *= 100;
        if(!(v>2 && v<70)) return;
        const o = fat[day];
        if(!o || hm<o.t) fat[day] = {t:hm, v:v};
      }
      recs++;
    }
  }
  function workout(buf, i, j){
    curWo = null;
    const s = hlAttr(buf, "startDate", i, j); if(!s) return;
    const key = s.slice(0,16); if(woSeen[key]) return; woSeen[key] = 1;
    let m = hlNum(hlAttr(buf, "duration", i, j));
    const du = hlAttr(buf, "durationUnit", i, j);
    if(du==="s") m /= 60; else if(du==="hr") m *= 60;
    if(!(m>0)) m = (hlMs(hlAttr(buf, "endDate", i, j)) - hlMs(s))/60000;
    if(!(m>0 && m<1440)) m = 0;
    const day = s.slice(0,10), o = wo[day] || (wo[day] = {n:0, m:0});
    o.n++; o.m += m; recs++;
    const w = {d:key, t:hlWoName(hlAttr(buf, "workoutActivityType", i, j)), m:Math.round(m)};
    /* 2026.12.02-i: calories and distance for the diary's Workout panel. Older exports put
       them on the Workout tag; newer ones in WorkoutStatistics children (read below). */
    let k = hlNum(hlAttr(buf, "totalEnergyBurned", i, j));
    if(k>0){ if(hlAttr(buf, "totalEnergyBurnedUnit", i, j)==="kJ") k /= 4.184; w.k = Math.round(k); }
    const di = hlNum(hlAttr(buf, "totalDistance", i, j));
    if(di>0) w.km = Math.round(hlConv("di", di, hlAttr(buf, "totalDistanceUnit", i, j))*100)/100;
    wlist.push(w);
    if(buf.charCodeAt(j-1)!==47) curWo = w; /* not self-closing: statistics follow */
  }
  function woStat(buf, i, j){
    const ty = hlAttr(buf, "type", i, j) || "";
    if(ty==="HKQuantityTypeIdentifierActiveEnergyBurned"){
      let v = hlNum(hlAttr(buf, "sum", i, j));
      if(v>0){ if(hlAttr(buf, "unit", i, j)==="kJ") v /= 4.184; curWo.k = Math.round(v); }
    }else if(ty===HL_T_HR){
      const a = hlNum(hlAttr(buf, "average", i, j)), x = hlNum(hlAttr(buf, "maximum", i, j));
      if(a>20 && a<260) curWo.h = Math.round(a);
      if(x>20 && x<260) curWo.hx = Math.round(x);
    }else if(ty.indexOf("Distance")>=0){
      const v = hlNum(hlAttr(buf, "sum", i, j));
      if(v>0) curWo.km = Math.round(hlConv("di", v, hlAttr(buf, "unit", i, j))*100)/100;
    }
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
    if(c===47){ if(cur && buf.startsWith("/Record", i+1)){ events.push(cur); cur = null; } else if(curWo && buf.startsWith("/Workout>", i+1)) curWo = null; return; } /* / */
    if(c===77){                                                                              /* M */
      if(buf.startsWith("Me ", i+1)){ /* the Health app's own profile: birthday and sex */
        me.dob = hlAttr(buf, "HKCharacteristicTypeIdentifierDateOfBirth", i, j) || "";
        me.sex = hlAttr(buf, "HKCharacteristicTypeIdentifierBiologicalSex", i, j) || "";
        return;
      }
      if(cur && buf.startsWith("MetadataEntry ", i+1) && hlAttr(buf, "key", i, j)==="HKHeartRateEventThreshold"){
        const v = hlNum(hlAttr(buf, "value", i, j)); if(v>0) cur.th = Math.round(v);
      }
      return;
    }
    if(c===87){ if(buf.startsWith("Workout ", i+1)) workout(buf, i, j); else if(curWo && buf.startsWith("WorkoutStatistics ", i+1)) woStat(buf, i, j); return; } /* W */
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
    /* Activity summaries are Apple's rings. With an Apple Watch they are the
       watch's own de-duplicated totals and win. Without one (2026.11.30-e, a
       Fitbit/Google Health and Zepp export) the Move ring is the iPhone's
       estimate alone — 326 kcal on a day the watch measured 1,180 — and the
       Exercise and Stand rings are always 0. So: no Apple Watch rings → the
       larger of ring and per-hour best source, and 0-minute rings are ignored. */
    const appleRings = !!add.ex || Object.keys(stand).length>0;
    for(const day in act){
      const a = act[day]; if(!(a.ae>0 || a.ex>0 || a.sh>0)) continue;
      const d = D(day);
      if(a.ae>0) d.ae = appleRings ? a.ae : Math.max(d.ae||0, a.ae);
      if(appleRings){ if(a.ex>=0) d.ex = a.ex; if(a.sh>=0) d.sh = a.sh; }
      else{ if(a.ex>0) d.ex = a.ex; if(a.sh>0) d.sh = a.sh; }
      if(a.mg>0) d.mg = a.mg;
    }
    for(const day in aeW) if(days[day]) days[day].aw = 1;
    for(const day in stand){ const d = D(day); if(d.sh==null){ let b = 0; for(const s in stand[day]) b = Math.max(b, stand[day][s]); d.sh = b; } }
    for(const day in hr){ const o = hr[day], d = D(day); d.hrn = o.n; d.hra = o.s/o.n; d.hrl = o.lo; d.hrh = o.hi; }
    for(const k in avg) for(const day in avg[k]){ const o = avg[k][day]; D(day)[k] = o.s/o.n; }
    /* under 2 hours is a fragment the watch synced (0.3 h on a real export), not a night's sleep */
    for(const day in sleep){ let b = 0, src = ""; for(const s in sleep[day]) if(sleep[day][s]>b){ b = sleep[day][s]; src = s; }
      if(b>=120){ D(day).slp = b/60; if(bed[day] && bed[day][src]!=null) D(day).bed = bed[day][src]; } }
    for(const day in wo){ const d = D(day); d.wo = wo[day].n; d.wom = wo[day].m; }
    for(const day in mass){ const d = D(day); d.bm = mass[day].v; d.bmt = mass[day].t; }
    for(const day in fat) D(day).bf = fat[day].v;
    const DP = {st:0, ae:0, be:0, mg:0, ex:0, sh:0, fl:0, di:2, hrn:0, hra:1, hrl:0, hrh:0, rhr:1, whr:1, hrv:1, vo2:1, hrr:1, rr:1, spo:1, afb:1, slp:2, bed:2, wo:0, wom:0, bm:1, bf:1};
    for(const day in days){ const d = days[day]; for(const k in d) if(k!=="bmt") d[k] = r(d[k], DP[k]==null ? 1 : DP[k]); }
    const ks = Object.keys(days).sort();
    ks.slice(0, Math.max(0, ks.length-HL_KEEP)).forEach(k=>{ delete days[k]; });
    const keep0 = Object.keys(days).sort()[0] || "";
    events.sort((a,b)=>a.d<b.d?-1:1);
    wlist.sort((a,b)=>a.d<b.d?-1:1);
    return {v:2, days:days, events:events.filter(e=>e.d.slice(0,10)>=keep0), workouts:wlist.slice(-300), /* 2026.12.02-i: was 40; the Workout panel reads them by day */
      exportDate:exportDate, imported:Date.now(), sources:Object.keys(srcs).slice(0,8), recs:recs, isHealth:any||!!exportDate,
      me:(me.dob || me.sex) ? me : null, ht:height ? r(height.v, 1) : 0};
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
/* 2026.11.30-b layout pass. What the research said, and where it shows up:
   - Summary first, details on demand (health.gov Health Literacy Online; Oura's
     "top stories" Today tab; Apple Health's Summary → data-type pages): the page
     opens on the heart check, then compact tiles; a tile opens a detail page.
   - Cards are snapshots you tap for more (NN/g). Compact charts stay static;
     the interactive chart lives on the bigger detail page (Apple, WWDC22 Swift
     Charts design session).
   - One color per category, the way Apple Health does it: heart red, activity
     amber, sleep blue (validated for color-blind separation and 3:1 contrast).
     Text stays in ink; color marks the icon and the chart.
   - Plain language: short sentences, the number first, one "what to do" line,
     medical words defined in brackets the first time (health.gov). */
function hlMetric(){ return (typeof wIsMet==="function" && wIsMet()); }
const HL_CAT = {
  heart:{t:"Heart", c:"#e0245e", ico:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.6S3.6 15 3.6 9.4A4.7 4.7 0 0 1 12 6.6a4.7 4.7 0 0 1 8.4 2.8c0 5.6-8.4 11.2-8.4 11.2z"/></svg>'},
  act:{t:"Activity", c:"#c97000", ico:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13.5 2.5s.9 3.2-1.6 6c-1.6 1.8-3.9 3.4-3.9 6.8a5.9 5.9 0 0 0 11.8.3c0-3.1-1.6-4.6-2.4-5.6.1 1.6-.5 2.9-1.6 3.4.4-3.9-.6-7.6-2.3-10.9z"/></svg>'},
  sleep:{t:"Sleep & breathing", c:"#2f74e0", ico:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.5 14.6A8.6 8.6 0 0 1 9.4 3.5a8.6 8.6 0 1 0 11.1 11.1z"/></svg>'}
};
const HL_M = {
  /* Heart */
  hra:{n:"Heart rate", cat:"heart", u:"bpm", dp:0, kind:"range", better:0, get:d=>(d.hrn>=HL_WORN && d.hra>0)?d.hra:null,
    what:"Your average heart rate each day, with that day's lowest and highest.",
    good:"Lows usually come from sleep and highs from exercise."},
  rhr:{n:"Resting heart rate", cat:"heart", u:"bpm", dp:0, kind:"dot", better:-1, get:d=>d.rhr>0?d.rhr:null,
    what:"Your heart rate while you're calm and still.",
    norm:"60–100 bpm for adults (American Heart Association). Fit people often run lower.",
    good:"Watch for a rise of 5 bpm or more that lasts several days."},
  hrv:{n:"Heart rate variability", short:"HRV", cat:"heart", u:"ms", dp:0, kind:"dot", better:1, get:d=>d.hrv>0?d.hrv:null,
    what:"How much the time between heartbeats changes. Higher usually means you're well recovered.",
    norm:"It varies a lot from person to person, so compare it only with your own.",
    good:"A drop of 20% or more for days often follows poor sleep, stress, alcohol or illness."},
  whr:{n:"Walking heart rate", cat:"heart", u:"bpm", dp:0, kind:"dot", better:-1, get:d=>d.whr>0?d.whr:null,
    what:"Your average heart rate during everyday walking.",
    good:"It drifts down as your fitness improves."},
  vo2:{n:"Cardio fitness", cat:"heart", u:"VO₂ max", dp:1, kind:"dot", better:1, get:d=>d.vo2>0?d.vo2:null,
    what:"Apple's estimate of VO₂ max (how well your body uses oxygen), from outdoor walks, runs and hikes.",
    norm:"The Health app rates it from Low to High for your age and sex (Heart › Cardio Fitness)."},
  hrr:{n:"Heart rate recovery", short:"Recovery", cat:"heart", u:"bpm", dp:0, kind:"dot", better:1, get:d=>d.hrr>0?d.hrr:null,
    what:"How many beats your heart rate drops in the first minute after a workout.",
    norm:"Bigger is better. A drop of 12 or less is linked with higher heart risk.",
    good:"It's measured as a workout ends, so a cool-down changes the number."},
  /* Activity */
  st:{n:"Steps", cat:"act", u:"steps", dp:0, kind:"bar", better:1, get:d=>d.st>0?d.st:null,
    what:"Steps from your iPhone and watch.",
    good:"When both count the same walk, each hour keeps the bigger count, so nothing is counted twice."},
  /* 2026.11.30-e: a day without a watch has only the iPhone's guess at active
     calories (~150 kcal on an 18,000-step day), so when the export has watch
     calories at all, phone-only days are left out of every calorie average */
  kcal:{n:"Calories burned", short:"Burned", cat:"act", u:"kcal", dp:0, kind:"stack", better:0, get:d=>(d.ae>0 && d.be>0 && (d.aw || !hlAWAny))?d.ae+d.be:null,
    what:"Active calories (moving) plus resting calories (what your body uses at rest), from your watch and iPhone. Days without your watch are left out, since the phone alone misses most of your movement.",
    good:"Watch estimates can be off. See Burn vs. Fuel on the Health page."},
  ae:{n:"Active calories", cat:"act", u:"kcal", dp:0, kind:"bar", better:1, get:d=>(d.ae>0 && (d.aw || !hlAWAny))?d.ae:null,
    what:"Calories burned by moving and exercise."},
  ex:{n:"Exercise", cat:"act", u:"min", dp:0, kind:"bar", better:1, get:d=>(d.ex!=null && (d.ex>0 || d.hrn>=HL_WORN))?d.ex:null,
    what:"Minutes of brisk activity or harder (your Exercise ring).",
    norm:"150 minutes a week, about 22 a day (US activity guidelines)."},
  sh:{n:"Stand hours", short:"Stand", cat:"act", u:"hr", dp:0, kind:"bar", better:1, get:d=>d.sh>0?d.sh:null,
    what:"Hours in which you stood and moved for at least a minute (your Stand ring).",
    norm:"Apple's default goal is 12 hours."},
  wo:{n:"Workouts", cat:"act", u:"min", dp:0, kind:"bar", better:1, get:d=>d.wom>0?d.wom:null,
    what:"Workouts recorded by the Workout app or other fitness apps."},
  di:{n:"Distance", cat:"act", u:"", dp:1, kind:"bar", better:1, get:d=>d.di>0?(hlMetric()?d.di:d.di/1.609344):null,
    what:"Walking and running distance from your iPhone and watch."},
  fl:{n:"Flights climbed", short:"Flights", cat:"act", u:"floors", dp:0, kind:"bar", better:1, get:d=>d.fl>0?d.fl:null,
    what:"Flights of stairs climbed, about 10 feet each."},
  /* Sleep & breathing */
  slp:{n:"Sleep", cat:"sleep", u:"hr", dp:1, kind:"bar", better:1, get:d=>d.slp>0?d.slp:null,
    what:"Time asleep. Time in bed awake doesn't count.",
    norm:"Adults need 7 hours or more (CDC)."},
  rr:{n:"Breathing rate", cat:"sleep", u:"br/min", dp:1, kind:"dot", better:0, get:d=>d.rr>0?d.rr:null,
    what:"Breaths per minute while you sleep.",
    norm:"Usually very steady. A rise above your normal can come with illness."},
  spo:{n:"Blood oxygen", cat:"sleep", u:"%", dp:0, kind:"dot", better:0, get:d=>d.spo>0?d.spo:null,
    what:"How much oxygen your blood carries, read at the wrist.",
    norm:"95–100% is normal.",
    good:"A loose band reads low. Look at the trend, not one reading."}
};
const HL_SECTIONS = [
  {id:"heart", keys:["hra","rhr","hrv","whr","vo2","hrr"]},
  {id:"act", keys:["st","kcal","ex","sh","wo","di","fl"]},
  {id:"sleep", keys:["slp","rr","spo"]}
];
function hlDistU(){ return hlMetric() ? "km" : "mi"; }
function hlUnit(mk){ return mk==="di" ? hlDistU() : HL_M[mk].u; }
function hlPerDay(mk){ const k = HL_M[mk].kind; return k==="bar" || k==="stack"; }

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
/* your usual range: where 8 of 10 days fall since the start date */
function hlBand(h, mk){ const all = hlVals(h, hlKeys(h, 0), mk); return all.length>=10 ? [hlPct(all, 0.1), hlPct(all, 0.9)] : null; }
/* the profile heart: total burn (or active if resting energy is missing), steps, and average heart rate for the beat */
function hlHeadline(h){
  const keys = hlKeys(h, 30), tot = hlVals(h, keys, "kcal"), act = hlVals(h, keys, "ae"), st = hlVals(h, keys, "st");
  const useTot = tot.length >= Math.max(1, act.length*0.5);
  return {days:keys.length, kcal:useTot ? hlMean(tot) : hlMean(act), kcalN:useTot ? tot.length : act.length, kcalLbl:useTot ? "kcal burned" : "active kcal", steps:hlMean(st),
    hr:hlMean(hlVals(h, keys, "hra")), rhr:hlMean(hlVals(h, hlKeys(h, 7), "rhr"))};
}
/* ---------- connections: Apple Health ⇄ your profile and goal (2026.11.30-d) ----------
   Fuel's goal has one source: the formula on your profile (sex, age, height,
   weight, activity). Apple Health already knows most of those, so the export
   offers them, and you choose. Nothing changes your goal without a tap. */
function hlAgeFromDob(dob){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(dob||"")) return null;
  const t = new Date(todayStr()+"T12:00:00"), y = +dob.slice(0,4), m = +dob.slice(5,7)-1, d = +dob.slice(8,10);
  let last = new Date(t.getFullYear(), m, d, 12);
  if(last > t) last = new Date(t.getFullYear()-1, m, d, 12);
  const age = last.getFullYear() - y;
  if(!(age>=10 && age<=100)) return null;
  const ds = last.getFullYear()+"-"+String(last.getMonth()+1).padStart(2,"0")+"-"+String(last.getDate()).padStart(2,"0");
  return {age:age, asOf:ds}; /* asOf = your last birthday, so the age ticks up on the right day */
}
function hlHt(inches, met){
  if(met) return Math.round(inches*2.54)+" cm";
  const t = Math.round(inches); return Math.floor(t/12)+"′ "+(t%12)+"″";
}
function hlLatest(h, field, withinDays){
  const ks = Object.keys(h.days).sort(), cut = withinDays ? addDays(h.lastFull, -withinDays) : "";
  for(let i = ks.length-1; i>=0; i--){ const d = h.days[ks[i]]; if(ks[i]<cut) break; if(d[field]>0) return {d:ks[i], v:d[field]}; }
  return null;
}
/* profile fields where Apple Health has a value that Fuel is missing or disagrees with */
function hlProfileDiff(h){
  if(!h || typeof S==="undefined" || !S.goals) return [];
  const p = S.goals.profile || {}, met = p.units==="met", out = [], me = h.me || {};
  const sx = /Female/.test(me.sex||"") ? "f" : /Male/.test(me.sex||"") ? "m" : "";
  const cs = p.sex==="male" ? "m" : p.sex==="female" ? "f" : (p.sex||"");
  if(sx && sx!==cs) out.push({k:"sex", label:"Sex", cur:cs ? (cs==="f" ? "Female" : "Male") : "", show:sx==="f" ? "Female" : "Male", val:sx, on:!cs});
  const ag = hlAgeFromDob(me.dob), ca = typeof effAge==="function" ? effAge(p) : (p.age||0);
  if(ag && ag.age!==ca) out.push({k:"age", label:"Age", cur:ca ? ca+" yrs" : "", show:ag.age+" yrs", val:ag, on:!ca});
  if(h.ht>0 && !(p.heightIn>0 && Math.abs(p.heightIn-h.ht)<0.5)) out.push({k:"height", label:"Height", cur:p.heightIn>0 ? hlHt(p.heightIn, met) : "", show:hlHt(h.ht, met), val:h.ht, on:!(p.heightIn>0)});
  const bf = hlLatest(h, "bf", 30);
  if(bf && !(p.bodyFat>0 && Math.abs(p.bodyFat-bf.v)<1)) out.push({k:"bodyFat", label:"Body fat", cur:p.bodyFat>0 ? p.bodyFat+"%" : "", show:bf.v+"% · "+hlDate(bf.d), val:bf.v, on:false,
    note:"Switches your formula to Katch-McArdle (based on lean mass). Scale body fat can be off by several points."});
  return out;
}
/* morning scale readings Fuel doesn't have yet (one per day, taken before noon) */
function hlWeighIns(h){
  if(!h || typeof S==="undefined") return [];
  const have = {}; (S.weights||[]).forEach(w=>{ have[w.d] = 1; });
  return Object.keys(h.days).sort().filter(k=>{ const d = h.days[k]; return d.bm>0 && !have[k] && (!d.bmt || d.bmt<"12:00"); })
    .map(k=>({d:k, w:h.days[k].bm}));
}
/* activity level measured by the watch: total burn ÷ resting burn on days it was worn,
   matched to the nearest of the formula's activity multipliers */
function hlActFit(h){
  if(!h || typeof ACT_TIERS==="undefined") return null;
  const k30 = hlKeys(h, 30), keys = k30.filter(k=>{ const d = h.days[k]; return d && HL_M.kcal.get(d)!=null && (d.aw || (d.hrn||0)>=HL_WORN); });
  if(keys.length<7) return null;
  const pal = hlMean(keys.map(k=>(h.days[k].be+h.days[k].ae)/h.days[k].be));
  let best = ACT_TIERS[0]; ACT_TIERS.forEach(t=>{ if(Math.abs(t.pal-pal) < Math.abs(best.pal-pal)) best = t; });
  const wo = k30.reduce((a,k)=>a+((h.days[k]&&h.days[k].wo)||0), 0);
  return {pal:pal, tier:best, n:keys.length, woWk:wo/k30.length*7};
}
/* applies what you ticked: profile fields, then weigh-ins, then one goal recalculation */
function hlApplyProfile(picks, weights){
  const p = S.goals.profile;
  picks.forEach(it=>{
    if(it.k==="sex") p.sex = it.val;
    else if(it.k==="age"){ p.age = it.val.age; p.ageAsOf = it.val.asOf; }
    else if(it.k==="height") p.heightIn = it.val;
    else if(it.k==="bodyFat") p.bodyFat = Math.round(it.val*10)/10;
  });
  let newest = null;
  (weights||[]).forEach(w=>{ S.weights.push({d:w.d, w:Math.round(w.w*10)/10}); if(!newest || w.d>newest.d) newest = w; });
  p.updatedAt = todayStr();
  if(newest) syncWeightFromLog(Math.round(newest.w*10)/10, newest.d); /* sets profile weight from the latest weigh-in and recalculates */
  else commitGoals("apple-health");
  const h = hlLoad(); if(h){ h.synced = {at:todayStr(), n:picks.length+(weights||[]).length}; hlSave(h); }
}
/* "seen in your data": things from your own logs that commonly move these signals */
function hlContext(h){
  const out = [], keys = hlKeys(h, 7);
  if(typeof S!=="undefined" && S.days && typeof alcData==="function"){
    const drinks = keys.filter(k=>S.days[k] && alcData(S.days[k]).std>0);
    if(drinks.length) out.push("Drinks logged on "+drinks.slice(-3).map(k=>hlDate(k)).join(", "));
  }
  const sl = hlVals(h, keys, "slp");
  if(sl.length>=3 && hlMean(sl)<6.5) out.push("Sleep averaged "+hlFmt(hlMean(sl), 1)+" hours a night");
  const b = hlBase(h, "wo");
  const woNow = keys.reduce((a,k)=>a+((h.days[k]&&h.days[k].wom)||0), 0);
  const all = hlKeys(h, 0), woAvgWk = all.length>=21 ? all.reduce((a,k)=>a+((h.days[k]&&h.days[k].wom)||0), 0)/all.length*7 : 0;
  if(b && woAvgWk>0 && woNow > woAvgWk*1.4) out.push("More training than usual ("+hlFmt(woNow)+" workout minutes vs about "+hlFmt(woAvgWk)+")");
  return out;
}
/* trend: last 7 days vs your normal, as words + a tone (good / bad / flat) */
function hlTrend(h, mk){
  const M = HL_M[mk], u = hlUnit(mk), b = hlBase(h, mk);
  if(!b || b.base==null || b.recentN<3 || mk==="wo") return null;
  const dl = b.recent-b.base, rel = Math.abs(dl)/Math.max(1e-9, Math.abs(b.base));
  const abs = {rhr:1, whr:1, hra:1, hrr:1, rr:0.3, spo:0.5, vo2:0.3}[mk];
  const flat = abs!=null ? Math.abs(dl) < abs : rel < 0.05;
  if(flat) return {txt:"Steady", tone:"flat", dir:0, b:b};
  const dir = dl>0 ? 1 : -1, tone = M.better===0 ? "flat" : (dir===M.better ? "up" : "down");
  const amt = abs!=null ? hlFmt(Math.abs(dl), mk==="rr"||mk==="vo2" ? 1 : 0)+(u && u.length<5 ? " "+u : "") : Math.round(rel*100)+"%";
  return {txt:(dir>0 ? "▲ " : "▼ ")+amt, tone:tone, dir:dir, b:b};
}

/* ---------- heart check ---------- */
/* Each finding: t = what happened (title), num = the numbers, why = what it
   usually means, act = what to do. Number first, action last. */
const HL_SEV = {doctor:3, watch:2, info:1, good:0};
function hlFindings(h){
  const out = [], F = (sev, mk, t, num, why, act) => out.push({sev:sev, mk:mk, t:t, num:num, why:why, act:act||""});
  const from = hlFrom(h), end = h.lastFull, inWin = k => k>=from && k<=end;
  const ev = (h.events||[]).filter(e=>inWin(e.d.slice(0,10)));
  const dates = arr => arr.slice(-3).map(e=>hlDate(e.d.slice(0,10))).join(", ") + (arr.length>3 ? " +"+(arr.length-3)+" more" : "");
  const thOf = (arr, dflt) => { const t = arr.map(e=>e.th).filter(x=>x>0); return t.length ? Math.min.apply(null, t) : dflt; };
  const r0 = v => Math.round(v), r1 = v => Math.round(v*10)/10, pl = (n, w) => n+" "+w+(n===1 ? "" : "s");

  const irr = ev.filter(e=>e.k==="irr");
  if(irr.length) F("doctor", null, "Irregular rhythm "+(irr.length>1 ? "alerts" : "alert"), pl(irr.length, "alert")+" · "+dates(irr),
    "Your watch saw a rhythm that may be AFib (atrial fibrillation, an irregular heartbeat).",
    "Talk to a doctor, even if you feel fine. Apple recommends it.");
  const hi = ev.filter(e=>e.k==="high"), hi30 = hi.filter(e=>e.d.slice(0,10) > addDays(end, -30));
  if(hi.length) F(hi30.length>=3 ? "doctor" : "watch", "hra", "High heart rate "+(hi.length>1 ? "alerts" : "alert"),
    "Over "+thOf(hi, 120)+" bpm at rest · "+dates(hi),
    "Your heart stayed fast for about 10 minutes while you were still. Caffeine, stress, alcohol, dehydration or illness can cause this.",
    hi30.length>=3 ? "Three or more in a month: see a doctor." : "If it keeps happening, or you feel dizzy, short of breath or have chest pain, see a doctor.");
  const lo = ev.filter(e=>e.k==="low");
  if(lo.length) F("watch", "hra", "Low heart rate "+(lo.length>1 ? "alerts" : "alert"), "Under "+thOf(lo, 40)+" bpm · "+dates(lo),
    "Your heart stayed slow for about 10 minutes. This can be normal during sleep or if you're very fit.",
    "Get it checked if you feel dizzy, faint or unusually tired.");
  const afb = hlKeys(h, 0).map(k=>h.days[k] && h.days[k].afb).filter(v=>v!=null);
  if(afb.length){ const mx = Math.max.apply(null, afb);
    if(mx>0) F("watch", null, "AFib History", "Up to "+r1(mx)+"% of the time in a week",
      "Apple's estimate of how often your heart was in AFib (an irregular heartbeat).", "Share this number with your doctor.");
    else F("good", null, "AFib History", "No time in AFib", "Apple's AFib History didn't find any."); }

  const rb = hlBase(h, "rhr");
  if(rb && rb.recentN>=3){
    const rc = r0(rb.recent), num = rc+" bpm, last 7 days · normal 60–100";
    if(rb.recent>100) F("doctor", "rhr", "Resting heart rate over 100", num, "That's above the normal range for adults.",
      "See a doctor. Go sooner if you feel dizzy or short of breath, or have chest pain.");
    else if(rb.recent>90) F("watch", "rhr", "Resting heart rate is high-normal", num,
      "Still normal, but near the top. Illness, dehydration, stress, caffeine and low fitness push it up.",
      "Keep an eye on it. Mention it at your next checkup if it stays here.");
    else if(rb.recent<40) F("watch", "rhr", "Very low resting heart rate", num, "This can be normal for endurance athletes.",
      "Get it checked if that's not you, or if you feel dizzy, faint or very tired.");
    if(rb.base!=null){
      const dl = rb.recent-rb.base, n2 = rc+" bpm, last 7 days · your normal "+r0(rb.base);
      if(dl>=5) F("watch", "rhr", "Resting heart rate is up "+r0(dl)+" bpm", n2,
        "A rise that lasts days often comes with illness, short sleep, alcohol, hard training or stress.",
        "Rest, sleep and drink water. If it stays up with no clear reason, mention it to a doctor.");
      else if(dl<=-3) F("good", "rhr", "Resting heart rate is down "+r0(-dl)+" bpm", n2,
        "A lower resting heart rate usually means your fitness is improving.");
    }
  }
  const hb = hlBase(h, "hrv");
  if(hb && hb.base && hb.recentN>=3){
    const pc = (hb.recent-hb.base)/hb.base*100, n2 = r0(hb.recent)+" ms, last 7 days · your normal "+r0(hb.base);
    if(pc<=-20) F("watch", "hrv", "HRV is down "+r0(-pc)+"%", n2,
      "Lower HRV (heart rate variability) usually means your body is less recovered: poor sleep, stress, alcohol, hard training or getting sick.",
      "Go easier on training and get extra sleep for a few days.");
    else if(pc>=15) F("good", "hrv", "HRV is up "+r0(pc)+"%", n2, "You're recovering well.");
  }
  const wb = hlBase(h, "whr");
  if(wb && wb.base!=null && wb.recentN>=3){
    const dl = wb.recent-wb.base, n2 = r0(wb.recent)+" bpm, last 7 days · your normal "+r0(wb.base);
    if(dl>=5) F("info", "whr", "Walking heart rate is up "+r0(dl)+" bpm", n2, "Heat, illness, poor sleep or less training can raise it.");
    else if(dl<=-3) F("good", "whr", "Walking heart rate is down "+r0(-dl)+" bpm", n2, "A sign your fitness is improving.");
  }
  const rrb = hlBase(h, "rr");
  if(rrb && rrb.base!=null && rrb.recentN>=3 && rrb.recent-rrb.base>=1.5) F("watch", "rr", "Breathing rate is up at night",
    r1(rrb.recent)+" breaths/min · your normal "+r1(rrb.base),
    "Breathing during sleep is usually very steady. A rise can come with illness.",
    "Notice how you feel. See a doctor if you're short of breath.");
  const sp = hlBase(h, "spo");
  if(sp && sp.recentN>=3){
    const n2 = r0(sp.recent)+"%, last 7 days · normal 95–100%";
    if(sp.recent<90) F("doctor", "spo", "Low blood oxygen", n2,
      "Wrist readings can run low, but a steady average under 90% needs a check.",
      "See a doctor. Get help right away if you're short of breath.");
    else if(sp.recent<94) F("watch", "spo", "Blood oxygen below normal", n2,
      "Wrist readings run low when the band is loose or you're moving.",
      "Wear the watch snug and stay still for readings. See a doctor if it stays low or you're short of breath.");
  }
  const hrr = hlVals(h, hlKeys(h, 0), "hrr").slice(-5);
  if(hrr.length>=2){ const m = hlMean(hrr);
    if(m<=12) F("watch", "hrr", "Slow heart rate recovery", "Drops about "+r0(m)+" bpm in 1 minute · 12 or less is low",
      "In large studies, a small drop after exercise was linked with higher heart risk. How you end a workout also changes it.",
      "Ask your doctor about it at your next visit."); }
  /* Vitals-style: two or more signals off your normal at once */
  const off = [];
  const offTest = (mk, dir, minDelta) => {
    const b = hlBase(h, mk, 3); if(!b || b.base==null || b.recentN<2) return;
    const lim = Math.max(2*(b.sd||0), minDelta);
    if(dir>0 ? b.recent-b.base>=lim : b.base-b.recent>=lim) off.push(mk);
  };
  if(hlKeys(h, 3).length===3){ offTest("rhr", 1, 4); offTest("hrv", -1, (hb&&hb.base?hb.base*0.2:10)); offTest("rr", 1, 1); }
  if(off.length>=2){
    const nm = {rhr:"resting heart rate", hrv:"HRV", rr:"breathing rate"};
    const list = off.map(k=>nm[k]), joined = list.length>2 ? list.slice(0,-1).join(", ")+" and "+list[list.length-1] : list.join(" and ");
    F("watch", null, "Several signals are off together", joined.charAt(0).toUpperCase()+joined.slice(1)+", last 3 days",
      "When two or more move at once, it often comes before an illness, or after alcohol or a hard day. Apple's Vitals app works the same way.",
      "Take it easy and get extra sleep.");
  }
  const sl = hlBase(h, "slp");
  if(sl && sl.recentN>=4 && sl.recent<6) F("watch", "slp", "Short sleep", r1(sl.recent)+" hours a night, last 7 days · goal 7+",
    "Short sleep raises resting heart rate and lowers HRV, so it can explain other changes here.",
    "Aim for a regular bedtime and 7 or more hours.");
  const k14 = hlKeys(h, 14), worn = k14.filter(k=>h.days[k] && (h.days[k].hrn||0)>=HL_WORN).length;
  const anyHr = hlKeys(h, 0).some(k=>h.days[k] && h.days[k].hrn>0);
  if(anyHr && worn < Math.min(10, k14.length)) F("info", null, "Watch worn "+worn+" of "+k14.length+" days", "Last "+k14.length+" days",
    "These checks need steady data.", "Wear your watch most of the day, and to bed.");
  /* connect the flags to your own logs: drinks from the diary, sleep and training from the watch */
  const ctx = hlContext(h);
  if(ctx.length) out.forEach(f=>{ if(f.sev!=="good" && (["rhr","hrv","rr","whr"].indexOf(f.mk)>=0 || /Several signals/.test(f.t))) f.ctx = ctx; });
  out.sort((a,b)=>HL_SEV[b.sev]-HL_SEV[a.sev]);
  return out;
}
function hlStatus(h, fs){
  const all = hlKeys(h, 0);
  const hasHeart = all.some(k=>h.days[k] && (h.days[k].hrn>0 || h.days[k].rhr>0)) || (h.events||[]).length;
  const doc = fs.filter(f=>f.sev==="doctor").length, wat = fs.filter(f=>f.sev==="watch").length;
  if(doc) return {cls:"doctor", t:"Talk to a doctor", short:"See a doctor", sub:"About "+(doc===1 ? "1 thing" : doc+" things")+" below"};
  if(wat) return {cls:"watch", t:wat===1 ? "1 thing to watch" : wat+" things to watch", short:wat+" to watch", sub:"Your last 7 days compared with your normal"};
  if(!hasHeart) return {cls:"none", t:"No heart data yet", short:"No heart data", sub:"Wear your watch to get heart checks"};
  return {cls:"good", t:"All clear", short:"All clear", sub:"Nothing unusual in your last 7 days"};
}
const HL_ICO = {
  doctor:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5 2.8 19.5h18.4L12 3.5z"/><path d="M12 10v4.5"/><circle cx="12" cy="17" r=".6" fill="currentColor"/></svg>',
  watch:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5"/><circle cx="12" cy="16" r=".6" fill="currentColor"/></svg>',
  info:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5"/><circle cx="12" cy="8" r=".6" fill="currentColor"/></svg>',
  good:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="m8.3 12.3 2.7 2.7 4.8-5.4"/></svg>',
  none:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M8 12h8"/></svg>'
};
const HL_SEV_LBL = {doctor:"Doctor", watch:"Watch", info:"Note", good:"Good"};

/* ---------- charts ---------- */
/* Single series in the category color; bars start at zero, heart-style values
   use dots on a fitted axis; the shaded band is your usual range. Over 45 days
   the columns become weekly averages. Tap or hover a column for its value. */
const hlCols = {};
function hlColsFor(h, mk, keys){
  const M = HL_M[mk], weekly = keys.length > 45, groups = [];
  if(weekly){ for(let e = keys.length; e > 0; e -= 7) groups.unshift(keys.slice(Math.max(0, e-7), e)); }
  else keys.forEach(k=>groups.push([k]));
  return groups.map(g=>{
    const ds = g.map(k=>h.days[k]).filter(Boolean), c = {k:g[0], k2:g[g.length-1], weekly:weekly};
    if(M.kind==="stack"){
      const both = ds.filter(d=>M.get(d)!=null);
      if(both.length){ c.a = hlMean(both.map(d=>d.ae)); c.b = hlMean(both.map(d=>d.be)); c.v = c.a+c.b; }
    }else if(M.kind==="range"){
      const hd = ds.filter(d=>M.get(d)!=null);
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
function hlBarPath(x, yTop, w, yBase, r){
  r = Math.min(r, w/2, Math.max(0, yBase-yTop));
  return 'M'+x.toFixed(2)+' '+yBase.toFixed(2)+'V'+(yTop+r).toFixed(2)+'Q'+x.toFixed(2)+' '+yTop.toFixed(2)+' '+(x+r).toFixed(2)+' '+yTop.toFixed(2)
    +'H'+(x+w-r).toFixed(2)+'Q'+(x+w).toFixed(2)+' '+yTop.toFixed(2)+' '+(x+w).toFixed(2)+' '+(yTop+r).toFixed(2)+'V'+yBase.toFixed(2)+'Z';
}
function hlChart(h, mk, keys, band){
  const M = HL_M[mk], cols = hlColsFor(h, mk, keys); hlCols[mk] = cols;
  const W = 320, HT = 170, L = 34, R = 6, T = 10, B = 22, pw = W-L-R, ph = HT-T-B, n = cols.length;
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
      + '<text class="hl-ax" x="'+(L-5)+'" y="'+(+y+3.5)+'" text-anchor="end">'+hlFmt(v, v%1 ? 1 : 0)+'</text>'; });
  if(band && M.kind!=="bar" && M.kind!=="stack"){
    const b0 = Math.max(Y(band[1]), T), b1 = Math.min(Y(band[0]), T+ph);
    if(b1>b0) s += '<rect class="hl-band" x="'+L+'" y="'+b0.toFixed(1)+'" width="'+pw+'" height="'+(b1-b0).toFixed(1)+'"/>';
  }
  s += '<rect class="hl-sel" x="-99" y="'+T+'" width="'+cw.toFixed(2)+'" height="'+ph+'" rx="3"/>';
  if(M.kind==="bar"){
    cols.forEach((c,i)=>{ if(c.v==null) return; s += '<path class="hl-bar" d="'+hlBarPath(X(i)-bw/2, Y(c.v), bw, Y(0), 3)+'"/>'; });
  }else if(M.kind==="stack"){
    cols.forEach((c,i)=>{ if(c.v==null) return;
      const yb = Y(c.b), gap = bw>4 ? 2 : 1;
      s += '<path class="hl-bar2" d="'+hlBarPath(X(i)-bw/2, yb, bw, Y(0), 0)+'"/>';
      s += '<path class="hl-bar" d="'+hlBarPath(X(i)-bw/2, Y(c.v), bw, yb-gap, 3)+'"/>'; });
  }else if(M.kind==="range"){
    cols.forEach((c,i)=>{ if(c.v==null) return;
      s += '<line class="hl-rng" x1="'+X(i).toFixed(2)+'" x2="'+X(i).toFixed(2)+'" y1="'+Y(c.hi).toFixed(1)+'" y2="'+Y(c.lo).toFixed(1)+'" style="stroke-width:'+Math.max(2, Math.min(8, bw)).toFixed(1)+'px"/>'
        + '<circle class="hl-dot" cx="'+X(i).toFixed(2)+'" cy="'+Y(c.v).toFixed(1)+'" r="'+(n>45?2.5:3.5)+'"/>'; });
  }else{
    let d = "", pen = false;
    cols.forEach((c,i)=>{ if(c.v==null){ pen = false; return; } d += (pen?"L":"M")+X(i).toFixed(2)+" "+Y(c.v).toFixed(1); pen = true; });
    s += '<path class="hl-line" d="'+d+'"/>';
    const r = n>31 ? 2.5 : 4;
    cols.forEach((c,i)=>{ if(c.v!=null) s += '<circle class="hl-dot" cx="'+X(i).toFixed(2)+'" cy="'+Y(c.v).toFixed(1)+'" r="'+r+'"/>'; });
  }
  const xl = n>2 ? [0, Math.floor((n-1)/2), n-1] : n===2 ? [0,1] : [0];
  xl.forEach((i,j)=>{ s += '<text class="hl-ax" x="'+X(i).toFixed(1)+'" y="'+(HT-6)+'" text-anchor="'+(n>2 ? (j===0?"start":j===2?"end":"middle") : "middle")+'">'+esc(hlDate(cols[i].k))+'</text>'; });
  cols.forEach((c,i)=>{ s += '<rect class="hl-hit" data-mk="'+mk+'" data-i="'+i+'" x="'+(L+cw*i).toFixed(2)+'" y="0" width="'+cw.toFixed(2)+'" height="'+(T+ph)+'"/>'; });
  return s + '</svg>';
}
/* compact, static trend for a tile (no axes, no taps) */
function hlSpark(h, mk, keys){
  const M = HL_M[mk], cols = hlColsFor(h, mk, keys), has = cols.filter(c=>c.v!=null);
  if(has.length<2) return '<span class="hl-spark"></span>';
  const W = 100, HT = 30, n = cols.length, cw = W/n;
  let lo, hi;
  if(hlPerDay(mk)){ lo = 0; hi = Math.max.apply(null, has.map(c=>c.v)); }
  else{ lo = Math.min.apply(null, has.map(c=>c.v)); hi = Math.max.apply(null, has.map(c=>c.v)); const p = Math.max((hi-lo)*0.2, 0.5); lo -= p; hi += p; }
  if(!(hi>lo)) hi = lo+1;
  const Y = v => 2 + (HT-4) - (v-lo)/(hi-lo)*(HT-4);
  let s = '<svg class="hl-spark" viewBox="0 0 '+W+' '+HT+'" preserveAspectRatio="none" aria-hidden="true">';
  if(hlPerDay(mk)){
    const bw = Math.max(0.8, cw*0.62);
    cols.forEach((c,i)=>{ if(c.v!=null) s += '<rect class="hl-sbar" x="'+(cw*i+(cw-bw)/2).toFixed(2)+'" y="'+Y(c.v).toFixed(2)+'" width="'+bw.toFixed(2)+'" height="'+Math.max(1, HT-2-Y(c.v)).toFixed(2)+'" rx="0.8"/>'; });
  }else{
    /* a glance line joins across days with no reading (workout-only and occasional metrics are sparse) */
    let d = "";
    cols.forEach((c,i)=>{ if(c.v!=null) d += (d?"L":"M")+(cw*(i+0.5)).toFixed(2)+" "+Y(c.v).toFixed(2); });
    s += '<path class="hl-sline" d="'+d+'" vector-effect="non-scaling-stroke"/>';
  }
  return s + '</svg>';
}
function hlReadout(mk, i){
  const c = (hlCols[mk]||[])[i]; if(!c) return "";
  const M = HL_M[mk], u = hlUnit(mk);
  const when = c.weekly ? "Week of "+hlDate(c.k) : hlDate(c.k, {weekday:"short", month:"short", day:"numeric"});
  if(c.v==null) return when+" · no reading";
  const per = c.weekly && hlPerDay(mk) ? " a day" : "";
  if(M.kind==="stack") return when+" · "+hlFmt(c.v)+" kcal"+per+" ("+hlFmt(c.a)+" active + "+hlFmt(c.b)+" resting)";
  if(M.kind==="range") return when+" · average "+hlFmt(c.v)+" bpm, range "+hlFmt(c.lo)+"–"+hlFmt(c.hi);
  return when+" · "+hlFmt(c.v, M.dp)+(u ? " "+u : "")+per;
}

/* ---------- rendering ---------- */
let hlBusy = null, hlErr = "", hlCur = "rhr", hlOpenFind = {};
function hlRange(){ const f = (typeof flagGet==="function") ? flagGet() : {}; return [7,30,0].indexOf(f.hlRange)>=0 ? f.hlRange : 30; }
const HL_RANGE_LBL = {7:"Last 7 days", 30:"Last 30 days", 0:"All days"};
const HL_HEART_PATH = "M100 172C42 128 4 98 4 56 4 25 27 4 56 4c19 0 34 10 44 25C110 14 125 4 144 4c29 0 52 21 52 52 0 42-38 72-96 116z";
function hlHeartSVG(empty){
  return '<svg class="pfh-svg" viewBox="0 0 200 178" aria-hidden="true"><defs>'
    + '<linearGradient id="pfhG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ec4a76"/><stop offset="1" stop-color="#b01642"/></linearGradient></defs>'
    + (empty
      ? '<path d="'+HL_HEART_PATH+'" fill="'+tc("#fdecf0", "bg")+'" stroke="#e0245e" stroke-width="3" stroke-dasharray="7 6"/>'
      : '<path d="'+HL_HEART_PATH+'" fill="url(#pfhG)"/><ellipse cx="58" cy="44" rx="26" ry="15" fill="#fff" opacity=".16" transform="rotate(-28 58 44)"/>')
    + '</svg>';
}
function hlHalo(){ return '<svg class="pfh-halo" viewBox="0 0 200 178" aria-hidden="true"><path d="'+HL_HEART_PATH+'"/></svg>'; }
/* one heartbeat = 60 / bpm seconds; the heart and its halo pulse at your average heart rate */
function hlBeat(el, bpm){
  if(bpm>30 && bpm<220) el.style.setProperty("--beat", (60/bpm).toFixed(3)+"s");
  else el.style.removeProperty("--beat");
}
function paintPfHealth(){
  const el = document.getElementById("pfHealth"); if(!el) return;
  const h = hlLoad();
  if(!h){
    el.classList.add("empty"); el.style.removeProperty("--beat");
    el.setAttribute("aria-label", "Health data: import your Apple Health export");
    /* 2026.12.02-ae: one compact row while empty; the big heart is for your data */
    el.innerHTML = '<span class="pfh-heart xs">'+hlHeartSVG(true)+'</span>'
      + '<span class="pfh-etx"><span class="pfh-lbl">Health</span><b>Add your Apple Health data</b><span class="pfh-sub">Steps, calories burned and heart checks</span></span>'
      + '<span class="pfh-chev">›</span>';
    return;
  }
  const a = hlHeadline(h), st = hlStatus(h, hlFindings(h)), bpm = a.hr || a.rhr;
  el.classList.remove("empty");
  hlBeat(el, bpm);
  el.setAttribute("aria-label", "Health. Daily averages, last "+a.days+" days: "+hlFmt(a.kcal)+" "+a.kcalLbl+", "+hlFmt(a.steps)+" steps"
    +(bpm ? ", heart rate "+hlFmt(bpm)+" bpm" : "")+". Heart check: "+st.t+".");
  el.innerHTML = '<span class="pfh-top"><span class="pfh-lbl">Health</span>'
    + '<span class="pfh-status s-'+st.cls+'">'+HL_ICO[st.cls]+esc(st.short)+'</span><span class="pfh-chev">›</span></span>'
    + '<span class="pfh-heart">'+(bpm ? hlHalo() : "")+hlHeartSVG(false)+'<span class="pfh-center">'
    + '<span class="pfh-stat"><b>'+hlFmt(a.kcal)+'</b><span>'+esc(a.kcalLbl)+'</span></span><i class="pfh-div"></i>'
    + '<span class="pfh-stat"><b>'+hlFmt(a.steps)+'</b><span>steps</span></span></span></span>'
    + '<span class="pfh-foot">'
    + (bpm ? '<span class="pfh-bpm"><i>'+HL_CAT.heart.ico+'</i><b>'+hlFmt(bpm)+'</b> bpm '+(a.hr ? "average heart rate" : "resting heart rate")+'</span>' : "")
    + '<span class="pfh-sub">Daily averages · last '+a.days+' day'+(a.days===1?"":"s")
    + (a.kcalN && a.kcalN < a.days ? ' · calories from the '+a.kcalN+' your watch measured' : '')+'</span></span>';
}

function hlHowTo(){
  return '<ol class="hl-steps">'
    + '<li>Open the <b>Health</b> app on your iPhone.</li>'
    + '<li>Tap your picture (top right), then <b>Export All Health Data</b>.</li>'
    + '<li>Choose <b>Save to Files</b>.</li>'
    + '<li>Come back here, tap <b>Import</b> and pick <b>export.zip</b>.</li></ol>';
}
function hlRangeBar(h, keys, n){
  return '<div class="segctl hl-seg" role="tablist">'
    + [[7,"7 days"],[30,"30 days"],[0,"All"]].map(o=>'<button class="segbtn'+(o[0]===n?" on":"")+'" role="tab" aria-selected="'+(o[0]===n)+'" data-hl-range="'+o[0]+'">'+o[1]+'</button>').join("")
    + '</div><div class="hl-span">'+esc(hlDate(keys[0]))+' – '+esc(hlDate(keys[keys.length-1]))+' · '+keys.length+' day'+(keys.length>1?"s":"")+'</div>';
}
/* a tile: name, the period's average, how the last 7 days compare with normal, a static trend */
function hlTile(h, mk, keys){
  const M = HL_M[mk], vals = hlVals(h, keys, mk);
  if(!vals.length) return "";
  let val = hlFmt(hlMean(vals), M.dp), unit = hlUnit(mk)+(hlPerDay(mk) ? "/day" : ""), line = "", tone = "flat";
  if(mk==="wo"){
    const cnt = keys.reduce((a,k)=>a+((h.days[k]&&h.days[k].wo)||0), 0);
    val = hlFmt(cnt); unit = cnt===1 ? "workout" : "workouts";
    line = "About "+hlFmt(hlMean(vals))+" min each";
  }else if(M.kind==="range"){
    const ds = keys.map(k=>h.days[k]).filter(d=>d && M.get(d)!=null);
    line = "Range "+hlFmt(Math.min.apply(null, ds.map(d=>d.hrl)))+"–"+hlFmt(Math.max.apply(null, ds.map(d=>d.hrh)));
  }else{
    const tr = hlTrend(h, mk);
    if(tr){ line = tr.txt+" vs normal"; tone = tr.tone; }
    else{ const bd = hlBand(h, mk); line = bd ? "Usual "+hlFmt(bd[0], M.dp)+"–"+hlFmt(bd[1], M.dp) : vals.length+" day"+(vals.length>1?"s":"")+" of data"; }
  }
  return '<button class="hl-tile" data-hl-open="'+mk+'" aria-label="'+esc(M.n+": "+val+" "+unit+". "+line.replace(/[▲▼]/g, m=>m==="▲"?"up":"down"))+'">'
    + '<span class="hl-tname">'+esc(M.short||M.n)+'<i>›</i></span>'
    + '<span class="hl-tval"><b>'+val+'</b><span>'+esc(unit)+'</span></span>'
    + '<span class="hl-tline t-'+tone+'">'+esc(line)+'</span>'
    + hlSpark(h, mk, keys) + '</button>';
}
function hlFindRow(f, showLink){
  const open = !!hlOpenFind[f.t];
  return '<div class="hl-find'+(open?" open":"")+'">'
    + '<button class="hl-fhead" data-hl-find="'+esc(f.t)+'" aria-expanded="'+open+'">'
    + '<span class="hl-fico s-'+f.sev+'">'+HL_ICO[f.sev]+'</span>'
    + '<span class="hl-ftx"><b>'+esc(f.t)+'</b><span>'+esc(f.num)+'</span></span>'
    + '<span class="hl-fsev s-'+f.sev+'">'+esc(HL_SEV_LBL[f.sev])+'</span></button>'
    + (open ? '<div class="hl-fbody"><p>'+esc(f.why)+'</p>'
      + (f.ctx ? '<p class="hl-act hl-ctx"><b>Seen in your data</b>'+esc(f.ctx.join(" · "))+'</p>' : "")
      + (f.act ? '<p class="hl-act"><b>What to do</b>'+esc(f.act)+'</p>' : "")
      + (showLink && f.mk && HL_M[f.mk] ? '<button class="linkbtn" data-hl-open="'+f.mk+'">See '+esc(HL_M[f.mk].n.toLowerCase())+'</button>' : "")
      + '</div>' : "")
    + '</div>';
}
function hlFuelCard(h, keys){
  const tot = hlVals(h, keys, "kcal");
  if(!tot.length) return "";
  const burn = hlMean(tot), maint = (S.goals && S.goals.maintenance>0) ? S.goals.maintenance : 0;
  const eaten = keys.filter(k=>S.days && S.days[k] && !isLocked(k) && dayHasData(S.days[k])).map(k=>totals(k).cal).filter(v=>v>0);
  const ate = hlMean(eaten);
  const ad = S.goals && S.goals.adaptive, learned = ad && ad.ok && ad.value>0 ? ad.value : 0;
  const row = (l, s, v) => '<div class="hl-frow"><span><b>'+esc(l)+'</b><span>'+esc(s)+'</span></span><b>'+v+'<small> kcal</small></b></div>';
  let note;
  if(maint>0){
    const gap = Math.round(burn-maint);
    note = Math.abs(gap) < 100 ? "Your watch and your goal agree within 100 kcal."
      : "Your watch's number is "+hlFmt(Math.abs(gap))+" kcal "+(gap>0?"higher":"lower")+" than your goal's maintenance. Wrist estimates can be well off, so your goal stays on the formula"+(learned ? ", and the learned number is the reality check." : ".");
  }else note = "Fill in your stats (sex, age, height, weight, activity) and your maintenance shows here.";
  const fit = hlActFit(h), p = (S.goals && S.goals.profile) || {}, cur = typeof actTier==="function" ? actTier(p) : null;
  let act = "";
  if(fit){
    const same = cur && cur.key===fit.tier.key;
    act = '<div class="hl-drow hl-actfit"><span><b>Activity, measured</b><span>Your watch: ×'+fit.pal.toFixed(2)+' ('+hlFmt(fit.woWk, 1)+' workouts a week). '
      + (same ? 'Matches your setting, '+esc(cur.label)+'.' : esc(fit.tier.label)+' fits best'+(cur ? '; you have '+esc(cur.label)+'.' : '.'))+'</span></span>'
      + (same ? '<span class="hl-ok">'+HL_ICO.good+'</span>' : '<button class="hl-sbtn" data-hl-act="'+fit.tier.key+'">Use '+esc(fit.tier.label)+'</button>')+'</div>';
  }
  return '<div class="card hl-fuel"><div class="hl-ctitle">Burn vs. Fuel</div>'
    + row("Your watch", "Burned per day, "+tot.length+" day"+(tot.length>1?"s":"")+(hlAWAny ? " it was worn" : ""), hlFmt(burn))
    + (maint>0 ? row("Your goal’s maintenance", "Formula from your profile", hlFmt(maint)) : "")
    + (learned ? row("Learned by Fuel", "Your food log + weight trend", hlFmt(learned)) : "")
    + (ate ? row("You ate", "Per logged day ("+eaten.length+")", hlFmt(ate)) : "")
    + '<div class="hl-note">'+esc(note)+'</div>' + act + '</div>';
}
/* 2026.12.02-ac: the export day, live — what you've burned so far, the day's pace, and what
   that means for what's left to eat (the same numbers as the diary's Gain or lose) */
function hlTodayCard(t){
  if(!t) return "";
  const cell = (l, v, u, s) => '<div><span>'+esc(l)+'</span><b>'+v+(u ? '<small> '+esc(u)+'</small>' : '')+'</b>'+(s ? '<em>'+esc(s)+'</em>' : '')+'</div>';
  const cells = [];
  if(t.ae!=null) cells.push(cell("Active", hlFmt(t.ae), "kcal", t.usualA!=null ? "usual day "+hlFmt(t.usualA) : ""));
  if(t.be!=null) cells.push(cell("Resting", hlFmt(t.be), "kcal", "so far"));
  if(t.st>0) cells.push(cell("Steps", hlFmt(t.st), "", ""));
  if(t.ex>0 || t.wos.length) cells.push(cell("Exercise", hlFmt(t.ex), "min", ""));
  let html = '<div class="card hl-today" style="--hc:'+HL_CAT.act.c+'"><div class="hl-tdhead"><span class="hl-eyebrow"><i>'+HL_CAT.act.ico+'</i>Today so far</span>'
    + '<span class="hl-tdat">as of '+esc(t.at)+'</span></div>'
    + (cells.length ? '<div class="hl-tdgrid">'+cells.join("")+'</div>' : '');
  if(t.wos.length) html += '<div class="hl-wlist">'+t.wos.map(w=>'<div><span>'+esc(typeof woShortName==="function" ? woShortName(w.t) : (w.t||"Workout"))+'</span><span>'+esc(fmtClock(+w.d.slice(11,13)*60 + +w.d.slice(14,16)))+' · '+(w.m||0)+' min'+(w.k>0 ? ' · '+hlFmt(w.k)+' kcal' : '')+'</span></div>').join("")+'</div>';
  if(t.paceA!=null){
    const pace = t.pace!=null ? hlFmt(t.pace)+' kcal' : hlFmt(t.paceA)+' active kcal';
    html += '<div class="hl-frow"><span><b>On pace for '+pace+'</b><span>'
      + (t.extra>0 ? '<em class="hl-tdx">+'+hlFmt(t.extra)+' kcal</em> more than a usual day' : 'About a usual day so far')+'</span></span></div>';
  }
  const o = typeof weightOutlook==="function" ? weightOutlook(t.ds) : null;
  if(o && !o.need && o.plan!=null){
    const goal = o.burn + o.plan, left = Math.round(goal - o.eaten);
    html += '<div class="hl-frow hl-tdfuel"><span><b>'+(left>0 ? (o.plan<0 ? 'Up to '+hlFmt(left)+' more today' : 'Eat about '+hlFmt(left)+' more today') : left<0 ? hlFmt(-left)+' over today’s target' : 'Right on today’s target')+'</b><span>' /* 2026.12.04-c: a cut's target is a ceiling */
      + hlFmt(o.eaten)+' eaten of '+hlFmt(goal)+(o.extra>0 ? ' (your '+hlFmt(o.maint+o.plan)+' goal + '+hlFmt(o.extra)+' workout, as on the dial)' : t.extra>0 ? ' for your plan · workout left out' : ' for your plan')+'</span></span></div>';
  }
  if(t.ae==null && hlAWAny) html += '<div class="hl-note">Your watch’s calories for today aren’t in this export yet. Open the Fitness app on your iPhone so your watch syncs, then export again.</div>';
  html += '<div class="hl-note">Export again after a workout and import it to update today. Averages and heart checks use full days only.</div></div>';
  return html;
}
/* Diary score info: your watch's sleep, as context next to the fatigue estimate */
function hlSleepNote(){
  const h = hlLoad(); if(!h) return "";
  const keys = hlKeys(h, 7), sl = hlVals(h, keys, "slp"); if(sl.length<3) return "";
  const last = h.days[h.lastFull] && h.days[h.lastFull].slp;
  return "Watch sleep: "+hlFmt(hlMean(sl), 1)+" h a night for the week to "+hlDate(h.lastFull)
    +(last ? " ("+hlFmt(last, 1)+" h that night)" : "")+". Sleep isn't scored here, but it's the biggest driver of tiredness"
    +(hlMean(sl)<7 ? ", and you're under the 7 hours adults need." : ".");
}
/* Profile hero + Calorie Goal page: point at Apple Health when it can fill a gap */
function hlCanFill(){
  const h = hlLoad(); if(!h) return false;
  const p = S.goals.profile || {};
  return hlProfileDiff(h).some(it=>!it.cur) || (!(p.weightLb>0) && hlWeighIns(h).length>0);
}
function paintGoalsHealth(){
  const tip = document.getElementById("hlGoalsTip"), at = document.getElementById("hlActTip"), h = hlLoad();
  if(tip){
    const diff = h ? hlProfileDiff(h) : [], wi = h ? hlWeighIns(h) : [];
    const names = diff.map(it=>it.label.toLowerCase()).concat(wi.length ? [wi.length+" new weigh-in"+(wi.length>1?"s":"")] : []);
    const list = names.length>1 ? names.slice(0,-1).join(", ")+" and "+names[names.length-1] : names.join("");
    tip.innerHTML = names.length ? '<button class="hl-gtip" data-hl-go="sync"><i>'+HL_CAT.heart.ico+'</i><span><b>Apple Health has your '+esc(list)+'</b>'
      + '<span>Review and use '+(names.length>1 || wi.length>1 ? "them" : "it")+' in your goal</span></span><em>›</em></button>' : "";
  }
  if(at){
    const fit = h ? hlActFit(h) : null, cur = typeof actTier==="function" ? actTier(S.goals.profile) : null;
    at.innerHTML = !fit ? "" : '<div class="hl-atip">' + (cur && cur.key===fit.tier.key
      ? '<i class="hl-ok">'+HL_ICO.good+'</i><span>Your watch agrees: ×'+fit.pal.toFixed(2)+' over the last '+fit.n+' days.</span>'
      : '<span>Your watch measures ×'+fit.pal.toFixed(2)+' over '+fit.n+' days, closest to <b>'+esc(fit.tier.label)+'</b>.</span><button class="hl-sbtn" data-hl-act="'+fit.tier.key+'">Use it</button>')
      + '</div>';
  }
}
/* Apple Health → your profile: what it has that Fuel doesn't (or disagrees on), ticked to apply */
let hlSyncOff = {};
function hlSyncCard(h){
  const diff = hlProfileDiff(h), wi = hlWeighIns(h);
  if(!diff.length && !wi.length){
    return h.me || h.ht || hlLatest(h, "bm") ? '<div class="card hl-sync"><div class="hl-drow"><span><b>Your profile matches Apple Health</b><span>Sex, age, height and weigh-ins are in sync</span></span><span class="hl-ok">'+HL_ICO.good+'</span></div></div>' : "";
  }
  const ck = (id, on) => '<input type="checkbox" class="hl-ck" data-hl-pick="'+id+'"'+(on ? " checked" : "")+'>';
  let rows = diff.map(it=>{
    const on = hlSyncOff[it.k]==null ? it.on : !hlSyncOff[it.k];
    return '<label class="hl-drow hl-pick">'+ck(it.k, on)+'<span><b>'+esc(it.label)+': '+esc(it.show)+'</b><span>'
      + (it.cur ? 'Fuel has '+esc(it.cur) : 'Not set in Fuel yet')+(it.note ? ' · '+esc(it.note) : '')+'</span></span></label>';
  }).join("");
  if(wi.length){
    const on = hlSyncOff.weights==null ? true : !hlSyncOff.weights;
    rows += '<label class="hl-drow hl-pick">'+ck("weights", on)+'<span><b>'+wi.length+' weigh-in'+(wi.length>1?"s":"")+' from your scale</b><span>'
      + esc(hlDate(wi[0].d))+(wi.length>1 ? ' – '+esc(hlDate(wi[wi.length-1].d)) : '')+' · morning readings Fuel doesn’t have</span></span></label>';
  }
  return '<div class="card hl-sync" id="hlSync"><div class="hl-ctitle">Use in your goal</div>'
    + '<p class="hl-lead">Apple Health has stats your calorie goal uses. Tick what Fuel should take; the goal, macros, water and nutrient targets all update from it.</p>'
    + rows + '<button class="hl-btn" data-hl-apply="1">Update my profile</button></div>';
}
function hlDataCard(h){
  const auto = !h.from || h.from===h.autoFrom, from = hlFrom(h);
  return '<div class="card hl-data"><div class="hl-ctitle">Your data</div>'
    + '<div class="hl-drow"><span><b>Apple Health export</b><span>'+esc(hlDate((h.exportDate||h.lastFull).slice(0,10), {month:"short", day:"numeric", year:"numeric"}))
    + ' · '+Object.keys(h.days).length+' days</span></span><button class="hl-sbtn" data-hl-import="1">Update</button></div>'
    + '<label class="hl-drow"><span><b>Count data from</b><span>'+(auto ? "Found automatically" : "Set by you · <u data-hl-auto=\"1\">use automatic</u>")+'</span></span>'
    + '<input type="date" id="hlFrom" min="'+h.first+'" max="'+h.lastFull+'" value="'+from+'"></label>'
    + '<div class="hl-note">Move this date if your older readings were wrong. Averages and your normal only use days from here on.</div>'
    + '<details class="hl-how"><summary>How to export from the Health app</summary>'+hlHowTo()+'</details>'
    + '<button class="linkbtn hl-clear" data-hl-clear="1">Remove health data</button></div>';
}
function renderHealth(){
  const box = document.getElementById("hlBody"); if(!box) return;
  if(hlBusy){
    box.innerHTML = '<div class="card hl-busy"><div class="hl-ctitle">Reading your export…</div>'
      + '<div class="gprog"><div class="gprogbar" id="hlProg" style="width:'+Math.round(hlBusy.pct*100)+'%"></div></div>'
      + '<div class="hl-note" id="hlProgTx">'+esc(hlBusy.tx||"Opening the file")+'</div>'
      + '<div class="hl-note">Keep Fuel open. Big exports take a minute or two. It’s read on this phone; nothing is uploaded.</div></div>';
    return;
  }
  const h = hlLoad();
  const err = hlErr ? '<div class="card hl-err">'+HL_ICO.watch+'<span>'+esc(hlErr)+'</span></div>' : "";
  if(!h){
    box.innerHTML = err + '<div class="card hl-intro">'
      + '<div class="pfh-heart sm">'+hlHeartSVG(true)+'</div>'
      + '<div class="hl-ctitle">Bring in your Apple Health data</div>'
      + '<p class="hl-lead">See your steps, calories burned, heart rate and sleep, with heart checks against your own normal.</p>'
      + hlHowTo()
      + '<button class="hl-btn" data-hl-import="1">Import Apple Health export</button>'
      + '<div class="hl-note" style="text-align:center">Read on this phone only. Nothing is uploaded.</div></div>';
    return;
  }
  const n = hlRange(), keys = hlKeys(h, n), fs = hlFindings(h), st = hlStatus(h, fs);
  const ageDays = Math.round((new Date(todayStr()+"T12:00:00") - new Date((h.exportDate||"").slice(0,10)+"T12:00:00"))/864e5);
  let html = err;
  if((h.v||1)<2) html += '<div class="card hl-err">'+HL_ICO.info+'<span>Fuel now reads calories from Fitbit, Google, Zepp and other non-Apple watches correctly. <button class="linkbtn" data-hl-import="1">Import your export again</button> to fix your calorie numbers.</span></div>';
  if(ageDays>7) html += '<div class="card hl-err">'+HL_ICO.info+'<span>Data is from '+esc(hlDate((h.exportDate||"").slice(0,10)))+' ('+ageDays+' days ago). <button class="linkbtn" data-hl-import="1">Import a new export</button></span></div>';
  /* 0. today, when the export is from today (2026.12.02-ac) */
  html += hlTodayCard(hlToday(h));
  /* 1. what needs attention */
  const bad = fs.filter(f=>f.sev!=="good"), good = fs.filter(f=>f.sev==="good");
  html += '<div class="card hl-check s-'+st.cls+'"><div class="hl-chhead"><span class="hl-chico">'+HL_ICO[st.cls]+'</span>'
    + '<span><span class="hl-eyebrow">Heart check</span><b>'+esc(st.t)+'</b><span>'+esc(st.sub)+'</span></span></div>'
    + bad.concat(good).map(f=>hlFindRow(f, true)).join("")
    + '<div class="hl-disc">Fuel spots patterns but can’t diagnose. Chest pain, fainting or severe shortness of breath: call emergency services.</div></div>';
  /* 2. the numbers, by category */
  html += hlRangeBar(h, keys, n);
  HL_SECTIONS.forEach(sec=>{
    const tiles = sec.keys.map(mk=>hlTile(h, mk, keys)).join("");
    if(!tiles) return;
    const c = HL_CAT[sec.id];
    html += '<div class="hl-sechead" style="--hc:'+c.c+'"><i>'+c.ico+'</i>'+esc(c.t)+'</div><div class="hl-tiles" style="--hc:'+c.c+'">'+tiles+'</div>';
  });
  /* 3. how it connects to your goal, and the data itself */
  html += hlFuelCard(h, keys) + hlSyncCard(h) + hlDataCard(h);
  box.innerHTML = html;
}
/* metric detail page: big number, interactive chart, stats, related checks, plain-language explainer */
function renderHMetric(){
  const box = document.getElementById("hmBody"), ttl = document.getElementById("hmTitle"); if(!box) return;
  const h = hlLoad(), M = HL_M[hlCur];
  if(!h || !M){ box.innerHTML = '<div class="empty">No health data yet.</div>'; return; }
  if(ttl) ttl.textContent = M.n;
  const n = hlRange(), keys = hlKeys(h, n), vals = hlVals(h, keys, hlCur), u = hlUnit(hlCur), c = HL_CAT[M.cat];
  const band = hlBand(h, hlCur), tr = hlTrend(h, hlCur);
  let html = hlRangeBar(h, keys, n);
  let big = vals.length ? hlFmt(hlMean(vals), M.dp) : "–", bigU = u+(hlPerDay(hlCur) ? " a day" : ""), lbl = "Average · "+HL_RANGE_LBL[n].toLowerCase();
  if(hlCur==="wo"){ const cnt = keys.reduce((a,k)=>a+((h.days[k]&&h.days[k].wo)||0), 0); big = hlFmt(cnt); bigU = cnt===1 ? "workout" : "workouts"; lbl = HL_RANGE_LBL[n]; }
  html += '<div class="card hl-hero" style="--hc:'+c.c+'"><span class="hl-eyebrow"><i>'+c.ico+'</i>'+esc(c.t)+'</span>'
    + '<div class="hl-big"><b>'+big+'</b><span>'+esc(bigU)+'</span></div><div class="hl-biglbl">'+esc(lbl)+'</div>'
    + (tr ? '<span class="hl-tline t-'+tr.tone+'">'+esc(tr.dir===0 ? "Steady" : tr.txt)+' · last 7 days vs your normal of '+hlFmt(tr.b.base, M.dp)+(u && u.length<7 ? " "+u : "")+'</span>' : "")
    + '<div class="hl-read" data-read="'+hlCur+'">Tap the chart for a '+(keys.length>45 ? "week" : "day")+'</div>'
    + hlChart(h, hlCur, keys, band);
  if(M.kind==="stack") html += '<div class="hl-key"><span><i class="k1"></i>Active</span><span><i class="k2"></i>Resting</span></div>';
  else if(band && !hlPerDay(hlCur)) html += '<div class="hl-key"><span><i class="kb"></i>Your usual range</span>'+(M.kind==="range" ? '<span><i class="kr"></i>Day’s low to high</span>' : "")+'</div>';
  if(keys.length>45) html += '<div class="hl-key"><span>Each column is a week’s average</span></div>';
  html += '</div>';
  /* stats */
  if(vals.length){
    const g = M.kind==="range" ? null : M.get;
    let loK = null, hiK = null, loV = Infinity, hiV = -Infinity;
    keys.forEach(k=>{ const d = h.days[k]; if(!d) return;
      const l = M.kind==="range" ? (M.get(d)!=null ? d.hrl : null) : g(d), hv = M.kind==="range" ? (M.get(d)!=null ? d.hrh : null) : l;
      if(l!=null && l<loV){ loV = l; loK = k; } if(hv!=null && hv>hiV){ hiV = hv; hiK = k; } });
    const stat = (l, v, s) => '<div class="hl-stat"><span>'+esc(l)+'</span><b>'+v+'</b><small>'+esc(s)+'</small></div>';
    html += '<div class="hl-stats">'
      + stat("Lowest", hlFmt(loV, M.dp), loK ? hlDate(loK) : "")
      + stat("Highest", hlFmt(hiV, M.dp), hiK ? hlDate(hiK) : "")
      + stat("Usual for you", band ? hlFmt(band[0], M.dp)+"–"+hlFmt(band[1], M.dp) : "–", band ? "8 of 10 days" : "needs 10 days")
      + stat("Days with data", hlFmt(vals.length), "of "+keys.length)
      + '</div>';
  }
  /* related checks */
  const rel = hlFindings(h).filter(f=>f.mk===hlCur);
  if(rel.length) html += '<div class="card hl-check">'+rel.map(f=>hlFindRow(f, false)).join("")+'</div>';
  /* recent workouts */
  if(hlCur==="wo" && (h.workouts||[]).length){
    const recent = h.workouts.filter(w=>w.d.slice(0,10)>=keys[0]).slice(-8).reverse();
    if(recent.length) html += '<div class="card"><div class="hl-ctitle">Recent workouts</div><div class="hl-wlist">'
      + recent.map(w=>'<div><span>'+esc(w.t)+'</span><span>'+esc(hlDate(w.d.slice(0,10)))+' · '+w.m+' min'+(w.k>0 ? ' · '+w.k+' kcal' : '')+'</span></div>').join("")+'</div></div>';
  }
  /* about, in three short labeled lines */
  html += '<div class="card hl-about"><div class="hl-ctitle">About '+esc(M.short && M.short.length<5 ? M.short : M.n.toLowerCase())+'</div>'
    + '<div class="hl-arow"><b>What it is</b><p>'+esc(M.what)+'</p></div>'
    + (M.norm ? '<div class="hl-arow"><b>Healthy range</b><p>'+esc(M.norm)+'</p></div>' : "")
    + (M.good ? '<div class="hl-arow"><b>Good to know</b><p>'+esc(M.good)+'</p></div>' : "")
    + '</div>';
  box.innerHTML = html;
  box.style.setProperty("--hc", c.c);
}
function openHMetric(mk){ if(!HL_M[mk]) return; hlCur = mk; showView("hmetric"); }

/* ---------- import ---------- */
function hlErrText(e){
  const m = e && e.message;
  if(m==="nodecomp") return "This browser can't open zip files. In the Files app, tap export.zip to unzip it, then pick export.xml from the apple_health_export folder.";
  if(m==="noxml") return "Couldn't find export.xml in that zip. Pick the export.zip the Health app saved.";
  if(m==="zip" || m==="zipmethod") return "That zip couldn't be read. Unzip it in the Files app and pick export.xml instead.";
  if(m==="empty") return "That file has no steps, heart or activity data. Make sure it's the export from the Health app.";
  return "That isn't an Apple Health export. Pick export.zip, or export.xml from inside it.";
}
async function hlImport(file){
  hlErr = ""; hlBusy = {pct:0, tx:"Opening "+(file.name||"the file")};
  if(typeof curView!=="undefined" && curView!=="health") showView("health"); else renderHealth();
  let prevWo = null;
  try{
    const prev = hlLoad(); prevWo = prev;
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
    hlErr = (e && e.message==="storage") ? "Fuel's storage on this phone is full, so the health data couldn't be saved." : hlErrText(e);
  }
  hlBusy = null;
  renderHealth();
  const v = document.querySelector(".view.active"); if(v && !hlErr) v.scrollTop = 0;
  /* 2026.12.02-k: the diary reads workouts, sleep, HRV and resting heart rate from the import,
     so it repaints now; today's and yesterday's new workouts are named in a toast */
  if(!hlErr){
    if(typeof woOnImport==="function") woOnImport(prevWo, hlLoad()); /* first: marks the new rows to glow */
    if(typeof save==="function" && typeof S!=="undefined") save(); /* 2026.12.02-ad: stamps today's workout extra on the day */
    if(typeof renderDiary==="function") renderDiary();
  }
}

/* ---------- wiring ---------- */
(function(){
  if(typeof document==="undefined") return;
  const pf = document.getElementById("pfHealth");
  if(pf) pf.onclick = ()=>showView("health");
  const back = document.getElementById("healthBack");
  if(back) back.onclick = ()=>showView(viewReturn);
  const hmBack = document.getElementById("hmBack");
  if(hmBack) hmBack.onclick = ()=>showView("health");
  const inf = document.getElementById("healthInfo");
  if(inf) inf.onclick = ()=>openInfo("health");
  const file = document.getElementById("hlFile");
  if(file) file.onchange = e=>{ const f = e.target.files && e.target.files[0]; e.target.value = ""; if(f) hlImport(f); };
  const rerender = () => { if(curView==="hmetric") renderHMetric(); else renderHealth(); };
  function pick(box, hit){
    const mk = hit.getAttribute("data-mk"), rd = box.querySelector('[data-read="'+mk+'"]');
    if(rd) rd.textContent = hlReadout(mk, +hit.getAttribute("data-i"));
    const sel = hit.ownerSVGElement && hit.ownerSVGElement.querySelector(".hl-sel"); if(sel) sel.setAttribute("x", hit.getAttribute("x"));
  }
  function onClick(e){
    const box = e.currentTarget, t = e.target;
    if(t.closest("[data-hl-import]")){ if(file && !hlBusy) file.click(); return; }
    const op = t.closest("[data-hl-open]");
    if(op){ openHMetric(op.getAttribute("data-hl-open")); return; }
    const rg = t.closest("[data-hl-range]");
    if(rg){ if(typeof flagSet==="function") flagSet("hlRange", +rg.getAttribute("data-hl-range")); rerender(); return; }
    const ac = t.closest("[data-hl-act]");
    if(ac){ /* use the watch-measured activity level: a profile edit, so the goal recalculates */
      const k = ac.getAttribute("data-hl-act");
      S.goals.profile.activityKey = k; S.goals.profile.updatedAt = todayStr();
      commitGoals("apple-activity");
      if(typeof showToast==="function") showToast("Activity set to "+((ACT_TIERS.find(x=>x.key===k)||{}).label||k)+" · goal "+goalTotal().toLocaleString()+" kcal");
      if(typeof renderAll==="function") renderAll();
      rerender(); return;
    }
    const pk = t.closest("[data-hl-pick]");
    if(pk && t.tagName==="INPUT"){ hlSyncOff[pk.getAttribute("data-hl-pick")] = !pk.checked; return; }
    if(t.closest("[data-hl-apply]")){
      const h = hlLoad(); if(!h) return;
      const picks = [];
      box.querySelectorAll("[data-hl-pick]").forEach(c=>{ if(c.checked) picks.push(c.getAttribute("data-hl-pick")); });
      const fields = hlProfileDiff(h).filter(it=>picks.indexOf(it.k)>=0), weights = picks.indexOf("weights")>=0 ? hlWeighIns(h) : [];
      if(!fields.length && !weights.length) return;
      const before = goalTotal();
      hlApplyProfile(fields, weights);
      hlSyncOff = {};
      const after = goalTotal();
      if(typeof showToast==="function") showToast(after ? (after!==before ? "Goal updated: "+after.toLocaleString()+" kcal a day" : "Profile updated · goal unchanged") : "Profile updated");
      if(typeof renderAll==="function") renderAll();
      rerender(); return;
    }
    const fd = t.closest("[data-hl-find]");
    if(fd){ const k = fd.getAttribute("data-hl-find"); hlOpenFind[k] = !hlOpenFind[k]; rerender(); return; }
    if(t.closest("[data-hl-auto]")){ e.preventDefault(); const h = hlLoad(); if(h){ h.from = null; hlSave(h); renderHealth(); } return; }
    if(t.closest("[data-hl-clear]")){
      fuelAsk({title:"Remove Apple Health data?", msg:"Your diary isn't touched, and you can import again any time.", ok:"Remove", danger:true}).then(yes=>{
        if(!yes) return;
        try{ localStorage.removeItem(HL_KEY); }catch(_){} hlRev++;
        hlErr = ""; hlOpenFind = {}; renderHealth();
      });
      return;
    }
    const hit = t.closest(".hl-hit");
    if(hit) pick(box, hit);
  }
  function onOver(e){
    if(e.pointerType==="touch") return;
    const hit = e.target.closest && e.target.closest(".hl-hit"); if(hit) pick(e.currentTarget, hit);
  }
  ["hlBody","hmBody"].forEach(id=>{
    const box = document.getElementById(id); if(!box) return;
    box.addEventListener("click", onClick);
    box.addEventListener("pointerover", onOver);
  });
  /* Calorie Goal page: the Apple Health tip and the watch-measured activity */
  ["hlGoalsTip","hlActTip"].forEach(id=>{
    const el = document.getElementById(id); if(!el) return;
    el.addEventListener("click", function(e){
      if(e.target.closest("[data-hl-go]")){
        commitGoalsInputs(); save();
        showView("health");
        const s = document.getElementById("hlSync"), v = document.querySelector(".view.active");
        if(s && v) v.scrollTop = Math.max(0, s.offsetTop - 70);
        return;
      }
      const ac = e.target.closest("[data-hl-act]"); if(!ac) return;
      commitGoalsInputs();
      S.goals.profile.activityKey = ac.getAttribute("data-hl-act");
      commitGoals("apple-activity");
      renderGoals(); renderDiary();
    });
  });
  const hb = document.getElementById("hlBody");
  if(hb) hb.addEventListener("change", function(e){
    if(e.target.id!=="hlFrom") return;
    const h = hlLoad(), v = e.target.value; if(!h || !v) return;
    h.from = (v===h.autoFrom) ? null : (v<h.first ? h.first : v>h.lastFull ? h.lastFull : v);
    hlSave(h); renderHealth();
  });
})();
