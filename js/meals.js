"use strict";
/* ============ MEAL BUILDER (2026.11.30-g) ============
   Puts whole meals together out of foods you already log. Logging stays
   one food at a time; this only suggests, and only from your own history
   (never a food you haven't logged or saved).

   How it works, and where each idea comes from:
   1. Baskets. Every meal you've logged in the last 60 days is a basket of
      foods. Counting how often each food appears at each meal, and how often
      two foods share a basket (support and confidence), is the Apriori
      approach Guan et al. used on meal occasions to find which foods people
      eat together.
   2. Candidates. (a) Meals you repeat as-is. (b) Meals grown from a protein
      you eat at this time of day, adding the food you most often pair with
      it for each spot on the plate: a carb, a vegetable or fruit, a sauce.
      So chicken + rice + soy sauce comes together even if you've only ever
      logged them as chicken + rice and rice + soy sauce.
   3. Time of day. Only foods you actually eat at this meal are used
      (lunch and dinner share, breakfast and snacks stay their own), the way
      Carbon's Smart Suggestions keep a food inside the meal you usually log
      it in. Needs a few logged meals first, like Carbon's week of logging.
   4. Portions (2026.11.30-h, strict). Every food comes in at the exact
      amount you log it at this meal: the amount you've logged most often
      (ties go to the most recent), shown in that food's own units, so
      4 oz of chicken and 1 cup of rice read "4 oz" and "1 cup". Nothing is
      resized. Your calories left only rank the ideas and say how a meal
      fits; the share each meal gets is learned from your days (default:
      breakfast smallest, dinner largest, as in NHANES).
   5. New combinations. Alongside meals you repeat, one idea can pair a
      protein and a carb you eat at this meal but have never had together,
      plus the sauce or vegetable that goes with that carb. Still only
      your foods.
   6. Variety. At most one idea per main protein, and a meal you already ate
      today drops down the list.
   7. Photos. Each food brings its photo (foodPhoto), and logging the meal
      puts those photos in your day. */

const MB_DAYS = 60;
const MB_SLOTS = ["breakfast","lunch","dinner","snacks"];
const MB_DEFAULT_SHARE = {breakfast:0.25, lunch:0.32, dinner:0.33, snacks:0.10};
const MB_VEG = /broccoli|spinach|salad|lettuce|kale|pepper|onion|carrot|green bean|asparagus|zucchini|cucumber|tomato|veg|cauliflower|brussels|cabbage|mushroom|corn|peas\b|edamame|greens|berr|apple|banana|orange|grape|mango|pineapple|fruit|avocado|melon|peach|pear|kiwi|cherr/i;
const MB_SAUCE = /sauce|dressing|ketchup|mustard|mayo|salsa|syrup|honey|seasoning|spice|vinegar|sriracha|\bsoy\b|teriyaki|bbq|barbecue|pesto|hummus|guac|gravy|relish|jam\b|jelly|marinara|aioli|ranch|chutney|glaze/i;
const MB_DRINK = /\b(milk|juice|shake|smoothie|coffee|latte|soda|tea|drink|kombucha|lemonade)\b/i;

/* every logged meal in the window: {ds, meal, names, q:{name: servings}} */
function mbBaskets(){
  const T = todayStr(), from = addDays(T, -MB_DAYS), out = [];
  Object.keys(S.days||{}).forEach(k=>{
    if(k<from || k>T || isLocked(k)) return;
    const ms = (S.days[k]||{}).meals || {};
    MB_SLOTS.forEach(m=>{
      const q = {};
      (ms[m]||[]).forEach(e=>{ if(e && e.n && findFood(e.n)) q[e.n] = (q[e.n]||0) + (e.qty>0 ? +e.qty : 1); });
      const names = Object.keys(q).sort();
      if(names.length) out.push({ds:k, meal:m, names, q});
    });
  });
  return out;
}
function mbRole(f, q){
  q = q || 1;
  if(!f) return "other";
  if(f.kind==="supp") return "supp";
  const cal = (+f.cal||0)*q, p = (+f.p||0)*q, c = (+f.c||0)*q, fat = (+f.f||0)*q;
  if(!(cal>0)) return "sauce";
  if(MB_SAUCE.test(f.n) && cal<=120) return "sauce";
  if(cal<=45 && !MB_VEG.test(f.n)) return "sauce";
  if(p>=20 && c>=30 && cal>=400) return "meal";         /* already a whole meal (a burrito bowl, a sandwich) */
  if(p*4/cal>=0.3 && p>=12) return "protein";
  if(MB_VEG.test(f.n) && cal<=160) return "veg";
  if(c*4/cal>=0.5 && c>=15) return "carb";
  if(MB_DRINK.test(f.n)) return "drink";
  if(fat*9/cal>=0.55) return "fat";
  return "side";
}
function mbStats(baskets){
  const food = {}, pair = {}, slotN = {};
  baskets.forEach(b=>{
    slotN[b.meal] = (slotN[b.meal]||0) + 1;
    b.names.forEach(n=>{
      const r = food[n] || (food[n] = {n, tot:0, slot:{}, qs:[], qm:{}, last:""});
      r.tot++; r.slot[b.meal] = (r.slot[b.meal]||0) + 1; r.qs.push(b.q[n]); (r.qm[b.meal] || (r.qm[b.meal] = [])).push({q:b.q[n], d:b.ds}); if(b.ds>r.last) r.last = b.ds;
    });
    for(let i=0;i<b.names.length;i++) for(let j=i+1;j<b.names.length;j++){
      const k = b.names[i]+"\u0001"+b.names[j]; pair[k] = (pair[k]||0) + 1;
    }
  });
  Object.keys(food).forEach(n=>{
    const r = food[n];
    r.usual = mbMode([].concat.apply([], Object.values(r.qm))) || 1;
    r.f = findFood(n);
    r.role = mbRole(r.f, r.usual);
  });
  return {food, pair, slotN, n:baskets.length, baskets};
}
/* foods you eat by the piece (eggs, slices, tortillas, bars, scoops) change by whole units */
const MB_COUNT = /^\s*1\s+(?:extra[- ]large|large|medium|small|jumbo|slices?|tortillas?|bars?|scoops?|bottles?|cans?|eggs?|pieces?|items?|each|packets?|pouch(?:es)?|patty|patties|links?|strips?|cookies?|muffins?|bagels?|sandwich(?:es)?|wraps?|bananas?|apples?|oranges?|whole)\b/i;
function mbStep(f, serv){ return MB_COUNT.test(String((f&&f.s)||"")) ? 1 : (serv<1 ? 0.25 : 0.5); }
/* the amount you log most often (ties: the most recent) — exact, never averaged */
function mbMode(list){
  const cnt = {}; let best = null;
  (list||[]).forEach(x=>{ const k = String(round2(x.q)); const c = cnt[k] || (cnt[k] = {n:0, d:""}); c.n++; if(x.d>c.d) c.d = x.d; });
  Object.keys(cnt).forEach(k=>{ const c = cnt[k]; if(!best || c.n>best.n || (c.n===best.n && c.d>best.d)) best = {q:+k, n:c.n, d:c.d}; });
  return best ? best.q : 0;
}
/* your amount of a food at this meal: this meal first, then the other main meal, then anywhere */
function mbUsual(r, M){
  const other = M==="lunch" ? "dinner" : M==="dinner" ? "lunch" : null;
  const a = (r.qm[M]||[]).length ? r.qm[M] : (other && (r.qm[other]||[]).length ? r.qm[other] : null);
  return (a && mbMode(a)) || r.usual;
}
const mbCo = (st, a, b)=> st.pair[a<b ? a+"\u0001"+b : b+"\u0001"+a] || 0;
/* how often a food is eaten at this meal (lunch and dinner count for each other at a discount) */
function mbAt(r, M){
  const s = r.slot;
  if(M==="lunch") return (s.lunch||0) + 0.6*(s.dinner||0);
  if(M==="dinner") return (s.dinner||0) + 0.6*(s.lunch||0);
  return s[M]||0;
}
/* each meal's share of a day's calories, learned from your full days */
function mbShares(){
  const T = todayStr(), sums = {breakfast:0, lunch:0, dinner:0, snacks:0}; let n = 0;
  for(let i=1;i<=30;i++){
    const k = addDays(T,-i), ms = (S.days[k]||{}).meals || {};
    if(isLocked(k)) continue;
    const kc = {}; let tot = 0;
    MB_SLOTS.forEach(m=>{ kc[m] = (ms[m]||[]).reduce((a,e)=>a+(+e.cal||0),0); tot += kc[m]; });
    if(tot<800 || !(kc.breakfast>0 || kc.lunch>0) || !(kc.dinner>0)) continue;
    MB_SLOTS.forEach(m=>{ sums[m] += kc[m]/tot; }); n++;
  }
  const w = Math.min(1, n/10), out = {};
  MB_SLOTS.forEach(m=>{ out[m] = w*(n ? sums[m]/n : 0) + (1-w)*MB_DEFAULT_SHARE[m]; });
  return out;
}
/* calories and protein this meal should cover; null target = use your usual portions */
function mbBudget(M, ds, st){
  const goal = goalTotal(), g = S.goals, t = totals(ds), ms = (S.days[ds]||{}).meals || {};
  const typical = ()=>{
    const v = st.baskets.filter(b=>b.meal===M).map(b=>b.names.reduce((a,n)=>a+(st.food[n].f ? st.food[n].f.cal*b.q[n] : 0),0)).sort((a,b)=>a-b);
    return v.length ? v[Math.floor(v.length/2)] : 0;
  };
  if(!(goal>0)) return {K:0, P:0, typical:typical(), left:null};
  const left = goal - t.cal;
  if(left<150) return {K:0, P:0, typical:typical(), left, full:true};
  const order = ["breakfast","lunch","dinner"], sh = mbShares();
  /* this meal + the main meals still to come today + snacks if you usually have them and haven't yet */
  const rest = MB_SLOTS.filter(m=>{
    if(m===M) return true;
    if((ms[m]||[]).length) return false;
    if(m==="snacks") return sh.snacks>=0.06;
    return M==="snacks" ? false : order.indexOf(m) > order.indexOf(M);
  });
  const tot = rest.reduce((a,m)=>a+sh[m],0) || 1;
  const ty = typical();
  let K = M==="snacks" ? left*0.5 : left*sh[M]/tot;
  /* keep it a believable meal for you: within 0.6-1.4x what you usually eat at this meal */
  if(ty>0) K = Math.max(ty*0.6, Math.min(ty*(M==="snacks" ? 1.3 : 1.4), K));
  K = Math.min(K, left);
  const kg = goalWeight().lb/2.20462;
  let P = 0;
  if(g.protein>0){
    const pLeft = Math.max(0, g.protein - t.p);
    P = M==="snacks" ? pLeft*0.25 : pLeft*sh[M]/tot;
    /* 0.3-0.4 g/kg per meal is the practical spread; past ~0.6 g/kg one meal can't fix a day */
    if(kg>0) P = Math.min(P, (M==="snacks" ? 0.35 : 0.6)*kg, pLeft);
    if(M!=="snacks" && kg>0) P = Math.max(P, Math.min(pLeft, 0.3*kg));
  }
  return {K:Math.round(K), P:Math.round(P), typical:ty, left, snack:M==="snacks"};
}
/* how a meal at your logged amounts sits against this meal's share of what's left (ranking only) */
function mbFit(items, B){
  let kc = 0, p = 0;
  items.forEach(it=>{ kc += it.f.cal*it.usual; p += (it.f.p||0)*it.usual; });
  let err = 0;
  if(B.K>0) err += (kc>B.K ? 1 : 0.6)*Math.abs(kc - B.K)/B.K;
  if(B.P>0) err += 0.4*Math.max(0, B.P - p)/B.P;
  return {kc, p, err};
}
/* grow a meal from a protein: add the food you most often pair with it for each spot on the plate */
function mbGrow(st, anchor, M, pool){
  const items = [anchor];
  const want = M==="breakfast" ? ["carb","veg","fat","drink","sauce"] : M==="snacks" ? ["veg","carb","fat"] : ["carb","veg","sauce","fat"];
  want.forEach(role=>{
    if(items.length>=4) return;
    let best = null;
    pool.forEach(r=>{
      if(r.role!==role || items.indexOf(r.n)>=0) return;
      let conf = 0, co = 0;
      items.forEach(n=>{ const c = mbCo(st, n, r.n); co += c; conf = Math.max(conf, c/st.food[n].tot); });
      const sc = conf + 0.05*co;
      if(conf>=0.25 && co>=2 && (!best || sc>best.sc)) best = {n:r.n, sc};
    });
    if(best) items.push(best.n);
  });
  return items;
}
function mbTitle(names){
  return names.length<=2 ? names.join(" & ") : names.slice(0,-1).join(", ")+" & "+names[names.length-1];
}
/* ideas for meal M on day ds: [{slot, items:[{f, serv}], kcal, p, c, f, why, fit, key}] */
function mealIdeas(M, ds, n){
  M = MB_SLOTS.indexOf(M)>=0 ? M : "dinner";
  ds = ds || todayStr(); n = n || 3;
  const baskets = mbBaskets();
  const st = mbStats(baskets);
  const atM = baskets.filter(b=>M==="lunch"||M==="dinner" ? (b.meal==="lunch"||b.meal==="dinner") : b.meal===M);
  if(atM.length<4) return [];                                   /* not enough meals logged yet */
  const pool = Object.values(st.food).filter(r=>r.f && r.role!=="supp" && mbAt(r, M)>=1 && mbAt(r, M)/r.tot>=0.3);
  if(!pool.length) return [];
  const B = mbBudget(M, ds, st);
  if(B.full) return [];
  const todayNames = new Set();
  const tm = (S.days[ds]||{}).meals || {};
  MB_SLOTS.forEach(m=>(tm[m]||[]).forEach(e=>{ if(e && e.n) todayNames.add(e.n); }));
  const cands = new Map();
  const addCand = (names, src)=>{
    names = names.filter(nm=>st.food[nm] && st.food[nm].f);
    if(!names.length) return;
    const key = names.slice().sort().join("\u0001");
    if(cands.has(key)) return;
    const roles = names.map(nm=>st.food[nm].role);
    const whole = roles.indexOf("meal")>=0 || (roles.indexOf("protein")>=0 && (roles.indexOf("carb")>=0 || roles.indexOf("veg")>=0)) ||
      (M==="breakfast" && names.length>=2) || (M==="snacks");
    if(!whole) return;
    cands.set(key, {names, src});
  };
  /* (a) meals you repeat as-is at this meal */
  const sets = {};
  atM.forEach(b=>{ const k = b.names.join("\u0001"); const s = sets[k] || (sets[k] = {names:b.names, n:0, last:""}); s.n++; if(b.ds>s.last) s.last = b.ds; });
  Object.values(sets).filter(s=>s.n>=2).forEach(s=>addCand(s.names, {kind:"repeat", n:s.n, last:s.last}));
  /* (b) meals grown from each protein you eat at this meal, and whole-meal foods */
  pool.filter(r=>r.role==="protein").sort((a,b)=>mbAt(b,M)-mbAt(a,M)).slice(0,6).forEach(r=>addCand(mbGrow(st, r.n, M, pool), {kind:"grown"}));
  pool.filter(r=>r.role==="meal").forEach(r=>addCand([r.n], {kind:"grown"}));
  /* (c) new combinations: a protein and a carb you eat at this meal but have never had together,
     plus the vegetable or sauce you most often have with that carb */
  if(M==="lunch" || M==="dinner"){
    const carbs = pool.filter(r=>r.role==="carb").sort((a,b)=>mbAt(b,M)-mbAt(a,M));
    pool.filter(r=>r.role==="protein").sort((a,b)=>mbAt(b,M)-mbAt(a,M)).slice(0,6).forEach(pr=>{
      const cb = carbs.find(r=>mbCo(st, pr.n, r.n)===0); if(!cb) return;
      const names = [pr.n, cb.n];
      ["veg","sauce"].forEach(role=>{
        let best = null;
        pool.forEach(r=>{ if(r.role!==role || names.indexOf(r.n)>=0) return; const co = mbCo(st, cb.n, r.n), conf = co/st.food[cb.n].tot; if(conf>=0.25 && co>=2 && (!best || conf>best.conf)) best = {n:r.n, conf}; });
        if(best) names.push(best.n);
      });
      addCand(names, {kind:"new"});
    });
  }
  /* a fuller plate built around a meal you repeat inherits that habit: chicken + rice (8x)
     grown to chicken + rice + broccoli + soy sauce counts as the habit, plus a full plate */
  const repeats = [];
  cands.forEach(c=>{ if(c.src.kind==="repeat") repeats.push(c); });
  const T = todayStr(), out = [];
  cands.forEach((c, key)=>{
    let rn = c.src.kind==="repeat" ? c.src.n : 0;
    if(!rn) repeats.forEach(r=>{ if(r.names.length>=2 && r.names.every(nm=>c.names.indexOf(nm)>=0)) rn = Math.max(rn, r.src.n*0.8); });
    const items = c.names.map(nm=>({n:nm, f:st.food[nm].f, usual:mbUsual(st.food[nm], M), role:st.food[nm].role}));
    /* how strongly these foods belong together, and at this meal */
    let pairs = 0, conf = 0;
    for(let i=0;i<items.length;i++) for(let j=i+1;j<items.length;j++){ pairs++; conf += mbCo(st, items[i].n, items[j].n)/Math.min(st.food[items[i].n].tot, st.food[items[j].n].tot); }
    const habit = pairs ? conf/pairs : 0.5;
    const slotFit = items.reduce((a,it)=>a+Math.min(1, mbAt(st.food[it.n], M)/st.food[it.n].tot),0)/items.length;
    const fit = mbFit(items, B);
    /* a full plate (protein + carb + veg + sauce) beats a bare one */
    const plate = new Set(items.map(it=>it.role==="fat" ? "sauce" : it.role).filter(r=>["protein","carb","veg","sauce","meal"].indexOf(r)>=0)).size;
    let sc = habit*2 + slotFit + Math.min(2, rn*0.35) + plate*0.45 - fit.err*1.5 - (c.src.kind==="new" ? 1 : 0);
    const recent = items.some(it=>st.food[it.n].last>=addDays(T,-7));
    if(recent) sc += 0.3;
    const eaten = items.filter(it=>todayNames.has(it.n)).length;
    if(eaten) sc -= eaten>=Math.ceil(items.length/2) ? 3 : 0.6;   /* you already had (most of) this today */
    const anchor = (items.find(it=>it.role==="protein") || items.find(it=>it.role==="meal") || items[0]).n;
    const tot = {kcal:0, p:0, c:0, f:0};
    const its = items.map(it=>{ const s = it.usual; tot.kcal += it.f.cal*s; tot.p += (it.f.p||0)*s; tot.c += (it.f.c||0)*s; tot.f += (it.f.f||0)*s;
      return {f:it.f, serv:s, role:it.role, amt:typeof fmtAmount==="function" ? fmtAmount(it.f, s) : s+" × "+it.f.s, img:typeof foodPhoto==="function" ? foodPhoto(it.f.n) : null}; });
    /* protein, carb, veg, sauce, then the rest: reads like a plate */
    const ord = ["meal","protein","carb","veg","side","fat","drink","sauce","other"];
    its.sort((a,b)=>ord.indexOf(a.role)-ord.indexOf(b.role));
    const why = c.src.kind==="repeat"
      ? "You've had this "+c.src.n+" times"+(M==="breakfast" ? " for breakfast" : M==="snacks" ? " as a snack" : "")
      : c.src.kind==="new"
      ? "New combination: you eat "+its[0].f.n+" and "+(its[1] ? its[1].f.n : "")+", never together yet"
      : "Built from foods you eat together"+(items.length>1 ? " ("+its.slice(0,2).map(x=>x.f.n).join(" + ")+" "+mbCo(st, its[0].f.n, its[1] ? its[1].f.n : its[0].f.n)+"×)" : "");
    const forM = M==="snacks" ? "a snack" : M, K = Math.round(B.K);
    const fitTxt = !(B.K>0) ? "the amounts you usually log"
      : Math.abs(tot.kcal - B.K) <= B.K*0.15 ? "fits the ~"+K.toLocaleString()+" kcal left for "+forM
      : tot.kcal > B.K ? "about "+Math.round(tot.kcal - B.K).toLocaleString()+" kcal more than the ~"+K.toLocaleString()+" left for "+forM
      : "leaves about "+Math.round(B.K - tot.kcal).toLocaleString()+" of the ~"+K.toLocaleString()+" kcal for "+forM;
    out.push({slot:M, ds, key, anchor, items:its, kcal:tot.kcal, p:tot.p, c:tot.c, f:tot.f, why, fit:fitTxt, sc, isNew:c.src.kind==="new", title:mbTitle(its.map(x=>x.f.n))});
  });
  out.sort((a,b)=>b.sc-a.sc);
  /* proven meals first, one per main protein; the last spot goes to a new combination when there is one */
  const pick = [], used = new Set(), known = out.filter(m=>!m.isNew), fresh = out.filter(m=>m.isNew);
  known.forEach(m=>{ if(pick.length<Math.max(1, n-1) && !used.has(m.anchor)){ pick.push(m); used.add(m.anchor); } });
  const nw = fresh.find(m=>!used.has(m.anchor)) || fresh[0];
  if(nw && pick.length<n && !pick.some(m=>m.key===nw.key)) pick.push(nw);
  known.forEach(m=>{ if(pick.length<n && !used.has(m.anchor) && pick.indexOf(m)<0){ pick.push(m); used.add(m.anchor); } });
  return pick;
}
/* how many meals have been logged at M (for "more data needed") */
function mealIdeasData(M){
  return mbBaskets().filter(b=>M==="lunch"||M==="dinner" ? (b.meal==="lunch"||b.meal==="dinner") : b.meal===M).length;
}
/* log a list of {f, serv} to one meal; returns an undo record. Shared by the add sheet and the helper. */
function logItems(items, meal, ds, photo){
  if(!S.days[ds]) S.days[ds] = emptyDay();
  const d = S.days[ds]; if(!d.meals) d.meals = emptyDay().meals;
  const ids = [], used = {};
  items.forEach((it, i)=>{
    const m = it.f.kind==="supp" ? "supplements" : meal, serv = round2(it.serv);
    const e = {id:uid(), n:it.f.n, s:it.f.s, qty:serv, img:null, loc:it.f.loc||null,
      cal:(+it.f.cal||0)*serv, p:(+it.f.p||0)*serv, c:(+it.f.c||0)*serv, f:(+it.f.f||0)*serv, kind:it.f.kind||"food",
      nutrs:(it.f.nutrs||[]).map(x=>({n:x.n, amt:x.amt*serv, u:x.u})), xw:!!it.f.xw};
    if(ds===todayStr()) e.t = Date.now();
    /* a photo with one food becomes that food's photo everywhere; with several it's the meal's photo on the first */
    if(photo && i===0){ if(items.length===1 && typeof setFoodPhoto==="function") setFoodPhoto(it.f.n, photo); else e.img = photo; }
    (d.meals[m] || (d.meals[m] = [])).push(e);
    ids.push({m, id:e.id}); used[m] = 1;
    /* remember the serving, the same memory the add sheet keeps */
    const ls = (S.lastServ = S.lastServ || {}), rec = ls[it.f.n] || (ls[it.f.n] = {});
    rec.q = serv; rec.u = "serv";
    rec.presets = [{q:serv, u:"serv"}].concat((rec.presets||[]).filter(p=>!(round2(p.q)===serv && p.u==="serv"))).slice(0, 3);
  });
  const mt = [];
  if(ds===todayStr()) Object.keys(used).forEach(m=>{ const o = recordMealTime(m); if(o) mt.push({m, o}); });
  save(); if(typeof renderDiary==="function") renderDiary();
  return {kind:"log", ds, ids, mt};
}
function unlogItems(rec){
  if(!rec || rec.undone) return false;
  rec.undone = true;
  const d = S.days[rec.ds];
  if(d) rec.ids.forEach(x=>{ d.meals[x.m] = (d.meals[x.m]||[]).filter(e=>e.id!==x.id); });
  (rec.mt||[]).forEach(x=>unrecordMealTime(x.m, x.o));
  save(); if(typeof renderDiary==="function") renderDiary();
  return true;
}
