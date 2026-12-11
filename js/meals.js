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
  const goal = typeof planGoal==="function" ? planGoal(ds) : goalTotal(), g = S.goals, t = totals(ds), ms = (S.days[ds]||{}).meals || {}; /* a sick day: maintenance (2026.12.03-c) */
  const phase = typeof goalPhase==="function" ? goalPhase() : "maintain";
  const typical = ()=>{
    const v = st.baskets.filter(b=>b.meal===M).map(b=>b.names.reduce((a,n)=>a+(st.food[n].f ? st.food[n].f.cal*b.q[n] : 0),0)).sort((a,b)=>a-b);
    return v.length ? v[Math.floor(v.length/2)] : 0;
  };
  if(!(goal>0)) return {K:0, P:0, typical:typical(), left:null, phase};
  const left = goal - t.cal;
  if(left<150) return {K:0, P:0, typical:typical(), left, full:true, phase};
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
  return {K:Math.round(K), P:Math.round(P), typical:ty, left, snack:M==="snacks", phase};
}
/* how a meal at your logged amounts sits against this meal's share of what's left (ranking only).
   2026.12.01-b: weighted by your goal. On a bulk, falling short costs more than going over
   (the surplus is the point); on a lean bulk, going over costs more and protein counts double;
   on maintain, both sides count about the same. */
const MB_PHASE_W = {bulk:{over:0.35, under:1.0, prot:0.4}, lean:{over:1.2, under:0.6, prot:0.8}, maintain:{over:1.0, under:0.6, prot:0.4},
  cut:{over:1.5, under:0.5, prot:0.9}}; /* 2026.12.04-c: on a cut, going over costs most and protein counts most */
function mbFit(items, B){
  let kc = 0, p = 0;
  items.forEach(it=>{ kc += it.f.cal*it.usual; p += (it.f.p||0)*it.usual; });
  const w = MB_PHASE_W[B.phase] || MB_PHASE_W.maintain;
  let err = 0;
  if(B.K>0) err += (kc>B.K ? w.over : w.under)*Math.abs(kc - B.K)/B.K;
  if(B.P>0) err += w.prot*Math.max(0, B.P - p)/B.P;
  return {kc, p, err};
}
/* goal lean of a whole meal (ranking only): a bulk favors the bigger, denser plate;
   a lean bulk favors the plate with the most protein per calorie */
function mbPhaseBonus(phase, tot, ref){
  if(!(tot.kcal>0)) return 0;
  if(phase==="bulk") return 0.8*Math.min(1.5, tot.kcal/Math.max(400, ref||600));
  if(phase==="lean" || phase==="cut") return 2.5*Math.min(0.5, tot.p*4/tot.kcal); /* 2026.12.04-c: a cut favors protein per calorie too */
  return 0;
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
  let pool = Object.values(st.food).filter(r=>r.f && r.role!=="supp" && mbAt(r, M)>=1 && mbAt(r, M)/r.tot>=0.3);
  /* 2026.12.03-c: a sick day (you picked Sick on Energy today). Your easy foods from any meal join
     (soup or toast at breakfast is fine when you're ill) and fried, spicy, fizzy and boozy ones drop out. */
  const sick = typeof daySick==="function" && daySick(ds);
  if(sick){
    Object.values(st.food).forEach(r=>{ if(r.f && r.role!=="supp" && sickEase(r.f)>=1 && pool.indexOf(r)<0) pool.push(r); });
    pool = pool.filter(r=>sickEase(r.f)>=0);
  }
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
    if(sick && names.some(nm=>sickEase(st.food[nm].f)<0)) return; /* a meal with something heavy in it waits for a better day */
    const key = names.slice().sort().join("\u0001");
    if(cands.has(key)) return;
    const roles = names.map(nm=>st.food[nm].role);
    /* on a sick day a plate of easy foods is a meal on its own: soup and crackers, banana and tea */
    const whole = roles.indexOf("meal")>=0 || (roles.indexOf("protein")>=0 && (roles.indexOf("carb")>=0 || roles.indexOf("veg")>=0)) ||
      (M==="breakfast" && names.length>=2) || (M==="snacks") || src.kind==="sick" || (sick && names.every(nm=>sickEase(st.food[nm].f)>=1));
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
  /* (d) 2026.12.03-c, sick day: small, easy plates. Each of your easy foods (fluids first) with the
     easy food you most often have it with, or on its own when it's a bowl of something. */
  if(sick){
    const easy = pool.filter(r=>sickEase(r.f)>=1).sort((a,b)=>sickEase(b.f)-sickEase(a.f) || b.tot-a.tot).slice(0, 8);
    easy.forEach(r=>{
      let mate = null, best = 0;
      easy.forEach(x=>{ if(x===r) return; const co = mbCo(st, r.n, x.n); if(co>best){ best = co; mate = x; } });
      addCand(mate ? [r.n, mate.n] : [r.n], {kind:"sick"});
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
    let sc = habit*2 + slotFit + Math.min(2, rn*0.35) + (sick ? 0 : plate*0.45) - fit.err*(sick ? 0.6 : 1.5) - (c.src.kind==="new" ? 1 : 0);
    /* a sick day: the easier the plate the better; a full plate and hitting the calories matter less (eat what you can) */
    if(sick) sc += 2.4*items.reduce((a,it)=>a+sickEase(it.f),0)/items.length;
    const recent = items.some(it=>st.food[it.n].last>=addDays(T,-7));
    if(recent) sc += 0.3;
    const eaten = items.filter(it=>todayNames.has(it.n)).length;
    if(eaten) sc -= eaten>=Math.ceil(items.length/2) ? 3 : 0.6;   /* you already had (most of) this today */
    const anchor = (items.find(it=>it.role==="protein") || items.find(it=>it.role==="meal") || items[0]).n;
    const tot = {kcal:0, p:0, c:0, f:0};
    const its = items.map(it=>{ const s = it.usual; tot.kcal += it.f.cal*s; tot.p += (it.f.p||0)*s; tot.c += (it.f.c||0)*s; tot.f += (it.f.f||0)*s;
      return {f:it.f, serv:s, role:it.role, amt:typeof fmtAmount==="function" ? fmtAmount(it.f, s) : s+" × "+it.f.s, img:typeof foodPhoto==="function" ? foodPhoto(it.f.n) : null}; });
    if(!sick) sc += mbPhaseBonus(B.phase, tot, B.K>0 ? B.K : B.typical); /* 2026.12.01-b: your goal re-ranks the plates (not on a sick day) */
    /* protein, carb, veg, sauce, then the rest: reads like a plate */
    const ord = ["meal","protein","carb","veg","side","fat","drink","sauce","other"];
    its.sort((a,b)=>ord.indexOf(a.role)-ord.indexOf(b.role));
    const why = sick
      ? "Sick day: "+(items.some(it=>SICK_FLUID.test(it.f.n)) ? "easy, and it counts toward your water" : "easy on your stomach")+(c.src.kind==="repeat" ? " · you've had this "+c.src.n+" times" : "")
      : c.src.kind==="repeat"
      ? "You've had this "+c.src.n+" times"+(M==="breakfast" ? " for breakfast" : M==="snacks" ? " as a snack" : "")
      : c.src.kind==="new"
      ? "New combination: you eat "+its[0].f.n+" and "+(its[1] ? its[1].f.n : "")+", never together yet"
      : "Built from foods you eat together"+(items.length>1 ? " ("+its.slice(0,2).map(x=>x.f.n).join(" + ")+" "+mbCo(st, its[0].f.n, its[1] ? its[1].f.n : its[0].f.n)+"×)" : "");
    const forM = M==="snacks" ? "a snack" : M, K = Math.round(B.K);
    const fitTxt = !(B.K>0) ? "the amounts you usually log"
      : Math.abs(tot.kcal - B.K) <= B.K*0.15 ? "fits the ~"+K.toLocaleString()+" kcal left for "+forM
      : tot.kcal > B.K ? "about "+Math.round(tot.kcal - B.K).toLocaleString()+" kcal more than the ~"+K.toLocaleString()+" left for "+forM
      : "leaves about "+Math.round(B.K - tot.kcal).toLocaleString()+" of the ~"+K.toLocaleString()+" kcal for "+forM;
    out.push({slot:M, ds, key, anchor, items:its, kcal:tot.kcal, p:tot.p, c:tot.c, f:tot.f, why, fit:fitTxt, sc, isNew:c.src.kind==="new", sick, title:mbTitle(its.map(x=>x.f.n))});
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
/* ============ DAY PLAN (2026.12.01-b) ============
   Builds the rest of a day out of the foods you've added, aimed at your profile goal
   (Bulk, Lean bulk or Maintain on the Goals page). Unlike meal ideas it works from
   your saved foods even before you've logged meals, and it sizes portions to hit
   the day: the calories and protein left are split across the meals still to come
   (your own meal split once you have one, else breakfast smallest, dinner largest).
   - Each main meal is a plate: a protein, a carb, a vegetable or fruit, and on a bulk
     a calorie-dense add-on (oil, nut butter, cheese) when you have one.
   - Which food fills each spot comes from your goal (core.js goalFoodScore: bulk =
     calorie-dense, lean = most protein per calorie, maintain = closest to your macro
     split) plus your habits (foods you log at that meal), with one protein per meal.
   - Protein is sized to the meal's protein share; carbs and fats fill the calories;
     vegetables and sauces stay at your usual amount. Portions stay between half and
     3x your usual amount, in whole units for foods you eat by the piece.
   - Last, the day is balanced: short of the goal, the best food for the goal gets one
     step more; over it, the least useful food gets one step less. */
const MB_BREAKFAST = /\begg|oat|cereal|granola|yogurt|pancake|waffle|bagel|toast|muffin|bacon|sausage|hash brown|grits|\bmilk|coffee|banana|berr|smoothie|whey|protein (shake|powder)|bread|peanut butter|almond butter|honey|syrup|jam\b|cream cheese/i;
const MB_SNACKY = /\bbars?\b|chip|\bnuts?\b|almond|cashew|peanut|pistachio|trail mix|jerky|yogurt|cheese|popcorn|pretzel|cracker|cookie|fruit|apple|banana|berr|grape|shake|smoothie|rice cake|hummus|granola|protein/i;
const MB_NOT_LUNCH = /cereal|\boats?\b|oatmeal|pancake|waffle|granola|syrup|\bjam\b|jelly|coffee creamer/i;
function mbRoundServ(f, v){
  const st = mbStep(f, v);
  const min = st===1 ? 1 : 0.25;
  return Math.max(min, Math.round(v/st)*st);
}
/* how many other options each planned meal offers when you swipe right (2026.12.02-b) */
const DP_ALTS = 4;
/* nudge one plate's portions to land near kcal: the food that suits the goal best grows,
   the one that suits it least shrinks; vegetables and sauces stay as they are */
function mbFitPlate(items, kcal, mode, slot){
  if(!(kcal>0)) return;
  const kc = ()=>items.reduce((a,it)=>a+it.f.cal*it.serv,0);
  const adj = items.filter(it=>it.role!=="veg" && it.role!=="sauce");
  const st = it=>mbStep(it.f, it.serv), hi = it=>it.u*(mode==="sick" ? 1.5 : slot==="snacks" ? 2 : 3), lo = it=>Math.max(it.u*0.5, Math.min(it.u, 1), st(it)===1 ? 1 : 0.25);
  for(let n=0; n<40 && kc()<kcal*0.93; n++){
    const c = sortByGoal(adj.filter(it=>it.serv+st(it)<=hi(it)+1e-9).map(it=>it.f), mode)[0]; if(!c) break;
    const it = adj.find(x=>x.f===c); it.serv = round2(it.serv + st(it));
  }
  for(let n=0; n<40 && kc()>kcal*1.07; n++){
    const cands = adj.filter(it=>it.serv-st(it)>=lo(it)-1e-9);
    const c = sortByGoal(cands.map(it=>it.f), mode).pop(); if(!c) break;
    const it = cands.find(x=>x.f===c); it.serv = round2(it.serv - st(it));
  }
}
function dayPlan(ds){
  ds = ds || todayStr();
  const phase = typeof goalPhase==="function" ? goalPhase() : "maintain";
  /* 2026.12.03-c: a sick day (you picked Sick on Energy today) plans easy foods and fluids, sized
     to maintenance: the surplus waits, and nothing is pushed up to hit a number */
  const sick = typeof daySick==="function" && daySick(ds);
  const mode = sick ? "sick" : (typeof PHASE_SORT!=="undefined" && PHASE_SORT[phase]) || "bal";
  const label = sick ? "Sick day" : (typeof PHASE_LABEL!=="undefined" && PHASE_LABEL[phase]) || "Maintain";
  const goal = typeof planGoal==="function" ? planGoal(ds) : goalTotal();
  if(!(goal>0)) return {need:"goal", phase, label, sick};
  /* 2026.12.04-f: alcohol is never part of a suggested meal */
  const foods = myFoods().filter(f=>f && f.kind!=="supp" && +f.cal>0 && !(sick && sickEase(f)<0) && !(typeof hyIsAlc==="function" && hyIsAlc(f)));
  if(foods.length<3) return {need:"foods", phase, label};
  const t = totals(ds), ms = (S.days[ds]||{}).meals || {};
  const K = goal - t.cal, P = Math.max(0, (+S.goals.protein||0) - t.p);
  const slots = MB_SLOTS.filter(m=>!(ms[m]||[]).length);
  if(K<150 || !slots.length) return {done:true, phase, label, K:Math.round(K)};
  const st = mbStats(mbBaskets()), sh = mbShares();
  const shTot = slots.reduce((a,m)=>a+sh[m],0) || 1;
  const usualOf = (f, M)=>{
    const r = st.food[f.n];
    if(r) return mbUsual(r, M);
    const ls = S.lastServ && S.lastServ[f.n];
    const v = ls && typeof lastServServings==="function" ? lastServServings(f, ls) : 1;
    return v>0 && v<20 ? v : 1;
  };
  /* a fatty protein (80/20 beef, salmon, thighs) is still the protein on the plate */
  const roleOf = f=>{
    const r = st.food[f.n], role = r ? r.role : mbRole(f, usualOf(f, "lunch"));
    return (role==="fat" || role==="side") && +f.p>=15 && f.p*4/f.cal>=0.2 ? "protein" : role;
  };
  /* does this food belong at meal M? your log decides once a food has some history */
  const fits = (f, M)=>{
    if(sick && sickEase(f)>=1) return true; /* soup, toast or tea suit any meal when you're ill */
    const r = st.food[f.n];
    if(r && r.tot>=2){
      if(M==="lunch" || M==="dinner") return (r.slot.lunch||0) + (r.slot.dinner||0) > 0;
      return mbAt(r, M)/r.tot >= 0.2;
    }
    if(M==="breakfast") return MB_BREAKFAST.test(f.n);
    if(M==="snacks") return MB_SNACKY.test(f.n) || (+f.cal<=400 && ["side","drink","fat"].indexOf(roleOf(f))>=0);
    return !MB_NOT_LUNCH.test(f.n);
  };
  /* goal rank (0..1, 1 = best for the goal) within a set of candidates, plus habit */
  const pickBest = (cands, M, used)=>{
    if(!cands.length) return null;
    const sorted = sortByGoal(cands, mode);
    let best = null;
    sorted.forEach((f, i)=>{
      const gr = sorted.length>1 ? 1 - i/(sorted.length-1) : 1;
      const r = st.food[f.n];
      const habit = r ? Math.min(1, mbAt(r, M)/Math.max(1, r.tot))*Math.min(1, r.tot/5) : 0;
      /* a sick day: every candidate is already easy, so what you usually have at this meal leads
         (your eggs at breakfast, not chicken breast because it has more protein) */
      const sc = (sick ? 0.6 : 1.2)*gr + habit - (used.has(f.n) ? 1.5 : 0);
      if(!best || sc>best.sc) best = {f, sc};
    });
    return best.f;
  };
  /* one plate for meal M aimed at Km kcal and Pm g protein. `used` steers away from foods
     already on other plates; `skip` (2026.12.02-b) rules mains out, so the same builder
     also makes the swipe-right alternatives: a different protein each time. */
  const plate = (M, Km, Pm, used, skip)=>{
    skip = skip || new Set();
    const pool = foods.filter(f=>fits(f, M));
    const mainOk = f=>!skip.has(f.n);
    const byRole = role=>pool.filter(f=>roleOf(f)===role);
    const items = [];
    const add = (f, role)=>{ if(f && !items.some(x=>x.f.n===f.n)){ const u = usualOf(f, M); items.push({f, role, u, serv:u}); used.add(f.n); } };
    if(M==="snacks"){
      /* 2026.12.02-e: a snack is a small pairing you'd actually eat: yogurt + banana,
         apple + peanut butter, eggs + toast. One food sized up to fill the calories gave
         "2½ containers of yogurt" or "3 tbsp of peanut butter" on its own. The main is the
         best snack food for your goal; the partner comes from the other side (protein
         with a carb or fruit, a carb or fruit with protein or fat), preferring a pairing
         you already eat together, and only when there's room for it. */
      const sn = pool.filter(f=>(["protein","carb","side","drink","fat","veg"].indexOf(roleOf(f))>=0 || (sick && SICK_FLUID.test(f.n))) && +f.cal<=450);
      const main = pickBest(sn.filter(mainOk), M, used);
      add(main, "snack");
      if(main && main.cal*usualOf(main, M) < Km*0.75){
        const mr = roleOf(main);
        const want = mr==="protein" ? ["carb","veg","side"] : mr==="fat" ? ["carb","veg"] : ["protein","fat","side","drink"];
        const partners = sn.filter(f=>f.n!==main.n && want.indexOf(roleOf(f))>=0 && f.cal*usualOf(f, M) <= Km*0.6);
        if(partners.length){
          const co = f=>{ try { return mbCo(st, main.n, f.n); } catch(e){ return 0; } };
          const habit = partners.filter(f=>co(f)>=2).sort((a,b)=>co(b)-co(a))[0];
          add(habit || pickBest(partners, M, used), "side");
        }
      }
    } else {
      const main = pickBest(byRole("protein").concat(byRole("meal")).filter(mainOk), M, used);
      add(main, main ? roleOf(main) : null);
      if(!main || roleOf(main)!=="meal") add(pickBest(byRole("carb"), M, used), "carb");
      add(pickBest(byRole("veg"), M, used), "veg");
      if(phase==="bulk" && !sick) add(pickBest(byRole("fat"), M, used), "fat");
      if(M==="breakfast" && items.length<2) add(pickBest(byRole("drink").concat(byRole("side")), M, used), "side");
      if(!items.length) add(pickBest(pool.filter(mainOk), M, used), "side");
      /* a sick day: fluids first (NHS), so a meal without soup, broth or tea gets one of yours:
         one not on another plate yet, one you have at this meal, the lighter the better (a drink) */
      if(sick && !items.some(x=>SICK_FLUID.test(x.f.n))){
        const dsc = f=>{ const r = st.food[f.n]; return (used.has(f.n) ? -2 : 0) + (r ? Math.min(1, mbAt(r, M)/Math.max(1, r.tot)) : 0) - f.cal*usualOf(f, M)/500; };
        add(pool.filter(f=>SICK_FLUID.test(f.n) && sickEase(f)>=1 && +f.cal<=450).sort((a,b)=>dsc(b)-dsc(a))[0], "drink");
      }
    }
    if(!items.length) return null;
    /* portions: protein to the meal's protein share, carbs/fats/snacks fill the calories */
    const lo = it=>Math.max(it.u*0.5, Math.min(it.u, 1));
    /* never under one serving unless you usually have less; a snack stays snack-sized; a sick day
       keeps to about your usual amounts (eat what you can: no five bowls of soup to hit a number) */
    const hi = it=>it.u*(sick ? 1.5 : M==="snacks" ? 2 : 3);
    const clampServ = (it, v)=>mbRoundServ(it.f, Math.max(lo(it), Math.min(hi(it), v)));
    const pr = items.find(it=>it.role==="protein");
    if(pr && Pm>0 && pr.f.p>0){
      const pOther = items.reduce((a,it)=>a+(it===pr ? 0 : (it.f.p||0)*it.u),0);
      pr.serv = clampServ(pr, (Pm - pOther)/pr.f.p);
    }
    const fill = items.filter(it=>["carb","fat","snack","meal","side"].indexOf(it.role)>=0);
    const fixedKc = items.reduce((a,it)=>a+(fill.indexOf(it)>=0 ? 0 : it.f.cal*it.serv),0);
    const rem = Km - fixedKc;
    if(fill.length && rem>0){
      const wts = fill.map(it=>it.role==="fat" ? (phase==="bulk" ? 0.25 : 0.15) : 1), wsum = wts.reduce((a,b)=>a+b,0);
      fill.forEach((it,i)=>{ it.serv = clampServ(it, rem*wts[i]/wsum/it.f.cal); });
    } else fill.forEach(it=>{ it.serv = mbRoundServ(it.f, it.u); });
    return {slot:M, items, Km, Pm, main:items[0].f.n};
  };
  const used = new Set(), meals = [];
  slots.forEach(M=>{
    const Km = M==="snacks" ? Math.min(K*sh[M]/shTot, K) : K*sh[M]/shTot;
    const Pm = P*sh[M]/shTot;
    const m = plate(M, Km, Pm, used);
    if(m) meals.push(m);
  });
  /* balance the whole day toward the goal */
  const all = [].concat.apply([], meals.map(m=>m.items));
  const sum = k=>all.reduce((a,it)=>a+(k==="kcal" ? it.f.cal : (it.f[k]||0))*it.serv,0);
  const stepOf = it=>mbStep(it.f, it.serv);
  const snackIt = new Set([].concat.apply([], meals.filter(m=>m.slot==="snacks").map(m=>m.items)));
  const hiOf = it=>it.u*(sick ? 1.5 : snackIt.has(it) || it.role==="snack" ? 2 : 3), loOf = it=>Math.max(it.u*0.5, Math.min(it.u, 1), stepOf(it)===1 ? 1 : 0.25);
  const prots = all.filter(it=>it.role==="protein" && it.f.p>0);
  for(let n=0; n<30 && P>0 && sum("p")<P*0.92; n++){
    const c = prots.filter(it=>it.serv+stepOf(it)<=hiOf(it)+1e-9).sort((a,b)=>b.f.p/b.f.cal - a.f.p/a.f.cal)[0];
    if(!c || sum("kcal")+c.f.cal*stepOf(c) > K*1.06) break;
    c.serv = round2(c.serv + stepOf(c));
  }
  const loK = sick ? 0.8 : phase==="bulk" ? 0.98 : 0.95, hiK = sick ? 1.0 : phase==="bulk" ? 1.05 : phase==="lean" ? 1.02 : phase==="cut" ? 1.0 : 1.04; /* a cut's target is a ceiling */
  const adj = all.filter(it=>it.role!=="veg" && it.role!=="sauce");
  const grow = ()=>{
    for(let n=0; n<60 && sum("kcal")<K*loK; n++){
      const c = sortByGoal(adj.filter(it=>it.serv+stepOf(it)<=hiOf(it)+1e-9).map(it=>it.f), mode)[0];
      if(!c) break;
      const it = adj.find(x=>x.f===c); it.serv = round2(it.serv + stepOf(it));
    }
  };
  grow();
  /* every portion maxed and still short: add your next-best food for the goal as a snack */
  for(let n=0; n<4 && sum("kcal")<K*loK; n++){
    const inPlan = new Set(all.map(it=>it.f.n));
    let sm = meals.find(m=>m.slot==="snacks");
    /* 2026.12.10-c: no plates at all (every slot already eaten, or none planned) ends here. With snacks
       still a slot it went on to meals[-1] and threw, which stopped + from opening the add sheet */
    if(!sm){ if(!meals.length) break; sm = meals[meals.length-1]; }
    /* 2026.12.02-e: only snack foods go to snacks (no plain rice as a snack), and 3 at most */
    const f = sm.slot==="snacks"
      ? sortByGoal(foods.filter(x=>!inPlan.has(x.n) && fits(x, "snacks") && +x.cal<=450), mode)[0]
      : sortByGoal(foods.filter(x=>!inPlan.has(x.n) && fits(x, sm.slot)), mode)[0];
    if(!f || (sm.slot==="snacks" && sm.items.length>=3)) break;
    const u = usualOf(f, sm.slot), it = {f, role:"snack", u, serv:mbRoundServ(f, u)};
    sm.items.push(it); all.push(it); adj.push(it);
    grow();
  }
  for(let n=0; n<60 && sum("kcal")>K*hiK; n++){
    const cands = adj.filter(it=>it.serv-stepOf(it)>=loOf(it)-1e-9 && !(it.role==="protein" && sum("p")<=P));
    const c = sortByGoal(cands.map(it=>it.f), mode).pop();
    if(!c) break;
    const it = cands.find(x=>x.f===c); it.serv = round2(it.serv - stepOf(it));
  }
  /* plates in reading order, with totals */
  const ord = ["meal","protein","carb","snack","veg","side","fat","drink","sauce","other"];
  const toOut = (m, alt)=>{
    const its = m.items.map(it=>({f:it.f, serv:round2(it.serv), role:it.role, amt:fmtAmount(it.f, it.serv)})).sort((a,b)=>ord.indexOf(a.role)-ord.indexOf(b.role));
    const tot = its.reduce((a,it)=>({kcal:a.kcal+it.f.cal*it.serv, p:a.p+(it.f.p||0)*it.serv, c:a.c+(it.f.c||0)*it.serv, f:a.f+(it.f.f||0)*it.serv}), {kcal:0,p:0,c:0,f:0});
    /* the plate's honest size: when it comes in well under the meal's share (a sick day keeps to
       your usual amounts), say both numbers instead of "about 1,233 planned" over an 839 plate */
    const forM = m.slot==="snacks" ? "snacks" : m.slot, Km = Math.round(m.Km).toLocaleString();
    const fit = alt || Math.abs(tot.kcal - m.Km) <= m.Km*0.15 ? "about "+Km+" kcal planned for "+forM
      : (sick ? "your usual amounts, " : "")+Math.round(tot.kcal).toLocaleString()+" of the ~"+Km+" kcal for "+forM+(sick ? ": eat what you can" : "");
    return {slot:m.slot, items:its, kcal:tot.kcal, p:tot.p, c:tot.c, f:tot.f, isPlan:!alt, isAlt:!!alt, tag:label,
      why:alt ? "Another "+label.toLowerCase()+" option, same calories" : "Your "+label.toLowerCase()+" plan", fit,
      title:mbTitle(its.map(x=>x.f.n)), key:"plan\u0001"+its.map(x=>x.f.n).sort().join("\u0001"), anchor:its[0].f.n};
  };
  const out = meals.map(m=>toOut(m));
  /* swipe-right options (2026.12.02-b): up to DP_ALTS more plates per meal, each built around a
     different main food and sized to the same calories and protein as the plan's plate, so
     picking one instead keeps the day on target. They prefer other sides too. */
  out.forEach((o, i)=>{
    const m = meals[i], skip = new Set([m.main]), keys = new Set([o.key]), avoid = new Set(m.items.map(it=>it.f.n));
    o.alts = [];
    for(let n=0; n<DP_ALTS*2 && o.alts.length<DP_ALTS; n++){
      const pm = plate(m.slot, o.kcal, o.p, new Set(avoid), skip);
      if(!pm || skip.has(pm.main)) break; /* no other main food left for this meal */
      skip.add(pm.main); pm.items.forEach(it=>avoid.add(it.f.n));
      mbFitPlate(pm.items, o.kcal, mode, m.slot);
      const ao = toOut(pm, true);
      if(keys.has(ao.key)) continue;
      const dk = Math.round(ao.kcal - o.kcal); /* say how it compares, honestly */
      ao.why = "Another "+label.toLowerCase()+" option, "+(Math.abs(dk) <= o.kcal*0.1 ? "about the same calories as the plan" : Math.abs(dk).toLocaleString()+" kcal "+(dk<0 ? "less" : "more")+" than the plan");
      keys.add(ao.key); o.alts.push(ao);
    }
  });
  const total = out.reduce((a,m)=>({kcal:a.kcal+m.kcal, p:a.p+m.p, c:a.c+m.c, f:a.f+m.f}), {kcal:0,p:0,c:0,f:0});
  const why = sick ? "Sick day: easy foods and fluids from your own foods, sized to your maintenance. Your "+(phase==="cut" ? "deficit" : "surplus")+" waits, so eat what you can."
    : phase==="bulk" ? "Bulk: the biggest portions go to your most calorie-dense foods so the surplus is easy to eat."
    : phase==="lean" ? "Lean bulk: protein first, from your leanest foods, inside a small surplus."
    : phase==="cut" ? "Cut: protein first, from your leanest foods, sized to stay inside your calorie target so the weight you lose is fat, not muscle."
    : "Maintain: plates close to your macro split, sized to your calories.";
  return {phase, label, sick, K:Math.round(K), P:Math.round(P), meals:out, total, why, logged:MB_SLOTS.filter(m=>(ms[m]||[]).length)};
}
/* log a list of {f, serv} to one meal; returns an undo record. Shared by the add sheet and the helper. */
function logItems(items, meal, ds, photo){
  if(!S.days[ds]) S.days[ds] = emptyDay();
  const d = S.days[ds]; if(!d.meals) d.meals = emptyDay().meals;
  const ids = [], used = {};
  items.forEach((it, i)=>{
    const m = it.f.kind==="supp" ? "supplements" : meal, serv = round2(it.serv);
    const e = snapEntry(it.f, serv); /* full snapshot (2026.12.01-c) */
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
