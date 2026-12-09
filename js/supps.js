"use strict";
/* ============ SUPPLEMENT TIMING (2026.12.01-k) ============
   Times the supplements YOU saved: morning, midday, evening or night, with the meal that
   suits each one, from what you've eaten today and the last 7 days. It never suggests a
   product you haven't added.

   Research behind each rule:
   - Creatine: 3–5 g a day keeps muscle stores full; taken with carbohydrate or carbs plus
     protein it is retained more consistently (ISSN position stand, Kreider et al. 2017).
   - Vitamin D: peak D3 was 32% higher when taken with a fat-containing meal (Dawson-Hughes
     2015); one 2013 study found a low-fat meal did as well, so "with a meal" is the rule.
   - Fish oil / omega-3: better absorbed with a meal that has fat, and fewer fishy burps.
   - Iron: absorbed best in the morning, when hepcidin is lowest; alternate-day dosing
     absorbed more (Stoffel 2017). Vitamin C helps; calcium, coffee and tea reduce it.
   - Calcium: absorbed best in doses of 500 mg or less, with food (carbonate needs stomach
     acid); keep it hours apart from iron and zinc.
   - Zinc: can upset an empty stomach; with a meal if it does (NIH ODS; Mayo Clinic).
   - Magnesium: evening is the usual habit; evidence that it improves sleep is weak (Mah &
     Pitre 2021 meta-analysis, low to very low quality).
   - Caffeine / pre-workout: 400 mg even 6 hours before bed cut sleep by over an hour
     (Drake 2013).
   - Casein before bed: 40 g raised overnight muscle protein synthesis ~22% (Res 2012).
   - Probiotics: survived best with or just before a meal with some fat (Tompkins 2011, a
     lab gut model).
   - Protein powder: total daily protein matters most, so it's suggested when you're short.
   Your own habit wins for flexible ones: take something at the same time 3+ times and
   Fuel times it there. Iron, caffeine, casein and melatonin keep their research timing. */
const SUPP_SLOTS = ["morning","midday","evening","night"];
const SUPP_SLOT_LABEL = {morning:"Morning", midday:"Midday", evening:"Evening", night:"Night"};
const SUPP_SLOT_MEAL = {morning:"breakfast", midday:"lunch", evening:"dinner", night:null};
const SUPP_MEAL_SLOT = {breakfast:"morning", lunch:"midday", dinner:"evening", snacks:"midday"};
/* slot: where it goes · meal: "fat" = with your fattiest main meal, "food" = with a meal,
   "apart" = away from calcium/dairy · firm: research timing beats your habit */
const SUPP_RULES = [
  {key:"melatonin", re:/melatonin/i, slot:"night", firm:true, short:"before bed", why:"A sleep-timing signal, so it goes shortly before bed."},
  {key:"caffeine", re:/caffeine|pre.?workout|preworkout|energy shot|guarana/i, slot:"morning", firm:true, late:true, short:"early, not within 6 h of bed", why:"Caffeine even 6 hours before bed cut sleep by over an hour (Drake 2013)."},
  {key:"casein", re:/casein|night.?time protein|pm protein/i, slot:"night", firm:true, short:"before bed", why:"40 g of protein before sleep raised overnight muscle building about 22% (Res 2012)."},
  {key:"iron", re:/\biron\b|ferrous|ferric|bisglycinate iron/i, nut:"Iron", slot:"morning", meal:"apart", firm:true, short:"morning, away from dairy and coffee", why:"Absorbed best in the morning (Stoffel 2017). Vitamin C helps; calcium, dairy, coffee and tea cut absorption."},
  {key:"creatine", re:/creatine/i, slot:"morning", meal:"food", card:"with carbs and protein", short:"daily, with a meal", why:"3–5 g every day keeps muscle stores full; with carbs and protein it's retained more consistently (ISSN 2017)."},
  {key:"multi", re:/multi.?vit|multivitamin|\bmulti\b/i, slot:"morning", meal:"food", card:"needs a meal", short:"with breakfast", why:"Its fat-soluble vitamins need a meal, and food is easier on the stomach."},
  {key:"vitd", re:/vitamin d|\bd3\b|\bd-3\b|cholecalciferol|\bk2\b/i, nut:"Vitamin D", slot:"meal", meal:"fat", card:"fat helps it absorb", short:"with your fattiest meal", why:"D3 peaked 32% higher taken with a fat-containing meal (Dawson-Hughes 2015)."},
  {key:"omega3", re:/fish oil|omega|\bepa\b|\bdha\b|krill|cod liver|algal oil/i, slot:"meal", meal:"fat", card:"fat helps it absorb", short:"with a meal that has fat", why:"Better absorbed with dietary fat, and fewer fishy burps."},
  {key:"bvit", re:/\bb.?12\b|b.?complex|cobalamin|methylcobalamin|biotin|\bb6\b|folate|folic/i, nut:"Vitamin B12", slot:"morning", short:"morning", why:"Water-soluble; most people take B vitamins in the morning."},
  {key:"vitc", re:/vitamin c|ascorbic/i, nut:"Vitamin C", slot:"morning", short:"morning, pairs with iron", why:"Vitamin C helps iron absorb, so it pairs with an iron dose."},
  {key:"calcium", re:/calcium/i, nut:"Calcium", slot:"evening", meal:"food", card:"with food, 500 mg or less", short:"with dinner, 500 mg or less", why:"Absorbed best 500 mg or less at a time, with food; keep it hours apart from iron and zinc."},
  {key:"zinc", re:/\bzinc\b/i, nut:"Zinc", slot:"evening", meal:"food", card:"easier on the stomach", short:"with a meal, apart from iron", why:"Can upset an empty stomach, so take it with a meal; apart from iron and calcium."},
  {key:"magnesium", re:/magnesium/i, nut:"Magnesium", slot:"night", short:"evening or before bed", why:"Evening is the usual habit. Evidence that it improves sleep is weak (Mah & Pitre 2021)."},
  {key:"probiotic", re:/probiotic|lactobac|bifido|boulardii/i, slot:"morning", meal:"food", card:"with or before food", short:"with or before a meal", why:"Survived best taken with or just before a meal with some fat (Tompkins 2011, lab model)."},
  {key:"fiber", re:/psyllium|fiber|fibre|metamucil|inulin/i, slot:"midday", meal:"food", card:"with a full glass of water", short:"with a meal and water", why:"With a meal and a full glass of water."},
  {key:"electrolyte", re:/electrolyte|lmnt|liquid i\.?v|hydration|salt tab|sodium tab/i, slot:"midday", short:"around training", why:"Around training or on hot, sweaty days."},
  {key:"protein", re:/whey|protein|isolate|gainer/i, slot:"gap", short:"when you're short on protein", why:"Total daily protein matters most, so it's suggested when food leaves you short."},
  {key:"collagen", re:/collagen/i, slot:"morning", short:"any time", why:"Any time of day works."}
];
const SUPP_NUT_RULE = {"Vitamin D":"vitd","Iron":"iron","Calcium":"calcium","Zinc":"zinc","Magnesium":"magnesium","Vitamin B12":"bvit","Vitamin C":"vitc"};
/* 2026.12.08-b: a label amount in the daily value's unit. IU converts by the nutrient's own factor
   (vitamin D: 40 IU = 1 mcg); it was taken as mg, so a cup of milk's 120 IU of vitamin D counted
   as 120 mg and the plan said food "already covered" it (571,429%). */
function suppAmtIn(x, dv){
  const u = String(x.u||"").toLowerCase(), amt = +x.amt||0;
  if(u==="iu") return dv.iu>0 ? amt/dv.iu : 0;
  return amt*(WT2MG[u]||1)/(WT2MG[dv.unit]||1);
}
function suppRule(f){
  if(!f) return null;
  const n = String(f.n||"");
  let r = SUPP_RULES.find(x=>x.re.test(n));
  if(!r && +f.p>=15) r = SUPP_RULES.find(x=>x.key==="protein");
  if(!r){
    /* by its biggest nutrient, as a share of the daily value */
    let best = null;
    (f.nutrs||[]).forEach(x=>{
      const disp = canonNutr(x.n), k = SUPP_NUT_RULE[disp], dv = NUTR_DV[disp]; if(!k || !dv) return;
      const amt = suppAmtIn(x, dv), pct = amt/dv.dv;
      if(!best || pct>best.pct) best = {k, pct};
    });
    if(best) r = SUPP_RULES.find(x=>x.key===best.k);
  }
  return r || {key:"other", slot:"morning", short:"your usual time", why:"No research timing for this one, so it follows your habit."};
}
function suppSlotOfHour(h){ return h<4 ? "night" : h<11 ? "morning" : h<16 ? "midday" : h<20.5 ? "evening" : "night"; }
/* your habit: the hour you usually log it (3+ timed logs in the last 30 days) */
function suppHabitSlot(name){
  const T = todayStr(), hrs = [];
  for(let i=0;i<30;i++){ const k = addDays(T,-i), a = (((S.days[k]||{}).meals||{}).supplements)||[];
    a.forEach(e=>{ if(e && e.n===name && e.t){ const d = new Date(e.t); hrs.push(d.getHours()+d.getMinutes()/60); } }); }
  if(hrs.length<3) return null;
  hrs.sort((a,b)=>a-b);
  return suppSlotOfHour(hrs[Math.floor(hrs.length/2)]);
}
/* which main meal tends to carry the most fat for you (14 days), for "with fat" supplements */
function suppFattiestMeal(){
  const T = todayStr(), sum = {breakfast:0, lunch:0, dinner:0}, n = {breakfast:0, lunch:0, dinner:0};
  for(let i=1;i<=14;i++){ const ms = ((S.days[addDays(T,-i)]||{}).meals)||{};
    Object.keys(sum).forEach(m=>{ const f = (ms[m]||[]).reduce((a,e)=>a+(+e.f||0),0); if(f>0){ sum[m] += f; n[m]++; } }); }
  let best = "dinner", bv = -1;
  Object.keys(sum).forEach(m=>{ const v = n[m] ? sum[m]/n[m] : 0; if(v>bv){ bv = v; best = m; } });
  return bv>0 ? best : "dinner";
}
/* what your FOOD (not supplements) gave of a nutrient's target, averaged over the last 7 finished days */
function foodNutrShare(disp){
  const dv = NUTR_DV[disp]; if(!dv) return null;
  const ct = ((S.goals||{}).nutrTargets||{})[disp];
  const tgtObj = typeof defaultNutrTarget==="function" ? defaultNutrTarget(disp) : null;
  const target = ct && ct.val>0 && WT2MG[ct.unit] ? ct.val*(WT2MG[ct.unit])/(WT2MG[dv.unit]||1) : tgtObj ? tgtObj.val : dv.dv;
  if(!(target>0)) return null;
  const T = todayStr(), vals = [];
  for(let i=1;i<=7;i++){ const k = addDays(T,-i); if(typeof isLocked==="function" && isLocked(k)) continue;
    const ms = ((S.days[k]||{}).meals)||{}; let food = 0, any = false;
    MEALS.forEach(m=>{ if(m==="supplements") return; (ms[m]||[]).forEach(e=>{ if(!e || e.kind==="supp") return; any = true;
      (e.nutrs||[]).forEach(x=>{ if(canonNutr(x.n)===disp) food += suppAmtIn(x, dv); }); }); });
    if(any) vals.push(food); }
  if(vals.length<3) return null;
  return {pct: vals.reduce((a,v)=>a+v,0)/vals.length/target*100, days: vals.length, unit: dv.unit};
}
/* the plan for day ds: every saved supplement, placed in a slot, with today's notes */
function suppPlan(ds){
  ds = ds || todayStr();
  const supps = (typeof myFoods==="function" ? myFoods() : (S.customFoods||[])).filter(f=>f && f.kind==="supp");
  if(!supps.length) return {items:[], slots:{morning:[],midday:[],evening:[],night:[]}, none:true};
  const isT = ds===todayStr(), now = new Date(), hr = now.getHours()+now.getMinutes()/60;
  const taken = {}; ((((S.days[ds]||{}).meals)||{}).supplements||[]).forEach(e=>{ if(e && e.n) taken[e.n] = (taken[e.n]||0)+1; });
  const t = totals(ds), pGoal = (typeof dayMacGoals==="function" ? dayMacGoals(ds).p : (S.goals||{}).protein) || 0;
  const fatMeal = suppFattiestMeal(), msToday = (((S.days[ds]||{}).meals)||{});
  const items = supps.map(f=>{
    const rule = suppRule(f), habit = suppHabitSlot(f.n);
    let slot = f.when && SUPP_SLOTS.indexOf(f.when)>=0 ? f.when : null, src = slot ? "you" : "";
    if(!slot && habit && !rule.firm){ slot = habit; src = "habit"; }
    if(!slot){ slot = rule.slot==="meal" ? SUPP_MEAL_SLOT[fatMeal] : rule.slot==="gap" ? "midday" : rule.slot; src = "research"; }
    const meal = rule.slot==="meal" && src==="research" ? fatMeal : (SUPP_SLOT_MEAL[slot]||null);
    const it = {f, rule, slot, meal, src, taken: taken[f.n]||0, notes:[], prio:1};
    /* today's data */
    if(rule.key==="protein"){
      const gap = Math.round(pGoal - t.p);
      it.gap = gap;
      if(pGoal>0 && gap>=15){ it.notes.push(gap+" g short of protein today; one serving adds "+Math.round(+f.p||0)+" g."); it.prio = 3; }
      else if(pGoal>0){ it.notes.push("Protein is on track today."); it.prio = 0; }
    }
    if(rule.nut){
      const sh = foodNutrShare(rule.nut);
      if(sh){ if(sh.pct<70){ it.notes.push("Your food gave "+Math.round(sh.pct)+"% of your "+rule.nut+" target over the last "+sh.days+" days."); it.prio = Math.max(it.prio, 2); }
              else if(sh.pct>=100){ it.notes.push("Your food already covered "+rule.nut+" ("+Math.round(sh.pct)+"% over "+sh.days+" days)."); it.prio = Math.min(it.prio, 0); } }
    }
    if(rule.key==="creatine"){
      let n7 = 0; for(let i=1;i<=7;i++){ const a = (((S.days[addDays(ds,-i)]||{}).meals||{}).supplements)||[]; if(a.some(e=>e && e.n===f.n)) n7++; }
      it.notes.push("Taken "+n7+" of the last 7 days; it works by being daily.");
    }
    if(rule.meal==="fat" && isT && !it.taken){
      /* only a meal you just had (logged in the last 2 hours) with 10 g+ fat counts as "now" */
      const fresh = ["dinner","lunch","breakfast","snacks"].find(m=>{ const a = msToday[m]||[];
        return a.reduce((s2,e)=>s2+(+e.f||0),0)>=10 && a.some(e=>e.t && now.getTime()-e.t <= 2*3600e3); });
      if(fresh) it.notes.push("Your "+fresh+" had "+Math.round((msToday[fresh]||[]).reduce((a,e)=>a+(+e.f||0),0))+" g fat, a good time to take it now.");
    }
    if(rule.late && isT && hr>=14){ it.notes.push("It's after 2 pm: caffeine within 6 hours of bed costs sleep."); it.lateWarn = true; }
    if(rule.key==="iron"){
      const dairy = ["breakfast","lunch","dinner"].some(m=>(msToday[m]||[]).some(e=>/milk|yogurt|cheese|dairy/i.test(e.n||"")));
      if(dairy) it.notes.push("Leave a couple of hours after dairy or coffee.");
    }
    return it;
  });
  const slots = {morning:[], midday:[], evening:[], night:[]};
  items.forEach(it=>slots[it.slot].push(it));
  SUPP_SLOTS.forEach(s=>slots[s].sort((a,b)=>b.prio-a.prio || a.f.n.localeCompare(b.f.n)));
  /* 2026.12.08-b: midnight to 4 AM is before the new day's first slot: nothing of today's is due yet.
     It read as Night, the last slot, so at 12:30 AM every supplement, caffeine too, showed as due. */
  const nowSlot = hr<4 ? null : suppSlotOfHour(hr);
  return {items, slots, nowSlot, isT, fatMeal};
}
/* supplements that belong with this meal (not yet taken that day) — for meal ideas and the plan */
function suppsForMeal(meal, ds){
  const p = suppPlan(ds); if(p.none) return [];
  return p.items.filter(it=>!it.taken && it.meal===meal && it.rule.key!=="protein" && it.rule.meal!=="apart" && !it.lateWarn);
}
/* serving to log: the amount you logged last time, else one serving */
function suppServ(f){ const ls = S.lastServ && S.lastServ[f.n]; return ls && ls.u==="serv" && ls.q>0 && ls.q<20 ? ls.q : 1; }
/* add the right supplements to a meal idea's items (they log to Supplements when added) */
function addSuppsToMeal(m, meal, ds){
  if(!m || !m.items) return m;
  const have = new Set(m.items.map(it=>it.f.n));
  suppsForMeal(meal, ds).forEach(it=>{ if(!have.has(it.f.n)) m.items.push({f:it.f, serv:suppServ(it.f), role:"supp", why:it.rule.card || it.rule.short}); });
  return m;
}
/* log one supplement now (Undo returns the record) */
function logSupp(name, ds){
  const f = findFood(name); if(!f) return null;
  return logItems([{f, serv:suppServ(f)}], "supplements", ds||todayStr());
}
/* the diary's Supplements row (today): what's due now (tap to log) and what comes later */
function suppDueHtml(ds){
  if(ds!==todayStr()) return "";
  const p = suppPlan(ds); if(p.none) return "";
  const cur = SUPP_SLOTS.indexOf(p.nowSlot);
  const skip = it=> it.taken || it.lateWarn || (it.rule.key==="protein" && it.prio<1);
  const due = p.items.filter(it=>!skip(it) && SUPP_SLOTS.indexOf(it.slot)<=cur).sort((a,b)=>b.prio-a.prio);
  const later = p.items.filter(it=>!skip(it) && SUPP_SLOTS.indexOf(it.slot)>cur);
  if(!due.length && !later.length){
    /* 2026.12.08-b: caffeine held back after 2 pm isn't "in": it said "All of today's supplements are in ✓" */
    const held = p.items.filter(it=>!it.taken && it.lateWarn);
    if(held.length) return '<div class="supnext"><span class="sn-done">'+esc(held.map(it=>it.f.n).join(", "))+' left: too late for caffeine today.</span></div>';
    return p.items.some(it=>it.taken) ? '<div class="supnext"><span class="sn-done">All of today\'s supplements are in ✓</span></div>' : "";
  }
  /* 2026.12.02-o: one row each for Due and Later; the chips swipe sideways instead of wrapping */
  return '<div class="supnext">'+
    (due.length ? '<div class="sn-row"><span class="sn-l">Due</span><div class="sn-scroll">'+due.map(it=>'<button class="sn-chip" data-sn="'+esc(it.f.n)+'" title="'+esc(it.rule.short)+'"><i aria-hidden="true">+</i>'+esc(it.f.n)+'</button>').join("")+'</div></div>' : "")+
    (later.length ? '<div class="sn-row"><span class="sn-l">Later</span><div class="sn-scroll">'+later.slice(0,4).map(it=>'<span class="sn-later">'+esc(it.f.n)+' · '+SUPP_SLOT_LABEL[it.slot].toLowerCase()+'</span>').join("")+'</div></div>' : "")+
  '</div>';
}

