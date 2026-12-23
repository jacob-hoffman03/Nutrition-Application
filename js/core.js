"use strict";
/* ============ DATA ============ */
const FOODS = []; /* 2026.11.01-b: the baked-in personal food library was removed — a fresh app ships no foods. */
/* 2026.12.01-b: the built-in "Verified" food database is gone too. Every food in Fuel is one you
   added yourself; logged entries carry their own numbers, so old days keep their totals. */

/* 2026.12.04-f: "drinks" is the Drinks panel's slot: every drink you log (water, coffee, energy
   drinks, shakes, juice, beer, cocktails) lands here and counts in your totals.
   2026.12.04-g: water bottles are saved drinks too (Water type), logged like any food. */
const MEALS = ["breakfast","lunch","dinner","snacks","supplements","drinks"];
/* Fresh-app defaults (2026.11.01-a): no personal data ships in the code — no name,
   no photos, no bottles, no backup. A new install starts completely blank. */
const DEFAULT_PROFILE = {name:"", img:"", theme:"#5b5bf0"};
const MEAL_LABEL = {breakfast:"Breakfast", lunch:"Lunch", dinner:"Dinner", snacks:"Snacks", supplements:"Supplements", drinks:"Drinks"};
const MEAL_ICON = {
  breakfast:'<svg viewBox="0 0 24 24" fill="none" stroke="#111114" stroke-width="2" stroke-linecap="round"><path d="M12 3v3M5.6 5.6l2.1 2.1M18.4 5.6l-2.1 2.1"/><path d="M7 15a5 5 0 0 1 10 0"/><path d="M3 15h18M6 18.5h12"/></svg>',
  lunch:'<svg viewBox="0 0 24 24" fill="none" stroke="#111114" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5 5l1.8 1.8M17.2 17.2 19 19M19 5l-1.8 1.8M6.8 17.2 5 19"/></svg>',
  dinner:'<svg viewBox="0 0 24 24" fill="none" stroke="#111114" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>',
  snacks:'<svg viewBox="0 0 24 24" fill="none" stroke="#111114" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><circle cx="9.5" cy="10" r="1" fill="#111114" stroke="none"/><circle cx="14.5" cy="9" r="1" fill="#111114" stroke="none"/><circle cx="11" cy="14.5" r="1" fill="#111114" stroke="none"/><circle cx="15" cy="14" r="1" fill="#111114" stroke="none"/></svg>',
  supplements:'<svg viewBox="0 0 24 24" fill="none" stroke="#111114" stroke-width="2" stroke-linecap="round"><rect x="3.5" y="9" width="17" height="7" rx="3.5" transform="rotate(-35 12 12.5)"/><line x1="10.2" y1="7.4" x2="13.8" y2="17.6"/></svg>',
  drinks:'<svg viewBox="0 0 24 24" fill="none" stroke="#111114" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4.5h12l-1.6 14.6a2 2 0 0 1-2 1.9H9.6a2 2 0 0 1-2-1.9L6 4.5z"/><path d="M6.6 10c1.8-1.1 3.6-1.1 5.4 0s3.6 1.1 5.4 0"/></svg>'
};
/* 2026.12.02-s: meals run orange → pale yellow (breakfast orange, lunch light yellow, dinner white-yellow;
   snacks and supplements sit between, the workout is the deepest orange). The icons are drawn in one dark
   warm ink so they read on every tile. --m-* in styles.css match. */
const MEAL_COLOR = {breakfast:"#ff8a3d", lunch:"#ffc94d", dinner:"#ffe6a1", snacks:"#ffa95c", supplements:"#ffd89c", workout:"#f07424", drinks:"#5aa2ff"}; /* drinks: the water bar's blue (2026.12.04-f) */
const MEAL_INK = "#111114"; /* icons are black */
/* 2026.12.02-t: the circle behind each meal icon is a soft see-through tint of its colour, so the black icon reads */
const MEAL_TINT = Object.fromEntries(Object.entries(MEAL_COLOR).map(([k,h])=>[k, "rgba("+[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)).join(",")+",.22)"]));
/* a supplement food's thumbnail keeps the theme colour, like every other food thumbnail */
const SUPP_ICON = '<svg viewBox="0 0 24 24" fill="none" style="stroke:var(--acc-ink)" stroke-width="2" stroke-linecap="round"><rect x="3.5" y="9" width="17" height="7" rx="3.5" transform="rotate(-35 12 12.5)"/><line x1="10.2" y1="7.4" x2="13.8" y2="17.6"/></svg>';
const FOOD_ICON = '<svg viewBox="0 0 24 24" fill="none" style="stroke:var(--acc-ink)" stroke-width="2" stroke-linecap="round"><path d="M4 16.5h16"/><path d="M6.5 16.5a5.5 5.5 0 0 1 11 0"/><path d="M12 8.5v2"/><circle cx="12" cy="7" r="1.1" style="fill:var(--acc-ink)" stroke="none"/></svg>';
const MEAL_SEG = {breakfast:MEAL_COLOR.breakfast, lunch:MEAL_COLOR.lunch, dinner:MEAL_COLOR.dinner, snacks:MEAL_COLOR.snacks, supplements:MEAL_COLOR.supplements, drinks:MEAL_COLOR.drinks}; /* Nutrition Analysis: calories by meal (the workout is not a meal) */
const STAR_ON = '<svg viewBox="0 0 24 24" width="20" height="20" fill="#f2b200"><path d="M12 2.6l2.9 5.9 6.5 1-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.1 1.1-6.5L2.6 9.5l6.5-1z"/></svg>';
const STAR_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#aeb9c4" stroke-width="1.8" stroke-linejoin="round"><path d="M12 2.6l2.9 5.9 6.5 1-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.1 1.1-6.5L2.6 9.5l6.5-1z"/></svg>';
const ICONS = {
  warn:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5 2.8 19.5h18.4L12 3.5z"/><line x1="12" y1="9.5" x2="12" y2="13.8"/><circle cx="12" cy="16.8" r="1.1" fill="currentColor" stroke="none"/></svg>',
  up:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 17 10 11 13.5 14.5 20 8"/><polyline points="15 8 20 8 20 13"/></svg>',
  check:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><polyline points="8.3 12.3 11 15 15.8 9.6"/></svg>'
};
const FLAGI = '<svg class="fico" viewBox="0 0 24 24"><path d="M6 3v18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/><path d="M8.5 4H20l-2.8 3.8L20 11.5H8.5z" fill="currentColor"/></svg>';
const KEY = "fuel.v1";
const FLAG_KEY = "fuel.flags.v1"; /* tiny key for one-time flags: a full-storage save failure can never block these */
/* 2026.12.10-a: every one-time migration's flag. A blank start (a new phone, or Erase) has nothing to
   migrate, so it marks them all done. Erase used to clear them and mark only zeroReset, so the next
   launch ran every migration over the new diary, and the November fresh start (foodFresh1) wiped it
   when a food matched the old library's names. */
const ONE_TIME_FLAGS = ["zeroReset", "testPurge", "ggAbbr", "crabFix", "mealSplit1", "foodFresh1", "snap1", "liq1", "imgDedup"];
/* storage-full guard: progress photos are the bulk of the state; if the phone is out of
   localStorage, drop the oldest photos until the state fits so food/weight/training logs survive */
function isQuotaErr(e){ return !!e && (e.code===22 || e.code===1014 || e.name==="QuotaExceededError" || e.name==="NS_ERROR_DOM_QUOTA_REACHED"); }
function flagGet(){ try{ return JSON.parse(localStorage.getItem(FLAG_KEY)||"{}"); }catch(e){ return {}; } }
let flagPending = null; /* 2026.10.09-h: flags that could not persist (quota-full boot) retry on the next save */
function flagSet(k,v){ try{ const f=flagGet(); f[k]=v; localStorage.setItem(FLAG_KEY, JSON.stringify(f)); }
  catch(e){ if(isQuotaErr(e)){ (flagPending||(flagPending={}))[k]=v; } } }
function flagFlush(){ if(!flagPending) return; const p=flagPending; flagPending=null;
  try{ const f=flagGet(); for(const k in p) f[k]=p[k]; localStorage.setItem(FLAG_KEY, JSON.stringify(f)); }
  catch(e){ flagPending=p; } }
let warnLock = false; /* 2026.10.09-h: locked warnings (e.g. corruption restore) stay until tapped */
function showSaveWarn(msg, lock){ const b=document.getElementById("saveWarn"); if(b){ b.textContent=msg; b.hidden=false; b.onclick=()=>{ warnLock=false; hideSaveWarn(); }; if(lock) warnLock=true; } }
function hideSaveWarn(){ if(warnLock) return; const b=document.getElementById("saveWarn"); if(b) b.hidden=true; }
/* 2026.12.01-g: every logged day keeps the calorie goal it was logged under. Today's goal follows
   your goal as you set it; a past day keeps the goal stamped on it (days logged before this
   version take the goal in place when they are first saved). Changing your goal never re-judges
   past days: the heatmap, the goal-day counts and the Analysis headline all read dayGoal(). */
function stampDayGoals(){
  const tot = goalTotal(); if(!(tot>0)) return;
  const today = todayStr(), g = S.goals||{};
  /* 2026.12.01-g: the macro targets travel with the calorie goal */
  const mac = (+g.protein>0 || +g.carbs>0 || +g.fat>0) ? {p:Math.round(+g.protein||0), c:Math.round(+g.carbs||0), f:Math.round(+g.fat||0)} : null;
  /* 2026.12.02-ab: maintenance and activity travel with it too, so a past day's water target and
     gain-or-lose read the burn you had that day, not today's */
  const mt = +g.maintenance>0 ? Math.round(+g.maintenance) : 0, act = (g.profile||{}).activityKey || "";
  Object.keys(S.days||{}).forEach(ds=>{
    const d = S.days[ds]; if(!d || !d.meals) return;
    if(ds===today){ if(dayHasData(d)){ d.goal = tot; if(mac) d.mac = mac; if(mt){ d.maint = mt; d.act = act; }
      /* 2026.12.02-ad: the workout extra from today's Apple Health export stays with the day */
      const lx = typeof hlLive==="function" ? hlLive() : null; if(lx && lx.extra>0){ d.hlx = lx.extra; d.hlxAt = lx.at; } else { delete d.hlx; delete d.hlxAt; } }
      /* 2026.12.12-a: today with nothing logged (say, the last entry was deleted) drops the goals
         stamped earlier, so a stale goal can't outlive a goal change and resurface at midnight */
      else { delete d.goal; delete d.mac; delete d.maint; delete d.act; delete d.hlx; delete d.hlxAt; } }
    else if(dayHasData(d)){ if(!(+d.goal>0)) d.goal = tot; if(!d.mac && mac) d.mac = mac; if(!(+d.maint>0) && mt){ d.maint = mt; d.act = act; } }
  });
}
function dayGoal(ds){
  const d = S.days && S.days[ds];
  /* 2026.12.03-c: a sick day's goal is that day's maintenance: the surplus waits (see SICK DAY) */
  /* 2026.12.12-a: today always follows your current goal. A goal stamped on today earlier (before
     its food was deleted, or before you changed your goal) is only a record for when it's past:
     reading it here made Diary and Analysis disagree with the Calorie Goal page and Autopilot. */
  const base = daySick(ds) && dayMaint(ds)>0 ? dayMaint(ds) : (dayPast(ds) && d && +d.goal>0 ? +d.goal : goalTotal());
  return base + dayWorkBurn(ds);
}
/* what meal ideas, the day plan and the helper size today against: your goal, or on a sick day
   that day's goal (maintenance). Other days keep goalTotal(), as before. */
function planGoal(ds){ ds = ds || todayStr(); return daySick(ds) ? dayGoal(ds) : goalTotal(); }
/* 2026.12.02-ad: on a day you trained, what Apple Health says you moved above a usual day (see
   hlToday in health.js) joins that day's goal as its own stage: maintenance, workout, surplus.
   Today it's read live from today's export (and stamped on the day as you log); a past day keeps
   what was stamped on it. A tap on the
   orange chip in the dial leaves it out for that day. */
function dayWorkBurn(ds){
  const d = S.days && S.days[ds];
  if(d && d.hlxOff) return 0;
  if(ds===todayStr()){ const L = typeof hlLive==="function" ? hlLive() : null; return L && L.extra>0 ? L.extra : 0; } /* today: only a live export from today */
  return d && +d.hlx>0 ? +d.hlx : 0;
}
/* 2026.12.02-ae: the dial's numbers for a day, from the goals that day was logged under. The
   diary showed today's goal, maintenance and macro targets on every past day while history,
   analytics and Gain or lose read the stamped ones, so the same day could read "Met" in one place
   and "Short" in another. m = maintenance, xw = workout extra, sur = surplus, t = the day's goal. */
function dayDial(ds){
  const xw0 = dayWorkBurn(ds), base = dayGoal(ds) - xw0;
  if(!(base>0)) return {m:0, xw:0, sur:0, def:0, t:0};
  const mt = dayMaint(ds) || base, m = Math.min(mt, base), xw = m>0 ? xw0 : 0;
  /* 2026.12.04-c: on a cut the goal sits under maintenance: m is the goal, def the planned deficit,
     maint the day's real maintenance (the zones measure "past maintenance" against it). Under
     100 kcal isn't a cut: an older day's goal and maintenance were stamped at different times. */
  return {m, xw, sur:Math.max(0, base-m), def:mt-base>=100 ? mt-base : 0, maint:mt, t:base+xw};
}
/* 2026.12.06-j: ONE rule for a day "on goal" (calories). The week squares, the weekly review, the
   Consistency heatmap, adherence (insights, the helper, medals) and the dial's verdict all read it, so
   no two screens count the same week differently (they used 90%+, 85–115% and ±10% before). Against
   the goal the day was logged under (dayDial):
   - a cut: inside the target, 75–110% of it (far under costs muscle; over slows the loss)
   - a gain: from maintenance (or 90% of the goal, whichever is higher: under maintenance nothing is
     gained) up to 115% of the goal (past it the extra goes mostly to fat)
   - maintain: 90–110% of the goal */
const ON_GOAL = {lo:0.9, hi:1.15, evenHi:1.1, cutLo:0.75, cutHi:1.1};
function goalBand(ds){
  const dg = dayDial(ds), t = dg.t;
  if(!(t>0)) return null;
  if(dg.def>0) return {kind:"cut", t, lo:t*ON_GOAL.cutLo, hi:t*ON_GOAL.cutHi};
  if(dg.sur>0) return {kind:"gain", t, lo:Math.max(t*ON_GOAL.lo, dg.m+dg.xw), hi:t*ON_GOAL.hi};
  return {kind:"even", t, lo:t*ON_GOAL.lo, hi:t*ON_GOAL.evenHi};
}
function calOnGoal(ds, cal){ const b = goalBand(ds); return !!b && cal>0 && cal>=b.lo && cal<=b.hi; }
/* a cut's "On track" top: the band's 110% of the target, but never past maintenance (past it is a gaining day) */
function cutOnHi(ds, t, maintX){ const b = goalBand(ds); return Math.min(b ? b.hi : t, maintX); }
/* the burn the day could add, on or off, and when it was measured (for the chip) */
function dayWorkInfo(ds){
  const d = (S.days && S.days[ds]) || {}, isT = ds===todayStr(), L = isT && typeof hlLive==="function" ? hlLive() : null;
  const k = isT ? (L && L.extra>0 ? L.extra : 0) : (+d.hlx>0 ? +d.hlx : 0);
  return k>0 ? {k, at: L ? L.at : (d.hlxAt||""), off: !!d.hlxOff} : null;
}
/* the maintenance and activity level a past day was logged under (today and unstamped days: your current ones) */
function dayPast(ds){ return !!ds && ds < todayStr(); }
function dayMaint(ds){ const d = S.days && S.days[ds], cur = +((S.goals||{}).maintenance)||0; return dayPast(ds) && d && +d.maint>0 ? +d.maint : cur; }
function dayProfile(ds){
  const p = (S.goals||{}).profile || {}, d = S.days && S.days[ds];
  return dayPast(ds) && d && +d.maint>0 && d.act ? Object.assign({}, p, {activityKey:d.act}) : p;
}
/* the protein / carb / fat targets a day was logged under (today: your current targets) */
function dayMacGoals(ds){
  const d = S.days && S.days[ds], g = S.goals||{};
  const mg = dayPast(ds) && d && d.mac ? d.mac : {p:+g.protein||0, c:+g.carbs||0, f:+g.fat||0}; /* 2026.12.12-a: today: your current targets */
  /* 2026.12.03-c: on a sick day the surplus comes off carbs and fat in proportion; protein stays */
  if(daySick(ds)){
    const full = dayPast(ds) && d && +d.goal>0 ? +d.goal : goalTotal(), m = dayMaint(ds), pk = (+mg.p||0)*4;
    /* 2026.12.04-c: on a cut the day rises to maintenance, so carbs and fat scale up the same way */
    if(m>0 && Math.abs(full-m)>=1 && m>pk && full>pk) { const k = (m-pk)/(full-pk); return {p:mg.p, c:Math.round((+mg.c||0)*k), f:Math.round((+mg.f||0)*k)}; }
  }
  return mg;
}
/* 2026.12.01-g: a day counts in averages and hit rates once it's over, or once you close it.
   Today's half-logged day used to count as a full day, so every average (weekly kcal, protein,
   sodium, adherence, day-by-day charts) sagged each morning and recovered by night. */
function dayDone(ds){ return ds < todayStr() || !!(((S.days||{})[ds]||{}).closed); }
/* 2026.12.06-p: done, or today with dinner logged in the evening. "How did today go" verdicts (the
   dial's "well under target", the "stay under" medals) use it: at 10:40 pm on 65% of a cut the dial
   still said "On track", while the same day read "well under target" the next morning. */
function dayEnded(ds){
  if(dayDone(ds)) return true;
  const d = (S.days||{})[ds];
  return ds===todayStr() && new Date().getHours()>=19 && !!(d && ((d.meals||{}).dinner||[]).length);
}
/* 2026.12.02-n: stamping day goals can never block a save. The one-time setup saves at the
   bottom of this file run before app.js has loaded, and stampDayGoals() calls goalTotal() from
   app.js. On fresh storage (a new home-screen app, cleared Safari data, an import into a new
   install) that threw, every launch showed "Couldn't save — storage error", and the setup flag
   was never written, so it failed again on the next launch. */
function save(){
  try{ if(typeof goalTotal==="function") stampDayGoals(); }catch(e){ console.error("stampDayGoals", e); }
  try{ localStorage.setItem(KEY, JSON.stringify(S)); hideSaveWarn(); flagFlush(); takeSnapshot(); return true; }
  catch(e){
    if(isQuotaErr(e)) return saveTrimPhotos();
    console.error("save", e);
    /* name the cause, so a report from the phone says what happened */
    showSaveWarn("Couldn't save — storage error" + (e && e.name ? " (" + e.name + ")" : "") + ". Tap to dismiss.");
    return false;
  }
}
/* ============ AUTOMATIC SNAPSHOTS (2026.09.24-e) ============
   One best-effort snapshot of fuel.v1 per day under a separate key. Snapshots
   are NEVER a substitute for export: they live in the same browser storage as
   the live data, so they guard against in-app corruption, not a lost phone.
   Quota-safe: snapshots stay under ~4MB total and silently skip before they can
   ever crowd out the live save. If they still crowd it (the ~5MB origin quota is
   shared), the live save reclaims the oldest snapshots first. fuel.v1 itself is never touched. */
const SNAP_PRE = "fuel.snap.", SNAP_KEEP = 7, SNAP_BUDGET = 4*1024*1024;
function listSnapshots(){
  const out = [];
  try{
    for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); if(k&&k.indexOf(SNAP_PRE)===0) out.push(k); }
  }catch(e){}
  return out.sort().reverse(); /* newest first */
}
/* 2026.12.04-k: nothing of yours yet (a new phone, or just after Erase data): no snapshot. Erasing used
   to be followed at once by a snapshot of the empty app, listed in Settings like a backup. */
function snapHasData(){
  try{
    if((S.weights||[]).length || (S.pmWeights||[]).length || (S.customFoods||[]).length || +((S.goals||{}).maintenance)>0) return true;
    const ds = S.days||{};
    for(const k in ds){ const m = ds[k] && ds[k].meals; if(m && Object.keys(m).some(x=>(m[x]||[]).length)) return true; }
    return false;
  }catch(e){ return true; }
}
function takeSnapshot(){
  try{
    const raw = localStorage.getItem(KEY);
    if(!raw || raw.length<200 || !snapHasData()) return;
    const k = SNAP_PRE+todayStr();
    if(localStorage.getItem(k)) return; /* one per day */
    let keys = listSnapshots(), bytes = raw.length;
    keys.forEach(kk=>{ bytes += ((localStorage.getItem(kk)||"").length); });
    while(keys.length && (bytes>SNAP_BUDGET || keys.length>=SNAP_KEEP)){
      const old = keys.pop(); bytes -= ((localStorage.getItem(old)||"").length); localStorage.removeItem(old);
    }
    if(bytes>SNAP_BUDGET) return; /* still over budget: skip, never risk the live save */
    localStorage.setItem(k, raw);
  }catch(e){ /* best-effort: snapshots must never break the app */ }
}
function renderSnaps(){
  const box = document.getElementById("snapList");
  if(!box) return;
  const keys = listSnapshots();
  if(!keys.length){
    box.innerHTML = '<div class="empty">No snapshots yet — one is saved automatically the first time you log something each day.</div>';
    return;
  }
  box.innerHTML = keys.map(k=>{
    const ds = k.slice(SNAP_PRE.length);
    let kb = 0; try{ kb = Math.round(((localStorage.getItem(k)||"").length)/1024); }catch(e){}
    const dt = new Date(ds+"T12:00:00");
    const label = dt.toLocaleDateString(undefined,{weekday:"short", month:"short", day:"numeric"});
    return '<div style="display:flex;align-items:center;justify-content:space-between;padding:9px 0;border-bottom:1px solid var(--line)">'
      + '<div><b>'+esc(label)+'</b><div class="rangenote">'+kb+' KB</div></div>'
      + '<button class="wlink" data-snap="'+esc(k)+'">Restore</button></div>';
  }).join("");
  box.querySelectorAll("[data-snap]").forEach(b=>b.onclick=async ()=>{
    const k = b.dataset.snap;
    let raw = null; try{ raw = localStorage.getItem(k); }catch(e){}
    if(!raw){ fuelTell("That snapshot is gone."); renderSnaps(); return; }
    try{ JSON.parse(raw); }catch(e){ fuelTell("That snapshot is corrupted and can't be restored."); return; }
    if(!(await fuelAsk({title:"Restore the "+k.slice(SNAP_PRE.length)+" snapshot?", msg:"Today's newer changes will be replaced.", ok:"Restore", danger:true}))) return;
    /* 2026.12.10-c: on a full phone, make room from the oldest other snapshots first, as a backup import
       does (a restore is usually bigger than today's data). Not enough room puts them all back */
    const freed = [], putBack = ()=>freed.forEach(([a, v])=>{ try{ localStorage.setItem(a, v); }catch(_){} });
    for(;;){
      try{ localStorage.setItem(KEY, raw); break; }
      catch(e){
        const o = isQuotaErr(e) ? listSnapshots().filter(x=>x!==k) : []; /* newest first */
        if(!o.length){ putBack(); fuelTell("Not enough storage to restore that snapshot. Nothing was changed."); return; }
        const x = o[o.length-1], v = localStorage.getItem(x);
        try{ localStorage.removeItem(x); }catch(_){ putBack(); fuelTell("Couldn't restore — storage error."); return; }
        if(v!=null) freed.push([x, v]);
      }
    }
    location.reload();
  });
}
function dropOldestMealPhoto(){
  const keys = Object.keys(S.days||{}).sort(); /* ISO dates sort oldest-first */
  for(const k of keys){
    const dd = S.days[k]; if(!dd || !dd.meals) continue;
    for(const m of MEALS){ const arr = dd.meals[m]||[];
      for(const e of arr){ if(e && e.img){ e.img = null; return true; } } }
  }
  return false;
}
function saveTrimPhotos(){
  const photos = (S.profile && S.profile.photos) || [];
  let dropped = 0, snapsDropped = 0, mealDropped = 0;
  for(;;){
    try{ localStorage.setItem(KEY, JSON.stringify(S)); hideSaveWarn(); break; }
    catch(e){
      if(!isQuotaErr(e)){ showSaveWarn("Couldn't save — storage error."); return false; }
      /* 2026.12.05-e: the automatic snapshots go first. They're spare copies of data you still have (each
         one as big as the whole diary), so they were the wrong thing to keep while your progress and meal
         photos, which exist nowhere else, were deleted to make room. */
      const snaps0 = listSnapshots(); /* newest first */
      if(snaps0.length){ try{ localStorage.removeItem(snaps0[snaps0.length-1]); }catch(_){} snapsDropped++; continue; }
      if(photos.length){
        let oldest = 0;
        for(let i=1;i<photos.length;i++) if(photos[i].d < photos[oldest].d) oldest = i;
        photos.splice(oldest,1); dropped++;
        continue;
      }
      /* No progress photos left: meal-entry photos are next (oldest day first) —
         2026.10.09-h: these were unbounded and the trimmer never touched them. */
      if(dropOldestMealPhoto()){ mealDropped++; continue; }
      showSaveWarn("Fuel is out of storage space — export a backup, then delete old food photos and reopen Fuel."); return false;
    }
  }
  if(dropped>0 || snapsDropped>0 || mealDropped>0){
    const bits = [];
    if(dropped>0) bits.push("removed "+dropped+" oldest progress photo"+(dropped>1?"s":""));
    if(mealDropped>0) bits.push("removed "+mealDropped+" oldest meal photo"+(mealDropped>1?"s":""));
    if(snapsDropped>0) bits.push("removed "+snapsDropped+" old backup snapshot"+(snapsDropped>1?"s":""));
    showSaveWarn("Storage was full — "+bits.join(" and ")+" to protect your logs. Your food, weight and training data is safe.");
  }
  return true;
}
const APP_VERSION = "2026.12.23-a";

/* ============ ASK SHEET (2026.12.04-k) ============
   The app's own question and notice, as a bottom sheet, in place of the browser's confirm(),
   alert() and prompt() pop-ups (they looked out of place and froze the page).
     fuelAsk({title, msg, ok, cancel, danger, input}) → Promise: true / false, or with input the
       typed text / null
     fuelTell(msg, title) → Promise, resolved when it's put away
   One at a time: a second question waits for the first. Escape or the backdrop means Cancel. */
let fuelAskQ = Promise.resolve();
function fuelAsk(o){
  o = typeof o==="string" ? {msg:o} : (o || {});
  const run = ()=>new Promise(res=>{
    const $a = id => document.getElementById(id);
    const sh = $a("askSheet"), t = $a("askTitle"), m = $a("askMsg"), inp = $a("askInput"), ok = $a("askOk"), no = $a("askNo"), scrim = $a("askScrim");
    if(!sh){ res(o.input ? null : false); return; }
    const back = document.activeElement;
    t.textContent = o.title || ""; t.hidden = !o.title;
    m.textContent = o.msg || ""; m.hidden = !o.msg; m.classList.toggle("long", (o.msg || "").length > 110);
    ok.textContent = o.ok || "OK"; ok.classList.toggle("danger", !!o.danger);
    no.textContent = o.cancel || "Cancel"; no.hidden = o.cancel===false;
    inp.hidden = !o.input;
    if(o.input){
      inp.value = o.input.value!=null ? String(o.input.value) : "";
      inp.type = o.input.type || "text"; inp.inputMode = o.input.inputmode || "";
      inp.placeholder = o.input.placeholder || ""; inp.setAttribute("aria-label", o.input.label || o.title || "Value");
    }
    let done = false;
    const finish = v=>{
      if(done) return; done = true;
      sh.classList.remove("open"); document.removeEventListener("keydown", key, true);
      ok.onclick = no.onclick = scrim.onclick = null;
      if(back && back.focus && document.contains(back)) try{ back.focus({preventScroll:true}); }catch(e){}
      res(v);
    };
    const yes = ()=>finish(o.input ? inp.value : true), nope = ()=>finish(o.input ? null : false);
    const key = e=>{
      if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); (o.cancel===false ? yes : nope)(); }
      else if(e.key==="Enter" && o.input && document.activeElement===inp){ e.preventDefault(); yes(); }
      else if(e.key==="Tab"){ /* keep focus inside the sheet */
        const f = [inp, ok, no].filter(x=>!x.hidden), i = f.indexOf(document.activeElement);
        e.preventDefault(); f[(i + (e.shiftKey ? f.length-1 : 1)) % f.length].focus();
      }
    };
    ok.onclick = yes; no.onclick = nope; scrim.onclick = o.cancel===false ? yes : nope;
    document.addEventListener("keydown", key, true);
    if(typeof hideToast==="function") hideToast(); /* the toast sits where the buttons are */
    sh.classList.add("open");
    /* the safe choice has focus: Cancel when the button destroys something */
    setTimeout(()=>{ try{ (o.input ? inp : o.danger && o.cancel!==false ? no : ok).focus(); }catch(e){} }, 30);
  });
  const p = fuelAskQ.then(run);
  fuelAskQ = p.catch(()=>{});
  return p;
}
function fuelTell(msg, title){ return fuelAsk({msg, title, cancel:false}); }

/* ============ STATE ============ */
/* Blank slate: every goal, nutrient target, and profile/setting starts at zero, like a
   new app — Jay fills them in himself. (2026.09.18-ak) */
const defProfile = () => ({units:"imp", sex:"", age:0, heightIn:0, weightLb:0, bodyFat:0, waistIn:0, activityKey:"", auto:false});
const defGoals = () => ({maintenance:0, surplus:0, protein:0, carbs:0, fat:0, water:0, waterV:1, weight:0, weightStart:0, mode:"custom", nutrTargets:{}, profile:defProfile(), muscleGoal:0, macroAuto:true, adaptive:null, adaptiveHist:[], useAdaptive:false, adTuneNote:""});
/* freshBoot is true when the app starts with no saved state (fresh install /
   cleared storage). The app starts blank — there is no bundled backup to restore. */
let freshBoot = false;
let corruptBoot = false, corruptRaw = ""; /* 2026.10.09-h: fuel.v1 existed but would not parse */
/* ============ A PHOTO IS ONLY EVER A PHOTO (2026.12.03) ============
   Photos are drawn into the page straight from what's stored: your foods, bottles, exercises,
   profile and progress photos, and whatever a backup file you restore carries. Only a real
   picture is drawn: a data:image/… photo (what the camera and photo picker give the app) or a
   blob: preview. Anything else draws nothing — a web address (drawing it would ask another
   server for it, telling that server you opened the app) or text that breaks out of the
   picture tag into page code (a backup someone hands you could carry exactly that).
   normalizeData() drops bad photo fields on every load and restore; every place that draws a
   photo also passes it through safeImg(). The check is the start of the photo plus a search for
   the characters that could end the picture tag's src="…" — fast enough (300 photos in ~2 ms) to
   run on every redraw without remembering anything. */
const SAFE_IMG_HEAD = /^(?:data:image\/(?:png|jpe?g|gif|webp|heic|heif|avif|bmp);base64,|blob:)/;
function safeImg(s){
  return (typeof s==="string" && s.length < 16e6 && SAFE_IMG_HEAD.test(s) && s.indexOf('"')<0 && s.indexOf("'")<0
    && s.indexOf("<")<0 && s.indexOf(">")<0 && s.indexOf("`")<0 && s.indexOf(" ")<0) ? s : "";
}
/* every photo field Fuel keeps; a bad one is removed (the item itself stays) */
function cleanPhotos(s){
  const fix = o => { if(o && typeof o==="object" && "img" in o && o.img && !safeImg(o.img)) delete o.img; };
  (s.customFoods||[]).forEach(fix);
  if(Array.isArray(s.bottles)) s.bottles.forEach(fix);
  if(Array.isArray(s.exercises)) s.exercises.forEach(fix);
  Object.values(s.days||{}).forEach(d => { const ms = d && d.meals; if(ms) Object.keys(ms).forEach(m => Array.isArray(ms[m]) && ms[m].forEach(fix)); });
  if(s.foodPhotos && typeof s.foodPhotos==="object") Object.keys(s.foodPhotos).forEach(k => { if(!safeImg(s.foodPhotos[k])) delete s.foodPhotos[k]; });
  if(s.profile && typeof s.profile==="object"){
    fix(s.profile);
    if(Array.isArray(s.profile.photos)) s.profile.photos = s.profile.photos.filter(p => p && safeImg(p.img));
  }
}
/* 2026.12.02-a data check on every load. Totals add numbers, so one value saved as text
   ("120" + 50 = "12050") or as NaN quietly breaks every chart it touches. This turns
   number fields back into numbers, drops foods and list items with no name, and merges
   grocery rows that ended up twice under one name. It only repairs; it never invents. */
function normalizeData(s){
  const num = (o, k) => { if(o[k]===undefined || o[k]===null || o[k]==="") return; const v = +o[k]; o[k] = isFinite(v) ? v : 0; };
  /* 2026.12.02-ae: browsing a date used to save an empty day for it; drop days that hold nothing at all */
  /* 2026.12.04-f: judged by what's in it, not by its exact shape, so a day saved before the Drinks
     slot existed (no "drinks" key) still counts as empty */
  if(s.days && typeof s.days==="object"){
    const blank = d => !d || (Object.keys(d).every(k=>k==="meals" || k==="waterOz") && !(+d.waterOz>0) &&
      Object.values(d.meals||{}).every(a=>Array.isArray(a) && !a.length));
    Object.keys(s.days).forEach(k=>{ if(blank(s.days[k])) delete s.days[k]; }); }
  const FOOD_NUMS = ["cal","p","c","f","g","pr","ps","yld"];
  s.customFoods = (s.customFoods||[]).filter(f => f && typeof f.n==="string" && f.n.trim());
  /* 2026.12.02-ab: one food per name. Older data could hold two foods with the same name (say
     "Chicken breast" at 120 and at 187 kcal); the Foods page and the add sheet showed the newer one
     while editing, the helper and every lookup by name used the older one, so the same food logged
     different numbers depending on where you tapped. The newest copy wins (the one you saw and
     logged), keeping a photo or created date only the older copy had. */
  { const byName = {}, keep = [];
    for(let i = s.customFoods.length-1; i>=0; i--){
      const f = s.customFoods[i], prev = byName[f.n];
      if(prev){ if(!prev.img && f.img) prev.img = f.img; if(!prev.createdAt && f.createdAt) prev.createdAt = f.createdAt; continue; }
      byName[f.n] = f; keep.unshift(f);
    }
    s.customFoods = keep; }
  s.customFoods.forEach(f => {
    FOOD_NUMS.forEach(k => num(f, k));
    if(!Array.isArray(f.nutrs)) f.nutrs = [];
    f.nutrs = f.nutrs.filter(x => x && x.n).map(x => { num(x, "amt"); return x; });
  });
  const ENTRY_NUMS = ["cal","p","c","f","qty","g","uc"];
  Object.values(s.days||{}).forEach(d => {
    if(!d || !d.meals) return;
    MEALS.forEach(m => { const arr = d.meals[m]; if(!Array.isArray(arr)) return;
      d.meals[m] = arr.filter(e => e && typeof e.n==="string");
      d.meals[m].forEach(e => { ENTRY_NUMS.forEach(k => num(e, k)); if(Array.isArray(e.nutrs)) e.nutrs.forEach(x => x && num(x, "amt")); });
    });
    if(d.waterOz!==undefined) num(d, "waterOz");
  });
  const byName = new Map();
  (Array.isArray(s.groceries) ? s.groceries : []).forEach(it => {
    if(!it || typeof it.n!=="string" || !it.n.trim()) return;
    const q = Math.max(1, Math.round(+it.qty || 1));
    const was = byName.get(it.n);
    if(was){ was.qty += q; was.done = was.done && !!it.done; }
    else byName.set(it.n, Object.assign({}, it, {qty: q, done: !!it.done}));
  });
  s.groceries = [...byName.values()];
  /* 2026.12.03: a day and a weigh-in only ever have a YYYY-MM-DD date. Anything else (no screen
     can open it, charts sort it wrongly, and a backup could use it to carry page code into the
     weight list) is dropped; weights read as numbers. */
  const isDate = k => typeof k==="string" && /^\d{4}-\d\d-\d\d$/.test(k);
  if(s.days && typeof s.days==="object") Object.keys(s.days).forEach(k => { if(!isDate(k)) delete s.days[k]; });
  ["weights","pmWeights"].forEach(key => { if(Array.isArray(s[key])) s[key] = s[key].filter(p => p && isDate(p.d) && +p.w > 0 && isFinite(+p.w)).map(p => { p.w = +p.w; return p; }); });
  migrateBottles(s);
  /* 2026.12.04-h: older versions could list a deleted food more than once */
  if(Array.isArray(s.deletedFoods)) s.deletedFoods = [...new Set(s.deletedFoods.filter(n => typeof n==="string"))];
  cleanPhotos(s);
  return s;
}
/* 2026.12.04-g: bottles used to be their own list with their own row of buttons on the card.
   They're saved drinks now (kind "drink", type Water, 0 kcal), so they log, show and edit like
   any food: photo, name and amount in the Drinks list, one tap from the add sheet's Drinks tab.
   Runs on every load and restore; a name you already have is left alone, so it never doubles.
   The untouched starter "Glass" (8 oz, no photo) isn't carried over: a new install stays blank. */
function migrateBottles(s){
  if(!Array.isArray(s.bottles)){ s.bottles = []; return; }
  if(!s.bottles.length) return;
  const b0 = s.bottles[0], starter = s.bottles.length===1 && b0 && b0.id==="b0" && b0.name==="Glass" && +b0.oz===8 && !b0.img;
  if(!starter){
    if(!Array.isArray(s.customFoods)) s.customFoods = [];
    const have = new Set(s.customFoods.map(f=>f && f.n)), met = ((s.goals||{}).profile||{}).units==="met", now = Date.now();
    s.bottles.forEach((b, i)=>{
      if(!b || !(+b.oz>0)) return;
      let n = String(b.name||"").trim() || "Water bottle";
      if(n==="Glass") n = "Glass of water";
      if(have.has(n)) return;
      const oz = Math.round(+b.oz*10)/10, ml = Math.round(oz*29.5735*10)/10;
      const rec = {n, s: met ? Math.round(ml)+" mL" : oz+" fl oz", cal:0, p:0, c:0, f:0, kind:"drink", dt:"water",
        g:ml, mlS:ml, dens:1, nutrs:[], groc:false, createdAt: now - i}; /* your first bottle stays first */
      if(b.img) rec.img = b.img;
      s.customFoods.push(rec); have.add(n);
    });
  }
  s.bottles = [];
}
/* your saved water drinks (the old bottles), for "log a bottle" in the assistant */
function waterBottles(){
  return (S.customFoods||[]).filter(f=>f && f.kind==="drink" && f.dt==="water" && +f.mlS>0).map(f=>({name:f.n, oz:Math.round(f.mlS/29.5735*10)/10}));
}
/* the app with nothing in it: a new phone, and what Erase data puts your foods back into */
function blankState(){
  return {zeroResetDone:1, days:{}, customFoods:[], favorites:[], weights:[], pmWeights:[], goals:defGoals(), training:{sched:{}, done:{}, deloads:{}}, profile:{name:DEFAULT_PROFILE.name, img:DEFAULT_PROFILE.img, theme:DEFAULT_PROFILE.theme, photos:[]}, bottles:[], waterV2:1, recipes:[], groceries:[], mealTimes:{breakfast:[], lunch:[], dinner:[], snacks:[]}};
}
/* 2026.12.23-a: what Erase data keeps: every food you added (single foods, combos, supplements and
   drinks live in one list, photos included), its star and the amount you usually log. Nothing from
   the diary, weigh-ins, goals or settings. */
function foodsOnlyState(){
  const b = blankState(), has = new Set((S.customFoods||[]).map(f=>f.n)), ls = S.lastServ||{};
  b.customFoods = S.customFoods||[];
  b.favorites = (S.favorites||[]).filter(n=>has.has(n));
  b.lastServ = {}; Object.keys(ls).forEach(n=>{ if(has.has(n)) b.lastServ[n] = ls[n]; });
  return b;
}
function load(){
  let raw = null;
  try{ raw = localStorage.getItem(KEY); }catch(e){}
  try { const s = JSON.parse(raw); if (s && s.goals) {
/* 2026.10.21-e (audit): legacy numeric activity factor -> tier key, BEFORE the profile
   default-fill below stamps activityKey:"" and makes migration impossible. Map matches
   ACT_TIERS exactly (the old post-fill migration was unreachable AND shifted by a tier). */
const prA = s.goals.profile; if(prA && typeof prA.activity==="number" && !prA.activityKey){ const mA={1.2:"sedentary",1.375:"light",1.465:"moderate",1.55:"active",1.725:"very",1.9:"extra"}; prA.activityKey = mA[prA.activity]||"moderate"; delete prA.activity; }
/* 2026.09.18-ak blank-slate reset: Jay asked for every goal, nutrient target, and profile/setting
   at zero like a new app. Runs once — his logged days, custom foods, weights, and training stay.
   The "ran once" flag lives in FLAG_KEY (not inside the state) so a full-storage save failure
   can never make the reset fire again. */
if(s.zeroReset) flagSet("zeroReset",1);
delete s.zeroReset;
delete s.packPoints; delete s.cards; delete s.packStats; /* pack shop removed 2026.09.18-ax */
if(!flagGet().zeroReset){ if(!s.zeroResetDone) s.goals = defGoals(); s.zeroResetDone = 1; flagSet("zeroReset",1); }
else { s.zeroResetDone = 1; const dg = defGoals(); for(const k in dg) if(s.goals[k]===undefined) s.goals[k]=dg[k]; const dp = defProfile(); if(!s.goals.profile) s.goals.profile = dp; else for(const k in dp) if(s.goals.profile[k]===undefined) s.goals.profile[k]=dp[k]; }
delete s.goals.cal;
/* migrate legacy numeric activity factor to tier key */
if(s.goals.profile.activityKey===undefined){ const m={1.2:"sedentary",1.375:"light",1.55:"moderate",1.725:"active",1.9:"very"}; s.goals.profile.activityKey = m[s.goals.profile.activity]||"moderate"; delete s.goals.profile.activity; } if(!s.goals.mode) s.goals.mode = "custom"; if(!s.goals.waterV){ s.goals.water = 0; s.goals.waterV = 1; } s.favorites = (s.favorites||[]).filter(n=>n!=="CAVA bowl, dbl chicken"); if(!s.training) s.training = {sched:{}, done:{}, deloads:{}}; if(!s.training.deloads) s.training.deloads = {}; if(!s.profile) s.profile = {name:DEFAULT_PROFILE.name, img:DEFAULT_PROFILE.img, theme:DEFAULT_PROFILE.theme};
else { if(!/^#[0-9a-fA-F]{6}$/.test(s.profile.theme)) s.profile.theme = DEFAULT_PROFILE.theme; if(!s.profile.name) s.profile.name = DEFAULT_PROFILE.name; if(!s.profile.img) s.profile.img = DEFAULT_PROFILE.img; } /* default name/photo/theme 2026.09.21-g */
  if(!Array.isArray(s.profile.photos)) s.profile.photos = []; /* fresh app: photos start empty — nothing is seeded (2026.11.01-a) */
  /* Water 2.0: intake moves from glasses to fluid oz; bottles are user-defined */
  if(!s.waterV2){ for(const k in (s.days||{})){ const dd=s.days[k]; if(dd.waterOz===undefined) dd.waterOz=Math.round(((dd.water||0)*8)*10)/10; delete dd.water; } s.waterV2=1; }
  if(!Array.isArray(s.bottles)) s.bottles = []; /* 2026.12.04-g: bottles are saved drinks now (migrateBottles) */
  if(!Array.isArray(s.recipes)) s.recipes=[]; /* recipes added 2026-09-18 */
  if(!Array.isArray(s.groceries)) s.groceries=[]; /* weekly grocery list 2026.11.12-a */
  if(!flagGet().testPurge){ s.customFoods=(s.customFoods||[]).filter(f=>f.test!==1); flagSet("testPurge",1); } /* test-foods debug feature removed 2026.09.20-cq */
  if(!flagGet().ggAbbr){ const pre="Good & Gather ", rep="G&G ", have=new Set((s.customFoods||[]).map(f=>f.n));
    (s.customFoods||[]).forEach(f=>{ if(f.n.indexOf(pre)===0){ const nn=rep+f.n.slice(pre.length); if(!have.has(nn)){ have.delete(f.n); have.add(nn);
      const on=f.n; f.n=nn;
      (s.favorites||[]).forEach((x,i)=>{ if(x===on) s.favorites[i]=nn; });
      Object.values(s.days||{}).forEach(d=>MEALS.forEach(m=>((d.meals||{})[m]||[]).forEach(e=>{ if(e.n===on) e.n=nn; }))); } } });
    flagSet("ggAbbr",1); } /* Good & Gather -> G&G label abbreviation 2026.09.20-cs */
  if(!flagGet().crabFix){ /* 2026.10.01-e: Jay's custom food typo "Crab Balance" -> "Carb Balance" */
    (s.customFoods||[]).forEach(function(f){ if(f.n && f.n.indexOf("Crab Balance")>=0){ var on=f.n, nn=on.replace("Crab Balance","Carb Balance"); f.n=nn;
      (s.favorites||[]).forEach(function(x,i){ if(x===on) s.favorites[i]=nn; });
      Object.values(s.days||{}).forEach(function(d){ MEALS.forEach(function(m){ ((d.meals||{})[m]||[]).forEach(function(e){ if(e && e.n===on) e.n=nn; }); }); }); } });
    flagSet("crabFix",1); }
  if(!Array.isArray(s.customFoods)) s.customFoods=[]; if(!Array.isArray(s.weights)) s.weights=[]; if(!Array.isArray(s.pmWeights)) s.pmWeights=[];
  if(!Array.isArray(s.favorites)) s.favorites=[]; if(!s.days||typeof s.days!=="object") s.days={};
  /* missing keys (old/corrupt stores) must not crash render paths that .slice() them 2026.09.24-e */
  /* 2026.10.01-d: purge dead (null/undefined) entries from meal arrays — an
     interrupted write can leave holes, and a single hole crashed boot-time
     totals/tired-model loops that read e.t / e.cal unguarded. */
  Object.values(s.days||{}).forEach(function(d){ if(!d||!d.meals) return; MEALS.forEach(function(m){ if(Array.isArray(d.meals[m])) d.meals[m] = d.meals[m].filter(function(e){ return !!e; }); }); });
  /* 2026.12.05-c: drop days that are nothing but an empty record (left by just looking at a day
     in older versions). Anything else on the day (a goal stamp, energy, a close, water) keeps it. */
  Object.keys(s.days||{}).forEach(function(k){ const d = s.days[k];
    if(!d || typeof d!=="object"){ delete s.days[k]; return; }
    const bare = Object.keys(d).every(function(x){ return x==="meals" || (x==="waterOz" && !(+d.waterOz>0)); });
    const noMeals = !d.meals || Object.keys(d.meals).every(function(m){ return !Array.isArray(d.meals[m]) || d.meals[m].length===0; });
    if(bare && noMeals) delete s.days[k]; });
  normalizeData(s);
  return s; } } catch(e){ corruptBoot = (raw!==null && raw!==""); corruptRaw = raw||""; }
  if(raw && String(raw).trim() && String(raw).trim()!=="null" && !corruptBoot){ corruptBoot = true; corruptRaw = raw; } /* 2026.10.21-e (audit): valid JSON without goals is damage, not a fresh install — stash + snapshot-restore it like a parse failure */
  if(corruptBoot) flagSet("zeroReset",1); /* unreadable state: nothing to reset, mark it done */
  else ONE_TIME_FLAGS.forEach(k=>flagSet(k,1)); /* fresh boot or Erase: nothing to migrate either */
  freshBoot = true; /* fresh install: the blank state below is the whole story */
  return blankState();
}
let S = load();
/* Streaks start empty on a fresh app (2026.11.01-a): no quit date is baked into
   the code — the user sets their own last-use day. Additive only. */
(function(){
  try{
    if(!S.streaks) S.streaks = {};
    if(!S.streaks.nicotine) S.streaks.nicotine = { lastUse:null };
    if(!S.streaks.alcohol) S.streaks.alcohol = { lastUse:null };
  }catch(e){}
})();
/* 2026.09.23-e: meal-time learning. Every food log records minutes-since-midnight
   per meal (last 30 kept). Powers the day-cycle panel's learned meal dots, the
   "best window to eat" insight, and the tired model's real meal times. */
/* the four food meals learn timing; supplements never did (nothing reads them) */
const LEARN_MEALS = ["breakfast","lunch","dinner","snacks"];
if(!S.mealTimes || typeof S.mealTimes!=="object"){
  S.mealTimes = {breakfast:[], lunch:[], dinner:[], snacks:[]};
}else{
  LEARN_MEALS.forEach(m=>{ if(!Array.isArray(S.mealTimes[m])) S.mealTimes[m]=[]; });
  delete S.mealTimes.supplements; /* write-only dead key from the MEALS loop */
}
delete S.logLagMin; /* 2026.09.27-b: log-lag option removed per Jay */
delete S.socialSaved; /* 2026.12.06-g: Social (share cards) removed; its saved cards go with it */
try{ localStorage.removeItem("fuel.news.v1"); }catch(e){} /* and News' cached feed */
/* 2026.09.27-b: work/off day types. Work days run a different meal schedule,
   so meal times are learned separately per day type and the card shows today's type. */
if(!S.dayTypeOv || typeof S.dayTypeOv!=="object") S.dayTypeOv = {};
/* 2026.09.27-d: editable weekly work schedule (Settings › Work schedule).
   Stored as JS weekday numbers (0=Sun..6=Sat); no default — set in Settings. */
const WORK_WEEKDAYS_DEF = []; /* fresh app: no work days until the user sets their schedule */
if(!Array.isArray(S.workDays)) S.workDays = WORK_WEEKDAYS_DEF.slice();
/* 2026.09.27-i: nutrition calendar blocks. Weekly-recurring entries:
   {id, kind:"work"|"gym"|"custom", label, days:[0..6 Sun..Sat],
    start/end = minutes since midnight, color}. */
function workDays(){ return Array.isArray(S.workDays) ? S.workDays.filter(x=>x>=0&&x<=6) : WORK_WEEKDAYS_DEF.slice(); }
function isWorkDayAuto(kstr){
  return workDays().indexOf(new Date(kstr+"T12:00:00").getDay())>=0;
}
function dayType(kstr){
  const ov = (S.dayTypeOv||{})[kstr];
  if(ov==="work" || ov==="off") return ov;
  return isWorkDayAuto(kstr) ? "work" : "off";
}
/* 2026.09.27-d: work schedule editor (Settings › Work schedule) */
const WD_NAMES = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const WD_SHORT = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const WD_LET = ["S","M","T","W","T","F","S"];
const WD_ORDER = [1,2,3,4,5,6,0]; /* week strip starts Monday */
function workDaysSummary(){
  const w = workDays();
  if(!w.length) return "No work days";
  if(w.length>=7) return "Every day";
  return WD_ORDER.filter(d=>w.indexOf(d)>=0).map(d=>WD_SHORT[d]).join(" · ");
}
let wsSel = new Date().getDay();
function setWorkDay(d, on){
  const w = workDays().filter(x=>x!==d);
  if(on) w.push(d);
  S.workDays = w;
  /* keep today's one-off pill honest: drop the override if it now matches the schedule */
  const k = todayStr(), ov = (S.dayTypeOv||{})[k];
  if(ov && ov===(isWorkDayAuto(k)?"work":"off")) delete S.dayTypeOv[k];
  save(); renderWorkSched(); renderAll();
}
function renderWorkSched(){
  const w = workDays(), strip = $("wStrip");
  if(!strip) return;
  strip.innerHTML = "";
  WD_ORDER.forEach(d=>{
    const on = w.indexOf(d)>=0;
    const b = document.createElement("button");
    b.className = "wday"+(on?" on":"")+(d===wsSel?" sel":"");
    /* 2026.12.04-k: one tap switches the day (the first tap used to only select it, so it looked like
       the switch did nothing); the row below shows the day you last touched */
    b.setAttribute("role", "switch"); b.setAttribute("aria-checked", on ? "true" : "false");
    b.setAttribute("aria-label", WD_NAMES[d]+" is a work day");
    b.innerHTML = `<span class="wn">${WD_SHORT[d]}</span><span class="wst">${on ? "Work" : "Off"}</span>`; /* 2026.12.06-o: one name per day and its state in words ("Mon" over "M", and a purple circle that read like "work day", were confusing) */
    b.onclick = ()=>{ wsSel = d; setWorkDay(d, !on); };
    strip.appendChild(b);
  });
  $("wDetName").textContent = WD_NAMES[wsSel];
  $("wDetSub").textContent = w.indexOf(wsSel)>=0 ? "Work day" : "Day off";
  $("wDetTgl").classList.toggle("on", w.indexOf(wsSel)>=0);
  $("wDetTgl").setAttribute("aria-checked", w.indexOf(wsSel)>=0 ? "true" : "false");
  $("wDetTgl").setAttribute("aria-label", WD_NAMES[wsSel]+" is a work day");
}

/* 2026.09.27-d: quiet overdue-meal nudge. Mirrors the fatigue model's overdue
   rule (1.5h+ past YOUR learned time for that day type, 5+ observations, meal
   still unlogged) and shows one slim banner at the top of the diary — never a
   popup. Fades out after 4h so it can't nag all evening. */
let nudgeOff = {};
function overdueMeal(){
  const k = todayStr();
  Object.keys(nudgeOff).forEach(x=>{ if(x < k+":") delete nudgeOff[x]; }); /* prune old dismissals */
  const now = new Date(), hr = now.getHours()+now.getMinutes()/60;
  const w = dayType(k)==="work", meals = (S.days[k]&&S.days[k].meals)||{};
  let best = null;
  ["breakfast","lunch","dinner"].forEach(m=>{
    const s = mealTimeStats(m, w);
    if(s.n<5) return;
    if((meals[m]||[]).length>0) return; /* already logged — nothing overdue */
    if(nudgeOff[k+":"+m]) return;
    const late = hr - s.avg/60;
    if(late>=1.5 && late<4 && (!best || late>best.late)) best = {m, late, at:s.avg};
  });
  return best;
}
function dismissNudge(m){ nudgeOff[todayStr()+":"+m] = 1; renderDiary(); }
function renderNudge(isToday){
  const nb = $("nudgeBar");
  if(!nb) return;
  const od = isToday && !daySick(todayStr()) ? overdueMeal() : null; /* 2026.12.03-c: no "lunch is overdue" on a sick day */
  if(!od){ nb.classList.remove("show"); nb.innerHTML = ""; return; }
  nb.classList.add("show");
  const label = MEAL_LABEL[od.m];
  nb.innerHTML =
    `<span class="nico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg></span>`+
    `<span class="ntxt">${label} is overdue<small>You usually eat around ${fmtClock(od.at)}</small></span>`+
    `<button class="nlog" type="button">Log</button>`+
    `<button class="nx" type="button" aria-label="Dismiss">×</button>`;
  /* 2026.12.03: plain listeners — no code inside the page's markup, so the security policy can
     refuse every inline script (anything injected included) */
  nb.querySelector(".nlog").onclick = () => openSheet(od.m);
  nb.querySelector(".nx").onclick = () => dismissNudge(od.m);
}
/* 2026.09.27-c: extracted so backup-restore can re-run it on pre-split backups.
   Iterates LEARN_MEALS only — 2026.09.27-b crashed here on supplement entries
   because the out literal had no "supplements" key. */
function rebuildMealTimes(){
  const out = {breakfast:[], lunch:[], dinner:[], snacks:[]};
  const nowMs = Date.now(), keys = Object.keys(S.days||{}).sort().slice(-30);
  keys.forEach(k=>{
    const d = S.days[k]; if(!d || !d.meals) return;
    const w = dayType(k)==="work" ? 1 : 0;
    LEARN_MEALS.forEach(m=>{
      const ts = (d.meals[m]||[]).map(e=>e.t).filter(t=>t && t<=nowMs);
      if(ts.length){
        const dt = new Date(Math.min.apply(null, ts));
        out[m].push({t: dt.getHours()*60+dt.getMinutes(), w:w});
        if(out[m].length>30) out[m].shift();
      }
    });
  });
  S.mealTimes = out;
}
function mealTimesNeedRebuild(){
  return LEARN_MEALS.some(m=>((S.mealTimes&&S.mealTimes[m])||[]).some(o=>!o||typeof o!=="object"));
}
/* one-time rebuild: tag learned observations by day type from entry timestamps
   (last 30 days). Legacy untagged numbers were a work/off mix — the exact thing
   Jay flagged as untrustworthy — so they get dropped and each schedule relearns. */
if(!flagGet().mealSplit1){
  rebuildMealTimes();
  if(save()) flagSet("mealSplit1",1); /* don't mark done if the save failed */
}

/* 2026.11.01-b: one-time food fresh start, at Jay's request — every logged food gone.
   Fires only when the state still carries entries from his old baked-in personal
   library (the signature list below). Wipes logged days, custom foods, favorites
   and recipes; profile, goals, weights, bottles and quit streaks are NOT touched. */
if(!flagGet().foodFresh1){
  const PERSONAL_FOODS = ["G&G Organic 85/15 Grass-Fed Ground Beef", "G&G 80/20 Ground Beef", "G&G 90-Second Jasmine Rice", "G&G Boneless Skinless Chicken Breast", "G&G Old Fashioned Oats", "G&G Creamy Almond Butter", "G&G Unsalted Butter", "G&G Extra Virgin Olive Oil", "G&G Clover Honey", "G&G Natural Creamy Peanut Butter", "G&G Whole Milk (Vitamin D)", "Thomas' Plain Bagels", "FAGE BestSelf Lactose Free Plain Greek Yogurt", "Del Monte Cut Green Beans", "Velveeta Shells & Cheese Original", "Mission Carb Balance Soft Taco Tortillas", "ON Creatine Monohydrate (Micronized)", "ON Gold Standard 100% Whey — Double Rich Chocolate", "XTEND Elite Recovery — Watermelon Explosion", "Orgain Organic Protein — Vanilla Bean", "Kirkland Signature Fish Oil 1000 mg", "Kirkland Signature Vitamin D3 50 mcg", "Nature's Bounty Chelated Zinc 50 mg", "G&G Eggs", "Electrolyte Powder", "G&G Banana", "G&G Elbow Macaroni", "Mexican Style Cheese", "Traditional Marinara Sauce", "The Stand Southwest Chicken Wrap", "Progresso Chicken Noodle Soup", "The Stand Classic Burger", "G&G Buttermilk Pancakes"];
  const hasPersonal = (arr)=> (arr||[]).some(f=>f && PERSONAL_FOODS.indexOf(f.n)>=0);
  let sig = hasPersonal(S.customFoods) || (S.favorites||[]).some(n=>PERSONAL_FOODS.indexOf(n)>=0);
  if(!sig){ outer: for(const k in (S.days||{})){ const d=S.days[k]; if(!d||!d.meals) continue; for(const m in d.meals){ if(hasPersonal(d.meals[m])){ sig = true; break outer; } } } }
  /* 2026.12.10-a: a diary with any day after the fresh start is new, whatever its foods are called */
  if(sig && Object.keys(S.days||{}).some(k=>k > "2026-11-01")) sig = false;
  if(sig){
    S.days = {}; S.customFoods = []; S.favorites = []; S.recipes = [];
    S.mealTimes = {breakfast:[], lunch:[], dinner:[], snacks:[]};
    save();
  }
  flagSet("foodFresh1",1);
}
/* 2026.11.01-a: the one-time weigh-in history restore was removed — a fresh app
   no longer ships (or injects) any of the owner’s past data. */
/* ============ APP THEME ============ */
/* User-pickable accent color (Settings › Profile › App theme). CSS fills read var(--acc) /
   var(--acc-deep), text, icons and lines var(--acc-ink) / var(--acc-deep-ink), washes
   var(--acc-soft); JS-baked SVG strings use THEME.acc (fills) and THEME.ink (lines and dots).
   2026.12.05-a: in dark mode the ink is your colour lightened until it reads on black and the
   fill lifts just enough to stand off a card (fuelAccentDark in js/theme.js); in light both are
   your colour exactly. Inside the accent cards (light color-scheme) light-dark() picks light. */
const THEME = { acc:"#5b5bf0", ink:"#5b5bf0" };
function shadeHex(hex, f){
  const n = parseInt(hex.slice(1), 16);
  let r = (n>>16)&255, g = (n>>8)&255, b = n&255;
  const t = f<0?0:255, p = Math.min(1, Math.abs(f));
  r = Math.round((t-r)*p+r); g = Math.round((t-g)*p+g); b = Math.round((t-b)*p+b);
  return "#"+((1<<24)+(r<<16)+(g<<8)+b).toString(16).slice(1);
}
function themeColor(){
  const t = S.profile && S.profile.theme;
  return /^#[0-9a-fA-F]{6}$/.test(t) ? t : "#5b5bf0";
}
function applyTheme(hex){
  hex = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.toLowerCase() : "#5b5bf0";
  THEME.acc = hex;
  const rs = document.documentElement.style;
  const dk = typeof fuelAccentDark==="function" ? fuelAccentDark(hex) : {ink:hex, fill:hex};
  const dark = typeof fuelLook!=="undefined" && fuelLook.isDark(); /* a switch re-runs this (app.js) */
  THEME.ink = dark ? dk.ink : hex;
  const LD = (a, b) => a===b ? a : "light-dark("+a+", "+b+")";
  const rgb = h => parseInt(h.slice(1,3),16)+","+parseInt(h.slice(3,5),16)+","+parseInt(h.slice(5,7),16);
  const deep = shadeHex(hex,-0.16);
  rs.setProperty("--acc", LD(hex, dk.fill));
  rs.setProperty("--acc-ink", LD(hex, dk.ink));
  rs.setProperty("--acc-deep", LD(deep, dk.fill===hex ? deep : shadeHex(dk.fill,-0.16)));
  rs.setProperty("--acc-deep-ink", LD(deep, dk.ink));
  rs.setProperty("--acc-rgb", rgb(dark ? dk.fill : hex));
  rs.setProperty("--acc-ink-rgb", rgb(dark ? dk.ink : hex));
  const soft = shadeHex(hex,0.85);
  rs.setProperty("--acc-soft", typeof fuelDarkColor==="function" ? "light-dark("+soft+", "+fuelDarkColor(soft, "bg")+")" : soft); /* 2026.12.04-j: a deep tint in dark mode */
  const m = document.querySelector('meta[name="theme-color"]');
  if(m) m.setAttribute("content", hex);
}
/* ============ ONE COLOR SYSTEM (2026.12.02-s) ============
   Every bar, ring, line and coloured number that gives a verdict uses one scale: green good,
   yellow medium, red bad, blended smoothly in between (flipped where high is bad: fatigue,
   bloat, sodium). Progress with no verdict uses your theme colour; the calorie and surplus
   arcs stay white and grey. Macros run black → light grey; meals orange → pale yellow (MEAL_COLOR, top of file).
   The same values live in styles.css as --good/--mid/--bad (keep them in step). */
/* 2026.12.04-j: the ink (text) shades and the empty grey follow Light/Dark through tc() (js/theme.js) */
const CLR = {good:"#22b573", mid:"#f2b200", bad:"#e8484d", deep:"#0f7f4b", /* deep: past the top of the on-goal zone on a gain or maintain plan (2026.12.06-q) */
  get goodInk(){ return tc("#0e7a4a"); }, get midInk(){ return tc("#8a5d00"); }, get badInk(){ return tc("#c02c33"); }, get none(){ return tc("#d7d7de", "art"); }};
function mixHex(a, b, t){ return scLerpColor([a, b], t); }
/* 0 = bad (red) · .5 = medium (yellow) · 1 = good (green), smooth in between; ink = the text shade */
function statusColor(frac, ink){
  return scLerpColor(ink ? [CLR.badInk, CLR.midInk, CLR.goodInk] : [CLR.bad, CLR.mid, CLR.good], +frac||0);
}
/* a bar's fill: the status colour, lighter at its start */
function statusFill(frac, dir){ const c = statusColor(frac); return "linear-gradient("+(dir||"90deg")+","+mixHex(c, "#ffffff", .38)+","+c+")"; }
const THEME_PRESETS = ["#5b5bf0","#6f63f6","#2f8bff","#12cfae","#fb6f84","#ff9f43"];
function renderThemePicker(){
  const row = document.getElementById("themeRow");
  if(!row) return;
  const cur = themeColor().toLowerCase();
  const isPreset = THEME_PRESETS.some(c=>c===cur);
  row.innerHTML = THEME_PRESETS.map(c=>
    `<button type="button" class="themepick${c===cur?" sel":""}" data-c="${c}" style="background:${c}" aria-label="Theme color ${c}"></button>`
  ).join("") +
  `<label class="themepick custom${isPreset?"":" sel"}" aria-label="Custom theme color"><input type="color" id="themeCustom" value="${cur}"></label>`;
  row.querySelectorAll('.themepick[data-c]').forEach(b=>{ b.onclick = ()=>setTheme(b.getAttribute("data-c")); });
  const ci = document.getElementById("themeCustom");
  ci.addEventListener("input", ()=>applyTheme(ci.value));
  ci.addEventListener("change", ()=>setTheme(ci.value));
}
function setTheme(hex){
  if(!S.profile) S.profile = {};
  S.profile.theme = hex;
  applyTheme(hex);
  save();
  renderThemePicker();
  renderAll();
}
/* save() is defined up near KEY — quota-aware, trims oldest progress photos when storage is full */
/* profile fingerprint (state compatibility — kept from the formula era) */
function profHash(){ const p=S.goals.profile; return [p.weightLb,p.heightIn,p.age,p.sex,p.bodyFat,p.activityKey].join("|"); }

if(!S.goals.profHash) S.goals.profHash = profHash();
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);
/* 2026.12.10-a: declarations, not consts, so they work above this line too: the boot migrations' saves
   snapshot through todayStr(), which threw there and skipped the day's first snapshot */
function dstr(d){ return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function todayStr(){ return dstr(new Date()); }
/* ============ PROFILE COMPLETENESS + LIVE AGE (2026.11.25-c) ============
   Nothing is calculated from assumptions: the calorie goal, macros, water and
   nutrient targets all stay blank until the profile has sex, age, height,
   weight and activity. Age is stored with the date it was entered (ageAsOf)
   and counts up a year every year after that, so the formula never runs on a
   frozen age. */
function effAge(p){
  p = p || (S.goals||{}).profile || {};
  const a = +p.age || 0; if(!a) return 0;
  if(!p.ageAsOf) return a;
  const yrs = Math.floor((new Date(todayStr()+"T12:00:00") - new Date(p.ageAsOf+"T12:00:00")) / (365.2425*864e5));
  return a + Math.max(0, yrs);
}
const PROFILE_FIELD_LABEL = {sex:"sex", age:"age", height:"height", weight:"weight", activity:"activity level"};
function profileMissing(){
  const p = (S.goals||{}).profile || {}, miss = [];
  if(!(p.sex==="m" || p.sex==="f" || p.sex==="male" || p.sex==="female")) miss.push("sex");
  const a = effAge(p); if(!(a>=10 && a<=100)) miss.push("age");
  if(!(p.heightIn>0)) miss.push("height");
  if(!(p.weightLb>0)) miss.push("weight");
  if(!p.activityKey) miss.push("activity");
  return miss;
}
function profileReady(){ return profileMissing().length===0; }
function profileMissingText(){ return profileMissing().map(k=>PROFILE_FIELD_LABEL[k]).join(", "); }
/* ================= BODY METRICS (2026.12.01-l) =================
   The research each number follows:
   - BMI = kg / m², with exact conversions (1 lb = 0.45359237 kg, 1 in = 2.54 cm; the old
     ×703 shortcut ran 0.01% low). It uses your 7-day average weight, the same weight the
     calorie goal uses, so one morning's water swing doesn't move it.
   - Adults 20+: WHO/CDC categories — under 18.5 underweight, 18.5–24.9 healthy,
     25–29.9 overweight, 30–34.9 / 35–39.9 / 40+ obesity class 1 / 2 / 3. The category
     is read from the rounded number you see, so the label and the number always agree.
   - Lower thresholds (your choice on Profile › About you): NICE NG246 — for South Asian,
     Chinese, other Asian, Middle Eastern, Black African or African-Caribbean family
     backgrounds, risk starts at a lower BMI: overweight 23–27.4, obesity 27.5+
     (classes 2 and 3 at 32.5 and 37.5).
   - Ages 10–19: adult cut-offs don't apply. CDC BMI-for-age percentiles, from the CDC 2000
     LMS reference (cdc.gov/growthcharts/data/zscore/bmiagerev.csv), every 6 months:
     under 5th underweight, 5th to under 85th healthy, 85th to under 95th overweight,
     95th+ obesity; severe obesity at 120% of the 95th percentile or BMI 35+.
   - 65+: Winter et al. 2014 (AJCN, 32 studies, ~198,000 people) — mortality rose below
     BMI 23, and BMI 25–29.9 wasn't linked with higher risk.
   - Waist-to-height (NICE NG246, adults with BMI under 35): 0.4–0.49 healthy,
     0.5–0.59 increased risk, 0.6+ further increased. "Keep your waist to less than
     half your height."
   - Body fat: your measured % when you enter one; otherwise, with a waist measurement,
     relative fat mass (Woolcott & Bergman 2018, NHANES vs DXA): 64 − 20 × height/waist,
     +12 for women. It tracked DXA scans better than BMI; healthy cut-offs for it are not
     settled, so it's shown as a number, never a category.
   - FFMI = lean kg / m², normalized to a 1.8 m man with + 6.3 × (1.8 − height m)
     (Kouri et al. 1995). Natural lifters in that study topped out near 25.
   - AMA 2023: BMI alone is an imperfect measure for one person; pair it with waist,
     body composition or relative fat mass. The BMI card does exactly that. */
const KG_PER_LB = 0.45359237, M_PER_IN = 0.0254;
const BMI_STD = [[18.5,"under"],[25,"healthy"],[30,"over"],[35,"ob1"],[40,"ob2"],[Infinity,"ob3"]];
const BMI_LOWER = [[18.5,"under"],[23,"healthy"],[27.5,"over"],[32.5,"ob1"],[37.5,"ob2"],[Infinity,"ob3"]];
const BMI_CAT_LABEL = {under:"Underweight", healthy:"Healthy", over:"Overweight", ob1:"Obesity class 1", ob2:"Obesity class 2", ob3:"Obesity class 3", sev:"Severe obesity", ob:"Obesity"};
/* CDC 2000 BMI-for-age LMS, [age in months, L, M, S], 10 to 20 years */
const CDC_BMI_LMS = {
  m: [[120.5,-2.765648008,16.64613844,0.120112464],[126.5,-2.673903164,16.91512487,0.123664186],[132.5,-2.590560148,17.20088732,0.126734613],
      [138.5,-2.515320235,17.50138161,0.129309001],[144.5,-2.447426113,17.81463359,0.131389042],[150.5,-2.385858029,18.1387275,0.132990575],
      [156.5,-2.3294571,18.47179706,0.13414147],[162.5,-2.277017201,18.81201584,0.134879611],[168.5,-2.227362173,19.15758672,0.135251083],
      [174.5,-2.179425674,19.50672885,0.135308594],[180.5,-2.132344989,19.85766121,0.135110159],[186.5,-2.085574403,20.20858236,0.134718085],
      [192.5,-2.039015385,20.5576474,0.134198323],[198.5,-1.993150137,20.90294449,0.1336202],[204.5,-1.949134561,21.24247982,0.13305669],
      [210.5,-1.908831065,21.57417053,0.132584784],[216.5,-1.874670324,21.8958685,0.132286382],[222.5,-1.849323204,22.20541249,0.132248993],
      [228.5,-1.835138046,22.50071778,0.132566359],[234.5,-1.833400825,22.7798953,0.133338999],[240,-1.84233016,23.02029424,0.134539365]],
  f: [[120.5,-2.171295888,16.86231366,0.137057004],[126.5,-2.100749266,17.16096656,0.140753927],[132.5,-2.045235058,17.46906585,0.143868341],
      [138.5,-2.003802134,17.78355575,0.146399239],[144.5,-1.975521156,18.10148804,0.148361495],[150.5,-1.959520079,18.42002284,0.149783482],
      [156.5,-1.954977947,18.73643338,0.150705138],[162.5,-1.9610997,19.04811118,0.151176355],[168.5,-1.977073595,19.35257209,0.151255713],
      [174.5,-2.002014224,19.64746266,0.151009595],[180.5,-2.034893091,19.9305662,0.150511645],[186.5,-2.074459502,20.19980767,0.14984254],
      [192.5,-2.119156972,20.45325617,0.14909006],[198.5,-2.167044578,20.6891237,0.148349348],[204.5,-2.215737645,20.90575839,0.147723315],
      [210.5,-2.26238209,21.10163241,0.147323144],[216.5,-2.303687802,21.27532239,0.14726877],[222.5,-2.336038473,21.42548351,0.147689289],
      [228.5,-2.355677743,21.55082155,0.148723546],[234.5,-2.358980464,21.65006126,0.150520734],[240,-2.34495843,21.71699934,0.152974718]]
};
const Z_P5 = -1.6448536, Z_P85 = 1.0364334, Z_P95 = 1.6448536;
function sexKey(p){ const s = (p||{}).sex; return s==="m"||s==="male" ? "m" : s==="f"||s==="female" ? "f" : ""; }
/* age in months: your age when you last entered it (taken as mid-year) plus the time since */
function effAgeMonths(p){
  p = p || (S.goals||{}).profile || {};
  const a = +p.age || 0; if(!a) return 0;
  const since = p.ageAsOf ? Math.max(0, (new Date(todayStr()+"T12:00:00") - new Date(p.ageAsOf+"T12:00:00")) / (30.436875*864e5)) : 0;
  return a*12 + 6 + since;
}
function lmsAt(sex, months){
  const rows = CDC_BMI_LMS[sex]; if(!rows) return null;
  const m = Math.max(rows[0][0], Math.min(rows[rows.length-1][0], months));
  for(let i=0;i<rows.length-1;i++){
    const a = rows[i], b = rows[i+1];
    if(m>=a[0] && m<=b[0]){ const t = (m-a[0])/(b[0]-a[0]); return {L:a[1]+(b[1]-a[1])*t, M:a[2]+(b[2]-a[2])*t, S:a[3]+(b[3]-a[3])*t}; }
  }
  const r = rows[rows.length-1]; return {L:r[1], M:r[2], S:r[3]};
}
/* standard normal CDF (Abramowitz & Stegun 7.1.26, error < 1.5e-7) */
function normCdf(z){
  const x = Math.abs(z)/Math.SQRT2, t = 1/(1+0.3275911*x);
  const y = 1 - (((((1.061405429*t - 1.453152027)*t) + 1.421413741)*t - 0.284496736)*t + 0.254829592)*t*Math.exp(-x*x);
  return z>=0 ? (1+y)/2 : (1-y)/2;
}
function bmiZ(bmi, lms){ return Math.abs(lms.L)>1e-9 ? (Math.pow(bmi/lms.M, lms.L)-1)/(lms.L*lms.S) : Math.log(bmi/lms.M)/lms.S; }
function bmiAtZ(z, lms){ return Math.abs(lms.L)>1e-9 ? lms.M*Math.pow(1+lms.L*lms.S*z, 1/lms.L) : lms.M*Math.exp(lms.S*z); }
function bmiValue(wLb, hIn){ const hM = hIn*M_PER_IN; return wLb>0 && hM>0 ? (wLb*KG_PER_LB)/(hM*hM) : 0; }
function lbAtBmi(bmi, hIn){ const hM = hIn*M_PER_IN; return bmi*hM*hM/KG_PER_LB; }
/* Everything the BMI card shows, from your profile and weigh-ins.
   w = {lb, src, n} is the weight to use (goalWeight() in the app). */
function bodyStatsFrom(p, w){
  p = p || {}; w = w || {};
  const hIn = +p.heightIn||0, wLb = +w.lb||0;
  if(!(hIn>0) || !(wLb>0)) return {ok:false, needH:!(hIn>0), needW:!(wLb>0)};
  const hM = hIn*M_PER_IN, wKg = wLb*KG_PER_LB, bmi = wKg/(hM*hM), bmiR = Math.round(bmi*10)/10;
  const age = effAge(p), sex = sexKey(p), lower = p.bmiScale==="lower";
  const out = {ok:true, hIn, hM, wLb, wKg, bmi, bmiR, age, sex, lower, wSrc:w.src||"", wN:w.n||0};
  if(age>=10 && age<20){
    /* children and teens: BMI-for-age percentile (CDC) — needs sex */
    out.mode = "teen";
    if(!sex){ out.cat = ""; out.needSex = true; }
    else {
      const months = effAgeMonths(p), lms = lmsAt(sex, months), z = bmiZ(bmiR, lms), pct = normCdf(z)*100;
      const b5 = bmiAtZ(Z_P5, lms), b85 = bmiAtZ(Z_P85, lms), b95 = bmiAtZ(Z_P95, lms);
      out.months = months; out.z = z; out.pct = pct; out.b5 = b5; out.b85 = b85; out.b95 = b95;
      out.cat = bmiR >= 1.2*b95 || bmiR >= 35 ? "sev" : pct>=95 ? "ob" : pct>=85 ? "over" : pct>=5 ? "healthy" : "under";
      out.rangeLb = [lbAtBmi(b5, hIn), lbAtBmi(b85, hIn)];
    }
  } else {
    out.mode = age>=65 ? "older" : "adult";
    const cuts = lower ? BMI_LOWER : BMI_STD;
    out.cat = cuts.find(c=>bmiR < c[0])[1];
    out.rangeLb = [lbAtBmi(18.5, hIn), lbAtBmi(lower ? 22.9 : 24.9, hIn)];
  }
  out.label = out.cat ? BMI_CAT_LABEL[out.cat] : "";
  /* waist-to-height (NICE NG246): adults */
  const waist = +p.waistIn||0;
  if(waist>0 && !(age>0 && age<18)){
    const r = waist/hIn;
    out.whtr = r;
    out.whtrZone = r<0.4 ? "low" : r<0.5 ? "healthy" : r<0.6 ? "increased" : "high";
    out.whtrApplies = bmi < 35; /* NICE: waist-to-height alongside BMI under 35 */
  }
  /* body fat: measured beats estimated; relative fat mass needs waist + sex, ages 15+ */
  if(+p.bodyFat>0 && +p.bodyFat<70){ out.bf = +p.bodyFat; out.bfSrc = "measured"; }
  else if(waist>0 && sex && !(age>0 && age<15)){
    const rfm = 64 - 20*(hIn/waist) + (sex==="f" ? 12 : 0);
    if(rfm>=3 && rfm<=70){ out.bf = Math.round(rfm*10)/10; out.bfSrc = "rfm"; }
  }
  if(out.bf>0){
    out.leanKg = wKg*(1-out.bf/100); out.fatKg = wKg - out.leanKg;
    out.ffmi = out.leanKg/(hM*hM); out.ffmiN = out.ffmi + 6.3*(1.8-hM);
  }
  return out;
}
/* height as people say it: 5′10.5″ or 178.1 cm (never 5′12″) */
function fmtHeight(hIn, metric){
  if(!(hIn>0)) return "";
  if(metric) return (Math.round(hIn*2.54*10)/10)+" cm";
  let ft = Math.floor(hIn/12), inch = Math.round((hIn-ft*12)*10)/10;
  if(inch>=12){ ft += 1; inch = Math.round((inch-12)*10)/10; }
  return ft+"′"+inch+"″";
}
/* migrate: an age saved before ageAsOf existed was last confirmed at the last profile save */
if(S.goals && S.goals.profile && S.goals.profile.age>0 && !S.goals.profile.ageAsOf)
  S.goals.profile.ageAsOf = S.goals.profile.updatedAt || todayStr();
let dayOffset = 0;
const viewDate = () => { const d = new Date(); d.setDate(d.getDate()+dayOffset); return dstr(d); };
/* ============ LOCKED DAYS (2026.10.08-f) ============
   "Too lazy to log" days: the day keeps its data, but it is excluded from every
   aggregate — averages, trends, adherence, fatigue/bloat loops — and is a neutral
   skip for streaks (neither extends nor breaks). Stored under its own key so
   fuel.v1 is never touched. */
const LOCK_KEY = "fuel.lockedDays.v1";
let _lkCache = null;
function getLocked(){
  if(_lkCache) return _lkCache;
  try{ const a = JSON.parse(localStorage.getItem(LOCK_KEY)||"[]");
    _lkCache = Array.isArray(a) ? a.filter(x=>typeof x==="string") : [];
  }catch(e){ _lkCache = []; }
  return _lkCache;
}
function isLocked(ds){ return getLocked().indexOf(ds)>=0; }
function setLocked(ds, on){
  const a = getLocked().slice(), i = a.indexOf(ds);
  if(on && i<0) a.push(ds);
  if(!on && i>=0) a.splice(i,1);
  try{ localStorage.setItem(LOCK_KEY, JSON.stringify(a)); }catch(e){}
  _lkCache = a;
}
function emptyDay(){ return {meals:{breakfast:[],lunch:[],dinner:[],snacks:[],supplements:[],drinks:[]}, waterOz:0}; }
function day(){ const k = viewDate(); if(!S.days[k]) S.days[k] = emptyDay(); return S.days[k]; }
/* 2026.09.22-h: day() auto-creates an empty record for any viewed date, so "has data"
   must be explicit — an untouched auto-created day is not a logged day. */
function dayHasData(d){
  if(!d) return false;
  const ms = d.meals||{};
  if(MEALS.some(m=>(ms[m]||[]).length)) return true;
  if((d.waterOz||0)>0) return true;
  const a = d.alc||{};
  if((a.shot||0)+(a.beer||0)+(a.cocktail||0)>0) return true;
  if(d.vape && d.vape!=="none") return true;
  if(Array.isArray(d.workouts) && d.workouts.length) return true; /* 2026.12.02-i */
  return false;
}
function allFoods(){
  const gone = new Set(S.deletedFoods || []);
  const defs = FOODS.filter(f => !gone.has(f.n));
  const seen = new Set(defs.map(f => f.n));
  return defs.concat((S.customFoods || []).filter(f => !seen.has(f.n)));
}
function findFood(name){ return allFoods().find(f=>f.n===name) || null; }
/* Location tag (2026.10.13-a): a food's restaurant/store, shown bold in front of its name.
   Stored as f.loc on the food; entries snapshot it, old entries resolve it by name. */
function locPrefixHTML(loc){ return loc ? `<span class="locpfx">${esc(loc)}</span> ` : ""; }
function entryLoc(e){ if(e && e.loc) return e.loc; const f = e && findFood(e.n); return (f && f.loc) || ""; }
/* your foods (2026.11.30-h): the ones you've saved (newest first), then any other food you've
   logged or starred. Nothing you haven't used yourself. */
function myFoods(){
  const gone = new Set(S.deletedFoods||[]), seen = new Set(), out = [];
  (S.customFoods||[]).slice().reverse().forEach(f=>{ if(f && f.n && !seen.has(f.n)){ seen.add(f.n); out.push(f); } });
  const more = (S.favorites||[]).slice();
  Object.keys(S.days||{}).sort().reverse().forEach(k=>{ const ms = (S.days[k]||{}).meals||{}; MEALS.forEach(m=>(ms[m]||[]).forEach(e=>{ if(e && e.n) more.push(e.n); })); });
  more.forEach(n=>{ if(seen.has(n) || gone.has(n)) return; seen.add(n); const f = findFood(n); if(f) out.push(f); });
  return out;
}
/* Entry photos: logged meals don't carry a second copy of the library photo —
   the food library is the source of truth; display resolves it by entry name. */
function entryImg(e){ return (e && safeImg(e.img)) || foodPhoto(e&&e.n); }
/* ============ ONE PHOTO PER FOOD (2026.11.30-h) ============
   A photo you attach while adding or logging a food belongs to that food,
   everywhere: library rows, the diary, meal ideas, the helper. Your own foods
   keep it on the food (f.img); any other food you log keeps it in
   S.foodPhotos by name. The newest photo wins. */
function foodPhoto(name){
  if(!name) return null;
  const cf = (S.customFoods||[]).find(f=>f.n===name); if(cf && safeImg(cf.img)) return cf.img;
  const g = S.foodPhotos && safeImg(S.foodPhotos[name]); if(g) return g;
  const lf = findFood(name); return (lf && safeImg(lf.img)) || null;
}
function setFoodPhoto(name, img){
  if(!name || !safeImg(img)) return;
  const cf = (S.customFoods||[]).find(f=>f.n===name);
  if(cf) cf.img = img;
  else (S.foodPhotos = S.foodPhotos || {})[name] = img;
  /* entries that carried their own copy of an older photo now show the food's photo */
  for(const k in (S.days||{})){ const ms = (S.days[k]||{}).meals||{}; Object.keys(ms).forEach(m=>(ms[m]||[]).forEach(e=>{ if(e && e.n===name && e.img) e.img = null; })); }
}
/* ============ AMOUNTS IN YOUR UNITS (2026.11.30-h) ============
   1.5 servings of "4 oz (113 g)" reads "6 oz", 3 of "1 large (50 g)" reads
   "3 large", 1 of "1 cup cooked (158 g)" reads "1 cup cooked". If you log a food
   in grams or ounces, that's the unit you see. */
const AMT_PLURAL = {cup:"cups", slice:"slices", bar:"bars", scoop:"scoops", tortilla:"tortillas", bottle:"bottles", jar:"jars",
  piece:"pieces", can:"cans", packet:"packets", serving:"servings", link:"links", strip:"strips", patty:"patties", egg:"eggs",
  block:"blocks", item:"items", container:"containers", pouch:"pouches", cookie:"cookies", muffin:"muffins", bagel:"bagels", wrap:"wraps", sandwich:"sandwiches", glass:"glasses"};
/* 2026.12.10-a: a unit after a typed number agrees with it ("2 servings", "3 capsules", "1.5 cups";
   the amount chips read "2 serving"). Like the diary's amounts: more than one is plural, one or part
   of one is singular ("⅔ cup", "0.5 serving"), and none is plural. */
const UNIT_PLURAL = {capsule:"capsules", tablet:"tablets", softgel:"softgels", gummy:"gummies", "dropper (mL)":"droppers (mL)"};
function plUnit(u, q){ u = String(u||""); q = +q||0; if(!(q > 1.005 || q===0)) return u; const k = u.toLowerCase(); return AMT_PLURAL[k] || UNIT_PLURAL[k] || u; }
/* Serving quantity parser (2026.12.01): reads the amount at the front of a serving
   text and returns {q, rest} — q is the number, rest is whatever follows it.
   Handles whole numbers ("1"), decimals ("2.5"), fractions ("1/2"), mixed numbers
   ("1 1/2" or "1½") and the single-glyph fractions (½ ¼ ¾ ⅓ ⅔ ⅛ …). A fraction is
   a quantity, never a unit: "1/2 cup" → {q:0.5, rest:"cup"}. Returns null when the
   text has no leading number. */
const SERV_GLYPH = {"¼":"1/4","⅓":"1/3","½":"1/2","⅔":"2/3","¾":"3/4","⅕":"1/5","⅛":"1/8","⅜":"3/8","⅝":"5/8","⅞":"7/8"};
function parseServQty(t){
  let s = String(t||"").trim().replace(/\s+/g," ").replace(/[¼⅓½⅔¾⅕⅛⅜⅝⅞]/g, c=>" "+SERV_GLYPH[c]).trim();
  let m = s.match(/^(\d+)\s+(\d+)\/(\d+)(?!\d)\s*(.*)$/);
  if(m && +m[3]>0) return {q:+m[1] + +m[2]/+m[3], rest:m[4].trim()};
  m = s.match(/^(\d+)\/(\d+)(?!\d)\s*(.*)$/);
  if(m && +m[2]>0) return {q:+m[1]/+m[2], rest:m[3].trim()};
  m = s.match(/^(\d*\.?\d+)\s*(.*)$/);
  if(m) return {q:+m[1], rest:m[2].trim()};
  return null;
}
/* Serving → grams, so plausibility checks run on a metric base.
   Household → metric equivalents per FDA (1 oz = 28.3495 g, 1 cup = 236.588 mL);
   mL≈g assumes water-like density, fine for a sanity check. */
/* 2026.12.01: "1/2 cup" used to read as 1 g (the regex stopped at the "/"), which
   tripped the "serving is only 1 g" warning. Fractions now parse through
   parseServQty, and unit words take their plural and long forms. */
const FOOD_UNIT_G = {g:1, gram:1, grams:1, kg:1000, oz:28.3495, ounce:28.3495, ounces:28.3495,
  lb:453.592, lbs:453.592, pound:453.592, pounds:453.592,
  ml:1, milliliter:1, milliliters:1, l:1000, liter:1000, liters:1000,
  "fl oz":29.5735, "fl. oz":29.5735, "fluid ounce":29.5735, "fluid ounces":29.5735,
  cup:236.588, cups:236.588, tbsp:14.7868, tbs:14.7868, tablespoon:14.7868, tablespoons:14.7868,
  tsp:4.92892, teaspoon:4.92892, teaspoons:4.92892};
function servingGrams(sTxt){
  const t = String(sTxt||"").trim();
  let m = t.match(/\(([\d.]+)\s*g\)/i);
  if(m && parseFloat(m[1])>0) return parseFloat(m[1]);
  const p = parseServQty(t.replace(/\([^)]*\)/g," "));
  if(!p || !(p.q>0)) return null;
  const words = p.rest.replace(/,.*$/,"").trim().toLowerCase().split(/\s+/).filter(Boolean);
  if(!words.length) return p.q; /* a bare number is grams */
  for(const k of [words.slice(0,2).join(" "), words[0]]){ const per = FOOD_UNIT_G[k]; if(per) return p.q*per; }
  return null; /* "1 serving", "1 slice" etc.: no weight to check against */
}
/* ============ GRAMS PER SERVING + RAW/COOKED (2026.12.01-g) ============
   Every food carries g = the weight of one serving in grams (required on the form).
   It is the one weight everything uses: logging in g/oz, the per-100 g view, the Bulk
   score's kcal per gram, the plausibility check and the day plan. Older foods without
   it fall back to an exact weight in their serving text ("(40 g)", "4 oz"), never a
   guess from a cup or spoon (a cup of oats and a cup of milk weigh different amounts). */
const MASS_UNIT_G = {g:1, gram:1, grams:1, kg:1000, oz:28.3495, ounce:28.3495, ounces:28.3495, lb:453.592, lbs:453.592, pound:453.592, pounds:453.592};
function massGrams(sTxt){
  const t = String(sTxt||"");
  const m = t.match(/\(\s*([\d.]+)\s*g\s*\)/i);
  if(m && +m[1]>0) return +m[1];
  const p = parseServQty(t.replace(/\([^)]*\)/g," "));
  if(!p || !(p.q>0)) return null;
  const w = (p.rest.replace(/,.*$/,"").trim().toLowerCase().split(/\s+/)[0]) || "";
  const per = MASS_UNIT_G[w];
  return per ? Math.round(p.q*per*10)/10 : null;
}
function foodGrams(f){ if(!f) return 0; if(+f.g>0) return +f.g; return massGrams(f.s) || 0; }

/* ============ LIQUIDS: mL and fl oz (2026.12.01-g) ============
   A liquid food's label gives a volume ("1 cup (240 mL)", "8 fl oz"). Its grams come from
   volume × density, so every weight-based feature still works. Densities are approximate
   reference values (FSANZ specific gravities; USDA-style tables): water-like drinks 1.00,
   whole milk 1.03, juice ~1.04, olive oil 0.91, maple syrup ~1.33, honey ~1.42.
   The US fluid ounce is 29.5735 mL (NIST). A food with mL per serving stores mlS (the
   volume) and dens (g per mL); its g is mlS × dens. */
const ML_UNIT = {ml:1, milliliter:1, milliliters:1, l:1000, liter:1000, liters:1000,
  "fl oz":29.5735, "fl. oz":29.5735, "fluid ounce":29.5735, "fluid ounces":29.5735, cup:236.588, cups:236.588,
  tbsp:14.7868, tbs:14.7868, tablespoon:14.7868, tablespoons:14.7868, tsp:4.92892, teaspoon:4.92892, teaspoons:4.92892};
const LIQUID_DENS = [
  [/milk|cream|half.?and.?half|kefir/i, 1.03, "Milk"],
  [/juice|lemonade|nectar/i, 1.04, "Juice"],
  [/olive oil|vegetable oil|canola|oil\b|avocado oil|coconut oil/i, 0.91, "Oil"],
  [/honey/i, 1.42, "Honey"],
  [/maple syrup|syrup/i, 1.33, "Syrup"],
  [/protein shake|shake|smoothie|soup/i, 1.04, "Shake"],
  [/water|tea|coffee|soda|cola|seltzer|sparkling|beer|wine|broth|kombucha/i, 1.00, "Water-like"]
];
function liquidDensity(name){ const n = String(name||""); for(const [re, d, label] of LIQUID_DENS) if(re.test(n)) return {d, label}; return null; }
/* the volume in mL of a serving text: "1 cup (240 mL)", "8 fl oz", "2 tbsp", "250 mL" */
const MASSVOL_MEMO = new Map(); /* 2026.12.02-ae: pure on the serving text; kept, as it runs per entry per day */
function massVolume(sTxt){
  const t = String(sTxt||"");
  if(MASSVOL_MEMO.has(t)) return MASSVOL_MEMO.get(t);
  const v = massVolumeCalc(t);
  if(MASSVOL_MEMO.size>2000) MASSVOL_MEMO.clear();
  MASSVOL_MEMO.set(t, v);
  return v;
}
function massVolumeCalc(t){
  const m = t.match(/\(\s*([\d.]+)\s*(ml|mL|ML)\s*\)/);
  if(m && +m[1]>0) return +m[1];
  const p = parseServQty(t.replace(/\([^)]*\)/g," "));
  if(!p || !(p.q>0)) return null;
  const w = (p.rest.replace(/,.*$/,"").trim().toLowerCase().split(/\s+/).slice(0,2).join(" "));
  const per = ML_UNIT[w] || ML_UNIT[w.split(" ")[0]];
  return per ? Math.round(p.q*per*10)/10 : null;
}
/* mL per serving of a food: stored for liquids, else from its serving text when it names a volume */
function foodMl(f){ if(!f) return 0; if(+f.mlS>0) return +f.mlS; return 0; }
/* Cooking yields: cooked weight ÷ raw (or dry) weight. Approximate values from the USDA
   Table of Cooking Yields for Meat and Poultry (2014) and standard grain/legume cooking
   ratios. Meat and fish lose water (chicken breast ≈ 75% of its raw weight); rice,
   pasta and lentils absorb it (rice ≈ 3x its dry weight). The form fills these in from
   the name; you can type your own if you've weighed it. */
const COOK_YIELDS = [
  [/bacon/i, 0.30, "Bacon"],
  [/\b(70\/30|73\/27|75\/25|80\/20)\b/i, 0.70, "80/20 ground beef"],
  [/\b(85\/15|88\/12)\b/i, 0.72, "85/15 ground beef"],
  [/\b(90\/10|93\/7|95\/5|96\/4)\b|extra lean ground/i, 0.76, "Lean ground beef"],
  [/ground (beef|chuck|sirloin|round)|hamburger|beef patt|burger patt/i, 0.72, "Ground beef"],
  [/ground (turkey|chicken|pork|lamb)/i, 0.75, "Ground turkey / chicken / pork"],
  [/sausage|bratwurst|chorizo/i, 0.70, "Sausage"],
  [/chicken (breast|tender)/i, 0.75, "Chicken breast"],
  [/chicken (thigh|leg|drumstick|wing)|chicken\b/i, 0.72, "Chicken"],
  [/turkey (breast|tenderloin|thigh)/i, 0.72, "Turkey"],
  [/steak|sirloin|ribeye|rib eye|new york strip|filet|flank|skirt|brisket|tri.?tip|beef (chuck|round|stew|roast)|chuck roast|pot roast/i, 0.74, "Beef"],
  [/pork (chop|loin|tenderloin|shoulder|butt|belly)|pork\b/i, 0.75, "Pork"],
  [/lamb/i, 0.72, "Lamb"],
  [/salmon|cod|tilapia|halibut|trout|mahi|swordfish|catfish|haddock|snapper|sea bass|fish fillet|tuna steak/i, 0.80, "Fish"],
  [/shrimp|prawn|scallop/i, 0.80, "Shrimp"],
  [/brown rice|wild rice/i, 2.8, "Brown rice"],
  [/\brice\b/i, 3.0, "Rice"],
  [/pasta|spaghetti|macaroni|penne|rotini|fettuccine|linguine|rigatoni|farfalle|orzo|noodle|ziti|elbow/i, 2.4, "Pasta"],
  [/quinoa/i, 3.0, "Quinoa"],
  [/couscous/i, 2.5, "Couscous"],
  [/lentil/i, 2.5, "Lentils"],
  [/\b(black|pinto|kidney|navy|garbanzo|cannellini|great northern|white|red) beans?\b|chickpea|split pea/i, 2.4, "Dried beans", /\b(dry|dried)\b/i]
];
/* already cooked or ready to eat as sold: no raw/cooked choice to make */
const COOK_NONE = /deli|sliced|lunch ?meat|rotisserie|canned|can\b|jerky|smoked|pre-?cooked|fully cooked|ready|instant|90.?second|microwav|nugget|breaded|chips?\b|cakes?\b|crisp|cereal|bar\b|soup|sauce|frozen meal|dinner\b|shells? & cheese|mac & cheese|cup noodle|ramen/i;
/* a name that contains a meat or grain word but is a different product: a drink, condiment,
   broth, flour, prepared dish or precooked topping (2026.12.12). Whole words only, so "Bacon"
   and "Chicken thighs" still match COOK_YIELDS. */
const COOK_NOT_RAW = /\b(milk|beverage|drink|vinegar|wine|sake|syrup|broth|stock|bouillon|consomm[eé]|salad|bits|fried|stir.?fry|pilaf|risotto|pudding|krispies|[ck]rispy|flour|bran|paper|protein powder|rinds?|cracklins?|sandwich|wrap|burrito|bowl|pie|casserole|dip|spread|hummus|oil|dressing|seasoning|bun|buns|turkey bacon|canadian bacon)\b/i;
function cookYield(name, sTxt){
  const n = String(name||""), s = String(sTxt||"");
  if(COOK_NONE.test(n) || COOK_NOT_RAW.test(n)) return null;
  for(const [re, y, label, needs] of COOK_YIELDS){
    if(!re.test(n)) continue;
    if(needs && !needs.test(n+" "+s)) return null;
    const state = /\bcooked\b/i.test(s) || /\bcooked\b/i.test(n) ? "cooked" : "raw";
    return {y, label, state};
  }
  return null;
}
/* amounts in a food's units <-> servings. u: "serv", "g", "oz" (the weight the label is
   for) or "gx"/"ozx" (the other state: cooked weight for a raw-labelled food, raw weight
   for a cooked-labelled one). */
/* The food's own household measure (2026.12.01-m): "⅔ cup (63 g)" → {q:⅔, unit:"cup"}, so you can
   log ½ cup and it works out to 0.75 servings. Offered for measures (cup, tbsp, tsp, fl oz) and for
   any serving that isn't one of something ("2 slices"); "1 serving" and weights don't need it. */
const HH_MEASURE = /^(cups?|c|tbsp|tbs|tablespoons?|tsp|teaspoons?|fl|scoops?|slices?|pieces?|links?|strips?|tortillas?|crackers?|cookies?|chips?|pretzels?|nuggets?|wings?|eggs?|bars?)$/i;
function foodHH(f){
  const p = parseServQty(String((f && f.s) || "").replace(/\([^)]*\)/g, " "));
  if(!p || !(p.q>0)) return null;
  const words = p.rest.replace(/,.*$/,"").trim().split(/\s+/).filter(Boolean);
  if(!words.length) return null;
  const w0 = words[0].toLowerCase().replace(/\.$/,"");
  if(/^(servings?|g|grams?|kg|oz|ounces?|lbs?|pounds?|ml|l|liters?)$/.test(w0)) return null;
  if(!(Math.abs(p.q-1)>1e-9 || HH_MEASURE.test(w0))) return null;
  const unit = (w0==="fl" && words[1]) ? "fl oz" : words[0];
  return {q:p.q, unit};
}
function fracTxt(v){
  v = +v||0;
  const w = Math.floor(v+1e-9), r = Math.round((v-w)*100)/100, g = {0.25:"¼", 0.5:"½", 0.75:"¾", 0.33:"⅓", 0.67:"⅔", 0.13:"⅛", 0.38:"⅜", 0.63:"⅝", 0.88:"⅞"}[r];
  return r===0 ? String(w) : g ? (w ? w+g : g) : String(Math.round(v*100)/100);
}
function hhAmountTxt(f, q){
  const hh = foodHH(f); if(!hh) return "";
  let u = hh.unit;
  if(q>1) u = plUnit(u, q); /* 2026.12.10-c: supplement units too ("2 softgels") */
  return fracTxt(q)+" "+u;
}
function unitToServ(f, q, u){
  q = +q||0;
  if(!u || u==="serv") return q;
  if(u==="hh"){ const hh = foodHH(f); return hh ? q/hh.q : q; }
  if(u==="ml" || u==="floz"){ const v = foodMl(f); return v>0 ? q*(u==="floz" ? 29.5735 : 1)/v : q; }
  const gp = foodGrams(f);
  if(!(gp>0)) return q;
  let g = (u==="g"||u==="gx") ? q : (u==="oz"||u==="ozx") ? q*28.3495 : null;
  if(g==null) return q;
  if((u==="gx"||u==="ozx") && +f.yld>0) g = f.wt==="raw" ? g/f.yld : g*f.yld;
  return g/gp;
}
function servToUnit(f, s, u){
  s = +s||0;
  if(!u || u==="serv") return s;
  if(u==="hh"){ const hh = foodHH(f); return hh ? s*hh.q : s; }
  if(u==="ml" || u==="floz"){ const v = foodMl(f); return v>0 ? s*v/(u==="floz" ? 29.5735 : 1) : s; }
  const gp = foodGrams(f);
  if(!(gp>0)) return s;
  let g = s*gp;
  if((u==="gx"||u==="ozx") && +f.yld>0) g = f.wt==="raw" ? g*f.yld : g/f.yld;
  return (u==="g"||u==="gx") ? g : g/28.3495;
}
function unitLabel(f, u){
  const other = f && f.wt==="raw" ? "cooked" : "raw";
  if(u==="hh"){ const hh = foodHH(f); return hh ? hh.unit : "serving"; }
  return u==="gx" ? "g "+other : u==="ozx" ? "oz "+other : u==="serv" ? "serving" : u==="ml" ? "mL" : u==="floz" ? "fl oz" : u;
}
/* Snapshot entry (2026.12.01-g): a logged entry keeps everything its day needs: the food's
   numbers at that serving, its grams per serving, raw/cooked state, cost per serving,
   grocery flag and the amount as you typed it (150 g cooked). Editing or deleting the food
   later never changes a past day. Photos stay with the food by design. */
function snapEntry(f, qty, eq){
  qty = +qty||0;
  const e = {id:uid(), n:f.n, s:f.s, qty, img:null, loc:f.loc||null,
    cal:(+f.cal||0)*qty, p:(+f.p||0)*qty, c:(+f.c||0)*qty, f:(+f.f||0)*qty, kind:f.kind||"food",
    nutrs:(f.nutrs||[]).map(x=>({n:x.n, amt:(+x.amt||0)*qty, u:x.u})), xw:!!f.xw};
  const g = foodGrams(f); if(g>0) e.g = g;
  if((f.wt==="raw" || f.wt==="cooked") && +f.yld>0){ e.wt = f.wt; e.yld = +f.yld; }
  if(foodMl(f)>0) e.mlS = foodMl(f);
  const uc = foodUnitCost(f); if(uc>0) e.uc = uc;
  if(typeof isGrocery==="function") e.groc = !!isGrocery(f);
  if(eq && eq.u && eq.u!=="serv" && +eq.q>0) e.eq = {q:+eq.q, u:eq.u};
  /* 2026.12.04-f: a drink keeps its type, caffeine (for this amount) and strength */
  if(f.dt) e.dt = f.dt;
  if(f.caf!=null && f.caf!=="" && isFinite(+f.caf)) e.caf = Math.round((+f.caf||0)*qty*10)/10;
  if(+f.abv>0) e.abv = +f.abv;
  /* 2026.12.02-ab: a food made of foods keeps what went into it, at this amount */
  if(Array.isArray(f.ing) && f.ing.length && typeof comboEntryIng==="function") e.ing = comboEntryIng(f, qty);
  return e;
}
/* Data check (2026.12.01-g): what's missing or doesn't add up on a food. Empty = clean. */
function foodIssues(f){
  if(!f || f.kind==="supp") return [];
  const out = [], g = +f.g>0 ? +f.g : 0, cal = +f.cal||0, p = +f.p||0, c = +f.c||0, fat = +f.f||0;
  if(!(g>0)) out.push(Array.isArray(f.ing) && f.ing.length ? "an ingredient needs grams per serving" : "needs grams per serving");
  if(!(cal>0) && p+c+fat>0) out.push("no calories"); /* 0 kcal with no macros is a real zero-calorie food (2026.12.01-q) */
  if(g>0 && p+c+fat > g*1.05) out.push("macros weigh more than the serving");
  if(g>0 && cal/g > 9.5) out.push("over 9 kcal per gram");
  const alc = typeof drinkAlc==="function" ? drinkAlc(Object.assign({}, f, {qty:1})) : null; /* 2026.12.04-f: alcohol is 7 kcal a gram, outside the macros */
  const exp = 4*p+4*c+9*fat + (alc ? alc.g*7 : 0);
  if(cal>0 && exp>0 && Math.abs(cal-exp) > Math.max(30, 0.25*Math.max(cal, exp))) out.push("calories don't match the macros");
  if((f.wt==="raw" || f.wt==="cooked") && !(+f.yld>0)) out.push("raw/cooked without a cooking yield");
  return out;
}
/* the amount a logged entry shows, from its own snapshot (never today's food settings) */
function entryAmount(e){
  if(!e) return "";
  if(e.s==="manual entry") return "manual entry";
  const q = (e.qty==null || isNaN(e.qty)) ? 1 : +e.qty;
  const f = {n:e.n, s:e.s || "1 serving", g:e.g, wt:e.wt, yld:e.yld, mlS:e.mlS};
  let out;
  if(e.eq && e.eq.u==="hh" && e.eq.q>0 && foodHH(f)) out = hhAmountTxt(f, +e.eq.q); /* "½ cup" (2026.12.01-m) */
  else if(e.eq && e.eq.q>0 && e.eq.u!=="serv"){
    const u = e.eq.u, v = +e.eq.q;
    out = (u==="g"||u==="gx"||u==="ml" ? String(Math.round(v)) : String(Math.round(v*100)/100))+" "+unitLabel(f, u);
  } else out = fmtAmount(f, q, {noLast:true});
  if(e.wt && !/\b(raw|cooked|dry|uncooked)\b/i.test(out) && !(e.eq && /x$/.test(e.eq.u))) out += " ("+e.wt+")";
  return out;
}
function fmtAmount(f, serv, opts){
  serv = +serv || 0;
  const trim = v => String(Math.round(v*100)/100);
  const frac = v => fracTxt(v); /* 2026.12.02-e: eighths too, so 1½ × ¼ cup reads "⅜ cup", not "0.38 cup" */
  const s = String((f && f.s) || "");
  /* opts.noLast: a logged entry shows its own amount, not the unit you last used for this food */
  const ls = !(opts && opts.noLast) && f && S.lastServ && S.lastServ[f.n];
  if(ls && ["g","oz","gx","ozx"].indexOf(ls.u)>=0 && foodGrams(f)>0 && (ls.u.length<3 || +f.yld>0)){
    const v = servToUnit(f, serv, ls.u);
    return (ls.u==="g"||ls.u==="gx" ? String(Math.round(v)) : frac(Math.round(v*4)/4))+" "+unitLabel(f, ls.u);
  }
  if(ls && (ls.u==="ml"||ls.u==="floz") && foodMl(f)>0){
    const v = servToUnit(f, serv, ls.u);
    return (ls.u==="ml" ? String(Math.round(v)) : frac(Math.round(v*4)/4))+" "+unitLabel(f, ls.u);
  }
  const p = parseServQty(s); /* fractions + mixed numbers: "1/2 cup", "1 1/2 cup" (2026.12.01) */
  const unitTxt = p ? p.rest.replace(/\(.*$/,"").replace(/,$/,"").trim() : "";
  if(!p || !(p.q>0) || !unitTxt) return frac(serv)+" × "+s;
  const amt = p.q*serv, words = unitTxt.split(/\s+/);
  if(amt>1) words[0] = plUnit(words[0], amt); /* 2026.12.10-c: "4 softgels", not "4 softgel" */
  return frac(amt)+" "+words.join(" ");
}
/* Food badges: 3 dots under the food title — Bulk (green), Lean (blue), Fiber (amber).
   Gray = doesn't qualify. Bulk = energy-dense food that helps hit the surplus
   (protein under 35% of calories). Lean = protein-forward (30%+ of cal from protein,
   fat under 35%). Fiber = 3g+ per serving (supports digestion on a bulk). */
/* 2026.12.06-p: tags that say what a food is, whatever your goal. "Bulk" was any food under 35% protein,
   so an apple, broccoli and coffee read "Bulk" on a cut, and broccoli was Bulk and Lean at once.
   - Calorie-dense: 2.5+ kcal a gram (nuts, pizza, bars); 300+ kcal a serving when grams are unknown
   - High protein: 30%+ of calories from protein, under 35% from fat, and 10 g+ a serving
   (the keys stay bulk / lean for older callers) */
function foodBadges(f){
  var none={bulk:false,lean:false,fiber:false};
  if(!f || !(f.cal>0)) return none;
  var pc=(f.p||0)*4, fc=(f.f||0)*9, cal=f.cal, g=foodGrams(f);
  var bulk = g>0 ? cal/g >= 2.5 : cal >= 300;
  var lean = pc/cal >= 0.30 && fc/cal <= 0.35 && (f.p||0) >= 10;
  var fib=0; (f.nutrs||[]).forEach(function(n){ if(/fiber/i.test(n.n||"")) fib += n.amt||0; });
  return {bulk:bulk, lean:lean, fiber:fib>=3};
}
/* 2026.12.06-o: small word tags, only the ones that apply. Three dots, lit or grey, needed the
   Food badges sheet to read, and a theme pass had turned all three colours grey. */
function foodBadgeHTML(f){
  var b = foodBadges(f), t = [];
  if(b.lean) t.push('<i class="fb b-lean">High protein</i>');
  if(b.bulk) t.push('<i class="fb b-bulk">Calorie-dense</i>');
  if(b.fiber) t.push('<i class="fb b-fiber">Fiber</i>');
  return t.length ? '<span class="fbadges">'+t.join("")+'</span>' : '';
}
/* ============ GOAL-FIT FOOD SCORES (2026.12.01-b) ============
   One place that says how well one serving of a food suits a goal. The Foods page
   sort (Bulk / Lean / Balanced), the add-sheet sort, meal ideas and the day plan all
   read it, so they agree with each other.
   - Bulk: you gain when you eat more calories than you burn, so the score is the
     calories a serving gives you, favoring foods that are easy to eat a lot of.
     Energy-dense foods (more kcal per gram) lead people to eat more (Rolls, energy
     density research); protein and fiber are the most filling per calorie (Holt 1995
     satiety index), so protein-heavy and high-fiber foods count a little less here.
   - Lean: the most protein per calorie with fat under ~35% of calories (fiber a plus),
     so a high protein target (1.6-2.2 g/kg, Morton 2018) fits inside a small surplus.
   - Balanced: how close the food's protein/carb/fat split is to your goal's split
     (25/45/30 until you set one, inside the IOM ranges). */
const GOAL_SORTS = {bulk:"Bulk", lean:"Lean", bal:"Balanced"};
function foodFiber(f){ let g = 0; (f && f.nutrs || []).forEach(x=>{ if(/fiber/i.test(x.n||"")) g += +x.amt||0; }); return g; }
function foodSplit(f){
  const pk = (+f.p||0)*4, ck = (+f.c||0)*4, fk = (+f.f||0)*9, sum = pk+ck+fk;
  return sum>0 ? {p:pk/sum, c:ck/sum, f:fk/sum} : null;
}
function foodKcalPerGram(f){
  const g = foodGrams(f);
  return g>0 && f.cal>0 ? f.cal/g : null;
}
/* your goal's macro split, as shares of calories */
function goalSplit(){
  const g = S.goals||{}, pk = (+g.protein||0)*4, ck = (+g.carbs||0)*4, fk = (+g.fat||0)*9, sum = pk+ck+fk;
  return sum>0 ? {p:pk/sum, c:ck/sum, f:fk/sum} : {p:0.25, c:0.45, f:0.30};
}
function goalFoodScore(f, mode){
  if(!f || f.kind==="supp" || !(+f.cal>0)) return -Infinity;
  const cal = +f.cal, sp = foodSplit(f) || {p:0, c:0, f:0}, fib = foodFiber(f);
  if(mode==="bulk"){
    const ed = foodKcalPerGram(f);
    return cal*(1 - 0.4*sp.p)*(1 - Math.min(0.3, 0.03*fib)) + (ed!=null ? 25*Math.min(ed, 9) : 0);
  }
  if(mode==="lean"){
    if(!(+f.p>0)) return -1000 - cal/100;
    return 100*f.p/cal - 20*Math.max(0, sp.f - 0.35) + 0.3*Math.min(fib, 5);
  }
  /* 2026.12.03-c: a sick day: easy foods and fluids first, some protein still counts, big portions don't */
  if(mode==="sick") return 100*sickEase(f) + Math.min(25, +f.p||0) - Math.max(0, cal-500)/10;
  const t = goalSplit();
  return -100*(Math.abs(sp.p-t.p) + Math.abs(sp.c-t.c) + Math.abs(sp.f-t.f));
}
/* the one-line reason shown under a food when the list is sorted for a goal */
function goalFoodReason(f, mode){
  if(!f || f.kind==="supp" || !(+f.cal>0)) return "";
  const sp = foodSplit(f) || {p:0, c:0, f:0}, pc = v => Math.round(v*100);
  if(mode==="bulk"){ const ed = foodKcalPerGram(f); return (ed!=null ? ed.toFixed(1)+" kcal/g · " : "")+pc(sp.c+sp.f)+"% carbs + fat"; }
  if(mode==="lean") return (100*(+f.p||0)/f.cal).toFixed(1)+" g protein per 100 kcal";
  if(mode==="sick"){ const e = sickEase(f); return e>=1.5 ? "Easy, and it counts toward water" : e>=1 ? "Easy on a sick day" : e<0 ? "Heavy for a sick day" : ""; }
  return "P "+pc(sp.p)+"% · C "+pc(sp.c)+"% · F "+pc(sp.f)+"%";
}
function sortByGoal(list, mode){ return list.slice().sort((a,b)=>{ const x = goalFoodScore(b, mode), y = goalFoodScore(a, mode); return x===y ? 0 : (x>y ? 1 : -1); }); }
/* what the profile goal is aiming for: "bulk", "lean" (lean bulk) or "maintain" */
function goalPhase(){
  const g = S.goals||{};
  const s = typeof effSurplus==="function" ? effSurplus() : (+g.surplus||0);
  if(s<0 || g.mode==="cut") return "cut"; /* 2026.12.04-c: a deficit is a cut, whatever else the mode says */
  if(g.mode==="bulk" || g.mode==="lean" || g.mode==="maintain") return g.mode;
  return s>=350 ? "bulk" : s>0 ? "lean" : "maintain";
}
/* a cut sorts foods by protein per calorie (what holds muscle in a deficit) and rings them by
   how filling they are per calorie, the Maintain ring (Holt 1995) */
const PHASE_LABEL = {bulk:"Bulk", lean:"Lean bulk", maintain:"Maintain", cut:"Cut"};
const PHASE_SORT = {bulk:"bulk", lean:"lean", maintain:"bal", cut:"lean"};
/* ============ PLAN FIT RING (2026.12.02-a) ============
   A thin colored ring around a food's photo says how well it fits the plan you're on
   (goalPhase): green = a good fit, amber = fine in its place, red = little help.
   Fixed thresholds, not a rank among your foods, so a food's color doesn't change
   when you save another one. Same ideas as the goal sorts above:
   - Bulk: calories you can actually get in. ≥250 kcal a serving or ≥2.5 kcal/g is a
     good fit; ≥120 kcal or ≥1.2 kcal/g is fine; less is little help for a surplus.
   - Lean bulk: protein per calorie with fat in check. ≥7 g protein per 100 kcal (fat
     ≤40% of calories) is good; ≥3.5 g, or ≥3 g fiber, is fine.
   - Maintain: filling per calorie (Holt 1995: protein and fiber fill you up most).
     ≥6 g protein or ≥2.5 g fiber per 100 kcal is good; ≥3 g or ≥1 g is fine.
   Supplements and zero-calorie items get no ring. */
const PLAN_FIT_LABEL = {good:"Good fit", ok:"Fine in its place", low:"Little help"};
function planFit(f, phase){
  if(!f || f.kind==="supp" || !(+f.cal>0)) return null;
  phase = phase || goalPhase();
  const cal = +f.cal, sp = foodSplit(f) || {p:0, c:0, f:0};
  const p100 = 100*(+f.p||0)/cal, fib = foodFiber(f), fib100 = 100*fib/cal;
  let k, why;
  if(phase==="bulk"){
    const ed = foodKcalPerGram(f);
    k = (cal>=250 || (ed!=null && ed>=2.5)) ? "good" : (cal>=120 || (ed!=null && ed>=1.2)) ? "ok" : "low";
    why = Math.round(cal)+" kcal a serving"+(ed!=null ? ", "+ed.toFixed(1)+" kcal/g" : "");
  } else if(phase==="lean"){
    k = (p100>=7 && sp.f<=0.40) ? "good" : (p100>=3.5 || fib>=3) ? "ok" : "low";
    why = p100.toFixed(1)+" g protein per 100 kcal"+(sp.f>0.40 ? ", "+Math.round(sp.f*100)+"% fat" : "");
  } else {
    k = (p100>=6 || fib100>=2.5) ? "good" : (p100>=3 || fib100>=1) ? "ok" : "low";
    why = p100.toFixed(1)+" g protein, "+fib100.toFixed(1)+" g fiber per 100 kcal";
  }
  return {k, why, label: PLAN_FIT_LABEL[k]+" for "+PHASE_LABEL[phase]};
}
/* class + tooltip to put on a thumbnail; "" when there's nothing to say */
function planFitAttr(f){
  const r = planFit(f);
  return r ? ` data-fit="${r.k}" title="${esc(r.label+" · "+r.why)}"` : "";
}
function planFitLegendHTML(){
  return `<div class="fitlegend"><span class="fitdot" data-fit="good"></span>Good fit<span class="fitdot" data-fit="ok"></span>Fine<span class="fitdot" data-fit="low"></span>Little help<span class="fitfor">for ${esc(PHASE_LABEL[goalPhase()])}</span></div>`;
}
/* ============ FOOD COST (2026.09.22-o) ============
   Foods can carry a store price: pr = whole-package price in $, ps = servings
   per package. Cost per serving = pr/ps, so a $1 jar with 4 servings = $0.25
   each. Logged entries look the food up by name, so prices apply retroactively. */
function foodUnitCost(f){ return (f && f.pr>0 && f.ps>0) ? f.pr/f.ps : 0; }
function entryCost(e){ if(e && typeof e.uc==="number") return e.uc*(e.qty||1); /* snapshot price (2026.12.01-g) */ const f = findFood(e.n); return f ? foodUnitCost(f)*(e.qty||1) : 0; }
function mealCost(items){ return (items||[]).reduce((a,e)=>a+entryCost(e),0); }
function dayCost(d){ return MEALS.reduce((a,m)=>a+mealCost((d.meals||{})[m]||[]),0); }
function fmtCost(v){ return "$"+v.toFixed(2); }
function isFav(name){ return S.favorites.includes(name); }
function isCustom(name){ return S.customFoods.some(f=>f.n===name); }
function toggleFav(name){ const i=S.favorites.indexOf(name); if(i>=0) S.favorites.splice(i,1); else S.favorites.push(name); save(); }
function totals(k){
  const d = S.days[k] || emptyDay();
  const t = {cal:0,p:0,c:0,f:0};
  MEALS.forEach(m => (d.meals[m]||[]).forEach(e=>{ if(!e) return; t.cal+=+e.cal||0; t.p+=+e.p||0; t.c+=+e.c||0; t.f+=+e.f||0; })); /* 2026.10.09-h: NaN guard — one bad entry must not poison a whole day */
  return t;
}
const mealCals = k => { const d = S.days[k] || emptyDay(); const o={}; MEALS.forEach(m=>o[m]=(d.meals[m]||[]).reduce((a,e)=>a+(+e.cal||0),0)); return o; }; /* 2026.10.21-e (audit): same NaN guard totals() has */
const r1 = n => Math.round(n*10)/10;
/* 2026.12.10-a: signed numbers in one place. The sign follows the number as shown, so a value that
   rounds to nothing reads "+0.0" and never "−0.0" (a −0.02 lb day showed a red "−0.0"), and a
   negative always gets the real minus sign, never a hyphen. sgnFix(v, 2) keeps 2 decimals. */
function sgnFix(v, d){ const s = Math.abs(+v||0).toFixed(d==null ? 1 : d); return (v<0 && +s>0 ? "−" : "+")+s; }
function sgnInt(v){ const n = Math.round(Math.abs(+v||0)); return (v<0 && n>0 ? "−" : "+")+n.toLocaleString(); }
const tgtTxt = v => v>0 ? r1(v) : "–"; /* 2026.11.25-c: an unset target reads "–", never a fake 0 */
const barW = (v,goal) => (goal>0 ? Math.min(v/goal*100,100) : 0)+"%"; /* never NaN when a goal is 0 */
function esc(s){ return String(s).replace(/[&<>"]/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c])); }
const $ = id => document.getElementById(id);

/* ============ WEEK STRIP ============ */
/* 2026.12.05-c: a ring around each day's number. It fills with what you ate against that day's goal
   (the goal the day was logged under) and takes the dial's verdict colour: green on track, yellow
   close or a little over, red well off. Today stays white until it's on track. A day with nothing
   logged has the empty track; a day still to come has a dotted one. */
/* 2026.12.06-j: a day's verdict colour, shared by the week strip's rings and the Energy dial on
   Progress. A finished day inside the shared on-goal band (goalBand) is green, the same day the week
   squares and Consistency count; otherwise the dial's zone colour. null: nothing to judge yet. */
function dayVerdict(ks){
  if(ks > todayStr()) return {fut:true};
  const d = (S.days||{})[ks], eat = d && d.meals ? totals(ks).cal : 0;
  if(!(eat>0)) return {eat:0};
  const st = statusInfo(ks), goal = st.tCal>0 ? st.tCal : dayGoal(ks);
  if(!(goal>0)) return {eat, goal:0};
  const done = dayDone(ks), cls = st.cls, on = calOnGoal(ks, eat);
  let col;
  if(cls==="ontrack") col = CLR.good;
  else if(cls==="surplus" || cls==="cutover") col = CLR.mid;
  else if(cls==="over") col = CLR.deep; /* 2026.12.06-q: well over is dark green everywhere (it was yellow, like "past maintenance") */
  else if(cls==="deficit") col = mixHex(CLR.bad, CLR.mid, Math.max(0, Math.min(1, (eat/(st.mCal||goal) - .6)/.35))); /* nearer maintenance, nearer yellow */
  else if(cls==="cutlow" || cls==="cutpast") col = CLR.bad;
  else col = "#fff";
  if(done && on) col = CLR.good;
  if(!done && cls!=="ontrack" && cls!=="cutpast" && cls!=="cutover" && cls!=="over") col = "#fff"; /* today: still eating, no verdict yet */
  return {eat, goal, frac: Math.max(0, Math.min(1, eat/goal)), done, on, col, st};
}
function dayRing(ks){
  const R = 15.5, C = 2*Math.PI*R;
  const wrap = inner => '<svg class="wring" viewBox="0 0 36 36" aria-hidden="true">'+inner+'</svg>';
  const v = dayVerdict(ks);
  if(v.fut) return {svg: wrap('<circle class="wr-fut" cx="18" cy="18" r="'+R+'"/>'), label:""};
  const track = '<circle class="wr-trk" cx="18" cy="18" r="'+R+'"/>';
  if(!(v.eat>0)) return {svg: wrap(track), label: ks===todayStr() ? "" : "nothing logged"};
  if(!(v.goal>0)) return {svg: wrap(track), label:""};
  const fill = '<circle class="wr-fill" cx="18" cy="18" r="'+R+'" stroke="'+v.col+'" stroke-dasharray="'+(v.frac*C).toFixed(2)+' '+C.toFixed(2)+'"/>';
  return {svg: wrap(track+fill), label: Math.round(v.frac*100)+"% of goal"+(v.done ? ", "+(v.on ? "on goal" : v.st.title.toLowerCase()) : "")};
}
let weekOff = 0; /* which week the strip shows: 0 = current, -1 = last week, ... */
function renderWeek(){
  const strip = $("weekStrip"); if(!strip) return;
  strip.innerHTML = "";
  const today = new Date(); today.setHours(12,0,0,0);
  /* 2026.12.01-g: Monday–Sunday, the same calendar week as Progress, the heatmap and the day charts
     (this strip used to start on Sunday, so its week and Progress's week disagreed) */
  const mon = new Date(today); mon.setDate(today.getDate()-((today.getDay()+6)%7)+weekOff*7);
  const names = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
  for(let i=0;i<7;i++){
    const d = new Date(mon); d.setDate(mon.getDate()+i);
    const ks = dstr(d);
    const b = document.createElement("button");
    b.className = "wday"+(ks===viewDate()?" sel":"")+(ks===todayStr()?" istoday":"");
    b.disabled = ks > todayStr();
    /* 2026.12.05-c: no dot under the date any more: the ring says whether the day has data */
    /* 2026.10.08-f: locked days get the X overlay on the date number */
    const locked = isLocked(ks);
    const rg = dayRing(ks);
    b.innerHTML = '<span class="wd">'+names[i]+'</span><span class="wn">'+rg.svg+d.getDate()+(locked?'<span class="lk-x" aria-hidden="true"></span>':'')+'</span>';
    b.setAttribute("aria-label", new Date(ks+"T12:00:00").toLocaleDateString(undefined,{weekday:"long", month:"long", day:"numeric"})+(rg.label ? ", "+rg.label : ""));
    b.onclick = ()=>lockTap(b, ks, ()=>{
      const t2 = new Date(); t2.setHours(12,0,0,0);
      const dd2 = new Date(ks+"T12:00:00"); dd2.setHours(12,0,0,0);
      dayOffset = Math.round((dd2-t2)/864e5); renderDiary();
    });
    strip.appendChild(b);
  }
  const tpRow = $("todayPill").closest(".ptodayrow"); if(tpRow) tpRow.style.display = viewDate()===todayStr() ? "none" : "flex";
  $("wkNext").disabled = weekOff >= 0;
}
$("wkPrev").onclick = ()=>{ weekOff--; renderDiary(); };
$("wkNext").onclick = ()=>{ if(weekOff<0){ weekOff++; renderDiary(); } };

/* ============ LOCK DAY (2026.10.08-f/g) ============
   Single tap = view the day (existing behavior). Double-tap = toggle lock
   directly, no sheet. A 300ms timer disambiguates: the second tap inside the
   window cancels the pending single-tap navigation and toggles instead. */
function lockTap(b, ks, onSingle){
  const now = Date.now();
  if(now - (b._lkT||0) < 300){
    clearTimeout(b._lkTO); b._lkT = 0;
    setLocked(ks, !isLocked(ks)); haptic(); renderAll();
  }else{
    b._lkT = now;
    b._lkTO = setTimeout(()=>{ b._lkT = 0; onSingle(); }, 300);
  }
}

/* ============ STATUS / ZONES ============ */
function statusInfo(day){
  const k = day || viewDate(), t = totals(k), g = S.goals; /* 2026.12.05-c: any day, for the week strip rings */
  /* 2026.12.02-ad: on a training day the zone is measured against today's burn (maintenance + the workout extra) */
  const dg = dayDial(k), xw = dg.xw; /* 2026.12.02-ae: the goals this day was logged under */
  const mCal = dg.m+xw, tCal = dg.t, eCal = t.cal, mWord = xw ? "today's burn" : "maintenance";
  const defc = Math.round(mCal-eCal), dpct = mCal>0?Math.round(defc/mCal*100):0;
  const pAte = Math.round(t.p||0), pGoal = dayMacGoals(k).p||0, lowP = pGoal>0 && pAte < pGoal*0.8;
  let cls,title,det,grad;
  if(mCal<=0){ /* blank slate: no maintenance yet — never claim "on track" on an empty diary */
    cls="unset"; title="Set your goals"; grad="linear-gradient(90deg,#9a9aa6,#c8c8d0)";
    det = "Add your profile in Goals to get a maintenance target — then this bar tracks your zone.";
  }else if(dg.def>0){
    /* 2026.12.04-c: a cut. Under the goal is the plan (green); over the goal but under maintenance
       still loses, just slower (yellow); past maintenance is a gaining day (red). A finished day far
       under the goal is flagged too: a deficit that deep costs muscle and energy. */
    const maintX = dg.maint + xw, mW = xw ? "today's burn" : "maintenance";
    if(eCal <= tCal && dayEnded(k) && eCal>0 && eCal < tCal*0.75){
      cls="cutlow"; title="Well under target"; grad="linear-gradient(90deg,"+CLR.bad+","+mixHex(CLR.bad, CLR.mid, .45)+")"; /* 2026.12.06-q: red, like its week ring */
      det = Math.round(tCal-eCal).toLocaleString()+" cal under your "+Math.round(tCal).toLocaleString()+" target — a deficit this deep costs muscle and energy. Eat closer to your target";
    }else if(eCal <= cutOnHi(k, tCal, maintX)){
      /* 2026.12.06-q: on track up to the shared band's top (110% of the target, never past maintenance),
         the same days the week squares count. 100–110% read "Over target" here and green there. */
      cls="ontrack"; title="On track"; grad="linear-gradient(90deg,"+mixHex(CLR.mid, CLR.good, .55)+","+CLR.good+")";
      det = (eCal <= tCal ? Math.round(tCal-eCal).toLocaleString()+" cal left in today's target" : Math.round(eCal-tCal).toLocaleString()+" cal past your target, still inside the 110% that counts as on goal")
        +" · "+Math.round(maintX-eCal).toLocaleString()+" under "+mW+" — losing zone";
    }else if(eCal <= maintX){
      cls="cutover"; title="Over today's target"; grad="linear-gradient(90deg,"+mixHex(CLR.bad, CLR.mid, .6)+","+CLR.mid+")";
      det = Math.round(eCal-tCal).toLocaleString()+" cal over your target, still "+Math.round(maintX-eCal).toLocaleString()+" under "+mW+" — still losing, just slower";
    }else{
      cls="cutpast"; title="Past maintenance"; grad="linear-gradient(90deg,"+CLR.bad+","+mixHex(CLR.bad, CLR.mid, .45)+")";
      det = "+"+Math.round(eCal-maintX).toLocaleString()+" cal over "+mW+" — a gaining day";
    }
    if(lowP) det += ". Protein "+pAte+"g of "+pGoal+"g — protein is what keeps a cut from costing muscle";
    return {cls,title,det,grad,eCal,mCal:maintX,tCal,xw,cut:true};
  }else{
    /* 2026.12.06-q: gain and maintain zones follow the shared on-goal band (goalBand), so the dial,
       the week squares and Consistency name the same day the same way. At 95% of a gain target the
       dial said "Past maintenance" in yellow while the week counted the day on goal in green, and on
       maintain 95% read "Calorie deficit" in red.
       - Calorie deficit: under maintenance (maintain: under 90% of it), red
       - Past maintenance: over maintenance, short of the on-goal zone (gain only), yellow
       - On track: inside the band, green
       - Well over target: past the band's top (115% gain, 110% maintain), dark green */
    const b = goalBand(k) || {lo:tCal, hi:Infinity}, gain = dg.sur>0;
    if(eCal < b.lo && eCal < mCal){
      cls="deficit"; title="Calorie deficit"; grad="linear-gradient(90deg,"+CLR.bad+","+mixHex(CLR.bad, CLR.mid, .45)+")"; /* 2026.12.02-s: red, blending toward yellow */
      const tier = !gain ? "under 90% of it counts as off goal" : defc>=500 ? "deep enough to stall muscle gain" : defc>=250 ? "big enough to slow gains if it keeps up" : "small gap — closable with a snack";
      det = defc.toLocaleString()+" cal under "+mWord+" ("+dpct+"%) — "+tier;
      if(lowP) det += ". Protein only "+pAte+"g of "+pGoal+"g — low protein makes a deficit cost more muscle";
    }else if(eCal < b.lo){
      cls="surplus"; title="Past maintenance"; grad="linear-gradient(90deg,"+mixHex(CLR.bad, CLR.mid, .6)+","+CLR.mid+")"; /* medium: orange into yellow */
      det = Math.round(b.lo-eCal).toLocaleString()+" cal to your on-goal zone · "+Math.round(tCal-eCal).toLocaleString()+" to your full target";
      if(lowP) det += " · protein "+pAte+"g of "+pGoal+"g";
    }else if(eCal > b.hi){
      cls="over"; title="Well over target"; grad="linear-gradient(90deg,"+CLR.good+","+CLR.deep+")"; /* green into dark green: past the goal, not a warning */
      det = "+"+Math.round(eCal-tCal).toLocaleString()+" cal past your "+Math.round(tCal).toLocaleString()+" target ("+Math.round(eCal/tCal*100)+"%) — "+(gain ? "goal covered; more won't build muscle any faster" : "a gaining day");
    }else{
      cls="ontrack"; title="On track"; grad="linear-gradient(90deg,"+mixHex(CLR.mid, CLR.good, .55)+","+CLR.good+")"; /* good: yellow-green into green */
      det = eCal < tCal ? Math.round(tCal-eCal).toLocaleString()+" cal to your daily target — already inside your on-goal zone"
        : gain ? "+"+Math.round(eCal-mCal).toLocaleString()+" over "+mWord+" — gaining zone" : "Within 10% of "+mWord+" — holding steady";
    }
  }
  return {cls,title,det,grad,eCal,mCal,tCal,xw};
}
function renderZoneSheet(){
  /* 2026.12.06-q: the sheet lists the dial's own zones: the same names, the same colours and the same
     ranges (the shared on-goal band), with the zone you're in now marked. It said "Building" where the
     dial said "Past maintenance", and "Well over" was yellow like a zone still short of the target. */
  const k = viewDate(), dg = dayDial(k), xw = dg.xw, m = dg.m + xw, tc = dg.t, b = goalBand(k), st = statusInfo();
  const n = v => Math.round(v).toLocaleString();
  const zrow = (cls, color, icon, name, range, html) => {
    const cur = st.cls===cls;
    return `<div class="zonerow${cur ? " cur" : ""}"><span class="zdot" style="background:${color}">${icon}</span><div><b>${name} <span class="zrange">${range}</span>${cur ? ' <span class="znow">You\'re here</span>' : ""}</b><p>${html}</p></div></div>`;
  };
  const now = `<div class="zonenow nosign" style="--zg:${st.grad}"><b>${st.title}</b><p>${st.det}</p></div>`;
  const wk = "Counts as off goal in the week squares and Consistency.";
  if(!b || st.cls==="unset"){ $("zoneBody").innerHTML = now; return; }
  if(st.cut){ /* 2026.12.04-c: a cut's zones */
    const mx = dg.maint + xw, onHi = cutOnHi(k, tc, mx);
    $("zoneBody").innerHTML = now +
      zrow("cutlow", CLR.bad, ICONS.warn, "Well under target", "under "+n(b.lo)+" cal",
        "More than 25% under your target, once the day is done. A deficit that deep costs muscle and energy. "+wk) +
      zrow("ontrack", CLR.good, ICONS.check, "On track", (dayEnded(k) ? n(b.lo)+" – " : "up to ")+n(onHi)+" cal", /* while you're still eating, low is just "not done yet" */
        "Around today's target ("+n(tc)+"): the deficit your loss rate plans. Hit your protein too; it's what keeps the weight you lose from being muscle.") +
      (onHi < mx ? zrow("cutover", CLR.mid, ICONS.up, "Over today's target", n(onHi)+" – "+n(mx)+" cal",
        "Past your target but still under maintenance, so you're still losing, just slower than planned.") : "") +
      zrow("cutpast", CLR.bad, ICONS.warn, "Past maintenance", "over "+n(mx)+" cal",
        "More than you burn: a gaining day. One won't undo a week; the weekly average is what moves the scale.") +
      `<div class="zonefoot">Zones come from your goals: ${n(dg.maint)} maintenance${xw ? " + "+n(xw)+" workout (Apple Health)" : ""} − ${n(dg.def)} deficit = ${n(tc)} target. Green is the same 75–110% of the target the week squares count as on goal.<br><br>General nutrition research, not medical advice.</div>`;
    return;
  }
  const gain = dg.sur>0;
  $("zoneBody").innerHTML = now +
    zrow("deficit", CLR.bad, ICONS.warn, "Calorie deficit", "under "+n(Math.min(m, b.lo))+" cal",
      gain ? "Below maintenance, so nothing is gained. Research: a sustained deficit around 500 cal/day can prevent lean mass gains, and undereating brings fatigue, worse sleep and stalled lifts."
           : "More than 10% under maintenance: a losing day. "+wk) +
    (gain && b.lo > m ? zrow("surplus", CLR.mid, ICONS.up, "Past maintenance", n(m)+" – "+n(b.lo)+" cal",
      "Over maintenance, so you're in surplus, but short of the zone your gain rate plans. A snack closes the gap.") : "") +
    zrow("ontrack", CLR.good, ICONS.check, "On track", n(b.lo)+" – "+n(b.hi)+" cal",
      gain ? "Around today's target ("+n(tc)+"): maintenance covered plus your surplus, for growth." : "Within 10% of maintenance: holding steady.") +
    zrow("over", CLR.deep, ICONS.up, "Well over target", "over "+n(b.hi)+" cal",
      (gain ? "More than 15% past your target: your goal is covered and then some. Past this point the extra doesn't build muscle any faster. " : "More than 10% over maintenance. ")+wk) +
    `<div class="zonefoot">Zones come from your goals: ${n(m-xw)} maintenance${xw ? " + "+n(xw)+" workout (Apple Health)" : ""}${gain ? " + "+n(dg.sur)+" surplus" : ""} = ${n(tc)} target. Green is the same range the week squares count as on goal. The bar fills with the color of your current zone${gain ? "; the tick marks maintenance" : ""}.<br><br>General nutrition research, not medical advice.</div>`;
}

/* ============ WATER TARGET (research-based, auto) ============ */
function dayHasXW(ds){
  const d = S.days[ds||viewDate()]; if(!d) return false;
  return MEALS.some(m => ((d.meals||{})[m]||[]).some(e=>e.xw));
}
/* ================= ANALYTICS ENGINE — HYDRATION =================
   Research sources (2026 refresh): IOM 2004 — adequate intake ~1.0 mL/kcal total
   water (3.7 L men / 2.7 L women), ~80% from fluids; EFSA 2010 — 2.5 L / 2.0 L.
   No newer AI supersedes these. The "8 glasses" rule has no scientific origin.
   Creatine: ISSN Kreider 2017 — does NOT cause dehydration; no extra water needed
   (the old "+2 glasses on creatine" bump is retired). */
/* ============ HYDRATION FROM WHAT YOU ATE AND TOOK (2026.12.02-h) ============
   Two halves, both read from the day's log:
   1. What counts toward your water. Bottles, plus drinks you log as food: milk, coffee,
      tea, juice, shakes, soup, sports drinks. Coffee counts like water at normal intakes
      (Killer et al. 2014, 4 cups a day; Maughan & Griffin 2003). Alcohol doesn't count.
   2. What raises your target above the base (maintenance × activity, IOM):
      - Fiber supplements: psyllium labels must say to take each dose with at least 8 oz
        (a full glass) of water (FDA, 21 CFR 201.319). Also any supplement you flagged
        "needs extra water".
      - Alcohol: about 10 mL of extra urine per gram (Eggleton 1942); a US standard drink is
        14 g, so ≈140 mL (≈5 oz) per drink.
      - A high-protein, high-salt day: protein's nitrogen leaves as urea (≈5.7 mOsm per g of
        protein) and sodium leaves with chloride, and the kidneys need water to carry them.
        Only the part above a typical diet counts (100 g protein, 3,400 mg sodium: the
        intakes the IOM target was built on), at a comfortable 800 mOsm per litre of urine,
        capped at 32 oz.
      Creatine needs no extra water (ISSN, Kreider 2017); vitamins and minerals don't change
      how much you need. Powders you mix into water get a one-tap "+ the water you mixed it
      in", so that water counts without logging it twice. */
const HY_TYPICAL_P = 100, HY_TYPICAL_NA = 3400, HY_URINE_OSM = 800, HY_SOLUTE_CAP = 946; /* mL ≈ 32 oz */
const HY_ALC_ML = 140, HY_GLASS_ML = 237, HY_ML_OZ = 29.5735; /* US fl oz (NIST) */
const HY_ALC_RE = /\b(beer|wine|ipa|lager|ale|stout|porter|pilsner|cider|vodka|whiskey|whisky|rum|tequila|mezcal|gin|bourbon|scotch|brandy|cognac|cocktail|margarita|mimosa|sangria|seltzer hard|hard seltzer|white claw|truly|high noon|sake|soju|liqueur|champagne|prosecco|martini|mojito|long island|old fashioned|manhattan|negroni|daiquiri|cosmopolitan|pi[nñ]a colada|mai tai|paloma|spritz|moscow mule|bloody mary|hard lemonade|twisted tea|mike's hard)\b/i; /* 2026.12.04-f: cocktails by name too */
const HY_DRINK_RE = /\b(water|milk|coffee|latte|espresso|americano|cappuccino|macchiato|cold brew|tea|matcha|juice|lemonade|smoothie|shake|soup|broth|gatorade|powerade|bodyarmor|electrolyte drink|sports drink|soda|cola|pop|sprite|seltzer|sparkling|kombucha|energy drink|red bull|monster|celsius|drink)\b/i;
const HY_NOT_DRINK_RE = /\b(oil|honey|syrup|sauce|dressing|ketchup|salsa|vinegar|gravy|dip|marinara|creamer|cream cheese|butter|powder|mix)\b/i;
const HY_FIZZ_RE = /\b(soda|cola|pop|sprite|seltzer|sparkling|club soda|tonic|kombucha|energy drink|red bull|monster|celsius|beer|coke|pepsi)\b/i;
/* powders people mix into water, and how much a label usually asks for */
const HY_MIX = [
  {re:/electrolyte|lmnt|liquid i\.?v|hydration (mix|powder|multiplier)|drip drop|nuun/i, oz:16, what:"electrolytes"},
  {re:/pre.?workout|preworkout/i, oz:10, what:"pre-workout"},
  {re:/whey|casein|isolate|protein powder|mass gainer|\bgainer\b|plant protein|orgain|gold standard/i, oz:8, what:"protein powder"},
  {re:/creatine/i, oz:8, what:"creatine"},
  {re:/psyllium|metamucil|fiber powder|fibre powder|inulin|benefiber/i, oz:8, what:"fiber"},
  {re:/collagen/i, oz:8, what:"collagen"},
  {re:/xtend|bcaa|eaa|amino/i, oz:12, what:"aminos"}
];
/* 2026.12.04-f: a drink you saved as alcohol (or with an ABV) is alcohol; otherwise the name decides,
   except foods cooked with it (beer-battered fish, vodka sauce, rum cake) and alcohol-free drinks
   (ginger ale, root beer, non-alcoholic beer), which the old name check counted as drinks */
const HY_ALC_NOT_RE = /non.?alcoholic|alcohol.?free|\bn\/a\b|\b0\.0\b|mocktail|zero.?proof|ginger ale|ginger beer|root beer|butterbeer|\b(cake|sauce|vinegar|batter(ed)?|glaze|marinade|braised|chicken|beef|pork|fish|salmon|shrimp|steak|ribs|wings|cheese|bread|pasta|stew|raisins?|truffles?|brats?|sausages?|mussels|risotto|ice cream|chocolates?|oats|oatmeal|chowder|pizza|donuts?|doughnuts?|mix)\b/i;
function hyIsAlc(e){
  if(!e || e.kind==="supp") return false;
  if(+e.abv>0 || e.dt==="alcohol") return true;
  if(e.dt) return false; /* you said what it is */
  const n = String(e.n||"");
  if(/apple cider/i.test(n) && !/hard/i.test(n)) return false;
  return HY_ALC_RE.test(n) && !HY_ALC_NOT_RE.test(n);
}
/* mL of drinking fluid in one diary entry, or 0 */
function hyEntryMl(e){
  const n = String(e.n||"");
  if(!n || hyIsAlc(e) || e.kind==="supp") return 0;
  const ml = (+e.mlS>0 ? +e.mlS : (typeof massVolume==="function" ? massVolume(e.s)||0 : 0)) * (+e.qty||0);
  if(!(ml>=60)) return 0; /* a splash of creamer or a spoon of dressing isn't a drink */
  const dens = typeof liquidDensity==="function" ? liquidDensity(n) : null;
  if(dens && /Oil|Honey|Syrup/.test(dens.label)) return 0;
  if(e.kind==="drink" || (e.dt && e.dt!=="alcohol")) return ml; /* 2026.12.04-f: a drink you saved counts by its volume */
  if(HY_NOT_DRINK_RE.test(n) && !/protein shake|smoothie/i.test(n)) return 0;
  return (dens || HY_DRINK_RE.test(n)) ? ml : 0;
}
function hyFiberSupp(e){
  if(e.xw) return true;
  return (e.kind==="supp" || /psyllium|metamucil|benefiber|fiber supplement/i.test(e.n||"")) && /psyllium|metamucil|fiber|fibre|inulin|benefiber/i.test(e.n||"");
}
function hyMixRule(e){
  if(!(e.kind==="supp" || /powder|scoop/i.test((e.n||"")+" "+(e.s||"")))) return null;
  return HY_MIX.find(r=>r.re.test(e.n||"")) || null;
}
/* Everything the day's log says about fluids. */
function hyDay(ds){
  const d = (S.days||{})[ds] || {}, out = {drinks:[], drinkOz:0, fiberN:0, fiberNames:[], mixes:[], p:0, na:0, alcStd:0, fizz:[], foodLogged:false};
  MEALS.forEach(m=>((d.meals||{})[m]||[]).forEach(e=>{
    if(m!=="supplements" && (+e.cal||0)>0) out.foodLogged = true;
    out.p += +e.p||0;
    (e.nutrs||[]).forEach(x=>{ if(canonNutr(x.n)==="Sodium"){ const u = String(x.u||"").toLowerCase(); out.na += u==="g" ? nAmt(x)*1000 : u==="mcg" ? nAmt(x)/1000 : nAmt(x); } });
    const ml = hyEntryMl(e);
    if(ml>0){ const oz = ml/HY_ML_OZ; out.drinks.push({n:e.n, oz, id:e.id}); out.drinkOz += oz; }
    if(HY_FIZZ_RE.test(e.n||"")) out.fizz.push(e.n);
    if(hyFiberSupp(e)){ const q = Math.max(1, Math.round(+e.qty||1)); out.fiberN += q; out.fiberNames.push(e.n); }
    const mix = hyMixRule(e);
    if(mix) out.mixes.push({id:e.id, n:e.n, oz:Math.min(32, mix.oz*Math.max(1, Math.round(+e.qty||1))), what:mix.what, done:!!((d.mixed||{})[e.id])}); /* 2 scoops, 2 glasses */
  }));
  out.alcStd = alcData(d).std; /* 2026.12.04-f: logged drinks by their real strength (js/drinks.js), plus any old tally */
  out.drinkOz = Math.round(out.drinkOz*10)/10;
  return out;
}
/* Fluids you've had: bottles + drinks from your food log, in fl oz. */
function fluidOz(ds){
  const d = (S.days||{})[ds] || {};
  return Math.round(((+d.waterOz||0) + hyDay(ds).drinkOz)*10)/10;
}
function waterCalc(ds){
  ds = ds || viewDate();
  const g = S.goals;
  /* Water is always Auto (2026.10.21-d, Jay) — no manual target anymore. */
  const tdee = dayMaint(ds), prof = dayProfile(ds); /* 2026.12.02-ab: a past day keeps the burn it was logged under */
  if(!(tdee>0)) return {target:0, manual:false, tdee:0, perKcal:0, xw:dayHasXW(ds), tier:"—", unset:true, adds:[], baseMl:0}; /* blank slate: no phantom fallback */
  const pal = actPAL(prof);
  const perKcal = pal>=1.7 ? 1.2 : 1.0; /* IOM 1.0-1.5 mL/kcal; 1.2 cap for active tiers */
  const baseMl = tdee*perKcal*0.8; /* ~80% of water from fluids, the rest from food */
  const hy = hyDay(ds), adds = [];
  if(hy.fiberN>0) adds.push({k:"fiber", ml:hy.fiberN*HY_GLASS_ML, label:hy.fiberNames[0]+(hy.fiberN>1 ? " ×"+hy.fiberN : ""),
    why:"each dose needs a full glass of water (8 oz) or it can swell in your throat or gut (FDA label rule)"});
  if(hy.alcStd>0) adds.push({k:"alc", ml:hy.alcStd*HY_ALC_ML, label:(Math.round(hy.alcStd*10)/10)+" drink"+(hy.alcStd===1 ? "" : "s"),
    why:"alcohol makes you pee out about 5 oz extra per drink (Eggleton 1942)"});
  if(hy.foodLogged){
    const pX = Math.max(0, hy.p-HY_TYPICAL_P), naX = Math.max(0, hy.na-HY_TYPICAL_NA);
    const mosm = pX*5.7 + naX/23*2;
    const ml = Math.min(HY_SOLUTE_CAP, mosm/HY_URINE_OSM*1000);
    if(ml>=60) adds.push({k:"solute", ml, label:[pX>0 ? Math.round(hy.p)+" g protein" : "", naX>0 ? Math.round(hy.na).toLocaleString()+" mg sodium" : ""].filter(Boolean).join(" + "),
      why:"your kidneys need water to clear the extra urea and salt"+(ml>=HY_SOLUTE_CAP-1 ? " (capped at 32 oz)" : "")});
  }
  /* 2026.12.03-c: a sick day (you picked Sick on Energy today). Fluid guides raise needs about
     10–12% for each °C of fever; one degree's worth is added, since Fuel doesn't know your temperature. */
  if(daySick(ds)) adds.push({k:"sick", ml:baseMl*0.12, label:"Sick day",
    why:"a fever raises fluid needs about 10–12% for each °C, so one degree’s worth is added. Broth, tea, juice and sports drinks all count"});
  /* 2026.12.04-f: training. Sweat runs 0.5–2 L an hour (ACSM 2007); Fuel adds a conservative 0.5 L an
     hour scaled to your size, at most 1.5 L, since your activity level already covers some of it */
  const wo = typeof drinkWorkoutMl==="function" ? drinkWorkoutMl(ds) : null;
  if(wo && wo.ml>=60) adds.push({k:"workout", ml:wo.ml, label:wo.mins+" min training",
    why:"you sweat out about 0.5–2 L an hour of exercise, so half a litre an hour (scaled to your size) is added"+(wo.ml>=1499 ? " (capped at 1.5 L)" : "")});
  const addMl = adds.reduce((a,x)=>a+x.ml, 0);
  const tier = (ACT_TIERS.find(t=>t.key===prof.activityKey)||ACT_TIERS[2]).label;
  return {target:Math.max(4, Math.min(32, Math.round((baseMl+addMl)/240))), manual:false, tdee, perKcal, xw:hy.fiberN>0, tier,
    baseMl, baseOz: Math.round(baseMl/HY_ML_OZ), adds, hy};
}
function waterTarget(ds){ return waterCalc(ds).target; }
/* Where today's fluids came from and why the target is what it is: rows for the Drinks ⓘ sheet
   (2026.12.04-g: moved off the card, which now shows only what you logged). */
function addWaterOz(dd, v){ dd.waterOz = Math.round(((dd.waterOz||0)+v)*10)/10; (dd.waterHist = dd.waterHist||[]).push(v); }
function waterBreakRows(ds){
  const w = waterCalc(ds), hy = w.hy || hyDay(ds), d = S.days[ds] || {};
  const rows = [], plain = +d.waterOz||0;
  if(hy.drinks.length || plain>0){
    const list = hy.drinks.map(x=>esc(x.n)+" "+waterFmt(Math.round(x.oz)));
    if(plain>0) list.unshift("Water "+waterFmt(plain));
    rows.push('<div class="wb-row"><span class="wb-k">From your log</span><span class="wb-v">'+list.join(" · ")+'</span></div>');
  }
  if(!w.unset){
    const parts = ['<strong>'+waterFmt(w.baseOz)+'</strong> base ('+Math.round(w.tdee).toLocaleString()+' kcal · '+esc(w.tier)+')'];
    w.adds.forEach(a=>parts.push('<strong>+'+waterFmt(Math.round(a.ml/HY_ML_OZ))+'</strong> '+esc(a.label)));
    /* 2026.12.02-ae: the target is whole cups, so "Target 72 oz" next to "70 oz base" said where the 2 oz came from */
    const sumOz = w.baseOz + w.adds.reduce((t,a)=>t+Math.round(a.ml/HY_ML_OZ), 0);
    if(Math.abs(w.target*8 - sumOz) >= 1) parts.push('· rounded to '+w.target+' cups');
    rows.push('<div class="wb-row"><span class="wb-k">Target '+waterFmt(w.target*8)+'</span><span class="wb-v">'+parts.join(" ")+'</span></div>');
    w.adds.forEach(a=>rows.push('<div class="wb-why">'+esc(a.label)+': '+esc(a.why)+'.</div>'));
  }
  if(hy.drinks.some(x=>/coffee|latte|espresso|americano|cappuccino|cold brew|tea|matcha/i.test(x.n)))
    rows.push('<div class="wb-why">Coffee and tea count like water at normal amounts (Killer 2014).</div>');
  return rows.join("");
}
/* On the card: one tap to count the water a powder was mixed in (creatine, protein, electrolytes) */
function paintWaterBreak(){
  const el = document.getElementById("waterFrom"); if(!el) return;
  const ds = viewDate(), hy = (waterCalc(ds).hy) || hyDay(ds);
  const todo = hy.mixes.filter(m=>!m.done);
  el.innerHTML = todo.length ? '<div class="wb-mix">'+todo.map(m=>'<button class="chip wb-mixbtn" data-id="'+esc(m.id)+'" data-oz="'+m.oz+'">Mixed '+esc(m.n)+' in water? +'+waterFmt(m.oz)+'</button>').join("")+'</div>' : "";
  el.style.display = todo.length ? "" : "none";
  el.querySelectorAll(".wb-mixbtn").forEach(b=>b.onclick = ()=>{
    const dd = day(), id = b.dataset.id, oz = +b.dataset.oz;
    (dd.mixed = dd.mixed||{})[id] = oz;
    addWaterOz(dd, oz); (dd.mixHist = dd.mixHist||[]).push({id, at:dd.waterHist.length-1});
    save(); renderDiary(); haptic();
    showToast("Added "+waterFmt(oz)+" of water", "Undo", ()=>{ waterUndoMix(ds, id, oz); });
  });
}
function waterUndoMix(ds, id, oz){
  const dd = S.days[ds]; if(!dd || !(dd.mixed||{})[id]) return;
  delete dd.mixed[id];
  const h = dd.waterHist||[], i = h.lastIndexOf(oz); if(i>=0) h.splice(i,1);
  dd.mixHist = (dd.mixHist||[]).filter(x=>x.id!==id);
  dd.waterOz = Math.max(0, Math.round(((dd.waterOz||0)-oz)*10)/10);
  save(); renderDiary();
}

/* ============ DIARY ============ */
/* 2026.12.02-r: the top half of the dial. The outer arc fills to maintenance, then the inner arc
   fills the surplus (green once you hit your goal), left to right over the top. Their bottom halves
   are the calorie zone (outer) and the three day scores (inner), so the dial reads as two circles.
   Paths have pathLength 100, so the dash is the percent. */
function dialFill(el, frac){
  if(!el) return;
  const f = frac>0 ? Math.min(1, frac) : 0;
  el.setAttribute("stroke-dasharray", (f*100).toFixed(2)+" 100");
  el.classList.toggle("dnone", !(f>0)); /* a zero dash would still draw a round dot */
}
/* 2026.12.02-ad: xw = today's workout extra (Apple Health). It fills orange after maintenance and
   before the surplus, laid over the same arc; with no surplus it's the last stage and turns green
   at the goal. */
function ringPaint(eCal, mCal, tCal, xw, def, band){
  xw = mCal>0 && xw>0 ? xw : 0;
  /* 2026.12.04-c: on a cut the outer arc is the goal (under maintenance) and the right-hand number is the planned deficit */
  const cut = mCal>0 && def>0, mk = $("maintKH"), sk = $("surpKH");
  if(mk) mk.textContent = cut ? "GOAL " : "MAINTENANCE ";
  if(sk) sk.textContent = cut ? "  ·  DEFICIT " : "  ·  SURPLUS ";
  const sGoal = tCal - mCal - xw, hasSur = mCal>0 && sGoal>0;
  const mFrac = mCal>0 ? eCal/mCal : 0, wFrac = xw ? Math.max(eCal-mCal,0)/xw : 0, sFrac = hasSur ? Math.max(eCal-mCal-xw,0)/sGoal : 0;
  dialFill($("ringMaint"), mFrac);
  const work = $("ringWork");
  /* 2026.12.06-q: green from the on-goal zone's floor (the shared band), not only at 100%, so the arc
     agrees with "On track" under the dial; dark green past the band's top, like "Well over target" */
  const onLo = band && band.lo>0 ? band.lo : tCal, onHi = band && band.hi>0 ? band.hi : Infinity;
  if(work){ dialFill(work, wFrac); work.style.stroke = !hasSur && xw && eCal >= onLo ? (eCal > onHi ? CLR.deep : CLR.good) : MEAL_COLOR.workout; }
  const surp = $("ringSurp");
  dialFill(surp, sFrac);
  surp.style.stroke = hasSur && eCal > onHi ? CLR.deep : hasSur && eCal >= onLo ? CLR.good : CLR.mid; /* the surplus laid over maintenance: yellow while it fills (2026.12.02-ab) */
  /* on a bulk the outer arc stops at maintenance and the rest shows as surplus; maintaining, maintenance is the whole goal */
  /* 2026.12.10-a: a stage reads 100% only once it's full (6 kcal short of maintenance read "100%") */
  const pc = f => { const p = Math.round(f*100); return f<1 && p>=100 ? 99 : p; };
  const mPct = mCal>0 ? pc(hasSur || xw ? Math.min(mFrac,1) : mFrac) : null;
  const wPct = xw ? pc(hasSur ? Math.min(wFrac,1) : wFrac) : null;
  const mp = $("maintPctH"); if(mp) mp.textContent = mPct===null ? "–" : mPct+"%";
  const wl = $("workLblH"), wp = $("workPctH");
  if(wl) wl.textContent = xw ? "  ·  WORKOUT " : "";
  if(wp) wp.textContent = xw ? wPct+"%" : "";
  const sp = $("surpPctH"); if(sp) sp.textContent = cut ? "−"+Math.round(def).toLocaleString() : hasSur ? pc(sFrac)+"%" : mCal>0 ? "OFF" : "–";
  const ca = $("calArcs");
  if(ca) ca.setAttribute("aria-label", mPct===null ? "Your calorie goal" : (cut ? "Goal " : "Maintenance ")+mPct+"%"+(xw ? ", workout "+wPct+"%" : "")+(hasSur ? ", surplus "+pc(sFrac)+"%" : "")+(cut ? ", "+Math.round(def)+" kcal under maintenance" : "")+". Your calorie goal");
}
/* 2026.12.02-ad: the orange chip above "Eaten": "+600 workout" (the time is in its label and Gain or lose). A tap leaves it out of
   that day (and back in); the tap stays on the chip, not the helper behind it. */
function paintWorkChip(ds, on){
  const c = $("dWork"); if(!c) return;
  const w = on ? dayWorkInfo(ds) : null;
  c.hidden = !w;
  if(!w){ c.textContent = ""; return; }
  const n = "+"+Math.round(w.k).toLocaleString();
  c.classList.toggle("off", w.off);
  c.textContent = w.off ? n+" workout · off" : n+" workout";
  c.title = "Apple Health"+(w.at ? ", "+w.at : "")+": moved "+n+" kcal above a usual day";
  c.setAttribute("aria-label", w.off ? "Workout burn of "+n+" kcal from Apple Health is left out. Tap to count it."
    : n+" kcal workout burn from Apple Health"+(w.at ? " at "+w.at : "")+" is in today's goal. Tap to leave it out.");
  c.setAttribute("aria-pressed", String(!w.off));
}
function toggleWorkChip(e){
  if(e){ e.stopPropagation(); e.preventDefault(); }
  const ds = viewDate(), d = day();
  if(d.hlxOff) delete d.hlxOff; else d.hlxOff = 1;
  save(); renderDiary();
  if(typeof showToast==="function") showToast(d.hlxOff ? "Workout burn left out of this day's goal" : "Workout burn counts toward this day's goal");
}
{ const c = document.getElementById("dWork");
  if(c){ c.addEventListener("click", toggleWorkChip); c.addEventListener("keydown", e=>{ if(e.key==="Enter" || e.key===" ") toggleWorkChip(e); }); } }
/* ============ MEAL-TIME LEARNING ============
   Every food log records minutes-since-midnight per meal (last 30 kept,
   tagged work/off day). That trains the meal-timing insights and gives
   the tired model real meal times instead of fixed guesses. (The Day
   Cycle panel that displayed this was removed 2026.10.15-d.) */
function recordMealTime(meal){
  /* 2026.09.27-c: returns the observation so Undo can retract it */
  if(LEARN_MEALS.indexOf(meal)<0) return null; /* supplements don't learn timing */
  if(!S.mealTimes || !Array.isArray(S.mealTimes[meal])) return null;
  const n = new Date();
  /* 2026.09.27-b: tag each observation with today's type so work days and off
     days learn their own schedules */
  const obs = {t: n.getHours()*60+n.getMinutes(), w: dayType(todayStr())==="work"?1:0};
  S.mealTimes[meal].push(obs);
  if(S.mealTimes[meal].length>30) S.mealTimes[meal].shift();
  return obs;
  /* caller saves right after logging */
}
function unrecordMealTime(meal, obs){
  /* 2026.09.27-c: Undo on a log must also retract its timing observation,
     or log→undo cycles inject phantom windows into the learned schedule */
  if(!obs || !S.mealTimes || !Array.isArray(S.mealTimes[meal])) return;
  const i = S.mealTimes[meal].indexOf(obs);
  if(i>=0) S.mealTimes[meal].splice(i,1);
}
function mealTimeStats(meal, work){
  /* 2026.09.27-b: stats are per day type — pass true for the work-day schedule,
     false for the off-day one. Pass null to blend both day types (calendar
     fallback so bands show on every day). Legacy untagged numbers are ignored. */
  const a = (S.mealTimes && S.mealTimes[meal]) || [];
  const f = work==null
    ? a.filter(o=>o && typeof o==="object" && typeof o.t==="number")
    : a.filter(o=>o && typeof o==="object" && o.w===(work?1:0) && typeof o.t==="number");
  if(!f.length) return {avg:0, n:0};
  /* circular mean: times straddling midnight (23:50 + 0:10) average to ~midnight, not noon */
  let sx=0, sy=0;
  f.forEach(o=>{ const r=o.t/1440*2*Math.PI; sx+=Math.cos(r); sy+=Math.sin(r); });
  let avg = Math.atan2(sy/f.length, sx/f.length)/(2*Math.PI)*1440;
  avg = ((avg%1440)+1440)%1440;
  return {avg, n:f.length};
}
/* today's schedule type, as a boolean for mealTimeStats */
function workToday(){ return dayType(todayStr())==="work"; }
function fmtClock(mins){
  mins = ((Math.round(mins)%1440)+1440)%1440;
  let h = Math.floor(mins/60); const m = mins%60, ap = h>=12?"PM":"AM";
  h = h%12; if(h===0) h=12;
  return h+":"+String(m).padStart(2,"0")+" "+ap;
}
/* ============ WEIGHT OUTLOOK (2026.12.02-c) ============
   The block at the top of the diary: from what you've eaten against what you burn
   (your maintenance on the Goals page, which the Calorie Check keeps honest against
   your weigh-ins), are you on track to gain or lose, and how much.
   Energy math: about 3,500 kcal per lb of body tissue (7,700 per kg). It's the standard
   rule of thumb; real change runs slower over months as your body adapts (Hall 2011),
   and the scale also swings with water and food, so it's an estimate of tissue, not
   of tomorrow's weigh-in.
   - Today: eaten so far − maintenance. Until the day is finished that reads "if you
     stop eating now", plus how much more holds you even.
   - Pace: average balance over your last 7 finished, logged days, per week and month.
   - Scale: your weigh-in trend, when there's enough of it, to check the math. */
const KCAL_PER_LB = 3500;
const OUTLOOK_EVEN = 100; /* within ±100 kcal reads as "holding steady" */
function weightOutlook(ds){
  ds = ds || todayStr();
  const g = S.goals || {}, maint = dayMaint(ds); /* 2026.12.02-ab: a past day keeps the maintenance it was logged under */
  if(!(maint>0)) return {need:"maint"};
  /* 2026.12.02-ac: an Apple Health export from today adds what you've burned above a usual day
     (a workout), so "eat N more" stays right after you train. Maintenance already counts a usual
     day's moving; the goal on the dial doesn't change. */
  const live = ds===todayStr() && typeof hlLive==="function" ? hlLive() : null;
  const extra = dayWorkBurn(ds), burn = maint + extra; /* 2026.12.02-ad: the dial's workout stage, same number */
  const eaten = totals(ds).cal, done = dayDone(ds), bal = eaten - burn;
  const dir = bal > OUTLOOK_EVEN ? "gain" : bal < -OUTLOOK_EVEN ? "lose" : "even";
  /* pace: your last 7 fully logged days (up to 14 back). A day with only breakfast logged
     would read as a huge deficit, so the Calorie Check's rule applies: at least 800 kcal,
     half your maintenance and 60% of your typical day; locked days are left out. */
  const raw = [];
  for(let i = 1; i <= 14; i++){
    const k = (function(){ const d = new Date(ds+"T12:00:00"); d.setDate(d.getDate()-i); return dstr(d); })();
    if(!dayDone(k) || (typeof isLocked==="function" && isLocked(k))) continue;
    const c = totals(k).cal; if(c > 0) raw.push({c, m:dayMaint(k)+dayWorkBurn(k)});
  }
  const srt = raw.map(x=>x.c).sort((a,b)=>a-b), med = srt.length ? srt[Math.floor(srt.length/2)] : 0;
  const days = []; let skipped = 0;
  for(const x of raw){
    if(days.length >= 7) break;
    if(x.c>=800 && x.c>=0.5*x.m && x.c>=0.6*med) days.push(x.c - x.m); else skipped++;
  }
  const pace = days.length >= 3 ? days.reduce((a,v)=>a+v,0)/days.length : null;
  const dd = S.days && S.days[ds];
  const sick = daySick(ds); /* 2026.12.03-c: a sick day's plan is maintenance: the surplus waits */
  /* 2026.12.04-c: a cut plans a negative balance (the deficit, after the calorie floor) */
  const plan = sick ? 0 : dayPast(ds) && dd && +dd.maint>0 && +dd.goal>0 ? (+dd.goal - +dd.maint <= -100 ? +dd.goal - +dd.maint : Math.max(0, +dd.goal - +dd.maint))
    : (typeof effSurplus==="function" ? effSurplus() : (+g.surplus>0 ? +g.surplus : 0));
  let scale = null;
  try { const tr = typeof weightTrend==="function" ? weightTrend() : null; if(tr && tr.rateWk!=null && tr.n>=4 && tr.spanD>=14) scale = tr.rateWk; } catch(e){}
  return {ds, maint, live, extra, burn, eaten, done, bal, dir, sick, lb: bal/KCAL_PER_LB, toEven: done ? 0 : Math.max(0, -bal),
    pace, paceDays: days.length, paceSkipped: skipped, paceLbWk: pace==null ? null : pace*7/KCAL_PER_LB,
    plan, planLbWk: plan*7/KCAL_PER_LB, scaleLbWk: scale};
}
/* 2026.12.02-d: a drop-down card like "Energy today": the header carries the main
   read (Gaining / Losing / Holding steady and the amount), tap it for the math */
const WO_ICON = {
  gain:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 17 9 11 13 15 21 7"/><polyline points="15 7 21 7 21 13"/></svg>',
  lose:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 7 9 13 13 9 21 17"/><polyline points="15 17 21 17 21 11"/></svg>',
  even:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="4" y1="12" x2="20" y2="12"/></svg>',
  none:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M5 7h14"/><path d="M5 7l-3 7a3 3 0 0 0 6 0z"/><path d="M19 7l-3 7a3 3 0 0 0 6 0z"/><path d="M8 21h8"/></svg>'
};
function paintOutlook(){
  const box = $("wOutlook"); if(!box) return;
  const hd = $("woHead"), vl = $("woVal"), ic = $("woIcon"), body = $("woBody");
  if(!hd || !vl || !body) return;
  const o = weightOutlook(viewDate());
  const unit = typeof wUnit==="function" ? wUnit() : "lb";
  /* lb in, your unit out, with a sign; today's number gets 2 decimals (0.05 lb is real at noon) */
  const W = (lb, dp) => sgnFix(unit==="kg" ? lb*KG_PER_LB : lb, dp) + " " + unit;
  const K = sgnInt;
  /* 2026.12.02-s: the colour is the verdict against your plan, on the shared scale: moving the way
     your plan does is green, holding steady when you plan to move (or drifting when you plan to hold)
     is yellow, moving the wrong way is red */
  const planDir = o.plan>0 ? "gain" : o.plan<0 ? "lose" : "even";
  /* 2026.12.03-c: the title is the live read, next to its icon: "Gaining", "Losing" or "Steady" (a
     finished day: "Gained", "Lost", "Steady"); "Gain or lose" until there's something to read.
     The amount ("+0.14 lb") shows when the tile opens. */
  const set = (dir, head, val, html)=>{ box.dataset.dir = dir;
    box.dataset.tone = dir==="none" ? "" : dir===planDir ? "good" : (dir==="even" || planDir==="even") ? "mid" : "bad";
    ic.innerHTML = WO_ICON[dir] || WO_ICON.none; hd.textContent = head;
    /* 2026.12.05-a: until the day is over the number is a projection. The open tile says so in its first
       row ("If you stop eating now"); the folded tile stays one line, and a screen reader hears it there. */
    const proj = dir!=="none" && !o.done;
    const hb = box.querySelector(".dhead"); if(hb){ hb.dataset.read = (head==="Gain or lose" ? "Gain or lose, "+val : head+" "+val)+(proj ? ", if you stop eating now" : ""); hb.setAttribute("aria-label", hb.dataset.read+", details"); }
    vl.textContent = val; body.innerHTML = html;
    /* 2026.12.04-i: the amount sits next to the title in small gray, so the folded tile reads "Steady +0.01 lb" */
    const am = $("woAmt"); if(am) am.textContent = dir==="none" ? "" : val; };
  if(o.need==="maint"){
    set("none", "Gain or lose", "Set up", '<div class="wo-sub">Set your maintenance calories on the Goals page and this shows what today’s food does to your weight.</div>');
    return;
  }
  const isT = o.ds === todayStr();
  const toPlan = Math.max(0, o.burn + o.plan - o.eaten);
  /* 2026.12.02-ac: today's Apple Health export, live: burned so far and the day's pace */
  const L = o.live, N = v => Math.round(v).toLocaleString();
  const liveRows = [];
  if(L && L.ae!=null){
    liveRows.push('<div class="wo-row wo-live"><span>Burned so far<small>Apple Health, '+esc(L.at)+'</small></span><b>'+(L.be!=null ? N(L.ae+L.be)+' kcal' : N(L.ae)+' active')+'</b></div>');
    if(L.paceA!=null) liveRows.push('<div class="wo-row wo-live"><span>On pace today'+(o.extra>0 ? '<small>'+N(o.extra)+' above a usual day</small>' : '<small>About a usual day so far</small>')+'</span><b>'+(L.pace!=null ? N(L.pace)+' kcal' : N(L.paceA)+' active')+'</b></div>');
  }
  const burnTxt = o.extra>0 ? N(o.burn)+' burned ('+N(o.maint)+' + '+N(o.extra)+' extra today)' : N(o.maint)+' burned';
  /* 2026.12.03-c: a sick day (you picked Sick on Energy today): the plan's surplus waits */
  const cutting = +(S.goals||{}).surplus<0; /* 2026.12.04-c: on a cut the deficit is what waits */
  const sickTxt = o.sick ? '<div class="wo-sub wo-sick">Sick day: your '+(cutting ? 'deficit' : 'surplus')+' waits, so maintenance is '+(cutting ? 'the target' : 'plenty')+'. Eat what you can, fluids first.</div>' : '';
  if(!o.done && !(o.eaten>0)){ /* nothing logged yet: "losing 0.7 lb" at breakfast would be noise */
    set("none", "Gain or lose", "Nothing logged",
      '<div class="wo-sub">You burn about '+N(o.maint)+' kcal a day'+(o.extra>0 ? ', '+N(o.burn)+' today with the extra you’ve moved' : '')
      +(o.plan ? ' · '+N(o.burn+o.plan)+' for your plan ('+W(o.planLbWk)+'/wk)' : '')+'.</div>'+sickTxt
      +(liveRows.length ? '<div class="wo-rows">'+liveRows.join("")+'</div>' : ''));
    return;
  }
  /* 2026.12.04-i: a finished even day says "Steady" too: "Held steady" plus its amount overflows the half-width tile */
  const head = o.dir==="even" ? "Steady"
    : o.done ? (o.dir==="gain" ? "Gained" : "Lost")
    : (o.dir==="gain" ? "Gaining" : "Losing");
  /* 2026.12.06-n: the drop-down reads top to bottom as plain sentences, then a few labelled numbers.
     It used to open on a formula ("2,535 eaten − 2,164 burned = +371 kcal, 129 for your plan") and a
     list of seven rows; Apple Health's live numbers and the method now fold away under More detail. */
  const mag = W(o.lb, 2).slice(1), day = o.done ? (isT ? "Today" : "This day") : "If you stop eating now, today";
  let lead = o.dir==="even" ? day+(o.done ? " kept you about level." : " keeps you about level.")
    : day+(o.dir==="gain" ? (o.done ? " added about " : " adds about ") : (o.done ? " took off about " : " takes off about "))+mag+".";
  let next = "";
  if(!o.done){
    if(o.plan < 0) next = toPlan > 0 ? "You have about "+N(toPlan)+" kcal left before today’s target." : "You’re "+N(o.eaten-(o.burn+o.plan))+" kcal over today’s target.";
    else if(o.plan > 0) next = toPlan > 0 ? "Eat about "+N(toPlan)+" kcal more to reach your plan"+(o.toEven > 0 ? " ("+N(o.toEven)+" just to break even)" : "")+"." : "You’ve reached today’s plan.";
    else if(o.toEven > 0) next = "Eat about "+N(o.toEven)+" kcal more to break even.";
  }
  const burnSub = o.extra>0 ? N(o.maint)+" maintenance + "+N(o.extra)+" from moving more" : "your maintenance";
  const today = [
    '<div class="wo-row"><span>Eaten</span><b>'+N(o.eaten)+' kcal</b></div>',
    '<div class="wo-row"><span>Burned<small>'+burnSub+'</small></span><b>'+N(o.burn)+' kcal</b></div>',
    '<div class="wo-row wo-main"><span>Balance</span><b>'+K(o.bal)+' kcal · '+W(o.lb, 2)+'</b></div>'];
  const week = [o.sick ? '<div class="wo-row"><span>Your plan<small>sick day</small></span><b>'+(cutting ? 'Deficit' : 'Surplus')+' waits</b></div>'
    : '<div class="wo-row"><span>Your plan<small>'+K(o.plan)+' kcal a day</small></span><b>'+W(o.planLbWk)+'/wk</b></div>'];
  if(o.paceLbWk!=null) week.push('<div class="wo-row"><span>What you’ve eaten<small>last '+o.paceDays+' full days'+(o.paceSkipped ? ', '+o.paceSkipped+' partly logged left out' : '')+'</small></span><b>'+W(o.paceLbWk)+'/wk</b></div>');
  if(o.scaleLbWk!=null) week.push('<div class="wo-row"><span>Your scale<small>2+ week trend</small></span><b>'+W(o.scaleLbWk)+'/wk</b></div>');
  /* the food math and the scale should roughly agree; when they don't, maintenance is the usual suspect */
  const off = o.paceLbWk!=null && o.scaleLbWk!=null && Math.abs(o.paceLbWk - o.scaleLbWk) > 0.5;
  const more = liveRows.length || o.paceLbWk!=null;
  set(o.dir, head, W(o.lb, 2),
    '<p class="wo-lead">'+esc(lead)+(next ? ' <span>'+esc(next)+'</span>' : '')+'</p>'+sickTxt+
    '<div class="wo-sec">Today</div><div class="wo-rows">'+today.join("")+'</div>'+
    '<div class="wo-sec">Week to week</div><div class="wo-rows">'+week.join("")+'</div>'+
    (off ? '<div class="wo-warn">Your scale and what you eat disagree by '+W(Math.abs(o.paceLbWk - o.scaleLbWk)).slice(1)+' a week. Usually your maintenance estimate is off: the Calorie Check on Progress fixes it.</div>' : '')+
    '<details class="isrc wo-note"><summary>'+(more ? 'More detail' : 'How this is worked out')+'</summary>'+
    (liveRows.length ? '<div class="wo-rows wo-rows-live">'+liveRows.join("")+'</div>' : '')+
    '<div class="irow">Eaten minus what you burn (your maintenance), at about 3,500 kcal per lb of body tissue. Real change runs a little slower over months (Hall 2011), and the scale also moves with water day to day.'+(L && L.paceA!=null ? ' With today’s Apple Health export, what you’ve moved above a usual day (your average active calories) is added to today’s burn and to the goal on the dial (the orange Workout stage); your maintenance already counts a usual day. Tap the orange chip in the dial to leave it out.' : '')+'</div></details>');
}
/* ============ DIARY SUMMARY BAR (2026.12.03) ============
   Once the dial scrolls away, a slim bar keeps the day's numbers on screen while you log further
   down: eaten, left (or over) and protein, carbs and fat so far. Tap it to go back to the top. It
   shows only while the dial is out of view (IntersectionObserver; without one it stays hidden). */
function paintDiarySum(k, t, tCal, left, mg){
  if(!$("dSum")) return;
  const r = v => Math.round(v).toLocaleString();
  $("dSumDay").textContent = k===todayStr() ? "Today" : new Date(k+"T12:00:00").toLocaleDateString(undefined,{weekday:"short", day:"numeric"});
  $("dSumEat").textContent = r(t.cal);
  $("dSumLeft").textContent = tCal>0 ? r(Math.abs(left)) : "–";
  $("dSumLeftL").textContent = tCal>0 ? (left>=0 ? "left" : "over") : "no goal";
  $("dSumMac").innerHTML = [["P", t.p, mg.p, "protein"], ["C", t.c, mg.c, "carbs"], ["F", t.f, mg.f, "fat"]]
    .map(([l, v, g, n]) => '<span aria-label="'+n+' '+r(v)+(g>0 ? ' of '+r(g) : '')+' g"><em>'+l+'</em>'+r(v)+'</span>').join("");
}
(function(){
  const bar = document.getElementById("dSum"), view = document.getElementById("view-diary"), dial = view && view.querySelector(".progcard");
  if(!bar || !dial || typeof IntersectionObserver!=="function") return;
  new IntersectionObserver(es => {
    const show = !es[es.length-1].isIntersecting && view.classList.contains("active") && view.scrollTop > 40;
    bar.classList.toggle("show", show);
    bar.setAttribute("aria-hidden", show ? "false" : "true");
    bar.tabIndex = show ? 0 : -1;
  }, {root: view, threshold: 0, rootMargin: "-56px 0px 0px 0px"}).observe(dial);
  bar.addEventListener("click", () => { if(view.scrollTo) view.scrollTo({top:0, behavior:"smooth"}); else view.scrollTop = 0; });
})();
/* 2026.12.04-d: every log section (Breakfast … Supplements, Workout) folds to its header.
   Tap the header to fold or open it; S.logFold keeps the choice across days and launches.
   A folded header still shows its kcal/protein, and a badge on its icon says how many entries
   are tucked away (amber with the number due when supplements are due).
   headInner holds two marks: %BADGE% inside the icon, %FOLD% after the name. */
const _foldSeen = {ds:null, n:{}};
const logFolded = k => !!(S.logFold && S.logFold[k]);
function logSecHTML(k, headInner, body, o){
  o = o || {};
  const can = !!body, fold = can && logFolded(k);
  if(_foldSeen.ds!==viewDate()){ _foldSeen.ds = viewDate(); _foldSeen.n = {}; }
  const prev = _foldSeen.n[k];
  const bump = fold && o.n!=null && prev!=null && o.n>prev; /* something was just logged into a folded section */
  if(o.n!=null) _foldSeen.n[k] = o.n;
  const badge = !can ? "" : o.due ? `<span class="mbadge due" aria-label="${o.due} due">${o.due}</span>` : o.n ? `<span class="mbadge" aria-label="${o.n} logged">${o.n}</span>` : "";
  const chev = can ? `<svg class="mfold" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>` : "";
  const head = headInner.replace("%BADGE%", badge).replace("%FOLD%", chev);
  return `<div class="msec${can ? " canfold" : ""}${fold ? " folded" : ""}${bump ? " bump" : ""}" data-sec="${k}"><div class="mrow noborder">${head}</div>${can ? `<div class="mbody">${body}</div>` : ""}</div>`;
}
/* the whole header row is the tap target; the name is the button for VoiceOver and the keyboard,
   so the + and copy buttons next to it stay their own controls */
function bindLogFold(root){
  root.querySelectorAll(".msec.canfold > .mrow").forEach(hd => {
    const sec = hd.parentNode, k = sec.dataset.sec, nm = hd.querySelector(".mname");
    const lbl = (hd.querySelector(".mlbl") || nm).textContent;
    const mark = () => { const fold = sec.classList.contains("folded"); nm.setAttribute("aria-expanded", fold ? "false" : "true"); nm.setAttribute("aria-label", lbl+(fold ? ", folded" : "")); };
    nm.setAttribute("role", "button"); nm.tabIndex = 0; mark();
    const flip = () => {
      const fold = sec.classList.toggle("folded");
      sec.classList.remove("bump");
      sec.classList.toggle("opening", !fold);
      mark();
      const F = S.logFold || (S.logFold = {});
      if(fold) F[k] = 1; else delete F[k];
      save();
    };
    hd.addEventListener("click", ev => { if(!ev.target.closest("button")) flip(); });
    nm.addEventListener("keydown", ev => { if(ev.key==="Enter" || ev.key===" "){ ev.preventDefault(); flip(); } });
  });
}
/* One logged item, drawn the same everywhere in the diary (2026.12.04-g: the Drinks list uses it
   too): photo if there is one, the name, the amount in the food's own units, calories, and ×.
   `note` adds to the amount line ("≈1.7 drinks", "200 mg caffeine"). */
function logRowHTML(e, m, note){
  const im = entryImg(e);
  /* 2026.11.30-h: the amount in the food's own units ("6 oz", "1½ cups cooked"); a
     supplement also lists what's in it; food entries no longer tack fiber/sodium on */
  const amt = entryAmount(e); /* 2026.12.01-g: from the entry's own snapshot */
  let sub = (e.kind==="supp" && e.nutrs && e.nutrs.length)
    ? `${esc(amt)} · ${e.nutrs.map(x=>`${r1(x.amt)} ${esc(x.u)}`).join(" + ")}`
    : esc(amt);
  if(note) sub += " · "+esc(note);
  /* 2026.12.02-ab: a food made of foods: its ingredients as small tags under the name; tap the row for the amounts */
  const hasIng = Array.isArray(e.ing) && e.ing.length && typeof ingTagsHtml==="function";
  const ingT = hasIng ? ingTagsHtml(e.ing.map(x=>({n:x.n})), "ingrow") : "";
  /* a supplement or drink with no calories (water, black coffee) leaves the number off */
  const kc = (e.kind==="supp" || e.kind==="drink" || m==="drinks") && !(e.cal>0) ? "" : Math.round(+e.cal||0).toLocaleString(); /* 2026.12.06-o: "1,335", like the meal header */
  return `<div class="logrow${hasIng ? " hasing" : ""}"${hasIng ? ` data-m="${m}" data-id="${esc(e.id)}" role="button" tabindex="0" aria-label="${esc(e.n)}: see what's in it"` : ""}>${im?`<span class="lthumb"${planFitAttr(findFood(e.n)||e)}><img src="${im}" alt=""></span>`:""}<span class="nm"><span class="nmt">${locPrefixHTML(entryLoc(e))}${esc(e.n)}</span><span class="nmline"><span class="nmsub">${sub}</span>${foodBadgeHTML(findFood(e.n)||e)}</span>${ingT}</span><span class="kc">${kc}</span><button class="logdel" data-m="${m}" data-id="${esc(e.id)}" aria-label="Remove ${esc(e.n)}">×</button></div>`;
}
/* × on a logged item. 2026.11.25-a: one tap removes the entry, so it gets an Undo — a mis-tap
   on the small × no longer loses a logged food for good */
function bindLogDel(root){
  root.querySelectorAll(".logdel[data-m]").forEach(b=>b.onclick=ev=>{
    ev.stopPropagation();
    const k = viewDate(), m = b.dataset.m, dd = day(), arr = dd.meals[m] || [];
    const ix = arr.findIndex(e=>e.id===b.dataset.id); if(ix<0) return;
    const gone = arr[ix];
    dd.meals[m] = arr.filter(e=>e.id!==b.dataset.id);
    save(); renderDiary();
    showToast("Removed "+gone.n, "Undo", ()=>{
      const d2 = S.days[k]; if(!d2) return;
      const a2 = d2.meals[m] || (d2.meals[m] = []);
      if(a2.some(e=>e.id===gone.id)) return;
      a2.splice(Math.min(ix, a2.length), 0, gone);
      save(); renderDiary();
    });
  });
}
function renderDiary(){
  const k = viewDate(), d = S.days[k] || emptyDay(), g = S.goals, t = totals(k); /* 2026.12.02-ae: reading a day no longer adds an empty one to your data */
  renderProfileStrip();
  const dt = new Date(k+"T12:00:00");
  const isToday = k === todayStr();
  renderNudge(isToday); /* 2026.09.27-d: quiet overdue-meal banner, today only */
  paintOutlook(); /* 2026.12.02-c: gain or lose, live from what you've eaten */
  if(typeof woPaintFuel==="function") woPaintFuel(viewDate()); /* 2026.12.02-j: glows when you under-ate around a workout */
  if(typeof paintAutoZone==="function") paintAutoZone(); /* 2026.09.30-b: autopilot feed + proposals */
  $("dayTitle").textContent = isToday ? "Today" : (dt.getMonth()+1)+"/"+dt.getDate()+"/"+String(dt.getFullYear()).slice(2);
  $("daySub").textContent = dt.toLocaleDateString(undefined,{weekday:"long", month:"short", day:"numeric"});
  if(typeof paintDprogSpark==="function") paintDprogSpark(); /* 2026.12.10-d: the Progress button's trend */
  $("calEaten").textContent = Math.round(t.cal).toLocaleString();
  const dg = dayDial(k), mCal = dg.m, xw = dg.xw, tCal = dg.t; /* the goals this day was logged under; today: yours (2026.12.02-ae) */
  const left = tCal - t.cal, eCal = t.cal;
  $("progPct").textContent = (tCal>0 ? Math.round(t.cal/tCal*100) : 0)+"%";
  ringPaint(eCal,mCal,tCal,xw,dg.def,goalBand(k));
  paintWorkChip(k, mCal>0);
  /* 2026.11.30-d: with no goal yet (profile incomplete) there is nothing to be "over" —
     the ring used to read "906 over · +906 SUR" on a fresh profile. Labels are spelled out. */
  const fsur = $("flagSur");
  if(!(tCal>0)){ $("flagKcal").textContent = "No goal yet"; fsur.textContent = ""; fsur.classList.remove("on"); }
  else{
    $("flagKcal").textContent = left >= 0 ? Math.round(left).toLocaleString()+" kcal left" : Math.round(-left).toLocaleString()+" kcal over";
    if(dg.def>0){ /* 2026.12.04-c: a cut: how far under (or over) maintenance the day is */
      const mx = dg.maint + xw;
      fsur.textContent = eCal <= mx ? Math.round(mx-eCal).toLocaleString()+" under maint." : "+"+Math.round(eCal-mx).toLocaleString()+" over maint.";
      fsur.classList.toggle("on", eCal <= mx && calOnGoal(k, eCal)); /* 2026.12.06-q: green only inside the on-goal zone, like the dial */
    }
    else if(!(dg.sur>0)){ fsur.textContent = daySick(k) && +g.surplus!==0 ? "Sick day" : ""; fsur.classList.remove("on"); } /* maintaining: the surplus line has nothing to say; a sick day says why it's gone (2026.12.03-c) */
    else if(eCal > mCal+xw){ fsur.textContent = "+"+Math.round(eCal-mCal-xw).toLocaleString()+" surplus"; fsur.classList.toggle("on", eCal >= ((goalBand(k)||{}).lo || tCal)); } /* 2026.12.06-q: green from the on-goal zone up, like the dial */
    else { fsur.textContent = Math.round(mCal+xw-eCal).toLocaleString()+" to surplus"; fsur.classList.remove("on"); }
  }
  const dc = dayCost(d), dcEl = $("dayCost");
  if(dc>0.004){
    dcEl.style.display = "";
    dcEl.textContent = (isToday ? "Today" : dt.toLocaleDateString(undefined,{month:"short", day:"numeric"}))+"'s food · "+fmtCost(dc);
  } else dcEl.style.display = "none";
  paintZoneArc(statusInfo()); /* 2026.12.02-q: the zone bar is the long arc under the dial */
  const mg = dayMacGoals(k); /* 2026.12.02-ae: the macro targets this day was logged under */
  $("barC").style.width = barW(t.c,mg.c);
  $("barP").style.width = barW(t.p,mg.p);
  $("barF").style.width = barW(t.f,mg.f);
  paintDiarySum(k, t, tCal, left, mg);
  const fib = fiberTotal(k);
  $("barFi").style.width = barW(fib,fiberTarget()); $("valFig").textContent = tgtTxt(fiberTarget());
  /* 2026.12.02-l: whole grams on the tiles ("134", not "134.3"); Nutrition Analysis keeps the decimals */
  $("valCv").textContent = Math.round(t.c); $("valCg").textContent = tgtTxt(mg.c);
  $("valPv").textContent = Math.round(t.p); $("valPg").textContent = tgtTxt(mg.p);
  $("valFv").textContent = Math.round(t.f); $("valFg").textContent = tgtTxt(mg.f);
  $("valFiv").textContent = Math.round(fib);

  /* 2026.12.02-i: three panels that look alike — Breakfast to Dinner, then Snacks and
     Supplements, then Workout (js/workouts.js) */
  const mh = $("meals"), dCard = document.getElementById("waterCard"); /* 2026.12.04-h: Drinks lives in #meals after a draw; keep a handle before the reset */
  mh.innerHTML = "";
  [["breakfast","lunch","dinner"],["snacks","supplements"]].forEach(grp => {
  const card = document.createElement("div"); card.className = "card mealcard";
  mh.appendChild(card);
  grp.forEach(m => {
    const items = d.meals[m]||[];
    const mc = items.reduce((a,e)=>a+(+e.cal||0),0); /* 2026.10.21-e (audit): NaN guard, matches totals() */
    const mp = items.reduce((a,e)=>a+(e.p||0),0); /* per-meal protein subtotal (2026.09.24-u) */
    const head = `<span class="mico" style="background:${MEAL_TINT[m]}">${MEAL_ICON[m]}%BADGE%</span><span class="mname mname-${m}"><span class="mlbl">${MEAL_LABEL[m]}</span>%FOLD%</span><span class="mkcal">${Math.round(mc).toLocaleString()} kcal${mp>0.5 ? " · "+Math.round(mp)+"g P" : ""}</span><button class="mcopy" data-copy="${m}" aria-label="Copy ${MEAL_LABEL[m]} from another day">⧉</button><button class="madd" data-add="${m}" aria-label="Add to ${MEAL_LABEL[m]}">+</button>`;
    const due = m==="supplements" && typeof suppDueHtml==="function" ? suppDueHtml(viewDate()) : ""; /* 2026.12.01-l */
    const nDue = (due.match(/class="sn-chip"/g) || []).length;
    const rows = items.map(e=>logRowHTML(e, m)).join("");
    card.insertAdjacentHTML("beforeend", logSecHTML(m, head, due + rows, {n:items.length, due:nDue}));
  });
  });
  mh.querySelectorAll("[data-add]").forEach(b=>b.onclick=()=>openSheet(b.dataset.add));
  mh.querySelectorAll(".sn-chip[data-sn]").forEach(b=>b.onclick=()=>{
    const ds = viewDate(), rec = typeof logSupp==="function" ? logSupp(b.dataset.sn, ds) : null; if(!rec) return;
    haptic(); showToast("Logged "+b.dataset.sn, "Undo", ()=>{ unlogItems(rec); });
  });
  mh.querySelectorAll("[data-copy]").forEach(b=>b.onclick=()=>openCopySheet(b.dataset.copy));
  bindLogDel(mh);
  /* 2026.12.04-h: Drinks sits right under the meals, above Workout. It lives outside #meals in the
     markup; moving it in each draw keeps its listeners and survives the innerHTML reset above. */
  if(dCard) mh.appendChild(dCard);
  if(typeof woCardEl==="function") mh.appendChild(woCardEl(viewDate())); /* binds its own buttons */
  bindLogFold(mh);

  const wtOz = waterTarget(viewDate())*8; /* target in oz; 0 = unset, logging still works */
  const oz = fluidOz(viewDate()); /* bottles + drinks from the food log (2026.12.02-h) */
  paintWaterBreak();
  /* mL for metric (2026.12.01-l); whole fl oz on the card (2026.12.02-l), the sheet keeps tenths */
  const wN = v => waterMet() ? waterNum(v) : Math.round(+v||0);
  $("waterLabel").textContent = wtOz>0 ? wN(oz).toLocaleString()+" / "+wN(wtOz).toLocaleString()+" "+waterUnit() : wN(oz).toLocaleString()+" "+waterUnit();
  $("waterFill").style.width = (wtOz>0 ? Math.min(oz/wtOz,1)*100 : 0)+"%";
  /* 2026.12.04-g: no bottle buttons, My bottles or Undo link on the card any more: bottles are saved
     drinks, logged from + like any food, and every logged drink is a row with its own × and Undo */
  if(typeof paintDrinks==="function") paintDrinks(); /* 2026.12.04-f: caffeine, alcohol and your drinks (js/drinks.js) */
  const wn = $("waterNote");
  const wt = (!(S.goals.water>0) && !(wtOz>0)) ? "No water target yet — add your stats on Profile › About you and it sets itself automatically." : ""; /* 2026.10.21-e: water is always Auto now; the old text pointed at a removed manual control */
  wn.textContent = wt; wn.style.display = wt ? "" : "none"; /* explainer lives in the ⓘ sheet */
  /* close-day button: today only, reflects closed state */
  const cdb = $("closeDayBtn");
  if(viewDate()===todayStr()){
    cdb.style.display = "";
    const closed = !!d.closed;
    cdb.textContent = closed ? "Day closed ✓ · tap to review" : "Close day →";
    cdb.classList.toggle("done", closed);
  } else cdb.style.display = "none";
  renderStreaks();
  renderWeek();
  paintEnergy();
  paintScoreWheel();
}

/* ============ ENERGY CHECK-IN (2026.09.24-e; faces 2026.12.03-c) ============
   One tap a day. Five faces drawn like the nutrition helper's (white eyes and mouth on a round
   face), coloured on the app's one scale: red (Sick) → yellow (Okay) → green (Great). Faces are
   quicker to read than numbers and agree with them: a face mood scale matched a slider (r = 0.97,
   and people preferred the faces; Lancaster 2019) and an emoji pain scale matched 0–10 numbers
   (weighted κ 0.84). So you pick a face and the number is what's kept: the tile reads "Energy 4".
   The drop-down closes once you pick, like a menu. Tap the same face again to clear it.
   This is the only logged energy series: next-day energy correlations run on it, never on the
   computed tired model. Sick is the one face that changes the day, and only because you picked
   it (see SICK DAY). */
const ENERGY_LV = [null, "Sick", "Low", "Okay", "Good", "Great"];
function energyColor(i){ return [CLR.none, CLR.bad, mixHex(CLR.bad, CLR.mid, .5), CLR.mid, mixHex(CLR.mid, CLR.good, .5), CLR.good][i] || CLR.none; }
const EFACE_EYES = {
  open:'<rect x="27" y="31" width="14" height="22" rx="7"/><rect x="59" y="31" width="14" height="22" rx="7"/>',
  half:'<rect x="27" y="40" width="14" height="11" rx="5.5"/><rect x="59" y="40" width="14" height="11" rx="5.5"/>',
  shut:'<path class="ef-s" d="M27 43 Q34 50 41 43"/><path class="ef-s" d="M59 43 Q66 50 73 43"/>',
  happy:'<path class="ef-s" d="M27 46 Q34 34 41 46"/><path class="ef-s" d="M59 46 Q66 34 73 46"/>'
};
const EFACE_MOUTH = {
  wavy:'<path class="ef-s" d="M34 71 q4 -5 8 0 t8 0 t8 0 t8 0"/>',
  frown:'<path class="ef-s" d="M38 73 Q50 64 62 73"/>',
  flat:'<path class="ef-s" d="M38 69 H62"/>',
  smile:'<path class="ef-s" d="M37 65 Q50 77 63 65"/>',
  big:'<path d="M34 62 Q50 87 66 62 Z"/>'
};
/* Sick: eyes shut, a queasy wavy mouth and a bead of sweat; Low: heavy lids and a slight frown;
   Okay: a flat mouth; Good: the helper's smile; Great: the helper's happy eyes and big smile */
const EFACE = [null, ["shut","wavy",'<path d="M78 16 Q83 24 78 28 Q73 24 78 16 Z"/>'], ["half","frown"], ["open","flat"], ["open","smile"], ["happy","big"]];
function energyFaceSvg(i){
  const f = EFACE[i]; if(!f) return "";
  return '<svg viewBox="0 0 100 100" aria-hidden="true"><g class="ef-f">'+EFACE_EYES[f[0]]+EFACE_MOUTH[f[1]]+(f[2]||"")+'</g></svg>';
}
function paintEnergy(){
  const box = $("energyDots");
  if(!box) return;
  const ds = viewDate(), d = S.days[ds] || {}, v = +d.energy||0; /* reading only: a tap below creates the day (2026.12.02-ae) */
  const lv = v>=1 && v<=5 ? v : 0, card = $("energyCard"), hd = $("energyHead");
  /* the title is the reading ("Energy 4"); the icon takes the face's colour */
  if(hd) hd.textContent = lv ? "Energy "+lv : "Energy today";
  if(card){
    if(lv){ card.dataset.lvl = lv; card.style.setProperty("--el", energyColor(lv)); } else { delete card.dataset.lvl; card.style.removeProperty("--el"); }
    const hb = card.querySelector(".dhead"); if(hb) hb.setAttribute("aria-label", (lv ? "Energy "+lv+" of 5, "+ENERGY_LV[lv] : "Energy today, not logged")+", details");
  }
  box.innerHTML = [1,2,3,4,5].map(i=>'<button type="button" class="eface'+(i===lv ? " on" : "")+'" data-e="'+i+'" aria-pressed="'+(i===lv)+'" aria-label="'+i+' of 5, '+ENERGY_LV[i]+'" style="--ec:'+energyColor(i)+'">'+
    '<span class="ef-c">'+energyFaceSvg(i)+'</span><span class="ef-l">'+ENERGY_LV[i]+'</span></button>').join("");
  box.classList.toggle("picked", !!lv);
  box.querySelectorAll(".eface").forEach(b=>{ b.onclick = ()=>pickEnergy(+b.dataset.e); });
  const sick = daySick(ds), wasSick = !lv && ds===todayStr() && daySick(addDays(ds,-1));
  $("energyLabel").textContent = lv ? (sick ? "Sick day" : ENERGY_LV[lv]) : wasSick ? "Not logged · yesterday was a sick day" : "Not logged";
  const note = $("energyNote");
  if(note) note.innerHTML = sick ? sickDayHtml(ds)
    : lv ? 'Tap it again to clear.'
    : 'Pick the face that fits. <b>Sick</b> also switches the day to soup and easy foods, and only when you pick it.';
  if(typeof paintEnergyMore==="function") paintEnergyMore(ds, lv); /* 2026.12.12-a: the week and what yesterday says (js/energy.js) */
}
/* a pick closes the drop-down after the face pops, so the tile reads "Energy 4" */
function pickEnergy(i){
  const ds = viewDate(), dd = day(), was = +dd.energy||0, wasSick = !!dd.sick;
  if(was===i){ delete dd.energy; delete dd.sick; }
  else { dd.energy = i; if(i===1) dd.sick = 1; else delete dd.sick; }
  save();
  if(typeof haptic==="function") haptic();
  const sickNow = !!dd.sick;
  if(sickNow!==wasSick && typeof renderDiary==="function") renderDiary(); /* the goal, water and nudges follow a sick day */
  else paintEnergy();
  const now = +dd.energy||0, b = now && $("energyDots") && $("energyDots").querySelector('.eface[data-e="'+now+'"]');
  /* 2026.12.12-a: it stays open when there's something to read about yesterday (js/energy.js) */
  if(b){ b.classList.add("pop"); clearTimeout(pickEnergy.t); if(!(typeof energyKeepOpen==="function" && energyKeepOpen(now))) pickEnergy.t = setTimeout(closeEnergyPanel, 450); }
  if(sickNow && !wasSick && typeof showToast==="function")
    showToast("Sick day: soup and easy foods first, "+(+S.goals.surplus<0 ? "deficit" : "surplus")+" waits", "Undo", ()=>{
      const d2 = S.days[ds]; if(!d2) return;
      if(was) d2.energy = was; else delete d2.energy;
      if(wasSick) d2.sick = 1; else delete d2.sick;
      save(); if(typeof renderDiary==="function") renderDiary();
    });
}
function closeEnergyPanel(){
  const c = $("energyCard"); if(!c || !c.classList.contains("open")) return;
  c.classList.remove("open");
  (S.diaryPanels || (S.diaryPanels = {})).energy = 0; save();
}

/* ============ SICK DAY (2026.12.03-c) ============
   Picking Sick on Energy today makes that day a sick day, and nothing else does: Fuel never
   guesses you're ill. Only that day changes:
   - Meal ideas and the Foods day plan lean to easy foods and fluids from your own foods (soup,
     broth, toast, crackers, rice, oatmeal, eggs, yogurt, bananas, tea with honey, sports drinks);
     fried, spicy and fizzy foods, alcohol and sweets drop out. Fuel ships no foods, so if none of
     yours fit, the Energy card says which kinds to add.
   - The surplus waits: the day's goal is its maintenance, with carbs and fat trimmed in
     proportion and protein kept. You don't need to force a surplus while you're ill.
   - Water goes up one degree of fever's worth (+12%), and "lunch is overdue" stays quiet.
   Research: fluids first when you're ill (NHS flu advice: rest, keep warm, plenty of fluids;
   sports drinks or juice when you're off your food). After that, normal food as you can: the
   strict BRAT diet is no longer advised because it's too restrictive, and fried and sugary foods
   are the ones to skip (Cleveland Clinic; AAP for children). Chicken soup has a mild
   anti-inflammatory effect in the lab (Rennard et al. 2000, Chest), honey eases cough in upper
   respiratory infections (Abuelgasim et al. 2021, BMJ EBM), and fluid guides add about 10–12% per
   °C of fever. */
function daySick(ds){ const d = S.days && S.days[ds || todayStr()]; return !!(d && d.sick && +d.energy===1); }
const SICK_HARD = /\bfried\b|deep.?fried|\bfries\b|french fr|tater tots?|\bwings?\b|nuggets?|egg rolls?|spring rolls?|pizza|burgers?\b|bacon|sausages?|pepperoni|salami|hot ?dogs?|bratwurst|chorizo|spicy|hot sauce|sriracha|buffalo|jalape|habanero|cayenne|nachos?|\bchips\b|doritos|cheetos|onion rings?|\bbeers?\b|\bwine\b|vodka|whiske?y|tequila|\brum\b|liquor|cocktail|margarita|hard seltzer|\bsodas?\b|\bcola\b|\bcoke\b|pepsi|mountain dew|energy drink|monster energy|red bull|pork belly|brisket/i;
const SICK_SWEET = /\b(cakes?|cupcakes?|donuts?|doughnuts?|candy|candies|brownies?|cookies?)\b/i;
const SICK_EASY = /soup|broth|bouillon|\bstock\b|noodles?|ramen|\bpho\b|congee|\bjook\b|porridge|\boats?\b|oatmeal|cream of wheat|grits|\brice\b|toast|\bbread\b|bagels?|crackers?|saltines?|pretzels?|bananas?|apple ?sauce|\bpears?\b|peach(es)?|melon|yogh?urt|kefir|cottage cheese|\beggs?\b|potato(es)?|mashed|chicken|turkey|tofu|honey|ginger|\btea\b|lemon|juice|electrolyte|gatorade|powerade|pedialyte|liquid ?i\.?v|coconut water|popsicles?|ice pops?|jell-?o|gelatin|smoothies?|protein shakes?|\bshakes?\b|pudding|custard/i;
const SICK_FLUID = /soup|broth|bouillon|\bstock\b|\bpho\b|ramen|congee|\btea\b|juice|electrolyte|gatorade|powerade|pedialyte|liquid ?i\.?v|coconut water|popsicles?|ice pops?|smoothies?|\bshakes?\b|\bwater\b/i;
/* how a food sits on a sick day: 1.5 easy and a fluid, 1 easy, 0 neither, −0.5 very fatty, −1 skip */
function sickEase(f){
  const n = String((f && f.n) || "");
  if(!n || (f && f.kind==="supp")) return 0;
  if(SICK_HARD.test(n)) return -1;
  if(SICK_SWEET.test(n) && !/protein|\bbars?\b|rice cakes?/i.test(n)) return -1;
  if(SICK_EASY.test(n)) return SICK_FLUID.test(n) ? 1.5 : 1;
  const cal = +f.cal||0, fat = +f.f||0;
  if(cal>0 && fat>=15 && fat*9/cal>=0.55) return -0.5; /* a very fatty food sits heavy on an upset stomach */
  return 0;
}
/* your easy foods, fluids first (soup, broth, tea), then in the order you use them */
function sickFoods(){ return (typeof myFoods==="function" ? myFoods() : []).filter(f=>f && f.kind!=="supp" && sickEase(f)>=1).sort((a,b)=>sickEase(b)-sickEase(a)); }
/* what a sick day changes, for the Energy card */
function sickDayHtml(ds){
  const m = dayMaint(ds), easy = sickFoods(), w = waterCalc(ds), add = (w.adds||[]).find(a=>a.k==="sick");
  const N = v => Math.round(v).toLocaleString();
  const rows = [
    easy.length ? '<b>Meals</b> lean to your easy foods and fluids, like '+esc(easy.slice(0,3).map(f=>f.n).join(", "))+'. Fried, spicy and fizzy foods and alcohol drop out.'
      : '<b>Meals:</b> none of your foods look like sick-day food yet. Add a soup or broth, toast or crackers, rice, bananas, or tea with honey and today’s ideas will use them.',
    m>0 && +S.goals.surplus>0 ? '<b>Surplus waits:</b> today’s goal is your maintenance, '+N(m)+' kcal. Eat what you can; protein stays.'
      : m>0 && +S.goals.surplus<0 ? '<b>Deficit waits:</b> today’s goal is your maintenance, '+N(m)+' kcal. Being ill is no day to diet; protein stays.' : '', /* 2026.12.04-c */
    add ? '<b>Water</b> +'+waterFmt(Math.round(add.ml/HY_ML_OZ))+': a fever raises fluid needs.' : '',
    'Only today, because you picked it. Tap <b>Sick</b> again to undo.'
  ].filter(Boolean);
  return '<div class="esick">'+rows.map(r=>'<div>'+r+'</div>').join("")+'</div>';
}

/* ============ ALCOHOL (research #10) ============ */
/* ============ ALCOHOL (research #10, refreshed 2026-09-18) ============
   Log by drink type — shots, beer, cocktails — since a shot and a beer are very
   different drinks. NIAAA: 1 standard drink = 14 g alcohol; 1.5 oz 80-proof shot
   = 1 std drink ≈ 97 kcal; 12 oz 5% beer = 1 std drink ≈ 150 kcal; typical mixed
   cocktail ≈ 1.5 std drinks ≈ 200 kcal. BAC via Widmark, scaled to his weight:
   at 120 lb, 2 shots ≈ the 0.08% driving limit. Parr et al. 2014: ~1.5 g/kg
   (≈6 shots at his weight) cut muscle protein synthesis 24–37%; 1–2 drinks unstudied.
   Shots spike BAC faster than sipped beer. */
const ALC_INFO = {
  shot:     {kcal:97,  std:1,   label:"Shots",     sub:"1.5 oz · 80-proof · ≈97 kcal"},
  beer:     {kcal:150, std:1,   label:"Beers",     sub:"12 oz · 5% · ≈150 kcal"},
  cocktail: {kcal:200, std:1.5, label:"Cocktails", sub:"mixed · ≈1.5 drinks · ≈200 kcal"}
};
/* 2026.12.04-f: std also counts every alcoholic drink in the day's log, by its volume and strength
   (js/drinks.js), so fatigue, recovery, Health context and correlations see drinks you log.
   kcal stays the old tally's: logged drinks already carry their own calories. */
function alcData(d){
  d = d || {};
  let a = d.alc;
  if(typeof a === "number") a = {shot:0, beer:a, cocktail:0}; /* migrate old count */
  a = Object.assign({shot:0, beer:0, cocktail:0}, a||{});
  let logged = 0;
  if(typeof drinkAlc==="function") MEALS.forEach(m=>((d.meals||{})[m]||[]).forEach(e=>{ const x = drinkAlc(e); if(x) logged += x.std; }));
  /* 2026.12.10-a: to the tenth it's shown in, so every limit judges the number you see. Raw, a 12 oz
     beer is 1.0003 drinks: two read "2 drinks: more than 2 today", and four 0.99 shots missed a binge at 4. */
  const std = Math.round((a.shot*1 + a.beer*1 + a.cocktail*1.5 + logged)*10)/10;
  const kcal = a.shot*97 + a.beer*150 + a.cocktail*200;
  return {a, std, kcal, logged};
}
/* ============ STREAKS (2026.10.06-c): days-since-last-use counters.
   Tap a circle -> calendar sheet to set the LAST DAY you vaped/drank; the count is full days
   since that date (exclusive), computed from the real calendar. Color phase per research-grounded
   thresholds (see streakPhase). Stored additively under S.streaks[key].lastUse ("YYYY-MM-DD" or null).
   Migrates the 2026.10.06-a/b {start, checkins} shape: start was the last-use day, carried over. */
function streaks(){ if(!S.streaks) S.streaks = {}; return S.streaks; }
function streakGet(key){
  const st = streaks();
  let s = st[key];
  if(!s || typeof s !== "object") s = st[key] = { lastUse:null };
  if(s.lastUse === undefined){
    s.lastUse = s.start || null; /* old shape: start was the last-use day */
    delete s.start; delete s.checkins;
  }
  return s;
}
function parseYMD(ymd){ const p = ymd.split("-"); return new Date(+p[0], +p[1]-1, +p[2]); }
/* full days since last use (exclusive): used yesterday -> 1 */
function streakDays(key){
  const s = streakGet(key);
  if(!s.lastUse) return 0;
  const a = parseYMD(s.lastUse), n = new Date();
  const d0 = new Date(a.getFullYear(),a.getMonth(),a.getDate());
  const d1 = new Date(n.getFullYear(),n.getMonth(),n.getDate());
  return Math.max(0, Math.round((d1-d0)/864e5));
}
/* Research-grounded phases (2026.10.06-b research):
   NICOTINE red 0-3: peak withdrawal, nicotine out ~72h, cravings worst day 2-3 (Cleveland Clinic; NCI).
     orange 4-14: symptoms fade over 1-2 weeks, cravings pass in minutes. yellow 15-30: rewiring.
     green 31+: cravings rare/brief, sleep like a never-smoker.
   ALCOHOL red 0-1: hangover clearing, rehydrating. orange 2-7: sleep resets (REM rebound), digestion
     settles. yellow 8-30: sleep/liver/skin/energy repair. green 31+: clear mornings are baseline. */
function streakPhase(key, days, started){
  if(!started || days<0) return "none";
  const lim = key==="nicotine" ? [3,14,30] : [1,7,30];
  if(days<=lim[0]) return "red";
  if(days<=lim[1]) return "orange";
  if(days<=lim[2]) return "yellow";
  return "green";
}
const PHASE_COLOR = {red:"#e8484d", orange:"#ed7d27", yellow:"#f2b200", green:"#22b573"}; /* 2026.12.02-s: the shared scale (CLR is declared above) */
const PHASE_INK = {get red(){ return tc("#c02c33"); }, get orange(){ return tc("#a5470f"); }, get yellow(){ return tc("#8a5d00"); }, get green(){ return tc("#0e7a4a"); }};
const PHASE_NAME = {
  nicotine:{red:"Peak withdrawal", orange:"Easing off", yellow:"Rewiring", green:"New normal"},
  alcohol:{red:"Clearing out", orange:"Recalibrating", yellow:"Repairing", green:"Thriving"}
};
/* 2026.12.10-a: reset stops the streak. It clears the last-use date and the quit tracker's start
   (fuel.quit.<key>.v1), so the circle goes back to "tap to set your last day" and the healing rings
   empty too. It used to restart the count at 0, which left a streak started by mistake running. */
function streakSlip(key){
  streakGet(key).lastUse = null;
  try{ localStorage.removeItem("fuel.quit."+key+".v1"); }catch(e){}
  save(); renderStreaks(); if(typeof paintPfStreaks==="function") paintPfStreaks(); closeInfoSheet();
}
/* streak progress ring (2026.10.09-f): ring fills toward 30 days clean (fill = min(days/30,1));
   color lerps smoothly through the quit tracker's phase colors as the ring grows. */
const SC_R = 28, SC_CIRC = 2*Math.PI*SC_R;
function scHexRGB(h){ h=h.replace("#",""); return [parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16)]; }
function scLerpColor(stops, t){
  t=Math.max(0,Math.min(1,t));
  if(!stops.length) return CLR.none;
  if(stops.length===1) return stops[0];
  const x=t*(stops.length-1), i=Math.min(stops.length-2,Math.floor(x)), f=x-i;
  const a=scHexRGB(stops[i]), b=scHexRGB(stops[i+1]);
  const m=a.map(function(v,k){ return Math.round(v+(b[k]-v)*f); });
  return "#"+m.map(function(v){ return v.toString(16).padStart(2,"0"); }).join("");
}
function scPaintRing(key, days, started){
  const ring=document.getElementById(key==="nicotine" ? "nicRing" : "alcRing");
  if(!ring) return;
  const frac = started ? Math.min(days/30, 1) : 0;
  /* phase colors mirror the quit tracker's QT_NIC/QT_ALC arrays (declared in a later
     script block, so literals here keep first paint correct) */
  const stops = key==="nicotine"
    ? [CLR.bad, mixHex(CLR.bad, CLR.mid, .5), CLR.mid, mixHex(CLR.mid, CLR.good, .5), CLR.good] /* red → yellow → green */
    : [mixHex(CLR.mid, CLR.good, .55), CLR.good, CLR.goodInk];
  ring.style.strokeDasharray = SC_CIRC.toFixed(2);
  ring.style.strokeDashoffset = (SC_CIRC*(1-frac)).toFixed(2);
  ring.style.stroke = started ? scLerpColor(stops, frac) : CLR.none;
}
/* organ healing satellites (2026.10.09-f): milestone-weighted progress toward full healing.
   Lungs: 100% = 90 days (lung function substantially recovered, cilia restored). Liver: 100% = 90 days (social drinker). */
const OH_LUNGS=[[12,10],[72,20],[336,40],[720,60],[1008,75],[1440,88],[2160,100]]; /* [hours,pct] */
const OH_LIVER=[[1,10],[7,25],[14,45],[30,65],[42,80],[90,100]]; /* [days,pct] */
const OH_STOPS=["#e8484d","#f2b200","#22b573"]; /* 2026.12.02-s: healing % on the shared scale, red → yellow → green */
const OH_R=15.5, OH_CIRC=2*Math.PI*OH_R;
function ohProgress(miles,x){
  if(!(x>0)) return 0;
  var px=0, pp=0;
  for(var i=0;i<miles.length;i++){
    if(x<=miles[i][0]){ var f=(x-px)/(miles[i][0]-px); return pp+(miles[i][1]-pp)*f; }
    px=miles[i][0]; pp=miles[i][1];
  }
  return 100;
}
/* quit start in ms — canonical resolver shared by the big streak ring and the
   organ-healing satellites (2026.10.09-f): prefer the Timeline view's stored
   start (fuel.quit.<key>.v1); fall back to the diary streak calendar's last-use
   with the Timeline view's seed rule (QT_DEF seedTime — literal here because
   this block runs before the quit-tracker block declares QT_DEF). */
/* 2026.12.04-k: one count of quit days everywhere: whole days since the quit started, on the quit
   tracker's clock. Profile counted calendar days since the last-use date while the tracker numbered
   24-hour days from Day 1, so one said "1 days" and the other "Day 2". */
function quitDays(key){
  const t = ohStartMs(key);
  if(t==null) return streakDays(key);
  return Math.max(0, Math.floor(wallMs(t)/864e5));
}
/* 2026.12.10-c: time since t on the wall clock. Real milliseconds put a clock change between the two, so for
   months after one the day count turned over at 11 pm (or 1 am) instead of at the quit's own time */
function wallMs(t, now){
  if(now==null) now = Date.now();
  return now - t + (new Date(t).getTimezoneOffset() - new Date(now).getTimezoneOffset())*6e4;
}
function ohStartMs(key){
  try{
    var v=JSON.parse(localStorage.getItem("fuel.quit."+key+".v1"));
    if(v&&v.start){ var t=new Date(v.start).getTime(); if(!isNaN(t)) return t; }
  }catch(e){}
  try{
    var lu=streakGet(key).lastUse;
    if(lu){ var t2=new Date(lu+(key==="nicotine"?"T14:00:00":"T00:00:00")).getTime(); if(!isNaN(t2)) return t2; }
  }catch(e){}
  return null;
}
function ohPaint(key){
  var isNic=key==="nicotine";
  var t0=ohStartMs(key);
  var x=t0==null?null:(wallMs(t0)/36e5)/(isNic?1:24);
  var pct=x==null?0:ohProgress(isNic?OH_LUNGS:OH_LIVER,x);
  var ring=document.getElementById(isNic?"nicHealRing":"alcHealRing");
  var lbl=document.getElementById(isNic?"nicHealPct":"alcHealPct");
  if(ring){
    ring.style.strokeDasharray=OH_CIRC.toFixed(2);
    ring.style.strokeDashoffset=(OH_CIRC*(1-pct/100)).toFixed(2);
    ring.style.stroke=x==null?CLR.none:scLerpColor(OH_STOPS,pct/100);
  }
  if(lbl) lbl.textContent=Math.round(pct)+"%";
}
function renderStreaks(){
  if(!document.getElementById("nicTap")) return; /* diary card removed 2026.10.11-e; profile has its own painter */
  [["nicotine","nicDays","nicNum","nicTap","nicPhase"],["alcohol","alcDays","alcNum","alcTap","alcPhase"]].forEach(function(c){
    const key=c[0], s=streakGet(key), days=streakDays(key), started=!!s.lastUse;
    $(c[1]).textContent = !started ? "tap the circle to set your last day"
      : (days===0 ? "fresh start · day 0" : (days+" day"+(days===1?"":"s")+" clean"));
    $(c[2]).textContent = days;
    const btn=$(c[3]), ph=streakPhase(key,days,started);
    btn.classList.remove("ph-red","ph-orange","ph-yellow","ph-green");
    if(ph!=="none") btn.classList.add("ph-"+ph);
    scPaintRing(key, days, started);
    ohPaint(key);
    const pl=$(c[4]);
    if(!started){ pl.textContent=""; }
    else { pl.textContent=PHASE_NAME[key][ph]; pl.style.color=PHASE_INK[ph]; } /* text takes the darker shade, readable on white */
  });
}
/* ---- date picker sheet ---- */
let calKey=null, calSel=null;
let calView = new Date(); calView = new Date(calView.getFullYear(), calView.getMonth(), 1);
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
function openCal(key){
  calKey = key;
  /* 2026.12.10-c: a counter started on the Quit page is running too. Only lastUse was read, so the sheet
     said "Start counter" with 9 days going and tapping it reset them to 0 */
  const t0 = ohStartMs(key), running = t0!=null;
  calSel = running ? dstr(new Date(t0)) : todayStr();
  const d = parseYMD(calSel);
  calView = new Date(d.getFullYear(), d.getMonth(), 1);
  document.getElementById("calSheetTitle").textContent = key==="nicotine" ? "Last day you vaped" : "Last day you drank";
  /* 2026.12.10-b: a running counter can be reset here, back to "–"; setting a date starts it again */
  document.getElementById("calReset").hidden = !running;
  document.getElementById("calSet").textContent = running ? "Save date" : "Start counter";
  paintCal();
  document.getElementById("calSheet").classList.add("open");
}
function closeCal(){ document.getElementById("calSheet").classList.remove("open"); calKey=null; }
function paintCal(){
  const y = calView.getFullYear(), m = calView.getMonth();
  document.getElementById("calTitle").textContent = MONTHS[m] + " " + y;
  const now = new Date(), tY=now.getFullYear(), tM=now.getMonth(), tD=now.getDate();
  const first = new Date(y, m, 1).getDay();
  const dim = new Date(y, m+1, 0).getDate();
  let h = "";
  ["S","M","T","W","T","F","S"].forEach(function(wd){ h += '<span class="calwd">'+wd+'</span>'; });
  for(let i=0;i<first;i++) h += "<span></span>";
  for(let dd=1; dd<=dim; dd++){
    const isFuture = (y>tY) || (y===tY && m>tM) || (y===tY && m===tM && dd>tD);
    const ds = y+"-"+String(m+1).padStart(2,"0")+"-"+String(dd).padStart(2,"0");
    const cls = "calday"+(isFuture?" dis":"")+(ds===calSel?" sel":"")+(!isFuture&&y===tY&&m===tM&&dd===tD?" today":"");
    h += isFuture
      ? '<span class="'+cls+'">'+dd+"</span>"
      : '<button class="'+cls+'" data-d="'+ds+'" aria-label="'+ds+'">'+dd+"</button>";
  }
  document.getElementById("calGrid").innerHTML = h;
  document.getElementById("calNext").classList.toggle("dis", y===tY && m===tM);
}
document.getElementById("calGrid").addEventListener("click", function(e){
  const b = e.target.closest("button.calday"); if(!b) return;
  calSel = b.getAttribute("data-d");
  paintCal();
});
document.getElementById("calPrev").onclick = function(){ calView = new Date(calView.getFullYear(), calView.getMonth()-1, 1); paintCal(); };
document.getElementById("calNext").onclick = function(){
  const n = new Date(), cap = new Date(n.getFullYear(), n.getMonth(), 1);
  const v = new Date(calView.getFullYear(), calView.getMonth()+1, 1);
  if(v <= cap){ calView = v; paintCal(); }
};
document.getElementById("calCancel").onclick = closeCal;
document.getElementById("calReset").onclick = function(){
  const k = calKey; if(!k) return;
  closeCal(); streakSlip(k); /* clears the start: the counter reads "–" until a date is set again */
};
document.getElementById("calScrim").onclick = closeCal;
document.getElementById("calSet").onclick = function(){
  if(!calKey || !calSel) return;
  streakGet(calKey).lastUse = calSel;
  /* 2026.10.11-e: keep the Quit Timeline on the same date — one source of truth.
     2026.12.10-c: same day as the Quit page's start keeps its time of day */
  try{ const cur = qtGet(calKey); if(!(cur && cur.start && String(cur.start).slice(0,10)===calSel)) qtSet(calKey, {start:calSel + QT_DEF[calKey].seedTime}); }catch(e){}
  save(); renderStreaks(); paintPfStreaks(); closeCal();
};
/* slip buttons live inside the streak info sheet */
(function(){
  const ib = document.getElementById("infoBody");
  if(ib) ib.addEventListener("click", function(e){
    const b = e.target.closest("[data-slip]");
    if(b) streakSlip(b.getAttribute("data-slip"));
  });
})();

/* ============ COPY MEAL ============ */
function openCopySheet(meal){
  document.getElementById("copyTitle").textContent = "Copy "+MEAL_LABEL[meal];
  const body = document.getElementById("copyBody");
  /* 2026.12.04-k: two weeks either side of the day you're on, never past today, newest first. It used
     to look back only, so on yesterday you couldn't copy today's dinner, and the empty message said
     nothing was logged for dinner while dinner sat right there on the day you were looking at. */
  const opts = [], vd = viewDate(), td = todayStr();
  for(let i=14;i>=-14;i--){
    if(!i) continue;
    const k = addDays(vd, i);
    if(k > td) continue;
    const dd = S.days[k];
    const items = dd && dd.meals && dd.meals[meal];
    if(items && items.length) opts.push({k, items});
  }
  const ml = MEAL_LABEL[meal].toLowerCase(), here = (((S.days[viewDate()]||{}).meals||{})[meal]||[]).length; /* 2026.12.05-c: reading only, so opening the sheet never saves an empty day */
  const relDay = k => k===td ? "Today" : k===addDays(td, -1) ? "Yesterday" : "";
  body.innerHTML = opts.length ? opts.map(o=>{
    const kc = Math.round(o.items.reduce((a,e)=>a+(+e.cal||0),0)).toLocaleString(); /* 2026.12.04-d: NaN guard, as the meal header */
    const pr = Math.round(o.items.reduce((a,e)=>a+(e.p||0),0));
    const dt = new Date(o.k+"T12:00:00").toLocaleDateString(undefined,{weekday:"short", month:"short", day:"numeric"}), rd = relDay(o.k);
    const lbl = rd ? rd+" · "+dt : dt;
    return `<button class="copyrow" data-k="${o.k}"><span><span class="cd">${lbl}</span><br><span class="cs">${o.items.length} item${o.items.length>1?"s":""}${pr>0?" · "+pr+"g protein":""}</span></span><span class="ck">${kc} kcal</span></button>`;
  }).join("") : `<div class="rangenote">${here ? `This is the only day with ${ml} logged within 2 weeks, so there's no other day to copy from.` : `No ${ml} logged within 2 weeks of this day.`}</div>`;
  body.querySelectorAll(".copyrow").forEach(b=>b.onclick=()=>{
    const src = (S.days[b.dataset.k].meals||{})[meal]||[];
    const dd = day(), k = viewDate(), ids = [];
    if(!dd.meals[meal]) dd.meals[meal] = [];
    src.forEach(e=>{ const ne={...e, id:"e"+Date.now()+Math.random().toString(36).slice(2,8)};
      if(dayOffset===0) ne.t = Date.now(); else delete ne.t; /* fresh stamp when copying into today; backdated copies stay untimed so the tired model and go-tos don't read stale hours (2026.09.24-x) */
      ids.push(ne.id); dd.meals[meal].push(ne); });
    /* no recordMealTime here (2026.09.23-k): backfilling old days must not stamp "now" as his usual eat time */
    save(); renderDiary(); closeCopySheet();
    /* 2026.12.04-d: one tap adds a whole meal, so it gets an Undo like a removed entry */
    showToast("Copied "+ids.length+" item"+(ids.length===1 ? "" : "s")+" to "+MEAL_LABEL[meal], "Undo", ()=>{
      const d2 = S.days[k]; if(!d2 || !d2.meals[meal]) return;
      d2.meals[meal] = d2.meals[meal].filter(e=>!ids.includes(e.id));
      save(); renderDiary();
    });
  });
  document.getElementById("copySheet").classList.add("open");
}
function closeCopySheet(){ document.getElementById("copySheet").classList.remove("open"); }
document.getElementById("copyX").onclick = closeCopySheet;
document.getElementById("copyScrim").onclick = closeCopySheet;

/* ============ CLOSE DAY (2026.09.24-u): day-closeout ritual ============
   One-sentence week highlight + calories/protein compliance + 5-week pace
   projection at today's intake. A day counts via the two numbers that matter. */
function openCloseSheet(){
  const k = viewDate(), d = S.days[k] || emptyDay(), t = totals(k), g = S.goals; /* 2026.12.05-c: reading only (the Close button creates the day) */
  const dg = dayDial(k), mCal = dg.m, tCal = dg.t - dg.xw; /* 2026.12.02-ae: this day's goals */
  const pT = dayMacGoals(k).p||0;
  document.getElementById("closeTitle").textContent = d.closed ? "Day review" : "Close day";
  /* one-sentence highlight: average over up to the last 7 logged days vs target */
  let sum = 0, n = 0;
  for(let i=0;i<45 && n<7;i++){
    const kk = addDays(k, -i), dd = S.days[kk];
    if(dd && MEALS.some(m=>(dd.meals[m]||[]).length)){ sum += totals(kk).cal; n++; }
  }
  let hi, avg = 0;
  if(n>=2 && tCal>0){
    avg = Math.round(sum/n);
    const diff = avg - Math.round(tCal);
    hi = "Averaging <b>"+avg.toLocaleString()+" kcal</b> over your last "+n+" logged days — "+
      (diff===0 ? "right on" : diff>0 ? "<b>"+diff.toLocaleString()+" over</b>" : "<b>"+(-diff).toLocaleString()+" under</b>")+
      " your "+Math.round(tCal).toLocaleString()+" target.";
  } else hi = "Log a few more days and this space will read your week back to you.";
  /* 2026.12.06-o: calories are judged by the one shared on-goal band (goalBand), like the dial, the
     week squares and the weekly review; it had its own 90% rule. A day still open says what's left
     ("135 to go") instead of "Close", which read like the Close day button under it. */
  const xwC = dg.xw; /* 2026.12.02-ad */
  const band = typeof goalBand==="function" ? goalBand(k) : null, f0 = v => Math.round(v).toLocaleString();
  const cs = !(tCal>0) || !band ? ["—",""]
    : t.cal > band.hi ? ["Over",""]
    : t.cal >= band.lo ? ["On goal","met"]
    : band.kind==="cut" ? ["Well under",""]
    : [f0(band.lo - t.cal)+" to go","close"];
  const ps = !(pT>0) ? ["—",""] : t.p >= pT*0.9 ? ["Met","met"] : [Math.round(pT*0.9 - t.p)+" g to go","close"];
  /* where five more weeks like this lead: your weigh-ins' 4-week trend (the same one Progress shows),
     else your recent eating. Never today's partial log: an empty morning once projected −25 lb. */
  let proj = "";
  const tr = typeof trendState==="function" ? trendState() : null;
  const wu = typeof wUnit==="function" ? wUnit() : "lb", wd = v => typeof wDisp==="function" ? wDisp(v) : v;
  if(tr && tr.conf==="solid" && tr.rateWk!=null){
    const lb5 = tr.rateWk*5;
    /* 2026.12.06-p: the weeks the trend really covers (it said "the last 4 weeks" on day 15), in your units */
    const disp2 = Math.abs(lb5) < 0.05 ? "~0" : sgnFix(wd(lb5));
    proj = '<div class="closerow"><span>In 5 weeks<small> at your weigh-ins\u2019 pace</small></span><b>'+disp2+' '+wu+'</b></div>'+
      '<div class="rangenote">Your weight has moved '+sgnFix(wd(tr.rateWk))+' '+wu+' a week over the last '+trendWeeks(tr)+' weeks.</div>';
  } else if(mCal>0 && n>=2){
    const sur = Math.round(avg - (dg.maint || mCal)), lb5 = sur*35/3500; /* 2026.12.04-c: against maintenance, not a cut's goal */
    /* 2026.12.10-a: in your units (it said "lb" to a kg user) */
    proj = '<div class="closerow"><span>In 5 weeks<small> eating like this</small></span><b>'+(Math.abs(lb5) < 0.05 ? "~0" : sgnFix(wd(lb5)))+' '+wu+'</b></div>'+
      '<div class="rangenote">Your recent days average '+sgnInt(sur)+' kcal against maintenance.</div>';
  }
  document.getElementById("closeBody").innerHTML =
    '<div class="closehi">'+hi+'</div>'+
    (tCal>0 ? '<div class="closerow"><span>Calories'+(xwC ? '<small> incl. +'+Math.round(xwC).toLocaleString()+' workout</small>' : '')+'</span><b>'+Math.round(t.cal).toLocaleString()+' / '+Math.round(tCal+xwC).toLocaleString()+'</b><span class="cstat '+cs[1]+'">'+cs[0]+'</span></div>' : "")+
    (pT>0 ? '<div class="closerow"><span>Protein</span><b>'+Math.round(t.p)+' / '+Math.round(pT)+'g</b><span class="cstat '+ps[1]+'">'+ps[0]+'</span></div>' : "")+
    proj+
    '<button class="bigbtn" id="closeConfirm" style="margin-top:12px">'+(d.closed ? "Reopen day" : "Close day")+'</button>';
  document.getElementById("closeConfirm").onclick = ()=>{
    /* 2026.12.10-c: the day this sheet was opened for. Left open past midnight it closed the new, empty day */
    const dd = S.days[k] || (S.days[k] = emptyDay());
    const was = !!dd.closed;
    if(was) delete dd.closed; else dd.closed = Date.now();
    save(); renderDiary(); closeCloseSheet();
    /* 2026.12.06-p: say how the day went ("nice work" showed on a day well under target) */
    const ds = k, b = goalBand(ds), c = totals(ds).cal;
    showToast(was ? "Day reopened" : !b || !(c>0) ? "Day closed" : c < b.lo ? "Day closed — under your target" : c > b.hi ? "Day closed — over your target" : "Day closed — on goal, nice work");
  };
  document.getElementById("closeSheet").classList.add("open");
  paintSigned(document.getElementById("closeSheet"));
}
function closeCloseSheet(){ document.getElementById("closeSheet").classList.remove("open"); }
document.getElementById("closeX").onclick = closeCloseSheet;
document.getElementById("closeScrim").onclick = closeCloseSheet;
document.getElementById("closeDayBtn").onclick = ()=>{ if(viewDate()===todayStr()) openCloseSheet(); };

/* ============ WATER UNITS ============ */
/* Water is stored in fluid oz (d.waterOz holds what older versions logged with bottle taps and what
   the assistant logs); the target stays in glasses internally and is shown as oz (×8). */
const OZ_PER_ML = 0.033814;
/* Water in your units (2026.12.01-l): stored in US fluid ounces (1 fl oz = 29.5735 mL);
   metric users see and type mL, rounded to the nearest 10 mL. */
const ML_PER_FLOZ = 29.5735;
function waterMet(){ return ((S.goals||{}).profile||{}).units==="met"; }
function waterUnit(){ return waterMet() ? "mL" : "oz"; }
function waterNum(oz){ oz = +oz||0; return waterMet() ? Math.round(oz*ML_PER_FLOZ/10)*10 : Math.round(oz*10)/10; }
function waterFmt(oz){ return waterNum(oz).toLocaleString()+" "+waterUnit(); }
function waterToOz(v){ v = +v||0; return waterMet() ? v/ML_PER_FLOZ : v; }
/* Shared photo downscale: file -> small JPEG dataURL (keeps localStorage small) */
function downscalePhoto(file, max, cb){
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = ()=>{
    const scale = Math.min(1, max/Math.max(img.width, img.height));
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(img.width*scale)); cv.height = Math.max(1, Math.round(img.height*scale));
    cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
    URL.revokeObjectURL(url);
    cb(cv.toDataURL("image/jpeg", 0.8));
  };
  img.onerror = ()=>{ URL.revokeObjectURL(url); fuelTell("Couldn't read that photo."); };
  img.src = url;
}
const CAM_SVG = '<svg viewBox="0 0 24 24" fill="none" style="stroke:var(--acc-ink)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-2.5h6L17 8h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.2"/></svg>';
/* 2026.12.04-g: the My bottles sheet is gone: a bottle is a saved drink (Drinks › + › Create new drink, type Water) */

/* ============ ADHERENCE + FATIGUE SCORES ============ */
/* Adherence: % of logged days (last 14) hitting calories within ±10% of goal and
   protein ≥90%. Self-monitoring adherence is the strongest predictor of nutrition
   outcomes — stronger than the specific diet (Burke et al., J Am Diet Assoc 2011). */
function adherenceStats(){
  const goal = goalTotal(), pt = S.goals.protein;
  /* thin reducer over the analytics-engine series — same two hit tests as always */
  const food = adherenceSeries(14).filter(x=>x.foodLogged);
  const hit = food.filter(x=>x.hit).length;
  /* no goals set yet -> no basis for a percentage; the wheel shows "–" */
  const noGoal = !(goal>0 && pt>0);
  /* 2026.12.02-h: why the misses missed, each against that day's own goals, and the run
     of hits you're on (logged days; a day you didn't log doesn't break it) */
  let under = 0, over = 0, pShort = 0, run = 0;
  food.forEach(x=>{
    if(x.hit) return;
    const b = goalBand(x.ds), pg = dayMacGoals(x.ds).p; /* 2026.12.06-j: the shared band */
    if(b && x.cal<b.lo) under++; else if(b && x.cal>b.hi) over++;
    if(pg>0 && x.p<pg*0.9) pShort++;
  });
  for(let i=food.length-1; i>=0 && food[i].hit; i--) run++;
  const pct = (food.length>0 && !noGoal) ? Math.round(hit/food.length*100) : null;
  return {n: food.length, hit, pct, under, over, pShort, run,
    ifHit: pct==null ? null : Math.round((hit+1)/(food.length+1)*100),
    ifMiss: pct==null ? null : Math.round(hit/(food.length+1)*100)};
}
/* Today, live: what it takes for today to count as a hit: calories inside the shared on-goal band
   (goalBand, 2026.12.06-j). Protein is reported alongside, but it has its own count. */
function adherenceToday(){
  const ds = todayStr(), b = goalBand(ds), pg = dayMacGoals(ds).p||0, t = totals(ds);
  if(!b) return null;
  const pNeed = pg*0.9;
  return {g:b.t, lo:b.lo, hi:b.hi, pg, cal:t.cal, p:t.p, calNeed: Math.max(0, b.lo-t.cal), pNeed: pg>0 ? Math.max(0, pNeed-t.p) : 0,
    room: b.hi-t.cal, over: t.cal>b.hi, hit: t.cal>=b.lo && t.cal<=b.hi};
}
/* the band in words, for captions */
const ON_GOAL_TXT = "from maintenance up to 115% of the day's goal on a gain, 90–110% on maintain, and 75–110% of the target on a cut";
/* Where your logged eating is taking you: the average day's balance against maintenance
   over the days adherence counts, as a weekly pace (3,500 kcal ≈ 1 lb), next to the
   plan's pace and, with a weight goal, roughly when you'd get there. */
function adherenceOutlook(){
  const m = +S.goals.maintenance||0; if(!(m>0)) return null;
  const food = adherenceSeries(14).filter(x=>x.foodLogged && x.cal>=Math.max(800, m*0.5)); /* skip half-logged days, like the weight outlook */
  if(food.length<3) return {n:food.length};
  const bal = food.reduce((a,x)=>a+x.cal, 0)/food.length - m;
  const rate = bal*7/KCAL_PER_LB, plan = (typeof effSurplus==="function" ? effSurplus() : (+S.goals.surplus||0))*7/KCAL_PER_LB; /* 2026.12.04-c: after the calorie floor */
  const o = {n:food.length, bal, rate, plan};
  try{
    const c = typeof wgCore==="function" ? wgCore() : null;
    if(c && c.set && c.cur>0 && !c.reached && c.need && Math.sign(rate)===c.need && Math.abs(rate)>=0.05){
      o.goal = c.g; o.weeks = Math.ceil(Math.abs(c.toGo)/Math.abs(rate));
      o.eta = new Date(addDays(todayStr(), o.weeks*7)+"T12:00:00").toLocaleDateString(undefined, {month:"short", day:"numeric"});
    }
  }catch(e){}
  return o;
}
/* ============ FOOD FATIGUE + BLOAT — "how will I feel" predictions ============
   Both are predictions from what was LOGGED today (meals, water, alcohol) — the
   old training-load fatigue model was retired in 2026.09.18-az.
   FOOD FATIGUE 0-100 (higher = more drained):
   - Glycemic crash: glucose spikes silence orexin/hypocretin wakefulness neurons
     (Burdakov et al., J Neurosci 2005; Neuron 2006); amino acids blunt the effect
     (Karnani et al. 2011). Carb-heavy + protein-light meals hit hardest.
   - Serotonin tilt: carb-rich, protein-poor meals raise brain tryptophan/serotonin
     (Wurtman, MIT) — weighted lightly, since it needs very little protein to show.
   - Meal size: big meals trigger postprandial "rest and digest" sleepiness.
   - Hydration: ~1.5% dehydration brings fatigue and mood dips (Ganio et al. 2011,
     men; Armstrong et al. 2012, women).
   - Under-fueling: low energy availability drains energy (RED-S / Mountjoy et al.).
   - Alcohol: fragments sleep architecture (Parr et al. 2014) — the drag lands next day.
   BLOAT 0-100 (higher = more bloated):
   - Sodium: high-sodium diets raised bloating risk 27%; potassium helps excrete
     sodium (Peng et al., Am J Gastroenterol 2019 — DASH-Sodium re-analysis).
   - Fiber spike: high-fiber diets raised bloating risk 41% — gut bacteria ferment
     sudden extra fiber into gas (same trial).
   - Sugars, big/fatty meals (slow stomach emptying), low water, alcohol. */
function mealMacros(ds){
  const d = S.days[ds] || {meals:{}};
  const out = {};
  MEALS.forEach(m=>{
    const t = {cal:0,p:0,c:0,f:0,fiber:0,sugars:0,sodium:0,pot:0};
    (d.meals[m]||[]).forEach(e=>{
      t.cal+=+e.cal||0; t.p+=+e.p||0; t.c+=+e.c||0; t.f+=+e.f||0; /* 2026.12.04-d: numbers, as totals() reads them */
      (e.nutrs||[]).forEach(x=>{
        const n = canonNutr(x.n), u = String(x.u||"").toLowerCase();
        const mg = u==="g" ? nAmt(x)*1000 : u==="mcg" ? nAmt(x)/1000 : nAmt(x);
        if(n==="Fiber") t.fiber += mg/1000;
        else if(n==="Sugars"||n==="Added Sugars") t.sugars += mg/1000;
        else if(n==="Sodium") t.sodium += mg;
        else if(n==="Potassium") t.pot += mg;
      });
    });
    out[m]=t;
  });
  return out;
}
/* ============ TIRED LEVEL — "how tired do you feel" estimate ============
   Rebuilt 2026.09.23-a (research pass): the workout input is gone. This app has
   no training logging, so a dead input was pretending to move the number. The
   model is now food data + time of day only, per the evidence:
   - Base 30 (neutral), clamped 0-100, mapped to 5 levels:
     1 Wired / 2 Up / 3 Even / 4 Drowsy / 5 Drained. No % number on the chip.
   - MISSING DATA DEFAULTS TO FINE, never to tired. Sleep debt is the dominant
     tiredness input in the literature (Van Dongen et al. 2003, 14-day dose
     response) but the app has no sleep logging yet, so it contributes 0 until
     sleep data exists. A missing log is not evidence of no sleep.
   - Time of day: the ~1-3pm alertness trough is endogenous — it shows up even
     if you skip lunch entirely (Monk et al. constant-routine work), so it is
     normal, not a problem. Tails into 3-4pm. Late-night (22-1h) and
     early-morning (4-7h) hours are the other low points of the alertness cycle.
   - Food: the most recent meal within a ~2h window moves it two ways. A
     carb-dominant meal quiets the orexin wakefulness neurons (Burdakov et al.
     2005/2006); protein/fiber blunts it, partly via the tryptophan-serotonin
     route (Wurtman). Separately, a big recent meal adds drowsiness on its own:
     larger solid meals shorten sleep-onset latency vs. smaller ones or water
     (Wells et al. 1997). Water clearly under target late in the day counts too
     (~1.5% dehydration brings fatigue, Ganio et al. 2011). Yesterday's drinks —
     and this morning's, which are really last night's — weighted
     dose-dependently (Ebrahim et al. 2013; Penning et al. 2012). Running far
     under the calorie goal into the afternoon counts as its own signal.
   - What does NOT move it: total carbs, nicotine, bloat. */
/* ============ SCALED TO YOU (2026.12.02-h) ============
   The fatigue and bloat scores used one-size numbers. Two now follow your profile:
   - Alcohol: the same drink raises blood alcohol more in a lighter body, and more in
     women (Widmark's body-water ratio r ≈ 0.68 men, 0.55 women; Widmark 1932, Watson
     1981). Points scale against an 80 kg man, clamped 0.7–1.6×.
   - "Big meal": 35% of your maintenance (≈900 kcal at 2,600), so a 4,000 kcal bulk
     isn't flagged for normal meals and a smaller eater isn't missed. */
function scoreBodyKg(){
  let lb = 0;
  try{ lb = typeof goalWeight==="function" ? goalWeight().lb : 0; }catch(e){}
  if(!(lb>0)) lb = +((S.goals||{}).profile||{}).weightLb || 0;
  return lb>0 ? lb*0.45359237 : 0;
}
function alcBodyFactor(){
  const p = (S.goals||{}).profile||{}, kg = scoreBodyKg();
  if(!(kg>0)) return 1;
  const r = (p.sex==="f" || p.sex==="female") ? 0.55 : 0.68;
  return Math.max(0.7, Math.min(1.6, (0.68*80)/(r*kg)));
}
function bigMealKcal(){ const m = +(S.goals||{}).maintenance||0; return m>0 ? Math.max(700, m*0.35) : 900; }
/* Caffeine in the log: coffee, tea, energy drinks, pre-workout, caffeine pills. Uses the
   label's caffeine (mg) when there is one. */
const CAF_RE = /coffee|espresso|latte|americano|cappuccino|macchiato|cold brew|energy drink|red bull|monster|celsius|pre.?workout|preworkout|caffeine|matcha|\btea\b|\bcola\b|\bcoke\b|pepsi|mountain dew|guarana|ghost energy|c4\b/i;
/* 2026.12.04-f: every entry gets a number now: the label's, the one saved on the drink, or a typical
   amount for its name and size (drinkCaf, js/drinks.js; est = typical) */
function cafEntries(ds){
  const d = (S.days||{})[ds] || {}, out = [];
  MEALS.forEach(m=>((d.meals||{})[m]||[]).forEach(e=>{
    if(typeof drinkCaf==="function"){ const c = drinkCaf(e); if(c && c.mg>0) out.push({n:String(e.n||""), t:+e.t||0, mg:c.mg, est:c.est, m}); return; }
    const n = String(e.n||"");
    if(!CAF_RE.test(n) || /decaf|caffeine.?free|herbal|chamomile|peppermint/i.test(n)) return;
    let mg = 0; (e.nutrs||[]).forEach(x=>{ if(/caffeine/i.test(x.n||"")){ const u = String(x.u||"").toLowerCase(); mg += u==="g" ? nAmt(x)*1000 : nAmt(x); } });
    out.push({n, t:+e.t||0, mg: mg>0 ? Math.round(mg) : null});
  }));
  return out;
}
/* too close to bed for its size: a coffee within 8.8 h, a big dose within 13.2 h (js/drinks.js) */
function cafLate(c, ds){
  if(!(c && c.t>0)) return false;
  if(typeof dkBed!=="function") return new Date(c.t).getHours()>=15;
  const h = dkCutH(+c.mg||100); return h>0 && c.t > dkBedMs(ds, dkBed(ds)) - h*3600e3;
}
const fmtHr = ms => { const d = new Date(ms); return fmtClock(d.getHours()*60+d.getMinutes()); };

/* Fatigue estimate — 2026.09.25-e: pure consumption. Jay's call, and he's right:
   no sleep, no body-clock — every point comes from something consumed (or not
   consumed): alcohol, meal size and composition, sugar, caffeine, water, total calories.
   Time-of-day only gates signals that need the day to unfold (hydration,
   under-fueling); it never adds points on its own.
   2026.12.02-h: reads the day you're looking at (a past day is read as of 9 pm), counts
   drinks from your food log as water, scales alcohol and meal size to you, adds caffeine
   (a lift for a few hours: McLellan 2016 review; late caffeine costs sleep: Drake 2013)
   and a run of under-fueled days (low energy availability: IOC RED-S, Mountjoy 2018),
   and says what's coming (ahead). */
function tiredLevel(ds){
  ds = ds || todayStr();
  const d = S.days[ds] || {};
  const cap1 = s => s.charAt(0).toUpperCase()+s.slice(1);
  let pts = 30; const why = [], ahead = [];
  const live = ds===todayStr(), now = new Date();
  if(ds>todayStr()) return {score:30, level:2, label:"Steady", why, ahead, live:false};
  const hr = live ? now.getHours() : 21;
  const nowMs = live ? Date.now() : new Date(ds+"T21:00:00").getTime();
  /* hydration: only a genuine deficit, late in the day — bottles plus drinks you logged */
  const w = waterCalc(ds), fl = fluidOz(ds);
  if(w.target>0 && !w.unset){
    const woz = w.target*8, wr = fl/woz;
    if(hr>=14){
      if(wr<0.5){ pts+=8; why.push("Water is under half your target ("+waterFmt(fl)+" of "+waterFmt(woz)+") and it's past 2pm — even ~1.5% dehydration brings on fatigue (Ganio et al. 2011)."); }
      else if(wr<0.8){ pts+=4; why.push("Water is at "+Math.round(wr*100)+"% of target this afternoon — mild dehydration drags energy down."); }
    }
    if(live && hr>=10 && hr<20 && wr<1) ahead.push(waterFmt(Math.round(woz-fl))+" of water to go"+(w.adds.length ? " (your target is up "+waterFmt(Math.round(w.adds.reduce((a,x)=>a+x.ml,0)/HY_ML_OZ))+" today for "+w.adds.map(a=>a.label).join(" and ")+")" : "")+". Spread it out before evening so it doesn't wake you at night.");
  }
  /* most recent meal: transient, two separate food mechanisms.
     2026.09.23-e: meal times are LEARNED from Jay's own logs now (mealTimes),
     falling back to typical times until 3+ logs exist for a meal. */
  const MEAL_AT = {breakfast:8, lunch:12.5, dinner:18.5};
  const wtired = dayType(ds)==="work"; /* 2026.09.27-b: fatigue uses that day's schedule */
  ["breakfast","lunch","dinner"].forEach(m=>{
    const s = mealTimeStats(m, wtired);
    if(s.n>=3) MEAL_AT[m] = s.avg/60;
  });
  const mm = mealMacros(ds);
  let lastM = null, lastAt = -1;
  /* 2026.09.23-l: actual log times beat averages — an off-schedule meal was
     invisible to the recency check (5pm dinner vs 6:30pm average). */
  ["dinner","lunch","breakfast"].forEach(m=>{
    ((d.meals||{})[m]||[]).forEach(e=>{
      if(e.t && e.t<=nowMs && nowMs-e.t<2*3600e3){
        const dt = new Date(e.t), h = dt.getHours()+dt.getMinutes()/60;
        if(h>lastAt){ lastAt=h; lastM=m; }
      }
    });
  });
  if(!lastM){
    /* entries logged before timestamps existed: fall back to learned averages */
    ["dinner","lunch","breakfast"].forEach(m=>{
      if(mm[m].cal>=200 && MEAL_AT[m]<=hr && MEAL_AT[m]>lastAt){ lastAt = MEAL_AT[m]; lastM = m; }
    });
  }
  const big = bigMealKcal(), hearty = Math.round(big*0.72);
  if(lastM && (hr-lastAt)<2){
    const x = mm[lastM];
    const carbFrac = x.cal>0 ? (x.c*4)/x.cal : 0;
    const netC = Math.max(0, x.c-x.fiber);
    if(carbFrac>=0.6 && netC>=40){
      const blunted = x.p>=20 || x.fiber>=8;
      pts += blunted ? 4 : 8;
      why.push(cap1(lastM)+" was carb-dominant ("+Math.round(netC)+"g net carbs)"+(blunted?" but the protein/fiber blunts the dip":"")+" — glucose quiets the brain's orexin wakefulness neurons for an hour or two (Burdakov et al. 2005, 2006).");
    }
    if(x.cal>=big || x.f>=40){
      pts+=6;
      why.push(cap1(lastM)+" was a big meal for you ("+Math.round(x.cal).toLocaleString()+" kcal, over a third of your day) — larger solid meals pull sleepiness up with them, whatever the macros (Wells et al. 1997).");
    }
    else if(x.cal>=hearty){
      pts+=3;
      why.push(cap1(lastM)+" was a hearty one ("+Math.round(x.cal).toLocaleString()+" kcal) — even a moderately big meal deepens the post-meal dip.");
    }
    /* sugar crash: the "sugar rush" is a myth — sugar lowers alertness and
       raises fatigue within the hour (Mantantzis et al. 2019 meta-analysis) */
    if((x.sugars||0)>=60){
      pts+=4;
      why.push(cap1(lastM)+" carried "+Math.round(x.sugars)+"g sugar — past ~60g the crash outweighs the lift, and fatigue climbs within the hour.");
    }
  }
  /* meal rhythm — 2026.09.23-e: running way past YOUR usual meal time drags
     energy down. Only fires with 5+ logged days for that meal and only when
     the meal is still unlogged today; missing data stays neutral. */
  let overdue = null;
  if(live) ["breakfast","lunch","dinner"].forEach(m=>{
    const s = mealTimeStats(m, wtired);
    if(s.n>=5 && (mm[m]||{cal:0}).cal<=0){ /* "unlogged" means nothing logged — matches the now-marker */
      const late = hr - s.avg/60;
      if(late>=1.5 && (!overdue || late>overdue.late)) overdue = {m, late, at:s.avg};
    }
  });
  if(overdue){
    pts += 4;
    why.push(cap1(overdue.m)+" is overdue — you usually eat around "+fmtClock(overdue.at)+
      ", and running past your own rhythm drags energy down.");
  }
  /* caffeine: a lift for a few hours after it (McLellan et al. 2016 review), and late
     caffeine costs that night's sleep (400 mg even 6 h before bed cut sleep by over an
     hour: Drake et al. 2013) — which shows up the next morning. Timed entries only. */
  const caf = cafEntries(ds).filter(c=>c.t>0 && c.t<=nowMs);
  const recentCaf = caf.filter(c=>nowMs-c.t < 4*3600e3).pop();
  if(live && recentCaf){
    pts -= 5;
    why.push(recentCaf.n+" at "+fmtHr(recentCaf.t)+" is still working — caffeine lifts alertness for a few hours (McLellan et al. 2016).");
  }
  /* 2026.12.04-f: "late" is measured from your bedtime and the dose (Gardiner et al. 2023: a coffee
     8.8 h before bed, a pre-workout 13.2 h; about 45 min of sleep lost), not a fixed 3 pm */
  const lateCaf = caf.filter(c=>cafLate(c, ds)).pop();
  if(live && lateCaf) ahead.push(lateCaf.n+" at "+fmtHr(lateCaf.t)+" can cut tonight's sleep — caffeine that close to bed costs about 45 minutes (Gardiner et al. 2023) — and short sleep is the biggest driver of next-day tiredness.");
  if(live && hr<12){
    const yd0 = addDays(ds,-1), yLate = cafEntries(yd0).filter(c=>cafLate(c, yd0)).pop();
    if(yLate){ pts += 4; why.push(yLate.n+" at "+fmtHr(yLate.t)+" yesterday — late caffeine costs sleep (Gardiner et al. 2023), and that shows up this morning."); }
  }
  /* yesterday's alcohol — and this morning's, which is really last night's.
     2026.09.25-d: two fixes. (1) Morning-after logging: drinks logged today
     before noon count as last night's (max of the two days, never summed, so
     no double count). (2) Weight: the old term was capped at 9 pts ("light"),
     but dose-dependent next-day fatigue after evening drinking is well
     established (Ebrahim et al. 2013 meta-analysis; Roehrs & Roth 2001;
     Penning et al. 2012) — 3 std drinks now move it ~15 pts instead of 9.
     2026.12.02-h: scaled to your body (Widmark). */
  const af = alcBodyFactor(), sized = af>=1.1 ? " (hits harder at your size)" : "";
  const yd = addDays(ds,-1);
  const yStd = isLocked(yd) ? 0 : alcData(S.days[yd]||{}).std, tStd = alcData(d).std; /* 2026.10.09-h: locked days are neutral — skip their alcohol */
  const yalc = Math.max(yStd, hr<12 ? tStd : 0);
  if(yalc>0){
    const p = Math.min(22, Math.round(yalc*5*af));
    pts+=p;
    why.push(Math.round(yalc)+" drink"+(Math.round(yalc)===1?"":"s")+" "+(hr<12&&tStd>yStd?"last night":"yesterday")+sized+" — next-day fatigue runs dose-dependent with evening drinking (Ebrahim et al. 2013).");
  }
  /* today's alcohol: a sedative in its own right, dose-dependent
     (Roehrs & Roth 2001). Mutually exclusive with the morning-after term
     above, so nothing double-counts. */
  if(hr>=12 && tStd>0){
    const p = Math.min(15, Math.round(tStd*4*af));
    pts+=p;
    why.push(Math.round(tStd)+" drink"+(Math.round(tStd)===1?"":"s")+" today"+sized+" — alcohol is a sedative; it drags energy down directly, more with every drink.");
    if(live) ahead.push("Tomorrow morning: "+Math.round(tStd)+" drink"+(Math.round(tStd)===1?"":"s")+" tonight usually means a heavier start, more with every drink (Ebrahim et al. 2013).");
  }
  /* under-fueling — 2026.09.25-d: the old model ignored total calories, but
     running on fumes into the afternoon is tiring on its own (Jay's own
     observation: eating after an 889-kcal day pulled his energy back up).
     Only fires on days with food actually logged — a blank log is missing
     data, never evidence. 2026.12.02-h: against that day's own goal. */
  const goal = dayGoal(ds);
  if(hr>=15){
    const ateToday = FOOD_MEALS.some(m=>((d.meals||{})[m]||[]).length>0);
    if(goal>0 && ateToday){
      let eaten = 0;
      FOOD_MEALS.forEach(m=>{ eaten += (mm[m]||{cal:0}).cal; });
      const ratio = eaten/goal;
      if(ratio<0.33){ pts+=10; why.push("Only "+Math.round(eaten).toLocaleString()+" kcal so far ("+Math.round(ratio*100)+"% of your goal) — running on fumes drags energy down on its own."); }
      else if(ratio<0.5){ pts+=6; why.push("At "+Math.round(ratio*100)+"% of your calorie goal by "+fmtClock(hr*60)+" — an under-fueled afternoon feels heavier than a fed one."); }
    }
  }
  /* several days running under: low energy availability builds a drag across days
     (IOC RED-S consensus, Mountjoy et al. 2018). The last 3 finished days with a real
     log (800+ kcal and half your maintenance, so a half-logged day isn't read as fasting). */
  const m0 = +S.goals.maintenance||0, lowDays = [];
  for(let i=1; i<=3; i++){
    const k = addDays(ds,-i); if(isLocked(k)) continue;
    const c = totals(k).cal, g = dayGoal(k);
    if(g>0 && c>=Math.max(800, m0*0.5)) lowDays.push(c/g);
  }
  if(lowDays.length>=2){
    const avg = lowDays.reduce((a,v)=>a+v,0)/lowDays.length;
    if(avg<0.8){ pts+=6; why.push("You've averaged "+Math.round(avg*100)+"% of your calorie goal over the last "+lowDays.length+" days — running under for days builds a drag of its own (low energy availability, Mountjoy et al. 2018)."); }
  }
  const score = Math.max(0, Math.min(100, Math.round(pts)));
  const level = score<=19?1:score<=39?2:score<=59?3:score<=79?4:5;
  return {score, level, label:["","Fresh","Steady","Fading","Heavy","Drained"][level], why, ahead, live};
}
/* BLOAT 0-100. 2026.12.02-h: reads the day you're looking at (its own 7-day fiber
   baseline), counts drinks from your log as water, adds carbonation, sugar alcohols,
   a fiber supplement without its water and a creatine loading dose, scales "big meal"
   to you, and looks ahead to tomorrow's scale. */
const BLOAT_POLYOL_RE = /sugar alcohol|erythritol|sorbitol|xylitol|maltitol|mannitol|isomalt|lactitol/i;
function bloatScore(ds){
  ds = ds || todayStr();
  const mm = mealMacros(ds), d = S.days[ds] || {waterOz:0};
  let sodium=0, fiber=0, sugars=0, pot=0, big=0, bigFat=0, logged=false;
  MEALS.forEach(m=>{ const x=mm[m]; sodium+=x.sodium; fiber+=x.fiber; sugars+=x.sugars; pot+=x.pot;
    big=Math.max(big,x.cal); bigFat=Math.max(bigFat,x.f); if(x.cal>0) logged=true; });
  if(!logged) return {score:null, why:[], ahead:[], label:"–"};
  let pts = 0; const why = [], ahead = [];
  const hy = hyDay(ds), live = ds===todayStr();
  if(sodium>=3500){ pts+=30; why.push(Math.round(sodium).toLocaleString()+"mg sodium — high salt drives water retention and bloating (high-sodium diets raised bloating risk 27%: Peng et al. 2019)."); }
  else if(sodium>=2300){ pts+=16; why.push(Math.round(sodium).toLocaleString()+"mg sodium is over the 2,300mg daily value — expect some water retention."); }
  else if(sodium>=1500){ pts+=7; why.push("Sodium is climbing ("+Math.round(sodium).toLocaleString()+"mg) — watch it if the next meal is salty."); }
  if(pot>=3500 && sodium>=2300){ pts-=8; why.push("Good potassium ("+Math.round(pot).toLocaleString()+"mg) helps flush sodium — blunting the bloat."); }
  /* your usual fiber and sodium: the 7 days before this one */
  let fsum=0, fn=0, nasum=0, nan=0;
  for(let i=1;i<=7;i++){
    const k=addDays(ds,-i); if(isLocked(k)) continue; /* 2026.10.08-f */
    if(!S.days[k]) continue;
    const t = mealMacros(k); let f=0, na=0, c=0;
    MEALS.forEach(m=>{ f+=t[m].fiber; na+=t[m].sodium; c+=t[m].cal; });
    if(f>0){ fsum+=f; fn++; }
    if(na>0 && c>=800){ nasum+=na; nan++; }
  }
  const favg = fn>0 ? fsum/fn : 0;
  if(favg>=5 && fiber>=20 && fiber>favg*1.5){ pts+=25; why.push("Fiber jumped to "+Math.round(fiber)+"g vs your usual "+Math.round(favg)+"g — gut bacteria ferment the sudden extra fiber into gas."); ahead.push("Gas from a fiber jump eases as your gut adapts. Raising fiber a little at a time over a couple of weeks avoids it."); }
  else if(fiber>=40){ pts+=12; why.push("Very high-fiber day ("+Math.round(fiber)+"g) — healthy, but gas-producing."); }
  if(sugars>=75){ pts+=14; why.push(Math.round(sugars)+"g sugar — excess sugar ferments in the gut and adds gas."); }
  else if(sugars>=50){ pts+=7; why.push(Math.round(sugars)+"g sugar — a mild gas risk."); }
  /* sugar alcohols (protein bars, "sugar-free" sweets) ferment in the gut */
  let polyol = 0;
  MEALS.forEach(m=>((d.meals||{})[m]||[]).forEach(e=>(e.nutrs||[]).forEach(x=>{
    if(BLOAT_POLYOL_RE.test(x.n||"")){ const u = String(x.u||"").toLowerCase(); polyol += u==="mg" ? x.amt/1000 : +x.amt||0; }
  })));
  if(polyol>=15){ pts+=10; why.push(Math.round(polyol)+"g sugar alcohols — in amounts like this they commonly cause gas and bloating."); }
  else if(polyol>=8){ pts+=5; why.push(Math.round(polyol)+"g sugar alcohols — some people get gas from this much."); }
  const bm = bigMealKcal();
  if(big>=bm || bigFat>=40){ pts+=14; why.push("Big"+(bigFat>=40?", fatty":"")+" meal for you ("+Math.round(big).toLocaleString()+" kcal) — fat slows stomach emptying, so the fullness lingers."); }
  else if(big>=bm*0.72){ pts+=7; why.push("Hearty meal ("+Math.round(big).toLocaleString()+" kcal) — some fullness expected."); }
  if(hy.fizz.length){ pts+=5; why.push("Carbonated drink"+(hy.fizz.length>1?"s":"")+" ("+hy.fizz.slice(0,2).join(", ")+") — the bubbles are swallowed gas."); }
  const w = waterCalc(ds), fl = fluidOz(ds), wr = w.target>0 ? fl/(w.target*8) : 1;
  if(w.target>0 && wr<0.75){ pts+=10; why.push("Behind on water ("+Math.round(wr*100)+"% of target) — when you're dry the body holds onto water, adding to the puff."); }
  if(hy.fiberN>0 && w.target>0 && wr<0.5){ pts+=6; why.push(hy.fiberNames[0]+" without much water — fiber supplements need a full glass per dose, or they thicken in the gut."); }
  /* creatine: 10 g at once upset stomachs far more often than 2 × 5 g (Ostojic & Ahmetovic 2008) */
  let cre = 0;
  MEALS.forEach(m=>((d.meals||{})[m]||[]).forEach(e=>{
    let g = 0; (e.nutrs||[]).forEach(x=>{ if(canonNutr(x.n)==="Creatine"){ const u = String(x.u||"").toLowerCase(); g += u==="mg" ? x.amt/1000 : +x.amt||0; } });
    if(!(g>0) && /creatine/i.test(e.n||"") && +e.g>0) g = e.g*(+e.qty||1);
    cre += g;
  }));
  if(cre>=10){ pts+=6; why.push(Math.round(cre)+"g creatine today — 10 g at once upset stomachs far more than two 5 g doses (Ostojic & Ahmetovic 2008). 3–5 g a day is the usual dose."); }
  const alc = alcData(d).std;
  if(alc>0){ pts+=5; why.push("Alcohol irritates the gut lining — a small extra bloat nudge."); }
  /* tomorrow's scale: salt above your usual holds water. Isotonic body water carries
     ~140 mmol (≈3.2 g) of sodium per litre, so extra sodium can hold up to ~1 L per 3.2 g
     until the kidneys clear it, usually over a day or two. "Up to": most is cleared. */
  const naUsual = nan>=3 ? nasum/nan : 0;
  if(naUsual>0 && sodium>=2300 && sodium-naUsual>=1000){
    const lb = (sodium-naUsual)/3220*2.2046;
    const wDsp = typeof wDisp==="function" ? wDisp(lb).toFixed(1)+" "+wUnit() : lb.toFixed(1)+" lb";
    ahead.push((live ? "Tomorrow's weigh-in" : "The next weigh-in")+": "+Math.round(sodium-naUsual).toLocaleString()+" mg more salt than your usual "+Math.round(naUsual).toLocaleString()+" mg can hold up to "+wDsp+" of water. It clears in a day or two, so it isn't fat.");
  }
  if(live && w.target>0 && wr<0.75) ahead.push("Catching up on water helps the puff ease off: "+waterFmt(Math.round(w.target*8-fl))+" to go.");
  const score = Math.max(0, Math.min(100, Math.round(pts)));
  return {score, why, ahead, label: score<=25?"Comfortable":score<=50?"Full":score<=75?"Bloated":"Very bloated"};
}
/* ============ SHEET LAYOUT (2026.12.02-p) ============
   Every sheet uses the Training sheet's layout: one line on what it means, the numbers as a
   grid of squares (label, value, thin bar, one line why; tap a square for the whole line),
   the reasons as short cards, and the detail folded underneath. Where a sheet covers more
   than one thing, squares on top work as tabs. */
const uiTone = v => v>=75 ? "hi" : v>=50 ? "mid" : "lo";
function uiSq(label, val, pct, why, o){
  o = o || {};
  const tone = o.tone!=null ? o.tone : pct==null ? "" : uiTone(pct);
  return `<div class="wosq${o.wide ? " wide" : ""}${o.none ? " wonone" : ""}"${o.title ? ` title="${esc(o.title)}"` : ""}><span>${esc(label)}</span><b class="${tone}">${val}</b>`
    + (pct==null ? "" : `<i class="sqbar"><u class="${tone}" style="width:${Math.max(3, Math.min(100, Math.round(pct)))}%"></u></i>`)
    + (why ? `<em>${why}</em>` : "") + `</div>`;
}
const uiSqs = a => `<div class="wosqs">${a.filter(Boolean).join("")}</div>`;
function uiFold(label, meta, body, open){
  return `<details class="wofold"${open ? " open" : ""}><summary><span>${label}</span>${meta ? `<em>${meta}</em>` : ""}</summary><div class="wofold-b">${body}</div></details>`;
}
const uiCap = h => `<p class="wocap">${h}</p>`;
const uiSub = t => `<div class="wosub">${t}</div>`;
const uiSrc = (h, label) => `<details class="isrc"><summary>${label||"Research and sources"}</summary><div class="irow">${h}</div></details>`;
/* reasons: "what — why" becomes a card with the what in bold and the why clipped to two lines */
function uiFacts(list, mark){
  if(!list || !list.length) return "";
  return `<div class="wofacts">` + list.map(s=>{
    let head = s, rest = "";
    const d = s.indexOf(" — "), p = s.indexOf(". ");
    if(d>0){ head = s.slice(0, d); rest = s.slice(d+3); }
    else if(p>0 && p<s.length-3){ head = s.slice(0, p+1); rest = s.slice(p+2); }
    rest = rest.trim(); rest = rest.charAt(0).toUpperCase()+rest.slice(1);
    return `<div class="wosq wofact${mark ? " "+mark : ""}"><b>${esc(head.trim())}</b>${rest.trim() ? `<em>${esc(rest.trim())}</em>` : ""}</div>`;
  }).join("") + `</div>`;
}
/* tabs: [{k, label, val, sub, tone, body}], the squares on top pick the pane */
function uiTabs(tabs, cur){
  return `<div class="wotiles" role="group">` + tabs.map(t=>`<button type="button" class="wotile${t.k===cur ? " on" : ""}" data-wotab="${t.k}" aria-pressed="${t.k===cur}"><span>${t.label}</span><b class="${t.tone||""}">${t.val}</b><small>${t.sub||""}</small></button>`).join("") + `</div>`
    + `<div class="wopanes" data-tab="${cur}">` + tabs.map(t=>`<section class="wopane${t.k===cur ? " on" : ""}" data-pane="${t.k}">${t.body}</section>`).join("") + `</div>`;
}

/* ============ SCORE SHEETS (2026.12.02-h): each wheel opens its own sheet ============
   2026.12.02-p: squares and cards instead of a wall of bullet points. */
function scoreDayLbl(ds){ return ds===todayStr() ? "today" : ds===addDays(todayStr(),-1) ? "yesterday" : new Date(ds+"T12:00:00").toLocaleDateString(undefined,{weekday:"short", month:"short", day:"numeric"}); }
function adhSectionHTML(){
  const a = adherenceStats(), td = adherenceToday(), o = adherenceOutlook(), wu = typeof wUnit==="function" ? wUnit() : "lb";
  const pace = v => sgnFix(typeof wDisp==="function" ? wDisp(v) : v)+" "+wu+"/wk";
  const cap = uiCap(`<b>Adherence</b>: logged days whose calories landed on goal: ${ON_GOAL_TXT}. The same count as This week and Consistency on Progress.`);
  if(a.pct===null) return cap + `<div class="woempty">No logged days in the last 2 weeks yet. Log meals and this fills in.</div>`;
  const kc = v => Math.round(v).toLocaleString();
  const sq = [uiSq("Last 14 days", a.pct+"%", a.pct, a.hit+" of "+a.n+" logged days hit")];
  if(td){
    if(td.hit) sq.push(uiSq("Today", "Counts ✓", 100, "Today counts already ✓ — stay under "+kc(td.hi)+" kcal to keep it."+(td.pNeed>0 ? " "+Math.round(td.pNeed)+" g protein still to go." : "")));
    else if(td.over) sq.push(uiSq("Today", "Over", 0, "Today is past "+kc(td.hi)+" kcal, so it won't count. Tomorrow's a fresh one."));
    else sq.push(uiSq("Today needs", kc(td.calNeed)+"<small> kcal</small>", null, kc(td.calNeed)+" kcal more and today counts (stay under "+kc(td.hi)+" kcal)."+(td.pNeed>0 ? " Protein: "+Math.round(td.pNeed)+" g to go." : "")));
  }
  if(a.run>=2) sq.push(uiSq("In a row", a.run+"<small> days</small>", null, a.run+" hits in a row. Keep it going."));
  sq.push(uiSq("Next day", a.ifHit+"%<small> or "+a.ifMiss+"%</small>", null, "if your next logged day hits, or misses"));
  if(o && o.rate!=null) sq.push(uiSq("Your pace", pace(o.rate), null, "plan "+pace(o.plan)));
  let h = cap + uiSqs(sq);
  const miss = [a.under ? a.under+" under your calories" : "", a.over ? a.over+" over" : "", a.pShort ? a.pShort+" short on protein" : ""].filter(Boolean);
  if(miss.length) h += `<div class="wowhy womiss">Misses: ${miss.join(" · ")}.${a.under>a.over && goalPhase()!=="maintain" ? " On a "+PHASE_LABEL[goalPhase()].toLowerCase()+", coming in under is what slows the gain." : ""}</div>`;
  let head = `<div class="irow">Hit your next logged day and it reads <b>${a.ifHit}%</b>; miss it and it's ${a.ifMiss}%.</div>`;
  if(o && o.rate!=null){
    head += `<div class="irow">Your logged days average ${sgnInt(o.bal)} kcal vs maintenance: about <b>${pace(o.rate)}</b>, vs your plan's ${pace(o.plan)}.</div>`;
    if(o.weeks) head += `<div class="irow">At that pace you'd reach ${typeof wDisp==="function" ? wDisp(o.goal) : o.goal} ${wu} in about ${o.weeks} week${o.weeks>1?"s":""} (around ${o.eta}). Your weigh-ins are the real check.</div>`;
  } else if(o) head += `<div class="irow">${3-o.n} more fully logged day${3-o.n>1?"s":""} and this shows where your eating is taking your weight.</div>`;
  h += uiFold("Where it's heading", o && o.rate!=null ? pace(o.rate) : "", head, false);
  h += uiSrc("Sticking to the plan predicts results better than the plan itself (Burke et al. 2011).");
  return h;
}
const fatTone = lv => lv<=2 ? "hi" : lv===3 ? "mid" : "lo";
/* a 0–100 "goodness" value → 0..1 on the colour scale, so a smooth colour never crosses its square's
   band: under lo stays red to orange, lo–hi yellow, hi and up green (uiTone uses 50 and 75) */
function toneFrac(v, lo, hi){
  v = Math.max(0, Math.min(100, +v||0));
  return v>=hi ? .8 + .2*(v-hi)/Math.max(1, 100-hi) : v>=lo ? .42 + .33*(v-lo)/Math.max(1, hi-lo) : .35*v/Math.max(1, lo);
}
const bloatTone = s => s==null ? "" : s<=25 ? "hi" : s<=50 ? "mid" : "lo";
function fatigueSectionHTML(ds){
  ds = ds || viewDate();
  const t = tiredLevel(ds), af = alcBodyFactor(), kg = scoreBodyKg();
  let h = uiCap(`<b>Fatigue ${scoreDayLbl(ds)}</b>: how tired what you ate and drank is likely to leave you.${t.live ? "" : " Read as of 9 pm that day."}`);
  h += uiSqs([uiSq("Fatigue", t.level+"<small>/5</small>", t.level*20, esc(t.label)+(t.why.length ? " · "+t.why.length+" thing"+(t.why.length>1?"s":"")+" moving it" : ""), {tone:fatTone(t.level), wide:true})]);
  h += t.why.length ? uiSub("What's moving it") + uiFacts(t.why) : `<div class="woempty">Nothing moving the needle right now.</div>`;
  if(t.ahead.length) h += uiSub("Coming up") + uiFacts(t.ahead, "woahead");
  const you = [];
  if(kg>0) you.push((Math.abs(af-1)<0.05 ? "Drinks count at the standard rate" : "Each drink counts ×"+af.toFixed(1))+" at "+(typeof wDisp==="function" ? wDisp(kg/0.45359237)+" "+wUnit() : Math.round(kg)+" kg")+(/^f/.test((S.goals.profile||{}).sex||"") ? " for a woman" : "")+" (Widmark's formula, vs an 80 kg man).");
  if(S.goals.maintenance>0) you.push("A big meal for you is "+Math.round(bigMealKcal()).toLocaleString()+"+ kcal (35% of your maintenance).");
  const sNote = typeof hlSleepNote==="function" ? hlSleepNote() : "";
  if(sNote) you.push(sNote);
  if(you.length) h += uiFold("Scaled to you", "", you.map(x=>`<div class="irow">${esc(x)}</div>`).join(""), false);
  h += uiSrc("An estimate from what you ate and drank: last night's and today's drinks (Ebrahim 2013; Roehrs & Roth 2001), a carb-heavy or big recent meal (Burdakov 2005; Wells 1997), sugar (Mantantzis 2019), caffeine (McLellan 2016; Drake 2013), water late in the day (Ganio 2011), and running under your calories today or for days (Mountjoy 2018). Sleep, stress and illness matter too. Missing data never makes it worse.", "How it's worked out");
  return h;
}
function bloatSectionHTML(ds){
  ds = ds || viewDate();
  const b = bloatScore(ds);
  let h = uiCap(`<b>Bloat ${scoreDayLbl(ds)}</b>: how puffy or gassy today's food is likely to leave you.`);
  h += uiSqs([uiSq("Bloat", b.score===null ? "–" : b.score+"<small>/100</small>", b.score===null ? null : b.score, b.score===null ? "Log food and this predicts bloating." : esc(b.label), {tone:bloatTone(b.score), wide:true})]);
  if(b.why.length) h += uiSub("What's moving it") + uiFacts(b.why);
  else if(b.score!==null) h += `<div class="woempty">Nothing bloating you.</div>`;
  if((b.ahead||[]).length) h += uiSub("Coming up") + uiFacts(b.ahead, "woahead");
  h += uiSrc("Predicted from sodium, fiber vs your usual, sugar and sugar alcohols, meal size for you, carbonation, water (drinks in your log count), fiber supplements, creatine and alcohol. In a randomized trial, high-sodium diets raised bloating risk 27% and high-fiber diets 41% (Peng et al., Am J Gastroenterol 2019).", "How it's worked out");
  return h;
}
/* the Information page's "Day scores": all three, one tab each */
function scoreInfoHTML(tab){
  const ds = viewDate(), a = adherenceStats(), t = tiredLevel(ds), b = bloatScore(ds);
  return uiTabs([
    {k:"adh", label:"Adherence", val:a.pct===null ? "–" : a.pct+"%", sub:"last 14 days", tone:a.pct===null ? "" : uiTone(a.pct), body:adhSectionHTML()},
    {k:"fatigue", label:"Fatigue", val:t.level+"/5", sub:t.label, tone:fatTone(t.level), body:fatigueSectionHTML(ds)},
    {k:"bloat", label:"Bloat", val:b.score===null ? "–" : b.score+"%", sub:b.score===null ? "log food" : b.label, tone:bloatTone(b.score), body:bloatSectionHTML(ds)}
  ], tab || "adh") + `<div class="wowhy" style="margin-top:12px">Rough predictions from your log, not medical verdicts.</div>`;
}

/* ============ SCORE ARCS (Diary hero dial, 2026.12.02-q) ============
   Fatigue, Bloat and Adherence are arcs wrapped around the bottom of the calorie ring (each path
   has pathLength 100, so the dash is the percent). A tap opens Day scores at that tab. */
function paintWheel(arcId, numId, frac, color, label){
  const arc = document.getElementById(arcId);
  if(arc){
    const f = frac===null || !(frac>0) ? 0 : Math.min(1, frac);
    arc.setAttribute("stroke-dasharray", (f*100).toFixed(2)+" 100");
    arc.classList.toggle("dnone", !(f>0)); /* a zero dash would still draw a round dot */
    arc.style.stroke = color;
  }
  document.getElementById(numId).textContent = label;
}
function paintScoreWheel(){
  const ds = viewDate(), a = adherenceStats(), t = tiredLevel(ds), b = bloatScore(ds); /* the arcs follow the day you're viewing (2026.12.02-h) */
  /* 2026.12.02-s: each arc takes the shared scale (green good → yellow → red bad), blended to the
     exact value and lined up with the Day scores squares; fatigue and bloat are good when low */
  paintWheel("adhArcH","adhNumH", a.pct===null ? null : Math.min(a.pct,100)/100, statusColor(toneFrac(a.pct, 50, 75)), a.pct===null ? "–" : a.pct+"%");
  paintWheel("tiredArcH","tiredNumH", t.level/5, statusColor(toneFrac(100 - (t.level-1)*25, 50, 75)), t.level+"/5");
  paintWheel("bloatArcH","bloatNumH", b.score===null ? null : b.score/100, statusColor(toneFrac(100 - (b.score||0), 50, 75)), b.score===null ? "–" : b.score+"%");
}
/* the outer circle's bottom half: the calorie zone, filled to what you've eaten of your goal,
   with a tick at maintenance. Same arc as the path in index.html: r 139 around (160, 164), from 173.805° → 6.195°
   (2026.12.02-ab: its ends sit 15 units under the middle line; the top arc's sit 21 over it, so the two
   halves stop short of the middle with a clear gap). */
const ZONE_ARC = {cx:160, cy:164, r:139, a0:173.805, a1:6.195};
function zoneArcPt(frac, r){
  const a = (ZONE_ARC.a0 - (ZONE_ARC.a0-ZONE_ARC.a1)*Math.max(0, Math.min(1, frac)))*Math.PI/180;
  return [ZONE_ARC.cx + r*Math.cos(a), ZONE_ARC.cy + r*Math.sin(a)];
}
function paintZoneArc(st){
  const fill = document.getElementById("spFill"); if(!fill) return;
  const f = st.tCal>0 ? Math.min(st.eCal/st.tCal, 1) : 0;
  fill.setAttribute("stroke-dasharray", (f*100).toFixed(2)+" 100");
  fill.classList.toggle("dnone", !(f>0));
  const cols = String(st.grad||"").match(/#[0-9a-f]{3,6}/gi) || ["#ffffff","#ffffff"];
  const g0 = document.getElementById("zoneG0"), g1 = document.getElementById("zoneG1"), gr = document.getElementById("zoneGrad");
  if(g0) g0.setAttribute("stop-color", cols[0]);
  if(g1) g1.setAttribute("stop-color", cols[cols.length-1]);
  if(gr) gr.setAttribute("x2", Math.max(30, zoneArcPt(f, ZONE_ARC.r)[0]).toFixed(1)); /* the gradient spans the filled part, like the old bar */
  const mk = document.getElementById("spMark");
  if(mk){
    const show = st.tCal>0 && st.mCal>0 && st.mCal<st.tCal;
    mk.style.display = show ? "" : "none";
    if(show){
      const fm = st.mCal/st.tCal, p1 = zoneArcPt(fm, ZONE_ARC.r-9), p2 = zoneArcPt(fm, ZONE_ARC.r+9);
      mk.setAttribute("x1", p1[0].toFixed(1)); mk.setAttribute("y1", p1[1].toFixed(1));
      mk.setAttribute("x2", p2[0].toFixed(1)); mk.setAttribute("y2", p2[1].toFixed(1));
    }
  }
  const zn = document.getElementById("zoneName");
  if(zn) zn.textContent = ({deficit:"DEFICIT", surplus:"PAST MAINTENANCE", ontrack:"ON TRACK", unset:"SET YOUR GOAL",
    cutlow:"WELL UNDER TARGET", cutover:"OVER TARGET", cutpast:"PAST MAINTENANCE", over:"WELL OVER TARGET"})[st.cls] || ""; /* 2026.12.04-c: the cut's zones */
  const sp = document.getElementById("statusPill");
  if(sp) sp.setAttribute("aria-label", st.title+": "+Math.round(f*100)+"% of your goal. What the colors mean");
}
function openDayScores(tab){ openInfo("scores:"+tab); }
/* SVG groups have no .click(), so taps and Enter/Space are wired here */
function wireDialArc(id, fn){
  const el = document.getElementById(id); if(!el) return;
  el.addEventListener("click", fn);
  el.addEventListener("keydown", e=>{ if(e.key==="Enter" || e.key===" "){ e.preventDefault(); fn(); } });
}
/* 2026.12.02-ab: the score arcs show their value only; a tap shows the full name for a moment,
   and a tap on that name opens Day scores at its tab */
const DIAL_TIP_NAME = {adh:"Adherence", fatigue:"Fatigue", bloat:"Bloat"};
let dialTipTimer = null;
function dialTip(tab){
  const t = document.getElementById("dtip"); if(!t) return;
  t.textContent = DIAL_TIP_NAME[tab]; t.dataset.tab = tab; t.classList.add("on");
  clearTimeout(dialTipTimer); dialTipTimer = setTimeout(()=>t.classList.remove("on"), 1800);
}
wireDialArc("adhWheelH", ()=>dialTip("adh"));
wireDialArc("tiredWheelH", ()=>dialTip("fatigue"));
wireDialArc("bloatWheelH", ()=>dialTip("bloat"));
{ const t = document.getElementById("dtip");
  if(t) t.addEventListener("click", ()=>{ if(t.classList.contains("on") && t.dataset.tab){ t.classList.remove("on"); openDayScores(t.dataset.tab); } }); }
wireDialArc("calArcs", ()=>openInfo("goaldetail")); /* the top half: maintenance + surplus */

/* ============ PROGRESS PHOTOS ============ */
let photoOrder = [], photoIdx = 0;
function renderPhotoStrip(){
  photoOrder = ((S.profile||{}).photos||[]).slice().sort((a,b)=>a.d<b.d?1:-1);
  const el = document.getElementById("photoStrip");
  el.innerHTML = `<button class="photoadd" id="photoAdd" aria-label="Add progress photo">+</button>` +
    photoOrder.map((p,i)=>`<button class="phototile" data-i="${i}"><img src="${safeImg(p.img)}" alt="Progress photo ${esc(p.d)}"><span class="pdate">${new Date(p.d+"T12:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric"})}</span></button>`).join("");
  document.getElementById("photoAdd").onclick = ()=>document.getElementById("progPhotoFile").click();
  el.querySelectorAll(".phototile").forEach(b=>b.onclick=()=>openPhotoBox(+b.dataset.i));
  const sum = document.getElementById("photoSum"); /* 2026.12.03: the panel on Progress */
  if(sum) sum.textContent = photoOrder.length ? photoOrder.length+" photo"+(photoOrder.length===1 ? "" : "s") : "None yet";
}
function openPhotoBox(i){ photoIdx = i; paintPhotoBox(); document.getElementById("photoBox").classList.add("open"); }
function closePhotoBox(){ document.getElementById("photoBox").classList.remove("open"); }
function paintPhotoBox(){
  const p = photoOrder[photoIdx]; if(!p) return closePhotoBox();
  document.getElementById("photoImg").src = safeImg(p.img);
  document.getElementById("photoDate").textContent = new Date(p.d+"T12:00:00").toLocaleDateString(undefined,{weekday:"long", month:"long", day:"numeric"});
  const multi = photoOrder.length>1;
  document.getElementById("photoPrev").style.display = multi?"":"none";
  document.getElementById("photoNext").style.display = multi?"":"none";
}
document.getElementById("photoX").onclick = closePhotoBox;
document.getElementById("photoBox").onclick = e=>{ if(e.target.id==="photoBox"||e.target.id==="photoImg") closePhotoBox(); };
document.getElementById("photoPrev").onclick = ()=>{ photoIdx=(photoIdx-1+photoOrder.length)%photoOrder.length; paintPhotoBox(); };
document.getElementById("photoNext").onclick = ()=>{ photoIdx=(photoIdx+1)%photoOrder.length; paintPhotoBox(); };
document.getElementById("photoDel").onclick = async ()=>{
  const p = photoOrder[photoIdx];
  if(p && await fuelAsk({title:"Delete this progress photo?", ok:"Delete", danger:true})){
    if(!S.profile) S.profile = {};
    S.profile.photos = (S.profile.photos||[]).filter(x=>x!==p);
    save(); renderPhotoStrip(); closePhotoBox();
  }
};
document.getElementById("progPhotoFile").onchange = e=>{
  const file = e.target.files[0]; if(!file) return;
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = ()=>{
    try{
      const max = 720, scale = Math.min(1, max/Math.max(img.width,img.height));
      const cv = document.createElement("canvas");
      cv.width = Math.max(1,Math.round(img.width*scale)); cv.height = Math.max(1,Math.round(img.height*scale));
      cv.getContext("2d").drawImage(img,0,0,cv.width,cv.height);
      if(!S.profile) S.profile = {};
      if(!S.profile.photos) S.profile.photos = [];
      S.profile.photos.push({d: todayStr(), img: cv.toDataURL("image/jpeg",0.75)});
      while(S.profile.photos.length>40){ let oi=0; for(let i=1;i<S.profile.photos.length;i++) if(S.profile.photos[i].d<S.profile.photos[oi].d) oi=i; S.profile.photos.splice(oi,1); }
      save(); renderPhotoStrip();
    }catch(err){ fuelTell("Couldn't use that photo."); }
    URL.revokeObjectURL(url);
  };
  img.onerror = ()=>{ URL.revokeObjectURL(url); fuelTell("Couldn't read that photo."); };
  img.src = url;
  e.target.value = "";
};

/* ============ MICRONUTRIENT TRACKING ============ */
/* FDA Daily Values (adults) — the default goal for every nutrient; where the NIH/NASEM
   recommendation depends on sex/age, profileNutrTarget() switches it to his own RDA/AI
   once his profile has sex/age. Custom per-nutrient targets always win. */
const NUTR_DV = {
  "Vitamin A":{dv:900,unit:"mcg"}, "Vitamin C":{dv:90,unit:"mg"}, "Vitamin D":{dv:20,unit:"mcg",iu:40},
  "Vitamin E":{dv:15,unit:"mg"}, "Vitamin K":{dv:120,unit:"mcg"},
  "Thiamin":{dv:1.2,unit:"mg"}, "Riboflavin":{dv:1.3,unit:"mg"}, "Niacin":{dv:16,unit:"mg"},
  "Vitamin B6":{dv:1.7,unit:"mg"}, "Folate":{dv:400,unit:"mcg"}, "Vitamin B12":{dv:2.4,unit:"mcg"},
  "Biotin":{dv:30,unit:"mcg"}, "Pantothenic acid":{dv:5,unit:"mg"},
  "Calcium":{dv:1300,unit:"mg"}, "Iron":{dv:18,unit:"mg"}, "Phosphorus":{dv:1250,unit:"mg"},
  "Iodine":{dv:150,unit:"mcg"}, "Magnesium":{dv:420,unit:"mg"}, "Zinc":{dv:11,unit:"mg"},
  "Selenium":{dv:55,unit:"mcg"}, "Copper":{dv:0.9,unit:"mg"}, "Manganese":{dv:2.3,unit:"mg"},
  "Chromium":{dv:35,unit:"mcg"}, "Molybdenum":{dv:45,unit:"mcg"}, "Chloride":{dv:2300,unit:"mg"},
  "Potassium":{dv:4700,unit:"mg"}, "Sodium":{dv:2300,unit:"mg",limit:true},
  "Fiber":{dv:28,unit:"g"}, "Cholesterol":{dv:300,unit:"mg",limit:true},
  "Saturated Fat":{dv:20,unit:"g",limit:true}, "Added Sugars":{dv:50,unit:"g",limit:true}
}; /* limit:true = the FDA Daily Value is an upper limit ("less than"), not a goal to hit */
const NUTR_ALIASES = [
  [/vitamin\s*d|cholecalciferol/i,"Vitamin D"], [/vitamin\s*a|retinol/i,"Vitamin A"],
  [/vitamin\s*b6|pyridoxine/i,"Vitamin B6"], [/vitamin\s*b12|cobalamin/i,"Vitamin B12"],
  [/vitamin\s*c|ascorbic/i,"Vitamin C"], [/vitamin\s*e|tocopherol|tocotrienol/i,"Vitamin E"],
  [/vitamin\s*k/i,"Vitamin K"], [/thiamin|vitamin\s*b1/i,"Thiamin"], [/riboflavin|vitamin\s*b2/i,"Riboflavin"],
  [/niacin|nicotin|vitamin\s*b3/i,"Niacin"], [/folate|folic|vitamin\s*b9/i,"Folate"],
  [/biotin|vitamin\s*b7/i,"Biotin"], [/pantothenic|vitamin\s*b5/i,"Pantothenic acid"],
  [/calcium/i,"Calcium"], [/iron/i,"Iron"], [/magnesium/i,"Magnesium"], [/phosphorus/i,"Phosphorus"],
  [/iodine/i,"Iodine"], [/zinc/i,"Zinc"], [/selenium/i,"Selenium"], [/copper/i,"Copper"],
  [/manganese/i,"Manganese"], [/chromium/i,"Chromium"], [/molybdenum/i,"Molybdenum"],
  [/potassium/i,"Potassium"], [/\bsodium\b/i,"Sodium"], [/chloride/i,"Chloride"],
  [/fiber|fibre/i,"Fiber"], [/added\s*sugars?/i,"Added Sugars"], [/sugar/i,"Sugars"],
  [/saturated\s*fat/i,"Saturated Fat"], [/cholesterol/i,"Cholesterol"], [/creatine/i,"Creatine"]
];
/* Nutrient categories — grouped the way nutrition science groups them (Cronometer-style):
   Vitamins (fat-soluble A/D/E/K + water-soluble C and the B-complex),
   Minerals (major/electrolyte + trace), Fats (lipids + cholesterol),
   Carbs & Fiber, and Other (creatine and anything unmatched). */
const NUTR_CAT_ORDER = ["Vitamins","Minerals","Fats","Carbs & Fiber","Other"];
const NUTR_CAT = {
  "Vitamin A":"Vitamins","Vitamin C":"Vitamins","Vitamin D":"Vitamins","Vitamin E":"Vitamins","Vitamin K":"Vitamins",
  "Thiamin":"Vitamins","Riboflavin":"Vitamins","Niacin":"Vitamins","Vitamin B6":"Vitamins","Folate":"Vitamins",
  "Vitamin B12":"Vitamins","Biotin":"Vitamins","Pantothenic acid":"Vitamins",
  "Calcium":"Minerals","Iron":"Minerals","Phosphorus":"Minerals","Iodine":"Minerals","Magnesium":"Minerals",
  "Zinc":"Minerals","Selenium":"Minerals","Copper":"Minerals","Manganese":"Minerals","Chromium":"Minerals",
  "Molybdenum":"Minerals","Chloride":"Minerals","Potassium":"Minerals","Sodium":"Minerals","Fluoride":"Minerals",
  "Saturated Fat":"Fats","Trans Fat":"Fats","Monounsaturated Fat":"Fats","Polyunsaturated Fat":"Fats",
  "Cholesterol":"Fats","Omega-3":"Fats","Omega-6":"Fats",
  "Fiber":"Carbs & Fiber","Sugars":"Carbs & Fiber","Added Sugars":"Carbs & Fiber","Sugar Alcohol":"Carbs & Fiber"
};
function nutrCat(disp){ return NUTR_CAT[disp] || "Other"; }
let ncatCollapsed = {};
try{ ncatCollapsed = JSON.parse(localStorage.getItem("fuel_ncat_collapsed")||"{}")||{}; }catch(e){ ncatCollapsed = {}; }
function saveNcatCollapsed(){ try{ localStorage.setItem("fuel_ncat_collapsed", JSON.stringify(ncatCollapsed)); }catch(e){} }
/* Nutrient bar color: gray when just starting → dark blue midway → pastel green at target */
/* 2026.12.02-s: nutrient bars on the shared scale. A target: 90%+ green, 50–89% yellow, less red.
   A limit (sodium, sugar, saturated fat): well under green, 80–99% yellow, at or over red. */
function nbarColor(p, limit){
  p = Math.max(0, p==null?0:p);
  if(limit) return statusFill(p>=100 ? .04 : p>=80 ? .42 + .33*(100-p)/20 : .8 + .2*(80-p)/80);
  return statusFill(toneFrac(Math.min(p,100), 50, 90));
}
function nutrRowHtml(r){
  const vs = r1(r.val);
  const overLim = r.limit && r.pct!=null && r.pct>=100;
  const right = r.target!=null
    ? `<b><i class="${r.pct>=100&&!r.limit?"met":""}${overLim?" lim":""}">${vs}</i> / ${r1(r.target)}</b>`
    : `<b>${vs}</b>`;
  const bar = r.pct!=null ? `<div class="nbar"><i style="width:${Math.min(r.pct,100)}%;background:${nbarColor(r.pct, r.limit)}"></i></div>` : "";
  return `<div class="nrow" data-n="${esc(r.disp)}"><div class="nhead"><span>${esc(r.disp)} (${r.unit})${r.custom?' <span class="diy">MY TARGET</span>':""}</span>${right}</div>${bar}</div>`;
}
function nutrMet(r){ return r.pct!=null && (r.limit ? r.pct<100 : r.pct>=100); }
/* 2026.12.02-ae: the same few names come up thousands of times per Progress draw, so the answer is kept */
const CANON_MEMO = new Map();
function canonNutr(name){
  const t = String(name||"").trim();
  const hit = CANON_MEMO.get(t); if(hit!==undefined) return hit;
  let out = null;
  for(const [re,d] of NUTR_ALIASES) if(re.test(t)){ out = d; break; }
  if(out===null) out = t.replace(/\w\S*/g, w=>w.charAt(0).toUpperCase()+w.slice(1).toLowerCase());
  if(CANON_MEMO.size>2000) CANON_MEMO.clear();
  CANON_MEMO.set(t, out);
  return out;
}
const WT2MG = {g:1000, mg:1, mcg:0.001};
/* 2026.12.04-d: a nutrient row's amount as a number; a blank or broken one counts as 0, so one
   bad row can't turn the Fiber tile, the nutrient table or the sodium/caffeine checks into NaN */
function nAmt(x){ const v = +(x && x.amt); return isFinite(v) ? v : 0; } /* hoisted: callers sit above it */
const FIBER_DV = 28; /* FDA Daily Value, g — shown for reference in the nutrient sheet */
/* Fiber target: his own custom target if set, else the research auto-target —
   14 g per 1,000 kcal of the daily calorie goal (FDA Daily Value 28 g @ 2,000 kcal;
   Institute of Medicine adequate intake 14 g/1,000 kcal). Blank slate: 0 until the goal exists. */
function fiberTarget(){ const ct = (S.goals.nutrTargets||{})["Fiber"]; if(ct && ct.val>0) return ct.val; const tot = goalTotal(); return tot>0 ? Math.round(14*tot/1000) : 0; }
/* ================= ANALYTICS ENGINE — MICRONUTRIENTS =================
   Research sources (2026 refresh): fiber 14 g/1,000 kcal (IOM, still current);
   FDA Daily Values are label values (2016 table), not personalized goals.
   Potassium: NASEM 2019 adequate intake 3,400 mg/d men / 2,600 mg/d women —
   the label DV is still 4,700 mg (set from the older AI), shown for reference. */
function potassiumTarget(){ const ct = (S.goals.nutrTargets||{})["Potassium"]; if(ct && ct.val>0) return ct.val; const sx = String((S.goals.profile||{}).sex||"").toLowerCase(); return (sx==="f" || sx==="female") ? 2600 : (sx==="m" || sx==="male") ? 3400 : 0; /* 2026.11.25-c: no assumed sex */ }
/* Personal nutrient targets (2026.11.25-c). Adult (19+) Recommended Dietary
   Allowances / Adequate Intakes from the NIH Office of Dietary Supplements
   (NASEM Dietary Reference Intakes), by sex and age. Under 19 there is no
   adult table here, so the general FDA Daily Value is used instead.
   Returns {val, label} or null. */
function profileNutrTarget(disp){
  const p = (S.goals||{}).profile || {}, sex = String(p.sex||"").toLowerCase(), age = effAge(p);
  const M = sex==="m" || sex==="male", F = sex==="f" || sex==="female";
  if(!(M||F) || !(age>=19)) return null;
  const x = M ? "male" : "female";
  const R = (val, kind, ages) => ({val, label: (kind||"RDA")+" · "+x+(ages ? " "+ages : "")});
  switch(disp){
    case "Vitamin A":  return R(M?900:700);
    case "Vitamin C":  return R(M?90:75);
    case "Vitamin D":  return age>=71 ? R(20,"RDA","71+") : R(15,"RDA","19–70");
    case "Vitamin E":  return R(15);
    case "Vitamin K":  return R(M?120:90,"AI");
    case "Thiamin":    return R(M?1.2:1.1);
    case "Riboflavin": return R(M?1.3:1.1);
    case "Niacin":     return R(M?16:14);
    case "Vitamin B6": return age>=51 ? R(M?1.7:1.5,"RDA","51+") : R(1.3,"RDA","19–50");
    case "Folate":     return R(400);
    case "Vitamin B12":return R(2.4);
    case "Biotin":     return R(30,"AI");
    case "Pantothenic acid": return R(5,"AI");
    case "Calcium":    return (M ? age>=71 : age>=51) ? R(1200,"RDA",M?"71+":"51+") : R(1000,"RDA",M?"19–70":"19–50");
    case "Iron":       return (M || age>=51) ? R(8,"RDA",F?"51+":"") : R(18,"RDA","19–50");
    case "Magnesium":  return age>=31 ? R(M?420:320,"RDA","31+") : R(M?400:310,"RDA","19–30");
    case "Zinc":       return R(M?11:8);
    case "Phosphorus": return R(700);
    case "Iodine":     return R(150);
    case "Selenium":   return R(55);
    case "Copper":     return R(0.9);
    case "Manganese":  return R(M?2.3:1.8,"AI");
    case "Chromium":   return age>=51 ? R(M?30:20,"AI","51+") : R(M?35:25,"AI","19–50");
    case "Molybdenum": return R(45);
    case "Chloride":   return age>=71 ? R(1800,"AI","71+") : age>=51 ? R(2000,"AI","51–70") : R(2300,"AI","19–50");
    default: return null;
  }
}
/* The one place a nutrient's default target is chosen (custom targets are
   applied before this). Blank until the profile is complete — no generic
   targets before you have entered who you are. */
function defaultNutrTarget(disp){
  if(!profileReady()) return null;
  const tot = goalTotal();
  if(disp==="Fiber"){ const v = fiberTarget(); return v>0 ? {val:v, src:"auto", label:"14 g per 1,000 kcal of your goal"} : null; }
  if(disp==="Potassium"){ const v = potassiumTarget(); return v>0 ? {val:v, src:"ai", label:"NASEM 2019 adequate intake"} : null; }
  if(disp==="Saturated Fat" && tot>0) return {val:Math.round(tot*0.10/9), src:"goal", label:"limit · 10% of your "+Math.round(tot).toLocaleString()+" kcal goal (DGA 2020–2025)"};
  if(disp==="Added Sugars" && tot>0) return {val:Math.round(tot*0.10/4), src:"goal", label:"limit · 10% of your "+Math.round(tot).toLocaleString()+" kcal goal (DGA 2020–2025)"};
  const prof = profileNutrTarget(disp);
  if(prof) return {val:prof.val, src:"profile", label:prof.label};
  const dv = NUTR_DV[disp];
  return dv ? {val:dv.dv, src:"fda", label:"FDA Daily Value"} : null;
}
function fiberTotal(k){
  const d = S.days[k]; let f = 0;
  if(d) MEALS.forEach(m=>(d.meals[m]||[]).forEach(e=>(e.nutrs||[]).forEach(x=>{
    if(canonNutr(x.n)==="Fiber"){ const u=String(x.u||"").toLowerCase(); f += nAmt(x)*(WT2MG[u]||1)/1000; }
  })));
  return f;
}
function dayNutrients(k){
  const d = S.days[k], map = new Map();
  if(d) MEALS.forEach(m=>(d.meals[m]||[]).forEach(e=>(e.nutrs||[]).forEach(x=>{
    const disp = canonNutr(x.n), u = String(x.u||"").toLowerCase();
    let cls = u==="iu" ? "iu" : u==="ml" ? "ml" : "wt", base;
    const cv = NUTR_DV[disp];
    if(cls==="iu" && cv && cv.iu){ cls = "wt"; base = nAmt(x)/cv.iu*(WT2MG[cv.unit]||1); } /* IU folds into the weight row (vitamin D: 40 IU = 1 mcg) */
    else base = cls==="wt" ? nAmt(x)*(WT2MG[u]||1) : nAmt(x);
    const key = disp+"\x00"+cls;
    if(!map.has(key)) map.set(key, {disp, cls, base:0});
    map.get(key).base += base;
  })));
  const out = [];
  map.forEach(v=>{
    const dv = NUTR_DV[v.disp], ct = (S.goals.nutrTargets||{})[v.disp];
    let val, unit, pct = null, target = null, custom = false, src = null, srcLabel = "";
    if(ct && v.cls==="wt"){
      let cu = ct.unit, cvv = ct.val;
      if(String(cu).toLowerCase()==="iu" && dv && dv.iu){ cu = dv.unit; cvv = cvv/dv.iu; } /* custom target stored in IU → weight unit */
      if(WT2MG[cu]){ unit = cu; val = v.base/WT2MG[cu]; target = cvv; pct = val/cvv*100; custom = true; }
    } else if(ct && v.cls==="iu" && ct.unit==="IU"){
      unit = "IU"; val = v.base; target = ct.val; pct = val/ct.val*100; custom = true;
    } else if(v.cls==="wt" && dv){
      unit = dv.unit; val = v.base/(WT2MG[unit]||1);
      const dt = defaultNutrTarget(v.disp); /* 2026.11.25-c: blank until your profile is complete */
      if(dt){ target = dt.val; src = dt.src; srcLabel = dt.label; pct = target>0 ? val/target*100 : 0; }
    } else if(v.cls==="iu" && dv && dv.iu){
      unit = "IU"; val = v.base; target = 0; pct = 0;
    } else if(v.cls==="wt"){
      val = v.base; unit = val>=1000 ? "g" : "mg"; if(unit==="g") val = val/1000;
    } else { val = v.base; unit = v.cls==="iu" ? "IU" : "mL"; }
    out.push({disp:v.disp, val, unit, target, pct, custom, src, srcLabel, limit:!custom&&!!(dv&&dv.limit), dvRef:dv||null});
  });
  /* 2026.09.24-e: every tracked nutrient always shows its goal, even with zero intake
     today — the list is never "empty". Rows without logged data sit at 0 under their
     default target (custom > profile RDA/AI > FDA Daily Value), so extremes like a
     high-sodium day always get flagged. */
  const haveDisp = new Set(out.map(r=>r.disp));
  Object.keys(NUTR_DV).forEach(disp=>{
    if(haveDisp.has(disp)) return;
    const dv = NUTR_DV[disp], ct = (S.goals.nutrTargets||{})[disp];
    let target = null, src = null, srcLabel = "", custom = false;
    if(ct && ct.val>0){ target = ct.val; custom = true; }
    else { const dt = defaultNutrTarget(disp); if(dt){ target = dt.val; src = dt.src; srcLabel = dt.label; } }
    out.push({disp, val:0, unit:dv.unit, target, pct: target>0 ? 0 : null, custom, src, srcLabel, limit:!custom&&!!dv.limit, dvRef:dv});
  });
  out.sort((a,b)=>((b.pct===null?-1:b.pct)-(a.pct===null?-1:a.pct)) || a.disp.localeCompare(b.disp));
  return out;
}
function paintNutrients(k){
  const rows = dayNutrients(k), box = document.getElementById("nutrTable");
  /* coverage, food-based: logged entries carrying nutrient data vs all logged food entries */
  const d = S.days[k]||emptyDay();
  let totalFoods = 0, withNutr = 0;
  MEALS.forEach(m=>((d.meals||{})[m]||[]).forEach(e=>{
    if(e.kind==="supp") return;
    totalFoods++;
    if((e.nutrs&&e.nutrs.length) || (((findFood(e.n)||{}).nutrs||[]).length)) withNutr++;
  }));
  const nn = document.getElementById("nutrNote");
  nn.textContent = (profileReady() ? "" : "Targets appear once your stats are complete (still needed: "+profileMissingText()+"). ") + (totalFoods
    ? "Based on "+withNutr+" of "+totalFoods+" foods today"+(withNutr<totalFoods ? " — custom foods can list vitamins & minerals." : ".")
    : "No foods logged yet.");
  nn.style.display = "";
  if(!rows.length){
    box.innerHTML = `<div class="empty">No nutrient data yet.<br>Add vitamins &amp; minerals when creating custom foods.</div>`;
  } else {
    const groups = {};
    rows.forEach(r=>{ const c = nutrCat(r.disp); (groups[c] = groups[c]||[]).push(r); });
    box.innerHTML = NUTR_CAT_ORDER.filter(c=>groups[c]&&groups[c].length).map(c=>{
      /* 2026.12.02-l: groups start folded (the count says how you're doing); tap one to open it */
      const rs = groups[c], collapsed = ncatCollapsed[c]!==false;
      const tracked = rs.filter(r=>r.pct!=null), met = tracked.filter(nutrMet).length;
      return `<div class="ncat" data-c="${esc(c)}"><span class="ncat-t">${esc(c)}</span>`
        + `<span class="ncat-sub">${met} of ${tracked.length} met</span>` /* 2026.12.06-o: words, not "0/13" */
        + `<span class="ncat-chev">${collapsed?"›":"⌄"}</span></div>`
        + (collapsed ? "" : `<div class="ncat-body">${rs.map(nutrRowHtml).join("")}</div>`);
    }).join("");
    box.querySelectorAll(".ncat").forEach(el=>el.onclick=()=>{
      const c = el.dataset.c; ncatCollapsed[c] = !(ncatCollapsed[c]!==false); saveNcatCollapsed(); paintNutrients(viewDate());
    });
    box.querySelectorAll(".nrow").forEach(el=>el.onclick=()=>openNSheet(el.dataset.n));
  }
}

/* ============ NUTRIENT TARGET SHEET ============ */
const nsheet = document.getElementById("nsheet");
let nKey = null, nUnit = "";
function openNSheet(disp){
  const r = dayNutrients(viewDate()).find(x=>x.disp===disp); if(!r) return;
  nKey = disp; nUnit = r.unit;
  document.getElementById("nName").textContent = disp;
  document.getElementById("nToday").textContent = r1(r.val)+" "+r.unit;
  document.getElementById("nDV").textContent = r.custom ? r1(r.target)+" "+r.unit+" (yours)"
    : (nKey==="Fiber" ? "Auto: "+r1(fiberTarget())+" "+r.unit+" · 14 g per 1,000 kcal of your "+goalTotal().toLocaleString()+" kcal goal"
      : (nKey==="Potassium" ? "Goal: "+r1(potassiumTarget())+" "+r.unit+" · NASEM 2019 adequate intake (label DV 4,700 mg for reference)"
      : (r.target!=null ? "Goal: "+r1(r.target)+" "+r.unit+(r.src==="profile" ? " · personalized for you ("+r.srcLabel+")" : " · FDA Daily Value") : "No daily goal")));
  document.getElementById("nClear").textContent = nKey==="Fiber" ? "Back to auto target" : (nKey==="Potassium" ? "Back to AI goal" : "Back to default goal");
  const ct = (S.goals.nutrTargets||{})[disp];
  const nt = document.getElementById("nTarget");
  nt.value = ct ? ct.val : "";
  nt.placeholder = r.target!=null ? String(r1(r.target)) : "—";
  document.getElementById("nUnit").textContent = r.unit;
  nsheet.classList.add("open");
}
document.getElementById("nScrim").onclick = ()=>nsheet.classList.remove("open");
document.getElementById("nX").onclick = ()=>nsheet.classList.remove("open");
document.getElementById("nSave").onclick = ()=>{
  const v = parseFloat(document.getElementById("nTarget").value);
  if(!(v>0)) return;
  S.goals.nutrTargets = S.goals.nutrTargets||{};
  S.goals.nutrTargets[nKey] = {val:v, unit:nUnit};
  save(); nsheet.classList.remove("open"); renderAnalysis();
};
document.getElementById("nClear").onclick = ()=>{
  if(S.goals.nutrTargets) delete S.goals.nutrTargets[nKey];
  save(); nsheet.classList.remove("open"); renderAnalysis();
};
/* Reset all: clear every custom nutrient target → goals fall back to the defaults
   (FDA Daily Values, personalized by his profile where the recommendation differs) */
document.getElementById("nutrResetAll").onclick = async ()=>{
  if(!(await fuelAsk({title:"Reset nutrient targets?", msg:"Your custom nutrient targets go back to the defaults: the FDA Daily Values, personalized by your age and sex where the recommendation differs (like iron).", ok:"Reset"}))) return;
  S.goals.nutrTargets = {};
  save(); renderAnalysis();
};

/* ============ ANALYSIS (redesign 2026.11.30-h) ============
   1. Calories: today's total against the goal, one bar split by meal (part-to-whole,
      2px gaps, rounded ends; past the goal it rescales and marks the goal), and a
      legend that names every meal with food in it. Empty meals collapse to one line.
   2. Macros: a progress ring per macro (grams vs target), then where today's calories
      came from (protein / carbs / fat) against the split your goal is built on, and fiber.
   3. Biggest contributors: the foods that brought the most calories today. */
const MAC_COLOR = {get c(){ return tc("#232329"); }, get p(){ return tc("#5c5c66"); }, get f(){ return tc("#9797a1"); }, get fi(){ return tc("#c4c4cc"); }}; /* 2026.12.02-s: black → light grey, like --carb/--pro/--fat/--fib */
function anaRing(v, tgt, color, label, past){
  const R = 22, C = 2*Math.PI*R, pct = tgt>0 ? v/tgt : 0, fr = Math.min(1, pct);
  return '<div class="ana-mac"><div class="ana-ring"><svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="'+R+'" fill="none" stroke="var(--fill-2)" stroke-width="6"/>'+
    (fr>0 ? '<circle cx="28" cy="28" r="'+R+'" fill="none" stroke="'+color+'" stroke-width="6" stroke-linecap="round" stroke-dasharray="'+(C*fr).toFixed(1)+' '+C.toFixed(1)+'" transform="rotate(-90 28 28)"/>' : '')+
    '</svg><span>'+(tgt>0 ? Math.round(pct*100)+'%' : '–')+'</span></div>'+
    '<div class="ana-mk">'+label+'</div><div class="ana-mv"><b>'+Math.round(v)+'</b> / '+(tgt>0 ? Math.round(tgt) : '–')+' g</div>'+
    '<div class="ana-ml">'+(tgt>0 ? (v>=tgt ? (v>tgt*1.1 ? Math.round(v-tgt)+' g over' : 'Target hit') : Math.round(tgt-v)+(past ? ' g short' : ' g to go')) : 'No target yet')+'</div></div>';
}
function renderAnalysis(){
  const k = viewDate(), g = S.goals, t = totals(k), mc = mealCals(k), goal = dayGoal(k);
  const dt = new Date(k+"T12:00:00"), isT = k===todayStr();
  $("analysisTitle").textContent = isT ? "Today" : (dt.getMonth()+1)+"/"+dt.getDate()+"/"+String(dt.getFullYear()).slice(2);
  /* 1. calories */
  $("aCal").textContent = Math.round(t.cal).toLocaleString();
  $("aGoal").textContent = goal>0 ? " of "+goal.toLocaleString()+" kcal" : " kcal";
  const chip = $("aChip"), left = goal - t.cal;
  chip.className = "ana-chip"+(goal>0 && t.cal>0 ? (left>=0 ? " ok" : " over") : "");
  /* a finished day is "under", not "to go" (2026.12.01-g) */
  const past = !isT && dayDone(k);
  chip.textContent = !(goal>0) ? "No goal yet" : !(t.cal>0) ? (past ? "Nothing logged" : Math.round(goal).toLocaleString()+" to go") : Math.round(left)===0 ? "Goal hit" : left>=0 ? Math.round(left).toLocaleString()+(past ? " under" : " to go") : Math.round(-left).toLocaleString()+" over";
  const scale = Math.max(goal, t.cal, 1), full = MEALS.filter(m=>mc[m]>0.5);
  $("aSeg").innerHTML = full.map(m=>'<i style="flex:0 0 '+(mc[m]/scale*100).toFixed(2)+'%;background:'+MEAL_SEG[m]+'" title="'+MEAL_LABEL[m]+' '+Math.round(mc[m])+' kcal"></i>').join("")+
    (goal>0 && t.cal>goal ? '<span class="ana-goalmk" style="left:'+(goal/scale*100).toFixed(2)+'%"></span>' : '');
  $("aSeg").setAttribute("aria-label", full.length ? "Calories by meal: "+full.map(m=>MEAL_LABEL[m]+" "+Math.round(mc[m])+" kcal").join(", ") : "No calories logged");
  const empty = MEALS.filter(m=>!(mc[m]>0.5) && m!=="supplements" && m!=="drinks");
  $("aMealTable").innerHTML = full.map(m=>'<div class="ana-lrow"><span class="ana-dot" style="background:'+MEAL_SEG[m]+'"></span><span class="ana-ln">'+MEAL_LABEL[m]+'</span>'+
      '<span class="ana-lv"><b>'+Math.round(mc[m]).toLocaleString()+'</b> kcal</span><span class="ana-lp">'+(t.cal>0 ? Math.round(mc[m]/t.cal*100) : 0)+'%</span></div>').join("")+
    (full.length && empty.length ? '<div class="ana-empty">Nothing logged yet: '+empty.map(m=>MEAL_LABEL[m].toLowerCase()).join(", ")+'</div>' : '');
  $("aNote").innerHTML = t.cal>0 ? (goal>0 ? Math.round(t.cal/goal*100)+"% of "+(isT ? "today's" : "the day's")+" goal" : "Set up your goal to see how this compares.")
    : (isT ? "Nothing logged yet. Tap + on a meal to start." : "Nothing was logged this day.");
  /* 2. macros */
  const mg = dayMacGoals(k); /* the targets this day was logged under */
  $("aMacros").innerHTML = anaRing(t.p, mg.p, MAC_COLOR.p, "Protein", past) + anaRing(t.c, mg.c, MAC_COLOR.c, "Carbs", past) + anaRing(t.f, mg.f, MAC_COLOR.f, "Fat", past);
  const kc = {p:t.p*4, c:t.c*4, f:t.f*9}, sum = kc.p + kc.c + kc.f;
  const gk = {p:(mg.p||0)*4, c:(mg.c||0)*4, f:(mg.f||0)*9}, gsum = gk.p + gk.c + gk.f;
  const pct = (o, s, x)=> s>0 ? Math.round(o[x]/s*100) : 0;
  $("aMacSub").textContent = sum>0 ? Math.round(sum).toLocaleString()+" kcal from macros" : "";
  /* 2026.12.06-o: one row per macro: the bar is today's share of calories, the tick your goal's share,
     and the words say over or under. A stacked bar of three greys needed its legend to read. */
  const splitRow = x => { const v = pct(kc, sum, x), gv = gsum>0 ? pct(gk, gsum, x) : null, dlt = gv==null ? 0 : v - gv;
    const say = gv==null ? "" : Math.abs(dlt) <= 5 ? "on goal" : dlt > 0 ? dlt+" pts over" : (-dlt)+" pts under";
    return '<div class="ana-sp"><span class="ana-spl">'+({p:"Protein", c:"Carbs", f:"Fat"})[x]+'</span>'+
      '<span class="ana-spt"><i style="width:'+Math.min(100, v)+'%"></i>'+(gv!=null ? '<em style="left:'+Math.min(100, gv)+'%" aria-hidden="true"></em>' : '')+'</span>'+
      '<span class="ana-spv"><b>'+v+'%</b>'+(gv!=null ? '<small class="'+(Math.abs(dlt) <= 5 ? "ok" : "")+'">'+say+'</small>' : '')+'</span></div>'; };
  $("aSplit").innerHTML = sum>0 ? '<div class="ana-k2">Where '+(isT ? "today\'s" : "the day\'s")+' calories came from</div>'+
      ["p","c","f"].map(splitRow).join("")+
      (gsum>0 ? '<div class="ana-spkey"><i></i> your goal\u2019s share</div>' : '')
    : '';
  const fib = fiberTotal(k), ft = fiberTarget();
  $("aFiber").innerHTML = '<div class="ana-frow"><span class="ana-ln">Fiber</span><div class="ana-ftrack"><i style="width:'+(ft>0 ? Math.min(100, fib/ft*100) : 0)+'%;background:'+MAC_COLOR.fi+'"></i></div>'+
    '<span class="ana-lv"><b>'+r1(fib)+'</b> / '+tgtTxt(ft)+' g</span></div>';
  /* 3. biggest contributors: one row per food (2026.12.01-g: the same food logged at two
     meals used to show twice and split its share), amounts from each entry's snapshot */
  const d = S.days[k] || emptyDay(), byFood = new Map();
  MEALS.forEach(m=>((d.meals||{})[m]||[]).forEach(e=>{
    if(!e || !((+e.cal||0)>0)) return;
    const key = e.n==="Quick add" || e.n==="Photo log" ? e.n+"\u0001"+e.id : e.n;
    const r = byFood.get(key) || {e, cal:0, p:0, ms:[], ents:[]};
    r.cal += +e.cal||0; r.p += +e.p||0; if(r.ms.indexOf(m)<0) r.ms.push(m); r.ents.push(e);
    byFood.set(key, r);
  }));
  const ents = [...byFood.values()].sort((a,b)=>b.cal-a.cal);
  $("aTop").innerHTML = ents.length ? ents.slice(0,5).map(x=>{ const e = x.e, im = entryImg(e);
      const amt = x.ents.length===1 ? (e.s && e.s!=="manual entry" ? ' · '+esc(entryAmount(e)) : '') : ' · '+x.ents.length+' entries';
      return '<div class="ana-top">'+(im ? '<span class="ana-tth"><img src="'+im+'" alt=""></span>' : '<span class="ana-tth ana-tph" aria-hidden="true">'+esc((e.n||"?").charAt(0).toUpperCase())+'</span>')+
        '<span class="ana-tn"><b>'+esc(e.n)+'</b><small>'+x.ms.map(m=>'<span class="ana-dot" style="background:'+MEAL_SEG[m]+'"></span>').join("")+(x.ms.length===1 ? MEAL_LABEL[x.ms[0]] : x.ms.length+' meals')+amt+'</small></span>'+
        '<span class="ana-tv"><b>'+Math.round(x.cal).toLocaleString()+'</b> kcal<small>'+(t.cal>0 ? Math.round(x.cal/t.cal*100) : 0)+'% · '+Math.round(x.p)+' g protein</small></span></div>'; }).join("")
    : '<div class="ana-empty" style="padding:4px 0 2px">'+(isT ? "Log a meal and the foods that matter most show up here." : "Nothing was logged this day.")+'</div>';
  paintNutrients(k);
}
/* ---- data upgrade (2026.12.01-g), runs once ----
   Foods get their grams per serving from an exact weight in their serving text where
   there is one; logged entries get the food's grams and raw/cooked state, so every day
   reads from its own snapshot. Prices are left off old entries on purpose: a price you
   add later still applies to food you logged before it, as it always has. */
function migrateSnapshots(st){
  st = st || S;
  (st.customFoods||[]).forEach(f=>{ if(f && !(+f.g>0)){
    const g = massGrams(f.s); if(g>0){ f.g = g; return; }
    /* a liquid named by volume ("1 cup (240 mL)", "8 fl oz"): its weight is volume × density */
    const v = massVolume(f.s), ld = liquidDensity(f.n);
    if(v>0 && ld && f.kind!=="supp"){ f.mlS = v; f.dens = ld.d; f.g = Math.round(v*ld.d*10)/10; }
  } });
  const byName = new Map((st.customFoods||[]).map(f=>[f.n, f]));
  Object.values(st.days||{}).forEach(d=>{ if(!d || !d.meals) return; MEALS.forEach(m=>((d.meals||{})[m]||[]).forEach(e=>{
    if(!e || e.s==="manual entry") return;
    const f = byName.get(e.n);
    if(!(+e.g>0)){ const g = f ? foodGrams(f) : massGrams(e.s); if(g>0) e.g = g; }
    if(f && !e.wt && (f.wt==="raw" || f.wt==="cooked") && +f.yld>0){ e.wt = f.wt; e.yld = +f.yld; }
  })); });
}
if(!flagGet().snap1){ try{ migrateSnapshots(S); save(); }catch(err){} flagSet("snap1", 1); }
if(!flagGet().liq1){ try{ migrateSnapshots(S); save(); }catch(err){} flagSet("liq1", 1); } /* liquids named by volume (2026.12.01-g) */
