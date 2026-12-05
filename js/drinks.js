/* ============ DRINKS (2026.12.04-f) ============
   The Water panel grew into Drinks: water, caffeine (coffee, tea, energy drinks, pre-workout)
   and alcohol, read from everything you log and checked against your body, sleep, training,
   energy and goals.

   A drink is a food with kind "drink": a type (dt), a volume (mlS), caffeine per serving (caf,
   mg) and, for alcohol, its strength (abv, %). Drinks log to their own Drinks slot; a coffee
   you logged at breakfast still counts everywhere. Foods saved before drinks existed are read
   by name and volume, so old logs count too.

   The numbers, and where they come from:
   Water    The base and the add-ons live in waterCalc (core.js). Workouts add sweat: 0.5–2 L an
            hour (ACSM position stand, Sawka et al. 2007); weight training about 0.7 L an hour
            (Gordon et al. 1985). Fuel adds a conservative 0.5 L an hour, scaled to your size
            (75 kg = 1×, clamped 0.8–1.3×), at most 1.5 L a day, since part of your training is
            already in the activity level your base is built on.
   Caffeine EFSA 2015: up to 400 mg a day and 200 mg at a time (about 3 mg/kg) are safe for
            healthy adults. ISSN position stand (Guest et al. 2021): 3–6 mg/kg about 60 min before
            exercise helps performance; 2 mg/kg is about the floor; 9 mg/kg brings side effects.
            Gardiner et al. 2023 (meta-analysis, Sleep Med Rev): caffeine costs about 45 min of
            sleep; a coffee (≈107 mg) should be at least 8.8 h before bed and a pre-workout
            (≈217 mg) 13.2 h. Typical amounts (USDA FoodData Central, FDA, labels): brewed coffee
            96 mg per 8 oz, an espresso shot 64, black tea 47, green tea 28, cola 34 per 12 oz,
            Red Bull 80 per 8.4 oz, Monster 160 per 16 oz, Celsius 200 a can, pre-workout ~200 a
            scoop. A number from the label always wins over these.
   Alcohol  NIAAA: a US standard drink is 14 g of alcohol (12 oz beer at 5%, 5 oz wine at 12%,
            1.5 oz spirits at 40%); a binge is 4+ drinks (women) or 5+ (men) in about 2 hours;
            heavy is 8+ (women) or 15+ (men) a week (CDC). US Dietary Guidelines 2020–2025: up to
            1 a day (women) or 2 (men); the 2025–2030 edition dropped the numbers for "drink less".
            Parr et al. 2014: alcohol after training cut muscle protein synthesis 24% even with
            protein (37% with carbs). Barnes et al. 2010/2011: 1 g/kg after hard eccentric work
            deepened strength loss; 0.5 g/kg didn't. Pietilä et al. 2018: HRV recovery during
            sleep fell 9%, 24% and 39% after ≤0.25, 0.25–0.75 and >0.75 g/kg. Sleep guidance:
            stop about 3 hours before bed. Alcohol is 7 kcal a gram. */

const DK_TYPES = [
  {k:"water",   l:"Water",        lg:"Water",              c:"#2f7be6"},
  {k:"coffee",  l:"Coffee & tea", lg:"Coffee & tea",       c:"#9a5b2e"},
  {k:"energy",  l:"Energy",       lg:"Energy drinks",      c:"#c77c00"},
  {k:"shake",   l:"Shake",        lg:"Shakes",             c:"#14a06f"},
  {k:"soft",    l:"Other",        lg:"Juice, soda & milk", c:"#6b6b80"},
  {k:"alcohol", l:"Alcohol",      lg:"Alcohol",            c:"#8e3ec2"}
];
const DK_TYPE = Object.fromEntries(DK_TYPES.map(t=>[t.k, t]));
/* names that look like a drink but are food ("coffee cake", "beer-battered fish", "water chestnuts") */
const DK_NOT_RE = /\b(cake|cookies?|ice cream|candy|bars?|bites|balls|beans?|grounds|creamer|syrup|gum|chips|cereal|granola|muffins?|brownies?|yogurt|pudding|gels?|chews?|powder|sauce|batter(ed)?|vinegar|glaze|marinade|braised|chicken|beef|pork|fish|salmon|shrimp|steak|ribs|wings|cheese|bread|pasta|stew|raisins?|truffles?|chestnuts?|crackers?|popsicle)\b/i;
const DK_NAME = [
  ["energy", /energy drink|red bull|monster|celsius|\bbang\b|\breign\b|ghost energy|c4 energy|alani|rockstar|prime energy|5.?hour|full throttle|\bnos\b|guayaki|yerba mate|\benergy\b/i],
  ["coffee", /coffee|espresso|latte|americano|cappuccino|macchiato|cold brew|mocha|flat white|cortado|doppio|frappuccino|\btea\b|matcha|chai|boba/i],
  ["shake",  /shake|smoothie|protein drink|premier protein|fairlife core|core power|muscle milk|\bensure\b|\bboost\b|\bhuel\b|soylent|slimfast/i],
  ["water",  /\bwater\b|seltzer|sparkling|club soda|electrolyte|liquid i\.?v|\blmnt\b|\bnuun\b|pedialyte|drip drop/i],
  ["soft",   /juice|lemonade|soda|\bpop\b|\bcola\b|\bcoke\b|pepsi|sprite|dr\.? ?pepper|root beer|ginger ale|ginger beer|mountain dew|fanta|kombucha|\bmilk\b|gatorade|powerade|bodyarmor|sports drink|arnold palmer|hot chocolate|cocoa|nesquik|horchata|cider/i]
];
/* What kind of drink an entry or food is, or null for food. */
function drinkType(e){
  if(!e || e.kind==="supp") return null;
  if(e.dt && DK_TYPE[e.dt]) return e.dt;
  if(typeof hyIsAlc==="function" && hyIsAlc(e)) return "alcohol";
  const n = String(e.n||""); if(!n) return null;
  if(e.kind!=="drink" && DK_NOT_RE.test(n)) return null;
  for(const [k, re] of DK_NAME) if(re.test(n)) return k;
  if(e.kind==="drink") return "soft";
  const ml = +e.mlS>0 ? +e.mlS : (typeof massVolume==="function" ? massVolume(e.s)||0 : 0);
  const ld = ml>=60 && typeof liquidDensity==="function" ? liquidDensity(n) : null;
  return ld && !/Oil|Honey|Syrup/.test(ld.label) ? "soft" : null;
}
const dkQty = e => (e.qty==null || isNaN(e.qty)) ? 1 : Math.max(0, +e.qty);
const dkMlPer = e => +e.mlS>0 ? +e.mlS : (typeof massVolume==="function" ? massVolume(e.s)||0 : 0);

/* ---- caffeine ---- */
const DK_DECAF_RE = /decaf|caffeine.?free|herbal|chamomile|peppermint|rooibos|hibiscus|sprite|7.?up|root beer|ginger ale|fanta/i;
/* [name, mg per mL, mL in a usual serving] */
const DK_CAF_RATE = [
  [/\bbang\b|\breign\b/i, 0.63, 473],
  [/celsius|alani|prime energy/i, 0.56, 355],
  [/ghost energy|c4 energy/i, 0.42, 473],
  [/red bull/i, 0.32, 250],
  [/monster|rockstar|full throttle|\bnos\b/i, 0.34, 473],
  [/energy/i, 0.32, 250],
  [/cold brew|nitro/i, 0.43, 473],
  [/instant coffee/i, 0.26, 240],
  [/coffee|drip|brew/i, 0.40, 240],
  [/matcha/i, 0.30, 240],
  [/yerba|guayaki/i, 0.33, 458],
  [/green tea/i, 0.12, 240],
  [/chai/i, 0.20, 240],
  [/\btea\b|boba/i, 0.20, 240],
  [/mountain dew|\bdew\b/i, 0.15, 355],
  [/dr\.? ?pepper|\bcola\b|\bcoke\b|pepsi/i, 0.10, 355]
];
const DK_CAF_BY_TYPE = {coffee:[null, 0.40, 240], energy:[null, 0.32, 250]};
/* typical caffeine (mg) for q servings of mlPer mL each, from the name (or the drink type) */
function drinkCafEst(n, mlPer, q, dt, kind){
  n = String(n||""); q = q>0 ? q : (q===0 ? 0 : 1);
  if(DK_DECAF_RE.test(n)) return 0;
  if(/5.?hour/i.test(n)) return 200*q;
  if(/pre.?workout|preworkout/i.test(n)) return 200*q;
  if(/caffeine (pill|tablet|capsule)|no.?doz|vivarin|caffeine \d+\s?mg/i.test(n)) return 200*q;
  if(kind!=="drink" && DK_NOT_RE.test(n)) return 0;
  const oz = mlPer>0 ? mlPer/HY_ML_OZ : 0;
  if(/latte|cappuccino|flat white|macchiato|cortado|mocha|americano|frappuccino/i.test(n) && !/matcha|chai/i.test(n))
    return 64*(/triple/i.test(n) ? 3 : /double|doppio/i.test(n) ? 2 : !(oz>0) || oz<=12.5 ? 1 : oz<=20.5 ? 2 : 3)*q; /* one shot in a 12 oz, two in 16–20 oz, three past that */
  if(/espresso|doppio|ristretto/i.test(n)) return 64*(/triple/i.test(n) ? 3 : /double|doppio/i.test(n) ? 2 : mlPer>0 ? Math.max(1, Math.round(mlPer/30)) : 1)*q;
  const r = DK_CAF_RATE.find(x=>x[0].test(n)) || DK_CAF_BY_TYPE[dt];
  return r ? r[1]*(mlPer>0 ? mlPer : r[2])*q : 0;
}
/* caffeine in one diary entry: the label's number, the number you saved on the drink, or a
   typical amount (est). null = none. */
function drinkCaf(e){
  if(!e) return null;
  let mg = 0;
  (e.nutrs||[]).forEach(x=>{ if(/caffeine/i.test(x.n||"")){ const u = String(x.u||"").toLowerCase(); mg += u==="g" ? (+x.amt||0)*1000 : (+x.amt||0); } });
  if(mg>0) return {mg:Math.round(mg), est:false, src:"label"};
  if(e.caf!=null && e.caf!=="" && isFinite(+e.caf)) return +e.caf>0 ? {mg:Math.round(+e.caf), est:false, src:"you"} : null;
  const dt = e.kind==="supp" ? null : drinkType(e);
  if(dt==="alcohol") return null;
  const est = drinkCafEst(e.n, dkMlPer(e), dkQty(e), dt, e.kind);
  return est>=1 ? {mg:Math.round(est), est:true, src:"typical"} : null;
}

/* ---- alcohol ---- */
/* [name, % ABV, mL in a usual serving] */
const DK_ABV = [
  [/light beer|bud light|coors light|miller lite|michelob ultra|\blite\b/i, 4.2, 355],
  [/double ipa|\bdipa\b|imperial|barleywine|tripel|quad\b/i, 9, 355],
  [/\bipa\b|pale ale/i, 6.5, 355],
  [/stout|porter/i, 6, 355],
  [/hard seltzer|seltzer hard|white claw|truly|high noon|vizzy/i, 5, 355],
  [/cider/i, 5, 355],
  [/beer|lager|pilsner|\bale\b|hefeweizen|corona|modelo|heineken|budweiser|stella|guinness|michelob|coors|miller/i, 5, 355],
  [/champagne|prosecco|cava|sparkling wine/i, 12, 148],
  [/sangria/i, 10, 148],
  [/mimosa/i, 7, 180],
  [/wine|merlot|cabernet|pinot|chardonnay|sauvignon|riesling|ros[eé]\b|malbec|zinfandel|moscato/i, 12, 148],
  [/sake/i, 15, 180],
  [/soju/i, 17, 60],
  [/liqueur|baileys|kahlua|amaretto|schnapps|fireball/i, 25, 44],
  [/vodka|whiske?y|\brum\b|tequila|\bgin\b|bourbon|scotch|brandy|cognac|mezcal|\bshots?\b/i, 40, 44]
];
/* cocktails: US standard drinks in one, when the strength isn't known */
const DK_COCKTAIL = [
  [/long island/i, 3],
  [/vodka soda|vodka cranberry|rum and coke|rum & coke|gin and tonic|gin & tonic|\bg&t\b|whiske?y (and |& )?coke|highball|screwdriver/i, 1],
  [/cocktail|margarita|martini|mojito|old fashioned|manhattan|negroni|daiquiri|cosmo|pi[nñ]a colada|mai tai|paloma|spritz|\bmule\b|\bsour\b|bloody mary|mixed drink/i, 1.5]
];
function dkAbvFor(n){ const r = DK_ABV.find(x=>x[0].test(String(n||""))); return r ? {abv:r[1], ml:r[2]} : null; }
/* alcohol in one entry: grams, US standard drinks (14 g), and whether it's a typical-amount estimate */
function drinkAlc(e){
  if(!e || typeof hyIsAlc!=="function" || !hyIsAlc(e)) return null;
  const n = String(e.n||""), q = dkQty(e);
  let ml = dkMlPer(e), abv = +e.abv>0 ? +e.abv : 0, est = !(abv>0 && ml>0);
  if(!(abv>0)){
    const ck = DK_COCKTAIL.find(x=>x[0].test(n));
    if(ck) return {g:ck[1]*14*q, std:ck[1]*q, abv:0, ml:ml*q, est:true};
    const t = dkAbvFor(n) || {abv:5, ml:355};
    abv = t.abv; if(!(ml>0)) ml = t.ml;
  } else if(!(ml>0)) ml = (dkAbvFor(n) || {ml:355}).ml;
  const g = ml*q*abv/100*0.789; /* ethanol is 0.789 g per mL */
  return {g, std:g/14, abv, ml:ml*q, est};
}
const dkStdTxt = v => { const r = Math.round(v*10)/10; return (Math.abs(r-Math.round(r))<0.05 ? String(Math.round(r)) : r.toFixed(1)); };
const dkSex = () => { const s = ((S.goals||{}).profile||{}).sex; return s==="f"||s==="female" ? "f" : s==="m"||s==="male" ? "m" : ""; };
const DK_ALC_LIM = {f:{day:1, binge:4, week:8}, m:{day:2, binge:5, week:15}};

/* ---- bedtime: your own setting, else Apple Health (the middle of your last 14 nights), else 11 pm.
   Hours on the night's scale: 23.5 = 11:30 pm, 24.5 = 12:30 am. ---- */
function dkBed(ds){
  ds = ds || viewDate();
  const set = (S.goals||{}).bedtime;
  if(typeof set==="string" && /^\d{1,2}:\d\d$/.test(set)){ const p = set.split(":"); let v = +p[0] + (+p[1])/60; if(v<12) v += 24; return {h:v, src:"you"}; }
  const hl = typeof woHealth==="function" ? woHealth() : null, xs = [];
  if(hl && hl.days && typeof addDays==="function") for(let i=0;i<14;i++){ const o = hl.days[addDays(ds,-i)], v = o && +o.bed; if(v>=18 && v<=30) xs.push(v); }
  if(xs.length>=3){ xs.sort((a,b)=>a-b); const m = xs.length>>1; return {h:xs.length%2 ? xs[m] : (xs[m-1]+xs[m])/2, src:"health", n:xs.length}; }
  return {h:23, src:"default"};
}
const dkBedMs = (ds, bed) => new Date(ds+"T00:00:00").getTime() + bed.h*3600e3;
const dkHClock = h => fmtClock(Math.round(h*12)*5);
const dkMsClock = ms => { const d = new Date(ms); return fmtClock(Math.round((d.getHours()*60+d.getMinutes())/5)*5); };
/* hours before bed a dose should land by: a coffee 8.8 h, a pre-workout-size dose 13.2 h; tea and cola don't need a cut-off */
const dkCutH = mg => mg>=150 ? 13.2 : mg>=60 ? 8.8 : 0;

/* ---- the day, summed up ---- */
function cafDay(ds){
  ds = ds || viewDate();
  const list = (typeof cafEntries==="function" ? cafEntries(ds) : []).slice().sort((a,b)=>(a.t||0)-(b.t||0));
  const mg = Math.round(list.reduce((a,c)=>a+c.mg, 0)), kg = scoreBodyKg();
  const bed = dkBed(ds), bedMs = dkBedMs(ds, bed);
  const late = list.filter(c=>c.t>0 && dkCutH(c.mg)>0 && c.t > bedMs - dkCutH(c.mg)*3600e3);
  const big = list.filter(c=>c.mg>200);
  return {ds, list, mg, est:list.some(c=>c.est), limit:400, dose:200, kg, bed, bedMs, late, big,
    coffeeBy: bedMs - 8.8*3600e3, bigBy: bedMs - 13.2*3600e3,
    perf: kg>0 ? {min:Math.round(kg*2), lo:Math.round(kg*3), hi:Math.round(kg*6)} : null};
}
/* the last 7 days: average, and days on track (≤400 mg, no dose over 200, none too close to bed) */
function cafWeek(ds){
  ds = ds || viewDate();
  let n = 0, sum = 0, ok = 0, withCaf = 0;
  for(let i=0;i<7;i++){
    const k = addDays(ds,-i), dd = S.days[k];
    if(!dd || !dd.meals || !MEALS.some(m=>(dd.meals[m]||[]).length)) continue;
    const c = cafDay(k); n++; sum += c.mg;
    if(c.mg>0){ withCaf++; if(c.mg<=400 && !c.late.length && !c.big.length) ok++; }
  }
  return {n, avg: n ? Math.round(sum/n) : 0, ok, withCaf};
}
/* a dose taken 15–120 min before a workout that day */
function cafPreWorkout(ds, c){
  if(typeof woSessions!=="function") return null;
  const ses = woSessions(ds).filter(s=>s.start!=null);
  for(const x of c.list){
    if(!(x.t>0)) continue;
    const d = new Date(x.t), at = d.getHours()*60+d.getMinutes();
    const s = ses.find(s=>s.start-at>=15 && s.start-at<=120);
    if(s) return {dose:x, gap:s.start-at, start:s.start};
  }
  return null;
}
function alcDay(ds){
  ds = ds || viewDate();
  const d = (S.days||{})[ds] || {}, list = [];
  MEALS.forEach(m=>((d.meals||{})[m]||[]).forEach(e=>{ const x = drinkAlc(e); if(x && x.std>0) list.push({n:String(e.n||""), t:+e.t||0, std:x.std, g:x.g, est:x.est, cal:+e.cal||0, m, id:e.id}); }));
  const ad = alcData(d), std = ad.std, g = std*14;
  const kg = scoreBodyKg(), gkg = kg>0 ? g/kg : null, sex = dkSex(), lim = DK_ALC_LIM[sex || "f"];
  let week = 0;
  for(let i=0;i<7;i++){ const k = addDays(ds,-i), dd = S.days[k]; if(dd && !isLocked(k)) week += alcData(dd).std; }
  const kcal = list.reduce((a,x)=>a+x.cal, 0) + (ad.kcal||0);
  let goalK = 0; try{ goalK = typeof dayDial==="function" ? +dayDial(ds).t||0 : 0; }catch(e){}
  const bed = dkBed(ds), bedMs = dkBedMs(ds, bed);
  const lastT = list.reduce((a,x)=>Math.max(a, x.t||0), 0);
  const tdy = typeof trainDay==="function" ? trainDay(ds) : {train:false}, tmw = typeof trainDay==="function" ? trainDay(addDays(ds,1)) : {train:false};
  return {ds, list, std, g, kg, gkg, sex, lim, week, kcal, goalK, bed, bedMs, stopBy:bedMs-3*3600e3, lastT,
    est:list.some(x=>x.est), hrv: !(g>0) || gkg==null ? null : gkg<=0.25 ? 9 : gkg<=0.75 ? 24 : 39,
    trained: !!(tdy.train && tdy.done), trainTomorrow: !!tmw.train,
    fatigue: std>0 ? Math.min(22, Math.round(std*5*alcBodyFactor())) : 0, waterOz: std*HY_ALC_ML/HY_ML_OZ};
}
/* what this much alcohol means for muscle recovery, by grams per kg of you */
function alcRecoveryTxt(a){
  if(!(a.std>0) || a.gkg==null) return "";
  const gk = (Math.round(a.gkg*100)/100)+" g per kg of you";
  if(a.gkg>=1.5) return gk+": in studies this much after training cut muscle building by a quarter to a third, even with protein";
  if(a.gkg>=1) return gk+": enough to deepen strength loss after hard training";
  if(a.gkg>=0.5) return gk+": about the most that didn't slow muscle recovery in studies; past 1 g per kg it did";
  return gk+": too little to slow muscle recovery in studies";
}
/* water from workouts: 0.5 L an hour (scaled to your size), 1.5 L a day at most */
function drinkWorkoutMl(ds){
  if(typeof woSessions!=="function") return null;
  let mins = 0, n = 0;
  woSessions(ds).forEach(s=>{
    let m = s.hl ? +s.hl.m||0 : (s.start!=null && s.end!=null ? s.end-s.start : 0);
    const logged = (s.items||[]).reduce((a,e)=>a+(typeof woEntryMins==="function" ? woEntryMins(e)||0 : 0), 0);
    m = Math.max(m, logged);
    if(m>=10){ mins += Math.min(m, 240); n++; }
  });
  if(!(mins>0)) return null;
  const kg = scoreBodyKg(), size = kg>0 ? Math.max(0.8, Math.min(1.3, kg/75)) : 1;
  return {ml:Math.min(1500, mins/60*500*size), mins:Math.round(mins), n};
}

/* ---- the add sheet's Drinks tab: your drinks by type, most-used first ---- */
function dkUseCounts(days){
  const out = {}, T = todayStr();
  for(let i=0;i<days;i++){ const dd = S.days[addDays(T,-i)]; if(!dd || !dd.meals) continue; MEALS.forEach(m=>(dd.meals[m]||[]).forEach(e=>{ if(e && e.n) out[e.n] = (out[e.n]||0)+1; })); }
  return out;
}
function dkSheetFoods(){
  const ord = Object.fromEntries(DK_TYPES.map((t,i)=>[t.k, i])), cnt = dkUseCounts(30);
  return myFoods().map((f,i)=>({f, i, t:drinkType(f)})).filter(x=>x.t)
    .sort((a,b)=>(ord[a.t]-ord[b.t]) || ((cnt[b.f.n]||0)-(cnt[a.f.n]||0)) || (a.i-b.i)).map(x=>x.f);
}
function dkSheetHtml(list, rowHtml){
  let last = "";
  return list.map(f=>{ const t = drinkType(f), h = t!==last ? '<div class="dkgrp"><i style="background:'+DK_TYPE[t].c+'"></i>'+esc(DK_TYPE[t].lg)+'</div>' : ""; last = t; return h+rowHtml(f); }).join("");
}

/* ---- logging ---- */
function dkEntryNote(e){
  const a = drinkAlc(e); if(a) return (a.est ? "≈" : "")+dkStdTxt(a.std)+" drink"+(Math.abs(a.std-1)<0.05 ? "" : "s");
  const c = drinkCaf(e); if(c) return (c.est ? "≈" : "")+c.mg+" mg caffeine";
  return "";
}
function dkQuickLog(f){
  const k = viewDate(), d = day(), ls0 = S.lastServ && S.lastServ[f.n];
  const e = buildEntry(f, round2(lastServServings(f, ls0)), ls0 && ls0.u!=="serv" ? {q:ls0.q, u:ls0.u} : null);
  (d.meals.drinks || (d.meals.drinks = [])).push(e);
  save(); renderDiary(); haptic();
  const note = dkEntryNote(e);
  showToast("Logged "+f.n+(note ? " · "+note : (e.cal>0 ? " · "+Math.round(e.cal)+" kcal" : "")), "Undo", ()=>{
    const a2 = ((S.days[k]||{}).meals||{}).drinks || [], i = a2.findIndex(x=>x.id===e.id);
    if(i>=0){ a2.splice(i,1); save(); renderDiary(); }
  });
}

/* ---- the one line under the meters: the most useful thing to know right now ---- */
function dkNudge(ds, w, fl, c, a){
  const live = ds===todayStr(), now = Date.now(), hr = new Date().getHours(), woz = w.target*8;
  const who = a.sex==="m" ? "men" : a.sex==="f" ? "women" : "";
  if(a.std>=a.lim.binge) return {t:dkStdTxt(a.std)+" drinks: a binge-level day"+(who ? " for "+who : "")+" ("+a.lim.binge+"+). Water and food before bed.", c:"bad"};
  if(c.mg>400) return {t:c.mg+" mg of caffeine: over the 400 mg daily limit.", c:"bad"};
  if(c.late.length){ const x = c.late[c.late.length-1]; return {t:x.n+" at "+dkMsClock(x.t)+" is within "+dkCutH(x.mg)+" h of your "+dkHClock(c.bed.h)+" bedtime: expect less sleep.", c:"warn"}; }
  if(c.big.length) return {t:"One dose of "+c.big[0].mg+" mg ("+c.big[0].n+"): over 200 mg at once.", c:"warn"};
  if(a.std>0 && a.trained) return {t:"Alcohol after training slows muscle repair, even with protein.", c:"warn"};
  if(a.std>0 && live && a.lastT>a.stopBy) return {t:"Last drink under 3 h before bed: sleep and recovery take the hit.", c:"warn"};
  if(a.std>a.lim.day) return {t:dkStdTxt(a.std)+" drinks: more than "+a.lim.day+" today. Add "+waterFmt(Math.round(a.waterOz))+" of water.", c:"warn"};
  if(live && hr>=14 && woz>0 && fl<woz*0.5) return {t:"Water is under half your target and it's past 2 PM.", c:"warn"};
  if(a.std>0 && live && now<a.stopBy) return {t:"Last drink by "+dkMsClock(a.stopBy)+" so alcohol is cleared by your "+dkHClock(a.bed.h)+" bedtime.", c:""};
  if(live && c.mg>0 && now<c.coffeeBy) return {t:"Last coffee by "+dkMsClock(c.coffeeBy)+" for your "+dkHClock(c.bed.h)+" bedtime.", c:""};
  if(woz>0 && fl>=woz) return {t:"Water target reached.", c:"ok"};
  if(live && woz>0 && hr>=10 && hr<20) return {t:waterFmt(Math.round(woz-fl))+" of water to go. Spread it out before evening.", c:""};
  return null;
}

/* ---- the Drinks card (the water bar and bottles are painted in renderDiary) ---- */
function paintDrinks(){
  const card = document.getElementById("waterCard"); if(!card) return;
  const ds = viewDate(), d = S.days[ds] || {}, live = ds===todayStr();
  const w = waterCalc(ds), fl = fluidOz(ds), woz = w.target*8, c = cafDay(ds), a = alcDay(ds);
  const $$ = id => document.getElementById(id), set = (id, v) => { const el = $$(id); if(el) el.innerHTML = v; };
  const wN = v => waterMet() ? waterNum(v).toLocaleString() : Math.round(+v||0).toLocaleString();
  /* the three meters */
  set("dkWaterV", wN(fl)+(woz>0 ? '<small>/'+wN(woz)+' '+waterUnit()+'</small>' : '<small> '+waterUnit()+'</small>'));
  set("dkWaterS", woz>0 ? (fl>=woz ? "target reached" : esc(waterFmt(Math.round(woz-fl)))+" to go") : "no target yet");
  set("dkCafV", c.mg+'<small> mg</small>');
  set("dkCafS", c.mg>400 ? "over 400 mg" : live && c.mg>0 && Date.now()<c.coffeeBy ? "last by "+dkMsClock(c.coffeeBy) : c.late.length ? "late for bed" : "of 400 mg");
  const cf = $$("dkCafFill"); if(cf){ cf.style.width = Math.min(100, c.mg/4)+"%"; cf.className = c.mg>400 ? "lo" : c.mg>300 ? "mid" : ""; }
  set("dkAlcV", dkStdTxt(a.std)+'<small> drink'+(dkStdTxt(a.std)==="1" ? "" : "s")+'</small>');
  set("dkAlcS", a.week>0 ? "week "+dkStdTxt(a.week)+" of "+a.lim.week : "none this week");
  const af = $$("dkAlcFill"); if(af){ af.style.width = Math.min(100, a.std/a.lim.binge*100)+"%"; af.className = a.std>=a.lim.binge ? "lo" : a.std>a.lim.day ? "mid" : ""; }
  const strip = $$("drinkStrip");
  if(strip) strip.querySelectorAll("[data-dk]").forEach(b=>b.onclick = ()=>openDrinksInfo());
  const nd = $$("drinkNudge"), nu = dkNudge(ds, w, fl, c, a);
  if(nd){ nd.textContent = nu ? nu.t : ""; nd.className = "dknudge"+(nu && nu.c ? " "+nu.c : ""); nd.style.display = nu ? "" : "none"; }
  /* one tap for the drinks you have most */
  const qb = $$("drinkQuick");
  if(qb){
    const cnt = dkUseCounts(30), mine = dkSheetFoods().map((f,i)=>({f, i, c:cnt[f.n]||0})).sort((x,y)=>(y.c-x.c) || (x.i-y.i)).slice(0,6);
    qb.innerHTML = mine.map(x=>'<button type="button" class="chip dkq" data-dkq="'+esc(x.f.n)+'"><i style="background:'+DK_TYPE[drinkType(x.f)].c+'"></i>'+esc(x.f.n)+'</button>').join("")
      + '<button type="button" class="chip dkq dknew" id="dkAddBtn">'+(mine.length ? "+ More" : "+ Add a drink")+'</button>';
    qb.querySelectorAll("[data-dkq]").forEach(b=>b.onclick = ()=>{ const f = findFood(b.dataset.dkq); if(f) dkQuickLog(f); });
    $$("dkAddBtn").onclick = ()=>openSheet("drinks");
  }
  /* what you logged to Drinks, by type */
  const lb = $$("drinkList");
  if(lb){
    const items = (d.meals||{}).drinks || [], groups = {};
    items.forEach(e=>{ const t = drinkType(e) || "soft"; (groups[t] = groups[t] || []).push(e); });
    let html = DK_TYPES.filter(t=>groups[t.k]).map(t=>{
      const es = groups[t.k];
      const tot = t.k==="alcohol" ? dkStdTxt(es.reduce((s,e)=>s+((drinkAlc(e)||{}).std||0), 0))+" drinks"
        : (t.k==="coffee" || t.k==="energy") ? es.reduce((s,e)=>s+((drinkCaf(e)||{}).mg||0), 0)+" mg"
        : waterFmt(Math.round(es.reduce((s,e)=>s+(typeof hyEntryMl==="function" ? hyEntryMl(e) : 0), 0)/HY_ML_OZ));
      return '<div class="dkg"><div class="dkgh"><i style="background:'+t.c+'"></i>'+esc(t.lg)+'<span>'+esc(tot)+'</span></div>'+es.map(e=>{
        const note = dkEntryNote(e), amt = typeof entryAmount==="function" ? entryAmount(e) : (e.s||"");
        return '<div class="logrow dkrow"><span class="nm"><span class="nmt">'+esc(e.n)+'</span><span class="nmline"><span class="nmsub">'+esc(amt)+(note ? " · "+esc(note) : "")+'</span></span></span><span class="kc">'+Math.round(+e.cal||0)+'</span><button class="logdel" data-dkdel="'+esc(e.id)+'" aria-label="Remove '+esc(e.n)+'">×</button></div>';
      }).join("")+'</div>';
    }).join("");
    const elsewhere = [];
    MEALS.filter(m=>m!=="drinks" && m!=="supplements").forEach(m=>((d.meals||{})[m]||[]).forEach(e=>{ if(drinkType(e)) elsewhere.push(esc(e.n)+" <span>("+esc(MEAL_LABEL[m])+")</span>"); }));
    if(elsewhere.length) html += '<div class="dkelse">Also counted from your meals: '+elsewhere.join(", ")+'</div>';
    lb.innerHTML = html; lb.style.display = html ? "" : "none";
    lb.querySelectorAll("[data-dkdel]").forEach(b=>b.onclick = ev=>{
      ev.stopPropagation();
      const dd = S.days[ds]; if(!dd || !dd.meals) return;
      const arr = dd.meals.drinks || [], ix = arr.findIndex(e=>e.id===b.dataset.dkdel); if(ix<0) return;
      const gone = arr[ix]; arr.splice(ix, 1); save(); renderDiary();
      showToast("Removed "+gone.n, "Undo", ()=>{ const d2 = S.days[ds]; if(!d2) return; const a2 = d2.meals.drinks || (d2.meals.drinks = []); if(a2.some(e=>e.id===gone.id)) return; a2.splice(Math.min(ix, a2.length), 0, gone); save(); renderDiary(); });
    });
  }
  /* the header: + adds a drink; folded, the icon counts what's logged */
  const add = $$("drinkAdd"); if(add) add.onclick = ev=>{ ev.stopPropagation(); openSheet("drinks"); };
  const bd = $$("drinkBadge"), nAll = ((d.meals||{}).drinks||[]).length;
  if(bd){ bd.textContent = nAll; bd.classList.toggle("on", nAll>0); }
}

/* ---- the Drinks info sheet: today's numbers first, research folded under Sources ---- */
function drinksInfo(){
  const ds = viewDate(), w = waterCalc(ds), fl = fluidOz(ds), woz = w.target*8, c = cafDay(ds), a = alcDay(ds), wk = cafWeek(ds);
  const live = ds===todayStr(), bedT = dkHClock(c.bed.h);
  const bedSrc = c.bed.src==="health" ? "from Apple Health, the middle of your last "+c.bed.n+" nights" : c.bed.src==="you" ? "you set it" : "a default; set yours below or import Apple Health";
  const rows = [];
  rows.push('<div class="irow">Water, caffeine and alcohol from everything you log, checked against your body, your sleep, your training and your goals. Save a drink once (+ on Drinks › Create new drink) and it’s one tap after that.</div>');
  /* water */
  const wo = drinkWorkoutMl(ds);
  rows.push('<div class="irow"><b>Water:</b> '+(woz>0 ? esc(waterFmt(fl))+' of '+esc(waterFmt(woz))+' so far. Your target starts from your burn ('+Math.round(w.tdee).toLocaleString()+' kcal, '+esc(w.tier)+')' : 'No target yet: add your stats on Profile and it sets itself')+
    ' and rises for fiber supplements, alcohol, a salty or high-protein day, a sick day'+(wo ? ' and today’s '+wo.mins+' min of training (+'+esc(waterFmt(Math.round(wo.ml/HY_ML_OZ)))+')' : ' and workouts')+
    '. Coffee, tea, milk, shakes and juice count toward it; alcohol doesn’t. Open Drinks for today’s breakdown.</div>');
  /* caffeine */
  const pre = cafPreWorkout(ds, c);
  let cTxt = (c.mg>0 ? c.mg+' mg today'+(c.est ? ' (some are typical amounts: save the label’s number on the drink for exact ones)' : '') : 'None logged today')+'. Keep it to 400 mg a day and 200 mg at a time.';
  cTxt += ' For your '+bedT+' bedtime ('+bedSrc+'): a coffee by '+dkMsClock(c.coffeeBy)+', a big dose like a pre-workout or a large energy drink by '+dkMsClock(c.bigBy)+'. Tea and cola are small enough not to need a cut-off.';
  if(c.late.length) cTxt += ' Today '+c.late.map(x=>esc(x.n)+' at '+dkMsClock(x.t)).join(" and ")+' landed inside that window: expect about 45 minutes less sleep.';
  if(c.perf) cTxt += ' Before a workout, '+c.perf.lo+'–'+c.perf.hi+' mg (3–6 mg per kg of you) about an hour before helps performance; '+c.perf.min+' mg is about the least that does.';
  if(pre) cTxt += ' Today’s '+esc(pre.dose.n)+' came '+pre.gap+' min before your workout'+(pre.gap>=30 && pre.gap<=90 ? ': well timed.' : '.');
  if(wk.withCaf) cTxt += ' Last 7 days: '+wk.avg+' mg a day on average; '+wk.ok+' of '+wk.withCaf+' day'+(wk.withCaf===1 ? '' : 's')+' with caffeine stayed on track (under 400 mg, no dose over 200, none too close to bed).';
  const en = +((S.days[ds]||{}).energy)||0;
  if(en>=1 && en<=2 && c.mg>=200) cTxt += ' You logged low energy with '+c.mg+' mg in: more caffeine hides tiredness rather than fixing it; sleep and enough food do.';
  rows.push('<div class="irow"><b>Caffeine:</b> '+cTxt+'</div>');
  /* alcohol */
  const sexTxt = a.sex ? (a.sex==="m" ? "men" : "women") : "women (set your sex on Profile for your numbers)";
  let aTxt = a.std>0 ? dkStdTxt(a.std)+' standard drink'+(dkStdTxt(a.std)==="1" ? "" : "s")+' today ('+Math.round(a.g)+' g of alcohol'+(a.est ? ', partly typical amounts' : '')+')' : 'None logged today';
  aTxt += '. A standard drink is 14 g: 12 oz of 5% beer, 5 oz of wine or 1.5 oz of spirits. For '+sexTxt+': up to '+a.lim.day+' a day, '+a.lim.binge+'+ at once is a binge, '+a.lim.week+'+ a week is heavy. This week: '+dkStdTxt(a.week)+'.';
  if(a.std>0){
    const rec = alcRecoveryTxt(a); if(rec) aTxt += ' Recovery: '+esc(rec)+(a.trained ? ', and you trained today' : a.trainTomorrow ? ', with training tomorrow' : '')+'.';
    if(a.hrv) aTxt += ' Sleep: at this much, overnight recovery (HRV) drops about '+a.hrv+'%; stop by '+dkMsClock(a.stopBy)+', 3 hours before bed.';
    aTxt += ' Calories: '+Math.round(a.kcal).toLocaleString()+' kcal'+(a.goalK>0 ? ', '+Math.round(a.kcal/a.goalK*100)+'% of today’s goal' : '')+' ('+Math.round(a.g*7)+' from the alcohol itself, 7 kcal a gram).';
    aTxt += ' Tomorrow: about +'+a.fatigue+' on the fatigue estimate, and your water target is up '+esc(waterFmt(Math.round(a.waterOz)))+' today.';
  }
  rows.push('<div class="irow"><b>Alcohol:</b> '+aTxt+'</div>');
  /* bedtime */
  const bh = Math.floor(c.bed.h%24), bm = Math.round((c.bed.h%1)*60)%60, bv = String(bh).padStart(2,"0")+":"+String(bm).padStart(2,"0");
  rows.push('<div class="irow ikeep dkbedrow"><span><b>Bedtime</b> · '+bedT+' · '+esc(bedSrc)+'</span><span class="dkbedin"><input type="time" id="dkBedIn" value="'+bv+'" aria-label="Your usual bedtime">'+(c.bed.src==="you" ? '<button type="button" class="wlink" id="dkBedAuto">Use Apple Health</button>' : '')+'</span></div>');
  /* research: <strong>, not <b>, so these fold into Research and sources instead of becoming topics */
  rows.push('<div class="irow"><strong>Water:</strong> sweat runs 0.5–2 L an hour of exercise (ACSM, Sawka et al. 2007) and about 0.7 L an hour lifting (Gordon et al. 1985). Fuel adds 0.5 L an hour scaled to your size, at most 1.5 L a day. Coffee hydrates like water at normal amounts (Killer et al. 2014); alcohol adds about 5 oz of urine per drink (Eggleton 1942).</div>');
  rows.push('<div class="irow"><strong>Caffeine limits:</strong> up to 400 mg a day and 200 mg at a time (about 3 mg per kg) are safe for healthy adults; 200 mg a day in pregnancy (EFSA 2015). Typical amounts: brewed coffee 96 mg per 8 oz, espresso 64 a shot, black tea 47, green tea 28, cola 34 per 12 oz, Red Bull 80 per 8.4 oz, Monster 160 per 16 oz (USDA FoodData Central, FDA 2018). The label’s number always wins.</div>');
  rows.push('<div class="irow"><strong>Caffeine and sleep:</strong> caffeine cut about 45 minutes of sleep; a coffee should be 8.8 h before bed and a pre-workout 13.2 h (Gardiner et al. 2023, a meta-analysis). For performance, 3–6 mg per kg about 60 min before exercise; side effects climb near 9 mg per kg (ISSN, Guest et al. 2021).</div>');
  rows.push('<div class="irow"><strong>Alcohol amounts:</strong> a US standard drink is 14 g; a binge is 4+ drinks for women or 5+ for men in about 2 hours (NIAAA); heavy drinking is 8+ or 15+ a week (CDC 2024). The 2020–2025 Dietary Guidelines said up to 1 or 2 a day; the 2025–2030 edition says drink less for better health.</div>');
  rows.push('<div class="irow"><strong>Alcohol and recovery:</strong> after training, alcohol cut muscle protein synthesis 24% even with protein (Parr et al. 2014); 1 g per kg deepened strength loss after hard eccentric work but 0.5 g per kg didn’t (Barnes et al. 2010, 2011); HRV recovery during sleep fell 9%, 24% and 39% after up to 0.25, 0.25–0.75 and over 0.75 g per kg (Pietilä et al. 2018). Next-day fatigue grows with the dose (Ebrahim et al. 2013).</div>');
  return {t:"Drinks", b:rows.join("")};
}
function openDrinksInfo(){
  openInfo("waterinfo");
  const inp = document.getElementById("dkBedIn");
  if(inp) inp.onchange = ()=>{ if(/^\d{2}:\d{2}$/.test(inp.value)){ S.goals.bedtime = inp.value; save(); renderDiary(); openDrinksInfo(); } };
  const au = document.getElementById("dkBedAuto");
  if(au) au.onclick = ()=>{ delete S.goals.bedtime; save(); renderDiary(); openDrinksInfo(); };
}
/* the diary drew before this file loaded (app.js, then workouts.js), without the drinks math: the
   water target missed logged alcohol and caffeine read the old way. Draw it again now, like workouts.js. */
if(typeof renderDiary==="function") renderDiary();
