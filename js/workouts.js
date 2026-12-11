"use strict";
/* ============ WORKOUTS (2026.12.02-i) ============
   The diary's third panel, under Snacks and Supplements. You log an exercise the way you
   log a food: pick it from your own list or the starter list (machine, barbell, dumbbell,
   cable…), then sets × reps × weight and how hard it was (reps left in the tank), or
   minutes and distance for cardio. A photo you add stays with that exercise everywhere.
   Apple Health workouts you import land on their day too, with calories and heart rate,
   and the exercises you log during one sit under it.

   Three scores. Each uses only data it has: a part with no data is left out, never
   counted as zero.
   - Growth (0–100): did this week's training and this day's eating support muscle growth?
       hard sets per muscle in the last 7 days, 10+ grows more (Schoenfeld et al. 2017,
         J Sports Sci); muscles that also worked count half (Pelland et al. 2024); sets
         stopped 5+ reps short count half (Robinson et al. 2024, Sports Med)            35
       each muscle trained on 2+ days a week (Schoenfeld, Ogborn & Krieger 2016)        10
       protein 1.6 g/kg a day (Morton et al. 2018, Br J Sports Med)                     20
       fuel before: a meal with 0.25 g/kg protein (20–40 g) in the 4 h before; ate but light
         on protein half (Kerksick et al. 2017 ISSN)                                     7
       protein after: 0.25 g/kg within 2 h, or within ~5 h of a protein meal before; later
         (up to 6 h) half (Aragon & Schoenfeld 2013)                                     8
         (2026.12.02-j: the Gain or lose card glows when either comes up short)
       eating at least 90% of the day's calorie goal (an energy deficit lowers muscle
         protein synthesis ~27%, Areta et al. 2014)                                     10
       sleep the night before, 7 h+ (one night without sleep: −18% muscle protein
         synthesis, Lamon et al. 2021)                                                  10
       minus heavy drinking: 0.5 / 1 / 1.5 g alcohol per kg → −5 / −10 / −15
         (1.5 g/kg after training cut muscle building 24–37%, Parr et al. 2014)
   - Recovery (0–100): ready to train again?
       training each muscle still carries: fractional sets fading to zero over 72 h,
         a muscle is "ready" 48 h after a hard session (NSCA)                           35
       last night's sleep (Apple Health, or the hours you tap in until it syncs)        25
       HRV: 7-day average vs your own 30-day normal, flagged below −0.5 SD
         (Plews et al. 2013; Australian Institute of Sport HRV guide)                   15
       resting heart rate vs your normal (+5 bpm = strained)                            10
       yesterday's protein and calories                                                 15
       minus yesterday's heavy drinking, as above
   - Adherence: training days over the last 4 weeks vs your weekly target (from your
     activity level, or set your own), plus protein hit on training days.

   Calories burned are an estimate (MET × kg × hours; Compendium of Physical Activities,
   Herrmann et al. 2024; ACSM running and walking equations). They're shown, never added
   to your calorie goal: your activity level already counts your training.
   1-rep max: Epley, weight × (1 + reps/30).
   Storage: S.exercises (your exercise list, with photos); S.days[ds].workouts (logged
   entries: weights in lb, distance in miles); S.days[ds].woHide (Health workouts you
   removed from that day); S.goals.woPerWk (your weekly target, optional). */

const WO_MUS = ["chest","back","shoulders","biceps","triceps","forearms","abs","quads","hamstrings","glutes","calves"];
const WO_MUS_LABEL = {chest:"Chest", back:"Back", shoulders:"Shoulders", biceps:"Biceps", triceps:"Triceps", forearms:"Forearms", abs:"Core", quads:"Quads", hamstrings:"Hamstrings", glutes:"Glutes", calves:"Calves"};
const WO_EQ_LABEL = {machine:"Machine", barbell:"Barbell", dumbbell:"Dumbbell", cable:"Cable", bodyweight:"Bodyweight", kettlebell:"Kettlebell", band:"Band", cardio:"Cardio machine", other:"Other"};
const WO_EQ = Object.keys(WO_EQ_LABEL);
const WO_RIR = [{v:0, l:"Failure"}, {v:1.5, l:"1–2 left"}, {v:3.5, l:"3–4 left"}, {v:5, l:"5+ left"}];
const WO_SET_TARGET = 10;
const WO_TINT = MEAL_COLOR.workout; /* 2026.12.02-s: the deepest orange of the meal ramp */
const WK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="#3a2508" stroke-width="2.2" stroke-linecap="round"><path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/></svg>';
const WK_CARDIO_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="#3a2508" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l2.5-5 4 10 2.5-5H21"/></svg>';

/* Starter list. [name, equipment, main muscles, also worked, MET]; cardio: [name, equipment, MET, pace formula]. */
const WO_CAT = (function(){
  const st = [
    ["Bench press","barbell","chest","triceps shoulders",5],
    ["Incline dumbbell press","dumbbell","chest","shoulders triceps",5],
    ["Chest press machine","machine","chest","triceps shoulders",3.5],
    ["Pec deck fly","machine","chest","",3.5],
    ["Cable fly","cable","chest","",3.5],
    ["Push-up","bodyweight","chest","triceps shoulders abs",3.8],
    ["Dips","bodyweight","triceps chest","shoulders",5],
    ["Overhead press","barbell","shoulders","triceps",5],
    ["Shoulder press machine","machine","shoulders","triceps",3.5],
    ["Lateral raise","dumbbell","shoulders","",3.5],
    ["Rear delt fly","machine","shoulders","back",3.5],
    ["Face pull","cable","shoulders","back",3.5],
    ["Pull-up","bodyweight","back","biceps forearms",5],
    ["Lat pulldown","machine","back","biceps",3.5],
    ["Seated cable row","cable","back","biceps",3.5],
    ["Barbell row","barbell","back","biceps forearms",5],
    ["Dumbbell row","dumbbell","back","biceps",3.5],
    ["Shrug","dumbbell","back","forearms",3.5],
    ["Deadlift","barbell","hamstrings glutes back","quads forearms",6],
    ["Romanian deadlift","barbell","hamstrings glutes","back",5],
    ["Back squat","barbell","quads glutes","hamstrings abs",5],
    ["Goblet squat","kettlebell","quads glutes","abs",5],
    ["Leg press","machine","quads glutes","hamstrings",5],
    ["Hack squat","machine","quads glutes","",5],
    ["Bulgarian split squat","dumbbell","quads glutes","hamstrings",5],
    ["Walking lunge","dumbbell","quads glutes","hamstrings",5],
    ["Leg extension","machine","quads","",3.5],
    ["Leg curl","machine","hamstrings","",3.5],
    ["Hip thrust","barbell","glutes","hamstrings",5],
    ["Kettlebell swing","kettlebell","glutes hamstrings","back abs",6],
    ["Calf raise","machine","calves","",3.5],
    ["Bicep curl","dumbbell","biceps","forearms",3.5],
    ["Hammer curl","dumbbell","biceps forearms","",3.5],
    ["Preacher curl","machine","biceps","",3.5],
    ["Triceps pushdown","cable","triceps","",3.5],
    ["Overhead triceps extension","cable","triceps","",3.5],
    ["Skull crusher","barbell","triceps","",3.5],
    ["Cable crunch","cable","abs","",3.5],
    ["Hanging leg raise","bodyweight","abs","forearms",3.5]
  ];
  const ca = [
    ["Running","other",9.8,"run"], ["Treadmill run","cardio",9.8,"run"], ["Walking","other",3.5,"walk"],
    ["Incline walk","cardio",6,""], ["Cycling","other",7,""], ["Stationary bike","cardio",6.8,""],
    ["Elliptical","cardio",5,""], ["Rowing machine","cardio",7,""], ["Stair climber","cardio",9,""],
    ["Swimming","other",5.8,""], ["HIIT","bodyweight",8,""], ["Jump rope","other",11.8,""],
    ["Hiking","other",6,""], ["Yoga","bodyweight",2.5,""]
  ];
  return st.map(a=>({n:a[0], k:"s", eq:a[1], p:a[2].split(" "), s:a[3] ? a[3].split(" ") : [], met:a[4]}))
    .concat(ca.map(a=>({n:a[0], k:"c", eq:a[1], p:[], s:[], met:a[2], pace:a[3]})));
})();

/* ---------- small helpers ---------- */
const woKey = n => String(n||"").trim().toLowerCase();
const woMin = t => { const m = /^(\d{1,2}):(\d{2})/.exec(t||""); return m ? (+m[1])*60 + (+m[2]) : null; };
const woHHMM = mins => { const m = ((Math.round(mins)%1440)+1440)%1440; return String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0"); };
const woNowMin = () => { const n = new Date(); return n.getHours()*60+n.getMinutes(); };
const woTone = v => v>=75 ? "hi" : v>=50 ? "mid" : "lo";
function woLib(){ if(!Array.isArray(S.exercises)) S.exercises = []; return S.exercises; }
function woFind(n){ const k = woKey(n); return woLib().find(x=>woKey(x.n)===k) || WO_CAT.find(x=>woKey(x.n)===k) || null; }
function woImg(n){ const k = woKey(n), x = woLib().find(y=>woKey(y.n)===k); return (x && safeImg(x.img)) || ""; }
function woDayList(ds){ const d = S.days && S.days[ds]; return d && Array.isArray(d.workouts) ? d.workouts : []; }
function woSetsDone(e){ return (e.sets||[]).filter(s=>+s.r>0); }
/* reps left in the tank → how much a set counts: 0–2 left full, 3–4 left 0.85, 5+ left half (Robinson et al. 2024) */
function woEffort(rir){ return rir==null || rir==="" || isNaN(rir) ? 1 : rir<=2 ? 1 : rir<5 ? 0.85 : 0.5; }
function woHard(e){ return e.k==="c" ? 0 : woSetsDone(e).length*woEffort(e.rir); }
function woE1(w, r){ return w>0 && r>0 ? (r===1 ? w : w*(1+r/30)) : 0; }
function woBestE1(e){ return woSetsDone(e).reduce((b,s)=>Math.max(b, woE1(+s.w||0, +s.r)), 0); }
function woEntryMins(e){ return e.k==="c" ? (+e.dur||0) : (+e.dur>0 ? +e.dur : woSetsDone(e).length*2.5); }
function woWDisp(lb){ return typeof wDisp==="function" ? wDisp(lb) : Math.round(lb*10)/10; }
function woWUnit(){ return typeof wUnit==="function" ? wUnit() : "lb"; }
const woMet = () => typeof wIsMet==="function" && wIsMet();
const woDistDisp = mi => woMet() ? Math.round(mi*1.609344*100)/100 : Math.round(mi*100)/100;
const woDistUnit = () => woMet() ? "km" : "mi";
function woMET(e){
  const c = woFind(e.n) || {};
  let met = +e.met || +c.met || (e.k==="c" ? 6 : 3.5);
  const pace = e.pace || c.pace;
  if(e.k==="c" && pace && e.dur>0 && e.dist>0){
    const mpm = e.dist*1609.344/e.dur; /* metres per minute; ACSM: VO2 = 0.2·speed + 3.5 running, 0.1·speed + 3.5 walking */
    met = Math.max(2, Math.min(20, ((pace==="run" ? 0.2 : 0.1)*mpm + 3.5)/3.5));
  }
  if(e.k!=="c" && e.rir!=null && e.rir!=="" && +e.rir<=2 && met<6) met = 6; /* near failure = vigorous lifting */
  return met;
}
function woKcal(e){
  const kg = scoreBodyKg(), mins = woEntryMins(e);
  return kg>0 && mins>0 ? woMET(e)*kg*mins/60 : 0;
}
function woSummary(e){
  if(e.k==="c"){
    const a = [];
    if(+e.dur>0) a.push(Math.round(e.dur)+" min");
    if(+e.dist>0) a.push(woDistDisp(+e.dist)+" "+woDistUnit());
    if(+e.hr>0) a.push(Math.round(e.hr)+" bpm");
    return a.join(" · ") || "cardio";
  }
  const s = woSetsDone(e); if(!s.length) return "no sets";
  const same = s.every(x=>+x.r===+s[0].r && +(x.w||0)===+(s[0].w||0));
  const top = Math.max.apply(null, s.map(x=>+x.w||0));
  const wt = top>0 ? woWDisp(top)+" "+woWUnit() : (e.eq==="bodyweight" ? "bodyweight" : "");
  return (same ? s.length+" × "+s[0].r : s.map(x=>x.r).join(", ")+" reps")+(wt ? " · "+wt : "");
}

/* ---------- Apple Health workouts (cached: the import is parsed once per change) ---------- */
let woHlRev = -1, woHlObj = null, woHlIdx = {};
const WO_HL_STRENGTH = /strength|core training|cross training/i;
/* 2026.12.02-ae: re-read only when the export changed (hlRev in health.js), not on every call */
function woHealth(){
  const rev = typeof hlRev!=="undefined" ? hlRev : 0;
  if(rev!==woHlRev){
    woHlRev = rev; woHlIdx = {};
    woHlObj = typeof hlLoad==="function" ? hlLoad() : null;
    ((woHlObj && woHlObj.workouts) || []).forEach(w=>{ if(w && w.d) (woHlIdx[w.d.slice(0,10)] || (woHlIdx[w.d.slice(0,10)] = [])).push(w); });
  }
  return woHlObj;
}
function woHlDay(ds){
  woHealth();
  const hide = ((S.days && S.days[ds]) || {}).woHide || [];
  return (woHlIdx[ds] || []).filter(w=>hide.indexOf(w.d)<0).map(w=>{
    const st = woMin(w.d.slice(11,16)) || 0, m = +w.m || 0;
    return {key:w.d, n:w.t || "Workout", start:st, end:st+m, m, kcal:+w.k||0, hr:+w.h||0, km:+w.km||0, strength:WO_HL_STRENGTH.test(w.t||"")};
  });
}

/* ---------- Apple Health strength workouts: what they trained (2026.12.02-k) ----------
   Health keeps a strength workout's time, calories and heart rate, never its sets. One tap
   says what it trained, and Fuel estimates the hard sets from the time: about one every
   3.5 min after a 5-min warm-up (a working set plus 2–3 min rest, as in Schoenfeld et al.
   2016's rest-interval work), shared across that split's muscles. Exercises you log during
   the workout count instead of the estimate. Core Training needs no tap. */
const WO_SPLIT = {
  push:{l:"Push", m:{chest:.4, shoulders:.3, triceps:.3}},
  pull:{l:"Pull", m:{back:.65, biceps:.35}},
  legs:{l:"Legs", m:{quads:.35, hamstrings:.25, glutes:.25, calves:.15}},
  upper:{l:"Upper", m:{chest:.25, back:.3, shoulders:.2, biceps:.125, triceps:.125}},
  full:{l:"Full body", m:{chest:.15, back:.2, shoulders:.1, quads:.2, hamstrings:.1, glutes:.15, abs:.1}},
  core:{l:"Core", m:{abs:1}}
};
const woEstSets = m => Math.max(0, Math.min(30, ((+m||0)-5)/3.5));
function woHlSplit(ds, w){
  const sp = ((((S.days||{})[ds]||{}).woSplit)||{})[w.key];
  return WO_SPLIT[sp] ? sp : /core/i.test(w.n) ? "core" : null;
}
/* each Health strength workout that day: logged (you logged strength exercises during it), est or ask */
function woHlStrength(ds){
  const all = woHlDay(ds), list = woDayList(ds);
  return all.filter(w=>w.strength).map(w=>{
    const inWin = e => { const t = woMin(e.t); return t!=null ? t>=w.start-30 && t<=w.end+60 : all.length===1; };
    if(list.some(e=>e.k!=="c" && inWin(e))) return {w, st:"logged"};
    const sp = woHlSplit(ds, w), tot = woEstSets(w.m);
    if(!sp) return {w, st:"ask", tot};
    const hs = {};
    Object.keys(WO_SPLIT[sp].m).forEach(m=>{ const v = Math.round(tot*WO_SPLIT[sp].m[m]*2)/2; if(v>0) hs[m] = v; });
    return {w, st:"est", sp, tot, hs};
  });
}
/* the day's logged exercises plus the estimated ones standing in for Health strength workouts */
function woDayEntries(ds){
  const est = woHlStrength(ds).filter(x=>x.st==="est" && Object.keys(x.hs).length)
    .map(x=>({id:"hl:"+x.w.key, n:x.w.n, t:woHHMM(x.w.end), k:"s", est:x.sp, hs:x.hs, p:Object.keys(x.hs), s:[]}));
  return est.length ? woDayList(ds).concat(est) : woDayList(ds);
}
function woSetSplit(ds, key, sp){
  const d = S.days[ds] || (S.days[ds] = emptyDay()), m = d.woSplit || (d.woSplit = {}), was = m[key];
  if(sp) m[key] = sp; else delete m[key];
  if(!Object.keys(m).length) delete d.woSplit;
  save(); haptic(); renderDiary();
  return was;
}
function woSplitChips(key, cur){
  return Object.keys(WO_SPLIT).map(k=>`<button type="button" class="chip${cur===k ? " sel" : ""}" data-wosp="${k}" data-wokey="${esc(key)}">${WO_SPLIT[k].l}</button>`).join("");
}
function woSplitToast(ds, key, sp, was){
  const tot = woEstSets((woHlDay(ds).find(w=>w.key===key)||{}).m), mus = Object.keys(WO_SPLIT[sp].m).map(m=>WO_MUS_LABEL[m].toLowerCase());
  const list = mus.length>1 ? mus.slice(0,-1).join(", ")+" and "+mus[mus.length-1] : mus[0];
  showToast(WO_SPLIT[sp].l+": about "+Math.round(tot)+" hard sets for "+list, "Undo", ()=>{ woSetSplit(ds, key, was||null); if(typeof woRelist==="function") woRelist(); });
}

/* ---------- after an Apple Health import: say which workouts came in ---------- */
const woHlNew = {};
const woShortName = t => String(t||"Workout").replace(/^Traditional Strength Training$/, "Strength").replace(/^Functional Strength Training$/, "Functional strength").replace(/^High Intensity Interval Training$/, "HIIT");
function woOnImport(prev, res){
  const had = {}; ((prev && prev.workouts) || []).forEach(w=>{ if(w && w.d) had[w.d] = 1; });
  const today = todayStr(), from = addDays(today, -1);
  const add = ((res && res.workouts) || []).filter(w=>w && w.d && !had[w.d] && w.d.slice(0,10)>=from && w.d.slice(0,10)<=today);
  if(!add.length) return null;
  const until = Date.now()+10*60000;
  add.forEach(w=>{ woHlNew[w.d] = until; });
  const day = add[add.length-1].d.slice(0,10), one = add.every(w=>w.d.slice(0,10)===day);
  const names = add.slice(0,3).map(w=>woShortName(w.t)+" "+(w.km>0 ? woDistDisp(w.km/1.609344)+" "+woDistUnit() : (w.m||0)+" min")).join(", ")+(add.length>3 ? " +"+(add.length-3) : "");
  if(typeof showToast==="function") showToast("From Apple Health: "+names+" added to "+(one ? (day===today ? "today" : "yesterday") : "your diary"), "View", ()=>{
    dayOffset = Math.round((new Date(day+"T12:00:00")-new Date(today+"T12:00:00"))/864e5);
    if(S.logFold && S.logFold.workout){ delete S.logFold.workout; save(); } /* "View" opens a folded Workout panel */
    showView("diary"); renderDiary();
    const c = document.getElementById("woCard"); if(c && c.scrollIntoView) c.scrollIntoView({behavior:"smooth", block:"center"});
  });
  return add;
}
/* a new row glows once, the first time it's on screen (the animation waits while the diary is hidden) */
if(typeof document!=="undefined") document.addEventListener("animationend", ev=>{
  const r = ev.target; if(!r || !r.classList || !r.classList.contains("wonew")) return;
  delete woHlNew[r.dataset.wohl]; r.classList.remove("wonew");
});

/* ---------- sessions: Health workouts plus the exercises you logged during them ---------- */
function woSessions(ds){
  const hl = woHlDay(ds), ses = hl.map(w=>({start:w.start, end:w.end, hl:w, items:[], strength:w.strength})), loose = [];
  woDayList(ds).forEach(e=>{
    const t = woMin(e.t);
    const s = t!=null ? ses.find(x=>x.hl && t>=x.start-30 && t<=x.end+60) : (hl.length===1 ? ses[0] : null);
    if(s){ s.items.push(e); if(e.k!=="c") s.strength = true; } else loose.push(e);
  });
  let cur = null;
  loose.filter(e=>woMin(e.t)!=null).sort((a,b)=>woMin(a.t)-woMin(b.t)).forEach(e=>{
    const t = woMin(e.t), st = Math.max(0, t-woEntryMins(e));
    if(cur && st-cur.end<=90){ cur.items.push(e); cur.end = Math.max(cur.end, t); }
    else{ cur = {start:st, end:t, hl:null, items:[e], strength:false}; ses.push(cur); }
    if(e.k!=="c") cur.strength = true;
  });
  const un = loose.filter(e=>woMin(e.t)==null);
  if(un.length) ses.push({start:null, end:null, hl:null, items:un, strength:un.some(e=>e.k!=="c")});
  return ses.sort((a,b)=>(a.start==null ? 1e4 : a.start)-(b.start==null ? 1e4 : b.start));
}
function woDayHas(ds){ return woDayList(ds).length>0 || woHlDay(ds).length>0; }
function woTrainDays(ds, n){ const out = []; for(let i=0;i<n;i++){ const k = addDays(ds,-i); if(woDayHas(k)) out.push(k); } return out; }
function woWeekStart(ds){ return addDays(ds, -((new Date(ds+"T12:00:00").getDay()+6)%7)); }
function woTarget(){
  const g = (S.goals||{});
  if(+g.woPerWk>0) return Math.min(7, Math.round(+g.woPerWk));
  /* from your activity level; 2 days a week is the floor for muscle-strengthening work (WHO 2020) */
  return {sedentary:2, light:2, moderate:4, active:4, very:6, extra:6}[(g.profile||{}).activityKey] || 3;
}
function woWeek(ds){
  const ws = woWeekStart(ds), days = [];
  for(let i=0;i<7;i++){ const k = addDays(ws,i); if(k>ds) break; if(woDayHas(k)) days.push(k); }
  return {ws, days, done:days.length, target:woTarget()};
}
/* weekly fractional hard sets per muscle (direct 1, also-worked 0.5), and the days each muscle was hit directly */
function woMuscleWeek(ds){
  const sets = {}, days = {}, est = {};
  for(let i=0;i<7;i++){
    const k = addDays(ds,-i);
    woDayEntries(k).forEach(e=>{
      if(e.hs){ Object.keys(e.hs).forEach(m=>{ sets[m] = (sets[m]||0)+e.hs[m]; (days[m] || (days[m] = {}))[k] = 1; est[m] = 1; }); return; }
      const h = woHard(e); if(!(h>0)) return;
      const p = e.p||[];
      p.forEach(m=>{ sets[m] = (sets[m]||0)+h; (days[m] || (days[m] = {}))[k] = 1; });
      (e.s||[]).forEach(m=>{ if(p.indexOf(m)<0) sets[m] = (sets[m]||0)+h*0.5; });
    });
  }
  return {sets, days, est};
}
function woProtTarget(ds){
  const kg = scoreBodyKg();
  if(kg>0) return {g:1.6*kg, kg};
  const p = dayMacGoals(ds).p;
  return p>0 ? {g:p, kg:0} : null;
}
/* when food was eaten: the log time when it's the same day and fits the meal, else your usual meal time */
const WO_MEAL_WIN = {breakfast:[240,690], lunch:[600,960], dinner:[900,1439], snacks:[0,1439], supplements:[0,1439]};
const WO_MEAL_DEF = {breakfast:480, lunch:750, dinner:1110};
function woEatMin(e, ds, m){
  const ts = parseInt(String(e.id||"").slice(0,8), 36);
  if(ts>1.4e12 && ts<4.1e12){
    const dt = new Date(ts);
    if(dstr(dt)===ds){ const t = dt.getHours()*60+dt.getMinutes(), w = WO_MEAL_WIN[m] || [0,1439]; if(t>=w[0] && t<=w[1]) return t; }
  }
  return WO_MEAL_DEF[m]==null ? null : woUsualMeal(m);
}
function woEats(ds){
  const d = S.days && S.days[ds], out = []; if(!d) return out;
  MEALS.forEach(m=>(d.meals[m]||[]).forEach(e=>{
    if(!e || !(+e.p>0 || +e.cal>0)) return;
    const t = woEatMin(e, ds, m); if(t!=null) out.push({t, p:+e.p||0, c:+e.c||0, k:+e.cal||0, n:e.n||""});
  }));
  return out.sort((a,b)=>a.t-b.t);
}
const woNeed = kg => Math.min(40, Math.max(20, kg>0 ? 0.25*kg : 20));
/* What you ate before and after one workout.
   Before: a meal with protein (0.25 g/kg, 20–40 g) and some carbs in the 4 h before
     (Kerksick et al. 2017, ISSN). Something eaten but light on protein counts half;
     nothing in 4 h = trained fasted, 0 — then protein right after matters more.
   After: 0.25 g/kg protein from the start of the workout to 2 h after it. A protein meal
     before stretches that: the two should land within about 4–5 h of each other
     (Aragon & Schoenfeld 2013). Later (up to 6 h) counts half. */
function woFuelSession(s, eats, need, live, now){
  const sum = (a, b, f) => eats.filter(x=>x.t>=a && x.t<b).reduce((v,x)=>v+x[f||"p"], 0);
  const pre = eats.filter(x=>x.t>=s.start-240 && x.t<s.start);
  const bP = sum(s.start-240, s.start), bK = sum(s.start-240, s.start, "k");
  const before = {p:bP, k:bK, fasted:bK<150, pend:false, got:null};
  if(bP>=need) before.got = 1;
  else if(live && now<s.start) before.pend = true;
  else before.got = bK>=150 ? 0.5 : 0;
  const lastPre = before.got===1 && pre.length ? pre[pre.length-1].t : null;
  const by = Math.max(s.end+120, lastPre!=null ? lastPre+300 : 0);
  /* 2026.12.08-b: future = a session logged for later today. Its after-window is still to do, but not
     due: at 10 AM a 5:30 PM session read "Get 21 g protein by 7:30 PM" in the due colour. */
  const after = {p:sum(s.start, by+1), by, pend:false, late:false, got:null, future:false};
  if(after.p>=need) after.got = 1;
  else if(live && now<=by){ after.pend = true; after.future = now < s.start; }
  else{
    const lp = sum(s.start, s.end+361);
    if(lp>=need){ after.got = 0.5; after.p = lp; }
    else if(live && now<=s.end+360){ after.pend = true; after.late = true; after.by = s.end+360; after.p = lp; }
    else after.got = 0;
  }
  const lo = s.start-240, hi = Math.max(after.by, s.end+120);
  return {s, need, before, after, lo, hi, eats:eats.filter(x=>x.t>=lo && x.t<=hi)};
}
function woFuel(ds){
  const ses = woSessions(ds).filter(s=>s.start!=null); if(!ses.length) return null;
  const need = woNeed(scoreBodyKg()), eats = woEats(ds), live = ds===todayStr();
  return ses.map(s=>woFuelSession(s, eats, need, live, live ? woNowMin() : 1e4));
}
function woFuelWhy(f, side){
  const n = Math.round(f.need), x = f[side], P = Math.round(x.p);
  /* 2026.12.02-l: one short line each; the timeline and the Training sheet carry the detail */
  if(side==="before"){
    if(x.pend) return "Eat ~"+n+" g protein + some carbs before "+fmtClock(f.s.start)+".";
    if(x.got===1) return P+" g protein in the 4 h before ✓";
    if(x.got===0.5) return "Ate before, but only "+P+" g protein.";
    return "Trained fasted — protein after counts more.";
  }
  if(x.pend) return x.late ? "Late: "+Math.max(1, n-P)+" g protein by "+fmtClock(x.by)+" still counts half."
    : "Get "+Math.max(1, n-P)+" g protein by "+fmtClock(x.by)+".";
  if(x.got===1) return P+" g protein by "+fmtClock(x.by)+" ✓";
  if(x.got===0.5) return "Protein came late: half credit.";
  return "No protein after training.";
}
/* the state the Gain or lose tile glows for: due = the window after is open and short,
   short = before or after came up short, ok = both covered */
function woFuelAlert(ds){
  const fu = woFuel(ds); if(!fu) return null;
  const due = fu.find(f=>f.after.pend && !f.after.future);
  if(due) return {kind:"due", f:due, fu};
  const sh = fu.find(f=>(f.after.got!=null && f.after.got<1) || (f.before.got!=null && f.before.got<1));
  if(sh) return {kind:"short", f:sh, fu};
  if(fu.some(f=>f.before.pend)) return {kind:"plan", f:fu.find(f=>f.before.pend), fu};
  return {kind:"ok", f:fu[fu.length-1], fu};
}
function woAlcPen(ds, kg){
  const d = S.days && S.days[ds]; if(!d) return {pts:0};
  const std = alcData(d).std; if(!(std>0)) return {pts:0};
  const gkg = std*14/(kg>0 ? kg : 80); /* one US standard drink = 14 g alcohol */
  const pts = gkg>=1.5 ? 15 : gkg>=1 ? 10 : gkg>=0.5 ? 5 : 0;
  return {pts, std, gkg};
}
function woTotal(parts, pen){
  let got = 0, max = 0, pot = 0;
  parts.forEach(p=>{ if(p.got==null) return; max += p.max; got += p.got*p.max; pot += (p.live ? 1 : p.got)*p.max; });
  if(max<20) return null;
  const cl = v => Math.max(0, Math.min(100, Math.round(v)));
  return {score:cl(100*got/max - pen.pts), pot:cl(100*pot/max - pen.pts), max};
}

/* ---------- Growth ---------- */
function woGrowth(ds){
  ds = ds || viewDate();
  if(!woTrainDays(ds, 7).length) return null;
  const live = ds===todayStr() && !dayDone(ds), kg = scoreBodyKg(), parts = [], mw = woMuscleWeek(ds);
  /* muscles you trained directly; sets they got as a helper still add to their total */
  const trained = Object.keys(mw.sets).filter(m=>mw.days[m] && mw.sets[m]>=1).sort((a,b)=>mw.sets[b]-mw.sets[a]);
  if(trained.length){
    const got = trained.reduce((a,m)=>a+Math.min(1, mw.sets[m]/WO_SET_TARGET), 0)/trained.length;
    const short = trained.filter(m=>mw.sets[m]<WO_SET_TARGET);
    parts.push({k:"stim", label:"Hard sets per muscle, 7 days", max:35, got,
      why: (short.length ? short.slice(0,4).map(m=>WO_MUS_LABEL[m]+" "+(mw.est[m] ? "~" : "")+r1(mw.sets[m])+"/"+WO_SET_TARGET).join(" · ")+(short.length>4 ? " …" : "")
        : "Every muscle you trained has "+WO_SET_TARGET+"+ hard sets this week ✓")
        + (trained.some(m=>mw.est[m]) ? " (~ includes sets estimated from Apple Health strength time)" : "")});
    const two = trained.filter(m=>Object.keys(mw.days[m]).length>=2);
    parts.push({k:"freq", label:"Each muscle twice a week", max:10, got:two.length/trained.length,
      why: two.length===trained.length ? "Every muscle trained on 2+ days ✓" : "Once so far: "+trained.filter(m=>two.indexOf(m)<0).map(m=>WO_MUS_LABEL[m]).join(", ")});
  } else {
    let ask = false; for(let i=0;i<7 && !ask;i++) ask = woHlStrength(addDays(ds,-i)).some(x=>x.st==="ask");
    parts.push({k:"stim", label:"Hard sets per muscle, 7 days", max:35, got:null, why: ask
      ? "Tap what your Apple Health strength workout trained (in the Workout panel), or log its exercises, and this counts each muscle's weekly sets."
      : "Log exercises with sets and muscles and this counts each muscle's weekly sets."});
  }
  /* today's food is judged against where you'd be by now (your usual breakfast to dinner),
     so the score doesn't sit low all morning; once the day is over it's the full target */
  const t = totals(ds), pt = woProtTarget(ds), frac = live ? woPaceFrac() : 1;
  if(pt && (t.cal>0 || live)){
    if(live && frac<0.15) parts.push({k:"prot", label:"Protein, 1.6 g/kg", max:20, got:null, pend:true, why:Math.round(pt.g)+" g to get today."});
    else{
      const got = Math.min(1, t.p/(pt.g*frac)), behind = pt.g*frac-t.p;
      parts.push({k:"prot", label:"Protein, 1.6 g/kg", max:20, got, live: live && t.p<pt.g,
        why: Math.round(t.p)+" of "+Math.round(pt.g)+" g"+(t.p>=pt.g ? " ✓" : live ? (behind>2 ? " — "+Math.round(behind)+" g behind pace for this time" : " — on pace") : "")});
    }
  }
  if(woSessions(ds).length){
    const fu = woFuel(ds);
    if(fu){
      const mean = side => { const k = fu.filter(f=>f[side].got!=null); return k.length ? k.reduce((a,f)=>a+f[side].got, 0)/k.length : null; };
      const pick = side => fu.find(f=>f[side].pend || (f[side].got!=null && f[side].got<1)) || fu[fu.length-1];
      const b = mean("before"), a = mean("after");
      parts.push({k:"pre", label:"Fuel before the workout", max:7, got:b, pend:b==null, why:woFuelWhy(pick("before"), "before")});
      parts.push({k:"post", label:"Protein after the workout", max:8, got:a, pend:a==null, why:woFuelWhy(pick("after"), "after")});
    } else parts.push({k:"post", label:"Protein after the workout", max:8, got:null, why:"Add the time you trained to check what you ate before and after."});
  }
  const g = dayGoal(ds);
  if(g>0 && (t.cal>0 || live) && !(live && frac<0.15)){
    const r = t.cal/(g*frac), got = r>=0.9 ? 1 : r>=0.75 ? 0.5 : 0;
    parts.push({k:"energy", label:"Enough calories", max:10, got, live: live && t.cal<0.9*g,
      why: Math.round(t.cal).toLocaleString()+" of "+Math.round(g).toLocaleString()+" kcal"+(t.cal>=0.9*g ? " ✓" : live ? (got>=1 ? " — on pace" : " — behind pace for this time") : "")});
  }
  const sl = woSleep(ds);
  parts.push(sl ? {k:"sleep", label:"Sleep last night", max:10, got:woSleepGot(sl.h), why:woSleepWhy(sl)}
    : {k:"sleep", label:"Sleep last night", max:10, got:null, why:"Not imported yet. Tap your hours in the Training sheet."});
  const pen = woAlcPen(ds, kg), tot = woTotal(parts, pen);
  return tot ? Object.assign(tot, {parts, pen, live, trained, sets:mw.sets}) : null;
}
/* share of today's eating that's usually done by now: your usual breakfast (−30 min) to dinner (+1 h) */
function woUsualMeal(m){
  /* your learned time once it's real (3+ logs, inside that meal's normal hours), else a typical one */
  const st = typeof mealTimeStats==="function" ? mealTimeStats(m, null) : null, w = WO_MEAL_WIN[m];
  return st && st.n>=3 && st.avg>=w[0] && st.avg<=w[1] ? st.avg : WO_MEAL_DEF[m];
}
function woPaceFrac(){
  let a = woUsualMeal("breakfast")-30, b = woUsualMeal("dinner")+60;
  if(b-a<360){ a = WO_MEAL_DEF.breakfast-30; b = WO_MEAL_DEF.dinner+60; }
  return Math.max(0, Math.min(1, (woNowMin()-a)/(b-a)));
}
/* last night's sleep (filed under the day you woke up): Apple Health first, else the hours you tapped in.
   7 h+ full, 6–7 h half, under 6 h none (Lamon et al. 2021: one night without sleep, −18% muscle
   protein synthesis; adults need 7 h+, AASM/SRS 2015) */
function woSleep(ds){
  const h = woHealth(), sd = h && h.days && h.days[ds];
  if(sd && sd.slp>0) return {h:sd.slp, src:"health"};
  const m = +(((S.days||{})[ds]||{}).sleepH);
  return m>0 ? {h:m, src:"you"} : null;
}
const woSleepGot = hrs => hrs>=7 ? 1 : hrs>=6 ? 0.5 : 0;
const woSleepWhy = sl => (sl.src==="you" ? "About "+r1(sl.h)+" h (you entered)" : woHrs(sl.h)+" (Apple Health)")+(sl.h>=7 ? " ✓" : " — 7 h+ is the line");
const woHrs = v => { const m = Math.round(v*60); return Math.floor(m/60)+" h "+String(m%60).padStart(2,"0")+" min"; };

/* ---------- Recovery ---------- */
function woRecovery(ds){
  ds = ds || viewDate();
  if(!woTrainDays(ds, 14).length) return null;
  const isToday = ds===todayStr(), nowMs = isToday ? Date.now() : new Date(ds+"T09:00:00").getTime();
  const kg = scoreBodyKg(), parts = [], load = {}, last = {};
  let anyMus = false;
  for(let i=0;i<14;i++){
    const k = addDays(ds,-i);
    woDayEntries(k).forEach(e=>{
      const per = e.hs || null, hs = per ? 1 : woHard(e); if(!(hs>0) || !(e.p||[]).length) return;
      anyMus = true; if(i>3) return;
      const tm = woMin(e.t), at = new Date(k+"T"+woHHMM(tm!=null ? tm : (k===todayStr() ? woNowMin() : 1080))+":00").getTime();
      const hrs = (nowMs-at)/3.6e6; if(hrs<0) return;
      const dec = Math.max(0, 1-hrs/72);
      const add = (m, f) => { load[m] = (load[m]||0)+hs*f*dec; const L = last[m]; if(!L || at>L.at+6*3.6e6) last[m] = {at, sets:hs*f}; else if(Math.abs(at-L.at)<=6*3.6e6){ L.sets += hs*f; L.at = Math.max(L.at, at); } };
      if(per){ Object.keys(per).forEach(m=>add(m, per[m])); return; } /* estimated sets per muscle */
      (e.p||[]).forEach(m=>add(m, 1));
      (e.s||[]).forEach(m=>{ if((e.p||[]).indexOf(m)<0) add(m, 0.5); });
    });
  }
  const mus = Object.keys(last).filter(m=>last[m].sets>=1).map(m=>{
    const ready = last[m].at + (last[m].sets>=4 ? 48 : 24)*3.6e6;
    return {m, load:load[m]||0, ready, ok: ready<=nowMs, fresh:1-Math.min(1, (load[m]||0)/WO_SET_TARGET)};
  }).sort((a,b)=>a.fresh-b.fresh);
  if(anyMus){
    const loaded = mus.filter(x=>x.load>0.5);
    const got = loaded.length ? loaded.reduce((a,x)=>a+x.fresh, 0)/loaded.length : 1;
    const sore = mus.filter(x=>!x.ok);
    parts.push({k:"fresh", label:"Muscles recovered", max:35, got,
      why: sore.length ? sore.slice(0,3).map(x=>WO_MUS_LABEL[x.m]+" ready "+woWhen(x.ready, nowMs)).join(" · ") : "Every muscle is past 48 h since its last hard session ✓"});
  }
  const h = woHealth(), hd = (h && h.days) || {}, sl = woSleep(ds);
  parts.push(sl ? {k:"sleep", label:"Sleep last night", max:25, got:woSleepGot(sl.h), why:woSleepWhy(sl)}
    : {k:"sleep", label:"Sleep last night", max:25, got:null, why:"Not imported yet. Tap your hours below."});
  if(h){
    const vals = (key, a, b) => { const o = []; for(let i=a;i<=b;i++){ const v = (hd[addDays(ds,-i)]||{})[key]; if(v>0) o.push(v); } return o; };
    const mean = a => a.reduce((s,v)=>s+v,0)/a.length;
    const roll = vals("hrv", 0, 6), base = vals("hrv", 7, 36);
    if(roll.length>=3 && base.length>=10){
      const mb = mean(base), sdv = Math.sqrt(base.reduce((s,v)=>s+(v-mb)*(v-mb),0)/(base.length-1)) || 1, z = (mean(roll)-mb)/sdv;
      parts.push({k:"hrv", label:"HRV vs your normal", max:15, got: z>=-0.5 ? 1 : z>=-1 ? 0.5 : 0,
        why: Math.round(mean(roll))+" ms 7-day average vs "+Math.round(mb)+" ms normal"+(z>=-0.5 ? " ✓" : " — below your normal range")});
    }
    const cur = (hd[ds]||{}).rhr || (hd[addDays(ds,-1)]||{}).rhr, rb = vals("rhr", 7, 36);
    if(cur>0 && rb.length>=10){
      const diff = cur-mean(rb);
      parts.push({k:"rhr", label:"Resting heart rate", max:10, got: diff<=2 ? 1 : diff<=5 ? 0.5 : 0,
        why: Math.round(cur)+" bpm vs "+Math.round(mean(rb))+" normal"+(diff<=2 ? " ✓" : " — up "+Math.round(diff)+" bpm")});
    }
  }
  const y = addDays(ds,-1), ty = totals(y);
  if(ty.cal>0){
    const pt = woProtTarget(y), g = dayGoal(y), a = [];
    if(pt) a.push(Math.min(1, ty.p/pt.g));
    if(g>0){ const r = ty.cal/g; a.push(r>=0.9 ? 1 : r>=0.75 ? 0.5 : 0); }
    if(a.length) parts.push({k:"fuel", label:"Yesterday's food", max:15, got:a.reduce((s,v)=>s+v,0)/a.length,
      why: Math.round(ty.p)+" g protein"+(pt ? " of "+Math.round(pt.g) : "")+" · "+Math.round(ty.cal).toLocaleString()+(g>0 ? " of "+Math.round(g).toLocaleString() : "")+" kcal"});
  }
  const pen = woAlcPen(y, kg), tot = woTotal(parts, pen);
  let note = "";
  if(h && h.lastFull && h.lastFull<y) note = "Your Apple Health import runs through "+new Date(h.lastFull+"T12:00:00").toLocaleDateString(undefined,{weekday:"short", month:"short", day:"numeric"})+". Import again to add the nights since.";
  else if(!h) note = "Import Apple Health to add HRV and resting heart rate.";
  return tot ? Object.assign(tot, {parts, pen, mus, note}) : (mus.length ? {score:null, parts, pen, mus, note} : null);
}
function woWhen(ms, nowMs){
  const d = new Date(ms), n = new Date(nowMs);
  const sameDay = dstr(d)===dstr(n);
  return (sameDay ? "" : d.toLocaleDateString(undefined,{weekday:"short"})+" ")+fmtClock(d.getHours()*60+d.getMinutes());
}

/* ---------- Adherence (4 weeks, from your first logged workout if that's sooner) ---------- */
function woAdherence(ds){
  ds = ds || viewDate();
  const days = woTrainDays(ds, 28); if(!days.length) return null;
  const first = days[days.length-1];
  const span = Math.max(7, Math.round((new Date(ds+"T12:00:00")-new Date(first+"T12:00:00"))/864e5)+1);
  const target = woTarget(), expect = target*span/7, freq = Math.min(1, days.length/expect);
  const pDays = days.filter(k=>dayDone(k) && totals(k).cal>0);
  const pHit = pDays.filter(k=>{ const pt = woProtTarget(k); return pt && totals(k).p>=0.9*pt.g; }).length;
  const score = Math.round(100*(pDays.length ? 0.7*freq + 0.3*pHit/pDays.length : freq));
  return {score, target, done:days.length, span, expect, pHit, pN:pDays.length, week:woWeek(ds)};
}

/* ---------- the diary panel ---------- */
function woRowsHTML(ds){
  const ses = woSessions(ds), prs = woPRs(), stg = {};
  woHlStrength(ds).forEach(x=>{ stg[x.w.key] = x; });
  let html = "";
  ses.forEach(s=>{
    if(s.hl){
      /* the row keeps what matters at a glance; heart rate and the rest are one tap away */
      const w = s.hl, sub = [fmtClock(w.start), w.km ? woDistDisp(w.km/1.609344)+" "+woDistUnit() : "", w.kcal ? w.kcal+" kcal" : ""].filter(Boolean).join(" · ");
      const x = stg[w.key], nw = woHlNew[w.key] > Date.now();
      const tag = x && x.st==="est" ? `<span class="wosrc wospl">${WO_SPLIT[x.sp].l}</span>` : "";
      html += `<div class="logrow worow wohl${nw ? " wonew" : ""}" data-wohl="${esc(w.key)}" role="button" tabindex="0"><span class="lthumb woth">${w.strength ? WK_ICON : WK_CARDIO_ICON}</span><span class="nm"><span class="nmt">${esc(w.n)}</span><span class="nmline"><span class="nmsub">${esc(sub)}</span>${tag}<span class="wosrc">Health</span></span></span><span class="kc">${w.m ? w.m+" min" : ""}</span><button class="logdel" data-wohide="${esc(w.key)}" aria-label="Remove ${esc(w.n)} from this day">×</button></div>`;
      if(x && x.st==="ask" && x.tot>=1) html += `<div class="wosplit${nw ? " wonew" : ""}" data-wohl="${esc(w.key)}"><span>What did you train? <small>Counts ~${Math.round(x.tot)} hard sets</small></span><span class="wospc">${woSplitChips(w.key, null)}</span></div>`;
    }
    s.items.forEach(e=>{
      const im = woImg(e.n), pr = !!prs[e.id];
      const kcal = e.k==="c" ? woKcal(e) : 0;
      const sub = e.k==="c"
        ? [+e.dist>0 && +e.dur>0 ? woDistDisp(+e.dist)+" "+woDistUnit() : "", kcal>0 ? "~"+Math.round(kcal)+" kcal" : ""].filter(Boolean).join(" · ") || "Cardio"
        : woSummary(e);
      const kc = e.k==="c" ? (+e.dur>0 ? Math.round(e.dur)+" min" : woDistDisp(+e.dist||0)+" "+woDistUnit()) : woSetsDone(e).length+" set"+(woSetsDone(e).length===1 ? "" : "s");
      html += `<div class="logrow worow${s.hl ? " woin" : ""}" data-woid="${esc(e.id)}" role="button" tabindex="0">${im ? `<span class="lthumb"><img src="${im}" alt=""></span>` : ""}<span class="nm"><span class="nmt">${esc(e.n)}</span><span class="nmline"><span class="nmsub">${esc(sub)}</span>${pr ? '<span class="wopr">PR</span>' : ""}</span></span><span class="kc">${kc}</span><button class="logdel" data-wodel="${esc(e.id)}" aria-label="Remove ${esc(e.n)}">×</button></div>`;
    });
  });
  return {html, n:ses.length};
}
/* entries that beat every earlier log of the same exercise (estimated 1-rep max) when they happened */
function woPRs(){
  const best = {}, out = {};
  Object.keys(S.days||{}).sort().forEach(k=>woDayList(k).slice().sort((a,b)=>(woMin(a.t)||0)-(woMin(b.t)||0)).forEach(e=>{
    if(e.k==="c") return;
    const key = woKey(e.n), b = woBestE1(e);
    if(best[key]>0 && b>best[key]+0.01) out[e.id] = true;
    if(b>(best[key]||0)) best[key] = b;
  }));
  return out;
}
function woRemove(ds, id){
  const d = S.days[ds]; if(!d || !d.workouts) return;
  const ix = d.workouts.findIndex(e=>e.id===id); if(ix<0) return;
  const gone = d.workouts.splice(ix, 1)[0];
  save(); renderDiary();
  showToast("Removed "+gone.n, "Undo", ()=>{ const d2 = S.days[ds]; if(!d2) return; const a = d2.workouts || (d2.workouts = []); if(a.some(e=>e.id===gone.id)) return; a.splice(Math.min(ix, a.length), 0, gone); save(); renderDiary(); });
}
function woCardEl(ds){
  ds = ds || viewDate();
  const card = document.createElement("div");
  card.className = "card mealcard wocard"; card.id = "woCard";
  const rows = woRowsHTML(ds), n = rows.n;
  const gr = woGrowth(ds), rc = woRecovery(ds), ad = woAdherence(ds);
  const rcs = rc && rc.score!=null ? rc.score : null, fa = woFuelAlert(ds);
  const head = n && gr ? {l:"growth", v:gr.score} : rcs!=null ? {l:"recovery", v:rcs} : gr ? {l:"growth", v:gr.score} : null;
  const kc = n+" workout"+(n===1 ? "" : "s")+(head ? `<span class="wo-hsc"> · <b class="wosc ${woTone(head.v)}">${head.v}</b> ${head.l}</span>` : "");
  const top = `<span class="mico" style="background:${WO_TINT}">${WK_ICON}%BADGE%</span><span class="mname"><span class="mlbl">Workout</span>%FOLD%</span><span class="mkcal">${kc}</span><button class="mcopy" data-wocopy="1" aria-label="Repeat a past workout">⧉</button><button class="madd" data-woadd="1" aria-label="Add a workout">+</button>`;
  let html = "";
  /* 2026.12.02-l: three small meters (score + bar) instead of a row of chips; fuel shows only
     when there's something to do now (protein due after, or eat before a planned session) */
  if(gr || rcs!=null || ad){
    const stat = (l, v, txt) => `<span class="wostat"><span>${l}</span><b class="${v==null ? "" : woTone(v)}">${txt}</b><i><u class="${v==null ? "" : woTone(v)}" style="width:${v==null ? 0 : Math.max(4, Math.min(100, v))}%"></u></i></span>`;
    const wk = ad ? ad.week : woWeek(ds);
    html += `<div class="wostrip" data-woinfo="1" role="button" tabindex="0" aria-label="Growth, recovery and this week's workouts">`
      + stat("Growth", gr ? gr.score : null, gr ? gr.score : "–")
      + stat("Recovery", rcs, rcs!=null ? rcs : "–")
      + stat("Week", Math.min(100, Math.round(wk.done/wk.target*100)), wk.done+"/"+wk.target)
      + `<span class="chev2">›</span></div>`;
    if(fa && (fa.kind==="due" || fa.kind==="plan")){
      html += `<div class="wofuel wof-${fa.kind}" data-wofuel="1" role="button" tabindex="0"><span class="wofi" aria-hidden="true">${fa.kind==="due" ? WF_CLOCK : WF_FORK}</span><span>${esc(woFuelWhy(fa.f, fa.kind==="due" ? "after" : "before"))}</span></div>`;
    }
  } else if(ds===todayStr() && !n){
    html += `<div class="wostrip wohint" data-woinfo="1" role="button" tabindex="0">Tap + to log a workout<span class="chev2">›</span></div>`;
  }
  html += rows.html;
  /* 2026.12.04-d: the panel folds like the meal sections (core.js logSecHTML); its header
     already counts the workouts, and the fuel nudge also glows on the Gain or lose card */
  card.innerHTML = logSecHTML("workout", top, html);
  const q = s => card.querySelectorAll(s);
  q("[data-woadd]").forEach(b=>b.onclick = ()=>woOpen({ds}));
  q("[data-wocopy]").forEach(b=>b.onclick = ()=>woOpen({ds, view:"repeat"}));
  q("[data-woinfo]").forEach(b=>{ b.onclick = ()=>woOpenInfo(ds); b.onkeydown = ev=>{ if(ev.key==="Enter"||ev.key===" "){ ev.preventDefault(); b.click(); } }; });
  /* the fuel line opens the Gain or lose card, where the timeline lives */
  q("[data-wofuel]").forEach(b=>{ b.onclick = ()=>{
    const box = document.getElementById("wOutlook"); if(!box) return;
    if(!box.classList.contains("open")){ const hd = box.querySelector(".dhead"); if(hd) hd.click(); }
    if(box.scrollIntoView) box.scrollIntoView({behavior:"smooth", block:"start"});
  }; b.onkeydown = ev=>{ if(ev.key==="Enter"||ev.key===" "){ ev.preventDefault(); b.click(); } }; });
  q(".worow").forEach(r=>{
    r.onclick = ev=>{
      if(ev.target.closest(".logdel")) return;
      if(r.dataset.woid) woOpen({ds, editId:r.dataset.woid});
      else{ const w = woHlDay(ds).find(x=>x.key===r.dataset.wohl); woOpen({ds, t: w ? woHHMM(w.end) : "", hl: w ? w.key : null}); }
    };
    r.onkeydown = ev=>{ if(ev.target===r && (ev.key==="Enter"||ev.key===" ")){ ev.preventDefault(); r.click(); } };
  });
  q(".wosplit [data-wosp]").forEach(b=>b.onclick = ()=>{
    const key = b.dataset.wokey, sp = b.dataset.wosp, was = woSetSplit(ds, key, sp);
    woSplitToast(ds, key, sp, was);
  });
  q("[data-wodel]").forEach(b=>b.onclick = ()=>woRemove(ds, b.dataset.wodel));
  q("[data-wohide]").forEach(b=>b.onclick = ()=>{
    const d = S.days[ds] || (S.days[ds] = emptyDay()), key = b.dataset.wohide;
    (d.woHide || (d.woHide = [])).push(key);
    save(); renderDiary();
    showToast("Removed from this day", "Undo", ()=>{ const d2 = S.days[ds]; if(!d2 || !d2.woHide) return; d2.woHide = d2.woHide.filter(x=>x!==key); save(); renderDiary(); });
  });
  return card;
}

/* ---------- Workout fuel: what you ate around each workout ----------
   Shown in the Gain or lose card (which glows when the window after training is open and
   short, or when before/after came up short) and in the Training sheet.
   2026.12.06-n: two plain steps, Before and After, each with a mark (✓ done, ½ half, ! to do,
   × missed) and one sentence, then one takeaway. The time strip and the progress bars it replaced
   needed a legend to read (a blue dot, a green pill, a red stretch) and a bar showed "full" even
   when the protein came too late to count. */
function woFuelStep(f, side){
  const x = f[side], n = Math.round(f.need), P = Math.round(x.p), g = " (goal "+n+" g)";
  if(side==="before"){
    if(x.pend) return "Eat ~"+n+" g protein and some carbs before "+fmtClock(f.s.start)+".";
    if(x.got===1) return P+" g protein in the 4 h before"+g+".";
    if(x.got===0.5) return "You ate, but only "+P+" g protein"+g+".";
    return "Nothing in the 4 h before: you trained fasted.";
  }
  if(x.pend) return x.late ? "Get "+Math.max(1, n-P)+" g more protein by "+fmtClock(x.by)+": it still counts half."
    : "Get "+Math.max(1, n-P)+" g protein by "+fmtClock(x.by)+".";
  if(x.got===1) return P+" g protein by "+fmtClock(x.by)+g+".";
  if(x.got===0.5) return P+" g protein, but after "+fmtClock(x.by)+", so it counts half.";
  return "No protein in the 6 h after.";
}
/* the one thing to take away: what to do now, or next time */
function woFuelTake(f){
  const b = f.before, a = f.after;
  if(a.pend && !a.future) return a.late ? "Still worth eating protein now." : "Protein in the next "+Math.max(1, Math.round((a.by-woNowMin())/60))+" h counts in full.";
  if(b.pend) return "Plan a protein meal 1–4 h before you train.";
  if(a.future) return "Then protein within 2 h after you finish.";
  if(a.got===1 && b.got===1) return "Fed before and after ✓";
  if(a.got!=null && a.got<1) return "Next time: protein within 2 h after training counts in full.";
  return "Next time: a protein meal 1–4 h before training.";
}
function woFuelHTML(ds, al, full){
  al = al || woFuelAlert(ds); if(!al) return "";
  const bad = x => x.pend || (x.got!=null && x.got<1);
  const nameOf = f => { const items = f.s.items.map(e=>e.n); return f.s.hl ? f.s.hl.n : items.slice(0,2).join(", ")+(items.length>2 ? " +"+(items.length-2) : ""); };
  /* 2026.12.02-l: the full card only for the workout that needs you (or the last one when
     all is well); any other workout that day is one line */
  const focus = full ? null : al.kind==="ok" ? {} : (al.f || al.fu[al.fu.length-1]);
  const st = x => x.pend ? "pend" : x.got===1 ? "ok" : x.got===0.5 ? "half" : "low";
  const MARK = {ok:"✓", half:"½", pend:"!", low:"×"}, SAY = {ok:"done", half:"counts half", pend:"to do", low:"missed"};
  return `<div class="wf wf-${al.kind}">` + al.fu.map(f=>{
    const names = nameOf(f), take = woFuelTake(f), ok = !bad(f.after) && !bad(f.before);
    if(focus && f!==focus) return `<div class="wf-mini${ok ? "" : " bad"}"><b>${fmtClock(f.s.start)}</b><span>${esc(names || "Workout")}</span><em>${esc(take)}</em></div>`;
    const row = (lbl, side) => { const k = st(f[side]);
      return `<div class="wf-r wf-${k}"><i class="wf-mk" aria-hidden="true">${MARK[k]}</i><span><b>${lbl}<span class="sr-only"> (${SAY[k]})</span></b><small>${esc(woFuelStep(f, side))}</small></span></div>`; };
    return `<div class="wf-s"><div class="wf-h"><b>Workout fuel</b><span>${fmtClock(f.s.start)}${names ? " · "+esc(names) : ""}</span></div>`
      + row("Before", "before") + row("After", "after")
      + `<div class="wf-tip${ok ? " wf-tip-ok" : ""}">${esc(take)}</div></div>`;
  }).join("") + `</div>`;
}
let woFuelLast = "";
const WF_CLOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';
const WF_FORK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 2-2.5 5-2 8h2v10"/></svg>';
const WF_BADGE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/></svg>';
function woPaintFuel(ds){
  const box = document.getElementById("wOutlook"), body = document.getElementById("woBody");
  if(!box || !body) return;
  ["due","short","ok","plan"].forEach(k=>box.classList.remove("fuel-"+k));
  const old = box.querySelector(".wf-badge"); if(old) old.remove();
  const hd = box.querySelector(".dhead");
  const al = woFuelAlert(ds);
  /* 2026.12.03-c: keeps the live read paintOutlook put there ("Gaining +0.14 lb") */
  if(hd) hd.setAttribute("aria-label", (hd.dataset.read || "Gain or lose")+", details"+(!al ? "" : al.kind==="due" ? ", protein after your workout is due" : al.kind==="short" ? ", you under-ate around your workout" : ""));
  if(!al){ woFuelLast = ""; return; }
  box.classList.add("fuel-"+al.kind);
  const bd = document.createElement("span"); bd.className = "wf-badge"; bd.setAttribute("aria-hidden", "true"); bd.innerHTML = WF_BADGE;
  /* 2026.12.05-d: right after the reading ("Lost −0.37 lb ●"), centred in the row; it used to sit
     pinned in the tile's corner, over the chevron */
  const amt = hd && hd.querySelector(".wo-amt"); if(amt) amt.after(bd); else box.appendChild(bd);
  const html = woFuelHTML(ds, al);
  /* 2026.12.06-n: under the day's sentence, so the drop-down still opens on what it means for you */
  const lead = body.querySelector(".wo-lead"), sick = body.querySelector(".wo-sick");
  (sick || lead) ? (sick || lead).insertAdjacentHTML("afterend", html) : body.insertAdjacentHTML("afterbegin", html);
  /* replays its little entrance only when something changed, not on every diary repaint */
  if(html===woFuelLast && box.classList.contains("open")){ const w = body.querySelector(".wf"); if(w) w.classList.add("wf-still"); }
  woFuelLast = html;
}

/* ---------- Training sheet (growth, recovery, adherence explained) ----------
   2026.12.02-o: sorted into three tabs. The score squares on top pick the category; each tab
   opens with one line on what the score means, then the points behind it as a grid of small
   squares (short name, points, thin bar, one line why). Detail folds away: muscles as a grid of
   squares, and the food timeline around each workout. */
const WO_SHORT = {stim:"Hard sets", freq:"Twice a week", prot:"Protein", pre:"Fuel before", post:"Protein after", energy:"Calories", sleep:"Sleep", fresh:"Muscles ready", hrv:"HRV", rhr:"Resting HR", fuel:"Yesterday's food"};
let woInfoTab = null;
/* one square: label, value, an optional 0–100 bar, and a line of why (tap for the full line) */
function woSq(label, val, pct, why, title, none, go){
  const tone = pct==null ? "" : woTone(pct);
  if(none===undefined) none = pct==null;
  return `<div class="wosq${none ? " wonone" : ""}${go ? " wogo" : ""}"${go ? ` data-go="${go}" role="button" tabindex="0"` : ""}${title ? ` title="${esc(title)}"` : ""}><span>${esc(label)}</span><b class="${tone}">${val}</b>`
    + (pct==null ? `<i class="sqbar"></i>` : `<i class="sqbar"><u class="${tone}" style="width:${Math.max(3, Math.min(100, pct))}%"></u></i>`)
    + (why ? `<em>${why}</em>` : "") + `</div>`;
}
function woPartsHTML(parts, pane){
  return `<div class="wosqs">` + parts.map(p=>{
    const pct = p.got==null ? null : Math.round(p.got*100);
    const val = p.got==null ? (p.pend ? "Pending" : "No data") : Math.round(p.got*p.max)+`<small>/${p.max}</small>`;
    /* sleep you haven't entered: on Growth the square takes you to the hours on Recovery */
    if(p.k==="sleep" && p.got==null && pane==="growth") return woSq("Sleep", val, null, "Not imported yet. Tap to add your hours ›", p.label, true, "recovery");
    return woSq(WO_SHORT[p.k] || p.label, val, pct, esc(p.why||""), p.label);
  }).join("") + `</div>`;
}
function woFold(label, meta, body, open){
  return `<details class="wofold"${open ? " open" : ""}><summary><span>${label}</span>${meta ? `<em>${meta}</em>` : ""}</summary><div class="wofold-b">${body}</div></details>`;
}
function woInfoHTML(ds){
  ds = ds || viewDate();
  const gr = woGrowth(ds), rc = woRecovery(ds), ad = woAdherence(ds), kg = scoreBodyKg();
  const trainedToday = woDayList(ds).length>0 || woSessions(ds).length>0;
  const tab = woInfoTab || (gr && trainedToday ? "growth" : rc ? "recovery" : gr ? "growth" : "adherence");
  const tile = (k, l, v, sub) => `<button type="button" class="wotile${tab===k ? " on" : ""}" data-wotab="${k}" aria-pressed="${tab===k}"><span>${l}</span><b class="${v==null ? "" : woTone(typeof v==="number" ? v : 100)}">${v==null ? "–" : v}</b><small>${sub||""}</small></button>`;
  let h = `<div class="wotiles" role="group" aria-label="Score">`
    + tile("growth", "Growth", gr ? gr.score : null, gr ? (gr.live && gr.pot>gr.score ? "can reach "+gr.pot : "this week") : "needs a workout")
    + tile("recovery", "Recovery", rc && rc.score!=null ? rc.score : null, rc ? "ready to train?" : "needs a workout")
    + tile("adherence", "Adherence", ad ? ad.score : null, ad ? ad.week.done+" of "+ad.week.target+" this week" : "log workouts")
    + `</div><div class="wopanes" data-tab="${tab}">`;

  /* --- Growth --- */
  h += `<section class="wopane" data-pane="growth"><p class="wocap"><b>Muscle growth</b>: how well this week sets you up to build muscle.</p>`;
  if(gr){
    h += woPartsHTML(gr.parts, "growth");
    if(gr.pen.pts) h += `<div class="wopen">− ${gr.pen.pts}: ${r1(gr.pen.std)} drinks (${gr.pen.gkg.toFixed(1)} g alcohol per kg). Heavy drinking after training cut muscle building 24–37% (Parr et al. 2014).</div>`;
    const ms = Object.keys(gr.sets).filter(m=>gr.sets[m]>=0.5).sort((a,b)=>gr.sets[b]-gr.sets[a]);
    if(ms.length){
      const met = ms.filter(m=>gr.sets[m]>=WO_SET_TARGET).length;
      h += woFold("Sets per muscle · 7 days", met+" of "+ms.length+" at "+WO_SET_TARGET+"+",
        `<div class="womsqs">` + ms.map(m=>{ const v = gr.sets[m], pct = Math.round(Math.min(1, v/WO_SET_TARGET)*100);
          return `<div class="womsq ${v>=WO_SET_TARGET ? "ok" : ""}"><span>${WO_MUS_LABEL[m]}</span><b>${r1(v)}</b><i class="sqbar"><u class="${woTone(pct)}" style="width:${Math.max(4, pct)}%"></u></i></div>`; }).join("") + `</div>`
        + `<div class="wowhy">Hard sets per muscle, last 7 days. Aim for ${WO_SET_TARGET}+; muscles that also worked count ½.</div>`, false);
    }
  } else h += `<div class="woempty">Log a workout in the last 7 days to see this.</div>`;
  const fuel = woFuelHTML(ds, null, true), fa = woFuelAlert(ds);
  if(fuel) h += woFold("Before and after training", fa && (fa.kind==="due" || fa.kind==="short") ? "needs a look" : "", fuel, !!(fa && (fa.kind==="due" || fa.kind==="short")));
  h += `</section>`;

  /* --- Recovery --- */
  h += `<section class="wopane" data-pane="recovery"><p class="wocap"><b>Recovery</b>: how ready your body is to train hard again.</p>`;
  const sl = woSleep(ds);
  const askSleep = (gr || rc) && !(sl && sl.src==="health") && ds<=todayStr();
  const sleepRow = () => { const cur = sl ? Math.round(sl.h) : 0;
    return `<div class="woslp"><span>Sleep last night${sl ? "" : " (not imported yet)"}</span><div class="chips">`
      + [5,6,7,8,9].map(v=>`<button type="button" class="chip${cur===v ? " sel" : ""}" data-wslp="${v}">${v===5 ? "≤5" : v===9 ? "9+" : v} h</button>`).join("")
      + `</div></div>`; };
  if(rc){
    h += woPartsHTML(rc.parts, "recovery");
    if(rc.pen.pts) h += `<div class="wopen">− ${rc.pen.pts}: ${r1(rc.pen.std)} drinks yesterday.</div>`;
    if(askSleep) h += sleepRow();
    if(rc.mus.length){
      const nowMs = ds===todayStr() ? Date.now() : new Date(ds+"T09:00:00").getTime();
      const sore = rc.mus.filter(x=>!x.ok).length;
      h += woFold("Muscles", sore ? sore+" still recovering" : "all ready",
        `<div class="womsqs">` + rc.mus.map(x=>`<div class="womsq ${x.ok ? "ok" : "sore"}"><span>${WO_MUS_LABEL[x.m]}</span><b class="${x.ok ? "" : "wotime"}">${x.ok ? "Ready" : woWhen(x.ready, nowMs)}</b></div>`).join("") + `</div>`
        + `<div class="wowhy">A muscle is ready 48 h after a hard session (24 h after a light one).</div>`, sore>0);
    }
    if(rc.note) h += `<div class="wowhy wonote2">${esc(rc.note)}</div>`;
  } else {
    h += `<div class="woempty">Log a workout in the last 14 days to see this.</div>`;
    if(askSleep) h += sleepRow();
  }
  h += `</section>`;

  /* --- Adherence --- */
  const wk = woWeek(ds);
  h += `<section class="wopane" data-pane="adherence"><p class="wocap"><b>Adherence</b>: how often you train against your plan.</p>`;
  const sesD = woSessions(ds);
  /* a Health workout's own calories win; exercises logged outside one are estimated */
  const hlK = sesD.reduce((a,s)=>a+(s.hl ? s.hl.kcal : 0), 0);
  const manK = sesD.reduce((a,s)=>a+(s.hl && s.hl.kcal ? 0 : s.items.reduce((b,e)=>b+woKcal(e), 0)), 0);
  const sqs = [woSq("This week", wk.done+`<small>/${wk.target}</small>`, Math.round(Math.min(1, wk.done/wk.target)*100), "")];
  if(ad){
    sqs.push(woSq("Last "+ad.span+" days", ad.done+`<small>/${r1(ad.expect)}</small>`, Math.round(Math.min(1, ad.done/ad.expect)*100), "training days vs planned"));
    if(ad.pN) sqs.push(woSq("Protein days", ad.pHit+`<small>/${ad.pN}</small>`, Math.round(ad.pHit/ad.pN*100), "training days you hit protein"));
  }
  if(hlK+manK>0) sqs.push(woSq("Burned", Math.round(hlK+manK).toLocaleString()+"<small> kcal</small>", null,
    hlK>0 && manK>0 ? "Apple Health "+Math.round(hlK)+" + estimate "+Math.round(manK) : hlK>0 ? "Apple Health "+Math.round(hlK)+" kcal" : "estimate from time × your weight", "", false));
  else if(woDayList(ds).length && !(kg>0)) sqs.push(woSq("Burned", "–", null, "Add your weight on Profile › About you to estimate it."));
  h += `<div class="wosqs">${sqs.join("")}</div>`;
  h += `<div class="wostep"><button type="button" data-wot="-1" aria-label="Fewer workouts a week">−</button><span><b>${wk.target}</b> workouts a week${+(S.goals||{}).woPerWk>0 ? "" : " (from your activity level)"}</span><button type="button" data-wot="1" aria-label="More workouts a week">+</button></div>`;
  const wd = []; for(let i=0;i<7;i++){ const k = addDays(wk.ws, i); wd.push(`<span class="${wk.days.indexOf(k)>=0 ? "on" : k>ds ? "fut" : ""}">${new Date(k+"T12:00:00").toLocaleDateString(undefined,{weekday:"narrow"})}</span>`); }
  h += `<div class="woweek">${wd.join("")}</div>`;
  if(hlK+manK>0) h += `<div class="wowhy">Calories burned aren't added to your calorie goal: your activity level already counts your training.</div>`;
  h += `</section></div>`;

  h += `<details class="isrc"><summary>Where the numbers come from</summary>
    <div class="irow wosrcs">10+ hard sets per muscle a week grows more (Schoenfeld et al. 2017); muscles that also worked count half a set (Pelland et al. 2024); sets taken closer to failure grow more (Robinson et al. 2024); each muscle twice a week (Schoenfeld, Ogborn &amp; Krieger 2016). Protein 1.6 g/kg a day (Morton et al. 2018). Before training: a meal with protein and carbs in the 4 h before; after: 0.25 g/kg (20–40 g) protein within 2 h, or within about 5 h of a protein meal you had before (ISSN, Kerksick et al. 2017; Aragon &amp; Schoenfeld 2013). An energy deficit lowers muscle building (Areta et al. 2014); one night without sleep cut it 18% (Lamon et al. 2021). Recovery: a hard session's load fades over about 72 h, 48 h before the same muscle goes hard again (NSCA); HRV 7-day average vs your normal, flagged below −0.5 SD (Plews et al. 2013). Calories: Compendium of Physical Activities (Herrmann et al. 2024) and ACSM's running and walking equations; 1-rep max: Epley. Scores are estimates from your log, not medical advice.</div></details>`;
  return h;
}
/* 2026.12.08-b: opened from Info, the sheet is the day you're viewing. It kept the day of the last
   workout opened from the diary, so its sleep chips wrote to that day while showing this one. */
function woInfoContent(){ woInfoDs = viewDate(); woInfoTab = null; return {t:"Training", b:woInfoHTML(woInfoDs)}; }
function woOpenInfo(ds){
  woInfoDs = ds || viewDate(); woInfoTab = null;
  document.querySelectorAll(".sheet.open").forEach(x=>x.classList.remove("open"));
  document.getElementById("infoTitle").textContent = "Training";
  document.getElementById("infoBody").innerHTML = woInfoHTML(woInfoDs);
  document.getElementById("infoSheet").classList.add("open");
}
let woInfoDs = null;
(function(){
  const ib = document.getElementById("infoBody"); if(!ib) return;
  ib.addEventListener("click", ev=>{
    /* a score square switches the tab in place, keeping your scroll */
    const tb = ev.target.closest("[data-wotab]");
    if(tb){
      /* 2026.12.02-p: every tabbed sheet uses this; only the Training sheet remembers its tab */
      const k = tb.dataset.wotab;
      if(/^(growth|recovery|adherence)$/.test(k)) woInfoTab = k;
      const panes = ib.querySelector(".wopanes");
      if(panes){ panes.dataset.tab = k; panes.querySelectorAll(":scope > .wopane").forEach(p=>p.classList.toggle("on", p.dataset.pane===k)); }
      ib.querySelectorAll("[data-wotab]").forEach(x=>{ const on = x===tb; x.classList.toggle("on", on); x.setAttribute("aria-pressed", on); });
      haptic(); return;
    }
    /* a square that points elsewhere (sleep on Growth → the hours on Recovery) */
    const go = ev.target.closest(".wosq[data-go]");
    if(go){
      const t = ib.querySelector(`[data-wotab="${go.dataset.go}"]`); if(t) t.click();
      const slp = ib.querySelector(`[data-pane="${go.dataset.go}"] .woslp`);
      if(slp && slp.scrollIntoView) slp.scrollIntoView({block:"center", behavior:"smooth"});
      return;
    }
    /* a square's why is clipped to two lines; tap shows the whole line */
    const sq = ev.target.closest(".wosq");
    if(sq && sq.querySelector("em")){ sq.classList.toggle("full"); return; }
    const sb = ev.target.closest("[data-wslp]");
    if(sb){
      const k = woInfoDs || viewDate(), d = S.days[k] || (S.days[k] = emptyDay()), v = +sb.dataset.wslp;
      if(+d.sleepH===v) delete d.sleepH; else d.sleepH = v;
      save(); haptic();
      ib.innerHTML = woInfoHTML(k);
      if(typeof renderDiary==="function") renderDiary();
      return;
    }
    const b = ev.target.closest("[data-wot]"); if(!b) return;
    const g = S.goals || (S.goals = {});
    g.woPerWk = Math.max(1, Math.min(7, woTarget()+(+b.dataset.wot)));
    save(); haptic();
    ib.innerHTML = woInfoHTML(woInfoDs || viewDate());
    if(typeof renderDiary==="function") renderDiary();
  });
})();

/* ---------- Add / edit workout sheet ---------- */
const WS = {ds:null, view:"list", tab:"recent", q:"", draft:null, editId:null, t:"", showDet:false, hl:null};
const woSheetEl = () => document.getElementById("wkSheet");
const woBodyEl = () => document.getElementById("wkBody");
function woOpen(o){
  o = o || {};
  WS.ds = o.ds || viewDate(); WS.q = ""; WS.t = o.t || ""; WS.editId = o.editId || null; WS.draft = null; WS.hl = o.hl || null;
  WS.tab = woRecent().length ? "recent" : "strength";
  document.querySelectorAll(".sheet.open").forEach(x=>x.classList.remove("open"));
  if(o.editId){
    const e = woDayList(WS.ds).find(x=>x.id===o.editId);
    if(!e) return;
    woDetail(e.n, e);
  } else if(o.view==="repeat") woRepeatView();
  else woListView();
  woSheetEl().classList.add("open");
  woBodyEl().scrollTop = 0;
}
function woClose(){ woSheetEl().classList.remove("open"); }
/* most recent logged entry for each exercise name, newest first */
function woRecent(){
  const seen = {}, out = [];
  Object.keys(S.days||{}).sort().reverse().forEach(k=>woDayList(k).slice().reverse().forEach(e=>{
    const key = woKey(e.n); if(seen[key]) return; seen[key] = 1; out.push({ds:k, e});
  }));
  return out;
}
function woLast(n, beforeDs){
  const key = woKey(n), ks = Object.keys(S.days||{}).sort().reverse();
  for(const k of ks){
    if(beforeDs && k>beforeDs) continue;
    const a = woDayList(k);
    for(let i=a.length-1;i>=0;i--) if(woKey(a[i].n)===key && a[i].id!==WS.editId) return {ds:k, e:a[i]};
  }
  return null;
}
function woAll(){
  const seen = {}, out = [];
  woLib().concat(WO_CAT).forEach(x=>{ const k = woKey(x.n); if(seen[k]) return; seen[k] = 1; out.push(x); });
  return out;
}
function woThumbHTML(x){ const im = woImg(x.n); return im ? `<img src="${im}" alt="">` : (x.k==="c" ? WK_CARDIO_ICON : WK_ICON); }
function woResultRow(x, last){
  const what = x.k==="c" ? "Cardio" : (x.p||[]).map(m=>WO_MUS_LABEL[m]).join(", ");
  const sub = [WO_EQ_LABEL[x.eq] && x.eq!=="other" ? WO_EQ_LABEL[x.eq] : "", what].filter(Boolean).join(" · ") + (last ? " · last "+woSummary(last.e) : "");
  return `<div class="arow2" data-won="${esc(x.n)}" role="button" tabindex="0"><span class="athumb woath">${woThumbHTML(x)}</span><span class="anm"><b>${esc(x.n)}</b><span>${esc(sub)}</span></span><button class="aplus" aria-label="Log ${esc(x.n)}">+</button></div>`;
}
function woListView(){
  WS.view = "list";
  document.getElementById("wkTitle").textContent = "Add workout";
  const tabs = [["recent","Recent"],["mine","Mine"],["strength","Strength"],["cardio","Cardio"]];
  woBodyEl().innerHTML = woHlHeadHTML() + `<div class="shead"><input class="searchinput" id="woSearch" placeholder="Search exercises, muscles, machines" autocomplete="off" style="margin-bottom:8px"><div class="segtabs" id="woTabs">${tabs.map(t=>`<button class="segtab${WS.tab===t[0] ? " sel" : ""}" data-wt="${t[0]}">${t[1]}</button>`).join("")}</div><button class="bigbtn" id="woCreate" style="margin:10px 0 4px">+ Create new exercise</button></div><div id="woResults"></div>`;
  const si = document.getElementById("woSearch");
  si.value = WS.q;
  si.oninput = ()=>{ WS.q = si.value; woPaintResults(); };
  document.querySelectorAll("#woTabs .segtab").forEach(b=>b.onclick = ()=>{ WS.tab = b.dataset.wt; WS.q = ""; si.value = ""; document.querySelectorAll("#woTabs .segtab").forEach(x=>x.classList.toggle("sel", x===b)); woPaintResults(); });
  document.getElementById("woCreate").onclick = ()=>woDetail(WS.q.trim(), null, true);
  woBodyEl().querySelectorAll(".wohlhd [data-wosp]").forEach(b=>b.onclick = ()=>{
    const key = b.dataset.wokey, sp = b.dataset.wosp, x = woHlStrength(WS.ds).find(y=>y.w.key===key);
    const next = x && x.sp===sp ? null : sp, was = woSetSplit(WS.ds, key, next);
    woRelist();
    if(next) woSplitToast(WS.ds, key, next, was);
  });
  woPaintResults();
}
/* opened from an Apple Health workout: what Health recorded, and (strength) what it trained */
function woHlHeadHTML(){
  if(!WS.hl) return "";
  const w = woHlDay(WS.ds).find(x=>x.key===WS.hl); if(!w) return "";
  const x = woHlStrength(WS.ds).find(y=>y.w.key===w.key);
  const sub = [fmtClock(w.start)+"–"+fmtClock(w.end), w.kcal ? w.kcal+" kcal" : "", w.km ? woDistDisp(w.km/1.609344)+" "+woDistUnit() : "", w.hr ? w.hr+" bpm avg" : ""].filter(Boolean).join(" · ");
  let h = `<div class="wohlhd"><div class="wohlt"><span class="woth">${w.strength ? WK_ICON : WK_CARDIO_ICON}</span><span><b>${esc(w.n)}</b><small>${esc(sub)}</small></span><span class="wosrc">Health</span></div>`;
  if(x && x.st==="logged") h += `<div class="wowhy">The exercises you logged during it count for growth and recovery.</div>`;
  else if(x && x.tot>=1) h += `<div class="wosplit in"><span>What did it train?</span><span class="wospc">${woSplitChips(w.key, x.sp||null)}</span></div>`
    + `<div class="wowhy">${x.sp ? "Counted as about "+Math.round(x.tot)+" hard sets of "+WO_SPLIT[x.sp].l.toLowerCase()+" from its "+w.m+" min. " : "Fuel estimates about "+Math.round(x.tot)+" hard sets from its "+w.m+" min. "}Log the exercises below and they count instead.</div>`;
  else if(!w.strength) h += `<div class="wowhy">Counts for this week's workouts and the before/after fuel check. Add anything you did during it below.</div>`;
  return h + `</div>`;
}
function woRelist(){
  const sh = woSheetEl();
  if(sh && sh.classList.contains("open") && WS.view==="list"){ const st = woBodyEl().scrollTop; woListView(); woBodyEl().scrollTop = st; }
}
function woPaintResults(){
  const box = document.getElementById("woResults"); if(!box) return;
  const q = woKey(WS.q), recent = woRecent(), lastOf = {};
  recent.forEach(r=>{ lastOf[woKey(r.e.n)] = r; });
  let html = "";
  if(q){
    const words = q.split(/\s+/).filter(Boolean);
    const hay = x => woKey(x.n+" "+(WO_EQ_LABEL[x.eq]||"")+" "+(x.k==="c" ? "cardio" : "strength")+" "+(x.p||[]).concat(x.s||[]).map(m=>WO_MUS_LABEL[m]+" "+m).join(" "));
    const hits = woAll().filter(x=>words.every(w=>hay(x).indexOf(w)>=0));
    html = hits.length ? hits.slice(0,40).map(x=>woResultRow(x, lastOf[woKey(x.n)])).join("")
      : `<div class="empty">Nothing called “${esc(WS.q)}”. Tap <b>+ Create new exercise</b> to add it.</div>`;
  } else if(WS.tab==="recent"){
    html = recent.length ? recent.slice(0,30).map(r=>woResultRow(woFind(r.e.n) || r.e, r)).join("")
      : `<div class="empty">No workouts logged yet. Pick one under <b>Strength</b> or <b>Cardio</b>, or create your own.</div>`;
  } else if(WS.tab==="mine"){
    const lib = woLib().slice().sort((a,b)=>a.n.localeCompare(b.n));
    html = lib.length ? lib.map(x=>woResultRow(x, lastOf[woKey(x.n)])).join("")
      : `<div class="empty">Exercises you log or create are kept here, with their photos.</div>`;
  } else if(WS.tab==="strength"){
    const all = woAll().filter(x=>x.k!=="c");
    WO_MUS.forEach(m=>{
      const g = all.filter(x=>(x.p||[])[0]===m);
      if(g.length) html += `<div class="fhead"><span class="flabel">${WO_MUS_LABEL[m]}</span></div>`+g.map(x=>woResultRow(x, lastOf[woKey(x.n)])).join("");
    });
    const other = all.filter(x=>!(x.p||[]).length);
    if(other.length) html += `<div class="fhead"><span class="flabel">Other</span></div>`+other.map(x=>woResultRow(x, lastOf[woKey(x.n)])).join("");
  } else {
    html = woAll().filter(x=>x.k==="c").map(x=>woResultRow(x, lastOf[woKey(x.n)])).join("");
  }
  box.innerHTML = html;
  box.querySelectorAll("[data-won]").forEach(r=>{
    r.onclick = ()=>woDetail(r.dataset.won);
    r.onkeydown = ev=>{ if(ev.key==="Enter"){ ev.preventDefault(); r.click(); } };
  });
}
function woDraftFrom(n, entry){
  const x = woFind(n) || {}, last = entry ? null : woLast(n);
  const src = entry || (last && last.e) || null;
  const isToday = WS.ds===todayStr();
  return {
    id: entry ? entry.id : null,
    n: (entry && entry.n) || x.n || n || "",
    k: (src && src.k) || x.k || "s",
    eq: (src && src.eq) || x.eq || "machine",
    p: ((src && src.p) || x.p || []).slice(),
    s: ((src && src.s) || x.s || []).slice(),
    sets: src && src.k!=="c" && (src.sets||[]).length ? src.sets.map(s=>({r:s.r, w:s.w})) : [{r:"", w:""},{r:"", w:""},{r:"", w:""}],
    rir: src && src.rir!=null ? src.rir : null,
    dur: src && src.k==="c" ? src.dur||"" : "",
    dist: src && src.k==="c" ? src.dist||"" : "",
    hr: entry ? entry.hr||"" : "",
    t: entry ? (entry.t||"") : (WS.t || (isToday ? woHHMM(woNowMin()) : "")),
    note: entry ? entry.note||"" : "",
    img: woImg((entry && entry.n) || x.n || n),
    known: !!(woFind(n)) && !!n,
    last
  };
}
function woDetail(n, entry, isNew){
  WS.view = "detail";
  const dr = WS.draft = woDraftFrom(n, entry);
  WS.showDet = !dr.known || !!isNew;
  document.getElementById("wkTitle").textContent = entry ? "Edit workout" : "Log workout";
  woPaintDetail();
  woBodyEl().scrollTop = 0;
  if(!dr.n){ const ni = document.getElementById("woName"); if(ni) ni.focus(); }
}
function woPaintDetail(){
  const dr = WS.draft, met = woMet(), wu = woWUnit(), du = woDistUnit();
  const chips = (arr, sel, attr) => arr.map(a=>`<button type="button" class="chip${sel(a[0]) ? " sel" : ""}" data-${attr}="${a[0]}">${a[1]}</button>`).join("");
  const musChip = m => { const st = dr.p.indexOf(m)>=0 ? "sel" : dr.s.indexOf(m)>=0 ? "half" : ""; return `<button type="button" class="chip ${st}" data-wm="${m}">${WO_MUS_LABEL[m]}${st==="half" ? " ½" : ""}</button>`; };
  const sub = (dr.k==="c" ? "Cardio" : dr.p.map(m=>WO_MUS_LABEL[m]).join(", ") || "Strength")+(WO_EQ_LABEL[dr.eq] && dr.eq!=="other" ? " · "+WO_EQ_LABEL[dr.eq] : "");
  let h = `<div class="dtop"><button class="dthumb wodthumb" id="woThumb" type="button" aria-label="Add a photo of this exercise" style="position:relative">${safeImg(dr.img) ? `<img src="${safeImg(dr.img)}" alt="">` : (dr.k==="c" ? WK_CARDIO_ICON : WK_ICON)}<span class="dcam">${typeof CAM_SVG!=="undefined" ? CAM_SVG : "📷"}</span></button><input type="file" id="woPhoto" accept="image/*" hidden>
    <div class="wonmw"><input class="woname" id="woName" value="${esc(dr.n)}" placeholder="Exercise name" autocomplete="off" aria-label="Exercise name"><span id="woSub">${esc(sub)}</span></div></div>`;
  /* 2026.12.02-l: what you did last time sits above the inputs, where it helps */
  if(dr.last && !dr.id) h += `<div class="wonote woprev"><b>Last time</b> · ${new Date(dr.last.ds+"T12:00:00").toLocaleDateString(undefined,{month:"short", day:"numeric"})} · ${esc(woSummary(dr.last.e))}</div>`;
  if(dr.k==="c"){
    h += `<div class="card"><div class="dlabel">Cardio</div><div class="wogrid">
      <label>Minutes<input id="woDur" type="number" inputmode="decimal" min="0" value="${dr.dur!=="" && dr.dur!=null ? r1(+dr.dur) : ""}"></label>
      <label>Distance (${du})<input id="woDist" type="number" inputmode="decimal" min="0" value="${+dr.dist>0 ? woDistDisp(+dr.dist) : ""}"></label>
      <label>Avg heart rate<input id="woHr" type="number" inputmode="numeric" min="0" value="${+dr.hr>0 ? Math.round(dr.hr) : ""}"></label></div>
      <div class="wonote" id="woCalc"></div></div>`;
  } else {
    h += `<div class="card"><div class="dlabel">Sets</div><div class="wosets" id="woSets"><div class="wosrow wohdr"><span>Set</span><span>Reps</span><span>Weight (${wu})</span><span></span></div>`
      + dr.sets.map((s,i)=>`<div class="wosrow"><span class="wosn">${i+1}</span><input type="number" inputmode="numeric" min="0" data-si="${i}" data-f="r" value="${s.r!=="" && s.r!=null ? s.r : ""}" aria-label="Set ${i+1} reps"><input type="number" inputmode="decimal" min="0" step="any" data-si="${i}" data-f="w" value="${+s.w>0 ? woWDisp(+s.w) : (s.w===0 || s.w==="0" ? 0 : "")}" aria-label="Set ${i+1} weight"><button type="button" class="wosdel" data-sdel="${i}" aria-label="Remove set ${i+1}">×</button></div>`).join("")
      + `</div><button type="button" class="ghostbtn" id="woAddSet" style="margin-top:8px">+ Add set</button>
      <div class="dlabel" style="margin-top:14px">How hard? <span class="wohintin">reps you could still have done</span></div><div class="chips worir" id="woRir">${WO_RIR.map(r=>`<button type="button" class="chip${dr.rir===r.v ? " sel" : ""}" data-rir="${r.v}">${r.l}</button>`).join("")}</div>
      <div class="wonote" id="woCalc"></div></div>`;
  }
  h += `<div class="wotimerow"><label for="woTime">Time</label><input id="woTime" type="time" value="${esc(dr.t||"")}"><button type="button" class="wodettgl" id="woDetTgl">${WS.showDet ? "Less ‹" : "More ›"}</button></div>`;
  if(WS.showDet){
    h += `<div class="card"><div class="dlabel">Type</div><div class="chips" id="woKind">${chips([["s","Strength"],["c","Cardio"]], v=>v===dr.k, "wk")}</div>
      <div class="dlabel" style="margin-top:12px">Equipment</div><div class="chips" id="woEq">${chips(WO_EQ.map(e=>[e, WO_EQ_LABEL[e]]), v=>v===dr.eq, "we")}</div>
      ${dr.k==="c" ? "" : `<div class="dlabel" style="margin-top:12px">Muscles <span class="wohintin">tap: main → also worked (½) → off</span></div><div class="chips" id="woMus">${WO_MUS.map(musChip).join("")}</div>`}
      <label class="wonotes">Notes<textarea id="woNoteIn" rows="2" placeholder="Seat 4, grip wide…">${esc(dr.note||"")}</textarea></label></div>`;
  }
  h += `<div class="dact"><button class="bigbtn" id="woLog">${dr.id ? "Save changes" : "Log workout"}</button>${dr.id ? '<button class="ghostbtn dremove" id="woDel">Remove from this day</button>' : '<button class="ghostbtn" id="woBack">← Back to exercises</button>'}</div>`;
  woBodyEl().innerHTML = h;
  woBindDetail();
  woPaintCalc();
}
function woPaintCalc(){
  const el = document.getElementById("woCalc"); if(!el) return;
  const dr = WS.draft, e = woDraftEntry();
  const bits = [];
  if(dr.k==="c"){
    const k = woKcal(e);
    if(k>0) bits.push("About <b>"+Math.round(k)+" kcal</b> ("+r1(woMET(e))+" MET)");
    if(+e.dur>0 && +e.dist>0){ const sec = Math.round(e.dur*60/(woMet() ? e.dist*1.609344 : e.dist)); bits.push(Math.floor(sec/60)+":"+String(sec%60).padStart(2,"0")+" per "+woDistUnit()); }
  } else {
    const b = woBestE1(e);
    if(b>0){
      const prev = woPrevBest(dr.n);
      /* 2026.12.02-l: the previous best only when it's different from today's */
      bits.push("≈ <b>"+woWDisp(b)+" "+woWUnit()+"</b> 1-rep max"+(prev>0 && b>prev+0.01 ? ' <span class="wopr">PR</span>' : prev>0 && b<prev-0.01 ? " (best "+woWDisp(prev)+")" : ""));
    }
    const hs = woHard(e); if(hs>0) bits.push(r1(hs)+" hard set"+(hs===1 ? "" : "s")+(dr.p.length ? " for "+dr.p.map(m=>WO_MUS_LABEL[m].toLowerCase()).join(", ") : ""));
    const k = woKcal(e); if(k>0) bits.push("~"+Math.round(k)+" kcal");
  }
  el.innerHTML = bits.join(" · ");
}
function woPrevBest(n){
  const key = woKey(n); let b = 0;
  Object.keys(S.days||{}).forEach(k=>woDayList(k).forEach(e=>{ if(woKey(e.n)===key && e.id!==WS.draft.id) b = Math.max(b, woBestE1(e)); }));
  return b;
}
function woDraftEntry(){
  const dr = WS.draft;
  const e = {id:dr.id || uid(), n:(dr.n||"").trim(), k:dr.k, eq:dr.eq, p:dr.p.slice(), s:dr.s.slice(), t:dr.t||""};
  if(dr.k==="c"){
    if(+dr.dur>0) e.dur = Math.round(+dr.dur*10)/10;
    if(+dr.dist>0) e.dist = Math.round(+dr.dist*1000)/1000;
    if(+dr.hr>0) e.hr = Math.round(+dr.hr);
  } else {
    e.sets = dr.sets.filter(s=>+s.r>0).map(s=>({r:Math.round(+s.r), w:+s.w>0 ? Math.round(+s.w*100)/100 : 0}));
    if(dr.rir!=null) e.rir = dr.rir;
  }
  if(dr.note && dr.note.trim()) e.note = dr.note.trim().slice(0, 300);
  const c = WO_CAT.find(x=>woKey(x.n)===woKey(e.n));
  if(c && c.pace) e.pace = c.pace;
  return e;
}
function woBindDetail(){
  const dr = WS.draft, $w = id => document.getElementById(id);
  const name = $w("woName");
  name.oninput = ()=>{ dr.n = name.value; };
  name.onchange = ()=>{
    const x = woFind(name.value);
    if(x && !dr.id){ const keep = {n:name.value, t:dr.t, note:dr.note}; WS.draft = Object.assign(woDraftFrom(x.n), keep); woPaintDetail(); }
  };
  $w("woThumb").onclick = ()=>$w("woPhoto").click();
  $w("woPhoto").onchange = ()=>{
    const f = $w("woPhoto").files && $w("woPhoto").files[0]; if(!f) return;
    downscalePhoto(f, 320, url=>{ dr.img = url; woPaintDetail(); });
  };
  $w("woDetTgl").onclick = ()=>{ WS.showDet = !WS.showDet; woPaintDetail(); };
  document.querySelectorAll("#woKind [data-wk]").forEach(b=>b.onclick = ()=>{ dr.k = b.dataset.wk; if(dr.k==="c" && dr.eq!=="cardio" && dr.eq!=="other" && dr.eq!=="bodyweight") dr.eq = "cardio"; woPaintDetail(); });
  document.querySelectorAll("#woEq [data-we]").forEach(b=>b.onclick = ()=>{ dr.eq = b.dataset.we; woPaintDetail(); });
  document.querySelectorAll("#woMus [data-wm]").forEach(b=>b.onclick = ()=>{
    const m = b.dataset.wm, ip = dr.p.indexOf(m), is = dr.s.indexOf(m);
    if(ip>=0){ dr.p.splice(ip,1); dr.s.push(m); } else if(is>=0) dr.s.splice(is,1); else dr.p.push(m);
    woPaintDetail();
  });
  document.querySelectorAll("#woSets input[data-si]").forEach(inp=>inp.oninput = ()=>{
    const s = dr.sets[+inp.dataset.si]; if(!s) return;
    const v = inp.value==="" ? "" : +inp.value;
    if(inp.dataset.f==="r") s.r = v; else s.w = v==="" ? "" : (woMet() ? v/KG_PER_LB : v);
    woPaintCalc();
  });
  document.querySelectorAll("#woSets [data-sdel]").forEach(b=>b.onclick = ()=>{ dr.sets.splice(+b.dataset.sdel, 1); if(!dr.sets.length) dr.sets.push({r:"", w:""}); woPaintDetail(); });
  const add = $w("woAddSet");
  if(add) add.onclick = ()=>{ const l = dr.sets[dr.sets.length-1] || {r:"", w:""}; dr.sets.push({r:l.r, w:l.w}); woPaintDetail(); const ins = document.querySelectorAll("#woSets input[data-f='r']"); if(ins.length) ins[ins.length-1].focus(); };
  document.querySelectorAll("#woRir [data-rir]").forEach(b=>b.onclick = ()=>{ const v = +b.dataset.rir; dr.rir = dr.rir===v ? null : v; document.querySelectorAll("#woRir .chip").forEach(c=>c.classList.toggle("sel", +c.dataset.rir===dr.rir)); woPaintCalc(); });
  const num = (id, f) => { const el = $w(id); if(el) el.oninput = ()=>{ f(el.value==="" ? "" : +el.value); woPaintCalc(); }; };
  num("woDur", v=>{ dr.dur = v; });
  num("woDist", v=>{ dr.dist = v==="" ? "" : (woMet() ? v/1.609344 : v); });
  num("woHr", v=>{ dr.hr = v; });
  $w("woTime").oninput = ()=>{ dr.t = $w("woTime").value; };
  const ni = $w("woNoteIn"); if(ni) ni.oninput = ()=>{ dr.note = ni.value; }; /* lives under More */
  $w("woLog").onclick = woCommit;
  const back = $w("woBack"); if(back) back.onclick = woListView;
  const del = $w("woDel");
  if(del) del.onclick = ()=>{ woClose(); woRemove(WS.ds, dr.id); };
}
function woCommit(){
  const dr = WS.draft, e = woDraftEntry();
  if(!e.n){ showToast("Give the exercise a name"); const n = document.getElementById("woName"); if(n) n.focus(); return; }
  if(e.k!=="c" && !(e.sets||[]).length){ showToast("Add reps to at least one set"); return; }
  if(e.k==="c" && !(e.dur>0) && !(e.dist>0)){ showToast("Add minutes or distance"); return; }
  const ds = WS.ds, d = S.days[ds] || (S.days[ds] = emptyDay());
  const list = d.workouts || (d.workouts = []);
  const prevBest = e.k!=="c" ? woPrevBest(e.n) : 0;
  const ix = dr.id ? list.findIndex(x=>x.id===dr.id) : -1, old = ix>=0 ? list[ix] : null;
  if(ix>=0) list[ix] = e; else list.push(e);
  /* your exercise list keeps the latest type, equipment, muscles and photo */
  const lib = woLib(), key = woKey(e.n);
  let x = lib.find(y=>woKey(y.n)===key), added = false;
  const libOld = x ? JSON.parse(JSON.stringify(x)) : null;
  if(!x){ x = {id:uid(), n:e.n}; lib.push(x); added = true; }
  Object.assign(x, {n:e.n, k:e.k, eq:e.eq, p:e.p.slice(), s:e.s.slice()});
  if(dr.img) x.img = dr.img;
  const c = WO_CAT.find(y=>woKey(y.n)===key); if(c){ x.met = c.met; if(c.pace) x.pace = c.pace; }
  save(); haptic(); woClose(); renderDiary();
  const pr = e.k!=="c" && prevBest>0 && woBestE1(e)>prevBest+0.01;
  showToast((old ? "Saved " : "Logged ")+e.n+(pr ? " · new best 💪" : ""), "Undo", ()=>{
    const d2 = S.days[ds]; if(!d2 || !d2.workouts) return;
    const j = d2.workouts.findIndex(y=>y.id===e.id);
    if(old){ if(j>=0) d2.workouts[j] = old; } else if(j>=0) d2.workouts.splice(j, 1);
    const L = woLib(), li = L.findIndex(y=>woKey(y.n)===key);
    if(added && li>=0) L.splice(li, 1); else if(libOld && li>=0) L[li] = libOld;
    save(); renderDiary();
  });
}
function woRepeatView(){
  WS.view = "repeat";
  document.getElementById("wkTitle").textContent = "Repeat a workout";
  const out = [];
  Object.keys(S.days||{}).sort().reverse().forEach(k=>{ if(k!==WS.ds && woDayList(k).length && out.length<14) out.push(k); });
  woBodyEl().innerHTML = out.length ? `<div class="infbody" style="padding:0 0 12px">Copies every exercise from that day, with its sets and weights, to ${WS.ds===todayStr() ? "today" : new Date(WS.ds+"T12:00:00").toLocaleDateString(undefined,{month:"short", day:"numeric"})}.</div>`
    + out.map(k=>{ const a = woDayList(k); return `<div class="arow2" data-wrep="${k}" role="button" tabindex="0"><span class="anm"><b>${new Date(k+"T12:00:00").toLocaleDateString(undefined,{weekday:"short", month:"short", day:"numeric"})}</b><span>${esc(a.map(e=>e.n).join(", "))}</span></span><button class="aplus" aria-label="Repeat this day">+</button></div>`; }).join("")
    : `<div class="empty">Log a workout first; then you can repeat a whole day in one tap.</div>`;
  woBodyEl().querySelectorAll("[data-wrep]").forEach(r=>r.onclick = ()=>{
    const src = woDayList(r.dataset.wrep), ds = WS.ds, d = S.days[ds] || (S.days[ds] = emptyDay());
    const list = d.workouts || (d.workouts = []), now = ds===todayStr() ? woHHMM(woNowMin()) : "";
    const copies = src.map(e=>Object.assign(JSON.parse(JSON.stringify(e)), {id:uid(), t: now || e.t || ""}));
    copies.forEach(c=>list.push(c));
    save(); haptic(); woClose(); renderDiary();
    showToast("Added "+copies.length+" exercise"+(copies.length===1 ? "" : "s"), "Undo", ()=>{ const d2 = S.days[ds]; if(!d2 || !d2.workouts) return; const ids = copies.map(c=>c.id); d2.workouts = d2.workouts.filter(e=>ids.indexOf(e.id)<0); save(); renderDiary(); });
  });
}
(function(){
  const sc = document.getElementById("wkScrim"), x = document.getElementById("wkX");
  if(sc) sc.onclick = woClose;
  if(x) x.onclick = ()=>{ if(WS.view==="detail" && !(WS.draft && WS.draft.id)) woListView(); else woClose(); };
})();
/* the diary rendered before this file loaded: draw the workout panel now */
if(typeof renderDiary==="function") renderDiary();
