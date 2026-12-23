"use strict";
/* ============ ADD-FOOD SHEET ============ */
let sheetMeal = "breakfast", sheetFood = null, sheetTab = "recent", sheetSort = "time", tray = [];
const sheet = document.getElementById("sheet");
let sheetReturnTop = 0;
const sheetBody = ()=>document.querySelector("#sheet .body");
function openSheet(meal){
  sheetMeal = meal || "breakfast"; sheetFood = null; tray = [];
  document.getElementById("sheetSearch").value = "";
  document.getElementById("sheetQuick").style.display = "none";
  document.getElementById("sheetQuickToggle").textContent = "+ Quick add calories";
  sheetTab = sheetMeal==="drinks" ? "drinks" : "recent"; sheetSort = "time"; /* 2026.12.04-f: + on Drinks opens your drinks */
  document.querySelectorAll("#sheetTabs .segtab").forEach(t=>t.classList.toggle("sel", t.dataset.t===sheetTab));
  document.getElementById("sheetSort").value = "time";
  showSearch(); renderSheetResults("");
  sheetBody().scrollTop = 0;
  sheet.classList.add("open");
}
function closeSheet(){ sheet.classList.remove("open"); }
/* × and the backdrop close the sheet from anywhere (2026.12.04-k: × on a food used to step back to
   the search). Foods waiting in the tray are never logged without a tap: a toast offers to. */
function dismissSheet(){
  const ds = viewDate(), left = tray.map(t=>({f:findFood(t.n), qty:t.qty, meal:t.meal, eq:t.eq})).filter(t=>t.f);
  tray = []; closeSheet();
  if(left.length) showToast((left.length===1 ? "1 food" : left.length+" foods")+" not logged", "Log", ()=>logSheetItems(left, ds));
}
document.getElementById("sheetScrim").onclick = dismissSheet;
document.getElementById("sheetX").onclick = dismissSheet;
document.getElementById("backToSearch").onclick = ()=>{ showSearch(); sheetBody().scrollTop = sheetReturnTop; };
function openZoneSheet(){ renderZoneSheet(); document.getElementById("zoneSheet").classList.add("open"); }
/* 2026.12.02-q: the zone is an SVG arc now (no .click()), so tap and Enter/Space are wired directly */
document.getElementById("statusPill").addEventListener("click", openZoneSheet);
document.getElementById("statusPill").addEventListener("keydown", e=>{ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); openZoneSheet(); } });
document.getElementById("zoneScrim").onclick = ()=>document.getElementById("zoneSheet").classList.remove("open");
document.getElementById("zoneX").onclick = ()=>document.getElementById("zoneSheet").classList.remove("open");
function closeInfoSheet(){ document.getElementById("infoSheet").classList.remove("open"); }
document.getElementById("infoScrim").onclick = closeInfoSheet;
document.getElementById("infoX").onclick = closeInfoSheet;
function foodThumb(f){ const im = safeImg(f.img) || foodPhoto(f.n); return im ? '<img src="'+im+'" alt="">' : (f.kind==="supp"?SUPP_ICON:FOOD_ICON); }
function sheetRowHtml(f, subExtra){
  const thumb = foodThumb(f);
  const diy = ""; /* 2026.12.01-c: every food is one you added now, so the DIY badge said nothing */
  /* remembered serving: "last: 2 scoops · 240 kcal" beats the generic per-serving line */
  const ls = S.lastServ && S.lastServ[f.n];
  let sub = Math.round(f.cal)+' kcal · '+esc(f.s);
  if(ls && ls.q>0){
    const serv = lastServServings(f, ls);
    sub = 'last: '+trimNum(ls.q)+' '+esc(plUnit(ls.u==="serv"?servUnitLabel(f):unitLabel(f, ls.u), ls.q))+' · '+Math.round(f.cal*serv)+' kcal';
  }
  if(subExtra) sub += ' · '+subExtra; /* Smart Go-tos reason (2026.10.18-b) — same sub-line, same style */
  return '<div class="arow2" data-n="'+esc(f.n)+'"><span class="athumb"'+planFitAttr(f)+'>'+thumb+'</span>'+
    '<div class="anm"><b>'+diy+locPrefixHTML(f.loc)+esc(f.n)+'</b><span>'+sub+'</span></div>'+
    '<button class="aplus" data-n="'+esc(f.n)+'">+</button></div>';
}
/* ============ LOGGING WAVE (2026.09.24-u): go-tos + fill-the-gap ============ */
/* Smart Go-tos (2026.10.18-b, Jay's ask): the day's MACRO GAP — the macro he is
   behind on relative to his calorie pace (its remaining fraction vs the
   calories' remaining fraction, by >= 0.10). No goal on file -> no gap and
   suggestions stay neutral, per the no-number-without-data law. */
function macroGap(){
  const g = S.goals, tCal = goalTotal();
  if(!(tCal>0)) return null;
  const t = totals(viewDate());
  const calFrac = Math.max(0, (tCal - t.cal)/tCal);
  const defs = [["p","protein",g.protein],["c","carbs",g.carbs],["f","fat",g.fat]];
  let best = null;
  defs.forEach(([k, label, target])=>{
    if(!(target>0)) return;
    const rem = Math.max(0, target - (t[k]||0)), frac = rem/target;
    if(frac - calFrac >= 0.10 && (!best || frac > best.frac)) best = {key:k, label, rem, target, frac};
  });
  return best;
}
/* how much of the gap one remembered serving of f covers (0..1) */
function gapCover(f, gap){
  if(!gap || !(gap.rem>0)) return 0;
  const ls = S.lastServ && S.lastServ[f.n];
  const serv = ls ? lastServServings(f, ls) : 1;
  if(!(serv>0)) return 0;
  return Math.min((f[gap.key]||0)*serv, gap.rem)/gap.rem;
}
function gapReason(f, gap){
  const cov = gapCover(f, gap);
  if(cov < 0.25) return "";
  if(cov >= 0.95) return "covers your remaining "+gap.label;
  return "covers ~"+Math.round(cov*100)+"% of remaining "+gap.label;
}
/* Go-tos: zero-query suggestions weighted by frequency x recency x same-meal-slot x hour proximity,
   so the right food is visible before typing. Smart Go-tos adds one term: how
   well the food covers today's macro gap can re-rank his usuals for this meal —
   it never surfaces a food he does not already eat. Returns scored records. */
function gotoFoods(meal){
  const nowH = new Date().getHours();
  const score = new Map();
  const days = Object.keys(S.days).sort().reverse().slice(0, 30);
  days.forEach((k, di)=>{
    const d = S.days[k]; if(!d || !d.meals) return;
    MEALS.forEach(m => (d.meals[m]||[]).forEach(e=>{
      if(!e.n || e.n === "Quick add") return;
      const f = findFood(e.n); if(!f) return;
      let r = score.get(e.n);
      if(!r){ r = {f, sc:0}; score.set(e.n, r); }
      r.sc += 2;                               /* frequency */
      r.sc += Math.max(0, 6 - di*0.4);         /* recency */
      if(m === meal) r.sc += 4;                /* same meal slot */
      if(e.t){                                 /* hour proximity (today's logs carry e.t) */
        const h = new Date(e.t).getHours();
        let dh = Math.abs(h - nowH); dh = Math.min(dh, 24 - dh);
        r.sc += Math.max(0, 3 - dh*0.5);
      }
    }));
  });
  const gap = macroGap();
  const recs = [...score.values()];
  recs.forEach(r=>{
    r.fit = gapCover(r.f, gap);
    if(gap) r.sc += r.fit * 8; /* macro fit: re-ranks near-ties among his usuals, never outranks a true staple */
    r.reason = gap ? gapReason(r.f, gap) : "";
  });
  return recs.sort((a,b)=>b.sc - a.sc).slice(0, 4);
}
/* Fill the gap: rank candidates by how well one remembered serving closes the
   day's biggest macro gap without blowing past remaining calories. Smart
   Go-tos (2026.10.18-b): the gap is whichever macro he is behind on (carbs
   included); with no clear gap it falls back to the original protein rule. */
function gapFoods(){
  const k = viewDate(), t = totals(k), g = S.goals;
  const mCal = g.maintenance>0 ? g.maintenance : 0;
  const tCal = mCal>0 ? goalTotal() : 0; /* 2026.12.04-c: a cut's goal is under maintenance */
  const calRem = Math.max(0, tCal - t.cal), pRem = Math.max(0, (g.protein||0) - t.p);
  const gap = macroGap();
  const key = gap ? gap.key : "p", gkLabel = gap ? gap.label : "protein";
  const rem = gap ? gap.rem : pRem;
  if(calRem < 60 && (gap ? rem < 10 : pRem < 5)) return [];
  const cands = new Map();
  recentFoods().concat((S.favorites||[]).map(n=>findFood(n)).filter(Boolean)).forEach(f=>{
    if(f && !cands.has(f.n)) cands.set(f.n, f);
  });
  const out = [];
  cands.forEach(f=>{
    const ls = S.lastServ && S.lastServ[f.n];
    const serv = ls ? lastServServings(f, ls) : 1;
    if(!(serv>0)) return;
    const gv = (f[key]||0)*serv, cal = f.cal*serv;
    if(gv <= 0 && cal <= 0) return;
    const fill = Math.min(gv, rem)/Math.max(rem, 1);
    const calOver = Math.max(0, cal - calRem - 200)/400;
    const calFit = calRem > 0 ? Math.min(cal, calRem)/calRem : 0;
    out.push({f, serv, p: f.p*serv, cal, gk: gv, gkLabel, sc: fill*2 - calOver + calFit*0.5});
  });
  return out.sort((a,b)=>b.sc - a.sc).slice(0, 3);
}
function paintSheetSmart(q){
  const smart = document.getElementById("sheetSmart");
  if(!smart) return;
  if(q){ smart.innerHTML = ""; smart.style.display = "none"; return; }
  let h = "";
  /* 2026.11.30-g: whole meals built from foods you eat together (js/meals.js) replace
     the single-food "Fill the gap" rows; they're sized to what's left for this meal */
  const noIdeas = sheetMeal==="supplements" || sheetMeal==="drinks"; /* 2026.12.04-f: Drinks gets your drinks, not meals */
  sheetMealIdeas = typeof mealIdeas==="function" && !noIdeas ? mealIdeas(sheetMeal, viewDate(), 4) : [];
  /* 2026.12.01-b: the meal your goal plan puts here (js/meals.js dayPlan) leads the list —
     built from your saved foods and sized to your Bulk / Lean bulk / Maintain goal */
  if(typeof dayPlan==="function" && !noIdeas){
    const dp = dayPlan(viewDate()), pm = dp.meals && dp.meals.find(m=>m.slot===sheetMeal);
    /* 2026.12.02-b: the plan's other options come next, so swiping right gives more meals to pick from */
    const same = (x, y)=>x.key.replace(/^plan\u0001/,"").split("\u0001").sort().join("\u0001")===y.key.replace(/^plan\u0001/,"").split("\u0001").sort().join("\u0001");
    const planned = pm ? [pm].concat(pm.alts || []).map((x,j)=>{ x.opt = j+1; return x; }) : [];
    sheetMealIdeas = planned.concat(sheetMealIdeas.filter(m=>!planned.some(x=>same(x, m)))).slice(0, SHEET_MEAL_MAX);
  }
  /* 2026.12.01-k: the supplements that go with this meal ride along; adding the meal logs them to Supplements */
  if(typeof addSuppsToMeal==="function" && ["breakfast","lunch","dinner"].indexOf(sheetMeal)>=0) sheetMealIdeas.forEach(m=>addSuppsToMeal(m, sheetMeal, viewDate()));
  /* 2026.12.03-c: on a sick day (picked on Energy today) the ideas are easy foods and fluids, and the header says so */
  const sickHd = typeof daySick==="function" && daySick(viewDate());
  if(sheetMealIdeas.length)
    h += '<div class="flabel mealrowhead" style="margin:6px 0 6px"><span>'+(sickHd ? "Sick day · easy meals for " : "Meals for ")+esc((MEAL_LABEL[sheetMeal]||"").toLowerCase())+'</span>'+swipeCountHtml(sheetMealIdeas.length)+'</div><div class="mealrow">' + sheetMealIdeas.map((m,i)=>mealCardHtml(m, i)).join("") + '</div>';
  if(sheetMeal==="supplements" && typeof suppPlan==="function") h += suppPlanHtml(viewDate());
  /* the Supplements sheet's go-tos are supplements only (they used to list foods there) */
  const gotos = gotoFoods(sheetMeal).filter(r=>sheetMeal==="drinks" ? (r.f && typeof drinkType==="function" && !!drinkType(r.f) && !hyIsAlc(r.f)) /* never suggests alcohol */
    : sheetMeal!=="supplements" || (r.f && r.f.kind==="supp")).slice(0, 3);
  if(gotos.length)
    h += '<div class="flabel" style="margin:'+(sheetMealIdeas.length ? 14 : 6)+'px 0 2px">Go-tos · '+esc(MEAL_LABEL[sheetMeal]||"")+'</div>' + gotos.map(r=>sheetRowHtml(r.f, r.reason)).join("");
  smart.innerHTML = h; smart.style.display = h ? "" : "none";
  bindSuppPlan(smart, viewDate(), ()=>paintSheetSmart(""));
  smart.querySelectorAll(".arow2").forEach(r=>r.onclick=()=>{ const f=findFood(r.dataset.n); if(f) openDetail(f); });
  smart.querySelectorAll(".arow2 .aplus").forEach(b=>b.onclick=e=>{ e.stopPropagation(); const f=findFood(b.dataset.n); if(f) openDetail(f); });
  bindMealCards();
  wireSwipeCounts(smart);
}
let sheetMealIdeas = [];
const SHEET_MEAL_MAX = 8;
/* "1 of 5 · swipe →" next to a row of meal cards; it follows the card you're on (2026.12.02-b) */
function swipeCountHtml(n){
  return n>1 ? '<span class="swipecount" aria-live="polite"><b>1</b> of '+n+' · swipe <span aria-hidden="true">→</span></span>' : '';
}
function wireSwipeCounts(box){
  if(!box) return;
  box.querySelectorAll(".mealrow").forEach(row=>{
    const head = row.previousElementSibling, lab = head && head.querySelector(".swipecount b");
    if(!lab || row.dataset.swipe) return; row.dataset.swipe = "1";
    const cards = ()=>[...row.querySelectorAll(".mealidea")];
    row.addEventListener("scroll", ()=>{
      const cs = cards(); if(!cs.length) return;
      const x = row.scrollLeft + 4, step = cs.length>1 ? cs[1].offsetLeft - cs[0].offsetLeft : cs[0].offsetWidth;
      const atEnd = row.scrollLeft + row.clientWidth >= row.scrollWidth - 4;
      lab.textContent = String(atEnd ? cs.length : Math.min(cs.length, Math.max(1, Math.round(x/(step||1)) + 1)));
    }, {passive:true});
  });
}
/* wires each meal card's ± and Add (again after a card re-paints itself) */
function bindMealCards(){
  const box = document.getElementById("sheetSmart"); if(!box) return;
  bindIdeaCards(box, sheetMealIdeas, m=>{
    const meal = sheetMeal, rec = logItems(m.items, meal, viewDate());
    const kc = m.items.reduce((a,it)=>a+it.f.cal*it.serv, 0);
    closeSheet(); haptic();
    showToast("Logged "+(MEAL_LABEL[meal]||"meal").toLowerCase()+" · "+Math.round(kc).toLocaleString()+" kcal", "Undo", ()=>unlogItems(rec));
  });
}
/* shared by the add sheet's meal ideas and the Foods page day plan (2026.12.01-b) */
function bindIdeaCards(box, arr, onAdd){
  box.querySelectorAll(".mealidea").forEach(card=>{
    if(card.dataset.bound) return; card.dataset.bound = "1";
    const m = arr[+card.dataset.mi]; if(!m) return;
    card.querySelectorAll("[data-ms]").forEach(b=>b.onclick=()=>{
      const it = m.items[+b.dataset.i]; if(!it) return;
      const up = b.dataset.ms==="+", st = typeof mbStep==="function" && mbStep(it.f, it.serv)===1 ? 1 : (it.serv<1 || (!up && it.serv<=1) ? 0.25 : 0.5);
      const min = st===1 ? 1 : 0.25;
      if(!up && it.serv<=min && m.items.length>1) m.items.splice(+b.dataset.i, 1); /* − at the smallest amount takes the food out */
      else it.serv = Math.max(min, Math.min(50, round2(it.serv + (up ? st : -st))));
      card.outerHTML = mealCardHtml(m, +card.dataset.mi); bindIdeaCards(box, arr, onAdd);
    });
    const add = card.querySelector(".mc-add");
    if(add) add.onclick = ()=>onAdd(m);
  });
}
/* one suggested meal: each food with its photo and your logged amount (in its units), ± per food,
   totals, why it was picked, one Add button. A new combination wears a "New" tag. */
/* ---- supplement plan (2026.12.01-k, js/supps.js): your saved supplements by time of day ---- */
function suppPlanHtml(ds){
  const p = suppPlan(ds);
  if(p.none) return '<div class="supplan"><div class="flabel" style="margin:6px 0 4px">Your supplement plan</div><div class="hint">Add the supplements and vitamins you take (Foods › + Add custom food › Supplement) and Fuel times them: morning, midday, evening or night, with the right meal.</div></div>';
  const cur = p.isT ? p.nowSlot : null;
  const rows = SUPP_SLOTS.filter(s=>p.slots[s].length).map(s=>
    '<div class="sp-slot'+(s===cur ? ' now' : '')+'"><div class="sp-sh">'+SUPP_SLOT_LABEL[s]+(s===cur ? ' <span class="sp-now">now</span>' : '')+(SUPP_SLOT_MEAL[s] ? '<span> · with '+SUPP_SLOT_MEAL[s]+'</span>' : '<span> · before bed</span>')+'</div>'+
    p.slots[s].map(it=>{
      const note = it.notes.length ? '<span class="sp-note">'+esc(it.notes.join(" "))+'</span>' : "";
      const how = esc(it.rule.short)+(it.src==="habit" ? " · your usual time" : it.src==="you" ? " · your choice" : "");
      return '<div class="sp-row'+(it.taken ? ' done' : '')+'"><span class="sp-n"><b>'+esc(it.f.n)+'</b><span>'+how+'</span>'+note+'</span>'+
        (it.taken ? '<span class="sp-ok" aria-label="Taken">✓</span>' : '<button class="sp-add" data-sp="'+esc(it.f.n)+'" aria-label="Log '+esc(it.f.n)+'">+</button>')+'</div>';
    }).join("")+'</div>').join("");
  return '<div class="supplan"><div class="sp-head"><span class="flabel" style="margin:0">Your supplement plan</span><button class="ginfo" id="suppPlanInfo" aria-label="How supplement timing works">i</button></div>'+rows+'</div>';
}
function bindSuppPlan(box, ds, repaint){
  if(!box) return;
  box.querySelectorAll(".sp-add[data-sp]").forEach(b=>b.onclick=e=>{
    e.stopPropagation();
    const rec = logSupp(b.dataset.sp, ds); if(!rec) return;
    haptic(); if(repaint) repaint();
    showToast("Logged "+b.dataset.sp, "Undo", ()=>{ unlogItems(rec); if(repaint) repaint(); });
  });
  const inf = box.querySelector("#suppPlanInfo"); if(inf) inf.onclick = e=>{ e.stopPropagation(); openInfo("supps"); };
}
function mealCardHtml(m, i){
  const kc = m.items.reduce((a,it)=>a+it.f.cal*it.serv, 0), p = m.items.reduce((a,it)=>a+(it.f.p||0)*it.serv, 0);
  return '<div class="mealidea'+(m.isNew ? ' isnew' : '')+'" data-mi="'+i+'">'+
    '<div class="mc-top"><span class="mc-kc"><b>'+Math.round(kc).toLocaleString()+'</b> kcal · <b>'+Math.round(p)+'</b> g protein</span>'+(m.isNew ? '<span class="mc-tag">New</span>' : '')+(m.isPlan ? '<span class="mc-tag plan">'+esc(m.tag||"Plan")+' plan</span>' : '')+(m.isAlt ? '<span class="mc-tag alt">Option '+(m.opt||2)+'</span>' : '')+'</div>'+
    m.items.map((it,j)=>{ const im = foodPhoto(it.f.n);
      const sup = it.f.kind==="supp"; /* 2026.12.01-k: a supplement that belongs with this meal; it logs to Supplements */
      return '<div class="mc-it'+(sup ? ' supp' : '')+'">'+(im ? '<span class="mc-th"><img src="'+im+'" alt=""></span>' : '<span class="mc-th mc-ph" aria-hidden="true">'+(sup ? SUPP_ICON : esc((it.f.n||"?").charAt(0).toUpperCase()))+'</span>')+
      '<span class="mc-n">'+locPrefixHTML(it.f.loc)+esc(it.f.n)+'<small>'+(sup ? '<b class="mc-stag">Supplement</b> '+esc(fmtAmount(it.f, it.serv))+(it.why ? ' · '+esc(it.why) : '') : esc(fmtAmount(it.f, it.serv))+' · '+Math.round(it.f.cal*it.serv)+' kcal')+'</small></span>'+
      '<span class="mc-q"><button data-ms="-" data-i="'+j+'" aria-label="Less '+esc(it.f.n)+'">−</button><button data-ms="+" data-i="'+j+'" aria-label="More '+esc(it.f.n)+'">+</button></span></div>'; }).join("")+
    '<div class="mc-why">'+esc(m.why)+' · '+esc(m.fit)+'</div>'+
    '<button class="mc-add">Add meal · '+Math.round(kc).toLocaleString()+' kcal</button></div>';
}
function renderSheetResults(q0){
  const rawQ = String(q0||"").trim(), q = rawQ.toLowerCase();
  const box = document.getElementById("sheetResults"); box.innerHTML = "";
  paintSheetSmart(q);
  let list = sheetTab==="recent" ? recentFoods()
    : sheetTab==="favorites" ? S.favorites.map(n=>findFood(n)).filter(Boolean) /* by name: resolves custom + verified */
    : sheetTab==="supps" ? allFoods().filter(f=>f.kind==="supp") /* his whole stack, defaults + custom — never buried in All (2026.10.14-i) */
    : sheetTab==="drinks" && typeof dkSheetFoods==="function" ? dkSheetFoods() /* 2026.12.04-f: by type, most-used first */
    : myFoods(); /* All: your saved foods first (newest first), then other foods you've logged */
  if(q && sheetTab==="recent") list = myFoods(); /* searching from Recent covers every food of yours, not just the last two weeks */
  if(q) list = list.filter(f => f.n.toLowerCase().includes(q) || (f.loc||"").toLowerCase().includes(q)); /* searching a place finds its foods too */
  if(!q && sheetTab==="recent" && !list.length) list = allFoods();
  if(sheetSort==="name") list = list.slice().sort((a,b)=>a.n.localeCompare(b.n));
  else if(["p","c","f","cal"].includes(sheetSort)) list = list.slice().sort((a,b)=>(b[sheetSort]||0)-(a[sheetSort]||0)); /* macro sorts, same keys as the Foods page */
  else if(GOAL_SORTS[sheetSort]) list = sortByGoal(list, sheetSort); /* Bulk / Lean / Balanced, same scores as the Foods page */
  /* 2026.11.30-h: blank slate. Fuel's built-in list never surfaces here: search and All
     cover only your foods, saved or logged (built-ins still resolve old entries by name). */
  const verHtml = "";
  const rowOf = f=>sheetRowHtml(f, GOAL_SORTS[sheetSort] && f.kind!=="supp" ? esc(goalFoodReason(f, sheetSort)) : "");
  const isDk = sheetTab==="drinks";
  box.innerHTML = verHtml + (isDk && !q && sheetSort==="time" && typeof dkSheetHtml==="function" ? dkSheetHtml(list, rowOf) : list.map(rowOf).join("")) ||
    (isDk && !q ? '<div class="empty">No drinks yet. Save your coffee, energy drinks, shakes, water bottles, beer and cocktails once, and they’re one tap from here and on Drinks.<br><button class="ghostbtn" id="emptyCreate" style="margin-top:10px">+ Create new drink</button></div>'
    : !q ? '<div class="empty">'+(sheetTab==="favorites" ? "No favorites yet. Tap the star on a food to keep it here." : sheetTab==="supps" ? "No supplements yet." : "Foods you log show up here. Search above, or create one with the button.")+'</div>' /* 2026.12.06-o: no search yet: no "No matches for \u201c\u201d" and no "Create \u201c\u201d" */
    : '<div class="empty">No matches for &ldquo;'+esc(rawQ)+'&rdquo;.<br><button class="ghostbtn" id="emptyCreate" style="margin-top:10px">Create &ldquo;'+esc(rawQ)+'&rdquo; as new '+(isDk ? "drink" : "food")+'</button></div>');
  const sc = document.getElementById("sheetCreate"); if(sc) sc.textContent = isDk ? "+ Create new drink" : "+ Create new food";
  const ec = document.getElementById("emptyCreate");
  if(ec) ec.onclick = ()=>openCustomFromSheet(rawQ);
  box.querySelectorAll(".aplus").forEach(b=>b.onclick=e=>{ e.stopPropagation(); const f=findFood(b.dataset.n); if(!f) return; if(sheetTab==="favorites") quickLog(f); else openDetail(f); }); /* favorites + = one-tap re-log with Undo; elsewhere + opens the serving-size panel */
  box.querySelectorAll(".arow2").forEach(r=>r.onclick=()=>{ const f=findFood(r.dataset.n); if(f) openDetail(f); }); /* row tap opens detail (2026.09.21-k) */
}
/* ============ ADD FOOD SHEET ============ */
/* one logged entry from a food + serving count; photo resolves by name at display time */
function buildEntry(f, qty, eq){
  const e = snapEntry(f, qty, eq); /* 2026.12.01-c: full snapshot (core.js); the photo still lives on the food */
  if(dayOffset===0) e.t = Date.now(); /* log-time stamp drives tired-model recency; backfills stay untimed */
  return e;
}
/* where a food logs by default: supplements to Supplements, drinks to Drinks (2026.12.04-f), else the
   meal you opened; a food picked from the Drinks + (a banana) goes to Snacks */
function mealFor(f){
  if(f.kind==="supp") return "supplements";
  if(f.kind==="drink") return "drinks";
  if(sheetMeal==="drinks" && !(typeof drinkType==="function" && drinkType(f))) return "snacks";
  return sheetMeal;
}
/* favorites one-tap re-log: remembered serving straight into the diary, Undo toast */
function quickLog(f){
  if(!f) return null; /* 2026.12.05-e: a favourite whose food was deleted */
  const meal = mealFor(f);
  const d = day(), ds0 = viewDate(); /* 2026.12.08-b: Undo takes it off this day, even after you've moved to another */
  const ls0 = S.lastServ && S.lastServ[f.n];
  const e = buildEntry(f, round2(lastServServings(f, ls0)), ls0 && ls0.u!=="serv" ? {q:ls0.q, u:ls0.u} : null);
  if(!d.meals[meal]) d.meals[meal] = [];
  d.meals[meal].push(e);
  const mtObs = dayOffset===0 ? recordMealTime(meal) : null; /* one timing observation per logging action */
  save(); renderDiary(); haptic();
  showToast("Logged "+f.n+" · "+Math.round(e.cal)+" kcal", "Undo", ()=>{
    const arr = ((S.days[ds0]||{}).meals||{})[meal]||[];
    const i = arr.findIndex(x=>x.id===e.id);
    if(i>=0){ arr.splice(i,1); unrecordMealTime(meal, mtObs); save(); renderDiary(); }
  });
}
/* ---- quick-add: bare calories/macros, no food search — a rough entry beats a skipped day ---- */
document.getElementById("sheetQuickToggle").onclick = ()=>{
  const q = document.getElementById("sheetQuick");
  const open = q.style.display === "none";
  q.style.display = open ? "" : "none";
  document.getElementById("sheetQuickToggle").textContent = open ? "− Quick add calories" : "+ Quick add calories";
  if(open) document.getElementById("qKcal").focus();
};
document.getElementById("qAddBtn").onclick = ()=>{
  const gv = id => { const v = parseFloat(document.getElementById(id).value); return v>0 && v<100000 ? v : 0; };
  const kcalIn = gv("qKcal"), p = gv("qP"), c = gv("qC"), f = gv("qF");
  if(!(kcalIn>0) && !(p+c+f>0)){ showToast("Enter calories or macros first"); return; }
  const cal = kcalIn>0 ? Math.round(kcalIn) : Math.round(p*4 + c*4 + f*9);
  const e = {id:uid(), n:window.__qPhoto?"Photo log":"Quick add", s:"manual entry", qty:1, cal, p, c, f, kind:"food", img:window.__qPhoto||null};
  const meal = sheetMeal || "snacks";
  const d = day(), ds0 = viewDate(); /* 2026.12.08-b: Undo takes it off this day */
  if(!d.meals[meal]) d.meals[meal] = [];
  d.meals[meal].push(e);
  const mtObsQ = dayOffset===0 ? recordMealTime(meal) : null; /* one timing observation per logging action */
  ["qKcal","qP","qC","qF"].forEach(id=>document.getElementById(id).value="");
  window.__qPhoto=null; var _qp=document.getElementById("qPhotoPrev"); if(_qp) _qp.style.display="none"; /* 2026.09.30-b: clear meal photo */
  document.getElementById("sheetQuick").style.display = "none";
  document.getElementById("sheetQuickToggle").textContent = "+ Quick add calories";
  save(); renderDiary(); haptic();
  showToast("Logged "+Math.round(e.cal)+" kcal", "Undo", ()=>{
    const arr = ((S.days[ds0]||{}).meals||{})[meal]||[];
    const i = arr.findIndex(x=>x.id===e.id);
    if(i>=0){ arr.splice(i,1); unrecordMealTime(meal, mtObsQ); save(); renderDiary(); }
  });
};
/* 2026.12.04-k: the add sheet logs in one step: entries (each with its measure) into the day, one
   meal-time observation per meal, and an Undo (unlogItems in meals.js takes it all back) */
function logSheetItems(items, ds){
  ds = ds || viewDate();
  if(!S.days[ds]) S.days[ds] = emptyDay();
  const d = S.days[ds]; if(!d.meals) d.meals = emptyDay().meals;
  const rec = {kind:"log", ds, ids:[], mt:[]}, used = {};
  let kc = 0;
  items.forEach(t=>{
    const e = snapEntry(t.f, t.qty, t.eq);
    if(ds===todayStr()) e.t = Date.now(); /* backfills stay untimed */
    (d.meals[t.meal] || (d.meals[t.meal] = [])).push(e);
    rec.ids.push({m:t.meal, id:e.id}); used[t.meal] = 1; kc += +e.cal||0;
  });
  /* backfilling a past day must not stamp "now" as your usual eat time (2026.09.23-l) */
  if(ds===todayStr()) Object.keys(used).forEach(m=>{ const o = recordMealTime(m); if(o) rec.mt.push({m, o}); });
  save(); renderDiary(); haptic();
  showToast("Logged "+(items.length===1 ? items[0].f.n : items.length+" foods")+" · "+Math.round(kc).toLocaleString()+" kcal", "Undo", ()=>unlogItems(rec));
  return rec;
}
function trayItems(){ return tray.map(t=>({f:findFood(t.n), qty:t.qty, meal:t.meal, eq:t.eq})).filter(t=>t.f); }
function addToTray(f, qty, meal, eq){
  const m = meal || mealFor(f);
  const ex = tray.find(t=>t.n===f.n && t.meal===m);
  if(ex){ ex.qty = Math.round((ex.qty+qty)*10000)/10000; ex.eq = ex.eq && eq && ex.eq.u===eq.u ? {q:round2(ex.eq.q+eq.q), u:eq.u} : null; }
  else tray.push({n:f.n, qty, meal:m, eq:eq||null});
  paintTray();
}
function paintTray(){
  const bar = document.getElementById("trayBar"), count = tray.length;
  const kcal = Math.round(tray.reduce((a,t)=>{ const f=findFood(t.n); return a+(f?f.cal*t.qty:0); },0));
  document.getElementById("trayCount").textContent = count;
  document.getElementById("trayKcal").textContent = kcal.toLocaleString()+" kcal";
  document.getElementById("trayAdd").disabled = !count;
  document.getElementById("trayAdd").textContent = "Add "+count+(count===1 ? " food" : " foods");
  const inDetail = document.getElementById("sheetDetail").style.display!=="none";
  bar.style.display = (count && !inDetail) ? "" : "none";
}
document.getElementById("trayAdd").onclick = ()=>{
  const items = trayItems(); if(!items.length) return;
  tray = []; closeSheet();
  logSheetItems(items); /* one timing observation per meal per logging action (2026.09.23-j) */
};
document.querySelectorAll("#sheetTabs .segtab").forEach(t=>t.onclick=()=>{ sheetTab=t.dataset.t;
  document.querySelectorAll("#sheetTabs .segtab").forEach(x=>x.classList.toggle("sel", x===t));
  renderSheetResults(document.getElementById("sheetSearch").value); });
document.getElementById("sheetSort").addEventListener("change", e=>{ sheetSort=e.target.value; renderSheetResults(document.getElementById("sheetSearch").value); });
let customFromSheet = false;
function openCustomFromSheet(presetName){
  closeSheet(); resetCustomForm(); customFromSheet = true;
  if(presetName) document.getElementById("cName").value = presetName;
  cStartAsDrink();
  document.getElementById("csheet").classList.add("open");
}
document.getElementById("sheetCreate").onclick = ()=>openCustomFromSheet();
/* 2026.12.04-f: from the Drinks tab, a new food starts as a drink */
function cStartAsDrink(){ if(sheetTab==="drinks"){ const b = document.querySelector('#cKindChips [data-kind="drink"]'); if(b) b.click(); } }
function showSearch(){
  document.getElementById("sheetSearchWrap").style.display = "";
  document.getElementById("sheetDetail").style.display = "none";
  document.getElementById("sheetTitle").textContent = sheetMeal==="drinks" ? "Add drink" : "Add food";
  renderSheetResults(document.getElementById("sheetSearch").value);
  paintTray();
}
/* ---- detail: serving-size editor ---- */
let dQty = 1, dUnit = "serv", dMeal = "breakfast", dGramPer = 0;
let dMode = "serv"; /* 2026.09.24-u: reverse-portion — "serv" | "kcal" | "prot": type the target, we compute servings */
const round2 = x => Math.round(x*100)/100;
const trimNum = v => String(Math.round(v*100)/100); /* "2" not "2.00", "0.5" stays */
function gramPerFood(f){ return foodGrams(f); } /* grams per serving (2026.12.01-c) */
/* servings represented by a remembered {q,u} (servings / grams / oz) */
function lastServServings(f, ls){
  if(!ls || !(ls.q>0)) return 1;
  if(ls.u==="serv") return ls.q;
  if(ls.u==="hh") return foodHH(f) ? unitToServ(f, ls.q, "hh") : 1; /* ½ cup etc. (2026.12.01-m) */
  if(!(foodGrams(f)>0)) return 1;
  if((ls.u==="gx"||ls.u==="ozx") && !(+f.yld>0)) return 1;
  return unitToServ(f, ls.q, ls.u);
}
function haptic(){ try{ if(navigator.vibrate) navigator.vibrate(10); }catch(e){} }
/* ---- toast with one action (Undo) ---- */
let toastTimer = null;
function showToast(msg, btn, fn){
  const t = document.getElementById("toast");
  document.getElementById("toastMsg").textContent = msg;
  const b = document.getElementById("toastBtn");
  b.textContent = btn||""; b.style.display = btn ? "" : "none"; b.onclick = ()=>{ hideToast(); if(fn) fn(); };
  t.style.display = "";
  clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, 5000);
}
function hideToast(){ document.getElementById("toast").style.display = "none"; clearTimeout(toastTimer); }
/* 2026.12.10-c: a supplement's unit names the amount only when one serving is one of it. With a "2 softgels"
   serving the box read "1 softgel" per serving, so typing 2 logged 4 softgels and twice the nutrients */
function servUnitLabel(f){
  const u = f.kind==="supp" && (f.cUnit||f.unit); if(!u) return "serving";
  const p = parseServQty(f.s); return !p || Math.abs(p.q-1)<1e-9 ? u : "serving";
}
function dServings(){
  if(dMode==="kcal" && sheetFood && sheetFood.cal>0) return Math.max(0, dQty)/sheetFood.cal;
  if(dMode==="prot" && sheetFood && sheetFood.p>0) return Math.max(0, dQty)/sheetFood.p;
  if(dUnit==="hh") return unitToServ(sheetFood, dQty, "hh"); /* the food's own measure: ½ cup of a ⅔ cup serving = 0.75 */
  if(dUnit!=="serv" && (dGramPer>0 || foodMl(sheetFood)>0)) return unitToServ(sheetFood, dQty, dUnit); /* g, oz, and cooked/raw weight (gx/ozx) */
  return dQty;
}
/* ---- reverse-portion mode switch (2026.09.24-u) ---- */
function paintDModes(){
  const f = sheetFood, box = document.getElementById("dModes");
  if(!box) return;
  box.querySelectorAll(".chip").forEach(c=>{
    const m = c.dataset.m;
    c.classList.toggle("sel", m===dMode);
    /* 2026.12.10-c: no Calories mode for a 0-kcal food: 20 "kcal" of black coffee logged 20 cups */
    c.style.display = ((m==="prot" && !(f && f.p>0)) || (m==="kcal" && !(f && f.cal>0))) ? "none" : "";
  });
  const qi = document.getElementById("dQty");
  qi.placeholder = dMode==="kcal" ? "target kcal" : dMode==="prot" ? "target protein g" : "";
  document.getElementById("dUnits").style.display = dMode==="serv" ? "" : "none";
}
function setDMode(m){
  if(m==="prot" && !(sheetFood && sheetFood.p>0)) return;
  if(m==="kcal" && !(sheetFood && sheetFood.cal>0)) return;
  dMode = m;
  dQty = m==="serv" ? 1 : Math.max(1, Math.round(m==="kcal" ? sheetFood.cal : sheetFood.p));
  paintDModes(); paintDPresets(); updateDetail();
}
function openDetail(f){
  if(!f) return;
  sheetFood = f; dMeal = mealFor(f);
  dGramPer = foodGrams(f); dUnit = "serv"; dQty = 1; dMode = "serv";
  var ls = (S.lastServ||{})[f.n];
  if(ls && ls.q>0 && ls.q<100000){
    if(ls.u==="serv") dQty = ls.q;
    else if(dGramPer>0 && (ls.u==="g"||ls.u==="oz"||(+f.yld>0 && (ls.u==="gx"||ls.u==="ozx")))){ dQty = ls.q; dUnit = ls.u; }
    else if(foodMl(f)>0 && (ls.u==="ml"||ls.u==="floz")){ dQty = ls.q; dUnit = ls.u; }
    else if(ls.u==="hh" && foodHH(f) && f.kind!=="supp"){ dQty = ls.q; dUnit = "hh"; }
    else dQty = round2(lastServServings(f, ls)); /* the food's grams changed or went away: keep the amount, in servings */
  }
  document.getElementById("sheetSearch").blur();
  sheetReturnTop = sheetBody().scrollTop; sheetBody().scrollTop = 0;
  document.getElementById("trayBar").style.display = "none";
  document.getElementById("sheetSearchWrap").style.display = "none";
  document.getElementById("sheetDetail").style.display = "";
  /* 2026.12.04-g: a drink says so, and gives its size in mL rather than grams */
  const isDk = f.kind==="drink" || (typeof drinkType==="function" && !!drinkType(f));
  document.getElementById("sheetTitle").textContent = isDk ? "Log drink" : "Log food";
  document.getElementById("dName").innerHTML = locPrefixHTML(f.loc) + esc(f.n);
  const gTxt = isDk && foodMl(f)>0 ? (/\bml\b/i.test(f.s||"") ? "" : " ("+Math.round(foodMl(f))+" mL)")
    : dGramPer>0 && !/\(\s*[\d.]+\s*g\s*\)/.test(f.s||"") && !/\bg\b/.test(f.s||"") ? " ("+trimNum(dGramPer)+" g)" : "";
  document.getElementById("dSub").textContent = Math.round(f.cal)+" kcal · "+f.s+gTxt+(f.wt && +f.yld>0 ? " · label is "+(f.wt==="raw" ? "raw" : "cooked")+" weight" : "");
  paintDThumb(f);
  const dm = document.getElementById("dMeals"); dm.innerHTML = "";
  /* 2026.12.04-f: a drink picks from Drinks and the meals; a food from the five meal slots */
  const dkish = f.kind==="drink" || (typeof drinkType==="function" && !!drinkType(f));
  const slots = dkish ? ["drinks","breakfast","lunch","dinner","snacks"] : MEALS.filter(m=>m!=="drinks");
  if(slots.indexOf(dMeal)<0) dMeal = slots[0]==="drinks" ? "drinks" : "snacks";
  slots.forEach(m=>{
    const b = document.createElement("button");
    b.className = "micon"+(m===dMeal?" sel":"");
    b.innerHTML = '<i class="micoi" style="background:'+MEAL_TINT[m]+'">'+MEAL_ICON[m]+"</i><span>"+m[0].toUpperCase()+m.slice(1)+"</span>"; /* 2026.12.02-s: on its meal colour */
    b.onclick = ()=>{ dMeal = m; dm.querySelectorAll(".micon").forEach(x=>x.classList.toggle("sel", x===b)); paintConfirm(); };
    dm.appendChild(b);
  });
  paintDUnits(); paintDPresets(); paintDModes(); updateDetail();
  paintDGroc(f);
}
/* 2026.11.30-h: tap the food's picture to add or change its photo; it's saved to the food
   everywhere (library rows, the diary, meal ideas, the helper), not just this entry */
function paintDThumb(f){
  const t = document.getElementById("dThumb"); if(!t || !f) return;
  const has = !!(f.img || foodPhoto(f.n));
  t.innerHTML = foodThumb(f)+'<span class="dcam" aria-hidden="true">'+CAM_SVG+'</span>';
  const fit = planFit(f); /* plan-fit ring (2026.12.02-a) */
  if(fit){ t.dataset.fit = fit.k; t.title = fit.label+" · "+fit.why; } else { delete t.dataset.fit; t.removeAttribute("title"); }
  const fl = document.getElementById("dFit"); /* phones can't hover, so the reason is spelled out too */
  if(fl){ fl.textContent = fit ? fit.label+" · "+fit.why : ""; if(fit) fl.dataset.fit = fit.k; else delete fl.dataset.fit; }
  t.setAttribute("aria-label", (has ? "Change the photo of " : "Add a photo of ")+f.n);
}
document.getElementById("dThumb").onclick = ()=>{ if(sheetFood) document.getElementById("dPhotoFile").click(); };
document.getElementById("dPhotoFile").onchange = function(){
  const file = this.files && this.files[0]; this.value = "";
  if(!file || !sheetFood) return;
  const f = sheetFood;
  downscalePhoto(file, 480, url=>{
    setFoodPhoto(f.n, url); save();
    paintDThumb(f); renderDiary(); renderSheetResults(document.getElementById("sheetSearch").value);
    showToast("Photo saved to "+f.n);
  });
};
function paintDUnits(){
  const f = sheetFood, box = document.getElementById("dUnits"); box.innerHTML = "";
  const units = [{id:"serv", label:servUnitLabel(f)}];
  let hh = f.kind!=="supp" ? foodHH(f) : null;
  /* 2026.12.04-g: "32 fl oz" served as both a household unit and the liquid fl oz: one chip, not two */
  if(hh && hh.unit==="fl oz" && foodMl(f)>0){ hh = null; if(dUnit==="hh") dUnit = "floz"; }
  if(hh) units.push({id:"hh", label:hh.unit}); /* 2026.12.01-m: cup, tbsp… straight from the serving size */
  if(dGramPer>0) units.push({id:"g", label:f.wt && +f.yld>0 ? "g "+f.wt : "g"}, {id:"oz", label:f.wt && +f.yld>0 ? "oz "+f.wt : "oz"});
  /* liquids (2026.12.01-d): log in mL or fl oz of the label's own volume */
  if(foodMl(f)>0) units.push({id:"ml", label:"mL"}, {id:"floz", label:"fl oz"});
  /* raw vs cooked (2026.12.01-c): weigh it the way you have it; the yield converts */
  if(dGramPer>0 && f.wt && +f.yld>0) units.push({id:"gx", label:unitLabel(f, "gx")}, {id:"ozx", label:unitLabel(f, "ozx")});
  units.forEach(u=>{
    const b = document.createElement("button");
    b.className = "chip"+(u.id===dUnit?" sel":"");
    b.textContent = u.label;
    b.onclick = ()=>{
      const serv = dServings();
      dUnit = u.id;
      dQty = dUnit==="serv" ? round2(serv) : dUnit==="hh" ? Math.round(servToUnit(f, serv, "hh")*1000)/1000 : (dUnit==="g"||dUnit==="gx"||dUnit==="ml") ? Math.round(servToUnit(f, serv, dUnit)) : round2(servToUnit(f, serv, dUnit));
      paintDUnits(); updateDetail();
    };
    box.appendChild(b);
  });
}
/* ---- serving stepper: 1 tap for the common ±1 adjust (vs 4 taps to retype) ---- */
function stepQty(dir){
  const hhStep = dUnit==="hh" ? (/^(cups?|c)$/i.test((foodHH(sheetFood)||{}).unit||"") ? 0.25 : (foodHH(sheetFood)||{}).q<1 ? 0.25 : 0.5) : 0;
  const step = dMode==="kcal" ? 10 : dMode==="prot" ? 1 : hhStep ? hhStep : (dUnit==="g"||dUnit==="gx"||dUnit==="ml") ? 10 : (dUnit==="oz"||dUnit==="ozx"||dUnit==="floz") ? 0.5 : 1;
  let v = round2((dQty||0) + dir*step);
  if(v < step) v = dir<0 ? Math.min(dQty||step, step) : step; /* 2026.12.10-c: − at ½ serving stays ½ (it jumped to 1) */
  if(v > 99999) v = 99999;
  dQty = v; updateDetail();
}
document.getElementById("dModes").querySelectorAll(".chip").forEach(c=>c.onclick=()=>setDMode(c.dataset.m));
document.getElementById("dMinus").onclick = ()=>stepQty(-1);
document.querySelectorAll("#dFracs .chip").forEach(c=>c.onclick=()=>{ dQty = parseFloat(c.dataset.fq); updateDetail(); });
document.getElementById("dPlus").onclick = ()=>stepQty(1);
/* Manage any food from its detail sheet (2026.10.14-i, Jay's ask): built-ins
   can be edited (saving forks them into a custom food) and removed (hidden
   via S.deletedFoods, restorable from the Foods tab). */
document.getElementById("dEditBtn").onclick = ()=>{
  if(!sheetFood) return;
  const wasSheet = sheet.classList.contains("open");
  editCustomFood(sheetFood.n);
  if(wasSheet) customFromSheet = true; /* after saving, return to a refreshed search list */
};
document.getElementById("dRemoveBtn").onclick = async ()=>{
  if(!sheetFood) return;
  const nm = sheetFood.n;
  if(isCustom(nm)) await delCustomFood(nm); else await delDefaultFood(nm);
  /* 2026.12.10-c: waits for your answer. The list redrew before you confirmed, so a removed food stayed
     listed; Cancel keeps you on the food */
  if(findFood(nm)) return;
  sheetFood = null; showSearch();
};
/* back to the add sheet after Edit. If it was showing the food you just edited, it shows the saved one
   (2026.12.10-c: it kept the old name and numbers, and Add logged a food that no longer existed) */
function sheetBackAfterSave(was, rec){
  customFromSheet = false;
  const det = document.getElementById("sheetDetail");
  if(sheetFood && was.indexOf(sheetFood.n)>=0 && det && det.style.display!=="none"){ const f = findFood(rec.n); if(f) openDetail(f); else showSearch(); }
  else renderSheetResults(document.getElementById("sheetSearch").value);
  sheet.classList.add("open");
}
/* ---- serving presets: up to 3 recent (qty,unit) combos per food, one-tap ---- */
function paintDPresets(){
  const f = sheetFood, box = document.getElementById("dPresets");
  if(dMode!=="serv"){ box.innerHTML = ""; box.style.display = "none"; return; } /* presets are serving-based */
  const ps = (S.lastServ && S.lastServ[f.n] && S.lastServ[f.n].presets) || [];
  box.innerHTML = "";
  if(!ps.length){ box.style.display = "none"; return; }
  box.style.display = "";
  ps.forEach(p=>{
    const b = document.createElement("button");
    b.className = "chip";
    const okU = p.u==="serv" || (p.u==="hh" && !!foodHH(f)) || (dGramPer>0 && (p.u==="g"||p.u==="oz"||(+f.yld>0 && (p.u==="gx"||p.u==="ozx")))) || (foodMl(f)>0 && (p.u==="ml"||p.u==="floz"));
    if(!okU) return; /* a preset in a unit this food can't use any more */
    b.textContent = trimNum(p.q)+" "+plUnit(p.u==="serv" ? servUnitLabel(f) : unitLabel(f, p.u), p.q);
    b.onclick = ()=>{ dQty = p.q; dUnit = p.u; paintDUnits(); updateDetail(); };
    box.appendChild(b);
  });
}
function updateDetail(){
  if(!sheetFood) return; /* 2026.12.05-e: no food open (the amount box fired with the sheet closed) */
  const f = sheetFood, serv = dServings(), qi = document.getElementById("dQty");
  if(typeof paintDIngs==="function") paintDIngs(f, serv); /* 2026.12.02-ab: a food made of foods shows its ingredients at this amount */
  if(document.activeElement!==qi) qi.value = Math.round(dQty*100)/100; /* ⅔ shows as 0.67, kept exact underneath */
  document.getElementById("dUnit").textContent = dMode!=="serv" ? "≈ "+trimNum(serv)+" "+plUnit("serving", +trimNum(serv)) : plUnit(dUnit==="serv" ? servUnitLabel(f) : unitLabel(f, dUnit), dQty);
  /* what it is in the other measure: "= ½ cup" for 0.75 servings of a ⅔ cup serving, or "= 0.75 serving" */
  const eqEl = document.getElementById("dEquiv"), hh = f.kind!=="supp" ? foodHH(f) : null;
  if(eqEl){
    const txt = dMode!=="serv" ? "" : dUnit==="hh" ? "= "+trimNum(round2(serv))+" serving"+(Math.abs(serv-1)<0.005 ? "" : "s")
      : (hh && (dUnit==="serv" || dUnit==="g" || dUnit==="oz")) ? "= "+hhAmountTxt(f, servToUnit(f, serv, "hh")) : "";
    eqEl.textContent = txt; eqEl.style.display = txt ? "" : "none";
  }
  const fr = document.getElementById("dFracs");
  if(fr) fr.style.display = dMode==="serv" && (dUnit==="serv" || dUnit==="hh") ? "" : "none";
  if(fr) fr.querySelectorAll(".chip").forEach(c=>c.classList.toggle("sel", Math.abs(parseFloat(c.dataset.fq)-dQty)<0.002));
  document.getElementById("dKcal").textContent = Math.round(f.cal*serv).toLocaleString()+" kcal";
  const dmEl = document.getElementById("dMacros");
  const mp = f.p*serv, mc = f.c*serv, mf = f.f*serv;
  if(mp+mc+mf>0){ dmEl.style.display = ""; dmEl.textContent = "P "+r1(mp)+"g · C "+r1(mc)+"g · F "+r1(mf)+"g"; }
  else dmEl.style.display = "none";
  paintConfirm();
  const uc = foodUnitCost(f), dcEl = document.getElementById("dCost");
  if(uc>0){ dcEl.style.display=""; dcEl.textContent = fmtCost(uc*serv)+" · "+fmtCost(uc)+" each"; }
  else dcEl.style.display = "none";
}
document.getElementById("dQty").addEventListener("input", e=>{
  const v = parseFloat(e.target.value);
  if(v>0 && v<100000){ dQty = v; updateDetail(); }
});
document.getElementById("sheetSearch").addEventListener("input", e=>renderSheetResults(e.target.value));
/* the food on screen at the amount and meal picked */
function detailPick(){
  /* weight entries keep 4 decimals of servings: 150 g cooked must log the 212 kcal the screen showed, not 211 */
  const dS = dMode==="serv" && dUnit!=="serv" ? Math.round(dServings()*10000)/10000 : round2(dServings());
  return {f:sheetFood, qty:dS, meal:dMeal, eq:dMode==="serv" && dUnit!=="serv" ? {q:dQty, u:dUnit} : null};
}
/* remember last serving + up to 3 recent (qty,unit) presets per food */
function rememberServing(){
  const ls = (S.lastServ = S.lastServ||{});
  const rec = ls[sheetFood.n] || (ls[sheetFood.n] = {});
  rec.q = dMode==="serv" ? dQty : round2(dServings()); rec.u = dMode==="serv" ? dUnit : "serv";
  rec.presets = [{q:rec.q, u:rec.u}] /* 2026.10.21-e (audit): presets must store servings like rec.q does — in kcal/protein modes dQty is a nutrient target, and saving it raw made a "500 servings" preset */
    .concat((rec.presets||[]).filter(p=>!(round2(p.q)===round2(rec.q) && p.u===rec.u)))
    .slice(0, 3);
}
/* 2026.12.04-k: the button says what one tap does: "Add to Lunch · 158 kcal", or with foods waiting
   in the tray, "Add 3 foods · 640 kcal" */
function paintConfirm(){
  const b = document.getElementById("confirmAdd"); if(!b || !sheetFood) return;
  const kc = Math.round(sheetFood.cal*dServings()), n = tray.length;
  const tk = Math.round(tray.reduce((a,t)=>{ const f=findFood(t.n); return a+(f?f.cal*t.qty:0); },0));
  b.textContent = n ? "Add "+(n+1)+" foods · "+(tk+kc).toLocaleString()+" kcal" : "Add to "+(MEAL_LABEL[dMeal]||"diary")+" · "+kc.toLocaleString()+" kcal";
}
/* Add logs the food right away, with Undo (2026.12.04-k: it used to drop it in a tray that needed a
   second tap). Foods already in the tray go in with it. */
document.getElementById("confirmAdd").onclick = ()=>{
  if(!sheetFood) return; /* guard: detail opened without a food (2026.09.21-k) */
  const items = trayItems().concat([detailPick()]);
  rememberServing();
  tray = []; closeSheet();
  logSheetItems(items);
};
/* "+ Add another food" builds a meal from several: this one waits in the tray, back to the search */
document.getElementById("dAnother").onclick = ()=>{
  if(!sheetFood) return;
  const t = detailPick();
  addToTray(t.f, t.qty, t.meal, t.eq);
  rememberServing(); save(); haptic();
  showSearch(); sheetBody().scrollTop = sheetReturnTop;
};

/* ============ FOODS TAB ============ */
function recentFoods(){
  const seen = new Map();
  const days = Object.keys(S.days).sort().reverse().filter(k=>{ const dd = S.days[k]; return dd && dd.meals && MEALS.some(m=>(dd.meals[m]||[]).length); }).slice(0,14); /* 2026.10.21-e (audit): browsing dates auto-creates empty day records — they must not push real recents out of the window */
  days.forEach(k => MEALS.forEach(m => (S.days[k].meals[m]||[]).forEach(e => {
    if(!seen.has(e.n)){ const f = findFood(e.n); if(f) seen.set(e.n, f); }
  })));
  /* freshly created foods appear in Recent immediately, newest first (2026.09.24-x) */
  (S.customFoods||[]).filter(f=>f.createdAt && !seen.has(f.n))
    .sort((a,b)=>b.createdAt-a.createdAt)
    .forEach(f=>seen.set(f.n, f));
  return [...seen.values()];
}
/* 2026.12.04-h: a name goes on the deleted list once, however often it is deleted again */
function markFoodDeleted(n){ const g = S.deletedFoods || (S.deletedFoods = []); if(g.indexOf(n)<0) g.push(n); }
async function delDefaultFood(name){
  if(!(await fuelAsk({title:`Remove ${name}?`, msg:"Your past log entries keep their data. You can restore built-in foods from the Foods tab.", ok:"Remove", danger:true}))) return;
  /* bake the photo into past entries first, same as custom deletes */
  const doomed = FOODS.find(f=>f.n===name);
  if(doomed && doomed.img){
    for(const k in (S.days||{})){
      const ms = (S.days[k]||{}).meals||{};
      Object.keys(ms).forEach(m=>(ms[m]||[]).forEach(e=>{ if(e.n===name && !e.img) e.img = doomed.img; }));
    }
  }
  markFoodDeleted(name);
  const fi = (S.favorites||[]).indexOf(name); if(fi>=0) S.favorites.splice(fi,1);
  save(); renderFoods();
}
async function delCustomFood(name){
  const usedIn = (S.customFoods||[]).filter(c=>Array.isArray(c.ing) && c.ing.some(it=>it.n===name)).map(c=>c.n);
  if(!(await fuelAsk({title:`Delete ${name}?`, msg:"Your past log entries keep their data."+(usedIn.length ? ` ${usedIn.join(", ")} keep${usedIn.length===1 ? "s" : ""} its numbers as an ingredient.` : ""), ok:"Delete", danger:true}))) return;
  /* bake the photo into past entries first — they resolve the library by name,
     which is about to disappear */
  const doomed = (S.customFoods||[]).find(f=>f.n===name);
  if(doomed && doomed.img){
    for(const k in (S.days||{})){
      const ms = (S.days[k]||{}).meals||{};
      Object.keys(ms).forEach(m=>(ms[m]||[]).forEach(e=>{ if(e.n===name && !e.img) e.img = doomed.img; }));
    }
  }
  S.customFoods = S.customFoods.filter(f=>f.n!==name);
  const fi = S.favorites.indexOf(name); if(fi>=0) S.favorites.splice(fi,1);
  save(); renderFoods();
}
/* Foods page (2026.10.14-i): Supplements get their own card so the daily stack
   is never buried in the food list, and the list actually sorts — Recent,
   Most logged (counted from his diary, no new tracking), A–Z, per-serving
   Protein/Carbs/Fat/Calories, and protein density. The star chip filters to
   favorites. Sort choice persists. Search matches location too (parity with
   the add sheet). */
let foodSort = "recent", foodFavOnly = false, foodPer100 = false, foodFixOnly = false;
try { const fp = JSON.parse(localStorage.getItem("fuel.foodSort.v1") || "null"); if(fp){ foodSort = fp.s || "recent"; foodFavOnly = !!fp.fav; foodPer100 = !!fp.per; } } catch(e) {}
function saveFoodSortPref(){ try { localStorage.setItem("fuel.foodSort.v1", JSON.stringify({s: foodSort, fav: foodFavOnly, per: foodPer100})); } catch(e) {} }
/* per-100 g (2026.12.01-c): the same macro sorts, compared by weight instead of by serving;
   foods without grams per serving sort last */
function per100(f, k){ const g = foodGrams(f); return g>0 ? (+f[k]||0)/g*100 : -1; }
function logCounts(){
  const counts = {};
  Object.values(S.days || {}).forEach(d => Object.values(d.meals || {}).forEach(arr => (arr || []).forEach(e => { if(e && e.n) counts[e.n] = (counts[e.n] || 0) + 1; })));
  return counts;
}
function sortFoodList(list){
  const by = fn => list.slice().sort((a, b) => fn(b) - fn(a));
  switch(foodSort){
    case "name": return list.slice().sort((a, b) => a.n.localeCompare(b.n));
    case "freq": { const c = logCounts(); return by(f => c[f.n] || 0); }
    case "p": case "c": case "f": case "cal": return foodPer100 ? by(f => per100(f, foodSort)) : by(f => f[foodSort] || 0);
    case "dens": return by(f => f.cal > 0 ? (f.p || 0) / f.cal : 0);
    case "bulk": case "lean": case "bal": return sortByGoal(list, foodSort); /* 2026.12.01-b: goal sorts (core.js goalFoodScore) */
    default: return list;
  }
}
function foodRowHtml(f){
  return `<div class="arow2" data-n="${esc(f.n)}"><span class="athumb"${planFitAttr(f)}>${foodThumb(f)}</span>
     <div class="anm"><b>${locPrefixHTML(f.loc)}${esc(f.n)}</b><span>${foodRowSub(f)}</span></div>
     <button class="favstar" data-n="${esc(f.n)}" aria-label="${isFav(f.n)?"Remove from favorites":"Add to favorites"}">${isFav(f.n)?STAR_ON:STAR_OFF}</button>
     <button class="nedit" data-n="${esc(f.n)}" aria-label="Edit food"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg></button></div>`;
  /* 2026.11.25-a: the row's own + and × are gone — tapping the row already
     opens the log sheet (same as +), and that sheet has Edit and Remove.
     Every food on this page is yours, so the DIY badge was noise here. */
}
function foodRowSub(f){
  let sub = Math.round(f.cal)+" kcal · "+esc(f.s);
  if(Array.isArray(f.ing) && f.ing.length) sub += " · combo of "+f.ing.length+" food"+(f.ing.length===1 ? "" : "s"); /* 2026.12.02-aa */
  if(foodPer100 && f.kind!=="supp"){
    const g = foodGrams(f);
    sub = g>0 ? Math.round(f.cal/g*100)+" kcal · P "+r1(f.p/g*100)+" · C "+r1(f.c/g*100)+" · F "+r1(f.f/g*100)+" per 100 g"
      : "Add grams per serving to compare per 100 g";
  }
  if(GOAL_SORTS[foodSort] && f.kind!=="supp") sub += " · "+esc(goalFoodReason(f, foodSort));
  if(foodFixOnly){ const is = foodIssues(f); if(is.length) sub += ' · <span class="fixtag">'+esc(is.join(", "))+'</span>'; }
  return sub;
}
function wireFoodRows(box){
  box.querySelectorAll(".favstar").forEach(b=>b.onclick=e=>{ e.stopPropagation(); toggleFav(b.dataset.n); renderFoods(); });
  box.querySelectorAll(".aplus").forEach(b=>b.onclick=e=>{ e.stopPropagation(); openSheet(mealForNow()); openDetail(findFood(b.dataset.n)); });
  box.querySelectorAll(".ndel").forEach(b=>b.onclick=e=>{ e.stopPropagation(); delCustomFood(b.dataset.n); });
  box.querySelectorAll(".nedit").forEach(b=>b.onclick=e=>{ e.stopPropagation(); editCustomFood(b.dataset.n); });
  box.querySelectorAll(".arow2").forEach(r=>r.onclick=()=>{ openSheet(mealForNow()); openDetail(findFood(r.dataset.n)); });
}
function paintFoodSortChips(){
  document.querySelectorAll("#foodSortChips .chip").forEach(ch => {
    if(ch.dataset.s) ch.classList.toggle("sel", ch.dataset.s === foodSort);
    if(ch.dataset.fav) ch.classList.toggle("sel", foodFavOnly);
    if(ch.dataset.per) ch.classList.toggle("sel", foodPer100);
  });
}
function renderFoods(){
  paintFoodSortChips();
  /* 2026.12.06-o: nothing to sort until there are two foods: the chip row was noise on an empty list */
  /* 2026.12.10-c: …unless a saved Favorites filter is on: it hid your one food and the chip to turn it off */
  document.getElementById("foodSortChips").hidden = (S.customFoods||[]).length < 2 && !foodFavOnly;
  const q = document.getElementById("foodSearch").value.trim().toLowerCase();
  let list = S.customFoods.slice().reverse();
  if(q) list = list.filter(f => f.n.toLowerCase().includes(q) || (f.loc || "").toLowerCase().includes(q));
  if(foodFavOnly) list = list.filter(f => isFav(f.n));
  const needFix = S.customFoods.filter(f => foodIssues(f).length);
  if(foodFixOnly && !needFix.length) foodFixOnly = false;
  if(foodFixOnly) list = list.filter(f => foodIssues(f).length);
  const supps = sortFoodList(list.filter(f => f.kind === "supp"));
  const foods = sortFoodList(list.filter(f => f.kind !== "supp"));
  const total = supps.length + foods.length;
  document.getElementById("foodCount").textContent = total ? total + " item" + (total > 1 ? "s" : "") : "";
  const sc = document.getElementById("suppCard");
  sc.style.display = supps.length ? "" : "none";
  if(supps.length){
    document.getElementById("suppCount").textContent = "Supplements · " + supps.length;
    const sb = document.getElementById("suppResults");
    sb.innerHTML = supps.map(foodRowHtml).join(""); /* 2026.12.02-a: no cap, every saved item shows */
    wireFoodRows(sb);
  }
  document.getElementById("foodCardLabel").textContent = "Foods · " + foods.length;
  const box = document.getElementById("foodResults");
  const fl = document.getElementById("foodsFitLegend"); if(fl) fl.innerHTML = foods.length ? planFitLegendHTML() : "";
  box.innerHTML = foods.map(foodRowHtml).join("") || /* 2026.12.02-a: was the first 80 only */ (/* 2026.12.10-c: a search or filter with no match said "No custom foods yet" with 13 foods saved */
    (S.customFoods||[]).length ? `<div class="empty">No foods match${q ? " “"+esc(q)+"”" : ""}${foodFavOnly ? " in your favorites" : ""}.</div>`
    : `<div class="empty">No custom foods yet — tap + Add custom food to create your first one.</div>`);
  wireFoodRows(box);
  /* data check (2026.12.01-c): foods missing grams per serving or with numbers that don't add up */
  const fr = document.getElementById("foodsRestore");
  if(fr){
    fr.innerHTML = needFix.length ? '<div class="fixbar"><span><b>'+needFix.length+' food'+(needFix.length>1 ? "s need" : " needs")+' a fix</b> — '+
      (needFix.every(f=>foodIssues(f).length===1 && !(+f.g>0)) ? "add grams per serving so weights, per-100 g and your plan are exact." : "missing grams per serving or numbers that don't add up.")+
      '</span><button class="chip'+(foodFixOnly ? " sel" : "")+'" id="foodsFixBtn">'+(foodFixOnly ? "Show all" : "Show")+'</button></div>' : "";
    const fb = document.getElementById("foodsFixBtn");
    if(fb) fb.onclick = ()=>{ foodFixOnly = !foodFixOnly; renderFoods(); };
  }
  renderDayPlan();
}
/* ---- Day plan card (2026.12.01-b): the rest of today from your own foods, aimed at
   your goal. Each meal can be adjusted with ± and added in one tap. ---- */
let dpOpen = false, dpMeals = [];
function renderDayPlan(){
  const card = document.getElementById("dayPlanCard"); if(!card || typeof dayPlan!=="function") return;
  const T = todayStr(), dp = dayPlan(T), title = document.getElementById("dpTitle"), sub = document.getElementById("dpSub");
  const tg = document.getElementById("dpToggle"), body = document.getElementById("dpBody");
  title.textContent = "Today's "+dp.label.toLowerCase()+" plan";
  /* 2026.12.02-b: each meal is a row you swipe: the plan's plate first, then other options */
  const withSupps = m=>typeof addSuppsToMeal==="function" && ["breakfast","lunch","dinner"].indexOf(m.slot)>=0 ? addSuppsToMeal(m, m.slot, T) : m;
  const dpRows = (dp.meals || []).map(m=>[m].concat(m.alts || []).map((x,j)=>{ x.opt = j+1; return withSupps(x); }));
  dpMeals = [].concat.apply([], dpRows);
  if(dp.need==="goal"){ sub.textContent = "Set your goal on the Goals page and Fuel builds your day around it."; tg.style.display = "none"; body.style.display = "none"; return; }
  if(dp.need==="foods"){ sub.textContent = "Add at least 3 foods and Fuel builds your day from them."; tg.style.display = "none"; body.style.display = "none"; return; }
  /* 2026.12.06-p: "covered" showed with 883 kcal left, because every meal already had food in it */
  if(dp.done || !dpMeals.length){
    const left = dp.K!=null ? dp.K : Math.round(dp.K0||0);
    sub.textContent = left >= 150 ? left.toLocaleString()+" kcal left today. Every meal has food in it: a snack from your foods closes the gap."
      : left < -150 ? "You're past today's target." : "Today's calories are covered.";
    tg.style.display = "none"; body.style.display = "none"; return; }
  tg.style.display = "";
  const short = dp.K - dp.total.kcal;
  sub.textContent = "Plans "+Math.round(dp.total.kcal).toLocaleString()+" kcal for the "+dp.K.toLocaleString()+" you have left · "+Math.round(dp.total.p)+" g protein"+(dp.P>0 ? " ("+dp.P+" g to go)" : "")+
    (short>200 ? " · "+Math.round(short).toLocaleString()+" kcal short with your foods" : "");
  tg.textContent = dpOpen ? "Hide" : "Build my day"; tg.classList.toggle("sel", dpOpen);
  body.style.display = dpOpen ? "" : "none";
  if(!dpOpen){ body.innerHTML = ""; return; }
  const gw = goalChecks().filter(x=>x.lvl==="warn")[0]; /* the plan is only as good as the goal it aims at */
  body.innerHTML = (gw ? '<div class="goalwarn"><div class="warn"><b>Check your goal:</b> '+esc(gw.t)+'</div></div>' : '')+
    '<div class="dp-why">'+esc(dp.why)+(dp.logged.length ? " Already logged: "+dp.logged.map(m=>(MEAL_LABEL[m]||m).toLowerCase()).join(", ")+"." : "")+'</div><div class="dp-meals">'+
    dpRows.map(row=>'<div class="dp-slot"><span>'+esc(MEAL_LABEL[row[0].slot]||row[0].slot)+'</span>'+swipeCountHtml(row.length)+'</div>'+
      '<div class="mealrow dp-row">'+row.map(m=>mealCardHtml(m, dpMeals.indexOf(m))).join("")+'</div>').join("")+'</div>';
  wireSwipeCounts(body);
  bindIdeaCards(body, dpMeals, m=>{
    const rec = logItems(m.items, m.slot, T), kc = m.items.reduce((a,it)=>a+it.f.cal*it.serv, 0);
    haptic(); renderDayPlan();
    showToast("Logged "+(MEAL_LABEL[m.slot]||"meal").toLowerCase()+" · "+Math.round(kc).toLocaleString()+" kcal", "Undo", ()=>{ unlogItems(rec); renderDayPlan(); });
  });
}
document.getElementById("dpToggle").onclick = ()=>{ dpOpen = !dpOpen; renderDayPlan(); };
document.querySelectorAll("#foodSortChips .chip").forEach(ch => ch.onclick = () => {
  if(ch.dataset.fav) foodFavOnly = !foodFavOnly;
  else if(ch.dataset.per) foodPer100 = !foodPer100;
  else foodSort = ch.dataset.s;
  saveFoodSortPref(); renderFoods();
});
document.getElementById("foodSearch").addEventListener("input", renderFoods);
const csheet = document.getElementById("csheet");
let cPhotoData = "";
function setCPhoto(data){
  cPhotoData = safeImg(data);
  const prev = document.getElementById("cPhotoPreview");
  prev.style.display = cPhotoData ? "" : "none";
  if(cPhotoData) prev.src = cPhotoData; else prev.removeAttribute("src");
  document.getElementById("cPhotoBtn").style.display = cPhotoData ? "none" : "";
  document.getElementById("cPhotoDel").style.display = cPhotoData ? "" : "none";
}
/* Location quick-picks: locations already used on his foods, most recent first — one tap instead of typing (2026.10.13-a) */
function paintLocChips(){
  const box = document.getElementById("cLocChips"); if(!box) return;
  const seen = [];
  S.customFoods.slice().reverse().forEach(f=>{ if(f.loc && !seen.includes(f.loc)) seen.push(f.loc); });
  box.style.display = seen.length ? "" : "none";
  box.innerHTML = seen.slice(0,8).map(l=>`<button type="button" class="chip" data-loc="${esc(l)}">${esc(l)}</button>`).join("");
  box.querySelectorAll(".chip").forEach(ch=>ch.onclick=()=>{ document.getElementById("cLoc").value = ch.dataset.loc; cGrocFollow(); });
}
/* the Grocery item switch on the create/edit form (2026.11.30-j) */
let cGroc = true, cGrocTouched = false;
function paintCGroc(){
  const r = document.getElementById("cGrocRow"), t = document.getElementById("cGrocTgl");
  if(t) t.classList.toggle("on", cGroc);
  if(r) r.setAttribute("aria-checked", String(cGroc));
}
/* until you flip it yourself, a new food follows its place: your other foods from there, or the fast-food list */
function cGrocFollow(){
  if(cGrocTouched || cEditing) return;
  cGroc = grocDefaultFor(document.getElementById("cLoc").value, document.getElementById("cName").value);
  paintCGroc();
}
let cEditing = null; // name of the custom food being edited (null = creating a new one)
let cDt = "", cDtTouched = false, cAbvTouched = false, cMlTyped = false; /* a drink's type, and which drink fields you've typed (2026.12.04-f) */
let cForkOf = null; // built-in food being forked into a custom one on save (2026.10.14-i)
function editCustomFood(name){
  const cust = S.customFoods.find(x=>x.n===name);
  const f = cust || FOODS.find(x=>x.n===name);
  if(!f) return;
  resetCustomForm();
  cForkOf = cust ? null : name; /* built-in: saving forks it into a custom food and hides the original */
  cEditing = cust ? name : null;
  const isSupp = f.kind==="supp", isDrink = f.kind==="drink";
  cKind = isSupp ? "supp" : isDrink ? "drink" : "food";
  document.querySelectorAll("#cKindChips .chip").forEach(x=>x.classList.toggle("sel", x.dataset.kind===cKind));
  cShowKind();
  if(isSupp){
    if(f.unit && SUPP_UNITS.includes(f.unit)) cUnit = f.unit;
    document.querySelectorAll("#cUnitChips .chip").forEach(x=>x.classList.toggle("sel", x.dataset.u===cUnit));
  }
  document.getElementById("cName").value = f.n;
  const sv = document.getElementById("cServ");
  sv.value = f.s || ""; sv.dataset.dirty = "1";
  document.getElementById("cCal").value = f.cal || "";
  const gEl = document.getElementById("cGrams"), g0 = foodGrams(f);
  gEl.value = g0>0 ? g0 : ""; gEl.dataset.dirty = g0>0 ? "1" : "";
  /* a liquid (2026.12.01-d): its volume and density are the source; grams follow */
  cLiq = +f.mlS>0; cMlUnit = "ml"; cDensTouched = true; /* an edited food keeps the density it was saved with */
  document.getElementById("cMl").value = cLiq ? f.mlS : "";
  document.getElementById("cDens").value = cLiq ? (f.dens || (g0>0 && f.mlS ? Math.round(g0/f.mlS*100)/100 : 1)) : "";
  paintCLiq();
  cWt = (f.wt==="raw" || f.wt==="cooked") ? f.wt : ""; cWtTouched = true;
  document.getElementById("cYld").value = +f.yld>0 ? Math.round(f.yld*1000)/10 : ""; cYldTouched = +f.yld>0;
  paintCWt();
  if(isDrink){ /* 2026.12.04-f: its type, caffeine and strength as saved */
    cLiq = true; cLiqTouched = true; cMlTyped = true;
    cDt = DK_TYPE && DK_TYPE[f.dt] ? f.dt : ""; cDtTouched = !!cDt;
    document.getElementById("cCaf").value = f.caf!=null && f.caf!=="" ? f.caf : "";
    document.getElementById("cAbv").value = +f.abv>0 ? f.abv : ""; cAbvTouched = +f.abv>0;
    paintCLiq(); paintCDrink();
  }
  document.getElementById("cPrice").value = f.pr || "";
  document.getElementById("cPServ").value = f.ps || "";
  document.getElementById("cLoc").value = f.loc || "";
  /* a food with a price, store or off the grocery list opens its fold so you see what's set */
  const cm = document.getElementById("cMore"); if(cm) cm.open = !!(f.pr || f.ps || f.loc || f.groc===false);
  if(isSupp){
    document.getElementById("cP").value = f.p || "";
    document.getElementById("cC").value = f.c || "";
    document.getElementById("cF").value = f.f || "";
    document.getElementById("cNutrRows").innerHTML = "";
    (f.nutrs||[]).forEach(x=>{
      addNutrRow(x.n, x.u);
      const rows = document.querySelectorAll("#cNutrRows .nutrrow");
      rows[rows.length-1].children[1].value = x.amt;
    });
    cNutrSeed = [...document.querySelectorAll("#cNutrRows .nutrrow")].map(r=>r.children[0].value+"|"+r.children[2].value).join(";");
    document.getElementById("cXW").checked = !!f.xw; paintXWTgl();
    cWhen = SUPP_SLOTS.indexOf(f.when)>=0 ? f.when : ""; paintCWhen();
  } else {
    document.getElementById("fProt").value = f.p || "";
    document.getElementById("fCarb").value = f.c || "";
    document.getElementById("fFat").value = f.f || "";
    const idByName = Object.fromEntries(FOOD_ALL_ROWS.map(([id,n])=>[n,id]));
    (f.nutrs||[]).forEach(x=>{ const id = idByName[x.n]; if(id) document.getElementById(id).value = x.amt; });
    if((f.nutrs||[]).some(x=>FOOD_MORE_ROWS.some(r=>r[1]===x.n))) document.querySelector("#csheet details.cmore").open = true;
    /* show the serving's own unit as selected (e.g. "1/2 cup" → cup), not the default g */
    const pu = parseServQty(f.s), uw = pu ? pu.rest.replace(/\(.*$/,"").replace(/,.*$/,"").trim().toLowerCase() : "";
    const fu = FOOD_SERV_UNITS.find(u=>u.toLowerCase()===uw);
    if(fu){ cFoodUnit = fu; document.querySelectorAll("#cFoodUnitChips .chip").forEach(x=>x.classList.toggle("sel", x.dataset.u===fu)); }
  }
  setCPhoto(f.img || "");
  cGroc = isGrocery(f); cGrocTouched = true; paintCGroc();
  document.querySelector("#csheet h2").textContent = cForkOf ? "Edit Food" : "Edit Custom Food";
  document.getElementById("cSave").textContent = "Save changes";
  if(typeof comboLoad==="function") comboLoad(f); /* a food made of foods opens with its ingredients */
  customFromSheet = false; csheet.classList.add("open");
}
function resetCustomForm(){
  cEditing = null;
  cForkOf = null;
  document.querySelector("#csheet h2").textContent = "Create Custom Food";
  document.getElementById("cSave").textContent = "Save";
  ["cName","cServ","cCal","cPrice","cPServ","cLoc","cP","cC","cF","cGrams","cYld"].forEach(id=>document.getElementById(id).value="");
  const cm = document.getElementById("cMore"); if(cm) cm.open = false;
  document.getElementById("cGrams").dataset.dirty = "";
  cWt = ""; cWtTouched = false; cYldTouched = false;
  cLiq = false; cLiqTouched = false; cDensTouched = false; cMlUnit = "ml";
  document.getElementById("cMl").value = ""; document.getElementById("cDens").value = "";
  paintCLiq();
  paintLocChips();
  FOOD_ALL_ROWS.forEach(([id])=>{document.getElementById(id).value="";});
  document.querySelectorAll("#csheet details.cmore").forEach(d=>d.open=false);
  if(typeof pctMode!=="undefined"){ pctMode = {}; }
  document.querySelectorAll(".pcttgl").forEach(b=>b.classList.remove("sel"));
  ["fVitD","fCalc","fIron","fPot"].forEach(id=>{ const h = document.getElementById(id+"Hint"); if(h) h.textContent = ""; });
  document.getElementById("cPhotoFile").value = "";
  setCPhoto("");
  cKind = "food"; cUnit = "capsule"; cFoodUnit = "g";
  document.querySelectorAll("#cKindChips .chip").forEach(x=>x.classList.toggle("sel", x.dataset.kind==="food"));
  cShowKind();
  cDt = ""; cDtTouched = false; cAbvTouched = false; cMlTyped = false;
  document.getElementById("cCaf").value = ""; document.getElementById("cAbv").value = "";
  document.querySelectorAll("#cFoodUnitChips .chip").forEach(x=>x.classList.toggle("sel", x.dataset.u==="g"));
  document.querySelectorAll("#cUnitChips .chip").forEach(x=>x.classList.toggle("sel", x.dataset.u==="capsule"));
  document.getElementById("cNutrRows").innerHTML = ""; cNutrSeed = "";
  document.getElementById("cXW").checked = false; paintXWTgl();
  cGroc = true; cGrocTouched = false; paintCGroc();
  cWhen = ""; if(typeof paintCWhen==="function") paintCWhen();
  const sv = document.getElementById("cServ"); sv.dataset.dirty = "";
  document.getElementById("cCal").placeholder = "Required";
  paintCGrams(); paintCWt();
  if(typeof comboReset==="function") comboReset();
}
document.getElementById("newCustomBtn").onclick = ()=>{ resetCustomForm(); customFromSheet = false; csheet.classList.add("open"); };
document.getElementById("cScrim").onclick = closeCustom;
function closeCustom(){
  if(typeof comboCancelIngredient==="function" && comboCancelIngredient()) return; /* closing a new ingredient goes back to its food */
  csheet.classList.remove("open"); if(customFromSheet){ customFromSheet = false; sheet.classList.add("open"); } }
document.getElementById("cX").onclick = closeCustom;
document.getElementById("cPhotoBtn").onclick = ()=>document.getElementById("cPhotoFile").click();
document.getElementById("cPhotoDel").onclick = ()=>{ document.getElementById("cPhotoFile").value=""; setCPhoto(""); };
document.getElementById("cPhotoFile").onchange = e=>{
  const file = e.target.files[0];
  if(!file) return;
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = ()=>{
    const max = 320, scale = Math.min(1, max/Math.max(img.width, img.height));
    const cv = document.createElement("canvas");
    cv.width = Math.round(img.width*scale); cv.height = Math.round(img.height*scale);
    cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
    URL.revokeObjectURL(url);
    setCPhoto(cv.toDataURL("image/jpeg", 0.8));
  };
  img.onerror = ()=>{ URL.revokeObjectURL(url); fuelTell("Couldn't read that photo."); };
  img.src = url;
};
/* %DV -> amount conversion for the label form (2026.10.14-i) */
function pctAmt(n, id){
  const v = parseFloat(document.getElementById(id).value) || 0;
  if(!(v>0)) return 0;
  if(typeof pctMode!=="undefined" && pctMode[id] && NUTR_DV[n]){
    /* 1 decimal kept: Iron's DV is only 18 mg, so whole-mg rounding would
       turn a label's 10% into 2 mg instead of 1.8 */
    return Math.round(v/100*NUTR_DV[n].dv*10)/10;
  }
  return v;
}
/* a renamed food takes its log entries, star, serving memory and grocery flag along */
function renameFoodRefs(oldN, newN){
  if(!oldN || oldN===newN) return;
  Object.values(S.days||{}).forEach(d=>MEALS.forEach(m=>((d.meals||{})[m]||[]).forEach(e=>{ if(e.n===oldN) e.n = newN; })));
  const fi = S.favorites.indexOf(oldN); if(fi>=0) S.favorites[fi] = newN;
  /* keep the serving memory and grocery flag with the renamed food (2026.12.01-c) */
  if(S.lastServ && S.lastServ[oldN]){ S.lastServ[newN] = S.lastServ[oldN]; delete S.lastServ[oldN]; }
  if(S.grocFlags && typeof S.grocFlags[oldN]==="boolean"){ S.grocFlags[newN] = S.grocFlags[oldN]; delete S.grocFlags[oldN]; }
  /* 2026.12.08-b: and the grocery list. The old name stayed on it and lost its price, photo and
     nutrition. If the new name is already listed, the two lines become one. */
  const gl = Array.isArray(S.groceries) ? S.groceries : [], old = gl.find(i=>i && i.n===oldN);
  if(old){
    const dup = gl.find(i=>i && i.n===newN);
    if(dup){ dup.qty = Math.min(99, (dup.qty||1) + (old.qty||1)); dup.done = !!(dup.done && old.done); S.groceries = gl.filter(i=>i!==old); }
    else old.n = newN;
  }
}
document.getElementById("cSave").onclick = async ()=>{
  if(cKind==="combo"){ comboSave(); return; } /* 2026.12.02-aa: made of foods (js/combos.js) */
  const n = document.getElementById("cName").value.trim();
  if(!n){ fuelTell("Give it a name."); return; }
  const isSupp = cKind==="supp", isDrink = cKind==="drink";
  const cal = parseFloat(document.getElementById("cCal").value)||0;
  /* 2026.12.01-o: 0 kcal is a real answer (black coffee, water, diet drinks). Only a blank box is refused. */
  if(!isSupp && document.getElementById("cCal").value.trim()===""){ fuelTell("Enter the calories. Black coffee, water and diet drinks are 0 — type 0."); return; }
  const num = id => parseFloat(document.getElementById(id).value) || 0;
  const sTxt = document.getElementById("cServ").value.trim() || (isSupp ? "1 "+cUnit : "");
  /* a food needs a real serving size: an amount, then a unit ("1 cup", "1/2 cup", "100 g", "1 serving") */
  if(!isSupp && !parseServQty(sTxt)){ fuelTell("Enter the serving size with an amount, like 1 serving, 1/2 cup or 100 g."); return; }
  if(!cEditing && S.customFoods.some(x=>x.n===n)){ fuelTell("You already have a food called \""+n+"\". Give this one a different name."); return; }
  /* grams per serving (2026.12.01-c): required for food, optional for supplements */
  /* liquid: the volume and density are typed, grams = volume x density (2026.12.01-d) */
  const liq = !isSupp && (cLiq || isDrink); /* a drink is always measured by volume */
  let mlIn = 0, densIn = 0;
  if(liq){
    const v = parseFloat(document.getElementById("cMl").value) || 0;
    mlIn = cMlUnit==="floz" ? v*29.5735 : v;
    densIn = parseFloat(document.getElementById("cDens").value) || 1;
    if(!(mlIn>0)){ fuelTell("Enter the volume per serving from the label, for example 240 mL or 8 fl oz.").then(()=>document.getElementById("cMl").focus()); return; }
    if(!(densIn>=0.5 && densIn<=2)){ paintCDensHint(); fuelTell("Density should be between 0.5 and 2 grams per mL (water is 1.00). Olive oil is 0.91 — pick it from the chips.").then(()=>document.getElementById("cDens").focus()); return; }
  }
  const gIn = liq ? Math.round(mlIn*densIn*10)/10 : (parseFloat(document.getElementById("cGrams").value) || 0);
  if(!isSupp && !(gIn>0)){ fuelTell("Enter grams per serving: the weight of one serving in grams, from the label (for example 40 for \"1/2 cup (40 g)\").").then(()=>document.getElementById("cGrams").focus()); return; }
  if(gIn>0 && gIn>5000){ fuelTell("Grams per serving looks too big ("+gIn+" g). Enter the weight of one serving in grams."); return; }
  /* raw or cooked: the yield is grams cooked from 100 g raw */
  let yld = 0;
  if(!isSupp && !isDrink && cWt){
    yld = (parseFloat(document.getElementById("cYld").value) || 0)/100;
    if(!(yld>=0.1 && yld<=6)){ fuelTell("Enter how many grams cooked you get from 100 g raw (for example 75 for chicken, 300 for rice), or choose \"As sold\"."); return; }
  }
  let p, c, f, nutrs;
  if(isSupp){
    p = num("cP"); c = num("cC"); f = num("cF");
    nutrs = [...document.querySelectorAll("#cNutrRows .nutrrow")].map(r=>({
      n:r.children[0].value.trim(), amt:parseFloat(r.children[1].value)||0, u:r.children[2].value
    })).filter(x=>x.n && x.amt>0);
    for(const x of nutrs){
      const dv = NUTR_DV[canonNutr(x.n)], u = String(x.u).toLowerCase();
      if(dv && u==="g" && x.amt>=1 && dv.unit!=="g"){
        if(!(await fuelAsk({title:"Check the unit", msg:`${x.amt} g of ${x.n} is far over the daily value (${dv.dv} ${dv.unit}). The unit is probably meant to be mg, not g.`, ok:`Save as ${x.amt} g`, cancel:"Go back and fix it"}))) return;
      }
    }
  } else {
    /* Food: fixed Nutrition Facts rows, fixed FDA units — no unit pickers. */
    p = num("fProt"); c = num("fCarb"); f = num("fFat");
    nutrs = FOOD_ALL_ROWS.filter(([id])=>!FOOD_MACRO_IDS.includes(id))
      .map(([id,n,u])=>({n, amt:pctAmt(n,id), u})).filter(x=>x.amt>0);
  }
  /* 2026.12.04-f: a drink's type, caffeine (mg per serving) and, for alcohol, its strength */
  let dt = "", caf = null, abv = 0;
  if(isDrink){
    dt = cDt || (typeof drinkType==="function" && drinkType({n})) || "soft";
    const cafTxt = document.getElementById("cCaf").value.trim();
    if(cafTxt!==""){ caf = parseFloat(cafTxt); if(!(caf>=0 && caf<=1500)){ fuelTell("Caffeine is the milligrams in one serving, from the label (a cup of coffee is about 100). Leave it blank to use a typical amount.").then(()=>document.getElementById("cCaf").focus()); return; } }
    if(dt==="alcohol"){
      abv = parseFloat(document.getElementById("cAbv").value);
      if(!(abv>0 && abv<=80)){ fuelTell("Enter the alcohol % (ABV) from the label: beer is about 5, wine 12, spirits 40.").then(()=>document.getElementById("cAbv").focus()); return; }
    }
  }
  /* Serving-size plausibility: if the calories/macros can't physically fit the
     serving, the serving size is probably too small (Atwater: 4/4/9 kcal/g, fat max ~9). */
  const servG = gIn>0 ? gIn : servingGrams(sTxt), issues = [];
  const mp = p, mc = c, mf = f;
  const labelG = massGrams(sTxt);
  if(gIn>0 && labelG>0 && Math.abs(gIn-labelG) > Math.max(1, labelG*0.1)) issues.push(`Your serving says ${r1(labelG)} g but grams per serving is ${r1(gIn)} g — one of them is off.`);
  if(servG){
    const macroG = mp+mc+mf;
    if(macroG > servG*1.05) issues.push(`Protein + carbs + fat add up to ${r1(macroG)} g, but the serving is only ${r1(servG)} g — the serving size has to be bigger (or the macros smaller).`);
    if(cal>0 && cal/servG > 9.5) issues.push(`${r1(cal)} kcal in a ${r1(servG)} g serving is ${(cal/servG).toFixed(1)} kcal/g — even pure fat is only 9 kcal/g. The serving size has to be bigger.`);
  }
  /* alcohol carries 7 kcal a gram outside the macros (ethanol 0.789 g per mL) */
  const alcG = isDrink && abv>0 ? mlIn*abv/100*0.789 : 0, alcK = alcG*7;
  const expKcal = 4*mp+4*mc+9*mf + alcK;
  if(alcK>0 && cal < alcK*0.85)
    issues.push(`At ${r1(abv)}% a ${Math.round(mlIn)} mL serving has ${Math.round(alcG)} g of alcohol: about ${Math.round(alcK)} kcal from the alcohol alone (7 kcal a gram), but you entered ${r1(cal)} kcal.`);
  else if(cal>0 && expKcal>0 && Math.abs(cal-expKcal) > Math.max(30, 0.25*Math.max(cal,expKcal)))
    issues.push(`Your macros work out to about ${Math.round(expKcal)} kcal (4/4/9 math${alcK>0 ? " plus the alcohol" : ""}), but you entered ${r1(cal)} kcal — double-check for a typo.`);
  if(caf>400) issues.push(`${r1(caf)} mg of caffeine in one serving is more than the 400 mg a day limit. Check the label.`);
  if(issues.length && !(await fuelAsk({title:"Double-check this food", msg:issues.join("\n\n"), ok:"Save anyway", cancel:"Go back"}))) return;
  /* Price: whole-package price + servings per package → cost per serving. */
  const cPr = parseFloat(document.getElementById("cPrice").value)||0;
  let cPs = parseFloat(document.getElementById("cPServ").value)||0;
  if(cPr>0 && !(cPs>0)) cPs = 1; /* price without servings = the food as defined is the whole package */
  const cLocTxt = document.getElementById("cLoc").value.trim();
  const rec = {n, s:sTxt,
    cal, p, c, f, img:cPhotoData, pr:cPr, ps:cPs,
    kind:isSupp?"supp":isDrink?"drink":"food", unit:isSupp?cUnit:null, when:isSupp && cWhen ? cWhen : undefined, nutrs, xw:isSupp && document.getElementById("cXW").checked,
    createdAt: Date.now()}; /* Recent tab shows fresh creations immediately (2026.09.24-x) */
  if(gIn>0) rec.g = Math.round(gIn*10)/10;
  if(liq){ rec.mlS = Math.round(mlIn*10)/10; rec.dens = densIn; }
  if(!isSupp && !isDrink && cWt && yld>0){ rec.wt = cWt; rec.yld = Math.round(yld*1000)/1000; }
  if(isDrink){ rec.dt = dt; if(caf!=null) rec.caf = Math.round(caf*10)/10; if(abv>0) rec.abv = Math.round(abv*10)/10; }
  if(cLocTxt) rec.loc = cLocTxt; /* restaurant or store; absent = homemade (2026.10.13-a) */
  rec.groc = !!cGroc; /* grocery item or not (2026.11.30-j) */
  const was = [cEditing, cForkOf].filter(Boolean); /* the names the add sheet may be showing */
  if(cEditing){
    if(rec.n!==cEditing && S.customFoods.some(x=>x.n===rec.n)){ fuelTell("You already have a food called \""+rec.n+"\"."); return; }
    const ix = S.customFoods.findIndex(x=>x.n===cEditing);
    if(ix>=0){ rec.createdAt = S.customFoods[ix].createdAt || rec.createdAt; S.customFoods[ix] = rec; }
    if(rec.n!==cEditing) renameFoodRefs(cEditing, rec.n);
    /* 2026.12.02-aa: foods made of this one pick up its new numbers (past log entries don't change) */
    if(typeof comboRefresh==="function") comboRefresh(cEditing, rec);
  } else {
    S.customFoods.push(rec);
  }
  if(cForkOf){ markFoodDeleted(cForkOf); cForkOf = null; }
  resetCustomForm();
  save(); renderFoods();
  if(typeof comboAfterSave==="function" && comboAfterSave(rec)) return; /* a new ingredient: back to the food it's going into */
  csheet.classList.remove("open");
  if(customFromSheet) sheetBackAfterSave(was, rec);
};

/* Food serving units: FDA household measures (21 CFR 101.9(b)(5)) + metric.
   Serving sizes on labels are declared in household measure + metric equivalent. */
const FOOD_SERV_UNITS = ["g","kg","oz","lb","mL","L","fl oz","cup","tbsp","tsp","serving"];
let cFoodUnit = "g";
const cFoodUnitBox = document.getElementById("cFoodUnitChips");
cFoodUnitBox.innerHTML = FOOD_SERV_UNITS.map(u=>`<button type="button" class="chip${u===cFoodUnit?" sel":""}" data-u="${u}">${u}</button>`).join("");
cFoodUnitBox.querySelectorAll(".chip").forEach(c=>c.onclick=()=>{
  cFoodUnit = c.dataset.u;
  cFoodUnitBox.querySelectorAll(".chip").forEach(x=>x.classList.toggle("sel", x===c));
  const sv = document.getElementById("cServ");
  if(!sv.dataset.dirty) sv.value = (cFoodUnit==="g" ? "100 " : "1 ")+cFoodUnit;
  paintCGrams(); paintCWt();
});
/* Food uses a real Nutrition Facts layout: fixed rows with FDA-fixed units,
   just fill in amounts. The free-form name/unit builder is supplement-only now. */
const FOOD_LABEL_ROWS = [
  ["fFat","Total Fat","g"],["fSatFat","Saturated Fat","g"],["fTransFat","Trans Fat","g"],
  ["fChol","Cholesterol","mg"],["fSod","Sodium","mg"],
  ["fCarb","Total Carbohydrate","g"],["fFiber","Dietary Fiber","g"],["fSugar","Total Sugars","g"],["fAddSugar","Added Sugars","g"],
  ["fProt","Protein","g"],
  ["fVitD","Vitamin D","mcg"],["fCalc","Calcium","mg"],["fIron","Iron","mg"],["fPot","Potassium","mg"]
];
/* Voluntary vitamins & minerals (the rest of a label's Nutrition Facts, FDA %DV for each).
   Under "More" so the everyday form stays short. Names match NUTR_DV, so totals and %DV line up. */
const FOOD_MORE_ROWS = [
  ["fVitA","Vitamin A","mcg"],["fVitC","Vitamin C","mg"],["fVitE","Vitamin E","mg"],["fVitK","Vitamin K","mcg"],
  ["fThia","Thiamin","mg"],["fRibo","Riboflavin","mg"],["fNiac","Niacin","mg"],["fB6","Vitamin B6","mg"],
  ["fFolate","Folate","mcg"],["fB12","Vitamin B12","mcg"],["fPant","Pantothenic acid","mg"],
  ["fPhos","Phosphorus","mg"],["fMag","Magnesium","mg"],["fZinc","Zinc","mg"],["fSel","Selenium","mcg"],
  ["fCopper","Copper","mg"],["fMang","Manganese","mg"],["fIodine","Iodine","mcg"]
];
/* every food nutrient row (macros fFat/fCarb/fProt are saved as the food's own p/c/f) */
const FOOD_ALL_ROWS = [...FOOD_LABEL_ROWS, ...FOOD_MORE_ROWS];
const FOOD_MACRO_IDS = ["fFat","fCarb","fProt"];
/* the micronutrients that accept %DV entry */
const FOOD_PCT_IDS = new Set(["fVitD","fCalc","fIron","fPot", ...FOOD_MORE_ROWS.map(r=>r[0])]);
function foodNutrRowHtml([id,n,u]){
  const pct = FOOD_PCT_IDS.has(id)
    ? `<span class="pcthint" id="${id}Hint"></span><button type="button" class="pcttgl" data-for="${id}" aria-label="Enter as percent of daily value">%DV</button>` : "";
  return `<div class="cfrow"><span>${n} (${u})</span><span class="cfrowin">${pct}<input id="${id}" type="number" inputmode="decimal" placeholder="Optional"></span></div>`;
}
document.getElementById("cFoodNutrBox").innerHTML = FOOD_LABEL_ROWS.map(foodNutrRowHtml).join("")
  + `<details class="cmore"><summary>More vitamins &amp; minerals <span class="chint">optional · %DV works too</span></summary>${FOOD_MORE_ROWS.map(foodNutrRowHtml).join("")}</details>`;
/* % Daily Value entry for the four micronutrients (2026.10.14-i, Jay's ask):
   many labels print only a % for Vitamin D / Calcium / Iron / Potassium, no
   mcg/mg amount. In % mode the field takes the % and converts it to the
   amount with the FDA daily value on save, so nutrient totals stay right. */
let pctMode = {};
const PCT_FIELDS = [...FOOD_PCT_IDS];
const PCT_NAME = Object.fromEntries(FOOD_ALL_ROWS.filter(r=>FOOD_PCT_IDS.has(r[0])).map(r=>[r[0], r[1]]));
function paintPctHint(id){
  const hint = document.getElementById(id+"Hint"); if(!hint) return;
  const v = parseFloat(document.getElementById(id).value) || 0;
  const dv = NUTR_DV[PCT_NAME[id]];
  if(pctMode[id] && v>0 && dv){
    const amt = v/100*dv.dv;
    hint.textContent = "= " + (amt>=100 ? Math.round(amt) : Math.round(amt*10)/10) + " " + dv.unit;
  } else hint.textContent = "";
}
document.querySelectorAll(".pcttgl").forEach(b=>b.onclick = ()=>{
  const id = b.dataset.for;
  pctMode[id] = !pctMode[id];
  b.classList.toggle("sel", !!pctMode[id]);
  paintPctHint(id);
});
PCT_FIELDS.forEach(id=>{ const el = document.getElementById(id); if(el) el.addEventListener("input", ()=>paintPctHint(id)); });
/* ============ SUPPLEMENT CREATION ============ */
const SUPP_UNITS = ["capsule","tablet","softgel","gummy","scoop","packet","dropper (mL)","serving","g","mg","mcg","mL","IU"];
const NUTR_UNITS = ["mg","mcg","g","IU","mL"];
let cKind = "food", cUnit = "capsule";
const cUnitBox = document.getElementById("cUnitChips");
cUnitBox.innerHTML = SUPP_UNITS.map(u=>`<button type="button" class="chip${u===cUnit?" sel":""}" data-u="${u}">${u}</button>`).join("");
cUnitBox.querySelectorAll(".chip").forEach(c=>c.onclick=()=>{
  cUnit = c.dataset.u;
  cUnitBox.querySelectorAll(".chip").forEach(x=>x.classList.toggle("sel", x===c));
  const sv = document.getElementById("cServ");
  if(!sv.dataset.dirty) sv.value = "1 "+cUnit;
});
document.getElementById("cServ").addEventListener("input", e=>{ e.target.dataset.dirty = e.target.value.trim() ? "1" : ""; paintCGrams(); paintCWt(); });
/* ---- grams per serving (2026.12.01-c): filled in for you when the serving already says
   its weight ("100 g", "4 oz", "1/2 cup (40 g)"); for cups and spoons you type it from the
   label, since a cup of oats and a cup of milk weigh different amounts ---- */
function paintCGrams(){
  const gEl = document.getElementById("cGrams"), hint = document.getElementById("cGHint");
  gEl.placeholder = cKind==="supp" ? "Optional" : "Required";
  if(cKind==="drink"){ /* 2026.12.04-f: "12 fl oz" or "1 can (16 fl oz)" fills the volume until you type one */
    const mv0 = massVolume(document.getElementById("cServ").value);
    if(mv0>0 && !cMlTyped) setCMl(mv0);
    syncLiquidGrams(); paintCDrink(); return;
  }
  const sTxt = document.getElementById("cServ").value, mg = massGrams(sTxt);
  /* a serving named by volume ("1 cup (240 mL)", "8 fl oz") starts a liquid, unless you chose weight */
  const mv = massVolume(sTxt), liquidName = !!liquidDensity(document.getElementById("cName").value);
  /* only when the volume is clearly a liquid: a named drink ("Whole milk", "Coffee") or an explicit mL / fl oz / L serving.
     "1 cup oats" stays a weight question. */
  if(!cLiqTouched && !mg && mv>0 && cKind!=="supp" && (liquidName || /\b(ml|fl\.?\s?oz|l)\b/i.test(sTxt))){ cLiq = true; setCMl(mv); if(!document.getElementById("cDens").value) document.getElementById("cDens").value = (liquidDensity(document.getElementById("cName").value)||{d:1}).d; paintCLiq(); }
  if(cLiq){ syncLiquidGrams(); return; }
  if(!gEl.dataset.dirty) gEl.value = mg>0 ? mg : "";
  const p = parseServQty(sTxt), w = p ? (p.rest.replace(/\(.*$/,"").trim().toLowerCase().split(/\s+/)[0]||"") : "";
  hint.textContent = mg>0 ? "From your serving size: "+r1(mg)+" g"
    : /^(cups?|tbsp|tbs|tablespoons?|tsp|teaspoons?|fl|ml|l|liters?)$/.test(w) ? "Check the label: a cup of oats and a cup of milk weigh different amounts"
    : "The weight of one serving, from the label";
}
document.getElementById("cGrams").addEventListener("input", e=>{ e.target.dataset.dirty = e.target.value.trim() ? "1" : ""; });
/* ---- supplement timing on the form (2026.12.01-k) ---- */
let cWhen = "";
function paintCWhen(){
  document.querySelectorAll("#cWhenChips .chip").forEach(c=>c.classList.toggle("sel", c.dataset.w===cWhen));
  const note = document.getElementById("cWhenNote"); if(!note || typeof suppRule!=="function") return;
  const rule = suppRule({n:document.getElementById("cName").value, nutrs:[...document.querySelectorAll("#cNutrRows .nutrrow")].map(r=>({n:r.children[0].value, amt:parseFloat(r.children[1].value)||0, u:r.children[2].value}))});
  note.textContent = cWhen ? "You'll see it in your "+SUPP_SLOT_LABEL[cWhen].toLowerCase()+" plan. Auto would say: "+rule.short+"."
    : "Auto: "+rule.short+". "+rule.why;
}
document.querySelectorAll("#cWhenChips .chip").forEach(c=>c.onclick=()=>{ cWhen = c.dataset.w; paintCWhen(); });
document.getElementById("cName").addEventListener("input", ()=>{ if(cKind==="supp") paintCWhen(); });
/* ---- liquids (2026.12.01-d) ---- */
let cLiq = false, cLiqTouched = false, cDensTouched = false, cMlUnit = "ml";
const DENS_PRESETS = [["Water",1.00],["Milk",1.03],["Juice",1.04],["Oil",0.91],["Syrup",1.33],["Honey",1.42]];
/* write a volume into the mL/fl oz box in the unit the box is showing (2026.12.01-o: an mL value was
   read back as fl oz after the unit had been switched, so a 1 tbsp coffee showed as 177 mL) */
function setCMl(mL){
  const box = document.getElementById("cMl");
  box.value = cMlUnit==="floz" ? Math.round(mL/29.5735*100)/100 : Math.round(mL*10)/10;
}
function syncLiquidGrams(){
  const v = parseFloat(document.getElementById("cMl").value) || 0, d = parseFloat(document.getElementById("cDens").value) || 1;
  const ml = cMlUnit==="floz" ? v*29.5735 : v;
  const gEl = document.getElementById("cGrams");
  gEl.value = ml>0 ? Math.round(ml*d*10)/10 : "";
  gEl.readOnly = true;
  document.getElementById("cGHint").textContent = ml>0 ? Math.round(ml)+" mL × "+d.toFixed(2)+" g/mL = "+Math.round(ml*d)+" g" : "Type the volume and density below";
}
function paintCLiq(){
  document.getElementById("cLiqSec").style.display = cLiq ? "" : "none";
  document.querySelectorAll("#cVolChips .chip").forEach(c=>c.classList.toggle("sel", (c.dataset.vol==="liquid")===cLiq));
  const gEl = document.getElementById("cGrams");
  gEl.readOnly = cLiq;
  if(!cLiq){ gEl.readOnly = false; }
  const name = document.getElementById("cName").value, ld = liquidDensity(name);
  /* 2026.12.01-p: until you type a density yourself, it follows the food name (olive oil → 0.91). The
     chip highlight follows the number in the box, so the two can't disagree (a 15 showed under "Oil 0.91"). */
  const dBox = document.getElementById("cDens");
  if(cLiq && !cDensTouched && ld) dBox.value = ld.d;
  const dv = parseFloat(dBox.value);
  document.getElementById("cDensChips").innerHTML = DENS_PRESETS.map(([n,d])=>`<button type="button" class="chip${Math.abs(dv-d)<0.005 ? " sel" : ""}" data-d="${d}">${n} ${d.toFixed(2)}</button>`).join("");
  paintCDensHint();
  document.querySelectorAll("#cDensChips .chip").forEach(c=>c.onclick=()=>{ cLiqTouched = true; cDensTouched = true; document.getElementById("cDens").value = c.dataset.d; document.querySelectorAll("#cDensChips .chip").forEach(x=>x.classList.toggle("sel", x===c)); syncLiquidGrams(); });
  document.querySelectorAll("#cMlUnitChips .chip").forEach(c=>c.classList.toggle("sel", c.dataset.mu===cMlUnit));
  if(cLiq) syncLiquidGrams(); else paintCGrams();
}
document.querySelectorAll("#cVolChips .chip").forEach(c=>c.onclick=()=>{
  cLiqTouched = true; cLiq = c.dataset.vol==="liquid";
  if(cLiq && !document.getElementById("cDens").value) document.getElementById("cDens").value = (liquidDensity(document.getElementById("cName").value)||{d:1}).d;
  paintCLiq();
});
document.querySelectorAll("#cMlUnitChips .chip").forEach(c=>c.onclick=()=>{
  const v = parseFloat(document.getElementById("cMl").value) || 0;
  if(v>0) document.getElementById("cMl").value = Math.round((c.dataset.mu==="floz" ? v/29.5735 : v*29.5735)*100)/100; /* keep the same amount in the new unit */
  cMlUnit = c.dataset.mu;
  document.getElementById("cMl").placeholder = cMlUnit==="floz" ? "e.g. 8" : "e.g. 240";
  paintCLiq();
});
document.getElementById("cMl").addEventListener("input", ()=>{ cMlTyped = true; syncLiquidGrams(); paintCDrink(); });
document.getElementById("cDens").addEventListener("input", ()=>{ cLiqTouched = true; cDensTouched = true; syncLiquidGrams(); paintCLiq(); });
/* the density box says what's wrong with the number, as you type (grams need 0.5–2 g per mL) */
function paintCDensHint(){
  const hint = document.getElementById("cDensHint"); if(!hint) return;
  const v = parseFloat(document.getElementById("cDens").value);
  const bad = document.getElementById("cDens").value.trim()!=="" && !(v>=0.5 && v<=2);
  hint.style.display = bad ? "" : "none";
  hint.textContent = bad ? "That's not a density. Water is 1.00 g per mL; olive oil about 0.91, honey 1.42. Pick a preset or type 0.5 to 2." : "";
}
/* ---- raw or cooked (2026.12.01-c) ---- */
let cWt = "", cWtTouched = false, cYldTouched = false;
function paintCWt(){
  const name = document.getElementById("cName").value, sTxt = document.getElementById("cServ").value;
  const sug = cookYield(name, sTxt), yEl = document.getElementById("cYld");
  if(!cWtTouched) cWt = sug ? sug.state : "";
  if(!cYldTouched) yEl.value = sug ? Math.round(sug.y*100) : "";
  document.querySelectorAll("#cWtChips .chip").forEach(x=>x.classList.toggle("sel", x.dataset.wt===cWt));
  document.getElementById("cYldRow").style.display = cWt ? "" : "none";
  const y = (parseFloat(yEl.value)||0)/100, note = document.getElementById("cWtNote");
  if(!cWt) note.textContent = sug ? sug.label+" changes weight when cooked. Pick Raw / dry or Cooked to log the weight you actually have."
    : "For meat, fish, rice, pasta and beans, pick which weight the label is for. Then you can log raw or cooked weight.";
  else note.innerHTML = (sug && !cYldTouched ? "<b>"+esc(sug.label)+":</b> about "+Math.round(sug.y*100)+" g cooked from 100 g raw (USDA cooking yields; edit it if you've weighed yours). " : "")+
    (y>0 ? "The label's numbers are for the <b>"+cWt+"</b> weight. When you log, you can enter grams "+(cWt==="raw" ? "cooked" : "raw")+" and Fuel converts." : "");
}
document.querySelectorAll("#cWtChips .chip").forEach(c=>c.onclick=()=>{ cWt = c.dataset.wt; cWtTouched = true; paintCWt(); });
document.getElementById("cYld").addEventListener("input", e=>{ cYldTouched = !!e.target.value.trim(); paintCWt(); });
document.getElementById("cName").addEventListener("input", ()=>paintCWt());
/* amount chips beside Serving Size (2026.12.01): tap ½ and "1 cup" becomes "½ cup".
   The chip only replaces the amount; the unit words stay as they are. */
const SERV_QTY_CHIPS = ["¼","⅓","½","⅔","¾","1","1½","2","3"];
const cQtyBox = document.getElementById("cQtyChips");
cQtyBox.innerHTML = SERV_QTY_CHIPS.map(q=>`<button type="button" class="chip" data-q="${q}">${q}</button>`).join("");
cQtyBox.querySelectorAll(".chip").forEach(c=>c.onclick=()=>{
  const sv = document.getElementById("cServ");
  const p = parseServQty(sv.value);
  const unitTxt = p ? p.rest : sv.value.trim();
  sv.value = c.dataset.q+" "+(unitTxt || (cKind==="supp" ? cUnit : cFoodUnit));
  paintCGrams();
});
/* which parts of the form each kind uses (2026.12.04-f: a drink is a food measured by volume, plus
   its type, caffeine and strength) */
function cShowKind(){
  const k = cKind, food = k==="food", drink = k==="drink", supp = k==="supp";
  document.getElementById("cSuppSec").style.display = supp ? "" : "none";
  document.getElementById("cFoodServSec").style.display = food ? "" : "none";
  document.getElementById("cCookSec").style.display = food ? "" : "none";
  document.getElementById("cFoodNutrSec").style.display = food || drink ? "" : "none";
  document.getElementById("cSuppNutrSec").style.display = supp ? "" : "none";
  document.getElementById("cDrinkSec").style.display = drink ? "" : "none";
  document.getElementById("cVolChips").style.display = drink ? "none" : "";
  document.getElementById("cCal").placeholder = supp ? "0" : "Required";
  if(!cEditing && !cForkOf) document.querySelector("#csheet h2").textContent = drink ? "Create Drink" : "Create Custom Food";
}
const C_ABV_PRESETS = [["Light beer",4.2],["Beer",5],["IPA",6.5],["Wine",12],["Liqueur",25],["Spirits",40]];
function cMlNow(){ const v = parseFloat(document.getElementById("cMl").value)||0; return cMlUnit==="floz" ? v*29.5735 : v; }
/* a drink starts as a 12 fl oz (355 mL) can, measured by volume */
function cDrinkStart(){
  cLiq = true; cLiqTouched = true;
  if(!document.getElementById("cMl").value){ cMlUnit = waterMet() ? "ml" : "floz"; document.getElementById("cMl").placeholder = cMlUnit==="floz" ? "e.g. 12" : "e.g. 355"; }
  const sv = document.getElementById("cServ");
  if(!sv.dataset.dirty) sv.value = waterMet() ? "355 mL" : "12 fl oz";
  const mv = massVolume(sv.value); if(mv>0 && !cMlTyped) setCMl(mv);
  if(!document.getElementById("cDens").value) document.getElementById("cDens").value = (liquidDensity(document.getElementById("cName").value)||{d:1}).d;
  paintCLiq(); paintCDrink();
}
function paintCDrink(){
  const box = document.getElementById("cDtChips"); if(!box || cKind!=="drink" || typeof DK_TYPES==="undefined") return;
  const name = document.getElementById("cName").value;
  if(!cDtTouched) cDt = (name.trim() ? drinkType({n:name}) : "") || "";
  box.innerHTML = DK_TYPES.map(t=>`<button type="button" class="chip${t.k===cDt ? " sel" : ""}" data-dt="${t.k}">${esc(t.l)}</button>`).join("");
  box.querySelectorAll(".chip").forEach(b=>b.onclick = ()=>{ cDt = b.dataset.dt; cDtTouched = true; paintCDrink(); });
  document.getElementById("cDtNote").textContent = !cDt ? "Pick one: Drinks groups them and knows what to check." : cDtTouched ? "" : "Picked from the name. Tap another to change it.";
  const alc = cDt==="alcohol", abvEl = document.getElementById("cAbv");
  document.getElementById("cAbvSec").style.display = alc ? "" : "none";
  if(alc && !cAbvTouched){ const t = dkAbvFor(name); abvEl.value = t ? t.abv : ""; }
  const av = parseFloat(abvEl.value), ml = cMlNow();
  const ab = document.getElementById("cAbvChips");
  ab.innerHTML = C_ABV_PRESETS.map(([l,v])=>`<button type="button" class="chip${Math.abs(av-v)<0.01 ? " sel" : ""}" data-abv="${v}">${l} ${v}%</button>`).join("");
  ab.querySelectorAll(".chip").forEach(b=>b.onclick = ()=>{ abvEl.value = b.dataset.abv; cAbvTouched = true; paintCDrink(); });
  const est = alc ? 0 : Math.round(drinkCafEst(name, ml, 1, cDt, "drink"));
  const cafEl = document.getElementById("cCaf");
  cafEl.placeholder = est>0 ? "≈ "+est : "Optional";
  document.getElementById("cCafHint").textContent = alc ? "per serving · most alcohol has none" : est>0 ? "per serving, from the label · blank = about "+est+" mg, typical for this" : "per serving, from the label · blank = none";
  const g = alc && av>0 && ml>0 ? ml*av/100*0.789 : 0;
  document.getElementById("cDrinkNote").textContent = g>0 ? "= "+dkStdTxt(g/14)+" standard drink"+(dkStdTxt(g/14)==="1" ? "" : "s")+" per serving ("+Math.round(g)+" g of alcohol, "+Math.round(g*7)+" kcal from the alcohol alone)."
    : cDt && !alc && ml>=60 ? "Counts "+waterFmt(Math.round(ml/HY_ML_OZ))+" toward your water." : "";
}
document.getElementById("cAbv").addEventListener("input", ()=>{ cAbvTouched = true; paintCDrink(); });
document.getElementById("cName").addEventListener("input", ()=>{ if(cKind==="drink"){ paintCLiq(); paintCDrink(); } });
document.querySelectorAll("#cKindChips .chip").forEach(c=>c.onclick=()=>{
  const was = cKind;
  cKind = c.dataset.kind;
  document.querySelectorAll("#cKindChips .chip").forEach(x=>x.classList.toggle("sel", x===c));
  cShowKind();
  const sv = document.getElementById("cServ");
  if(cKind==="supp" && !sv.dataset.dirty) sv.value = "1 "+cUnit;
  else if(cKind==="food" && !sv.dataset.dirty) sv.value = "100 "+cFoodUnit;
  if(cKind==="drink") cDrinkStart();
  else if(was==="drink"){ cLiq = false; cLiqTouched = false; paintCLiq(); }
  if(cKind==="supp" && nutrRowsPristine()) seedNutrRows();
  if(cKind==="supp") paintCWhen();
  paintCGrams();
  document.getElementById("cGrams").placeholder = cKind==="supp" ? "Optional" : "Required";
  if(typeof comboMode==="function") comboMode(cKind==="combo");
});
/* Default nutrient rows for the SUPPLEMENT builder, from FDA label research (2026-09-18):
   the most common dietary ingredients on Supplement Facts labels.
   Food uses the fixed Nutrition Facts rows above instead — no free-form builder.
   Empty rows are dropped on save, so these are just fill-in-the-blank. */
const NUTR_DEFAULTS = {
  supp:[["Vitamin D","mcg"],["Magnesium","mg"],["Zinc","mg"],["Vitamin B12","mcg"]]
};
function addNutrRow(name, unit){
  const r = document.createElement("div");
  r.className = "nutrrow";
  r.innerHTML = `<input type="text" placeholder="e.g. Vitamin D3" value="${esc(name||"")}"><input type="number" inputmode="decimal" placeholder="Amt"><select>${NUTR_UNITS.map(u=>`<option${u===unit?" selected":""}>${u}</option>`).join("")}</select><button type="button" class="ndel" aria-label="Remove">×</button>`;
  r.querySelector(".ndel").onclick = ()=>r.remove();
  document.getElementById("cNutrRows").appendChild(r);
}
let cNutrSeed = "";
function nutrRowsPristine(){
  const cur = [...document.querySelectorAll("#cNutrRows .nutrrow")].map(r=>r.children[0].value+"|"+r.children[2].value).join(";");
  return cur===cNutrSeed && [...document.querySelectorAll("#cNutrRows .nutrrow")].every(r=>!String(r.children[1].value).trim());
}
function seedNutrRows(){
  document.getElementById("cNutrRows").innerHTML = "";
  (NUTR_DEFAULTS.supp||[]).forEach(([n,u])=>addNutrRow(n,u));
  cNutrSeed = [...document.querySelectorAll("#cNutrRows .nutrrow")].map(r=>r.children[0].value+"|"+r.children[2].value).join(";");
}
/* servingGrams / FOOD_UNIT_G moved to core.js (2026.12.01-c) with grams per serving and cooking yields */
document.getElementById("cNutrAdd").onclick = addNutrRow;

/* ============ PROGRESS TAB ============ */
/* week backtrack: off=0 is the current 7 days, off=1 the 7 before that, ... (up to a year) */
let weekOffset = 0;
const MAX_WEEKS_BACK = 52;
function weekDays(off){
  off = off||0;
  const out = [];
  /* 2026.09.27-f: calendar week Mon–Sun (not Sun–Sat / rolling 7) */
  const t = new Date(); t.setHours(12,0,0,0);
  const mon = new Date(t); mon.setDate(t.getDate()-((t.getDay()+6)%7)-off*7);
  for(let i=0;i<7;i++){ const d=new Date(mon); d.setDate(mon.getDate()+i); const k=dstr(d);
    out.push({k, label:d.toLocaleDateString(undefined,{weekday:"narrow"}), future:k>todayStr(), locked:isLocked(k), ...totals(k), logged:dayHasData(S.days[k])}); }
  return out;
}
function weekLabel(days){
  const o = {month:"short", day:"numeric"};
  const f = new Date(days[0].k+"T12:00:00"), t = new Date(days[6].k+"T12:00:00");
  return f.toLocaleDateString(undefined,o)+" – "+t.toLocaleDateString(undefined,o);
}
function streak(){
  let s=0; const d=new Date();
  for(let i=0;i<365;i++){ const k=dstr(d);
    if(isLocked(k)){ d.setDate(d.getDate()-1); continue; } /* 2026.10.08-f: locked day = neutral skip */
    const dd=S.days[k];
    const has = dayHasData(dd);
    if(has) s++; else if(i>0 || k!==todayStr()) break;
    d.setDate(d.getDate()-1);
  }
  return s;
}
/* ============ CALORIE CHECK (Hall 2014 model-based feedback control) ============
   Formulas guess; weigh-ins decide. Compare the 7-day-averaged weight trend over 2+ weeks
   against the target rate, then adjust intake ±100-150 kcal. Research finds no large
   "metabolic damage" term beyond what the formulas predict — the trend is the truth. */
function targetRateBand(){
  /* 2026.11.25-c: your own weight (7-day weigh-in average), never an assumed
     150 lb; no surplus = maintenance band, not a 0%-exactly target */
  const m = S.goals.mode, w = goalWeight().lb;
  const s = effSurplus(); /* 2026.12.04-c: a deficit has its own (negative) band */
  if(m==="maintain" || !s || !(w>0)) return [-0.15, 0.15];
  if(s<0){ const r = s*7/3500/w*100; return [r*1.4, r*0.6]; }
  if(s>0){
    /* 2026.09.25-d: derive the band from the prescribed surplus so it always
       contains the app's own projection — a +15% bulk at 123 lb projects
       0.66%/wk, which the old fixed [0.3,0.6] cap flagged as "too fast" and made
       Auto-tune cut the goal for following the recommendation. Custom mode
       already worked this way. */
    const r = s*7/3500/w*100;
    return [r*0.6, r*1.4];
  }
  if(m==="lean") return [0.25, 0.5];
  if(m==="bulk") return [0.3, 0.6];
  return [0, 0];
}
/* ============ WEIGHT GOAL + ANALYSIS (Progress) ============ */
function sortedWeights(){ return (S.weights||[]).slice().sort((a,b)=>a.d<b.d?-1:1); }
/* ============ ONE WEIGHT (2026.12.03) ============
   The weigh-ins every goal, trend and check reads. A reading more than 5% of your weight (at least
   3 kg / 6.6 lb) away from the readings on both sides of it, the same way, is a one-off: a typo,
   weighing in clothes or shoes, the scale on carpet. A body doesn't move that much in a day (daily
   swings are about 1–2%). It stays in your log and on the chart, but your goal weight, current
   weight, rate and checks skip it. The newest reading has no later one yet, so a jump that big
   waits for the next weigh-in to confirm it, or for you to say it's right (ok:1). Each day between
   two readings widens the limit by 0.3 lb, so a month away from the scale isn't read as a spike. */
function wJumpLim(w, gapDays){ return Math.max(6.6, 0.05*w) + 0.3*Math.max(0, (gapDays||1)-1); }
let goodWMemo = {key:null, val:null};
function goodWeights(){
  const src = S.weights || [];
  let key = src.length + ":";
  for(let i=0;i<src.length;i++){ const p = src[i]; key += p.d + "=" + p.w + (p.ok ? "!" : "") + ","; }
  if(goodWMemo.key===key) return goodWMemo.val;
  const ws = src.slice().sort((a,b)=>a.d<b.d?-1:1);
  const T = d => new Date(d+"T12:00:00").getTime()/864e5;
  const gap = (a, b) => Math.max(1, Math.round(Math.abs(T(b.d)-T(a.d))));
  const flagged = [];
  const good = ws.filter((p, i)=>{
    if(p.ok) return true;
    const a = ws[i-1], b = ws[i+1];
    const offA = a ? p.w - a.w : 0, offB = b ? p.w - b.w : 0;
    const farA = !!a && Math.abs(offA) > wJumpLim(p.w, gap(a, p));
    const farB = !!b && Math.abs(offB) > wJumpLim(p.w, gap(p, b));
    let bad = false;
    if(a && b) bad = farA && farB && Math.sign(offA)===Math.sign(offB); /* a spike, not a step */
    else if(a) bad = farA; /* the newest reading waits for the next one */
    else if(b){ const c = ws[i+2]; bad = farB && !!c && Math.abs(b.w-c.w) <= wJumpLim(b.w, gap(b, c)); } /* the first, when the next two agree */
    if(bad) flagged.push({d:p.d, w:p.w, off: a ? offA : offB, ref: a || b, newest: !!a && !b});
    return !bad;
  });
  goodWMemo = {key, val:{all:ws, good, flagged, latest: ws.length ? ws[ws.length-1] : null,
    held: flagged.length && flagged[flagged.length-1].newest ? flagged[flagged.length-1] : null}};
  return goodWMemo.val;
}
/* the newest weigh-in is right after all: it counts from now on */
function confirmWeighIn(d){
  const p = (S.weights||[]).find(x=>x.d===d); if(!p) return;
  p.ok = 1;
  syncWeightFromLog(p.w, p.d);
}
/* 2026.12.12: your current weight is the same number on every screen: the 7-day average of the
   weigh-ins that count (goalWeight below). Progress used to show the latest weigh-in, the Weight
   page the chart's trend line and BMI the 7-day average, so three screens gave three weights. */
function curBodyWeight(){ return goalWeight().lb; }
/* Where your weigh-ins started, read the same way: the average of the readings in your first 7
   days, kept apart from the current 7-day window so the two never share a reading. With under a
   week of history that leaves only the first reading, which is used as it is. Change since start
   used to subtract two single mornings, so a day's water swing could hide a real trend (+0.0 lb
   beside a +0.2 lb/wk trend). */
function startWeight(){
  const ws = goodWeights().good;
  if(!ws.length) return {lb: 0, d: "", n: 0};
  const T = p => new Date(p.d+"T12:00:00").getTime(), first = ws[0], last = ws[ws.length-1];
  const curFrom = T(last) - 7*864e5; /* the current window holds readings after this */
  const win = ws.filter(p => T(p) < T(first) + 7*864e5 && T(p) <= curFrom);
  if(!win.length) return {lb: first.w, d: first.d, n: 1};
  return {lb: win.reduce((a, p) => a + p.w, 0)/win.length, d: first.d, n: win.length};
}
/* 2026.11.25-c: the weight every goal calculation uses (calories, protein,
   gain-rate band). One morning's water swing (±1-2 lb) no longer moves your
   targets: it is the average of your weigh-ins in the 7 days ending at the
   latest one (the same window as the Progress trend). One weigh-in in that
   window = that weigh-in; no weigh-ins = the weight typed in your profile. */
function goalWeight(){
  const ws = goodWeights().good; /* 2026.12.03: one-off readings stay out */
  if(ws.length){
    const T = p => new Date(p.d+"T12:00:00").getTime(), last = ws[ws.length-1];
    const win = ws.filter(p => T(p) > T(last) - 7*864e5);
    if(win.length >= 2) return {lb: win.reduce((a,p)=>a+p.w,0)/win.length, n: win.length, src: "7-day average of "+win.length+" weigh-ins"};
    return {lb: last.w, n: 1, src: "latest weigh-in"};
  }
  const p = S.goals.profile||{};
  return p.weightLb>0 ? {lb: p.weightLb, n: 0, src: "profile"} : {lb: 0, n: 0, src: "none"};
}
/* Trend from weigh-ins: halves-by-date split so the two windows never overlap (same method as Calorie Check).
   2026 graph-UX refresh: rates are computed on the 7-day moving average ("trend weight",
   Happy Scale/Libra/MacroFactor convention) — raw daily noise (±1-2%) misleads. Falls back
   to raw when too sparse for a trend. Display stats (hi/lo/change) stay on raw.
   2026.12.04-c: the rate reads your last 4 weeks (RATE_DAYS), the window the Calorie Check and
   learned maintenance use. It used to average your whole history, so after 3 months of gaining
   and a month flat it still said "+0.5 lb/wk", and the checks and Auto-tune acted on that. A
   short history (under 4 weeks) is read whole, as before. n and spanD describe the rate's window;
   change and allSpanD describe everything logged. */
const RATE_DAYS = 28;
function weightTrend(){
  const ws = goodWeights().good;
  if(ws.length < 2) return null;
  const T = p => new Date(p.d+"T12:00:00").getTime();
  const span = a => a.length ? Math.max(1, Math.round((T(a[a.length-1])-T(a[0]))/86400000)) : 0;
  const ma = trendMA(ws).filter(m=>m.n>=2); /* averaged over the full lookback, so a window's first point still has its 7 days */
  const cut = T(ws[ws.length-1]) - RATE_DAYS*86400000;
  const inWin = a => a.filter(p=>T(p) >= cut);
  const maW = inWin(ma), wsW = inWin(ws);
  const rs = (maW.length>=3 && span(maW)>=14) ? maW
    : (wsW.length>=3 && span(wsW)>=14) ? wsW          /* weekly weigh-ins: too sparse for the 7-day average */
    : (ma.length>=3 ? ma : ws);                         /* under 4 weeks of data, or too few lately: all of it */
  const spanD = span(rs);
  const t0 = T(rs[0]) - (rs===maW || rs===ma ? 6*86400000 : 0), t1 = T(rs[rs.length-1]);
  const n = ws.filter(p=>T(p)>=t0 && T(p)<=t1).length; /* weigh-ins behind the rate */
  const rateWk = halvesRate(rs);
  const vals = ws.map(p=>p.w);
  const change = goalWeight().lb - startWeight().lb; /* 2026.12.12: 7-day average now vs where you started */
  return {rateWk, daily: rateWk==null?null:rateWk/7, change, spanD, allSpanD: span(ws),
          hi: Math.max(...vals), lo: Math.min(...vals), n, nAll: ws.length, pts: rs,
          disp: {hi: wDisp(Math.max(...vals)), lo: wDisp(Math.min(...vals)), change: wDisp(change)}};
}
/* ============ ANALYTICS ENGINE — one data layer for compound metrics ============
   Pure functions over S (no DOM): diary days, weights, water, training, and tired
   level flow into one place so every surface reads the same numbers.
   Honest-data rules: missing data returns null/"sparse" flags, never implies a
   bad state; correlation is stated as correlation, never as causation. */
/* One day's combined diary record. foodLogged = has calories (what adherence counts);
   logged = food or water (what the day streak counts). waterRatio is null when there
   is no water target (blank slate) — no invented ratio. */
function dayTotals(ds){
  const d = S.days[ds] || {};
  const t = totals(ds);
  const mm = mealMacros(ds);
  const n = {fiber:0, sugars:0, sodium:0, pot:0};
  MEALS.forEach(m=>{ n.fiber+=mm[m].fiber; n.sugars+=mm[m].sugars; n.sodium+=mm[m].sodium; n.pot+=mm[m].pot; });
  const w = waterCalc(ds);
  const waterOz = Math.round((d.waterOz||0)*10)/10;
  /* bottles + drinks logged as food (2026.12.02-f); 2026.12.02-ae: reuses the day's fluids waterCalc already read */
  const fluid = w.hy ? Math.round(((+d.waterOz||0) + w.hy.drinkOz)*10)/10 : fluidOz(ds);
  const foodLogged = t.cal>0;
  return {ds, logged: foodLogged || waterOz>0, foodLogged, cal:t.cal, p:t.p, c:t.c, f:t.f,
    fiber:n.fiber, sugars:n.sugars, sodium:n.sodium, pot:n.pot, waterOz, fluidOz: fluid,
    waterRatio: (w.target>0 && !w.unset) ? fluid/(w.target*8) : null,
    alcStd: alcData(d).std, trained: !!trainDay(ds).done};
}
/* Hit test: the day's calories inside the one shared on-goal band (goalBand, 2026.12.06-j), the same
   count the week squares, the weekly review and Consistency show. It also asked for protein ≥90%
   and used ±10%, so "adherence" read lower than "days on goal" for the same days. No goal or no
   food logged -> not a hit. */
function dayHit(ds){
  const t = dayTotals(ds);
  const goal = dayGoal(ds); /* the goal that day was logged under (2026.12.01-g) */
  if(!t.foodLogged || !(goal>0)) return false;
  return calOnGoal(ds, t.cal); /* 2026.12.06-j: the one shared rule; protein has its own count everywhere */
}
/* Last n days, newest last: [{ds, ...dayTotals fields, hit}]. */
function adherenceSeries(n){
  const out = [], m = n||14;
  for(let i=m-1;i>=0;i--){ const ds = addDays(todayStr(),-i); if(isLocked(ds)) continue; const t = dayTotals(ds); t.hit = dayHit(ds);
    if(!dayDone(ds) && !t.hit) continue; /* today counts once it's over or closed — or already a hit (2026.12.01-g) */
    out.push(t); }
  return out;
}
/* Rolling average over the last `days` calendar days. Honest rule: the denominator
   is logged days only — missing days are never padded with zeros. Returns null with
   no logged days. */
function rollingAvg(nutrient, days){
  const vals = [];
  /* the last `days` finished days: today joins once it's over or closed (2026.12.01-g) */
  const st = dayDone(todayStr()) ? 0 : 1;
  for(let i=st+days-1;i>=st;i--){ const ds=addDays(todayStr(),-i); if(isLocked(ds)) continue; const t = dayTotals(ds); if(t.foodLogged) vals.push(t[nutrient]||0); }
  if(!vals.length) return null;
  return {avg: vals.reduce((a,v)=>a+v,0)/vals.length, n: vals.length, span: days};
}
/* Share of logged days (last n) hitting protein ≥90%. pct null when no goal/data. */
function proteinConsistency(n){
  n = n||14;
  const pt = S.goals.protein;
  if(!(pt>0)) return {pct:null, hit:0, n, nLogged:0};
  const s = adherenceSeries(n);
  const food = s.filter(x=>x.foodLogged);
  const hit = food.filter(x=>x.p>=(dayMacGoals(x.ds).p||pt)*0.9).length; /* each day's own target */
  return {pct: food.length ? Math.round(hit/food.length*100) : null, hit, n, nLogged: food.length};
}
/* Last n days of water: [{ds, oz, ratio|null}]. */
/* Weight trend state: direction, vs the weight goal, and confidence. Rates come from
   the same trend-MA weightTrend() every surface uses. "sparse" below the Calorie
   Check gates (4+ weigh-ins, 14+ day span); flat inside a ±0.1 lb/wk noise floor. */
function trendState(){
  const wt = weightTrend();
  if(!wt || wt.rateWk==null) return {dir:"none", vsGoal:"none", conf:"sparse", rateWk:null, spanD:0, n:0};
  const rateWk = wt.rateWk;
  const dir = Math.abs(rateWk)<0.1 ? "flat" : (rateWk>0 ? "up" : "down");
  const c = wgCore();
  let vsGoal = "none";
  if(c.set && c.cur>0){
    if(c.reached) vsGoal = "at";
    else if(Math.sign(rateWk)===c.need && Math.abs(rateWk)>=0.05) vsGoal = "toward";
    else vsGoal = "away";
  }
  const conf = (wt.n>=4 && wt.spanD>=14) ? "solid" : "sparse";
  return {dir, vsGoal, conf, rateWk, spanD: wt.spanD, n: wt.n};
}
/* 2026.12.06-p: how many weeks the trend reads (2 to 4): labels said "4-week trend" from day 15 */
function trendWeeks(tr){ tr = tr || trendState(); return Math.max(2, Math.min(4, Math.round((tr.spanD||0)/7))); }
function trendWeeksLbl(tr){ return trendWeeks(tr)+"-week trend";
}
/* Projected arrival at the weight goal at the current trend pace. Returns {ok:true,
   etaDate, etaDs, etaWeeks, wkLo, wkHi, rangeTxt, paceWarn, rateWk, toGo} or
   {ok:false, why} — never a fake date. It is a projection of the scale, not of
   muscle (the UI says so). The confidence range comes from the spread between
   the early-half and recent-half trend rates: when the pace itself is wobbly,
   the range widens honestly instead of pretending precision. */
function rateConfidence(){
  const wt = weightTrend(); /* 2026.12.04-c: the same 4-week window as the rate itself */
  const ma = wt && wt.pts;
  if(!ma || wt.n < 4 || ma.length < 4) return null;
  const T = p => new Date(p.d+"T12:00:00").getTime();
  const mid = (T(ma[0])+T(ma[ma.length-1]))/2;
  const early = ma.filter(p=>T(p)<=mid), recent = ma.filter(p=>T(p)>mid);
  const rE = halvesRate(early), rR = halvesRate(recent), rF = halvesRate(ma);
  if(rE==null || rR==null || rF==null) return null;
  return {rateWk: rF, margin: Math.max(0.1, Math.abs(rR-rE)/2)};
}
/* ============ WEIGHT GOAL — one source of truth (2026.11.30-i) ============
   Every surface (Progress card, weight sheet, trend chip, status line, weekly
   review) reads the goal from here, so they can't disagree. The goal points
   one way (up from where you set it, or down); once your weight reaches it or
   goes past it in that direction it's REACHED (never "trending away"). The
   calorie plan is checked against it: Fuel's goals only maintain or gain, so a
   lower goal or a gain goal on Maintain says so plainly. */
const WG_AT = 0.5; /* lb either side that counts as "at goal" */
function weightPlan(){
  const g = S.goals, r = g.maintenance>0 ? effSurplus()*7/3500 : 0; /* 2026.12.04-c: a deficit plans a loss */
  return {rateWk:r, label: !(g.maintenance>0) ? "No plan yet" : r<0 ? "Cut" : r===0 ? "Maintain" : r<=0.55 ? "Lean bulk" : "Bulk"};
}
function wgCore(){
  const g = S.goals.weight>0 ? S.goals.weight : 0, ws = goodWeights().good, cur = curBodyWeight();
  if(!(g>0) || !(cur>0)) return {set:g>0, g, cur, reached:false, need:0};
  const start = S.goals.weightStart>0 ? S.goals.weightStart : (ws.length ? startWeight().lb : cur);
  const startD = S.goals.weightStartD || (!(S.goals.weightStart>0) && ws.length ? ws[0].d : "");
  const dir = Math.abs(g-start)<0.25 ? 0 : Math.sign(g-start);
  const toGo = g - cur;
  const reached = dir>0 ? cur>=g-WG_AT : dir<0 ? cur<=g+WG_AT : Math.abs(toGo)<=WG_AT;
  const past = reached ? Math.max(0, dir>0 ? cur-g : dir<0 ? g-cur : 0) : 0;
  const need = reached ? 0 : Math.sign(toGo);
  const pct = reached ? 100 : dir===0 ? 0 : Math.min(100, Math.max(0, (cur-start)/(g-start)*100));
  return {set:true, g, cur, start, startD, dir, toGo, reached, past, need, pct};
}
function weightGoalState(){
  const c = wgCore(), st = trendState(), plan = weightPlan(), wu = wUnit();
  const o = Object.assign({}, c, {rate:st.rateWk, conf:st.conf, plan, status:"none", planNote:""});
  if(!c.set || !(c.cur>0)) return o;
  if(c.reached){ o.status = "reached"; return o; }
  /* 2026.12.04-c: a lower goal is planned with a loss rate (the cut), the same way a higher one is */
  if(c.need<0 && !(plan.rateWk<0)) o.planNote = !(S.goals.maintenance>0) ? "Set up your calorie goal to plan a pace toward this goal."
    : plan.rateWk>0 ? "Your calorie plan ("+plan.label+", +"+wDisp(plan.rateWk).toFixed(1)+" "+wu+"/wk) adds weight, so it works against a lower goal. Pick a loss rate on the Calorie Goal page."
    : "You're set to Maintain. Pick a loss rate on the Calorie Goal page to head down to this goal.";
  else if(c.need>0 && !(plan.rateWk>0)) o.planNote = !(S.goals.maintenance>0) ? "Set up your calorie goal to plan a pace toward this goal."
    : plan.rateWk<0 ? "Your calorie plan (Cut, "+fmtRate(plan.rateWk)+" "+wu+"/wk) takes weight off, so it works against a higher goal. Pick a gain rate on the Calorie Goal page."
    : "You're set to Maintain. Pick a gain rate on the Calorie Goal page to head toward this goal.";
  if(c.need!==0 && Math.sign(plan.rateWk)===c.need){
    o.planWeeks = Math.ceil(Math.abs(c.toGo)/Math.abs(plan.rateWk));
    o.planEta = new Date(addDays(todayStr(), o.planWeeks*7)+"T12:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric"});
  }
  if(st.conf!=="solid" || st.rateWk==null) o.status = "building";
  else if(Math.abs(st.rateWk)<0.05) o.status = "flat";
  else o.status = Math.sign(st.rateWk)===c.need ? "toward" : "away";
  return o;
}
function goalProjection(){
  const s = weightGoalState(), wu = wUnit();
  if(!s.set) return {ok:false, why:"Set a weight goal and this estimates your arrival date."};
  if(!(s.cur>0)) return {ok:false, why:"Log your weight and this estimates your arrival date."};
  if(s.reached) return {ok:false, atGoal:true, why: s.past>WG_AT
    ? "Goal reached, and you're "+wDisp(s.past).toFixed(1)+" "+wu+" past it. Set a new goal to keep going."
    : "At goal. Set a new one to keep going."};
  const planTxt = s.planWeeks ? " At your plan's pace ("+fmtRate(s.plan.rateWk)+" "+wu+"/wk) that's around "+s.planEta+"." : "";
  if(s.status==="building") return {ok:false, why:"Log your weight for 2+ weeks (at least 4 weigh-ins) and this estimates your arrival from your real pace."+planTxt};
  if(s.status==="flat") return {ok:false, why:"Your trend is flat right now, so there's no pace to project yet."+(s.planNote ? " "+s.planNote : planTxt)};
  if(s.status==="away") return {ok:false, why:"Your trend ("+fmtRate(s.rate)+" "+wu+"/wk) is moving away from this goal."+(s.planNote ? " "+s.planNote : "")};
  const toGo = s.toGo, st = {rateWk:s.rate};
  const etaWeeks = Math.ceil(Math.abs(toGo)/Math.abs(st.rateWk));
  const etaDs = addDays(todayStr(), etaWeeks*7);
  const etaDate = new Date(etaDs+"T12:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric"});
  /* confidence range from pace wobble */
  let wkLo = etaWeeks, wkHi = etaWeeks;
  const rc = rateConfidence();
  if(rc && Math.abs(rc.rateWk) > rc.margin && Math.sign(rc.rateWk)===Math.sign(toGo)){
    wkLo = Math.max(1, Math.ceil(Math.abs(toGo)/(Math.abs(rc.rateWk)+rc.margin)));
    wkHi = Math.ceil(Math.abs(toGo)/Math.max(0.05, Math.abs(rc.rateWk)-rc.margin));
  }
  const rangeTxt = wkLo===wkHi ? "≈"+wkLo+" wk" : "≈"+wkLo+"–"+wkHi+" wk";
  /* pace warnings: gaining too fast/slow on a bulk, losing too fast/slow on a cut */
  let paceWarn = "";
  const sp = Math.abs(st.rateWk);
  if(toGo > 0){
    if(st.rateWk > 1.0) paceWarn = "Gaining fast — over ~1 lb/wk on a bulk usually adds more fat than muscle. Consider trimming the surplus a little.";
    else if(st.rateWk < 0.15) paceWarn = "Gaining slower than a lean-bulk pace (~0.25–0.5 lb/wk). If this holds, the surplus may need a bump.";
  } else {
    /* 2026.12.04-c: past 1% of body weight a week a cut costs muscle (Helms 2014); 1.5 lb/wk stays as the cap for big bodies */
    const fast = Math.min(1.5, Math.max(0.5, 0.01*(s.cur||0)));
    if(sp > fast) paceWarn = "Losing fast: over "+wDisp(fast).toFixed(1)+" "+wu+"/wk (about 1% of your weight) risks muscle loss. Consider eating a little more.";
    else if(sp < 0.15) paceWarn = "Losing slower than a steady cut (~0.5–1% of your weight a week). If this holds for 2–3 weeks, the deficit may need to grow.";
  }
  return {ok:true, etaWeeks, wkLo, wkHi, rangeTxt, paceWarn, etaDs, etaDate, rateWk:st.rateWk, toGo};
}
/* Rate in display units with the sign trap avoided: explicit "−" for negatives. */
const fmtRate = v => sgnFix(wDisp(v));
/* ======== compound insights: each returns {key, conf, title, copy, ev} ======== */
function insightAdherenceVsTrend(){
  const key = "adh";
  const a = adherenceStats();
  const st = trendState();
  const wu = wUnit();
  if(st.conf==="sparse")
    return {key, conf:"partial", title:"The trend needs a few more weigh-ins",
      copy:"Daily weight swings 1-2%, so 2-3 weeks of weigh-ins reveals the real trend. Log a few more and this fills in.",
      ev:"The weight-trend math needs 4+ weigh-ins over 14+ days (same gates as the Calorie Check). Right now: "+st.n+" weigh-ins."};
  if(a.n<7)
    return {key, conf:"partial", title:"Not enough logged days to read the trend",
      copy:a.n+" of the last 14 days have food logged. The weight trend is solid, but there is not enough eating data to compare it against.",
      ev:"Adherence-trend comparisons need at least 7 logged food days out of 14. This is a logging gap, not a failure."};
  /* 2026.12.10-c: say what's actually counted. The rate is the weight trend (2–4 weeks, not 14 days), a hit
     is calories inside the shared on-goal band (no protein test), and a miss is under or over */
  const lead = trendWeeksLbl(st)+": "+fmtRate(st.rateWk)+" "+wu+"/wk · "+a.pct+"% on goal (14 days)";
  const bk = (goalBand(todayStr())||{}).kind;
  const detail = a.hit+" of "+a.n+" logged days on goal ("+(bk==="cut" ? "75–110% of the target" : bk==="gain" ? "from maintenance up to 115% of the goal" : "90–110% of the goal")+")";
  const misses = [a.under ? a.under+" under" : "", a.over ? a.over+" over" : ""].filter(Boolean).join(", ");
  if(st.vsGoal==="toward" && a.pct>=70)
    return {key, conf:"solid", title:lead,
      copy:detail+". The scale is moving with your consistency — hold the target and re-check in 2-3 weeks.",
      ev:"Consistency lines up with the trend. Self-monitoring adherence is the strongest predictor of nutrition outcomes (Burke et al., J Am Diet Assoc 2011)."};
  if(a.pct>=70)
    return {key, conf:"solid", title:lead,
      copy:detail+", but the scale is not following. Worth a look at your target — the Calorie Check below has the math.",
      ev:"High adherence with a flat/away trend points at the target, not the effort: weigh-ins calibrate the formula, which is the roughest part of the math (±10-15%)."};
  return {key, conf:"partial", title:lead,
    copy:detail+"."+(misses ? " Off-goal days: "+misses+"." : "")+" Too few on-goal days to read the trend against your eating yet.",
    ev:"With adherence under 70% the trend can't be attributed to the target or the effort. Tighter logging for 2 weeks would settle it."};
}
function insightProteinVsTrend(){
  const key = "pro";
  const pc = proteinConsistency(14);
  const st = trendState();
  const avg = rollingAvg("p",14);
  if(pc.pct===null || pc.nLogged<7 || !avg)
    return {key, conf:"partial", title:"Protein trend needs logged days",
      copy:"Log food for a week and this compares your protein consistency against the scale.",
      ev:"Protein-vs-trend needs a protein goal and 7+ logged food days in the last 14."};
  const avgPStr = Math.round(avg.avg)+"g/day avg";
  const maint = S.goals.maintenance>0 ? S.goals.maintenance : 0;
  const surplus = goalTotal()-maint;
  if(surplus>0 && st.conf==="solid"){
    if(pc.pct>=70 && st.dir==="up")
      return {key, conf:"solid", title:"Protein "+avgPStr+" — gains leaning quality",
        copy:"High protein and the scale is climbing: more of this gain is likely muscle, not just scale weight.",
        ev:"Muscle gains top out near 1.6 g/kg/day (Morton et al. 2018); pairing a surplus with high protein and training leans gains toward muscle (see the Muscle Gain estimate)."};
    if(pc.pct<50)
      return {key, conf:"solid", title:"Protein "+avgPStr+" — under target",
        copy:"Gaining on low protein leans the extra weight toward fat. Aim for 90% of your protein goal most days.",
        ev:"Protein under half your logged days while gaining: the surplus builds tissue, and without enough protein more of it is fat."};
  }
  if(surplus<=0 && st.dir==="down" && pc.pct<50)
    return {key, conf:"solid", title:"Protein low while losing",
      copy:"Low protein makes a deficit cost more muscle. Keep protein at 90% of goal while the scale drops.",
      ev:"Cutting without enough protein raises the muscle cost of each pound lost (Ruiz-Castellano et al., Nutrients 2021)."};
  return {key, conf:"partial", title:"Protein "+avgPStr+" · "+pc.pct+"% of goal days",
    copy:"Protein is steady; nothing about it argues with the scale right now.",
    ev:pc.hit+" of "+pc.nLogged+" logged days hit ≥90% of your "+S.goals.protein+"g protein goal."};
}
/* Today only — tiredLevel() is anchored to the current clock, so a historical
   tiredness series would not be valid. Pairs today's water fact with today's
   fatigue estimate, without claiming one caused the other. */
function insightWaterVsTired(){
  const t = dayTotals(todayStr());
  const lv = tiredLevel();
  const waterBit = t.waterRatio!==null ? "water "+Math.round(t.waterRatio*100)+"% of target · " : "";
  /* 2026.12.02-ae: it sits under "This week", so it says it's today's */
  return {key:"tired", conf:"solid",
    title: "Today: "+waterBit+"fatigue "+lv.level+"/5 ("+lv.label+")",
    copy: lv.why.length ? lv.why[0] : "Nothing moving the needle right now.",
    ev: (lv.why.length? lv.why.map(w=>"• "+w).join("<br>") : "• Nothing moving the needle right now.")+"<br><br>Rough estimates from your log, not medical verdicts — sleep, stress, and illness matter too, and the app can't see those."};
}
function insightTrainingWeek(){
  let sessions = 0;
  for(let i=0;i<7;i++) if(trainDay(addDays(todayStr(),-i)).done) sessions++;
  const todayDone = trainDay(todayStr()).done;
  return {key:"train", conf:"solid",
    title: sessions+" session"+(sessions===1?"":"s")+" in the last 7 days",
    copy: todayDone ? "Workout logged today — acute exercise reliably lifts perceived energy (Loy et al. 2013)." :
      (sessions===0 ? "No workouts in the last 7 days — log one with + on the diary's Workout panel." : "Sessions logged. Keep the streak going."),
    ev:"Training days come from the diary's Workout panel and your Apple Health workouts (last 7 days)."};
}
function insightSodiumVsBloat(){
  const avg = rollingAvg("sodium",7);
  const b = bloatScore();
  if(!avg || b.score===null) return null; /* row hidden: the diary hero already covers today's bloat */
  return {key:"bloat", conf:"solid",
    title:"Sodium averaging "+Math.round(avg.avg).toLocaleString()+"mg/day · bloat: "+b.label,
    copy: b.why.length ? b.why[0] : "Nothing bloating you today.",
    ev:"Today's bloat score: "+b.score+"/100 ("+b.label+"), predicted from sodium, fiber, sugar, meal size, water, and alcohol. In a randomized trial, high-sodium diets raised bloating risk 27% and high-fiber diets 41% (Peng et al., Am J Gastroenterol 2019)."};
}
/* ======== streaks: logging streak exists as streak(); goal + weigh-in streaks added ======== */
/* ============ 1-MONTH MILESTONE (research 2026-09-18) ============
   Suggests a weight goal one month out, anchored to the profile update date
   (S.goals.profile.updatedAt, stamped by commitGoalsInputs). The rate comes
   from HIS profile — not a fixed lean-bulk number: expected scale change from
   his actual daily surplus/deficit via 3,500 kcal/lb energy math (same as
   paintGainProj; Hall 2011 notes it overstates long-term change). Guardrails
   from research: gains above ~0.5%/wk are mostly fat, not muscle (Helms et al.
   2023, SMO); losses capped at 1.0%/wk to preserve muscle (Ruiz-Castellano et
   al., Nutrients 2021; Garthe et al., IJSNEM 2011). Cross-checks: McDonald
   beginner max ~2 lb muscle/month; Aragon beginner 1–1.5% BW/month.
   When the goal is reached or passed, the milestone rolls forward: the next
   month is predicted from the current weight at the same profile-derived rate. */
function suggestedMilestone(){
  const cur = curBodyWeight(); if(!(cur>0)) return null;
  const g = S.goals.weight;
  const ws = goodWeights().good;
  /* 2026.12.12: the goal's own start when one is set (wgCore's), so both read the goal's direction the same way */
  const startW = g>0 && S.goals.weightStart>0 ? S.goals.weightStart : ws.length ? startWeight().lb : ((S.goals.profile||{}).weightLb>0 ? S.goals.profile.weightLb : cur);
  let dir = 0, passed = false;
  if(g>0){
    if(g>=startW && cur>=g) passed = true;        /* gain goal reached/passed */
    else if(g<startW && cur<=g) passed = true;     /* loss goal reached/passed */
    else dir = Math.sign(g-cur);
    if(passed) dir = g>=startW ? 1 : -1;          /* keep rolling the same direction */
  } else {
    dir = Math.sign(goalTotal()-((S.goals.maintenance>0)?S.goals.maintenance:goalTotal()));
  }
  if(dir===0) return null;
  const maint = S.goals.maintenance>0 ? S.goals.maintenance : 0;
  const gap = goalTotal()-maint; /* kcal/day: surplus (+) or deficit (−) */
  const MODE_LABEL = {lean:"Lean Bulk", bulk:"Bulk", maintain:"Maintain", cut:"Cut", custom:"Custom"};
  let lbWk, basis;
  if(dir>0){
    if(gap>0){ lbWk = gap*7/3500; basis = "surplus"; }
    else { lbWk = cur*0.004; basis = "guideline"; } /* no surplus configured: lean-bulk default */
    lbWk = Math.min(lbWk, cur*0.015); /* sanity cap: 1.5%/wk */
  } else {
    if(gap<0){ lbWk = Math.abs(gap)*7/3500; basis = "deficit"; }
    else { lbWk = cur*0.007; basis = "guideline"; }
    lbWk = Math.min(lbWk, cur*0.01); /* evidence cap: 1.0%/wk */
  }
  const pctWk = lbWk/cur*100;
  const delta = dir*lbWk*(30/7);
  let target = Math.round((cur+delta)*2)/2;
  if(!passed && g>0){ target = dir>0 ? Math.min(target,g) : Math.max(target,g); }
  if(target===cur || (!passed && g>0 && Math.abs(target-g)<0.01)) return null;
  /* 2026.11.30-i: a month from TODAY (it's projected from today's weight); it used to count
     from the last profile edit, so the date could be in the past */
  const dt = new Date(todayStr()+"T12:00:00"); dt.setDate(dt.getDate()+30);
  return {target, dateStr: dt.toLocaleDateString(undefined,{month:"short",day:"numeric"}),
          lbWk, pctWk, dir, gap, basis, modeName: MODE_LABEL[S.goals.mode]||"Custom", passed};
}
let MS_EV = ""; /* milestone evidence text, shown in the ⓘ sheet */
function milestoneHtml(ms){
  const wu = wUnit(), d1 = v => wDisp(v).toFixed(1);
  const sgn = ms.dir>0 ? "+" : "−";
  let ev;
  if(ms.basis==="surplus"){
    const pct = S.goals.maintenance>0 ? Math.round(ms.gap/S.goals.maintenance*100) : 0;
    ev = `Based on your ${ms.modeName} (+${pct}% ≈ +${Math.round(ms.gap).toLocaleString()} kcal/day) — ≈${sgn}${d1(ms.lbWk)} ${wu}/week (${ms.pctWk.toFixed(2)}% of body weight) by energy math (3,500 kcal/lb — a first-week heuristic that overstates over time, Hall 2011). `+
      (ms.pctWk>0.5
        ? `That's faster than the 0.25–0.5%/week lean-gain guideline — the extra is mostly fat, not muscle (Helms et al., Sports Med Open 2023).`
        : `Inside the 0.25–0.5%/week lean-gain guideline (MASS / Helms consensus); beginners max out around 2 lb of muscle a month (McDonald; Aragon: 1–1.5% BW/month).`);
  } else if(ms.basis==="deficit"){
    ev = `Based on your ${Math.round(Math.abs(ms.gap)).toLocaleString()} kcal/day deficit — ≈${sgn}${d1(ms.lbWk)} ${wu}/week (${ms.pctWk.toFixed(2)}% of body weight). `+
      (ms.pctWk>=0.99 ? `Capped at 1.0%/week — faster losses cost muscle (Ruiz-Castellano et al., Nutrients 2021; Garthe et al., IJSNEM 2011).`
                      : `Inside the 0.5–1.0%/week range that best preserves muscle while cutting (Ruiz-Castellano et al., Nutrients 2021).`);
  } else if(ms.dir>0){
    ev = `No surplus configured — paced at +${d1(ms.lbWk)} ${wu}/week (~0.4% of bodyweight), the lean-bulk guideline from the evidence-based coaching consensus (MASS / Helms / Henselmans). Set your surplus in Goals › Calorie goal and this follows it.`;
  } else {
    ev = `No deficit configured — paced at −${d1(ms.lbWk)} ${wu}/week (~0.7% of bodyweight), the range that best preserves muscle while cutting (Ruiz-Castellano et al., Nutrients 2021).`;
  }
  MS_EV = ev+` Early weeks read high — that's glycogen and water, not tissue. Judge the 4-week trend, not week 1.`;
  /* with a goal you haven't reached, the milestone is a checkpoint on the way: it no longer offers
     to replace your goal (that used to swap a 170 lb goal for a 164 lb one) */
  const checkpoint = S.goals.weight>0 && !ms.passed;
  const title = checkpoint ? "Checkpoint in a month" : ms.passed ? "Goal reached: a next goal" : "Suggested goal for the next month";
  return `<div class="msugg"><div class="msrow"><div><b>${title}</b><span>${d1(ms.target)} ${wu} by ${ms.dateStr}${checkpoint ? ", on the way to "+d1(S.goals.weight)+" "+wu : ""}</span></div><div style="display:flex;gap:10px;align-items:center;flex:none"><button class="ginfo" id="msInfo" aria-label="How this milestone is estimated">i</button>${checkpoint ? "" : '<button class="chip" id="msUse">Use as goal</button>'}</div></div></div>`;
}
function paintWtGoal(){
  const val = document.getElementById("wtGoalVal"), box = document.getElementById("wtGoalProg");
  const g = S.goals.weight, wu = wUnit();
  const d1 = v => wDisp(v).toFixed(1); /* display magnitude in current units */
  val.textContent = g>0 ? d1(g)+" "+wu : "Set goal";
  const cur = curBodyWeight();
  const ms = suggestedMilestone(), msHtml = ms ? milestoneHtml(ms) : "";
  const wireMs = ()=>{
    const b = document.getElementById("msUse");
    if(b && ms) b.onclick = ()=>{ setWeightGoal(ms.target); renderProgress(); };
    const mi = document.getElementById("msInfo");
    if(mi) mi.onclick = ()=>openInfo("milestone");
  };
  if(!(g>0)){ box.innerHTML = `<div class="rangenote">Set a target weight — this tracks progress and estimates your pace from weigh-ins.</div>`+msHtml; wireMs(); return; }
  if(!(cur>0)){ box.innerHTML = `<div class="rangenote">Log your weight below to start tracking progress toward ${d1(g)} ${wu}.</div>`+msHtml; wireMs(); return; }
  /* 2026.11.30-i: one goal state for every surface (weightGoalState) */
  const st = weightGoalState(), pj = goalProjection();
  const done = st.reached ? (st.past>WG_AT ? "Goal reached · "+d1(st.past)+" "+wu+" past it" : "At goal")
    : d1(Math.abs(st.toGo))+" "+wu+" to "+(st.need>0 ? "gain" : "lose");
  let note;
  if(st.reached) note = "Goal reached. Set a new one to keep going.";
  else if(pj.ok) note = "At your pace from weigh-ins ("+fmtRate(pj.rateWk)+" "+wu+"/wk): about "+pj.rangeTxt.replace("≈","")+", around "+pj.etaDate+"."+(st.planNote ? " "+esc(st.planNote) : "")+" <button class=\"linkbtn\" id=\"paceWhy\">Why it jumps around</button>";
  else note = esc(pj.why)+(st.planNote && pj.why.indexOf(st.planNote)<0 ? " "+esc(st.planNote) : "");
  box.innerHTML = `<div style="display:flex;justify-content:space-between;font-size:13px"><b>${done}</b><span style="color:var(--muted)">${st.pct.toFixed(0)}%</span></div>`+
    `<div class="wgoalbar${st.reached ? " done" : ""}"><i style="width:${st.pct.toFixed(1)}%"></i></div>`+
    `<div class="rangenote" style="margin-top:6px">${note}</div>`+msHtml;
  wireMs();
  const pw = document.getElementById("paceWhy");
  if(pw) pw.onclick = ()=>openInfo("wtgoal");
}
/* ================= ANALYTICS ENGINE — BODY METRICS =================
   Research sources (2026 refresh): BMI WHO 2006 cutoffs (screening, not diagnosis —
   cannot separate muscle from fat); waist-to-height ratio NICE NG246 2022
   (<0.5 lower, 0.5-0.59 increased, 0.6+ high central-adiposity risk). */
let BMI_CTX = ""; /* full BMI explainer, shown in the ⓘ sheet */
/* 2026.12.01-h: the BMI card runs on core.js bodyStatsFrom() — exact units, the same 7-day
   average weight the calorie goal uses, WHO adult / NICE lower / CDC teen categories, and
   waist-to-height, body fat and FFMI where your profile has the inputs. */
function bodyStats(){ return bodyStatsFrom(S.goals.profile||{}, goalWeight()); }
/* 2026.12.02-s: the shared scale. Healthy is green; under- and overweight are yellow (medium);
   obesity is red, deepening with each class. */
const BMI_PILL = {under:["Underweight","#8a5d00","#fdf3d6"], healthy:["Healthy","#0e7a4a","#e5f6ec"], over:["Overweight","#8a5d00","#fdf3d6"],
  ob1:["Obesity","#c02c33","#fdeaea"], ob2:["Obesity","#c02c33","#fdeaea"], ob3:["Obesity","#c02c33","#fdeaea"], ob:["Obesity","#c02c33","#fdeaea"], sev:["Obesity","#c02c33","#fdeaea"]};
const BMI_ZONE_CLR = {under:"#f2b200", healthy:"#22b573", over:"#f2b200", ob:"#e8484d", ob2:"#d43a40", ob3:"#b8262d"};
function ordinal(n){ n = Math.round(n); const s = ["th","st","nd","rd"], v = n%100; return n+(s[(v-20)%10]||s[v]||s[0]); }
/* the scale under the number: zones and labels drawn where the boundaries really are */
function paintBmiScale(bs){
  const bar = document.getElementById("bmiBar"), lbls = document.getElementById("bmiLbls"), mark = document.getElementById("bmiMark");
  let stops, labels, pos;
  if(bs.mode==="teen" && bs.pct!=null){
    pos = Math.min(99.5, Math.max(0.5, bs.pct));
    stops = [[0,BMI_ZONE_CLR.under],[5,BMI_ZONE_CLR.healthy],[85,BMI_ZONE_CLR.over],[95,BMI_ZONE_CLR.ob],[100]];
    labels = [[5,"5th"],[85,"85th"],[95,"95th"]];
  } else {
    const lo = 15, hi = 40, at = v => (v-lo)/(hi-lo)*100;
    const c = bs.lower ? [18.5,23,27.5,32.5,37.5] : [18.5,25,30,35,40];
    pos = Math.min(100, Math.max(0, at(bs.bmiR)));
    stops = [[0,BMI_ZONE_CLR.under],[at(c[0]),BMI_ZONE_CLR.healthy],[at(c[1]),BMI_ZONE_CLR.over],[at(c[2]),BMI_ZONE_CLR.ob],[at(c[3]),BMI_ZONE_CLR.ob2],[Math.min(100,at(c[4])),BMI_ZONE_CLR.ob3],[100]];
    labels = c.filter(v=>v<hi).map(v=>[at(v), String(v)]);
  }
  /* each zone holds its colour through its middle and blends into the next at the edges */
  const g = []; for(let i=0;i<stops.length-1;i++){ if(!stops[i][1]) continue; const a = stops[i][0], w = stops[i+1][0]-a;
    g.push(stops[i][1]+" "+(a+w*.2).toFixed(2)+"%", stops[i][1]+" "+(a+w*.8).toFixed(2)+"%"); }
  bar.style.background = "linear-gradient(90deg,"+g.join(",")+")";
  lbls.innerHTML = labels.map(l=>'<span style="left:'+l[0].toFixed(2)+'%">'+l[1]+'</span>').join("");
  mark.style.display = ""; mark.style.left = pos.toFixed(1)+"%";
}
function paintWtAnalysis(){
  const p = S.goals.profile||{}, bs = bodyStats();
  const bv = document.getElementById("bmiVal"), pill = document.getElementById("bmiPill"), mark = document.getElementById("bmiMark"),
        note = document.getElementById("bmiNote"), verdict = document.getElementById("bmiVerdict"), comp = document.getElementById("bodyComp"),
        stats = document.getElementById("wtStats"), ctx = document.getElementById("wtContext"), wn = document.getElementById("whtrNote");
  if(wn){ wn.style.display = "none"; wn.textContent = ""; }
  if(!bs.ok){
    bv.textContent = "—"; pill.style.display = "none"; mark.style.display = "none"; verdict.textContent = ""; comp.innerHTML = "";
    document.getElementById("bmiLbls").innerHTML = ""; document.getElementById("bmiBar").style.background = "";
    note.innerHTML = (bs.needH && bs.needW)
      ? `Log your weight below and add your height in <button class="linkbtn bmi-go-prof">Profile › About you</button> for BMI, a healthy range, and rate stats.`
      : bs.needH
      ? `Add your height in <button class="linkbtn bmi-go-prof">Profile › About you</button> for BMI and your healthy weight range.`
      : `Log your weight below for BMI and rate stats.`;
    const go = note.querySelector(".bmi-go-prof");
    if(go) go.onclick = ()=>{ commitGoalsInputs(); save(); showView("body"); };
    stats.innerHTML = ""; ctx.textContent = ""; ctx.style.display = "none"; BMI_CTX = "";
    return;
  }
  const met = wIsMet(), wu = wUnit(), ht = fmtHeight(bs.hIn, met);
  bv.textContent = bs.bmiR.toFixed(1);
  const pc = bs.cat ? BMI_PILL[bs.cat] : null;
  if(pc){ pill.style.display = ""; pill.textContent = pc[0]; pill.style.color = tc(pc[1]); pill.style.background = tc(pc[2], "bg"); }
  else pill.style.display = "none";
  /* the verdict: the category in plain words, against the scale that applies to you */
  const sexWord = bs.sex==="m" ? "boy" : "girl";
  if(bs.mode==="teen"){
    verdict.textContent = bs.needSex ? "Add your sex on Profile › About you: under 20, BMI is judged against others your age and sex."
      : bs.label+" for a "+Math.floor(bs.months/12)+"-year-old "+sexWord+" · "+ordinal(bs.pct)+" percentile (CDC)";
  } else {
    const range = bs.cat==="under" ? "under 18.5" : bs.cat==="healthy" ? (bs.lower ? "18.5–22.9" : "18.5–24.9") : bs.cat==="over" ? (bs.lower ? "23–27.4" : "25–29.9")
      : bs.cat==="ob1" ? (bs.lower ? "27.5–32.4" : "30–34.9") : bs.cat==="ob2" ? (bs.lower ? "32.5–37.4" : "35–39.9") : (bs.lower ? "37.5+" : "40+");
    verdict.textContent = bs.label+" · BMI "+range+(bs.lower ? " on the lower NICE cut-offs" : "");
  }
  if(!(bs.mode==="teen" && bs.needSex)) paintBmiScale(bs); else { mark.style.display = "none"; document.getElementById("bmiLbls").innerHTML = ""; }
  /* what it's made of: the weight it used, your height, and your healthy range */
  const wTxt = wDisp(bs.wLb).toFixed(1)+" "+wu+(bs.wN>1 ? " (7-day average of "+bs.wN+" weigh-ins)" : bs.wN===1 ? " (latest weigh-in)" : " (your profile weight)");
  let nt = "Uses "+wTxt+" at "+ht+".";
  const lastW = sortedWeights().slice(-1)[0];
  if(lastW){ const ago = Math.round((new Date(todayStr()+"T12:00:00") - new Date(lastW.d+"T12:00:00"))/864e5);
    if(ago>=14) nt += " Your last weigh-in was "+new Date(lastW.d+"T12:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric"})+" ("+ago+" days ago), so weigh in for a current BMI."; }
  if(bs.rangeLb) nt += " Healthy range for your height"+(bs.mode==="teen" ? " and age right now" : "")+": "+Math.round(wDisp(bs.rangeLb[0]))+"–"+Math.round(wDisp(bs.rangeLb[1]))+" "+wu+".";
  const g = S.goals.weight;
  if(g>0 && bs.rangeLb && bs.mode!=="teen"){
    const inR = g>=bs.rangeLb[0]-0.5 && g<=bs.rangeLb[1]+0.5;
    nt += inR ? " Your "+wDisp(g)+" "+wu+" goal sits inside it." : " Your "+wDisp(g)+" "+wu+" goal is "+(g<bs.rangeLb[0] ? "below" : "above")+" it"+(g>bs.rangeLb[1] && bs.whtr!=null && bs.whtr<0.5 ? " — fine for muscle if your waist stays under half your height." : " — worth a second look.");
  }
  note.textContent = nt;
  /* body composition: what BMI can't see */
  const rows = [];
  if(bs.whtr!=null){
    const zl = {low:"under the 0.4–0.49 healthy band", healthy:"healthy (0.4–0.49)", increased:"increased risk (0.5–0.59)", high:"further increased risk (0.6+)"}[bs.whtrZone];
    rows.push(["Waist ÷ height", bs.whtr.toFixed(2), zl+" · NICE"]);
  }
  if(bs.bf>0){
    rows.push(["Body fat", (Math.round(bs.bf*10)/10)+"%", bs.bfSrc==="measured" ? "your measurement" : "estimated from height and waist (relative fat mass)"]);
    rows.push(["Lean mass", wDisp(bs.leanKg/KG_PER_LB).toFixed(1)+" "+wu, wDisp(bs.fatKg/KG_PER_LB).toFixed(1)+" "+wu+" fat"]);
    rows.push(["FFMI", bs.ffmiN.toFixed(1), "fat-free mass index, height-normalized"+(bs.sex==="m" ? " · natural lifters topped out near 25 (Kouri 1995)" : "")]);
  }
  comp.innerHTML = rows.length
    ? rows.map(r=>'<div class="bcrow"><span class="bcl">'+esc(r[0])+'</span><b>'+esc(r[1])+'</b><span class="bcs">'+esc(r[2])+'</span></div>').join("")
    : (bs.mode!=="teen" ? '<div class="bcnone">Add your waist in <button class="linkbtn bmi-go-prof">Profile › About you</button> to see waist-to-height and an estimated body fat. BMI can’t tell muscle from fat; your waist can.</div>' : "");
  const go2 = comp.querySelector(".bmi-go-prof");
  if(go2) go2.onclick = ()=>{ commitGoalsInputs(); save(); showView("body"); };
  /* weight rate stats (unchanged) */
  const tr = weightTrend(), f1 = v => sgnFix(wDisp(v));
  stats.innerHTML = tr ? [
      [tr.daily==null?"—":f1(tr.daily)+" "+wu,"Daily rate"],
      [f1(tr.change)+" "+wu,"Change · "+tr.allSpanD+"d"], /* all of your weigh-ins; the rate reads the last 4 weeks */
      [wDisp(tr.hi).toFixed(1)+" "+wu,"Highest"],
      [wDisp(tr.lo).toFixed(1)+" "+wu,"Lowest"]
    ].map(x=>`<div class="stat2"><b>${x[0]}</b><span>${x[1]}</span></div>`).join("")
    : `<div class="stat2"><b>—</b><span>Log 2+ weigh-ins for rate stats</span></div>`;
  /* the read: one short line on the card, the full explainer behind ⓘ */
  let c;
  const high = bs.mode!=="teen" && ["over","ob1","ob2","ob3"].indexOf(bs.cat)>=0;
  if(bs.mode==="teen") c = bs.needSex ? "" : "Under 20, BMI is compared with others your age and sex (CDC 2000 BMI-for-age charts): under the 5th percentile is underweight, 5th to under 85th healthy, 85th to under 95th overweight, 95th and up obesity. The healthy range moves up as you grow.";
  else if(bs.cat==="under") c = "Under 18.5 is underweight. A 5–20% calorie surplus with 1.6–2.2 g/kg protein is the research-backed way to gain.";
  else if(high && bs.whtr!=null && bs.whtr<0.5 && bs.whtrApplies) c = "BMI reads "+bs.label.toLowerCase()+", but your waist is under half your height (NICE's healthy band). That points to muscle, not belly fat, carrying the extra BMI.";
  else if(high && bs.whtr!=null && bs.whtrApplies) c = "BMI and your waist-to-height ratio both point to extra central fat. Waist is the better guide to health risk (NICE NG246).";
  else if(high && bs.whtr!=null) c = "At BMI 35 and up, BMI alone already marks high risk; NICE uses waist-to-height alongside BMI below 35.";
  else if(high) c = "BMI can't tell muscle from fat. Add your waist on Profile › About you: waist-to-height shows which one is carrying the extra BMI.";
  else c = "In the healthy range. BMI still can't separate muscle from fat, so lifters often read higher than their body fat suggests.";
  if(bs.mode==="older") c += " At 65+, a large meta-analysis (Winter 2014) found risk rose below BMI 23, and BMI 25–29.9 wasn't linked with higher mortality.";
  if(bs.lower && bs.mode!=="teen") c += " You're using NICE's lower cut-offs (overweight from 23, obesity from 27.5).";
  BMI_CTX = c;
  ctx.textContent = c; ctx.style.display = c ? "" : "none";
}
function paintCalCheck(){
  const out = document.getElementById("calCheckOut"), wrap = document.getElementById("calCheckApply"), btn = document.getElementById("calApplyBtn");
  wrap.style.display = "none";
  const vs = document.getElementById("calCheckVerdict");
  const setV = t => { if(vs) vs.textContent = t; };
  /* 2026.12.03: your last 4 weeks of weigh-ins that count. It used to read every weigh-in you
     ever logged, so two months in it graded the average of both months, not where you are now,
     and a one-off reading counted. */
  const T = p => new Date(p.d+"T12:00:00").getTime();
  const cut4 = T({d:todayStr()}) - 28*864e5;
  const ws = goodWeights().good.filter(p=>T(p)>=cut4);
  if(ws.length < 4){ out.textContent = "Log your weight for 2+ weeks (at least 4 weigh-ins in the last 4 weeks) and this compares your real rate of change against your target."; setV("Needs data"); return; }
  const spanD = Math.round((T(ws[ws.length-1])-T(ws[0]))/86400000);
  if(spanD < 14){ out.textContent = "Need weigh-ins spanning 2+ weeks ("+spanD+"d so far). Daily weight swings ±1–2%, so 2–3 weeks reveals the real trend."; setV("Needs data"); return; }
  /* Split the span into halves by date (not by count) so the two windows never overlap. */
  const mid = (T(ws[0])+T(ws[ws.length-1]))/2;
  const early = ws.filter(p=>T(p)<=mid), recent = ws.filter(p=>T(p)>mid);
  if(early.length<2 || recent.length<2){ out.textContent = "Log a couple more weigh-ins spread across the 2 weeks so both halves have data."; setV("Needs data"); return; }
  const avgW = a => a.reduce((x,p)=>x+p.w,0)/a.length;
  const avgT = a => a.reduce((x,p)=>x+T(p),0)/a.length;
  const wAvg = (avgW(early)+avgW(recent))/2;
  const rate = (avgW(recent)-avgW(early))/((avgT(recent)-avgT(early))/86400000)*7, pct = rate/wAvg*100;
  const bd = targetRateBand();
  const wu = wUnit();
  const f2 = v => sgnFix(v, 2);
  const f2w = v => sgnFix(wRaw(v), 2); /* weight rate in display units, unrounded (wDisp's 0.1 showed 0.43 as "0.40") */
  let msg = "Actual: "+f2w(rate)+" "+wu+"/wk ("+f2(pct)+"%/wk). Your plan: "+bd[0].toFixed(2)+" to "+bd[1].toFixed(2)+"%/wk. ";
  let suggest = 0;
  if(pct < bd[0]-0.05) suggest = 150;
  else if(pct > bd[1]+0.05) suggest = -150;
  /* 2026.12.06-o: "Pace check" in plain words. It used to say "On target", which read like the
     target weight and could sit right under an "Off course" badge. A cut's band is below zero, so
     under it is losing faster; a gain's is above zero, so under it is gaining slower. */
  const paceV = !suggest ? "On pace" : bd[1] <= 0 ? (suggest>0 ? "Faster than plan" : "Slower than plan")
    : bd[0] >= 0 ? (suggest>0 ? "Slower than plan" : "Faster than plan") : (suggest>0 ? "Losing weight" : "Gaining weight");
  const lastT = S.goals.lastAutoTune;
  const sinceT = lastT ? Math.round((new Date(todayStr()+"T12:00:00")-new Date(lastT+"T12:00:00"))/86400000) : 999;
  /* Don't chase a missed goal: weight lagging while complete days average under
     90% of the calorie goal means the food — not the target — is the problem. */
  const goal = goalTotal(), avgC = avgCompleteIntake();
  const underAte = suggest>0 && goal>0 && avgC!=null && avgC < 0.9*goal;
  /* 2026.12.04-c: the same rule the other way: moving too fast (or, on a cut, too slowly) while
     complete days average over 110% of the goal is the food, not the target */
  const overAte = suggest<0 && goal>0 && avgC!=null && avgC > 1.1*goal;
  /* 2026.12.03: with "Adjust from my data" on, the goal already follows this data every day, so
     there's nothing to apply by hand (a manual nudge on top would count the same gap twice) */
  const cbOn = S.goals.calib !== false && S.goals.maintenance>0;
  const ci = S.goals.calibInfo || {};
  if(cbOn && suggest && !underAte && !overAte){
    msg += paceV + ". " + (ci.state==="ok"
      ? "Your goal already adjusts from your log and weigh-ins ("+(ci.adj>=0?"+":"−")+Math.abs(ci.adj||0)+" kcal today). Give it 2–3 weeks."
      : ci.state==="low" || ci.state==="high"
        ? "Your log and your weight don't add up yet, so your goal stays on your stats. See Calorie Goal › How it's set."
        : "Your goal starts adjusting from your data once you have 2+ weeks of full days and weigh-ins.");
    out.textContent = msg;
    setV(paceV);
    return;
  }
  if(!suggest){
    msg += "On pace — hold steady and re-check in 2–3 weeks.";
  } else if(underAte){
    msg += paceV+" — but your complete days average "+Math.round(avgC).toLocaleString()+" kcal, under 90% of your "+Math.round(goal).toLocaleString()+" kcal goal. Hit the goal first; raising the target won't help until the food is actually eaten.";
  } else if(overAte){
    msg += paceV+" — but your complete days average "+Math.round(avgC).toLocaleString()+" kcal, over 110% of your "+Math.round(goal).toLocaleString()+" kcal goal. Stick to the goal first; lowering the target won't help while the days run over it.";
  } else if(sinceT < 21){
    msg += paceV+". Maintenance was tuned on "+lastT+" — give it 2–3 weeks before changing again.";
  } else {
    msg += paceV + (suggest>0 ? " — consider +100–150 kcal/day." : " — consider −100–150 kcal/day.");
    msg += " Give any change 2–3 weeks before judging it.";
  }
  out.textContent = msg;
  setV(paceV);
  if(suggest && sinceT >= 21 && !underAte && !overAte){
    wrap.style.display = "";
    btn.textContent = "Apply "+(suggest>0?"+":"−")+Math.abs(suggest)+" kcal/day";
    btn.onclick = ()=>{
      /* 2026.10.21-e (audit): this Apply could never stick — in rate/% modes the next
         commitGoals() re-derived the surplus and silently reverted it, and lastAutoTune
         was never written, so the 21-day cooldown above was dead. Now: switch to a
         custom surplus (same "custom" mode switch as before, plus surplusMode), clamp
         at 0, and stamp the tune date the cooldown reads.
         2026.12.04-c: on a cut the deficit grows or shrinks instead (down to the calorie floor);
         a gain or maintain plan still stops at 0. The cut keeps its mode label. */
      const cur = effSurplus(), cutting = cur < 0;
      const lo = cutting ? Math.min(0, Math.round(calFloor() - S.goals.maintenance)) : 0;
      const eff = Math.max(lo, Math.min(cutting ? 0 : Infinity, Math.round(cur + suggest)));
      const applied = eff - cur;
      S.goals.surplus = eff;
      S.goals.mode = cutting ? "cut" : "custom";
      S.goals.surplusMode = "custom";
      S.goals.lastAutoTune = todayStr();
      autoDeriveMacros();
      S.goals.autoNote = "Calibration "+todayStr()+": "+(cutting ? "deficit " : "surplus ")+(applied>=0?"+":"−")+Math.abs(applied)+" kcal based on your weight trend."+(applied!==suggest ? (cutting ? " (Held at your "+calFloor().toLocaleString()+" kcal floor, or at maintenance.)" : " (Floored at 0 — a surplus can't go negative.)") : "");
      save(); renderGoals(); renderProgress(); renderDiary(); paintCalCheck();
    };
  }
}
/* ================= ANALYTICS ENGINE — WEIGHT CHART =================
   Research sources (2026 graph-UX review: Happy Scale, Libra, MacroFactor, Withings):
   - raw weigh-ins as dots + the trend line over them; x-axis linear in time
     (gaps stay gaps, never compressed)
   - y-domain padded and always including the goal — never truncated to daily
     noise (Correll et al. 2019); goal as a dashed, labeled line, never styled
     like a data series
   - line segments + dots are color-coded by distance from the weight goal
     (Jay's request, 2026.09.22): green <=1 lb, yellow <=3 lb, red <=6 lb,
     dark red beyond; straight segments so dense weigh-ins can't loop the
     way the old Catmull-Rom smoothing did
   - inline SVG (<1k points/year is deep in SVG's comfort zone; crisp on retina) */
/* Research-backed weight analytics (2026.10.11-f):
   - EWMA trend (alpha=0.15, ~12-day effective window) beats simple moving averages:
     less lag, handles missing days by carrying forward, no fabricated points.
   - Outlier rejection: discard weigh-ins >6.6 lb from neighbor median (typos/unit errors).
   - Only complete days feed the TDEE math; partial days are "unknown", never zero. */
function ewmaTrend(ws, alpha){
  alpha = alpha || 0.15;
  if(!ws.length) return [];
  var pts = ws.slice().sort(function(a,b){ return a.d<b.d?-1:1; });
  /* neighbor-median outlier filter */
  var clean = pts.filter(function(p, i){
    var nb = [];
    if(i>0) nb.push(pts[i-1].w);
    if(i<pts.length-1) nb.push(pts[i+1].w);
    if(!nb.length) return true;
    nb.sort(function(a,b){ return a-b; });
    var med = nb[Math.floor(nb.length/2)];
    return Math.abs(p.w - med) <= 6.6;
  });
  if(!clean.length) return [];
  var out = [], trend = clean[0].w;
  var prevD = null;
  clean.forEach(function(p){
    /* carry trend forward across gaps (no fabricated weights) */
    trend = alpha*p.w + (1-alpha)*trend;
    out.push({d:p.d, w:trend, n:1, raw:p.w});
    prevD = p.d;
  });
  return out;
}
function trendMA(ws){
  /* 7-day trailing moving average ("trend weight"): each point averages the
     weigh-ins in its trailing 7 days. n = points in the window. */
  const T = p => new Date(p.d+"T12:00:00").getTime();
  return ws.map(p=>{
    const t = T(p), win = ws.filter(q=>{ const qt=T(q); return qt<=t && qt>t-7*86400000; });
    return {d:p.d, w:win.reduce((a,q)=>a+q.w,0)/win.length, n:win.length};
  });
}
/* 2026.12.06-b: the chart's trend line. An exponentially weighted average that knows about time
   (Hacker's Diet / MacroFactor style): each day closes 15% of the gap to that day's weigh-in, so a
   3-day gap moves it as far as 3 daily weigh-ins would, and the newest readings count most. It starts
   from the average of your first three weigh-ins so one odd first morning doesn't bend the start.
   The 7-day average (trendMA) still drives the rate and goal maths; this is what you look at. */
const W_TREND_A = 0.15;
function wTrendLine(ws){
  if(!ws || !ws.length) return [];
  const T = p => new Date(p.d+"T12:00:00").getTime()/864e5;
  const k = Math.min(3, ws.length);
  let tr = ws.slice(0, k).reduce((a, p) => a + p.w, 0)/k, prev = T(ws[0]) - 1;
  return ws.map(p => {
    const gap = Math.max(1, Math.round(T(p) - prev)); prev = T(p);
    tr += (1 - Math.pow(1 - W_TREND_A, gap))*(p.w - tr);
    return {d:p.d, w:tr, raw:p.w};
  });
}
let wRange = 90; /* chart range in days; 0 = all */
let wScrollEnd = false; /* when true, the All chart starts scrolled to the newest end */
function halvesRate(pts){
  /* Weekly rate via halves-by-date split (MacroFactor convention): the time window
     is cut in half and the mean of each half is compared, so the two windows never
     overlap. Points are {d:"YYYY-MM-DD", w:lb} — raw weigh-ins or trend-MA points. */
  if(pts.length<2) return null;
  const T = p => new Date(p.d+"T12:00:00").getTime();
  const mid = (T(pts[0])+T(pts[pts.length-1]))/2;
  const early = pts.filter(p=>T(p)<=mid), recent = pts.filter(p=>T(p)>mid);
  if(!early.length || !recent.length) return null;
  const avgW = a=>a.reduce((x,p)=>x+p.w,0)/a.length, avgT = a=>a.reduce((x,p)=>x+T(p),0)/a.length;
  const dDays = Math.max(1,(avgT(recent)-avgT(early))/86400000);
  return (avgW(recent)-avgW(early))/dDays*7;
}
function wRangeStats(pts){
  /* display stats for the visible chart range: rate via shared halvesRate, rest raw */
  if(pts.length<2) return {rateWk:null, change:0, hi:pts.length?pts[0].w:0, lo:pts.length?pts[0].w:0};
  const vals = pts.map(p=>p.w);
  return {rateWk: halvesRate(pts), change: pts[pts.length-1].w-pts[0].w, hi: Math.max(...vals), lo: Math.min(...vals)};
}
/* ============ AM/PM WEIGHT SETS (2026.10.18-e, Jay's ask) ============
   Night weights live in S.pmWeights, a SEPARATE series: they never enter
   S.weights, so the trend, the chart's trend line and the learned estimator
   stay morning-only by construction. A night weight's only jobs: pair with
   its morning (what the day added), pair with the NEXT morning (the
   overnight float), and flag a low night while the day can still be fixed. */
function pmSorted(){ return (S.pmWeights||[]).slice().sort((a,b)=>a.d<b.d?-1:1); }
function wtSetStats(){
  const am = {}; sortedWeights().forEach(p=>{ am[p.d]=p.w; });
  const pm = pmSorted();
  const deltas = [], floats = [];
  pm.forEach(p=>{
    if(am[p.d]!=null) deltas.push({d:p.d, v:p.w-am[p.d]});
    const nx = addDays(p.d,1);
    if(am[nx]!=null) floats.push({d:p.d, v:am[nx]-p.w});
  });
  const med = a => { if(!a.length) return null; const s=a.slice().sort((x,y)=>x-y), m=Math.floor(s.length/2); return s.length%2 ? s[m] : (s[m-1]+s[m])/2; };
  const last14 = a => a.slice(-14);
  return { pm, am, deltas, floats,
    medDelta: med(last14(deltas).map(x=>x.v)),
    medFloat: med(last14(floats).map(x=>x.v)),
    medPM: med(last14(pm).map(p=>p.w)) };
}
function paintWtSets(){
  const box = document.getElementById("wtSets"); if(!box) return;
  const wu = wUnit(), st = wtSetStats();
  const f1 = v => wDisp(v).toFixed(1);
  const sgn = v => sgnFix(wDisp(v));
  const dLbl = d => new Date(d+"T12:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric"});
  if(!st.pm.length){
    box.innerHTML = '<div class="rangenote">Log a <b>night</b> weight before bed (switch the log above to Night) and Fuel pairs it with your morning weigh-in: what the day added, what the night took off. Night weights never touch your trend or your daily number.</div>';
    return;
  }
  const last = st.pm[st.pm.length-1];
  let lines = "";
  if(st.am[last.d]!=null) lines += `<div class="rangenote">${dLbl(last.d)}: <b>${f1(st.am[last.d])} ${wu}</b> morning \u2192 <b>${f1(last.w)} ${wu}</b> night (${sgn(last.w-st.am[last.d])})</div>`;
  else lines += `<div class="rangenote">${dLbl(last.d)}: night <b>${f1(last.w)} ${wu}</b> (no morning weigh-in that day)</div>`;
  const fl = st.floats.filter(x=>x.d===last.d)[0];
  if(fl) lines += `<div class="rangenote">Overnight: ${sgn(fl.v)} \u2192 woke at <b>${f1(st.am[addDays(last.d,1)])} ${wu}</b></div>`;
  if(st.deltas.length>=3 || st.floats.length>=3){
    const parts = [];
    if(st.medDelta!=null) parts.push(sgn(st.medDelta)+" by night");
    if(st.medFloat!=null) parts.push(sgn(st.medFloat)+" overnight");
    lines += `<div class="rangenote">Your usual set (${Math.max(st.deltas.length, st.floats.length)} nights paired): ${parts.join(" \u00b7 ")}</div>`;
  }
  /* the low-night flag: tonight vs his own usual night; a prediction only
     once 3+ overnight floats are on file to calibrate it */
  if(last.d===todayStr() && st.pm.length>=5 && st.medPM!=null && last.w <= st.medPM-1.5){
    let msg = "Low night for you \u2014 your nights usually end around "+f1(st.medPM)+" "+wu+".";
    if(st.floats.length>=3 && st.medFloat!=null) msg += " With your usual overnight drop, tomorrow will likely read ~"+f1(last.w+st.medFloat)+" "+wu+".";
    msg += " A shake or some milk before bed can still move it.";
    lines += `<div class="rangenote" style="color:var(--ink); font-weight:600">${msg}</div>`;
  }
  box.innerHTML = lines;
}
/* Weight graph: tap anywhere to read the nearest morning weigh-in (date +
   weight), tap the same spot again to hide it. 2026.11.25-e */
/* 2026.12.10-d: like the Health charts, the weigh-in you tap is named in the readout line above the chart,
   and marked in it with a guide and a ring (it was a dark bubble drawn over the dots) */
/* two lines: the weigh-in, then how it sat against the trend and what the day before was like */
function wReadTxt(p, wu){
  const off = p.tw!=null ? wDisp(p.w) - wDisp(p.tw) : 0;
  const sub = [p.tw!=null ? (Math.abs(off) < 0.1 ? "on the trend ("+wDisp(p.tw).toFixed(1)+")" : Math.abs(off).toFixed(1)+" "+wu+" "+(off>0 ? "above" : "below")+" the trend ("+wDisp(p.tw).toFixed(1)+")") : "",
    p.fr>=0.85 ? "after a full day" : p.fr>=0 && p.fr<=0.6 ? "after a light day" : ""].filter(Boolean).join(" · ");
  return "<b>"+esc(new Date(p.d+"T12:00:00").toLocaleDateString(undefined,{weekday:"short", month:"short", day:"numeric"}) + " · " + wDisp(p.w).toFixed(1) + " " + wu)+"</b>"
    + "<small>"+esc(sub || "\u00a0")+"</small>";
}
function wChartTip(svg, e){
  const t = svg._tip; if(!t || !t.pts.length) return;
  const r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
  const vx = (e.clientX - r.left) * (vb.width / r.width);
  let best = t.pts[0]; t.pts.forEach(p => { if(Math.abs(p.x - vx) < Math.abs(best.x - vx)) best = p; });
  const old = svg.querySelector("#wTip"); if(old) old.remove();
  svg._tipD = best.d;
  svg.insertAdjacentHTML("beforeend",
    `<g id="wTip" pointer-events="none"><rect class="hl-sel" x="${(best.x-8).toFixed(1)}" y="${t.PT}" width="16" height="${t.H - t.PB - t.PT}" rx="5"/>`+
    `<circle cx="${best.x.toFixed(1)}" cy="${best.y.toFixed(1)}" r="5.5" fill="${tc("#fff", "bg")}" stroke="${THEME.ink}" stroke-width="2.5"/></g>`);
  const rd = document.getElementById("wRead"); if(rd) rd.innerHTML = wReadTxt(best, t.wu);
}
function paintWeightChart(w){
  const svg = document.getElementById("weightChart"), wu = wUnit();
  const tiles = document.getElementById("wStatTiles");
  const ws = w.slice().sort((a,b)=>a.d<b.d?-1:1);
  const T = p => new Date(p.d+"T12:00:00").getTime();
  const f1 = v => wDisp(v).toFixed(1);
  if(ws.length===0){
    svg.setAttribute("width", "100%"); svg.setAttribute("viewBox", "0 0 340 200");
    svg.innerHTML = `<text x="170" y="100" text-anchor="middle" fill="${tc("#9a9aa5")}" font-size="13">Log weight to see your trend</text>`;
    svg.setAttribute("aria-label","Weight chart: no weigh-ins yet");
    if(tiles) tiles.style.display = pmSorted().length ? "" : "none"; /* night weigh-ins still have stats */
    /* 2026.12.04-k: the legend and pace line go too (after Erase data they kept the old ones) */
    const lg0 = document.getElementById("wGoalLegend"), tp0 = document.getElementById("wTrendPace");
    if(lg0){ lg0.innerHTML = ""; lg0.style.display = "none"; }
    if(tp0){ tp0.innerHTML = ""; tp0.style.display = "none"; }
    const sp0 = document.getElementById("wSpan"), rd0 = document.getElementById("wRead");
    if(sp0) sp0.textContent = ""; if(rd0) rd0.textContent = "";
    return;
  }
  if(tiles) tiles.style.display = ""; /* 2026.12.04-k: it was hidden for good once the weigh-ins ran out */
  const pmAll = pmSorted();
  const tEnd = Math.max(T(ws[ws.length-1]), pmAll.length ? T(pmAll[pmAll.length-1]) : 0);
  /* All: from your first weigh-in, and never under two weeks (one weigh-in used to make a 3-day chart) */
  /* 2026.12.06-b: a range longer than your history starts near your first weigh-in instead of drawing
     empty months (5 weeks of weigh-ins used to fill only the right third of the 3M chart) */
  const tFirst = Math.min(T(ws[0])-2*86400000, tEnd-14*86400000);
  const tStart = wRange>0 ? Math.max(tEnd-wRange*86400000, tFirst) : tFirst;
  const pts = ws.filter(p=>T(p)>=tStart);
  const pmPts = pmAll.filter(p=>T(p)>=tStart && T(p)<=tEnd);
  /* flag: his set goal, else the auto milestone predicted from his data */
  let flag = null;
  if(S.goals.weight>0) flag = {v:S.goals.weight, auto:false};
  else { const ms = suggestedMilestone(); if(ms) flag = {v:ms.target, auto:true}; }
  /* 2026.12.06-b: the trend line runs over your whole history (so it doesn't restart at the range's
     left edge), and a projection carries it forward toward the goal: your measured pace with a cone
     for how much that pace has wobbled, or the calorie plan's pace (no cone) while the trend builds. */
  const tlAll = wTrendLine(goodWeights().good), tlMap = {};
  tlAll.forEach(q => { tlMap[q.d] = q.w; });
  const tl = tlAll.filter(q => T(q) >= tStart);
  const gsC = weightGoalState(), pjC = goalProjection();
  let proj = null;
  if(tl.length && gsC.set && !gsC.reached){
    const last = tl[tl.length-1], rc = pjC.ok ? rateConfidence() : null;
    const rate = pjC.ok ? pjC.rateWk : gsC.planWeeks ? gsC.plan.rateWk : 0;
    if(rate && Math.sign(rate) === Math.sign(gsC.g - last.w)){
      const toGoal = Math.abs(gsC.g - last.w)/Math.abs(rate)*7;
      const maxD = Math.max(5, Math.min(60, Math.round((tEnd-tStart)/864e5*0.3)));
      const days = Math.max(1, Math.min(toGoal, maxD));
      const m = rc ? Math.min(rc.margin, Math.abs(rate)) : 0;
      proj = {t0:T(last), w0:last.w, rate, days, plan:!pjC.ok, hits: toGoal <= maxD,
        w1: last.w + rate*days/7, lo: last.w + (rate-m)*days/7, hi: last.w + (rate+m)*days/7, eta: pjC.ok ? pjC.etaDate : gsC.planEta};
    }
  }
  const tMax = proj ? Math.max(tEnd, proj.t0 + proj.days*864e5) : tEnd;
  const vals = pts.map(p=>p.w).concat(pmPts.map(p=>p.w), tl.map(q=>q.w), proj ? [proj.w1, proj.lo, proj.hi] : []);
  let mn = Math.min(...vals), mx = Math.max(...vals);
  if(flag){ mn = Math.min(mn,flag.v); mx = Math.max(mx,flag.v); }
  if(mx-mn<0.5){ mn-=0.5; mx+=0.5; }
  const pad = (mx-mn)*0.18; mn-=pad; mx+=pad;
  /* 2026.12.04-k: the scale runs gridline to gridline, so the lowest and highest labels always
     bracket every dot (a lone 164.4 used to sit under a scale that started at 165) */
  const toD = lb => wIsMet() ? lb/2.20462 : lb, toLb = v => wIsMet() ? v*2.20462 : v;
  const yStep = [0.5,1,2,5,10,20,50,100].find(st => (toD(mx)-toD(mn))/st <= 4.5) || 100;
  const dmn = Math.floor(toD(mn)/yStep+1e-9)*yStep, dmx = Math.ceil(toD(mx)/yStep-1e-9)*yStep;
  mn = toLb(dmn); mx = toLb(dmx);
  const H=200, PL=38, PR=12, PT=16, PB=24; /* 2026.12.10-d: the scale on the left, as on the Health charts */
  /* All range: a wide time-linear canvas that scrolls horizontally (like Motion's
     savings graph) instead of squishing months into 340px */
  const allMode = wRange===0;
  /* 2026.11.25-e: draw at the real on-screen width so dots and text are never squashed */
  const cw = (document.getElementById("wChartScroll")||{}).clientWidth || 0, baseW = cw>=200 ? cw : 340;
  const W = allMode ? Math.max(baseW, Math.round((tMax-tStart)/86400000*4)+PL+PR) : baseW; /* scrolls only when it needs to */
  const X = t => PL + (t-tStart)/Math.max(1,(tMax-tStart))*(W-PL-PR);
  const Y = v => PT + (1-(v-mn)/Math.max(0.001,(mx-mn)))*(H-PT-PB);
  const dFmtS = t => new Date(t).toLocaleDateString(undefined,{month:"short",day:"numeric"});
  /* the range in words carries the year when it spans one ("Dec 4, 2025 to Dec 4, 2026", not "Dec 4 to Dec 4") */
  const yrs = new Date(tStart).getFullYear()!==new Date(tEnd).getFullYear();
  const dFmtR = t => new Date(t).toLocaleDateString(undefined, yrs ? {month:"short",day:"numeric",year:"numeric"} : {month:"short",day:"numeric"});
  let s = "";
  /* y gridlines + left-side labels (2026.12.10-d: Health style; they were on the right) */
  /* 2026.11.25-e: round axis values (160 / 165 / 170…) in your units, not 156.8 / 163.8 */
  for(let v = dmn; v <= dmx+1e-9; v += yStep){
    const y = Y(toLb(v));
    s += `<line class="hl-grid" x1="${PL}" y1="${y.toFixed(1)}" x2="${W-PR+6}" y2="${y.toFixed(1)}"/>`+
         `<text class="hl-ax" x="${PL-6}" y="${(y+3.5).toFixed(1)}" text-anchor="end">${yStep<1 ? v.toFixed(1) : String(Math.round(v))}</text>`;
  }
  /* x labels: month starts for long spans, day ticks for short ones.
     Crowded labels are thinned first, then a pixel-distance pass guarantees no two
     printed labels sit within 38px of each other (the later label wins). */
  const spanD = (tMax-tStart)/86400000, plotW = W-PL-PR;
  let xticks = [];
  if(spanD>62){ const d = new Date(tStart); d.setDate(1); d.setHours(12,0,0,0);
    if(d.getTime()<tStart) d.setMonth(d.getMonth()+1);
    while(d.getTime()<=tMax){ xticks.push({t:d.getTime(), l:d.toLocaleDateString(undefined,{month:"short"})}); d.setMonth(d.getMonth()+1); }
    const maxN = Math.max(2, Math.floor(plotW/46));
    if(xticks.length>maxN){ const keep = Math.ceil(xticks.length/maxN); xticks = xticks.filter((_,i)=>i%keep===0); }
  } else {
    const step = Math.max(1, Math.ceil(spanD/3));
    const d0 = new Date(tStart); d0.setHours(12,0,0,0);
    for(let t=d0.getTime(); t<=tMax; t+=step*86400000) xticks.push({t, l:dFmtS(t)});
    if(!xticks.length || xticks[xticks.length-1].t<tMax-12*3600000) xticks.push({t:tMax, l:dFmtS(tMax)});
  }
  const kept = [];
  xticks.forEach(x=>{
    const xa = Math.min(Math.max(X(x.t), PL+22), W-PR-22);
    const prev = kept[kept.length-1];
    if(prev && x.l===prev.l) return;                    /* never print the same label twice */
    if(prev && xa-prev.xa<38) kept[kept.length-1] = {l:x.l, xa};  /* too close: later wins */
    else kept.push({l:x.l, xa});
  });
  kept.forEach(k=>{ s += `<text class="hl-ax" x="${k.xa.toFixed(1)}" y="${H-6}" text-anchor="middle">${k.l}</text>`; });
  /* goal: one quiet dashed reference line — the trend is the headline. 2026.12.04-k: its label sits
     at the newest end, where the chart opens (on the scrolling All chart it was off-screen at the
     far left), on the side of the line away from your latest dot, on a halo so it reads over the line. */
  let goalLbl = "";
  if(flag){
    const gy = Y(flag.v), last = pts[pts.length-1], ly = last ? Y(last.w) : gy+99;
    const above = gy-PT >= 14 && !(ly < gy && gy-ly < 18);
    const ty = above ? gy-5 : Math.min(gy+13, H-PB-3);
    s += `<line class="w-goal" x1="${PL}" y1="${gy.toFixed(1)}" x2="${W-PR+6}" y2="${gy.toFixed(1)}" stroke-dasharray="6,5"/>`;
    goalLbl = `<text class="hl-ax w-goallbl" x="${(W-PR-2).toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="end">${flag.auto ? "Milestone" : "Goal"} ${f1(flag.v)} ${wu}</text>`;
  }
  /* 2026.12.10-e: drawn like the Health heart-rate chart. Each morning weigh-in is a dot, joined to the
     trend by a faint stem (how far that morning sat from it, like Health's daily low-to-high bar); the
     trend is one line; the goal and the pace toward it are dashed. Gone: the shaded area, the cone, the
     today divider, the green/red stems and the fed/light dot styles, which made it hard to read. What they
     said is in the readout when you tap a weigh-in (above or below trend, after a light or full day). */
  const ink = THEME.ink;
  let stemsDrawn = false;
  pts.forEach(p => {
    const tv = tlMap[p.d]; if(tv == null || Math.abs(p.w - tv) < 0.05) return;
    const x = X(T(p)).toFixed(1);
    s += `<line class="wstem" x1="${x}" y1="${Y(tv).toFixed(1)}" x2="${x}" y2="${Y(p.w).toFixed(1)}" stroke="${ink}"/>`;
    stemsDrawn = true;
  });
  /* night weights (2026.10.18-e): faint slate dots, no line — context only */
  let pmDrawn = false;
  pmPts.forEach(p=>{
    s += `<circle class="w-night" cx="${X(T(p)).toFixed(1)}" cy="${Y(p.w).toFixed(1)}" r="2.8" fill="#8383a8" opacity="0.55"/>`;
    pmDrawn = true;
  });
  /* the trend */
  const mxy = tl.map(q => [X(T(q)), Y(q.w)]);
  if(mxy.length>=2) s += `<path class="w-trend" d="M${mxy.map(q=>q[0].toFixed(1)+","+q[1].toFixed(1)).join("L")}" stroke="${ink}"/>`;
  /* the pace toward your goal, carried on from the trend's end */
  if(proj){
    const x1 = X(proj.t0 + proj.days*864e5), y1 = Y(proj.w1);
    s += `<line class="w-proj" x1="${X(proj.t0).toFixed(1)}" y1="${Y(proj.w0).toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="${ink}" stroke-dasharray="5,5"/>`;
  }
  /* the morning weigh-ins, on top */
  const r = pts.length > 60 ? 2.6 : 3.4;
  pts.forEach(p=>{ s += `<circle class="hl-dot w-dot" cx="${X(T(p)).toFixed(1)}" cy="${Y(p.w).toFixed(1)}" r="${r}" fill="${ink}"/>`; });
  /* where the trend is now */
  if(mxy.length){ const e = mxy[mxy.length-1]; s += `<circle class="hl-dot" cx="${e[0].toFixed(1)}" cy="${e[1].toFixed(1)}" r="4.6" fill="${ink}"/>`; }
  if(pts.length===1){
    const x = X(T(pts[0])), y = Y(pts[0].w);
    s += `<text class="hl-ax" x="${x.toFixed(1)}" y="${(flag && Y(flag.v) < y && y-Y(flag.v) < 26 ? y+18 : y-12).toFixed(1)}" text-anchor="${x > W-PR-40 ? "end" : "middle"}" style="fill:var(--ink); font-weight:800">${f1(pts[0].w)} ${wu}</text>`;
  }
  svg.innerHTML = s + goalLbl; /* the goal's label on top of everything */
  svg.setAttribute("role","img");
  /* All mode renders on the wide canvas; other ranges keep the fluid 340 layout */
  if(allMode){ svg.setAttribute("width", W); svg.setAttribute("viewBox", `0 0 ${W} ${H}`); }
  else { svg.setAttribute("width", "100%"); svg.setAttribute("viewBox", `0 0 ${W} ${H}`); }
  /* tap-to-read (2026.11.25-e): remember each morning weigh-in's position, and what the day before was like */
  const gt = goalTotal();
  svg._tip = {pts: pts.map(p => {
    const prev = gt>0 ? dayTotals(addDays(p.d,-1)) : null, fr = prev && prev.foodLogged ? prev.cal/gt : -1;
    return {x: X(T(p)), y: Y(p.w), d: p.d, w: p.w, tw: tlMap[p.d], fr};
  }), H, PT, PB, wu};
  svg._tipD = null;
  /* the range in words under the control, and the newest weigh-in in the readout until you tap another */
  const wsp = document.getElementById("wSpan"), wrd = document.getElementById("wRead");
  if(wsp) wsp.textContent = dFmtR(tStart)+" – "+dFmtR(tEnd)+" · "+pts.length+" weigh-in"+(pts.length===1 ? "" : "s");
  if(wrd){ const lp = svg._tip.pts[svg._tip.pts.length-1]; if(lp) wrd.innerHTML = wReadTxt(lp, wu); else wrd.textContent = "No weigh-ins in this range"; }
  if(!svg._wired){ svg._wired = true; svg.style.cursor = "pointer"; svg.addEventListener("click", e => wChartTip(svg, e)); }
  const wsc = document.getElementById("wChartScroll");
  if(wsc && allMode && wScrollEnd){ wsc.scrollLeft = wsc.scrollWidth; wScrollEnd = false; }
  /* the key, Health style: only what's drawn */
  const wlg = document.getElementById("wGoalLegend");
  if(wlg){
    const parts = [];
    if(pts.length) parts.push('<span><i class="wk-dot"></i>morning weigh-in</span>');
    if(mxy.length>=2) parts.push('<span><i class="wk-line"></i>trend</span>');
    if(pmDrawn) parts.push('<span><i class="wk-dot night"></i>night weight</span>');
    if(flag) parts.push('<span><i class="wk-dash goal"></i>'+(flag.auto ? "milestone" : "goal")+'</span>');
    if(proj) parts.push('<span><i class="wk-dash"></i>'+(proj.plan ? "plan's pace" : "your pace")+'</span>');
    if(parts.length){ wlg.innerHTML = parts.join(""); wlg.style.display = ""; } else wlg.style.display = "none";
  }
  svg.setAttribute("aria-label",`Weight chart: ${pts.length} weigh-in${pts.length===1 ? "" : "s"}, ${dFmtR(tStart)} to ${dFmtR(tEnd)}`+(flag?`, ${flag.auto?"auto milestone":"goal"} ${f1(flag.v)} ${wu}`:""));
  /* under the chart: the range's numbers in Health-style tiles (the one "Pace:" line used to sit here) */
  const wtp = document.getElementById("wTrendPace"); if(wtp){ wtp.innerHTML = ""; wtp.style.display = "none"; }
  const wts = document.getElementById("wTrendStats");
  if(wts){
    if(!pts.length){ wts.innerHTML = ""; }
    else {
      let lo = pts[0], hi = pts[0]; pts.forEach(p=>{ if(p.w<lo.w) lo = p; if(p.w>hi.w) hi = p; });
      const st = wRangeStats(pts), sgn = v => sgnFix(wDisp(v)), dS = d => new Date(d+"T12:00:00").toLocaleDateString(undefined,{month:"short", day:"numeric"});
      const ch = tl.length>=2 ? tl[tl.length-1].w - tl[0].w : null;
      const tile = (l, v, sub, cls) => `<div class="hl-stat"><span>${l}</span><b${cls ? ` class="${cls}"` : ""}>${v}</b><small>${esc(sub)}</small></div>`;
      const tone = v => v==null || Math.abs(v)<0.05 || !gsC.set ? "" : Math.sign(v)===gsC.dir ? "w-good" : "w-bad";
      wts.innerHTML = tile("Lowest", f1(lo.w)+` <em>${wu}</em>`, dS(lo.d))
        + tile("Highest", f1(hi.w)+` <em>${wu}</em>`, dS(hi.d))
        + tile("Trend change", ch==null ? "–" : sgn(ch)+` <em>${wu}</em>`, "since "+dS(tl[0] ? tl[0].d : pts[0].d), tone(ch))
        + tile("Pace", st.rateWk==null ? "–" : sgn(st.rateWk)+` <em>${wu}/wk</em>`, proj && proj.eta ? "goal ≈ "+proj.eta : "in this range", tone(st.rateWk));
    }
  }
}
function paintWtStats(){
  /* Stats view: all-time records and averages — occasional-use numbers,
     kept out of the daily glance */
  const box = document.getElementById("wStatTiles");
  if(!box) return;
  const ws = goodWeights().good, wu = wUnit(); /* 2026.12.03: a one-off reading is never the highest or lowest */
  const f1 = v => wDisp(v).toFixed(1);
  const sgn = v => sgnFix(wDisp(v));
  /* 2026.12.04-k: night weigh-ins get their own group (Stats used to leave them out while History
     listed them). They stay out of the morning numbers: the trend is morning-only by design. */
  const st = wtSetStats(), pm = st.pm;
  if(ws.length===0 && !pm.length){ box.innerHTML = ""; return; }
  const tile = (k, v) => `<div class="wstat"><span>${k}</span><b>${v}</b></div>`;
  let h = "";
  if(ws.length){
    const vals = ws.map(p=>p.w);
    const avg = vals.reduce((a,b)=>a+b,0)/vals.length;
    const tr = weightTrend();
    if(pm.length) h += `<div class="wstat-h">Morning</div>`;
    h += tile("Highest", f1(Math.max(...vals))+" "+wu)+
      tile("Lowest", f1(Math.min(...vals))+" "+wu)+
      tile("Average", f1(avg)+" "+wu)+
      tile("Weigh-ins", ws.length)+
      tile("Weekly rate", tr&&tr.rateWk!=null?sgn(tr.rateWk)+" "+wu+"/wk":"\u2014")+
      tile("Total change", tr?sgn(tr.change)+" "+wu:"\u2014");
  }
  if(pm.length){
    const pv = pm.map(p=>p.w);
    h += `<div class="wstat-h">Night</div>`+
      tile("Night weigh-ins", pm.length)+
      tile("Average", f1(pv.reduce((a,b)=>a+b,0)/pv.length)+" "+wu)+
      tile("Day adds", st.medDelta!=null ? sgn(st.medDelta)+" "+wu : "\u2014")+
      tile("Overnight", st.medFloat!=null ? sgn(st.medFloat)+" "+wu : "\u2014")+
      `<div class="wstat-note">Day adds: night minus that morning. Overnight: the next morning minus the night. Both are your usual (median) over the last 14 pairs; a pair needs both weigh-ins.</div>`;
  }
  box.innerHTML = h;
}
/* Hero status line: one plain-language sentence about where the trend is headed.
   A projection (weeks to goal) is shown only when the trend is actually moving
   toward the goal — flat or away-from-goal trends just say so, plainly. */
function wtStatusText(){
  const ws = goodWeights().good, wu = wUnit();
  const f1 = v => wDisp(v).toFixed(1);
  const sgn = v => sgnFix(wDisp(v));
  if(!ws.length) return "Log your first weigh-in and this becomes your trend.";
  const ma = trendMA(ws);
  const tw = ma.length && ma[ma.length-1].n>=2 ? ma[ma.length-1].w : ws[ws.length-1].w;
  const tr = weightTrend();
  const rate = tr && tr.rateWk!=null ? tr.rateWk : null;
  const flat = rate==null || Math.abs(rate)<0.05;
  const g = S.goals.weight;
  if(g>0){
    /* 2026.11.30-i: the same goal state and week count every other surface uses */
    const gs = weightGoalState(), pj = goalProjection();
    if(gs.reached) return gs.past>WG_AT ? "Goal reached: "+f1(gs.past)+" "+wu+" past "+f1(g)+" "+wu+"." : "At your goal. Hold this line.";
    if(flat) return "Holding steady, "+f1(Math.abs(gs.toGo))+" "+wu+" to go.";
    if(pj.ok) return "Trending "+sgn(rate)+" "+wu+"/wk, about "+pj.rangeTxt.replace("≈","")+" from "+f1(g)+" "+wu+".";
    return "Trending "+sgn(rate)+" "+wu+"/wk"+(gs.status==="away" ? ", away from your goal." : ".");
  }
  if(flat) return "Holding steady.";
  return "Trending "+sgn(rate)+" "+wu+"/wk.";
}
/* Bar columns for the This week chart (2026.11.25-e). The bar lives in its
   own area so a dashed goal line can sit at the true goal height across all
   seven columns. Grey = not there, tinted = reached the target (90%+), red =
   over a limit (sodium), solid = today. */
function barColHTML(o){
  const g = o.goalPct>0 && o.goalPct<=100 ? `<i class="bgoal" style="bottom:${o.goalPct.toFixed(1)}%"></i>` : "";
  return `<div class="bkcal">${o.val}</div><div class="bwrap"><div class="bar" style="height:${Math.max(o.pct,2).toFixed(1)}%;${o.style||""}"></div>${g}</div>`+
    `<div class="bl">${o.wd}</div><div class="bdn">${o.dn}</div><div class="bdot"></div>`;
}
/* the line above the This week chart: the day you picked, its amount and how it went */
let wkSel = null;
function wkReadout(box, i){
  const el = $("wkRead"), b = box._wk; if(!el || !b) return;
  const r = b.rows[i]; if(!r){ el.textContent = "Tap a day for its total"; return; }
  const when = new Date(r.k+"T12:00:00").toLocaleDateString(undefined,{weekday:"short", month:"short", day:"numeric"});
  if(r.future){ el.textContent = when+" · still ahead"; return; }
  if(r.locked){ el.textContent = when+" · not counted (day locked)"; return; }
  if(!r.has){ el.textContent = when+" · nothing logged"; return; }
  /* 2026.12.10-e: measured against that day's own goal (a workout day's is higher), named in the line */
  const g = (b.gOf||[])[i], bd = (b.bOf||[])[i], f = v => b.rnd(v).toLocaleString();
  const st = !r.done ? "so far" : !(g>0) ? ""
    : bd ? (r.hit ? "on goal" : r.over ? "over "+f(bd.hi) : "short of "+f(bd.lo))
    : b.m.limit ? (r.over ? "over the "+f(g)+" limit" : "under the limit")
    : r.hit ? "on goal" : "short of "+f(g);
  const wo = bd && r.done && typeof dayDial==="function" && dayDial(r.k).xw>0 ? " · workout day" : "";
  el.textContent = when+" · "+f(r.v)+" "+b.u+(st ? " · "+st : "")+wo;
}
function barKeyHTML(goalTxt, hitTxt, isLimit, band){
  if(!goalTxt) return "";
  /* 2026.12.06-o: every bar colour is in the key: calories (a band) are on goal, over or short;
     other goals reached or short; a limit under or over. It used to name only one colour. */
  const sw = (c, t) => `<span><i class="bkey-sw ${c}"></i>${t}</span>`;
  return `<span><i class="bkey-line"></i>${goalTxt}</span>` + (isLimit ? sw("", "under") + sw("over", hitTxt)
    : band ? sw("hit", "on goal") + sw("over", "over") + sw("", "short") + sw("band", "on-goal range") : sw("hit", hitTxt) + sw("", "short"));
}
/* ============ THIS WEEK (2026.12.04) ============
   One card for the week, in place of "This week" (Calories / Macros / Summary tabs) and
   "Day by day" (Carbs / Water / Sodium tabs), which had two week navigators on two different
   windows (the calendar week and the last 7 days). Six squares show each metric's daily
   average and how many finished days reached the goal; tapping one picks the chart under
   them. Every metric uses the same calendar week (Mon–Sun, like the diary, the heatmap and
   Analysis) and the same ‹ › navigator, so the numbers can't disagree.
   Rules, unchanged from the two old panels: averages count finished days with data (food
   logged; water logged for water), locked days stay out, and the headline total includes
   today so far. Each day is judged against the goal it was logged under (dayGoal,
   dayMacGoals). A day is on goal at 90%+ of its target; sodium is a limit, so a day is on
   goal at or under 2,300 mg. */
const WK_LIMIT_SOD = 2300;
const wkWaterK = () => waterMet() ? ML_PER_FLOZ : 1;
const WK_METRICS = {
  cal: {lbl:"Calories", unit:()=>"kcal", get:t=>t.cal, has:t=>t.foodLogged, goal:ds=>dayGoal(ds), line:()=>goalTotal(), fmt:v=>Math.round(v).toLocaleString(), cut:true},
  p:   {lbl:"Protein", unit:()=>"g", get:t=>t.p, has:t=>t.foodLogged, goal:ds=>+dayMacGoals(ds).p||0, line:()=>+S.goals.protein||0, fmt:v=>String(Math.round(v))},
  c:   {lbl:"Carbs", unit:()=>"g", get:t=>t.c, has:t=>t.foodLogged, goal:ds=>+dayMacGoals(ds).c||0, line:()=>+S.goals.carbs||0, fmt:v=>String(Math.round(v))},
  f:   {lbl:"Fat", unit:()=>"g", get:t=>t.f, has:t=>t.foodLogged, goal:ds=>+dayMacGoals(ds).f||0, line:()=>+S.goals.fat||0, fmt:v=>String(Math.round(v))},
  wtr: {lbl:"Water", unit:()=>waterUnit(), get:t=>t.fluidOz*wkWaterK(), has:t=>t.fluidOz>0, goal:ds=>(waterTarget(ds)*8||0)*wkWaterK(), line:()=>(waterTarget(todayStr())*8||0)*wkWaterK(),
        fmt:v=>(waterMet() ? Math.round(v/10)*10 : Math.round(v)).toLocaleString()}, /* mL to the nearest 10, like the diary */
  sod: {lbl:"Sodium", unit:()=>"mg", get:t=>t.sodium, has:t=>t.foodLogged, goal:()=>WK_LIMIT_SOD, line:()=>WK_LIMIT_SOD, limit:true,
        fmt:v=>v>=1000 ? (v/1000).toFixed(1).replace(/\.0$/,"")+"k" : String(Math.round(v))}
};
const WK_ORDER = ["cal","p","c","f","wtr","sod"];
function weekMetricKey(){ return WK_METRICS[S.weekMetric] ? S.weekMetric : "cal"; }
/* days: weekDays(); tots: dayTotals for each of those days (read once per draw) */
function weekMetricStats(days, tots, key){
  const m = WK_METRICS[key];
  const rows = days.map((x, i)=>{
    const t = tots[i], v = m.get(t)||0, has = m.has(t) && !x.locked, g = has ? m.goal(x.k) : 0;
    /* 2026.12.06-j: calories are on goal inside the one shared band (goalBand in core.js: a cut 75–110%
       of its target, a gain from maintenance to 115%, maintain 90–110%) and red past its top, like a
       limit. Macros stay on goal at 90%+; sodium is a limit. */
    const band = !!m.cut && has && g>0 ? goalBand(x.k) : null;
    return {k:x.k, v, has, g, done:dayDone(x.k), locked:x.locked, future:x.future,
      hit: has && g>0 && (band ? v>=band.lo && v<=band.hi : m.limit ? v<=g : v>=g*0.9), over: has && (band ? v>band.hi : !!m.limit && v>g)};
  });
  const all = rows.filter(r=>r.has), fin = all.filter(r=>r.done);
  return {rows, all, fin,
    total: all.reduce((a,r)=>a+r.v, 0),
    avg: fin.length ? fin.reduce((a,r)=>a+r.v, 0)/fin.length : null,
    hits: fin.filter(r=>r.hit).length,
    goalSet: m.limit || m.line()>0 || fin.some(r=>r.g>0),
    todayOpen: all.some(r=>!r.done)};
}
function paintWeekTiles(days, tots, cur){
  const box = $("weekTiles"); if(!box) return;
  box.innerHTML = WK_ORDER.map(k=>{
    const m = WK_METRICS[k], s = weekMetricStats(days, tots, k), u = m.unit();
    let val = "–", sub = "no data", tone = "", aria = m.lbl+", no data";
    if(s.fin.length){
      val = m.fmt(s.avg);
      sub = s.goalSet ? s.hits+"/"+s.fin.length+(m.limit ? " under" : " on goal") : "avg a day";
      tone = s.goalSet ? uiTone(s.hits/s.fin.length*100) : "";
      aria = m.lbl+", "+val+" "+u+" a day"+(s.goalSet ? ", "+s.hits+" of "+s.fin.length+" days "+(m.limit ? "under the limit" : "on goal") : "");
    } else if(s.all.length){
      val = m.fmt(s.total); sub = "today so far"; aria = m.lbl+", "+val+" "+u+" today so far";
    }
    return `<button type="button" class="wotile${k===cur ? " on" : ""}" data-wkm="${k}" aria-pressed="${k===cur}" aria-label="${esc(aria)}"><span>${m.lbl}</span><b class="${tone}">${val}</b><small>${sub}</small></button>`;
  }).join("");
  box.querySelectorAll("[data-wkm]").forEach(b=>{ b.onclick = ()=>{ S.weekMetric = b.dataset.wkm; save(); paintWeek(); }; });
}
function paintWeekChart(days, tots, key){
  const m = WK_METRICS[key], s = weekMetricStats(days, tots, key), u = m.unit();
  const rnd = v => key==="wtr" && waterMet() ? Math.round(v/10)*10 : Math.round(v);
  $("anaTotal").textContent = rnd(s.total).toLocaleString();
  $("anaUnit").textContent = u;
  $("anaAvg").textContent = s.fin.length
    ? rnd(s.avg).toLocaleString()+"/day average · "+s.fin.length+" full day"+(s.fin.length===1 ? "" : "s")+(s.todayOpen ? " + today so far" : "")
    : s.all.length ? "today so far · the average starts once a day is over" : "no logged days yet";
  /* 2026.12.10-d: drawn like the Health charts: a fitted scale on the left with gridlines, rounded bars,
     calories' on-goal range as a shaded band, the goal as a dashed line, and a readout above that names the
     day you tap (the numbers used to crowd the tops of the bars). Each bar's tint uses its own day's goal. */
  /* 2026.12.10-e: each day's own goal and on-goal range, drawn over that day's column. One band from today's
     goal made a workout day look on goal while it was short of its own, higher goal */
  const line = m.line();
  const box = $("bars7");
  box.className = "bars7 wkc m-"+key;
  const rows = s.rows, n = rows.length, tdy = todayStr();
  const gOf = rows.map(r => r.locked ? 0 : (+m.goal(r.k)||0)), bOf = rows.map((r,i) => m.cut && gOf[i]>0 ? goalBand(r.k) : null);
  const W = 320, HT = 172, L = 36, R = 4, T = 10, B = 34, pw = W-L-R, ph = HT-T-B;
  const tk = hlTicks(0, Math.max(...rows.map(r=>r.v), ...gOf, ...bOf.map(b=>b ? b.hi : 0), 1), true), top = tk[tk.length-1];
  const Y = v => T + ph - Math.min(v, top)/top*ph, cw = pw/n, X = i => L + cw*(i+0.5), bw = Math.max(8, Math.min(24, cw-14));
  const tick = v => v>=10000 ? Math.round(v/1000)+"k" : hlFmt(v, v%1 ? 1 : 0);
  let svg = '<svg class="hl-chart wk-chart" viewBox="0 0 '+W+' '+HT+'" role="img" aria-label="'+esc(m.lbl)+' by day, '+esc(rnd(s.total).toLocaleString())+' '+esc(u)+' this week">';
  tk.forEach(v=>{ const y = Y(v).toFixed(1);
    svg += '<line class="hl-grid" x1="'+L+'" x2="'+(W-R)+'" y1="'+y+'" y2="'+y+'"/><text class="hl-ax" x="'+(L-5)+'" y="'+(+y+3.5)+'" text-anchor="end">'+tick(v)+'</text>'; });
  /* runs of days with the same range (or goal) draw as one piece, so a steady week reads as one band and line */
  const runs = (vals, same) => { const out = []; vals.forEach((v,i)=>{ const l = out[out.length-1]; if(v && l && same(l.v, v) && l.j===i-1) l.j = i; else if(v) out.push({v, i, j:i}); }); return out; };
  runs(bOf, (a,b) => Math.round(a.lo)===Math.round(b.lo) && Math.round(a.hi)===Math.round(b.hi)).forEach(r=>{
    const b0 = Y(r.v.hi), b1 = Y(r.v.lo); if(b1>b0) svg += '<rect class="wk-band" x="'+(L+cw*r.i).toFixed(2)+'" y="'+b0.toFixed(1)+'" width="'+(cw*(r.j-r.i+1)).toFixed(2)+'" height="'+(b1-b0).toFixed(1)+'"/>'; });
  if(!rows.some(r=>r.k===wkSel)) wkSel = rows.some(r=>r.k===tdy) ? tdy : ((rows.filter(r=>r.has).pop()||{}).k || null);
  const si = rows.findIndex(r=>r.k===wkSel);
  svg += '<rect class="hl-sel" x="'+(si>=0 ? (L+cw*si).toFixed(2) : -99)+'" y="'+T+'" width="'+cw.toFixed(2)+'" height="'+(ph+B-4)+'" rx="8"/>';
  const goalRuns = runs(gOf, (a,b) => Math.round(a)===Math.round(b));
  goalRuns.forEach(r=>{ const y = Y(r.v).toFixed(1); svg += '<line class="wk-goal" x1="'+(L+cw*r.i+2).toFixed(2)+'" x2="'+(L+cw*(r.j+1)-2).toFixed(2)+'" y1="'+y+'" y2="'+y+'"/>'; });
  rows.forEach((r,i)=>{
    const dt = new Date(r.k+"T12:00:00"), isT = r.k===tdy, x = X(i);
    const cls = "bcol"+(isWorkDayAuto(r.k) ? " work" : "")+(isT ? " today" : "")+(r.future ? " future" : "")
      +(r.hit && !m.limit ? " hit" : "")+(r.over ? " over" : "")+(r.locked ? " locked" : "")+(isT && !r.done ? " open" : "");
    svg += '<g class="'+cls+'">';
    if(r.v>0) svg += '<path class="wk-bar" d="'+hlBarPath(x-bw/2, Y(r.v), bw, Y(0), 4)+'"/>';
    else if(!r.future) svg += '<rect class="wk-nil" x="'+(x-bw/2).toFixed(2)+'" y="'+(Y(0)-3).toFixed(1)+'" width="'+bw.toFixed(2)+'" height="3" rx="1.5"/>';
    svg += '<text class="hl-ax wk-wd" x="'+x.toFixed(1)+'" y="'+(HT-19)+'" text-anchor="middle">'+esc(dt.toLocaleDateString(undefined,{weekday:"short"}))+'</text>'
      + '<text class="wk-dn" x="'+x.toFixed(1)+'" y="'+(HT-4)+'" text-anchor="middle">'+dt.getDate()+'</text>'
      + '<rect class="hl-hit" data-wk="'+i+'" x="'+(L+cw*i).toFixed(2)+'" y="0" width="'+cw.toFixed(2)+'" height="'+HT+'"/></g>';
  });
  box.innerHTML = svg + '</svg>';
  box._wk = {rows, m, u, rnd, L, cw, gOf, bOf};
  wkReadout(box, si);
  if(!box._wired){ box._wired = true;
    const pick = e => { const h = e.target.closest && e.target.closest(".hl-hit"); if(!h) return; const i = +h.getAttribute("data-wk"), b = box._wk; if(!b) return;
      wkSel = b.rows[i].k; const sel = box.querySelector(".hl-sel"); if(sel) sel.setAttribute("x", (b.L+b.cw*i).toFixed(2)); wkReadout(box, i); };
    box.addEventListener("click", pick);
    box.addEventListener("pointerover", e=>{ if(e.pointerType!=="touch") pick(e); });
  }
  const kEl = $("bars7Key");
  /* one goal in the key unless the days' goals really differ (stamped goals can sit a few kcal apart) */
  const gs = gOf.filter(g=>g>0), gNow = gOf[rows.findIndex(r=>r.k===tdy)] || gs[gs.length-1] || 0;
  const oneGoal = gs.length && Math.max(...gs) - Math.min(...gs) <= Math.max(1, gNow*0.02);
  if(kEl) kEl.innerHTML = gs.length ? barKeyHTML(oneGoal ? (m.limit ? "Limit " : "Goal ")+rnd(gNow).toLocaleString()+" "+u : (m.limit ? "Each day's limit" : "Each day's goal"), m.limit ? "over the limit" : "reached the goal", !!m.limit, !!m.cut) : "";
  /* vs the week before: one quiet line */
  const note = $("dbNote");
  if(note){
    const pdays = weekDays(weekOffset+1), ps = weekMetricStats(pdays, pdays.map(x=>dayTotals(x.k)), key);
    note.textContent = s.fin.length && ps.fin.length
      ? m.lbl+" averaged "+rnd(s.avg).toLocaleString()+" "+u+"/day, "+(Math.abs(s.avg-ps.avg)<0.5 ? "same as " : (s.avg>ps.avg ? "up from " : "down from "))+rnd(ps.avg).toLocaleString()+" "+u+" the week before."
      : "";
  }
}
/* ============ WEEK GRADE (2026.12.04-i) ============
   One letter for the week, next to the dates. Each metric with a goal scores its finished days,
   half on how many days were on goal (the same rule and the same "3/4" the squares show) and
   half on how close the days came (a miss at 77% of the carb goal is 0.77), so a metric that's
   red every day can't hide behind near misses, and a near miss still beats a wide one. The
   metric scores are weighted (calories and protein matter most) into 0–100 and read on the
   common US school scale with plus and minus: A+ 97+, A 93, A- 90, B+ 87 … D- 60, F under 60. */
const WK_GRADE_W = {cal:30, p:25, wtr:15, c:10, f:10, sod:10};
const WK_GRADE_SCALE = [[97,"A+"],[93,"A"],[90,"A-"],[87,"B+"],[83,"B"],[80,"B-"],[77,"C+"],[73,"C"],[70,"C-"],[67,"D+"],[63,"D"],[60,"D-"]];
function gradeLetter(score){
  for(const [min, l] of WK_GRADE_SCALE) if(score>=min) return l;
  return "F";
}
function wkDayCredit(m, r){
  if(r.hit) return 1;
  const v = r.v, g = r.g; if(!(g>0)) return 0;
  const cl = x => Math.max(0, Math.min(1, x));
  if(m.limit) return v>0 ? cl(g/v) : 1;
  if(m.cut && dayDial(r.k).def>0) return v<g*0.75 ? cl(v/(g*0.75)) : cl(g*1.1/v);
  return cl(v/g);
}
function weekGrade(days, tots){
  const parts = [];
  WK_ORDER.forEach(k=>{
    const m = WK_METRICS[k], s = weekMetricStats(days, tots, k);
    const rows = s.fin.filter(r=>r.g>0);
    if(!s.goalSet || !rows.length) return;
    const hits = rows.filter(r=>r.hit).length, close = rows.reduce((a,r)=>a+wkDayCredit(m, r), 0)/rows.length;
    const pct = (hits/rows.length*0.5 + close*0.5)*100;
    parts.push({k, lbl:m.lbl, w:WK_GRADE_W[k]||0, pct, hits, n:rows.length});
  });
  const wsum = parts.reduce((a,p)=>a+p.w, 0);
  if(!wsum) return null;
  /* 2026.12.06-p: a grade needs 3 finished days. One under-target Monday made the whole week an F */
  if(Math.max.apply(null, parts.map(p=>p.n)) < 3) return null;
  const score = Math.round(parts.reduce((a,p)=>a+p.pct*p.w, 0)/wsum);
  return {score, letter:gradeLetter(score), parts};
}
let wkGradeLast = null;
function paintWeekGrade(days, tots){
  const el = $("wkGrade"); if(!el) return;
  const g = wkGradeLast = weekGrade(days, tots);
  el.hidden = !g;
  if(!g) return;
  el.textContent = g.letter;
  el.className = "wk-grade "+uiTone(g.score>=90 ? 100 : g.score>=80 ? 60 : 0);
  el.setAttribute("aria-label", "Week grade "+g.letter+", "+g.score+" of 100. Details");
}
function weekGradeInfo(){
  const g = wkGradeLast;
  /* one compact list (like the outlook's rows), not a fold per metric */
  const rows = g ? '<div class="wo-rows wg-rows">'+g.parts.map(p=>`<div class="wo-row"><span>${p.lbl}<small>${p.hits}/${p.n} day${p.n===1 ? "" : "s"} ${WK_METRICS[p.k].limit ? "under" : "on goal"} · counts ${p.w}%</small></span><b class="${uiTone(p.pct>=90 ? 100 : p.pct>=80 ? 60 : 0)}">${Math.round(p.pct)}</b></div>`).join("")+'</div>' : "";
  return {t:"Week grade", b:
    `<b>${g ? g.letter+" · "+g.score+" of 100" : "No grade yet"}.</b> The letter grades the week's finished days against your goals. Today joins once it's over.`
    + rows
    + `<div class="irow"><b>How it scores:</b> half is how many days were on goal (the same count as the squares), half is how close each day came, so a day at 77% of a goal scores 0.77 and a near miss beats a wide one. Calories count 30%, protein 25%, water 15%, carbs, fat and sodium 10% each. A metric without a goal or without logged days is left out and the rest share its weight.</div>`
    + `<div class="irow"><b>Scale:</b> A+ 97–100 · A 93–96 · A- 90–92 · B+ 87–89 · B 83–86 · B- 80–82 · C+ 77–79 · C 73–76 · C- 70–72 · D+ 67–69 · D 63–66 · D- 60–62 · F under 60.</div>`
    + `<div class="irow"><strong>Grade scale:</strong> the common US percent-to-letter scale with plus and minus steps (CollegeVine, Percentage to letter grade conversion; PrepScholar, How to convert your GPA, et al.). Schools set their own cutoffs; this is the most common one.</div>`};
}
function paintWeek(){
  if(!$("weekTiles")) return;
  const days = weekDays(weekOffset), tots = days.map(x=>dayTotals(x.k)), key = weekMetricKey();
  /* the section label says "This week"; the card names the dates, and "Last week" one step back */
  $("anaRange").textContent = weekOffset===1 ? "Last week · "+weekLabel(days) : weekLabel(days);
  $("pgWkPrev").disabled = weekOffset>=MAX_WEEKS_BACK;
  $("pgWkNext").disabled = weekOffset===0;
  paintWeekTiles(days, tots, key);
  paintWeekChart(days, tots, key);
  paintWeekGrade(days, tots);
  paintProgPager(days, tots);
}
/* ============ PROGRESS PANEL PAGES (2026.12.06-j) ============
   Energy and Macros read the same week, the same days and the same on-goal rule as This week under
   them (weekMetricStats, goalBand), so the panel and the squares can't disagree. */
const EG = {cx:120, cy:112, r:94, a0:140, sweep:260, dayR:74};
const MC_COL = {p:"#6ff2c6", c:"#ffffff", f:"#ffc08a"};
function egPt(r, deg){ const a = deg*Math.PI/180; return [EG.cx + r*Math.cos(a), EG.cy + r*Math.sin(a)]; }
function egArc(r, d0, d1){
  const p0 = egPt(r, d0), p1 = egPt(r, d1), big = (d1-d0) > 180 ? 1 : 0;
  return "M"+p0[0].toFixed(2)+" "+p0[1].toFixed(2)+"A"+r+" "+r+" 0 "+big+" 1 "+p1[0].toFixed(2)+" "+p1[1].toFixed(2);
}
const egMean = a => a.length ? a.reduce((x, v)=>x+v, 0)/a.length : 0;
function paintProgPager(days, tots){
  if(!$("egDial")) return;
  const rng = weekOffset===0 ? "This week" : weekOffset===1 ? "Last week" : weekLabel(days);
  $("egRange").textContent = rng; $("mcRange").textContent = rng;
  paintEnergyPage(days, tots);
  paintMacroPage(days, tots);
}
function paintEnergyPage(days, tots){
  const s = weekMetricStats(days, tots, "cal"), fin = s.fin, wu = wUnit();
  const bands = fin.map(r=>goalBand(r.k)).filter(Boolean);
  const goal = egMean(fin.map(r=>r.g)), lo = egMean(bands.map(b=>b.lo)), hi = egMean(bands.map(b=>b.hi));
  const burn = egMean(fin.map(r=>{ const dg = dayDial(r.k); return (dg.maint||0) + (dg.xw||0); }).filter(v=>v>0));
  const avg = s.avg;
  /* the dial: 0 at the lower left, round over the top; the end of the arc is 12% past the band */
  const max = Math.max(hi*1.12, avg||0, 1), deg = v => EG.a0 + EG.sweep*Math.max(0, Math.min(1, v/max));
  let h = '<path class="eg-trk" d="'+egArc(EG.r, EG.a0, EG.a0+EG.sweep)+'"/>';
  if(goal>0) h += '<path class="eg-band" d="'+egArc(EG.r, deg(lo), deg(hi))+'"/>';
  if(avg>0){
    const e = deg(avg), pe = egPt(EG.r, e), v = goal>0 && avg>=lo && avg<=hi; /* the week's average inside the week's average band */
    h += '<path class="eg-fill" d="'+egArc(EG.r, EG.a0, Math.max(EG.a0+0.5, e))+'"/>';
    h += '<circle class="eg-end" cx="'+pe[0].toFixed(2)+'" cy="'+pe[1].toFixed(2)+'" r="8" fill="'+(goal>0 ? (v ? CLR.good : avg<lo ? mixHex(CLR.bad, CLR.mid, .5) : CLR.mid) : "#fff")+'"/>';
  }
  const tick = (v, cls) => { const d = deg(v), a = egPt(EG.r-10, d), b = egPt(EG.r+10, d);
    return '<line class="eg-tick '+cls+'" x1="'+a[0].toFixed(2)+'" y1="'+a[1].toFixed(2)+'" x2="'+b[0].toFixed(2)+'" y2="'+b[1].toFixed(2)+'"/>'; };
  if(burn>0) h += tick(burn, "burn");
  if(goal>0) h += tick(goal, "goal");
  /* the label rides the top of the arc, like the Diary's MAINTENANCE · SURPLUS */
  h += '<path id="egTxtPath" fill="none" d="'+egArc(EG.r+17, EG.a0+20, EG.a0+EG.sweep-20)+'"/>';
  const lbl = goal>0 && avg>0 ? "AVERAGE "+Math.round(avg/goal*100)+"% OF GOAL" : goal>0 ? "GOAL "+Math.round(goal).toLocaleString()+" A DAY" : "SET YOUR GOAL";
  h += '<text class="eg-txt"><textPath href="#egTxtPath" startOffset="50%" text-anchor="middle">'+lbl+'</textPath></text>';
  /* the week's days: seven segments from the top, each filled by that day's eating against its goal,
     in the same colour as its ring on the Diary's week strip */
  const seg = 360/7, gap = 9;
  days.forEach((x, i)=>{
    const d0 = -90 + i*seg + gap/2, d1 = d0 + seg - gap, vd = dayVerdict(x.k);
    const arc = (a, b) => { const p0 = [EG.cx + EG.dayR*Math.cos(a*Math.PI/180), EG.cy + EG.dayR*Math.sin(a*Math.PI/180)], p1 = [EG.cx + EG.dayR*Math.cos(b*Math.PI/180), EG.cy + EG.dayR*Math.sin(b*Math.PI/180)];
      return "M"+p0[0].toFixed(2)+" "+p0[1].toFixed(2)+"A"+EG.dayR+" "+EG.dayR+" 0 0 1 "+p1[0].toFixed(2)+" "+p1[1].toFixed(2); };
    if(vd.fut || x.locked){ h += '<path class="eg-day fut" d="'+arc(d0, d1)+'"/>'; return; }
    h += '<path class="eg-day trk" d="'+arc(d0, d1)+'"/>';
    if(vd.eat>0 && vd.goal>0) h += '<path class="eg-day" stroke="'+vd.col+'" d="'+arc(d0, d0 + Math.max(2, (d1-d0)*vd.frac))+'"/>';
  });
  $("egDial").innerHTML = h;
  /* the middle: what you ate on an average finished day, and how many were on goal */
  $("egAvg").innerHTML = avg>0 ? Math.round(avg).toLocaleString() : "–";
  $("egSub").textContent = fin.length ? s.hits+" of "+fin.length+" day"+(fin.length===1 ? "" : "s")+" on goal" : (s.all.length ? "today joins once it's over" : "nothing logged yet");
  $("egDial").parentNode.setAttribute("aria-label", avg>0 ? "Eaten a day: "+Math.round(avg).toLocaleString()+" kcal, "+(goal>0 ? Math.round(avg/goal*100)+"% of your goal, " : "")+s.hits+" of "+fin.length+" days on goal" : "No finished days this week yet");
  $("egDial").parentNode.setAttribute("role", "img");
  /* the tiles: what your eating predicts, what the scale says, what you burn */
  const plan = typeof weightPlan==="function" ? weightPlan().rateWk : 0;
  const exp = avg>0 && burn>0 ? (avg-burn)*7/3500 : null;
  const tr = trendState(), scale = tr.rateWk;
  const tone = (a, b) => a==null || b==null ? "" : (Math.abs(a-b) <= 0.35 ? "good" : "warn");
  const rate = v => v==null ? "–" : fmtRate(v)+"<small> "+wu+"/wk</small>";
  $("egTiles").innerHTML =
    '<div class="wt-tile" data-t="'+(exp==null ? "" : (Math.sign(Math.round(exp*10))===Math.sign(Math.round(plan*10)) ? "good" : "warn"))+'"><em>Eating</em><b>'+rate(exp)+'</b><span>vs your burn</span></div>'+
    '<div class="wt-tile" data-t="'+(tr.conf==="solid" ? tone(scale, exp) : "")+'"><em>Scale</em><b>'+rate(scale)+'</b><span>'+(scale==null ? "log weigh-ins" : trendWeeksLbl(tr))+'</span></div>'+
    '<div class="wt-tile"><em>Burn</em><b>'+(burn>0 ? Math.round(burn).toLocaleString() : "–")+'</b><span>kcal a day</span></div>';
  /* one line: does your log explain the scale? (the same energy balance Autopilot learns from) */
  const note = $("egNote");
  if(exp==null){ note.textContent = ""; delete note.dataset.t; }
  else if(tr.conf!=="solid" || scale==null){ note.textContent = "Weigh in for 2+ weeks and this checks your eating against the scale."; delete note.dataset.t; }
  else {
    const diff = scale - exp, amt = wDisp(Math.abs(diff)).toFixed(1)+" "+wu+"/wk";
    if(Math.abs(diff) <= 0.35){ note.textContent = "Your log and your scale agree: what you eat explains how your weight moves."; note.dataset.t = "good"; }
    else if(diff > 0){ note.textContent = "Your weight runs about "+amt+" above what your log predicts: unlogged food, or water from salt and carbs."; note.dataset.t = "warn"; }
    else { note.textContent = "Your weight runs about "+amt+" below what your log predicts: you likely burn more than estimated, and your goal adjusts from this."; note.dataset.t = "warn"; }
  }
}
function paintMacroPage(days, tots){
  const R = {p:91, c:76, f:61}, keys = ["p","c","f"], names = {p:"Protein", c:"Carbs", f:"Fat"};
  let h = "", tiles = "";
  const st = {};
  keys.forEach(k=>{
    const s = weekMetricStats(days, tots, k), m = WK_METRICS[k];
    const g = s.fin.length ? egMean(s.fin.map(r=>r.g).filter(v=>v>0)) : m.line();
    const frac = s.avg>0 && g>0 ? Math.min(1, s.avg/g) : 0, C = 2*Math.PI*R[k];
    st[k] = {s, g};
    h += '<circle class="mc-trk" cx="100" cy="100" r="'+R[k]+'"/>';
    if(frac>0) h += '<circle class="mc-fill" cx="100" cy="100" r="'+R[k]+'" stroke="'+MC_COL[k]+'" stroke-dasharray="'+(frac*C).toFixed(2)+' '+C.toFixed(2)+'"/>';
    tiles += '<div class="wt-tile" style="--mc:'+MC_COL[k]+'"><em>'+names[k]+'</em><b>'+(s.avg>0 ? Math.round(s.avg)+"<small> g</small>" : "–")+'</b><span>'+
      (g>0 ? "of "+Math.round(g)+" g"+(s.fin.length ? " · "+s.hits+"/"+s.fin.length : "") : "no goal")+'</span></div>';
  });
  $("mcRings").innerHTML = h;
  $("mcRings").parentNode.setAttribute("role", "img");
  $("mcRings").parentNode.setAttribute("aria-label", keys.map(k=>names[k]+" "+(st[k].s.avg>0 ? Math.round(st[k].s.avg)+" g a day" : "no data")+(st[k].g>0 ? " of "+Math.round(st[k].g)+" g" : "")).join(", "));
  $("mcTiles").innerHTML = tiles;
  const p = st.p;
  $("mcP").innerHTML = p.s.avg>0 ? Math.round(p.s.avg)+"<small>g</small>" : "–";
  $("mcPSub").textContent = p.g>0 ? (p.s.avg>0 ? Math.round(p.s.avg/p.g*100)+"% of "+Math.round(p.g)+" g" : "goal "+Math.round(p.g)+" g") : "set your goal";
  const note = $("mcNote"), n = p.s.fin.length, short = n - p.s.hits;
  if(!n || !(p.g>0)){ note.textContent = ""; delete note.dataset.t; }
  else if(!short){ note.textContent = "Protein on goal every finished day this week: the macro that protects muscle."; note.dataset.t = "good"; }
  else { note.textContent = "Protein came up short on "+short+" of "+n+" day"+(n===1 ? "" : "s")+". It's the one that protects muscle; carbs and fat can flex."; note.dataset.t = "warn"; }
}
/* the slider: its thumb follows the pages as you swipe; a tap on a name slides there */
let pgrPage = 0;
function pgrSync(){
  const pg = $("progPager"), tabs = $("progTabs"); if(!pg || !tabs) return;
  const w = pg.clientWidth || 1, x = Math.max(0, Math.min(2, pg.scrollLeft/w)), i = Math.round(x);
  tabs.style.setProperty("--pgr-x", x.toFixed(4));
  if(w>1) pgrPage = i;
  tabs.querySelectorAll("[data-pg]").forEach((b, j)=>{ b.setAttribute("aria-selected", j===i ? "true" : "false"); b.tabIndex = j===i ? 0 : -1; });
}
function pgrGo(i, smooth){
  const pg = $("progPager"); if(!pg) return;
  i = Math.max(0, Math.min(2, i)); pgrPage = i;
  const reduce = typeof matchMedia==="function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if(pg.scrollTo) pg.scrollTo({left: i*pg.clientWidth, behavior: smooth && !reduce ? "smooth" : "auto"}); else pg.scrollLeft = i*pg.clientWidth;
  pgrSync();
}
(function(){
  const pg = $("progPager"), tabs = $("progTabs"); if(!pg || !tabs) return;
  pg.addEventListener("scroll", pgrSync, {passive:true});
  tabs.addEventListener("click", e=>{ const b = e.target.closest("[data-pg]"); if(b) pgrGo(+b.dataset.pg, true); });
  tabs.addEventListener("keydown", e=>{
    const d = e.key==="ArrowRight" ? 1 : e.key==="ArrowLeft" ? -1 : 0; if(!d) return;
    e.preventDefault(); pgrGo(pgrPage + d, true); const b = tabs.querySelector('[data-pg="'+pgrPage+'"]'); if(b) b.focus();
  });
  if(typeof ResizeObserver==="function") new ResizeObserver(()=>{ if(pg.clientWidth) pg.scrollLeft = pgrPage*pg.clientWidth; pgrSync(); }).observe(pg);
})();
function renderProgress(){
  renderPhotoStrip(); /* 2026.12.03: progress photos are a Progress panel now */
  if(typeof paintAutoZone==="function") paintAutoZone(); /* 2026.12.04-k: the Autopilot card lives on Progress, so Progress paints it too */
  if(typeof paintHeatmap==="function") paintHeatmap(); /* defined in a later script block — same guard as paintAutoZone in renderDiary */
  document.getElementById("stStreak").textContent = streak();
  /* the "/ 7d" ministats are the last 7 finished days, the same window the weekly review uses */
  const r7c = rollingAvg("cal", 7), r7p = rollingAvg("p", 7);
  document.getElementById("stAvgCal").textContent = r7c ? Math.round(r7c.avg).toLocaleString() : "–";
  document.getElementById("stAvgP").textContent = r7p ? Math.round(r7p.avg)+"g" : "–";
  paintWeek();
  const w = S.weights.slice().sort((a,b)=>a.d<b.d?-1:1);
  const dw = S.days[todayStr()];
  $("stWater").innerHTML = waterNum(dw ? fluidOz(todayStr()) : 0).toLocaleString()+' <small>'+waterUnit()+'</small>';
  const wu = wUnit();
  document.getElementById("weightInput").placeholder = "Weight ("+wu+")";
  const wd = document.getElementById("weightDate");
  /* 2026.12.05-e: the date box follows today unless you picked a date yourself today. It used to keep
     the date of the last weigh-in, so with the app left open overnight the next morning's weigh-in
     went to yesterday, and as yesterday's night weight (yesterday already had a morning one) */
  if(wd){ wd.max = todayStr(); if(!wd.value || wd.value>todayStr() || wd.dataset.pickedOn!==todayStr()) wd.value = todayStr(); }
  /* hero circle: just the current weight, unit, and latest weigh-in date */
  /* 2026.12.03: a newest reading held as a one-off (About you › Data match) isn't shown as your weight */
  const gwv = goodWeights(), lastW = gwv.good.length ? gwv.good[gwv.good.length-1] : (w.length ? w[w.length-1] : null);
  /* 2026.12.12: the circle and the Weight page show the one current weight (the 7-day average,
     curBodyWeight), the same number BMI, goals and the helper use. It used to be the latest
     weigh-in here and the chart's trend line on the Weight page. A held newest reading is never it. */
  const gwNow = goalWeight(), curW = gwNow.n ? gwNow.lb : (lastW ? lastW.w : 0);
  const wDate = d => new Date(d+"T12:00:00").toLocaleDateString(undefined,{month:"numeric",day:"numeric",year:"2-digit"});
  document.getElementById("wtCircleNum").textContent = lastW ? wDisp(curW).toFixed(1) : "—";
  document.getElementById("wtCircleUnit").textContent = wu;
  document.getElementById("wtCircleDate").textContent = lastW
    ? (gwNow.n>=2 ? "7-day avg · " : "") + wDate(lastW.d) + (gwv.held ? " · 1 held" : "")
    : "No weigh-ins yet";
  /* detail page hero: the same current weight + one plain-language status line */
  document.getElementById("wtTrendNum").textContent = lastW ? wDisp(curW).toFixed(1) : "—";
  const eb = document.getElementById("wtdEyebrow"); if(eb) eb.textContent = gwNow.n>=2 ? "7-DAY AVG" : "LATEST";
  document.getElementById("wtTrendUnit").textContent = wu;
  document.getElementById("wtStatus").textContent = wtStatusText();
  document.getElementById("wtDetailDate").textContent = lastW
    ? "Latest "+wDisp(lastW.w).toFixed(1)+" "+wu+" on "+wDate(lastW.d)+" · "+w.length+" weigh-ins"
    : "No weigh-ins yet";
  paintWeightChart(w);
  paintWtStats();
  paintWtSets();
  wtSlot = wtSlotDefault(document.getElementById("weightDate").value || todayStr()); paintWtSlotSeg();
  const wh = document.getElementById("weightHist");
  const pmMap = {}; pmSorted().forEach(p=>{ pmMap[p.d]=p.w; });
  const amMap = {}; w.forEach(p=>{ amMap[p.d]=p.w; });
  const allD = Array.from(new Set([...Object.keys(amMap), ...Object.keys(pmMap)])).sort().reverse();
  wh.innerHTML = allD.map(d=>{
    const lbl = new Date(d+"T12:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric"});
    let cells = "";
    /* 2026.12.08-b: one decimal like every other weight ("181 lb" sat above "180.6 lb"), and each × says which day it deletes */
    if(amMap[d]!=null) cells += `<span style="display:flex;align-items:center;gap:2px"><b>${wDisp(amMap[d]).toFixed(1)} ${wu}</b><button class="wdel" data-d="${d}" aria-label="Delete the ${lbl} weigh-in">×</button></span>`;
    if(pmMap[d]!=null) cells += `<span style="display:flex;align-items:center;gap:2px"><span style="color:var(--muted);font-size:12.5px">night</span><b>${wDisp(pmMap[d]).toFixed(1)} ${wu}</b><button class="wdel wpdel" data-d="${d}" aria-label="Delete the ${lbl} night weigh-in">×</button></span>`;
    return `<div class="wrow"><span>${lbl}</span><span style="display:flex;align-items:center;gap:12px">${cells}</span></div>`;
  }).join("") || '<div class="rangenote">No weigh-ins yet. Log one on Trend and it lists here.</div>';
  wh.querySelectorAll(".wdel:not(.wpdel)").forEach(b=> b.onclick = async ()=>{
    const dstr = new Date(b.dataset.d+"T12:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric"});
    if(!(await fuelAsk({title:"Delete the "+dstr+" weigh-in?", ok:"Delete", danger:true}))) return;
    deleteWeighIn(b.dataset.d); /* no weigh-ins left: the synced weight blanks so no ghost number is used (2026.09.24-x) */
    save(); renderProgress(); renderDiary(); /* the goal may have moved with it (2026.12.04-k) */
  });
  wh.querySelectorAll(".wpdel").forEach(b=> b.onclick = async ()=>{
    const dstr = new Date(b.dataset.d+"T12:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric"});
    if(!(await fuelAsk({title:"Delete the "+dstr+" night weigh-in?", ok:"Delete", danger:true}))) return;
    S.pmWeights = (S.pmWeights||[]).filter(p=>p.d!==b.dataset.d);
    save(); renderProgress();
  });
  paintWtGoal(); paintWtAnalysis();
  paintCalCheck();
  paintMuscle();
  paintTrendChip(); paintInsights(); paintWeeklyReview(); paintTrajectory();
}
/* display helpers: weigh-ins are stored in lb; the UI follows the profile units toggle */
const wIsMet = () => (S.goals.profile||{}).units==="met";
const wUnit = () => wIsMet() ? "kg" : "lb";
const wDisp = lb => wIsMet() ? Math.round(lb*KG_PER_LB*10)/10 : Math.round(lb*10)/10; /* exact: 1 lb = 0.45359237 kg */
const wRaw = lb => wIsMet() ? lb*KG_PER_LB : lb; /* 2026.12.08-b: unrounded, for the 2-decimal rates */
const wToLb = v => wIsMet() ? v/KG_PER_LB : v;
/* 2026.12.08-b: Enter on the (i) inside the row opens its info only (as the panel headers do) */
document.getElementById("wtGoalRow").addEventListener("keydown", e=>{ if(e.target!==e.currentTarget && e.target.closest("button")) return; if(e.key==="Enter"||e.key===" "){ e.preventDefault(); document.getElementById("wtGoalRow").click(); } });
document.getElementById("wtGoalInfo").onclick = (e)=>{ e.stopPropagation(); openInfo("wtgoal"); };
document.getElementById("waterInfo").onclick = ()=>typeof openDrinksInfo==="function" ? openDrinksInfo() : openInfo("waterinfo"); /* 2026.12.04-f: the Drinks sheet */
var _si=document.getElementById("streakInfo"); if(_si) _si.onclick = ()=>openInfo("streakinfo");
var _npi=document.getElementById("nicPhaseInfo"); if(_npi) _npi.onclick = ()=>openInfo("nicphase");
var _api=document.getElementById("alcPhaseInfo"); if(_api) _api.onclick = ()=>openInfo("alcphase");
var _nt=document.getElementById("nicTap"); if(_nt) _nt.onclick = ()=>openCal("nicotine");
var _at=document.getElementById("alcTap"); if(_at) _at.onclick = ()=>openCal("alcohol");
/* organ healing satellites: tap opens milestone sheet; stopPropagation keeps the big circle's calendar closed */
[["nicHeal","quitlung"],["alcHeal","quitliver"]].forEach(function(p){
  var el=document.getElementById(p[0]); if(!el) return;
  el.onclick=function(e){ e.stopPropagation(); openInfo(p[1]); };
  el.onkeydown=function(e){ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); e.stopPropagation(); openInfo(p[1]); } };
});
document.getElementById("nutrInfo").onclick = ()=>openInfo("nutrients");
document.getElementById("bmiInfo").onclick = ()=>openInfo("bmi");
document.getElementById("calCheckInfo").onclick = ()=>openInfo("calcheck");
/* AM/PM log slot (2026.10.18-e): defaults to Night when the picked date
   already has a morning weigh-in and no night one yet, else Morning. */
var wtSlot = "am";
function paintWtSlotSeg(){ document.querySelectorAll("#wtSlotSeg .segbtn").forEach(b=> b.classList.toggle("on", b.dataset.s===wtSlot)); }
function wtSlotDefault(k){
  /* 2026.12.06-p: a weight typed on About you isn't a morning weigh-in, and today before noon is
     still morning (a second reading replaces the first) */
  const hasAM = (S.weights||[]).some(p=>p.d===k && p.src!=="profile"), hasPM = (S.pmWeights||[]).some(p=>p.d===k);
  if(k===todayStr() && new Date().getHours()<12) return "am";
  return (hasAM && !hasPM) ? "pm" : "am";
}
document.querySelectorAll("#wtSlotSeg .segbtn").forEach(b=> b.onclick = ()=>{ wtSlot = b.dataset.s; paintWtSlotSeg(); });
document.getElementById("weightDate").addEventListener("change", ()=>{ document.getElementById("weightDate").dataset.pickedOn = todayStr(); wtSlot = wtSlotDefault(document.getElementById("weightDate").value || todayStr()); paintWtSlotSeg(); });
document.getElementById("weightAdd").onclick = ()=>{
  const raw = parseFloat(document.getElementById("weightInput").value);
  const lo = wIsMet()?23:50, hi = wIsMet()?275:600;
  if(!raw || raw<lo || raw>hi){ fuelTell(wIsMet() ? "Enter a valid weight in kg." : "Enter a valid weight."); return; }
  let k = document.getElementById("weightDate").value || todayStr();
  if(k>todayStr()){ fuelTell("That date is in the future — pick today or an earlier date."); return; }
  if(k<"2000-01-01") k = todayStr();
  const v = wIsMet() ? Math.round(wToLb(raw)*100)/100 : Math.round(raw*10)/10; /* kg input keeps 2 decimals of lb (2026.12.01-h) */
  if(wtSlot==="pm"){
    S.pmWeights = (S.pmWeights||[]).filter(p=>p.d!==k); S.pmWeights.push({d:k, w:v});
    S.pmWeights.sort((a,b)=>a.d<b.d?-1:1);
    /* night weights never call syncWeightFromLog: the estimator stays morning-only */
  } else {
    S.weights = S.weights.filter(p=>p.d!==k); S.weights.push({d:k, w:v});
    syncWeightFromLog(v, k);
  }
  document.getElementById("weightInput").value = "";
  document.getElementById("weightDate").value = todayStr(); delete document.getElementById("weightDate").dataset.pickedOn;
  /* 2026.12.04-k: a weigh-in can move the calorie goal, so the diary (ring, Autopilot) redraws with
     Progress; Autopilot kept the old target until you left and came back */
  save(); renderProgress(); renderDiary();
};
document.querySelectorAll("#wRange button").forEach(b=>{
  b.onclick = ()=>{ wRange = parseInt(b.dataset.r,10);
    if(wRange===0) wScrollEnd = true; /* All: open at the newest end, scroll back for history */
    document.querySelectorAll("#wRange button").forEach(x=>x.classList.toggle("on", x===b));
    renderProgress(); };
});
/* ============ PROGRESS INSIGHTS + TRAJECTORY (analytics engine views) ============
   Compound views over dayTotals/adherenceSeries/trendState/goalProjection:
   what the last 14 days mean, not just what they were. */
/* ============ WEEKLY REVIEW (2026.09.24-e) ============
   One honest card from his own last-7-days data: avg intake vs goal, protein
   hit rate, trend-weight change, and exactly one suggested change. Needs 3+
   logged days or it stays hidden instead of guessing. */
function weeklyReviewData(){
  /* 2026.12.01-g: the last 7 finished days, matching its "Last 7 days" label and the
     "Avg kcal / 7d" ministat (rollingAvg). It used to read the calendar week, so on a Tuesday it
     averaged Monday with half of today, and today was always the "worst day". Each day is judged
     against the goal it was logged under (dayGoal). Locked days stay out (2026.10.08-f). */
  const st0 = dayDone(todayStr()) ? 0 : 1, logged = [];
  for(let i=st0+6;i>=st0;i--){ const ds = addDays(todayStr(),-i); if(isLocked(ds)) continue; const t = dayTotals(ds); if(t.cal>0) logged.push({k:ds, cal:t.cal, p:t.p, g:dayGoal(ds), pg:dayMacGoals(ds).p, cut:dayDial(ds).def>0}); }
  if(logged.length < 3) return {ok:false};
  const pGoal = S.goals.protein||0;
  const goal = logged.reduce((a,x)=>a+x.g,0)/logged.length; /* the goal these days were judged against */
  const avgCal = logged.reduce((a,x)=>a+x.cal,0)/logged.length;
  const pHit = pGoal>0 ? logged.filter(x=>x.p>=(x.pg||pGoal)*0.9).length : 0;
  /* 2026.09.30-b: adherence (days at 90%+ of goal) + best/worst day by % of goal */
  /* 2026.12.04-c: a cut day is on goal inside its target (75–110% of it): over the target isn't
     adherence there, and far under costs muscle. Its best day is the closest one, over counting double. */
  const onGoal = x => calOnGoal(x.k, x.cal); /* 2026.12.06-j: the one shared rule (goalBand) */
  const adhHit = logged.filter(onGoal).length;
  const overN = logged.filter(x=>{ const b = goalBand(x.k); return b && x.cal > b.hi; }).length, underN = logged.length - adhHit - overN;
  const cutWk = logged.filter(x=>x.cut).length*2 > logged.length;
  const wday = k=>new Date(k+"T12:00:00").toLocaleDateString(undefined,{weekday:"short"});
  /* 2026.12.06-o: the best day is the on-goal day closest to the goal (it used to be the biggest day,
     so a red "over" bar on the chart could read as the best day); off-goal days rank below every on-goal one */
  const dayKey = x => { const r = x.cal/x.g; return (onGoal(x) ? 0 : -10) - Math.abs(r-1) - (x.cut ? Math.max(0, r-1) : 0); };
  let best=null, worst=null;
  if(goal>0 && logged.length){ const by=logged.filter(x=>x.g>0).sort((a,b)=>dayKey(a)-dayKey(b)); worst=by[0]; best=by[by.length-1]; }
  let wtChg = null;
  const ws = goodWeights().good; /* 2026.12.03: a one-off reading isn't a week's change */
  if(ws.length>=2){
    const ma = trendMA(ws), T = p=>new Date(p.d+"T12:00:00").getTime();
    const now = ma[ma.length-1];
    const ago = ma.filter(p=>T(p)<=T(now)-6*86400000).pop();
    if(ago) wtChg = now.w - ago.w;
  }
  /* 2026.09.30-b: pace to the weight goal at the current trend pace */
  let pace=null;
  try{ const gp=goalProjection(); if(gp.ok) pace={rateWk:gp.rateWk, etaDate:gp.etaDate, rangeTxt:gp.rangeTxt}; }catch(e){}
  /* exactly one suggestion, priority-ordered */
  let tip;
  const wu = wUnit();
  const st = trendState();
  /* 2026.12.02-l: one short line, the action first */
  const es = effSurplus();
  if(cutWk && goal>0 && avgCal > goal*1.1) /* 2026.12.04-c: the cut's own tips */
    tip = "About "+Math.round(avgCal-goal).toLocaleString()+" kcal a day over your target — trim a snack or a drink to keep the loss going.";
  else if(cutWk && goal>0 && avgCal < goal*0.75)
    tip = "About "+Math.round(goal-avgCal).toLocaleString()+" kcal a day under your target — that deep a deficit costs muscle. Eat closer to it.";
  else if(!cutWk && goal>0 && avgCal < goal*0.9)
    tip = "Add ~"+Math.round(goal-avgCal).toLocaleString()+" kcal a day — a shake or a snack closes the gap.";
  /* 2026.12.08-b: a week over the band had no tip of its own and fell through to "Solid week", under 0/7 days on goal */
  else if(!cutWk && goal>0 && avgCal > goal*(es>0 ? ON_GOAL.hi : ON_GOAL.evenHi))
    tip = "About "+Math.round(avgCal-goal).toLocaleString()+" kcal a day over your goal — "+(es>0 ? "past that the extra goes mostly to fat. Trim a snack or a drink." : "trim a snack or a drink to hold your weight.");
  else if(pGoal>0 && pHit/logged.length < 0.7)
    tip = "Protein hit "+pHit+" of "+logged.length+" days — aim for 30–40 g at each meal"+(cutWk ? "; on a cut it's what keeps your muscle." : ".");
  else if(st.conf==="solid" && Math.abs(st.rateWk)<0.15 && logged.length>0 && adhHit/logged.length>=0.7 && es>0 && !cutWk)
    tip = "Weight is flat at "+Math.round(adhHit/logged.length*100)+"% adherence — raise the goal (see Autopilot).";
  else if(st.conf==="solid" && st.rateWk>-0.15 && logged.length>0 && adhHit/logged.length>=0.7 && es<0 && cutWk) /* the week was eaten on the cut, not before it */
    tip = "Weight isn't dropping at "+Math.round(adhHit/logged.length*100)+"% adherence — lower the goal a little (see Autopilot).";
  else if(es>0 && wtChg!=null && wtChg < -0.2 && S.goals.weight > curBodyWeight())
    tip = "Down "+wDisp(Math.abs(wtChg)).toFixed(1)+" "+wu+" while bulking — eat to goal for 7 days, then re-check.";
  else if(es<0 && wtChg!=null && curBodyWeight()>0 && wtChg < -Math.max(1.5, curBodyWeight()*0.015))
    tip = "Down "+wDisp(Math.abs(wtChg)).toFixed(1)+" "+wu+" this week — faster than a cut should go. Early weeks are partly water; if it keeps up, eat a little more.";
  else if(es>=0 && wtChg!=null && wtChg > 1.5)
    tip = "Up "+wDisp(wtChg).toFixed(1)+" "+wu+" this week — a slightly smaller surplus keeps it lean.";
  else if(adhHit*2 < logged.length)
    tip = "Only "+adhHit+" of "+logged.length+" days landed on goal — "+(overN > underN ? "most went over. Plan the last meal around what's left." : "most came in under. A shake or a snack closes the gap.");
  else
    tip = "Solid week — keep it going.";
  return {ok:true, n:logged.length, avgCal:Math.round(avgCal), goal:Math.round(goal),
          pHit, pGoal:Math.round(pGoal), wtChg, tip, cut:cutWk,
          adh:logged.length?Math.round(adhHit/logged.length*100):0,
          best:best?{d:wday(best.k),pct:Math.round(best.cal/best.g*100)}:null,
          worst:worst?{d:wday(worst.k),pct:Math.round(worst.cal/worst.g*100)}:null,
          pace};
}
function paintWeeklyReview(){
  const r = weeklyReviewData(), card = document.getElementById("wkrevCard");
  if(!card) return;
  /* 2026.12.02-l: the ministats repeat the review (avg kcal, avg protein), so they show only
     while there's no review yet; the streak moves into the review's header line */
  /* 2026.12.04: the review is its own Progress section; its range sits on the section label */
  const ms = document.getElementById("wkMini"), rng = document.getElementById("wkrevRange");
  if(!r.ok){ card.style.display = "none"; if(ms) ms.style.display = ""; if(rng) rng.textContent = "needs 3 logged days"; return; }
  card.style.display = ""; if(ms) ms.style.display = "none";
  const wu = wUnit(), stk = streak();
  if(rng) rng.textContent = "Last 7 days · "+r.n+" logged"+(stk>1 ? " · "+stk+"-day streak" : "");
  const pct = r.goal>0 ? Math.round(r.avgCal/r.goal*100) : 0;
  /* 2026.12.02-p: the review as a grid of squares, like the Training sheet */
  const onDays = Math.round(r.adh*r.n/100), closeTo = p => Math.max(0, 100-Math.abs(100-p)*2.5);
  const box = document.getElementById("wkrevRows");
  box.classList.add("wosqs");
  box.innerHTML = [
    uiSq("Avg intake", r.avgCal.toLocaleString()+"<small> kcal</small>", null, pct+"% of your goal"), /* 2026.12.06-o: no bar: it drew a hidden "closeness" score */
    uiSq("Days on goal", onDays+"<small>/"+r.n+"</small>", r.n ? onDays/r.n*100 : 0, r.cut ? "inside your target" : "of "+r.n+" logged days"), /* 2026.12.06-j: the shared band (goalBand), the same count as the squares and Consistency */
    uiSq("Protein days", r.pGoal>0 ? r.pHit+"<small>/"+r.n+"</small>" : "—", r.pGoal>0 && r.n ? r.pHit/r.n*100 : null, r.pGoal>0 ? "hit "+r.pGoal+" g" : "set a protein goal"),
    /* 2026.12.06-o: the same 4-week trend as the weight panel, Energy and Close day (it showed a 7-day
       change labelled per week, so the same screen could read +1.0 here and +0.8 above it) */
    (function(){ const tr = trendState(), v = tr.conf==="solid" ? tr.rateWk : null;
      return uiSq("Weight trend", v==null ? "—" : fmtRate(v)+"<small> "+wu+"/wk</small>", null, v==null ? "needs 2+ weeks of weigh-ins" : trendWeeksLbl()); })(),
    r.best ? uiSq("Best day", r.best.d+"<small> "+r.best.pct+"%</small>", null, "worst "+r.worst.d+" "+r.worst.pct+"%") : "",
    r.pace ? uiSq("Goal "+wDisp(S.goals.weight).toFixed(0)+" "+wu, "≈"+esc(String(r.pace.etaDate)), null, "at this week's pace") : ""
  ].join("");
  document.getElementById("wkrevTip").textContent = r.tip;
}
function paintTrendChip(){
  const st = trendState(), el = $("trendChip"), wu = wUnit();
  let txt;
  if(st.conf==="sparse") txt = st.n<=1 ? "Log your weight and the trend line starts forming." : "Only "+st.n+" weigh-ins so far — the trend needs a few more dots.";
  else if(st.vsGoal==="at") txt = "At your goal — holding within a pound.";
  else if(st.dir==="flat") txt = "Trend is flat (±0.1 "+wu+"/wk) — holding steady.";
  else{
    const g = S.goals.weight>0 ? S.goals.weight : 0;
    const vs = st.vsGoal==="toward" ? " — toward your "+wDisp(g).toFixed(0)+" "+wu+" goal"
             : st.vsGoal==="away" ? " — away from your "+wDisp(g).toFixed(0)+" "+wu+" goal" : "";
    txt = "Trending "+(st.dir==="up"?"up":"down")+" "+fmtRate(st.rateWk)+" "+wu+"/wk"+vs+".";
  }
  el.textContent = txt;
}
function pearson(xs, ys){
  const n = xs.length;
  if(n<3) return null;
  const mx=xs.reduce((a,v)=>a+v,0)/n, my=ys.reduce((a,v)=>a+v,0)/n;
  let sxy=0, sxx=0, syy=0;
  for(let i=0;i<n;i++){ const dx=xs[i]-mx, dy=ys[i]-my; sxy+=dx*dy; sxx+=dx*dx; syy+=dy*dy; }
  if(sxx<=0||syy<=0) return null; /* no variance on one side: no correlation to compute */
  return sxy/Math.sqrt(sxx*syy);
}
function trendWeightByDay(){
  /* date -> latest trend-MA weight on or before that date (carry-forward) */
  const ws = goodWeights().good; if(ws.length<2) return {}; /* 2026.12.03: one-off readings stay out */
  const ma = trendMA(ws), map = {};
  let j=0, last=null;
  for(let i=45;i>=0;i--){
    const ds = addDays(todayStr(),-i);
    while(j<ma.length && ma[j].d<=ds){ last=ma[j].w; j++; }
    if(last!=null) map[ds]=last;
  }
  return map;
}
/* ======== CORRELATION INSIGHTS (2026.09.24-e) ========
   Day-N habits (alcohol, vape, water) vs day-N+1 outcomes (trend-weight delta,
   logged energy 1-5). Pearson r on paired days only; 14+ pairs required over the
   last 6 weeks; |r|<0.3 is reported as no clear link, never dressed up. Every
   row says correlation, not causation. Energy runs on the logged check-in only —
   never on the computed tired model. */
function correlationInsights(){
  const rows = [];
  const tw = trendWeightByDay();
  const N=42, MINP=14;
  const factors = [
    {label:"drink", get:ds=>{ const d=S.days[ds]||{}; return alcData(d).std>0?1:0; }},
    {label:"vape", get:ds=>{ const d=S.days[ds]||{}; return (d.vape&&d.vape!=="none")?1:0; }},
    {label:"hit your water target", get:ds=>{ const t=dayTotals(ds); return t.waterRatio==null?null:(t.waterRatio>=1?1:0); }},
  ];
  const outcomes = [
    {key:"wt", label:"next-day weight",
     get:ds=>{ const a=tw[ds], b=tw[addDays(ds,1)]; return (a==null||b==null)?null:Math.round((b-a)*100)/100; }},
    {key:"nrg", label:"next-day energy",
     get:ds=>{ const e=(S.days[addDays(ds,1)]||{}).energy; return (e>=1&&e<=5)?e:null; }},
  ];
  outcomes.forEach(o=>{
    let best=null;
    factors.forEach(f=>{
      const xs=[], ys=[];
      for(let i=N;i>=1;i--){
        const ds=addDays(todayStr(),-i);
        if(isLocked(ds) || isLocked(addDays(ds,1))) continue; /* 2026.10.09-h: locked days teach the model nothing */
        const x=f.get(ds), y=o.get(ds);
        if(x!=null&&y!=null){ xs.push(x); ys.push(y); }
      }
      if(xs.length>=MINP){
        const r=pearson(xs,ys);
        if(r!=null && (!best || Math.abs(r)>Math.abs(best.r))) best={flabel:f.label, r, n:xs.length};
      }
    });
    if(!best){
      rows.push({key:"corr-"+o.key, conf:"partial",
        title:"Not enough paired days for "+o.label+" yet",
        copy:"Correlations need "+MINP+"+ paired days over the last 6 weeks. "+(o.key==="nrg"?"Tap your energy (1-5) in the diary each day and this fills in.":"Keep logging weight and this fills in."),
        ev:"Sparse data is never presented as a finding — the gate is "+MINP+" paired days."});
      return;
    }
    const r=best.r, sig=Math.abs(r)>=0.3, dirWord=r>0?"higher":"lower";
    rows.push({key:"corr-"+o.key, conf:sig?"solid":"partial",
      title:(sig?"":"No clear link: ")+"days you "+best.flabel+" → "+o.label+" (r="+r.toFixed(2)+")",
      copy: sig
        ? "On days you "+best.flabel+", "+o.label+" tends to run "+dirWord+" ("+best.n+" paired days). Correlation, not causation — habits travel together."
        : best.n+" paired days and nothing stands out (|r| < 0.3). That's a finding too: no single lever is driving "+o.label+".",
      ev:"Pearson r="+r.toFixed(2)+" over "+best.n+" paired days (day-N habit vs day-N+1 outcome, last 6 weeks). Correlation only — it can't say what caused what."});
  });
  return rows;
}
function paintInsights(){
  const rows = [insightAdherenceVsTrend(), insightProteinVsTrend(), insightWaterVsTired(),
                insightTrainingWeek(), insightSodiumVsBloat()].concat(correlationInsights()).filter(Boolean);
  rows.sort((a,b)=> (a.conf==="solid"?0:1)-(b.conf==="solid"?0:1));
  const shown = rows.slice(0,4);
  const el = $("insRows"); el.innerHTML = "";
  /* 2026.12.02-l: the card shows each finding's headline; the explanation opens on tap */
  shown.forEach(r=>{
    const b = document.createElement("button");
    b.className = "insrow";
    b.innerHTML = "<b>"+esc(r.title)+"</b>"+(r.conf==="solid" ? "" : "<span class=\"insconf\">developing</span>")+"<span class=\"chev2\">›</span>";
    b.onclick = ()=>openInfo("insight:"+r.key);
    el.appendChild(b);
  });
  document.getElementById("insCard").style.display = shown.length ? "" : "none";
  const im = document.getElementById("insMeta"); /* 2026.12.04: the findings fold under the review */
  if(im){ const solid = shown.filter(r=>r.conf==="solid").length; im.textContent = solid ? solid+" clear" : shown.length+" developing"; }
}
function paintTrajectory(){
  const p = goalProjection(), gs = weightGoalState();
  const head = $("trajHead"), sub = $("trajSub"), pctEl = $("trajPct"), fill = $("trajBarFill"), wrap = $("trajBarWrap");
  const g = S.goals.weight, wu = wUnit(), cur = curBodyWeight();
  const ws = goodWeights().good, start = gs.set && gs.start>0 ? gs.start : (ws.length ? startWeight().lb : cur);
  const pct = gs.set ? (gs.pct||0) : 0;

  if(!p.ok){
    head.textContent = p.atGoal ? "Goal reached" : (gs.set && gs.planWeeks ? "Plan ≈"+gs.planEta : "Paused");
    sub.textContent = p.why;
    pctEl.textContent = ""; fill.style.width = "0%"; wrap.style.display = p.atGoal ? "" : "none";
  } else {
    const toGo = Math.abs(p.toGo);
    head.textContent = "≈"+p.etaDate;
    sub.textContent = wDisp(toGo).toFixed(1)+" "+wu+" "+(p.toGo>0?"to go":"to lose")+" · at "+fmtRate(p.rateWk)+" "+wu+"/wk from your weigh-ins · "+p.rangeTxt+". A projection of the scale, not of muscle."+(p.paceWarn ? " "+p.paceWarn : "");
    pctEl.textContent = pct.toFixed(0)+"%";
    fill.style.width = pct.toFixed(1)+"%"; wrap.style.display = "";
  }

  /* 2026.10.11: Milestone Roadmap update (2026.12.06-b: painted into the redesigned panel) */
  const rStartVal = $("roadStartVal"), rStartDate = $("roadStartDate");
  const rCurVal = $("roadCurVal"), rNetVal = $("roadNetVal");
  const rGoalVal = $("roadGoalVal"), rGoalEta = $("roadGoalEta");
  const rRateVal = $("roadRateVal"), rToGoVal = $("roadToGoVal");
  const rAdhVal = $("roadAdhVal"), rSummary = $("roadSummary");
  const rPill = $("roadPill");
  /* the badge names your actual calorie plan (a custom surplus used to read "Lean Bulk"); a cut shows its pace too */
  if(rPill) rPill.textContent = gs.plan && gs.plan.label ? gs.plan.label + (gs.plan.rateWk ? " · " + fmtRate(gs.plan.rateWk) + " " + wu + "/wk" : "") : "";

  /* 2026.12.04-k: no weight (a new phone, or right after Erase data) clears every number. These used to
     be painted only when there was a weight, so Erase left the old start, current and target on screen,
     in the old units. */
  if(rStartVal && !(cur > 0)){
    rStartVal.textContent = "—"; rStartDate.textContent = "Baseline";
    rCurVal.textContent = "—"; rNetVal.textContent = "—"; rNetVal.className = "nosign";
    rGoalVal.textContent = g > 0 ? wDisp(g).toFixed(1) + " " + wu : "—";
    rGoalEta.textContent = g > 0 ? "Target set" : "Target Date";
    if(rRateVal) rRateVal.textContent = "—";
    if(rToGoVal) rToGoVal.textContent = "—";
    if(rAdhVal) rAdhVal.textContent = "—";
    if(rSummary) rSummary.textContent = "Log a weigh-in to see your start, pace and target.";
  }
  if(rStartVal && cur > 0){
    /* 2026.11.30-i: the start is where you set the goal, dated the day you set it
       (it used to show that weight next to the date of your first-ever weigh-in) */
    const fd = d => new Date(d+"T12:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric"});
    rStartVal.textContent = wDisp(start).toFixed(1) + " " + wu;
    rStartDate.textContent = gs.set ? (gs.startD ? fd(gs.startD) : "Goal start") : (ws.length ? fd(ws[0].d) : "Baseline");
    rCurVal.textContent = wDisp(cur).toFixed(1) + " " + wu;
    const net = cur - start;
    rNetVal.innerHTML = sgnFix(wDisp(net)) + "<small> " + wu + "</small>";
    rGoalVal.textContent = g > 0 ? wDisp(g).toFixed(1) + " " + wu : "Set goal";
    /* 2026.12.10-c: with no target the card said so three times ("No target", "no target yet", "No goal") */
    rGoalEta.textContent = gs.reached ? "Reached ✓" : p.ok ? "≈" + p.etaDate : gs.planWeeks ? "Plan ≈" + gs.planEta : (g > 0 ? "Target set" : "");
    /* the rate is your trend whether or not a goal is set */
    if(rRateVal) rRateVal.innerHTML = gs.conf==="solid" && gs.rate!=null ? esc(fmtRate(gs.rate)) + "<small> " + wu + "/wk</small>" : "Building";
    if(rToGoVal) rToGoVal.textContent = !(g > 0) ? "–" : gs.reached ? "Done" : wDisp(Math.abs(g - cur)).toFixed(1) + " " + wu;
    /* 7-day adherence. 2026.12.08-b: the shared on-goal band over this week's finished days, the same
       count as This week (it took 90%+ with no top, counted today early and locked days, and read
       "2 / 7" beside "0/2 on goal") */
    const days = weekDays(0);
    const hits = days.filter(x => !x.locked && dayDone(x.k) && calOnGoal(x.k, x.cal)).length;
    if(rAdhVal) rAdhVal.textContent = hits + " / 7 days";
    if(rSummary){
      if(!(g > 0)) rSummary.textContent = "Tap your weight circle to set a target weight goal.";
      else if(gs.reached) rSummary.textContent = "You reached " + wDisp(g).toFixed(1) + " " + wu + (gs.past>WG_AT ? " and you're " + wDisp(gs.past).toFixed(1) + " " + wu + " past it" : "") + ". Tap your weight circle to set a new goal.";
      else if(p.ok) rSummary.textContent = "At your current pace of " + fmtRate(p.rateWk) + " " + wu + "/wk, you are on track to reach " + wDisp(g).toFixed(1) + " " + wu + " around " + p.etaDate + " (" + p.rangeTxt + ")." + (gs.planNote ? " " + gs.planNote : "");
      else rSummary.textContent = p.why;
    }
  }
  paintWtHero(gs, p, cur, start, g, pct);
}
/* ============ WEIGHT PANEL (2026.12.06-b) ============
   One status drives every colour on the panel, so the gauge, the chip, the track and the tiles
   always agree: reached (gold), on pace (mint), too fast / too slow / holding (amber),
   off course (coral), building (white: not enough weigh-ins to judge), none (no target). */
function wtHeroStatus(gs, p){
  if(!gs.set) return {k:"none", t:"No target"};
  if(!(gs.cur > 0)) return {k:"building", t:"Log a weigh-in"};
  if(gs.reached) return {k:"reached", t:"Goal reached"};
  if(gs.status==="building") return {k:"building", t:"Building pace"};
  if(gs.status==="flat") return {k:"warn", t:"Holding steady"};
  if(gs.status==="away") return {k:"bad", t:"Off course"};
  if(p && p.ok && p.paceWarn) return {k:"warn", t:/fast/i.test(p.paceWarn) ? "A bit fast" : "A bit slow"};
  return {k:"good", t:"On pace"};
}
/* where the calorie plan says you'd be today, from the goal's start (null when the plan doesn't head to the goal) */
function wtPlanToday(gs){
  if(!gs.set || gs.reached || !gs.startD || !gs.dir || !(gs.plan && gs.plan.rateWk) || Math.sign(gs.plan.rateWk)!==gs.dir) return null;
  const wks = Math.max(0, (new Date(todayStr()+"T12:00:00") - new Date(gs.startD+"T12:00:00"))/(7*864e5));
  const exp = gs.start + gs.plan.rateWk*wks;
  return gs.dir>0 ? Math.min(exp, gs.g) : Math.max(exp, gs.g);
}
function paintWtHero(gs, p, cur, start, g, pct){
  const hero = document.getElementById("wtHero"); if(!hero) return;
  const wu = wUnit(), st = wtHeroStatus(gs, p);
  hero.setAttribute("data-st", st.k);
  const chip = document.getElementById("roadStatus");
  if(chip) chip.lastElementChild.textContent = st.t;
  /* the gauge fills toward the target; a reached goal is full */
  const lvl = gs.set && cur > 0 ? Math.round(gs.reached ? 100 : Math.max(0, Math.min(100, pct))) : 0;
  const top = lvl >= 100 ? -14 : 100 - lvl;
  ["wtFill", "wtFill2"].forEach(id => { const el = document.getElementById(id); if(el){ el.style.top = top + "%"; el.setAttribute("data-lvl", lvl); } });
  const cp = document.getElementById("wtCirclePct");
  if(cp) cp.textContent = gs.set && cur > 0 ? lvl + "% there" : cur > 0 ? "Tap to set a target" : "";
  const tl = document.getElementById("roadToGoLbl");
  if(tl) tl.textContent = !gs.set ? "to target" : gs.reached ? "" : gs.toGo < 0 ? "to lose" : "to gain";
  /* this week's weigh-ins: one ring segment per day, Monday at the top */
  const days = weekDays(0), have = {};
  (S.weights||[]).forEach(w => { have[w.d] = 1; });
  const wk = document.getElementById("wtWeek");
  let n = 0;
  if(wk){
    const C = 2*Math.PI*47, seg = C/7, gap = 4.5;
    wk.innerHTML = days.map((d, i) => {
      const on = !!have[d.k]; if(on) n++;
      const cls = on ? "on" : d.k===todayStr() ? "today" : d.k > todayStr() ? "future" : "";
      return `<circle class="${cls}" cx="50" cy="50" r="47" stroke-dasharray="${(seg-gap).toFixed(2)} ${(C-seg+gap).toFixed(2)}" stroke-dashoffset="${(-(i*seg + gap/2)).toFixed(2)}"/>`;
    }).join("");
  } else days.forEach(d => { if(have[d.k]) n++; });
  const wi = document.getElementById("roadWiVal"); if(wi) wi.textContent = n + "/7";
  /* 2026.12.07-a: the Weight page's header gauge is the same gauge, at its own size */
  const dh = document.getElementById("wtdHero");
  if(dh){
    dh.setAttribute("data-st", st.k);
    const dc = document.getElementById("wtdChip"); if(dc) dc.lastElementChild.textContent = st.t;
    ["wtdFill", "wtdFill2"].forEach(id => { const el = document.getElementById(id); if(el){ el.style.top = top + "%"; el.setAttribute("data-lvl", lvl); } });
    const dw = document.getElementById("wtdWeek"); if(dw && wk) dw.innerHTML = wk.innerHTML;
    const dp = document.getElementById("wtdPct"); if(dp) dp.textContent = gs.set && cur > 0 ? lvl + "% there" : "";
  }
  /* 2026.12.06-p: judged against the days that have passed, not all 7: "2/7" on a Tuesday morning is
     every chance so far, and read red. Today only counts once you've weighed in. */
  const T = todayStr(), first = Object.keys(have).sort()[0] || T; /* days before your first weigh-in weren't chances */
  const chances = days.filter(d => d.k >= first && (d.k < T || (d.k===T && have[d.k]))).length;
  const wiT = document.getElementById("wtTileWi"); if(wiT) wiT.setAttribute("data-t", !chances ? "" : n >= Math.ceil(chances*5/7) ? "good" : n >= Math.ceil(chances*3/7) ? "warn" : "bad");
  /* the track: start → target, your pin, milestone ticks, and where the plan says you'd be */
  const fill = document.getElementById("roadTrackFill"), pin = document.getElementById("roadPin"), tick = document.getElementById("roadPlanTick"), note = document.getElementById("roadPlanNote");
  const pos = Math.max(0, Math.min(100, lvl));
  if(fill) fill.style.width = pos + "%";
  if(pin) pin.style.left = pos + "%";
  document.querySelectorAll("#roadTrack .wtrack-ms").forEach(m => m.classList.toggle("on", pos >= parseFloat(m.style.left)));
  const plan = cur > 0 ? wtPlanToday(gs) : null;
  if(tick){
    if(plan != null){ tick.hidden = false; tick.style.left = Math.max(0, Math.min(100, (plan - start)/(g - start)*100)) + "%"; }
    else tick.hidden = true;
  }
  if(note){
    let t = "", k = "";
    if(!gs.set) t = cur > 0 ? "Tap your weight to set a target and watch it fill." : "Log a weigh-in to start.";
    else if(gs.reached) { t = "You made it. Set a new target to keep going."; k = "good"; }
    else if(plan != null){
      const ahead = (cur - plan)*gs.dir, a = wDisp(Math.abs(ahead)).toFixed(1);
      if(Math.abs(ahead) < 0.2){ t = "Right where your plan expects"; k = "good"; }
      else if(ahead > 0){ t = a + " " + wu + " ahead of plan"; k = "good"; }
      /* 2026.12.06-p: the chip judges your pace now, this line where you are against the plan's line;
         "On pace" beside "1.1 lb behind plan" read as a contradiction, so say both halves */
      else if(st.k==="good"){ t = a + " " + wu + " behind plan so far, at a pace that matches it now"; k = ""; }
      else { t = a + " " + wu + " behind plan"; k = "warn"; }
    } else if(gs.planNote) { t = gs.planNote.split(". ")[0] + "."; k = "warn"; }
    note.textContent = t; note.setAttribute("data-t", k);
  }
  /* tiles: change and pace are coloured by whether they head toward the target */
  const net = document.getElementById("roadNetVal"), dir = gs.set && !gs.reached ? gs.dir : 0;
  const tone = v => !dir || Math.abs(v) < 0.05 ? "" : Math.sign(v) === dir ? "good" : "bad";
  const tn = document.getElementById("wtTileNet"); if(tn) tn.setAttribute("data-t", cur > 0 ? tone(cur - start) : "");
  if(net) net.className = "nosign";
  const ns = document.getElementById("roadNetSub"); if(ns) ns.textContent = gs.set && gs.startD ? "since " + new Date(gs.startD+"T12:00:00").toLocaleDateString(undefined,{month:"short",day:"numeric"}) : "since start";
  const tr = document.getElementById("wtTileRate"), rs = document.getElementById("roadRateSub");
  const rate = gs.conf==="solid" && gs.rate!=null ? gs.rate : null;
  if(tr) tr.setAttribute("data-t", rate==null ? "" : st.k==="warn" ? "warn" : tone(rate));
  if(rs) rs.textContent = gs.plan && gs.plan.rateWk ? "plan " + fmtRate(gs.plan.rateWk) + "/wk" : "per week";
  paintWtSpark();
}
/* 3 weeks of weigh-ins in the side column: faint dots, the trend line, the latest point lit */
function paintWtSpark(){
  const svg = document.getElementById("wtSpark"); if(!svg) return;
  const all = goodWeights().good, from = addDays(todayStr(), -21);
  const tl = wTrendLine(all).filter(p => p.d >= from), pts = all.filter(p => p.d >= from);
  if(pts.length < 2){ svg.innerHTML = ""; svg.style.display = "none"; return; }
  svg.style.display = "";
  const T = d => new Date(d+"T12:00:00").getTime(), t0 = T(from), t1 = T(todayStr());
  const vals = pts.map(p => p.w).concat(tl.map(p => p.w));
  let mn = Math.min(...vals), mx = Math.max(...vals); if(mx - mn < 1){ const c = (mx+mn)/2; mn = c-0.5; mx = c+0.5; }
  const X = d => 3 + (T(d)-t0)/Math.max(1, t1-t0)*144, Y = v => 30 - (v-mn)/(mx-mn)*26;
  let s = pts.map(p => `<circle cx="${X(p.d).toFixed(1)}" cy="${Y(p.w).toFixed(1)}" r="1.6" class="sp-dot"/>`).join("");
  if(tl.length >= 2) s += `<path class="sp-line" d="M${tl.map(p => X(p.d).toFixed(1)+","+Y(p.w).toFixed(1)).join("L")}"/>`;
  const l = tl[tl.length-1] || pts[pts.length-1];
  s += `<circle cx="${X(l.d).toFixed(1)}" cy="${Y(l.w).toFixed(1)}" r="3" class="sp-end"/>`;
  svg.innerHTML = s;
}
/* 2026.12.10-d: the Diary's Progress button draws your last 3 weeks of weight trend, or a chart icon */
function paintDprogSpark(){
  const svg = document.getElementById("dprogSpark"); if(!svg) return;
  const all = goodWeights().good, from = addDays(todayStr(), -21);
  const tl = wTrendLine(all).filter(p => p.d >= from);
  if(tl.length < 2){ svg.innerHTML = '<path class="sp-ico" d="M4 15 L14 7 L22 11 L36 3"/><path class="sp-ico" d="M29 3 H36 V10"/>'; return; }
  const T = d => new Date(d+"T12:00:00").getTime(), t0 = T(tl[0].d), t1 = T(tl[tl.length-1].d);
  let mn = Math.min(...tl.map(p => p.w)), mx = Math.max(...tl.map(p => p.w)); if(mx - mn < 1){ const c = (mx+mn)/2; mn = c-0.5; mx = c+0.5; }
  const X = d => 2 + (T(d)-t0)/Math.max(1, t1-t0)*34, Y = v => 15 - (v-mn)/(mx-mn)*12;
  const d = "M"+tl.map(p => X(p.d).toFixed(1)+","+Y(p.w).toFixed(1)).join("L"), l = tl[tl.length-1];
  svg.innerHTML = `<path class="sp-area" d="${d}L${X(l.d).toFixed(1)},18L2,18Z"/><path class="sp-line" d="${d}"/>`
    + `<circle class="sp-end" cx="${X(l.d).toFixed(1)}" cy="${Y(l.w).toFixed(1)}" r="2.4"/>`;
}
/* Weight detail: Trend / Stats / History segmented views */
document.querySelectorAll("#wtSeg button").forEach(b=>{
  b.onclick = ()=>{
    document.querySelectorAll("#wtSeg button").forEach(x=>x.classList.toggle("on", x===b));
    const v = b.dataset.v;
    document.getElementById("wtViewTrend").style.display = v==="trend" ? "" : "none";
    document.getElementById("wtViewStats").style.display = v==="stats" ? "" : "none";
    document.getElementById("wtViewHistory").style.display = v==="history" ? "" : "none";
    if(v==="stats") paintWtStats();
  };
});
/* week backtrack navigator */
document.getElementById("wkGrade").onclick = ()=> openInfo("weekgrade");
document.getElementById("pgWkPrev").onclick = ()=>{ if(weekOffset<MAX_WEEKS_BACK){ weekOffset++; paintWeek(); } };
document.getElementById("pgWkNext").onclick = ()=>{ if(weekOffset>0){ weekOffset--; paintWeek(); } };
/* Weight: a page of its own (2026.12.07-a; it was a full-screen sheet), opened by tapping the Progress
   weight circle. Back, the edge swipe and the tab bar all leave it like any other page. */
function openWtDetail(){
  if(curView!=="weight") showView("weight");
  paintWeightChart(S.weights||[]); /* 2026.11.25-e: now visible, so draw at its true width */
  if(wRange===0){ const sc = document.getElementById("wChartScroll"); if(sc) sc.scrollLeft = sc.scrollWidth; }
}
function closeWtDetail(){
  closeWtGoalEdit();
  if(curView==="weight"){ if(!(window.__goBack && window.__goBack())) showView("progress"); }
}
document.getElementById("wtCircle").onclick = openWtDetail;
document.getElementById("wtDetailBack").onclick = closeWtDetail;
/* In-sheet goal editor (replaces the old browser prompt). */
function openWtGoalEdit(){
  const wu = wUnit();
  document.getElementById("wtGoalEditUnit").textContent = wu;
  const inp = document.getElementById("wtGoalEditInput");
  inp.value = S.goals.weight>0 ? wDisp(S.goals.weight).toFixed(1) : "";
  inp.placeholder = "Target ("+wu+")";
  document.getElementById("wtGoalEdit").style.display = "";
  setTimeout(()=>inp.focus(), 60);
}
function closeWtGoalEdit(){
  const e = document.getElementById("wtGoalEdit");
  if(e) e.style.display = "none";
}
document.getElementById("wtGoalRow").onclick = (e)=>{
  if(e.target.closest(".ginfo")) return;
  const ed = document.getElementById("wtGoalEdit");
  if(ed.style.display==="none") openWtGoalEdit(); else closeWtGoalEdit();
};
/* 2026.11.30-i: the one way a weight goal is set (editor, milestone, helper): it starts from
   your current weight (the same number the card shows as current, so progress starts at 0%)
   and remembers the day you set it */
function setWeightGoal(lb){
  const g = S.goals;
  if(!(lb>0)){ g.weight = 0; g.weightStart = 0; g.weightStartD = ""; save(); return; }
  /* 2026.12.10-c: the same target again keeps its start: Save with nothing changed wiped the progress */
  if(g.weight>0 && g.weightStart>0 && Math.abs(wDisp(lb)-wDisp(g.weight))<0.05){ save(); return; }
  g.weight = Math.round(lb*10)/10;
  g.weightStart = Math.round(curBodyWeight()*10)/10;
  g.weightStartD = todayStr();
  save();
}
document.getElementById("wtGoalEditSave").onclick = ()=>{
  const wu = wUnit(), lo = wIsMet()?23:50, hi = wIsMet()?275:600;
  const n = parseFloat(document.getElementById("wtGoalEditInput").value);
  if(!(n>lo && n<hi)){ fuelTell("Enter a weight between "+lo+" and "+hi+" "+wu+"."); return; }
  setWeightGoal(wToLb(n));
  renderProgress(); closeWtGoalEdit();
};
document.getElementById("wtGoalEditClear").onclick = ()=>{
  setWeightGoal(0);
  renderProgress(); closeWtGoalEdit();
};
document.getElementById("wtGoalEditCancel").onclick = closeWtGoalEdit;

/* ============ GOALS VIEW ============ */
/* ============ LOSING WEIGHT: THE CUT (2026.12.04-c) ============
   Fuel was built for gaining, and a goal could never go under maintenance: goalTotal() dropped a
   negative surplus, so anyone trying to lose weight was told to eat at maintenance. A negative
   surplus is now a deficit, and the loss rates (−0.5 / −1.0 lb a week) sit next to the gain rates.
   - Pace: 0.5–1% of body weight a week keeps most of the muscle (Helms et al. 2014; Garthe et
     al. 2011); faster is flagged on the Calorie Goal page.
   - Floor: never under 1,200 kcal a day (women) or 1,500 (men) — the lowest intake advised
     without a doctor's supervision (NIH/NHLBI; Harvard Health). A deficit that would go lower
     stops at the floor, and the page says so.
   - Protein stays at 2.2 g/kg (capped at BMI 30): high protein is what protects muscle in a
     deficit (Helms 2014: 2.3–3.1 g/kg of lean mass; ISSN 2017). */
function calFloor(){ const sx = ((S.goals||{}).profile||{}).sex; return (sx==="male" || sx==="m") ? 1500 : 1200; }
function goalTotal(){
  const g = S.goals, m = +g.maintenance||0;
  if(!(m>0)) return 0;
  const s = +g.surplus||0, mr = Math.round(m);
  if(s >= 0) return mr + s;
  return Math.round(Math.max(Math.min(mr, calFloor()), mr + s)); /* a deficit stops at the floor */
}
/* the surplus (+) or deficit (−) the goal really carries, after the floor */
function effSurplus(){ const m = +S.goals.maintenance||0; return m>0 ? goalTotal() - Math.round(m) : 0; }
function goalFloored(){ const s = +S.goals.surplus||0; return s<0 && S.goals.maintenance>0 && effSurplus() > s; }
/* ================= ANALYTICS ENGINE — MACROS =================
   Research sources (2026 refresh): protein 1.6-2.2 g/kg/d for muscle gain
   (Morton 2018 meta-analysis: breakpoint 1.62; ISSN 2017: 1.4-2.0) — auto default
   2.2 g/kg. No per-meal "30 g max" (Trommelen 2023: no upper limit in 12 h);
   practical guidance is 0.3-0.4 g/kg across 3-5 meals. Fat 20-35% of energy (AMDR,
   still current); carbs fill the rest (~3-6 g/kg for lifters). Typing any macro
   switches to manual. */
/* Protein reference weight (2026.12.01-h). Protein is 2.2 g per kg of your weight, but above
   BMI 30 grams per kg of TOTAL weight overshoot, since fat mass needs little protein. There
   the weight used is capped at your weight at BMI 30 (the capped-weight approach in Weijs et al.,
   "Protein requirement in obesity") — unless your waist is under half your height (NICE NG246),
   which points to muscle rather than fat carrying the extra BMI. */
function proteinRefWeight(){
  const gw = goalWeight(), p = S.goals.profile||{}, hIn = +p.heightIn||0;
  if(!(gw.lb>0) || !(hIn>0)) return {lb:gw.lb, capped:false};
  const capLb = lbAtBmi(30, hIn), muscular = p.waistIn>0 && p.waistIn/hIn < 0.5;
  if(gw.lb > capLb && !muscular) return {lb:capLb, capped:true, actualLb:gw.lb};
  return {lb:gw.lb, capped:false};
}
function deriveMacros(){
  const tot = goalTotal();
  if(!(tot>0)){ S.goals.protein=0; S.goals.carbs=0; S.goals.fat=0; return; }
  /* Custom split (2026.10.14-i): protein/fat as % of the goal, carbs fill —
     set with the steppers on the Goals page; null = the recommended split. */
  const sp = S.goals.splitPct;
  if(sp && sp.p>0 && sp.f>0){
    S.goals.protein = Math.round(tot*sp.p/100/4);
    S.goals.fat = Math.round(tot*sp.f/100/9);
    S.goals.carbs = Math.max(0, Math.round((tot - S.goals.protein*4 - S.goals.fat*9)/4));
    return;
  }
  const wKg = proteinRefWeight().lb*KG_PER_LB; /* your weigh-in average; capped at BMI 30 (2026.12.01-h) */
  if(!(wKg>0)){ S.goals.protein=0; S.goals.carbs=0; S.goals.fat=0; return; }
  S.goals.protein = Math.round(wKg*2.2);
  S.goals.fat = Math.max(0, Math.round(tot*0.25/9));
  S.goals.carbs = Math.max(0, Math.round((tot - S.goals.protein*4 - S.goals.fat*9)/4));
}
function autoDeriveMacros(){ if(S.goals.macroAuto!==false) deriveMacros(); }
/* ================= ANALYTICS ENGINE — ENERGY =================
   calculator.net method (Jay's pick, 2026.09.24):
   - BMR: Mifflin-St Jeor 1990 — men: 10xW + 6.25xH - 5xA + 5; women: -161
     (W in kg, H in cm). Typical individual error ±10-15%.
   - BMR with body fat: Katch-McArdle (370 + 21.6x lean mass kg) — the formula
     calculator.net uses when body fat % is known.
   - Activity: calculator.net's own factors — Sedentary 1.2 · Light 1.375 ·
     Moderate 1.465 · Active 1.55 · Very active 1.725 · Extra active 1.9.
   The Calorie Check feedback loop + Adaptive TDEE calibrate against real data. */
const ACT_TIERS = [
  {key:"sedentary", pal:1.2,   label:"Sedentary",    desc:"little or no exercise"},
  {key:"light",     pal:1.375, label:"Light",        desc:"exercise 1-3 times/week"},
  {key:"moderate",  pal:1.465, label:"Moderate",     desc:"exercise 4-5 times/week"},
  {key:"active",    pal:1.55,  label:"Active",       desc:"daily exercise or intense exercise 3-4 times/week"},
  {key:"very",      pal:1.725, label:"Very active",  desc:"intense exercise 6-7 times/week"},
  {key:"extra",     pal:1.9,   label:"Extra active", desc:"very intense exercise daily, or physical job"}
];
const actPAL = p => (ACT_TIERS.find(t=>t.key===(p&&p.activityKey))||ACT_TIERS[2]).pal;
const MODE_PCT = {lean:10, bulk:15, maintain:0}; /* Helms 2023: bigger surpluses add fat, not muscle — bulk capped at +15% */
/* keep a preset mode's surplus glued to its % of maintenance */
function applyModePct(){
  const g = S.goals;
  /* Gain-rate mode (2026.10.14-i, GymGeek-style): the surplus is the chosen
     gain rate x 500 kcal/day (3500 kcal/lb / 7) — the same for any body. */
  /* 2026.12.04-c: a negative rate is a loss rate (the cut): rate x 500 kcal/day under maintenance */
  if(g.surplusMode==="rate" && isFinite(+g.gainRate) && g.gainRate!==null && g.maintenance>0){ g.surplus = Math.round(g.gainRate*500); return; }
  const pct = MODE_PCT[g.mode];
  if(pct!==undefined && g.maintenance>0) g.surplus = Math.round(g.maintenance*pct/100);
}
/* Photo dedup: log entries used to carry a second copy of their library food's
   photo. The library is now the source of truth (entryImg resolves by name), so
   strip copies that exactly match — entries with their own unique photo keep it. */
if(!flagGet().imgDedup){
  const lib = {};
  (S.customFoods||[]).forEach(f=>{ if(f.img) lib[f.n] = f.img; });
  for(const k in (S.days||{})){
    const ms = (S.days[k]||{}).meals||{};
    Object.keys(ms).forEach(m=>(ms[m]||[]).forEach(e=>{ if(e.img && lib[e.n]===e.img) e.img = null; }));
  }
  flagSet("imgDedup",1);
}
/* ================= ANALYTICS ENGINE — WEIGHT DYNAMICS =================
   Research sources (2026 refresh): Hall 2011 (dynamic energy balance — the
   3,500 kcal/lb rule is a first-week heuristic that overstates long-term change);
   target gain 0.25-0.5% body weight/week for lean bulks (Helms 2023). The
   Calorie Check below (Hall 2014 model-based feedback) keeps projections honest
   by comparing expected vs observed weigh-in trends. */
function paintGainProj(){
  const s = effSurplus(); /* 2026.12.04-c: a deficit projects a loss */
  const el = document.getElementById("gainProj");
  if(!el) return; /* 2026.10.21-d: the projection moved behind the info button */
  if(!s){ el.textContent = S.goals.maintenance>0 ? "At maintenance" : ""; return; }
  const lbWk = s*7/3500; /* 3500 kcal/lb heuristic */
  el.textContent = "≈ "+sgnFix(wRaw(lbWk), 2)+" "+wUnit()+"/week at this "+(s>0 ? "surplus" : "deficit");
}
function paintMaintNote(){
  /* 2026.10.21-c cleanup: the stats card no longer carries an explanatory
     note — the formula law lives in one place (the page's info button). */
  const el = document.getElementById("pfNote");
  if(el) el.textContent = "";
}
/* 2026.12.01-h: a field is read back only when you changed it. Every input remembers what it
   showed (dataset.shown); re-reading an untouched, rounded display used to rewrite your data:
   a metric user's 168.3 lb showed as 76.3 kg and came back as 168.2 lb, which logged a
   weigh-in for today nobody entered; 70.5 in showed as 5 ft 11 in and was saved as 71. */
let pfShownUnits = null; /* the units the profile inputs were last drawn in */
function pfShow(id, v){ const el = document.getElementById(id); if(!el) return; el.value = v; el.dataset.shown = el.value; }
function pfChanged(id){ const el = document.getElementById(id); return !!el && el.value !== (el.dataset.shown||""); }
function readProfile(){
  const p = S.goals.profile, met = p.units==="met";
  const oldW = p.weightLb||0;
  /* inputs drawn in other units than the profile now uses are stale: never read 80 kg as 80 lb */
  if(pfShownUnits!==null && pfShownUnits!==(p.units||"imp")) return;
  if(pfChanged("pfAge")){
    const age = parseInt(document.getElementById("pfAge").value);
    /* store the age with today's date only when it actually changed, so it keeps counting up */
    if(age>=10 && age<=100 && (age!==effAge(p) || !p.ageAsOf)){ p.age = age; p.ageAsOf = todayStr(); }
  }
  if(met){
    if(pfChanged("pfHtCm")){ const cm = parseFloat(document.getElementById("pfHtCm").value); if(cm>100 && cm<250) p.heightIn = cm/2.54; }
    if(pfChanged("pfWeight")){ const kg = parseFloat(document.getElementById("pfWeight").value); if(kg>20 && kg<700) p.weightLb = kg/KG_PER_LB; }
  } else {
    if(pfChanged("pfHtFt") || pfChanged("pfHtIn")){
      const ft = parseFloat(document.getElementById("pfHtFt").value)||0;
      const inch = parseFloat(document.getElementById("pfHtIn").value)||0;
      if(ft>2 && ft<9 && inch>=0 && inch<12) p.heightIn = ft*12+inch;
    }
    if(pfChanged("pfWeight")){ const lb = parseFloat(document.getElementById("pfWeight").value); if(lb>40 && lb<1500) p.weightLb = lb; }
  }
  if(pfChanged("pfFat")){ const f = parseFloat(document.getElementById("pfFat").value); p.bodyFat = (f>=0 && f<=70) ? f : 0; }
  if(pfChanged("pfWaist")){
    const wst = parseFloat(document.getElementById("pfWaist").value);
    if(met) p.waistIn = (wst>40 && wst<200) ? wst/2.54 : 0; /* cm → in */
    else p.waistIn = (wst>15 && wst<80) ? wst : 0;
  }
  /* A manual profile-weight edit IS a weigh-in: it becomes today's entry (replacing
     any existing one) so the Progress header, chart, and history always agree with
     the profile field. Editing any other field leaves weigh-ins untouched. */
  if(p.weightLb>0 && Math.abs(p.weightLb-oldW)>=0.05){
    const t = todayStr(), w = met ? Math.round(p.weightLb*100)/100 : Math.round(p.weightLb*10)/10;
    /* 2026.12.06-p: marked as typed, so the day's first real weigh-in replaces it instead of being
       filed as a night weight (a new user's first scale reading went to Night) */
    S.weights = (S.weights||[]).filter(x=>x.d!==t); S.weights.push({d:t, w, src:"profile"});
    syncWeightFromLog(w, t);
  }
}
/* Commit every typed value on the Goals page into S.goals (memory; callers save).
   Called before ANY re-render and on every field change, so a tap can never
   silently wipe an edit the user typed but hadn't saved yet. */
function commitMacroInputs(){
  /* 2026.10.14-i: macros are calculated, never typed — the Goals page has no
     macro inputs anymore. Kept as a no-op because commitGoalsInputs() and a
     few legacy callers still call it. */
}function commitGoalsInputs(){
  commitMacroInputs();
  readProfile();
  S.goals.profile.updatedAt = todayStr(); /* anchors the 1-month milestone suggestion */
}
function renderGoalsProfile(){
  const p = S.goals.profile, met = p.units==="met";
  paintUnitsPick();
  document.querySelectorAll("#pfSex .chip").forEach(c=>c.classList.toggle("sel", c.dataset.x===p.sex));
  /* 2026.11.25-c: an unset field is empty, not "0"; age shows your age today.
     2026.12.01-h: heights keep one decimal (5 ft 10.5 in, 178.1 cm) and never read 5 ft 12 in */
  pfShownUnits = p.units||"imp";
  pfShow("pfAge", effAge(p) || "");
  document.getElementById("htImpRow").style.display = met?"none":"flex";
  document.getElementById("htMetRow").style.display = met?"flex":"none";
  const hasH = p.heightIn>0, hasW = p.weightLb>0;
  if(met){ pfShow("pfHtCm", hasH ? Math.round(p.heightIn*2.54*10)/10 : ""); pfShow("pfHtFt", ""); pfShow("pfHtIn", ""); }
  else {
    let ft = Math.floor(p.heightIn/12), inch = Math.round((p.heightIn-ft*12)*10)/10;
    if(inch>=12){ ft += 1; inch = Math.round((inch-12)*10)/10; }
    pfShow("pfHtFt", hasH ? ft : ""); pfShow("pfHtIn", hasH ? inch : ""); pfShow("pfHtCm", "");
  }
  pfShow("pfWeight", hasW ? (met ? Math.round(p.weightLb*KG_PER_LB*10)/10 : Math.round(p.weightLb*10)/10) : "");
  document.getElementById("pfWeightUnit").textContent = met?"kg":"lb";
  pfShow("pfFat", p.bodyFat>0 ? p.bodyFat : "");
  pfShow("pfWaist", p.waistIn>0 ? (met ? Math.round(p.waistIn*2.54*10)/10 : Math.round(p.waistIn*10)/10) : "");
  document.querySelectorAll("#pfBmiScale .chip").forEach(c=>c.classList.toggle("sel", (c.dataset.b==="lower")===(p.bmiScale==="lower")));
  document.getElementById("pfWaistUnit").textContent = met?"cm":"in";
  document.querySelectorAll("#pfAct .chip").forEach(c=>c.classList.toggle("sel", c.dataset.k===p.activityKey));
  paintMaintNote();
}
/* Complete-day gating: partial days must not teach the model. A day counts only
   with real food AND all three bars cleared: ≥800 kcal, ≥ half of maintenance,
   ≥ 60% of your own median day. Today is always excluded — unfinished by definition. */
function completeDayCals(WIN, fromDs){
  WIN=WIN||28; const raw=[]; /* compact model passes 14; legacy callers keep 28 */
  for(let i=WIN;i>=1;i--){ const ds=addDays(todayStr(),-i); /* 2026.10.21-e (audit): was WIN-1 days for a WIN-day window; today stays excluded by design */ if(fromDs && ds<fromDs) continue; if(isLocked(ds)) continue; const t=dayTotals(ds); if(t.foodLogged) raw.push(t.cal); }
  const srt=raw.slice().sort((a,b)=>a-b), med=srt.length?srt[Math.floor(srt.length/2)]:0;
  const maint=S.goals.maintenance||0;
  const cals=[]; let partial=0;
  raw.forEach(cal=>{ if(cal>=800 && cal>=0.5*maint && cal>=0.6*med) cals.push(cal); else partial++; });
  return {cals, partial, logged:raw.length};
}
function avgCompleteIntake(){ const r=completeDayCals(); return r.cals.length?r.cals.reduce((a,v)=>a+v,0)/r.cals.length:null; }
/* ============ ADAPTIVE TDEE ============
   Learns maintenance from the energy-balance equation instead of guessing it
   from an activity multiplier: TDEE = avg daily intake − (weight slope × 3500).
   Gaining weight means intake exceeded TDEE, so the trend subtracts;
   losing means intake fell short, so it adds back.
   The slope runs on EWMA trend weights over an aligned 21-day window so daily
   scale noise can't swing it; missing days are never padded with zeros. Below
   the coverage gates (10+ complete days, 10+ day weigh-in span) the last good
   value HOLDS with a stale flag — the estimate is never blended with the
   formula and never capped: one number, computed one way (2026.10.13-b/c). */
/* ============ SINGLE DERIVATION — FORMULA LAW (2026.10.21-b, Jay's redesign) ============
   maintenance, surplus and macros are DERIVED state — this is the only function
   allowed to write them. Maintenance has exactly ONE source now: the basic
   formula from the CURRENT profile — Mifflin-St Jeor BMR (Katch-McArdle when
   body fat is known) x the activity multiplier. Until 2026.12.03 the food log
   never moved the goal (Jay, 2026-10-21: not based on food I eat — only my weight);
   since then believable data adjusts it (see YOUR STATS + YOUR DATA below), and the
   formula-only rule is the "Adjust from my data" switch turned off.
   No profile stats (or no sex, which Mifflin needs) -> no number is presented
   at all. The learned/adaptive engine still exists for the Calorie Check and
   insights, but it no longer writes this number. A manual maintOverride (the
   Calorie Check Apply Jay taps himself) remains the one explicit exception.
   Every derivation is stamped with its provenance. */
function actTier(p){
  p = p || (S.goals||{}).profile || {};
  return ACT_TIERS.find(t=>t.key===p.activityKey) || null; /* 2026.11.25-c: no silent "Moderate" */
}
function formulaGoal(){
  const p = (S.goals||{}).profile||{};
  if(!profileReady()) return null; /* sex, age, height, weight AND activity — nothing assumed */
  const gw = goalWeight();
  const wKg = gw.lb>0 ? gw.lb/2.20462 : 0;
  const hCm = p.heightIn>0 ? p.heightIn*2.54 : 0;
  const age = effAge(p);
  if(!(wKg>0 && hCm>0 && age>=10 && age<=100)) return null;
  let bmr, eq;
  if(p.bodyFat>0 && p.bodyFat<70){ bmr = 370 + 21.6*(wKg*(1-p.bodyFat/100)); eq = "Katch-McArdle: 370 + 21.6 × lean kg"; }
  else if(p.sex==="m" || p.sex==="male"){ bmr = 10*wKg + 6.25*hCm - 5*age + 5; eq = "Mifflin-St Jeor: 10 × kg + 6.25 × cm − 5 × age + 5"; }
  else if(p.sex==="f" || p.sex==="female"){ bmr = 10*wKg + 6.25*hCm - 5*age - 161; eq = "Mifflin-St Jeor: 10 × kg + 6.25 × cm − 5 × age − 161"; }
  else return null; /* Mifflin needs sex; without it there is no honest number */
  const tier = actTier(p), pal = tier.pal;
  return {bmr: Math.round(bmr), bmrRaw: bmr, pal, tier: tier.key, tierLabel: tier.label,
          maintenance: Math.round(bmr*pal), eq, wKg: Math.round(wKg*10)/10, hCm: Math.round(hCm*10)/10,
          age, weightLb: Math.round(gw.lb*10)/10, weightSrc: gw.src};
}
/* ============ YOUR STATS + YOUR DATA (2026.12.03) ============
   The user's ask (2026-12-03): "a spot on goal based on collected data and starting data". This
   replaces the formula-only rule of 2026.10.21, which stays one switch away (Calorie Goal › Adjust
   from my data, off).
   - Starting data: the formula above, from your stats.
   - Collected data: the same 21 days of complete logs and weight trend the learned estimate has
     always used (intake − weekly change × 3,500 ÷ 7; overfeeding studies put the cost of a pound
     gained at about 3,000–3,650 kcal, Forbes 1986, Diaz 1992).
   - Blend: the data counts in proportion to how much there is: 21 complete days and 12 weigh-ins
     make it 75%; the formula always keeps 25%, and the change is capped at ±400 kcal, so one odd
     month can't run away with your goal.
   - A learned number that can't be true is never used. Under 1.2 × your BMR means you'd burn less
     than a person lying still: food is missing from the log, or the scale moved for another reason
     (water, creatine, a new scale). Over 2.3 × BMR, or more than 25% from your stats, is the same
     story the other way. Then the goal stays on your stats and the page says why. */
const CAL_MAX_W = 0.75, CAL_CAP = 400;
function calibrationCalc(fg){
  if(fg===undefined) fg = formulaGoal();
  const on = S.goals.calib !== false;
  if(!fg) return {on, ok:false, state:"nostats", F:0, adj:0, w:0};
  const F = fg.maintenance, base = {on, F, bmr:fg.bmr, adj:0, w:0, D:null};
  const T = p => new Date(p.d+"T12:00:00").getTime(), cut = T({d:todayStr()}) - 21*864e5;
  const nW = goodWeights().good.filter(p=>T(p)>=cut).length;
  base.nW = nW;
  const r = adaptiveCalc();
  if(!r.ok){
    base.days = r.days||0; base.span = r.span||0; base.logged = r.logged||0;
    return Object.assign(base, {ok:false, state: r.reason==="shift" ? "shift" : "data", shift:r.shift||null});
  }
  const D = r.value, lo = Math.round(fg.bmrRaw*1.2), hi = Math.round(fg.bmrRaw*2.3);
  Object.assign(base, {D, avg:r.avg, rateWk:r.rateWk, days:r.days, span:r.span, logged:r.logged||0, lo, hi});
  if(D < lo || D < F*0.75) return Object.assign(base, {ok:false, state:"low"});
  if(D > hi || D > F*1.25) return Object.assign(base, {ok:false, state:"high"});
  const w = CAL_MAX_W * Math.min(1, r.days/21) * Math.min(1, nW/12);
  const adj = Math.max(-CAL_CAP, Math.min(CAL_CAP, Math.round((D-F)*w/10)*10));
  return Object.assign(base, {ok:true, state:"ok", w, adj});
}
function commitGoals(reason, maintOverride){
  const g = S.goals;
  let src;
  if(maintOverride>0){ g.maintenance = Math.round(maintOverride); src = "auto-tune"; g.formula = formulaGoal(); }
  else {
    const fg = formulaGoal();
    if(fg){
      const cb = calibrationCalc(fg);
      g.calibInfo = {state:cb.state, adj:cb.adj, w:Math.round((cb.w||0)*100), D:cb.D, days:cb.days||0, at:todayStr()};
      if(cb.on && cb.ok && cb.adj){ g.maintenance = fg.maintenance + cb.adj; src = "formula+data"; }
      else { g.maintenance = fg.maintenance; src = "formula"; }
      g.formula = fg;
    }
    else { g.maintenance = 0; src = "nodata"; g.formula = null; g.calibInfo = null; /* no stats -> no number, never a guess */ }
  }
  applyModePct();      /* preset modes: surplus stays glued to its % of maintenance */
  autoDeriveMacros();  /* macros follow the goal unless he locked them manually */
  g.derived = {src, maint: Math.round(g.maintenance||0), at: todayStr(), why: reason||""};
  save();
}
function dailyTrendSeries(ws, alpha){
  /* Daily trend weight (MacroFactor / Happy Scale convention): one EWMA step
     per calendar day. Days without a weigh-in re-step against the last known
     weight, so the trend digests a change on a clock — not on weigh-in count.
     Same neighbor-median outlier filter as the chart's ewmaTrend. */
  alpha = alpha || 0.15;
  if(!ws || !ws.length) return [];
  var pts = ws.slice().sort(function(a,b){ return a.d<b.d?-1:1; });
  var clean = pts.filter(function(p, i){
    var nb = [];
    if(i>0) nb.push(pts[i-1].w);
    if(i<pts.length-1) nb.push(pts[i+1].w);
    if(!nb.length) return true;
    nb.sort(function(a,b){ return a-b; });
    var med = nb[Math.floor(nb.length/2)];
    return Math.abs(p.w - med) <= 6.6;
  });
  if(!clean.length) return [];
  var byDay = {};
  clean.forEach(function(p){ byDay[p.d] = p.w; });
  var out = [], trend = null, last = null, end = todayStr();
  for(var ds = clean[0].d; ds <= end; ds = addDays(ds, 1)){
    if(byDay[ds] !== undefined) last = byDay[ds];
    if(last === null) continue;
    trend = (trend === null) ? last : alpha*last + (1-alpha)*trend;
    out.push({d: ds, w: trend});
  }
  return out;
}
function detectLevelShift(raw){
  /* v5 (2026.10.18-a): a LEVEL SHIFT is a >3 lb jump between consecutive
     weigh-ins whose landing level is then confirmed by 2+ later weigh-ins
     within 1.5 lb of the landing value (every weigh-in is a real reading —
     a shift is a level change, usually water/glycogen, not an error and not
     a rate). Returns the landing date of the LATEST confirmed shift among
     the sorted raw weigh-ins given, or null. Scoped to the caller's window,
     so a historical jump can never hijack the current estimate. */
  let found=null;
  for(let i=1;i<raw.length;i++){
    if(Math.abs(raw[i].w-raw[i-1].w)>3){
      const post=raw.slice(i);
      if(post.length>=3 && post.slice(1).filter(p=>Math.abs(p.w-post[0].w)<=1.5).length>=2) found=raw[i].d;
    }
  }
  return found;
}
function segmentTrendSeries(post){
  /* Daily EWMA (alpha 0.15, same convention as dailyTrendSeries) RE-SEEDED at
     the first post-shift weigh-in and stepped daily to today, carrying the
     last known weight forward. The pre-shift trend is never an input: the
     rate over a segment must measure movement since the shift, not the
     shift itself. */
  const byDay={}; post.forEach(p=>{ byDay[p.d]=p.w; });
  const out=[]; let trend=null, last=null;
  for(let ds=post[0].d; ds<=todayStr(); ds=addDays(ds,1)){
    if(byDay[ds]!==undefined) last=byDay[ds];
    if(last===null) continue;
    trend = trend===null ? last : 0.15*last + 0.85*trend;
    out.push({d:ds, w:trend});
  }
  return out;
}
function adaptiveCalc(){
  /* ADAPTIVE v3 (2026.10.13-b): one learned number over ONE aligned 21-day window —
     the intake average and the weight trend cover the same days (MacroFactor's
     ~3-week lookback). TDEE = avg intake − (lb/wk ÷ 7 × 3500). No formula blending,
     no confidence %. Coverage gates: below 10 complete days or a 10-day weigh-in
     span the estimate reports not-ok and the caller HOLDS the last good value
     instead of guessing (a frozen number beats a drifting one). */
  const WIN=21, MIN_DAYS=10, MIN_SPAN=10;
  if(!(S.goals.profile.weightLb>0)) return {ok:false, reason:"profile"};
  const comp=completeDayCals(WIN), cals=comp.cals, partial=comp.partial, logged=comp.logged||0;
  const ws=goodWeights().good, T=p=>new Date(p.d+"T12:00:00").getTime(); /* 2026.12.03: one-off readings stay out here too */
  const cutoff=new Date(todayStr()+"T12:00:00").getTime()-WIN*86400000;
  /* EWMA smoothing before differencing: water weight must not whipsaw the number */
  /* v4 (2026.10.15-a): trend from the DAILY-step series, not per-weigh-in
     points. Per-weigh-in stepping moved at weigh-in frequency, so a one-time
     step change (+5.6 lb quit-week rebound, 2026-10-11) stayed "current gain"
     for weeks and dragged maintenance down while the scale sat flat. The
     coverage span is still measured on the RAW weigh-ins in the window. */
  const wpts=dailyTrendSeries(ws).filter(p=>T(p)>=cutoff);
  const rawInWin=ws.filter(p=>T(p)>=cutoff);
  const spanD=rawInWin.length>=2?(T(rawInWin[rawInWin.length-1])-T(rawInWin[0]))/86400000:0;
  /* v5 (2026.10.18-a): when the window straddles a CONFIRMED level shift, the
     halves comparison reads the one-time jump as a continuous rate (the
     2026-10-11 rebound, 121.8 -> 127.4, scored +0.56 lb/wk while the scale
     sat flat for a week, and worsened daily as the lagging trend climbed).
     The rate window RESTARTS at the shift: intake average and trend both
     measure the post-shift segment only, under the same coverage gates.
     Below the gates there is NO fresh number — the caller HOLDS the last
     data-derived value until the new level has ~10 days behind it. */
  const shiftD=detectLevelShift(rawInWin);
  if(shiftD){
    const post=rawInWin.filter(p=>p.d>=shiftD);
    const postSpan=post.length>=2?(T(post[post.length-1])-T(post[0]))/86400000:0;
    const seg=completeDayCals(WIN, shiftD);
    if(postSpan>=MIN_SPAN && seg.cals.length>=MIN_DAYS){
      const sRate=halvesRate(segmentTrendSeries(post));
      if(sRate!=null){
        const sAvg=seg.cals.reduce((a,v)=>a+v,0)/seg.cals.length;
        const sLearned=sAvg-sRate/7*3500;
        return {ok:true, days:seg.cals.length, span:Math.round(postSpan), avg:Math.round(sAvg),
                rateWk:Math.round(sRate*100)/100, learned:Math.round(sLearned), value:Math.round(sLearned),
                partial:seg.partial, logged:seg.logged||0, shift:shiftD, algo:"v5-shift"};
      }
    }
    return {ok:false, reason:"shift", days:seg.cals.length, span:Math.round(postSpan),
            partial:seg.partial, logged:seg.logged||0, shift:shiftD};
  }
  if(cals.length<MIN_DAYS||rawInWin.length<2||spanD<MIN_SPAN)
    return {ok:false, reason:"data", days:cals.length, span:Math.round(spanD), partial, logged};
  const rateWk=halvesRate(wpts);
  if(rateWk==null) return {ok:false, reason:"data", days:cals.length, span:Math.round(spanD), partial, logged};
  const avg=cals.reduce((a,v)=>a+v,0)/cals.length;
  const learned=avg-rateWk/7*3500; /* energy balance: surplus (gain) subtracts, deficit (loss) adds back */
  return {ok:true, days:cals.length, span:Math.round(spanD), avg:Math.round(avg),
          rateWk:Math.round(rateWk*100)/100, learned:Math.round(learned),
          value:Math.round(learned), partial, logged};
}
/* Recompute the learned estimate and its provenance record. Returns true when the
   applied value moved. Never writes maintenance itself — commitGoals does that. */
function refreshAdaptive(){
  const g=S.goals, r=adaptiveCalc();
  if(!r.ok){
    /* HOLD: thin data keeps the last good value and flags it stale */
    if(g.adaptive&&g.adaptive.ok){ g.adaptive.stale=true;
      /* v5: a level-shift hold says WHY it is holding and since when */
      g.adaptive.shiftHold = r.reason==="shift" ? {shift:r.shift, span:r.span||0} : null; }
    else g.adaptive={ok:false, reason:r.reason, days:r.days||0, span:r.span||0, partial:r.partial||0, logged:r.logged||0, updated:todayStr(), shift:r.shift||null};
    return false;
  }
  /* ONE number (2026.10.13-c, Jay's call): the applied value IS the learned value.
     An earlier ±150-per-refresh cap made the headline lag the computed estimate
     (stored 2,055 → applied 2,205 while the note printed "Learned 2,319") — two
     numbers for one thing reads as the app lying. Noise control lives on the
     input side now: 21-day aligned window, EWMA trend, 10-day coverage gates. */
  let v=Math.round(r.value);
  const prev=g.adaptive&&g.adaptive.value>0?g.adaptive.value:null;
  g.adaptive={ok:true, stale:false, value:v, learned:r.learned, avg:r.avg,
    rateWk:r.rateWk, days:r.days, span:r.span, partial:r.partial||0, logged:r.logged||0, updated:todayStr(), algo:r.algo||"v4-daily"};
  if(r.shift) g.adaptive.shift=r.shift; /* v5: this estimate measures the post-shift segment only */
  g.adaptiveHist=g.adaptiveHist||[];
  const last=g.adaptiveHist[g.adaptiveHist.length-1];
  if(!last||last.d!==todayStr()) g.adaptiveHist.push({d:todayStr(), v});
  if(g.adaptiveHist.length>26) g.adaptiveHist=g.adaptiveHist.slice(-26);
  g.adTuneNote="Adaptive TDEE "+todayStr()+": estimate "+v.toLocaleString()+" kcal from your trend. Your Calorie Goal blends it with your stats when it's believable (2026.12.03)."; /* 2026.10.21-e (audit): refreshAdaptive no longer sets maintenance itself; commitGoals' calibration does */
  return prev==null||v!==prev;
}
function applyAdaptive(){
  refreshAdaptive();
  commitGoals("adaptive");
  paintAdaptive(); renderGoals(); renderDiary();
}
function paintAdaptive(){
  /* FORMULA LAW (2026.10.21-b): this line used to report the learned
     estimate's evidence. The goal is now the formula itself, so it shows the
     formula's inputs — the same numbers as the math table below it. */
  const g = S.goals, fg = g.formula || formulaGoal();
  paintFormulaTable(fg);
}
function paintFormulaTable(fg){
  const eq = document.getElementById("formulaEq"), tb = document.getElementById("formulaTable");
  if(!eq || !tb) return;
  fg = fg || formulaGoal();
  const fm0 = document.getElementById("formulaMeta"); if(fm0) fm0.textContent = "";
  if(!fg){ eq.textContent = profileReady() ? "Add your stats below to see the math." : "Still needed: " + profileMissingText() + ". Nothing is calculated until your stats are complete."; tb.innerHTML = ""; return; }
  eq.textContent = fg.eq + " = " + fg.bmr.toLocaleString() + " kcal BMR (" + fg.wKg + " kg — " + fg.weightSrc + ", " + fg.hCm + " cm, age " + fg.age + ")";
  const fm = document.getElementById("formulaMeta"); if(fm) fm.textContent = "BMR " + fg.bmr.toLocaleString() + " kcal";
  tb.innerHTML = ACT_TIERS.map(t=>{
    const m = Math.round((fg.bmrRaw||fg.bmr)*t.pal), sel = t.key===fg.tier; /* same unrounded BMR commitGoals uses — table and goal always agree */
    return '<button type="button" data-k="' + t.key + '" style="display:flex;justify-content:space-between;align-items:center;width:100%;padding:8px 10px;margin:0 0 6px;border:1px solid var(--line);border-radius:6px;background:transparent;color:inherit;text-align:left;' + (sel ? 'border-color:var(--acc-ink);font-weight:700' : '') + '">' +
      '<span>' + t.label + ' <span style="opacity:.6">× ' + t.pal + '</span></span>' +
      '<span>' + m.toLocaleString() + ' kcal' + (sel ? ' · yours' : '') + '</span></button>';
  }).join("");
  tb.querySelectorAll("button[data-k]").forEach(b=>b.onclick=()=>{
    commitGoalsInputs();
    S.goals.profile.activityKey = b.dataset.k;
    commitGoals("activity");
    renderGoals(); renderDiary();
  });
}
function syncWeightFromLog(newLb, dateStr){
  const p = S.goals.profile;
  /* backdated entries must not rewind the profile weight — it tracks the latest weigh-in.
     2026.12.03: the latest one that counts: a one-off jump waits for the next weigh-in */
  const sw = goodWeights().good, latest = sw.length ? sw[sw.length-1] : null;
  const effW = latest ? latest.w : newLb;
  const changed = Math.abs(effW - (p.weightLb||0)) >= 0.05;
  p.weightLb = effW;
  let tuned = false;
  /* 2026.11.25-c: every weigh-in (including backdated ones, which change the
     7-day average) re-derives maintenance + surplus + macros together, right
     away. This used to hinge on profile.auto — off by default with no switch
     in the app — so BMI and protein moved on a weigh-in while calories waited
     for the next day's background refresh. Food plays no part. */
  if(effW>0){
    const before = goalTotal();
    commitGoals("weight");
    tuned = goalTotal()!==before;
    if(changed || tuned) S.goals.autoNote = "Weighed "+wDisp(newLb)+" "+wUnit()+" on "+dateStr+" — your goal uses your "+goalWeight().src+" ("+wDisp(goalWeight().lb).toFixed(1)+" "+wUnit()+").";
  }
  return tuned;
}
/* ============ GOALS: collapsible sections + info buttons ============ */
/* Goals section explainers shown behind the ⓘ buttons */
function infoContent(k){
  if(k==="training") return typeof woInfoContent==="function" ? woInfoContent() : null; /* 2026.12.02-i: js/workouts.js */
  if(k==="weekgrade") return weekGradeInfo();
  if(k==="aboutyou") return {t:"About you", b: /* 2026.12.03 */
    uiCap(`<b>Your stats are where your goal starts.</b> Sex, age, height, weight and activity give what you burn a day (BMR × activity). Add body fat and it uses your lean mass instead.`)
    + `<div class="irow"><b>Data match:</b> what you log and weigh is checked against that number. Over 3 weeks, what you ate minus how your weight moved shows what you really burn. When the two add up, your goal moves toward your data (Calorie Goal › How it's set › Adjust from my data).</div>
       <div class="irow"><b>Weight:</b> your goal uses the average of your weigh-ins over 7 days, so one salty or dehydrated morning doesn't move it. A reading far from the ones around it (a typo, travel) is held until your next weigh-in backs it up, or you tap It's right.</div>
       <div class="irow"><b>Days logged in full:</b> a day counts when it's logged start to finish. Partly logged days are left out, so a missed snack can't make it look like you burn less.</div>
       <div class="irow"><b>When they don't add up:</b> if your log says you burn less than you would on a day sitting still (your resting burn × 1.2), some food probably isn't logged, or the scale moved for another reason (water, creatine, a new scale). Your goal then stays on your stats.</div>
       <div class="irow"><b>Activity:</b> pick the level that matches a usual week. With Apple Health, your watch's measured burn shows under it. Watch calorie estimates can be off by about a quarter, so it's a check, not the answer.</div>`};
  if(k==="goaldetail"){
    const g = S.goals, fg = g.formula || formulaGoal(), tot = goalTotal();
    if(!fg || !(tot>0)) return {t:"Your calorie goal", b:`<div class="irow">Add your sex, age, height, weight and activity on <b>Profile › About you</b>. Your goal is worked out from them, then checked against what you log and weigh.</div>`};
    const s2 = effSurplus(), xwG = dayWorkBurn(viewDate()); /* 2026.12.02-ad; 2026.12.04-c: a deficit too */
    /* 2026.12.08-b: unrounded before the 2 decimals (wDisp's 0.1 steps showed 0.35 as "0.40") */
    const proj = s2 ? "\u2248 " + sgnFix(wRaw(s2*7/3500), 2) + " " + wUnit() + "/week at this " + (s2>0 ? "surplus" : "deficit") : "At maintenance — no surplus";
    /* 2026.12.02-p: the three numbers as squares, the math folded */
    const kc = v => Math.round(v).toLocaleString()+"<small> kcal</small>";
    return {t:"Your calorie goal", b:
      uiCap(`<b>Your daily goal</b> is maintenance ${s2<0 ? "minus your deficit" : "plus your surplus"}, from your stats and weigh-ins.`+(xwG ? ` On a day you train, what Apple Health says you moved above a usual day is added between them (the orange stage on the dial).` : ``))
      + uiSqs([uiSq("Daily goal", kc(tot+xwG), null, xwG ? Math.round(tot).toLocaleString()+" + "+Math.round(xwG).toLocaleString()+" workout · "+proj : proj, {wide:true}),
               uiSq("Maintenance", kc(g.maintenance), null, "BMR \u00d7 "+fg.pal+" ("+esc(fg.tierLabel)+")"+(g.derived && g.derived.src==="formula+data" && g.formula ? " "+(g.maintenance>=g.formula.maintenance ? "+" : "\u2212")+Math.abs(Math.round(g.maintenance-g.formula.maintenance))+" from your data" : "")),
               s2<0 ? uiSq("Deficit", "\u2212"+kc(-s2), null, "under maintenance"+(goalFloored() ? ", held at the "+calFloor().toLocaleString()+" kcal floor" : ""))
                    : uiSq("Surplus", "+"+kc(s2), null, s2>0 ? "on top of maintenance" : "none: you're maintaining")]
               .concat(xwG ? [uiSq("Workout"+(viewDate()===todayStr() ? " today" : ""), "+"+kc(xwG), null, "Apple Health, above a usual day · tap the orange chip to leave it out", {wide:true})] : []))
      + uiFold("How it's worked out", "", `<div class="irow">BMR ${fg.bmr.toLocaleString()} \u00d7 ${fg.pal} (${fg.tierLabel}) at ${(+fg.weightLb).toLocaleString()} lb \u2014 ${fg.eq}.</div>
       <div class="irow">${g.calib !== false ? "With Adjust from my data on (Calorie Goal › How it's set), your last 3 weeks of fully logged days and weigh-ins correct it by up to ±400 kcal, but only when they add up. Otherwise it changes when your weight or stats change." : "Adjust from my data is off, so your food log doesn't move this number. It changes when your weight or stats change."}</div>`, false)};
  }
  if(k==="athlete" || k==="engine") return {t:"How your number works", b:
    `<div class="irow"><b>From your stats, nothing assumed.</b> Maintenance = your BMR × your activity multiplier. BMR is Mifflin-St Jeor from your sex, age, height and weight — or Katch-McArdle (lean mass) if you enter body fat. Until all five of sex, age, height, weight and activity are filled in, no number is shown at all.</div>
     <div class="irow"><b>Your weigh-ins keep it current.</b> The weight used is the average of your weigh-ins over the 7 days ending at your latest one, so one salty or dehydrated morning can't move your targets. Every new weigh-in recalculates everything right away. Night weigh-ins are kept separate and never move it.</div>
     <div class="irow"><b>Your age keeps up.</b> Age counts up each year from the day you entered it.</div>
     <div class="irow"><b>Your own data corrects it.</b> With Adjust from my data on (Calorie Goal › How it's set), your last 3 weeks of fully logged days and your weight trend show what you really burn. The more of it there is, the more it counts (up to 75%, never more than ±400 kcal), and a number that can't be true (less than your body burns at rest, or far above your stats) is never used. Off: the goal comes from your stats only.</div>
     <div class="irow"><b>Gain rate:</b> adds the surplus on top — rate × 500 kcal (so +1.5 lb/wk = +750). Maintain adds nothing.</div>
     <div class="irow"><b>Macros:</b> protein 2.2 g/kg of that same weight, fat 25% of the goal, carbs fill the rest (or your own split) — re-derived every time the goal changes.</div>`};
  /* 2026.09.22-h: Progress insight rows open their evidence here */
  if(k.indexOf("insight:")===0){
    const ik = k.slice(8);
    const map = {adh:insightAdherenceVsTrend, pro:insightProteinVsTrend, tired:insightWaterVsTired, train:insightTrainingWeek, bloat:insightSodiumVsBloat};
    const fn = map[ik];
    /* 2026.12.02-l: the correlation findings open too (they used to have no sheet) */
    const r = fn ? fn() : (ik.indexOf("corr-")===0 ? correlationInsights().find(x=>x.key===ik) : null);
    if(!r) return null;
    return {t: r.title, b: `<div class="irow">${esc(r.copy)}</div><details class="isrc"><summary>How it's worked out</summary><div class="irow">${r.ev}</div></details>`};
  }
  if(k==="activity") return {t:"Activity level", b:
    `<div class="irow">Your activity pick <b>is the multiplier</b> on your BMR: maintenance = BMR × 1.2 (Sedentary) up to × 1.9 (Extra active). It also sets your water target. Nothing is assumed — no goal is calculated until you pick one.</div>
     <div class="irow"><b>Sedentary:</b> little or no exercise. <b>Light:</b> exercise 1-3 times/week. <b>Moderate:</b> 4-5 times/week. <b>Active:</b> daily or intense 3-4 times/week. <b>Very active:</b> intense 6-7 times/week. <b>Extra active:</b> very intense daily, or a physical job.</div>`};
  if(k==="calorie") return {t:"Daily number", b:
    `<div class="irow">The big number is what to eat today: <b>maintenance</b> (your BMR × activity, from your stats and weigh-ins) <b>+ your surplus</b>. It is a check-in, not a target to beat — eat it and let the trend judge.</div>
     <div class="irow"><b>Maintain:</b> surplus 0 — eat at maintenance to hold your weight.</div>
     <div class="irow"><b>+0.5 / +1.0 / +1.5 lb/wk:</b> adds 250 / 500 / 750 kcal. Research (Helms 2023) puts useful muscle gain near 0.25-0.5% of body weight per week — bigger surpluses mostly add fat.</div>`};
  if(k==="macros") return {t:"Macros", b:
    `<div class="irow"><b>Protein:</b> muscle gains top out near <b>1.6 g/kg/day</b> (Morton 2018 meta-analysis); up to <b>2.2 g/kg</b> (1 g/lb) is the supported ceiling. No per-meal maximum — large protein meals are still used (Trommelen 2023); spread 0.3–0.4 g/kg across 3–5 meals.</div>
     <div class="irow"><b>Auto:</b> protein 2.2 g/kg of body weight, fat 25% of your calorie goal, carbs fill the rest — re-derived every time your goal changes.</div>`};
  if(k==="water"){
    const w = waterCalc();
    if(w.unset) return {t:"Water target", b:
    `<div class="irow"><b>Auto</b> needs your maintenance first — it is calculated from your stats on the Calorie Goal page.</div>
`};
    const pk = w.perKcal.toFixed(2).replace(/0+$/,"").replace(/\.$/,"");
    return {t:"Water target", b:
    uiCap(`<b>Auto</b> builds your water target from your maintenance calories.`)
    + uiSqs([uiSq("Target", waterFmt(w.target*8), null, w.target+" glasses a day"),
             uiSq("Built from", Math.round(w.tdee).toLocaleString()+"<small> kcal</small>", null, esc(String(w.tier))+" activity at "+pk+" mL/kcal")])
    + `<div class="irow"><b>The formula:</b> it follows the <b>IOM</b> guideline of ~1.0–1.2 mL per kcal of energy expenditure, with ~80% of total water assumed to come from fluids (IOM AI: 3.7 L men / 2.7 L women; EFSA: 2.5 L / 2.0 L).</div>
     <div class="irow"><b>From your log:</b> drinks you log as food count toward your water: milk, coffee and tea (they hydrate like water at normal amounts, Killer 2014), juice, shakes, soup and sports drinks. Alcohol doesn't count.</div>
     <div class="irow"><b>What raises it:</b> each fiber-supplement dose adds 8 oz (psyllium labels must say take it with a full glass, FDA); each alcoholic drink adds about 5 oz (alcohol makes you pee out ~10 mL per gram, Eggleton 1942); a day well above 100 g protein or 3,400 mg sodium adds water for your kidneys to clear the extra urea and salt (up to 32 oz).</div>
     <div class="irow"><b>Powders:</b> log protein powder, electrolytes, creatine or fiber and the water card offers one tap to count the water you mixed it in.</div>
     <div class="irow"><b>Creatine:</b> no extra water needed — controlled trials show creatine does <b>not</b> cause dehydration (ISSN, Kreider 2017). Vitamins and minerals don't change how much you need.</div>`};
  }
  if(k==="advanced") return {t:"Advanced", b:
    `<div class="irow"><b>Always on:</b> every weigh-in and every stats change recalculates maintenance, macros, water and nutrient targets together, immediately.</div>
     <div class="irow">BMR formulas are about ±10% for an individual — your weigh-in trend is the check. If the scale disagrees with your target for 2+ weeks, the Calorie Check on Progress offers a ±150 kcal adjustment for you to approve.</div>`};
  if(k==="scores" || k.indexOf("scores:")===0) return {t:"Day scores", b: scoreInfoHTML(k.split(":")[1])}; /* 2026.12.02-q: a dial arc opens its own tab */
  if(k==="adh") return {t:"Adherence", b: adhSectionHTML()};
  if(k==="fatigue") return {t:"Fatigue", b: fatigueSectionHTML()};
  if(k==="bloat") return {t:"Bloat", b: bloatSectionHTML()};
  if(k==="badges") return {t:"Food badges", b:
    `<div class="irow">A small tag under a food's name says what it's good for. Only the tags that fit show.</div>
     <div class="irow"><b>High protein</b>: 30%+ of its calories from protein, under 35% from fat, and 10 g+ a serving.</div>
     <div class="irow"><b>Calorie-dense</b>: 2.5+ kcal a gram (nuts, pizza, bars). Easy calories on a gain; easy to overshoot on a cut.</div>
     <div class="irow"><b>Fiber</b>: 3 g+ fiber per serving. Keeps you full and digestion moving.</div>`};
  if(k==="schedule") return {t:"Work schedule", b:
    `<div class="irow"><b>Settings › Work schedule</b> sets which weekdays are work days — tap a day to select it, flip the switch to mark it work or off. Meal times are learned <b>separately</b> for work days and days off, so your "usual lunch" follows the right schedule.</div>
     <div class="irow">Past meal times keep the schedule they were learned under. The Work day / Day off pill on the diary is a one-day override — it never changes the weekly schedule.</div>
     <div class="irow"><b>Overdue nudge:</b> when a meal runs 1.5+ hours past your usual time for that day type (with 5+ logged days behind it) and you haven't logged it yet, a quiet banner appears at the top of the diary.</div>`};
  if(k==="wtgoal") return {t:"Weight goal", b:
    `<div class="irow">The bar measures your run from the <b>starting point</b> (your weight when the goal was set) to the goal — the % is how much of that run is done.</div>
     <div class="irow">Pace comes from your weigh-ins (halves-by-date rate). Daily weight swings ±1–2%, so <b>2+ weeks</b> of entries smooths the noise — judge the trend, not any single day.</div>
     <div class="irow">A manual weight edit in Goals › Profile becomes today's weigh-in, so the goal bar always tracks the same number as Progress.</div>`};
  if(k==="milestone") return {t:"1-month milestone", b:
    `<div class="irow">${MS_EV||"Log weigh-ins and set your calorie goal and this explains the suggested milestone."}</div>`};
  if(k==="supps") return {t:"Supplement timing", b:
    `<div class="irow"><b>Only yours.</b> Fuel times the supplements and vitamins you've added. It never suggests a product you haven't saved.</div>
     <div class="irow"><b>Where each one goes:</b> your own choice (When to take, on the supplement) first; then your habit, if you've logged it at the same time 3+ times; then the research timing below. Iron, caffeine, casein and melatonin keep their research timing.</div>
     <div class="irow"><b>With meals:</b> the ones that need food ride along on that meal's ideas in Add food. Adding the meal logs them to Supplements.</div>
     <div class="irow"><b>From your data:</b> protein powder shows up when food leaves you 15 g or more short of your protein target today. For a vitamin or mineral, the plan tells you what share of your target your food gave over the last 7 days. Creatine shows how many of the last 7 days you took it.</div>
     <div class="irow"><b>The research:</b> creatine 3–5 g daily, retained more consistently with carbs and protein (ISSN 2017) · vitamin D peaked 32% higher with a fat-containing meal (Dawson-Hughes 2015; one 2013 study disagreed, so it's "with a meal") · fish oil with a meal that has fat · iron in the morning, away from calcium, dairy, coffee and tea, with vitamin C (Stoffel 2017) · calcium 500 mg or less at a time, with food · zinc with a meal if it upsets your stomach · magnesium in the evening, though the evidence that it helps sleep is weak (Mah & Pitre 2021) · no caffeine within 6 hours of bed (Drake 2013) · 40 g casein before bed raised overnight muscle building about 22% (Res 2012) · probiotics with or just before a meal (Tompkins 2011).</div>
     <div class="irow">This is timing help for what you already take, not medical advice. Check new supplements with a doctor or pharmacist, especially with medication.</div>`};
  if(k==="bmi") return {t:"BMI", b:
    `<div class="irow">${BMI_CTX||"Add your height and weight to see your BMI analysis."}</div>
     <div class="irow"><b>How it's worked out:</b> weight in kg ÷ height in m², with exact conversions (1 lb = 0.45359237 kg, 1 in = 2.54 cm). It uses your 7-day average weight, the same one your calorie goal uses, so one morning's water swing doesn't move it. The category is read from the rounded number you see.</div>
     <div class="irow"><b>Adults (20+):</b> under 18.5 underweight · 18.5–24.9 healthy · 25–29.9 overweight · 30+ obesity (classes 1/2/3 at 30, 35, 40), WHO and CDC. <b>Lower cut-offs</b> (Goals › Your stats): NICE NG246 sets overweight from 23 and obesity from 27.5 for South Asian, Chinese, other Asian, Middle Eastern, Black African and African-Caribbean family backgrounds.</div>
     <div class="irow"><b>Under 20:</b> CDC BMI-for-age percentiles for your age and sex (CDC 2000 growth-chart data): under the 5th underweight, 5th to under 85th healthy, 85th to under 95th overweight, 95th and up obesity.</div>
     <div class="irow"><b>65 and over:</b> in a meta-analysis of 32 studies (Winter et al., 2014), mortality rose below BMI 23, and BMI 25–29.9 wasn't linked with higher risk.</div>
     <div class="irow"><b>What BMI can't see:</b> muscle vs fat. The AMA (2023) calls BMI alone an imperfect measure for one person. Add your waist and the card shows waist-to-height (NICE: 0.4–0.49 healthy, 0.5–0.59 increased risk, 0.6+ further increased; "keep your waist under half your height"), body fat estimated as relative fat mass (Woolcott & Bergman 2018: 64 − 20 × height ÷ waist, +12 for women, which tracked DXA scans better than BMI), lean mass and FFMI (Kouri 1995). A body-fat % you enter yourself always wins over the estimate.</div>
     <div class="irow"><b>Protein above BMI 30:</b> grams per kg of total weight overshoot when much of it is fat, so your protein target uses your weight at BMI 30 instead, unless your waist is under half your height.</div>`};
  if(k==="calcheck") return {t:"How this checks your target", b:
    `<div class="irow">Needs <b>4+ weigh-ins spanning 2+ weeks</b> in the last 4 weeks. It splits that span into halves by date and compares the average weight of each half, which gives your real %/week against the target band (0.25–0.5%/week for lean gains, Iraki et al. 2019). A one-off reading more than 5% off its neighbours is left out.</div>
     <div class="irow">With <b>Adjust from my data</b> on (Calorie Goal), your goal follows your log and weigh-ins every day, so there's nothing to apply here. With it off, Fuel can nudge your surplus ±150 kcal when you're clearly off target, at most once every 3 weeks and only with your tap.</div>`};
  if(k==="waterinfo" && typeof drinksInfo==="function") return drinksInfo(); /* 2026.12.04-f: Drinks, with today's numbers */
  if(k==="waterinfo") return {t:"Water target", b:
    `<div class="irow"><b>Auto</b> builds your target from maintenance + activity (<b>IOM 1.0–1.5 mL/kcal</b>) — that's the glasses count next to the title. Tap a bottle to log it.</div>
     <div class="irow"><b>Counts toward it:</b> your bottles plus drinks you log as food (milk, coffee, tea, juice, shakes, soup). Coffee hydrates like water at normal amounts (Killer 2014). Alcohol doesn't count.</div>
     <div class="irow"><b>Raises it today:</b> 8 oz per fiber-supplement dose or supplement flagged <b>"needs extra water"</b> (FDA psyllium label rule), about 5 oz per alcoholic drink (Eggleton 1942), and a high-protein or salty day (up to 32 oz) so your kidneys can clear the extra urea and salt. Creatine needs no extra water (ISSN 2017). Open the water card to see today's breakdown.</div>`};
  if(k==="streakinfo") return {t:"Streaks", b:
    `<div class="irow">Tap a circle to set the <b>last day</b> you vaped or drank — the count is full days since that date, figured from the real calendar.</div>
     <div class="irow">The ring <b>fills toward 30 days clean</b> — its color blends smoothly through the phases as you build the streak: <b style="color:${tc("#c02c33")}">red</b> → <b style="color:${tc("#a5470f")}">orange</b> → <b style="color:${tc("#8a5d00")}">yellow</b> → <b style="color:${tc("#5a7d1a")}">yellow-green</b> → <b style="color:${tc("#0e7a4a")}">green</b> (nicotine) or <b style="color:${tc("#5a7d1a")}">yellow-green</b> → <b style="color:${tc("#0e7a4a")}">green</b> → <b style="color:${tc("#0a5c37")}">deep green</b> (alcohol).</div>
     <div class="irow">Started one by mistake, or slipped? <b>Reset</b> stops that streak and clears it. Tap its circle to start again.</div>
     <div class="slipline"><b>Nicotine</b><button class="slipbtn" data-slip="nicotine">Reset</button></div>
     <div class="slipline"><b>Alcohol</b><button class="slipbtn" data-slip="alcohol">Reset</button></div>`};
  if(k==="nicphase") return {t:"Nicotine phases", b:
    `<div class="irow phrow"><span class="pdot" style="background:#e8484d"></span><span><b>The first 3 days · Peak withdrawal</b><span>Nicotine fully leaves your body (~72h). Cravings hit hardest around day 2–3 — the worst of it, and the shortest part (Cleveland Clinic; NCI).</span></span></div>
     <div class="irow phrow"><span class="pdot" style="background:#ed7d27"></span><span><b>Days 4–14 · Easing off</b><span>Physical symptoms fade over 1–2 weeks. Cravings still come in waves, but each one passes in minutes whether you act on it or not.</span></span></div>
     <div class="irow phrow"><span class="pdot" style="background:#f2b200"></span><span><b>Days 15–30 · Rewiring</b><span>Most symptoms gone. Your brain is relearning routines — coffee, breaks, stress — without nicotine.</span></span></div>
     <div class="irow phrow"><span class="pdot" style="background:#22b573"></span><span><b>Day 31+ · New normal</b><span>Cravings rare and brief. Sleep looks like a never-smoker's again. Typical timeline — everyone differs.</span></span></div>`};
  if(k==="alcphase") return {t:"Alcohol phases", b:
    `<div class="irow phrow"><span class="pdot" style="background:#e8484d"></span><span><b>The first 2 days · Clearing out</b><span>Hangover fades as your body clears the alcohol and rehydrates. Rough, but it's short.</span></span></div>
     <div class="irow phrow"><span class="pdot" style="background:#ed7d27"></span><span><b>Days 3–7 · Recalibrating</b><span>Sleep architecture resets — vivid dreams are normal (REM rebound). Digestion and hydration settle.</span></span></div>
     <div class="irow phrow"><span class="pdot" style="background:#f2b200"></span><span><b>Days 8–30 · Repairing</b><span>Sleep quality climbs, liver fat drops, skin clears, energy steadies. Mornings start feeling different.</span></span></div>
     <div class="irow phrow"><span class="pdot" style="background:#22b573"></span><span><b>Day 31+ · Thriving</b><span>Blood pressure eases down. Clear mornings become the baseline, not the exception. Typical timeline — everyone differs.</span></span></div>`};
  if(k==="quitnic") return {t:"Nicotine phases", b:
    `<div class="irow phrow"><span class="pdot" style="background:#e8484d"></span><span><b>First 24 hours · Onset</b><span>Blood nicotine halves in ~2 hours; heart rate and blood pressure begin settling. First urges within 1–2 hours.</span></span></div>
     <div class="irow phrow"><span class="pdot" style="background:#ed7d27"></span><span><b>Days 2–3 · The Peak</b><span>Strongest cravings; nicotine fully clears by ~72h. Day 3 is widely the single hardest day.</span></span></div>
     <div class="irow phrow"><span class="pdot" style="background:#f2b200"></span><span><b>Days 4–7 · Wind-down</b><span>Cravings shorter and less frequent. Watch the day 7–8 overconfidence trap (“just one”).</span></span></div>
     <div class="irow phrow"><span class="pdot" style="background:#8ab43c"></span><span><b>Weeks 2–4 · Easing</b><span>Physical symptoms mostly gone; circulation matches a nonsmoker by 2 weeks. Week 3 is the thought-trigger danger zone.</span></span></div>
     <div class="irow phrow"><span class="pdot" style="background:#22b573"></span><span><b>Days 30–90 · Consolidation</b><span>Rare, brief cue-triggered cravings. Dopamine function normalizes by ~3 months. Month-3 “blahs” can ambush.</span></span></div>
     <div class="irow">Full detail per phase lives in <b>Quit tracker › Timeline</b>.</div>`};
  if(k==="quitlung") return {t:"Lung healing", b:
    `<div class="irow">Your lungs' progress toward fully healed — the small ring on your nicotine circle. 100% = 90 days: lung function substantially recovered, cilia restored.</div>
     <div class="irow phrow"><span class="pdot" style="background:#ea5d3e"></span><span><b>12 hours · 10%</b><span>Carbon monoxide back to normal.</span></span></div>
     <div class="irow phrow"><span class="pdot" style="background:#ec722e"></span><span><b>3 days · 20%</b><span>Cilia starting to regrow; breathing eases.</span></span></div>
     <div class="irow phrow"><span class="pdot" style="background:#f09d0f"></span><span><b>2 weeks · 40%</b><span>Lung function measurably improving.</span></span></div>
     <div class="irow phrow"><span class="pdot" style="background:#c8b317"></span><span><b>1 month · 60%</b><span>Healing well underway.</span></span></div>
     <div class="irow phrow"><span class="pdot" style="background:#8ab43a"></span><span><b>6 weeks · 75%</b><span>Coughing and wheezing fading.</span></span></div>
     <div class="irow phrow"><span class="pdot" style="background:#54b457"></span><span><b>2 months · 88%</b><span>Almost there.</span></span></div>
     <div class="irow phrow"><span class="pdot" style="background:#22b573"></span><span><b>90 days · 100%</b><span>Lung function substantially recovered, cilia restored. Typical timeline — everyone differs.</span></span></div>`};
  if(k==="quitliver") return {t:"Liver healing", b:
    `<div class="irow">Your liver's progress toward fully healed — the small ring on your alcohol circle. For a social drinker: 100% = 90 days.</div>
     <div class="irow phrow"><span class="pdot" style="background:#ea5d3e"></span><span><b>Day 1 · 10%</b><span>Liver inflammation dropping; body rehydrating.</span></span></div>
     <div class="irow phrow"><span class="pdot" style="background:#ed7d26"></span><span><b>Day 7 · 25%</b><span>Sleep improving; mornings getting better.</span></span></div>
     <div class="irow phrow"><span class="pdot" style="background:#f1a708"></span><span><b>Day 14 · 45%</b><span>Liver enzymes normalizing.</span></span></div>
     <div class="irow phrow"><span class="pdot" style="background:#b4b323"></span><span><b>Day 30 · 65%</b><span>Liver fat down; weight dropping.</span></span></div>
     <div class="irow phrow"><span class="pdot" style="background:#75b445"></span><span><b>Day 42 · 80%</b><span>Repair well underway.</span></span></div>
     <div class="irow phrow"><span class="pdot" style="background:#22b573"></span><span><b>Day 90 · 100%</b><span>Liver substantially repaired. Typical timeline — everyone differs.</span></span></div>`};
  if(k==="quitalc") return {t:"Alcohol-free phases", b:
    `<div class="irow phrow"><span class="pdot" style="background:#8ab43c"></span><span><b>Days 1–7 · Reset</b><span>Liver inflammation drops within 24h; body rehydrates. Sleep briefly unsettled, then better mornings.</span></span></div>
     <div class="irow phrow"><span class="pdot" style="background:#22b573"></span><span><b>Days 8–30 · Visible repair</b><span>REM sleep normalizes; liver enzymes normalize ~2 weeks; sharper thinking ~18 days. One month off: weight −1.5%, insulin resistance −25.9% (Mehta 2018).</span></span></div>
     <div class="irow phrow"><span class="pdot" style="background:#0e7a4a"></span><span><b>Days 31–90 · Deep healing</b><span>Deeper sleep, steadier energy, dopamine systems recover, fatty liver keeps reversing.</span></span></div>
     <div class="irow">Full detail per phase lives in <b>Quit tracker › Timeline</b>.</div>`};
  if(k==="nutrients") return {t:"Nutrient targets", b:
    `<div class="irow">Combined from everything logged today. Tap a nutrient to set your own daily target.</div>
     <div class="irow"><b>No targets until your profile is complete</b> (Profile › About you). Then every vitamin and mineral uses the official <b>RDA or AI for your sex and age</b> (NIH / NASEM Dietary Reference Intakes, adults 19+).</div>
     <div class="irow"><b>From your goal:</b> fiber is 14 g per 1,000 kcal; saturated fat and added sugars are capped at 10% of your calorie goal each (Dietary Guidelines 2020–2025). <b>Potassium</b> uses the NASEM 2019 adequate intake, <b>sodium</b> the 2,300 mg limit.</div>
     <div class="irow">A target you set yourself always wins. "Reset to FDA defaults" clears your own targets and goes back to these personal ones.</div>`};
  if(k==="energy") return {t:"Energy check-in", b:
    `<div class="irow">One tap a day: pick the face that fits, from <b>Sick</b> to <b>Great</b>. The tile then reads "Energy 4". Tap the same face again to clear it.</div>
     <div class="irow"><b>Sick</b> is the one face that changes your day, and only the day you pick it. Meal ideas and the Foods day plan lean to soup, broth and easy foods from your own foods, and fried, spicy and fizzy foods and alcohol drop out. Your surplus waits (the goal is your maintenance), water goes up, and "lunch is overdue" stays quiet.</div>
     <div class="irow">Why: fluids come first when you're ill (NHS flu advice), then normal food as you can manage it. The strict BRAT diet is no longer advised, and fried and sugary foods are the ones to skip. A fever raises fluid needs about 10–12% per °C. Chicken soup has a mild anti-inflammatory effect in the lab (Rennard 2000), and honey eases cough (Abuelgasim 2021).</div>
     <div class="irow">This is the <b>only logged energy series</b>: next-day energy correlations run on these check-ins, never on the computed tired model. After a few weeks of daily taps, Progress insights can show what moves your next-day energy.</div>
     <div class="irow">Why faces: a face mood scale matched a slider (r = 0.97) and people preferred it, and an emoji pain scale agreed with 0–10 numbers (κ 0.84).</div>`};
  if(k==="medals") return {t:"Medals", b:
    uiCap(`Three new medals every day: one easy, one medium and one hard, picked by the date. Earn all three in a day and they merge into the <b>Daily Crown</b>, which you can earn again every day.`)
    + uiFacts([
      "Lifetime medals — streaks, all-time totals and firsts are checked in the background and land in your case when you get there.",
      "The ring — a medal you haven't earned fills its ring in your theme colour as you get close. Next up in the case lists the nearest.",
      "Metals — Common is bronze, Uncommon silver, Rare gold, Epic amethyst and Legendary obsidian with a prism rim.",
      "Where — Profile › Tools › Medals, or tap today's medals at the top of the diary. Tap any medal for its details and tiers."])
    + uiSrc(`Visible progress keeps people going: effort speeds up as a goal gets closer (Kivetz, Urminsky & Zheng 2006, goal-gradient), and progress already made raises completion (Nunes & Drèze 2006, endowed progress). Rarities are metals rather than green, blue and purple so that green keeps meaning "good" everywhere else in the app.`)};
  if(k==="snapshots") return {t:"Automatic snapshots", b:
    `<div class="irow">One best-effort snapshot of your data is saved each day you log something, under a separate storage key.</div>
     <div class="irow">Snapshots stay under ~4 MB total and silently skip before they can ever crowd out your real data — they protect against <b>in-app data corruption</b>, not a lost phone or cleared browser data.</div>
     <div class="irow">For a real off-phone backup, use <b>Settings › Export my data (JSON)</b> and keep the file somewhere safe.</div>`};
  if(k==="health") return {t:"Health data", b:
    `<div class="irow"><b>How:</b> in the Health app, tap your picture › Export All Health Data, then import the file here. It stays on this phone; nothing is uploaded. Import again to update.</div>
     <div class="irow"><b>What it feeds:</b> workouts, sleep, HRV and resting heart rate go to your diary's Workout panel and Recovery score; birthday, height, weigh-ins and body fat can update your goal (nothing changes until you tap Update).</div>
     <div class="irow ikeep"><b>Not medical advice.</b> It spots patterns; it can't diagnose. Chest pain, fainting or severe shortness of breath: call emergency services.</div>
     <details class="isrc"><summary>More about your data</summary>
     <div class="irow"><b>Kept:</b> one small summary per day, the last 400 days; it's included in Export data. <b>Count data from</b> starts where your watch data turns steady, so older, patchy readings don't skew your averages. You can move it yourself.</div>
     <div class="irow"><b>Activity level:</b> your watch measures it (total burn ÷ resting burn), and one tap sets it.</div>
     <div class="irow"><b>Heart check</b> compares your last 7 days with your own normal (the earlier days you count), the way Apple's Vitals app does, plus a few fixed lines: resting heart rate 60–100 bpm (American Heart Association), blood oxygen 95–100%, and heart rate recovery over 12 bpm. It also lists the high, low and irregular rhythm alerts your Apple Watch raised.</div>
     <div class="irow"><b>Seen in your data:</b> heart flags point at drinks from your diary and sleep and training from your watch; the fatigue explainer shows your watch's sleep.</div></details>`};
  if(k==="insights") return {t:"Progress insights", b:
    `<div class="irow">Correlation-style readouts from your own log — adherence vs weight trend, protein vs trend, water vs tiredness, training weeks, sodium vs bloat.</div>
     <div class="irow">They need a few weeks of consistent logging before they say anything useful, and they're <b>estimates, not medical advice</b> — sleep, stress, and illness matter too, and the app can't see those.</div>`};
}
function openInfo(k){
  const c = infoContent(k); if(!c) return;
  document.querySelectorAll(".sheet.open").forEach(x=>x.classList.remove("open")); /* 2026.10.09-h: never open under another sheet */
  document.getElementById("infoTitle").textContent = c.t;
  const body = document.getElementById("infoBody");
  body.innerHTML = c.b;
  infoOrganize(body);
  infoFoldSources(body);
  document.getElementById("infoSheet").classList.add("open");
}
/* 2026.12.02-p: a sheet of paragraphs reads like the Training sheet. The lead line stays; each
   "Label: detail" paragraph folds under its label, so the sheet opens as a short list of topics.
   Rows with controls, and rows marked .ikeep (safety notes), stay open. */
function infoOrganize(body){
  if(!body || body.querySelector(".wotiles, .wofold")) return;
  const rows = [...body.children].filter(el=>el.classList && el.classList.contains("irow") && !el.classList.contains("phrow"));
  if(rows.length<3 && !body.querySelector(".wosqs")) return;
  rows.forEach(el=>{
    if(el===body.firstElementChild || el.classList.contains("ikeep") || el.querySelector("button, input, select, textarea, svg, canvas")) return;
    const b = el.firstElementChild, first = el.firstChild;
    if(!b || b.tagName!=="B" || el.querySelectorAll("b").length>2) return;
    if(first!==b && !(first.nodeType===3 && !first.textContent.trim() && first.nextSibling===b)) return;
    const lbl = b.textContent.trim();
    if(!/[:.]$/.test(lbl) || lbl.length>48) return;
    if(el.textContent.trim().length - lbl.length < 20) return;
    b.remove();
    const t = el.firstChild;
    if(t && t.nodeType===3){ t.textContent = t.textContent.replace(/^\s+/, ""); t.textContent = t.textContent.charAt(0).toUpperCase()+t.textContent.slice(1); }
    const d = document.createElement("details"); d.className = "wofold ifold";
    d.innerHTML = `<summary><span>${esc(lbl.replace(/[:.]$/, ""))}</span></summary><div class="wofold-b"></div>`;
    el.replaceWith(d);
    d.querySelector(".wofold-b").appendChild(el);
  });
}
/* 2026.12.02-l: every sheet leads with what it means for you and your numbers; paragraphs
   that cite research fold into one "Research and sources" link at the bottom. The first
   paragraph always stays, so a sheet is never empty up top. */
const INFO_CITE = /\bet al\.|\([^()]*\b(19|20)\d\d[a-z]?\)|\b(ISSN|NSCA|ACSM|WHO|NICE|CDC|AASM|USDA|FDA|EFSA|NIH|IOM|NHANES|Compendium)\b[^.]*\b(19|20)\d\d\b/;
function infoFoldSources(body){
  if(!body || body.querySelector("details.isrc")) return;
  const rows = [...body.children].filter(el=>el.classList && el.classList.contains("irow"));
  const cite = rows.filter(el=>el!==body.firstElementChild && !el.querySelector("button, input, select, textarea, svg, canvas, .bar, [data-x]") && INFO_CITE.test(el.textContent));
  if(!cite.length) return;
  const d = document.createElement("details"); d.className = "isrc";
  d.innerHTML = "<summary>Research and sources</summary>";
  cite.forEach(el=>d.appendChild(el));
  body.appendChild(d);
}
/* collapsible goal sections: tap the header to fold; open state persists */
document.querySelectorAll("#view-goals .gsec").forEach(s=>{
  s.querySelector(".ghead").onclick=()=>{
    s.classList.toggle("closed");
    try{
      const open=[...document.querySelectorAll("#view-goals .gsec:not(.closed)")].map(x=>x.id);
      localStorage.setItem("fuel_goals_secs", JSON.stringify(open));
    }catch(e){}
  };
});
try{
  const gsOpen=JSON.parse(localStorage.getItem("fuel_goals_secs")||"null");
  if(Array.isArray(gsOpen)) document.querySelectorAll("#view-goals .gsec").forEach(s=>s.classList.toggle("closed", !gsOpen.includes(s.id)));
}catch(e){}
/* ============ INFORMATION INDEX (2026.09.24-f) ============
   Every explainer lives in infoContent(); this index groups them so the app
   surface stays clean of paragraphs. ⓘ buttons next to main titles land here. */
const INFO_CATS = [
  {id:"diary",    label:"Diary & logging",  keys:["waterinfo","streakinfo","nicphase","alcphase","energy","scores","training","badges","schedule"]},
  {id:"goals",    label:"Goals & targets",  keys:["activity","calorie","macros","water","advanced"]},
  {id:"progress", label:"Progress & insights", keys:["wtgoal","milestone","bmi","calcheck","insights"]},
  {id:"nutrients",label:"Nutrients",        keys:["nutrients"]},
  {id:"medals",   label:"Medals",           keys:["medals"]},
  {id:"health",   label:"Health data",      keys:["health"]},
  {id:"data",     label:"Data & backups",   keys:["snapshots"]},
];
let infoCat = "diary";
function renderInfo(cat){
  if(cat) infoCat = cat;
  const catsEl = document.getElementById("infoCats");
  if(!catsEl) return;
  catsEl.innerHTML = INFO_CATS.map(c=>`<button class="icat${c.id===infoCat?" sel":""}" data-cat="${c.id}">${esc(c.label)}</button>`).join("");
  catsEl.querySelectorAll(".icat").forEach(b=>b.onclick=()=>renderInfo(b.dataset.cat));
  const c = INFO_CATS.find(x=>x.id===infoCat) || INFO_CATS[0];
  document.getElementById("infoListLabel").textContent = c.label;
  const list = document.getElementById("infoList");
  list.innerHTML = "";
  c.keys.forEach(k=>{
    let entry = null;
    try{ entry = infoContent(k); }catch(e){ entry = null; }
    if(!entry) return;
    const b = document.createElement("button");
    b.className = "irow2";
    b.innerHTML = `<span>${esc(entry.t)}</span><span class="chev2">›</span>`;
    b.onclick = ()=>openInfo(k);
    list.appendChild(b);
  });
}
/* ⓘ next to a main title guides here, at the matching category */
function gotoInfoCat(cat){ infoCat = cat; showView("info"); }
document.getElementById("infoRow").onclick = ()=>gotoInfoCat("diary");
document.getElementById("infoBack").onclick = ()=>showView(viewReturn);
document.getElementById("diaryInfo").onclick = ()=>gotoInfoCat("diary");
document.getElementById("analysisInfo").onclick = ()=>gotoInfoCat("diary");
document.getElementById("progressInfo").onclick = ()=>gotoInfoCat("progress");
document.getElementById("goalsInfo").onclick = ()=>openInfo("goaldetail");
document.getElementById("energyInfo").onclick = ()=>openInfo("energy");
document.getElementById("snapInfo").onclick = ()=>openInfo("snapshots");
document.getElementById("medalCaseInfo").onclick = ()=>gotoInfoCat("medals");
function addDays(ds, n){ const d = new Date(ds+"T12:00:00"); d.setDate(d.getDate()+n); return dstr(d); }
function trainDay(ds){
  const t = S.training || (S.training = {sched:{}, done:{}});
  const wd = new Date(ds+"T12:00:00").getDay();
  const dn = t.done[ds];
  if(dn) return {train:true, split:dn.split, done:true};
  /* 2026.12.02-i: a day with a logged workout or an Apple Health workout is a training day */
  if(typeof woDayHas==="function" && woDayHas(ds)) return {train:true, split:"", done:true};
  const plan = t.sched[wd];
  if(plan) return {train:true, split:plan.split, done:false};
  return {train:false};
}
/* deload tracking: consecutive weeks (Sun-start) with 4+ completed sessions */
/* ============ MUSCLE GAIN ESTIMATE ============
   Only a scan (DEXA etc.) truly measures muscle, so this is an honest estimate: weight gained x an
   estimated lean share.
   2026.12.06-j: training sets the lean share, because the research says it does. Overfeeding alone
   puts on about 2 lb of fat for every 1 lb of lean (Forbes 1986; Bray 2012), so with no workouts
   logged the share starts at 30%; 1-2 sessions a week, 45%; 3+, 55%. Protein at 1.6 g/kg or more
   (Morton 2018) adds 10 points when you train (5 when you don't). A surplus within 15% of maintenance
   adds 5; past 25% takes 10 away. Clamped to [0.20, 0.70]. It used to start at 45% and reach 65%
   with no training at all. The surplus is measured against each day's maintenance (it read the
   goal, so a lean bulk eaten exactly showed "surplus 0%"), and one-off scale readings stay out, as
   everywhere else (goodWeights).
   Realistic beginner rate: ~0.5-1.5 lb muscle/month (Aragon/Helms models). */
function muscleStats(){
  const ws = goodWeights().good;
  if(ws.length < 4) return {ok:false, why:"Log your weight for 2+ weeks (at least 4 weigh-ins) and this estimates muscle gained from your logged food, protein, and training."};
  const T = p => new Date(p.d+"T12:00:00").getTime();
  const spanD = Math.round((T(ws[ws.length-1])-T(ws[0]))/86400000);
  if(spanD < 14) return {ok:false, why:"Need weigh-ins spanning 2+ weeks ("+spanD+"d so far). Daily weight swings ±1–2%, so 2–3 weeks reveals the real trend."};
  const mid = (T(ws[0])+T(ws[ws.length-1]))/2;
  const early = ws.filter(p=>T(p)<=mid), recent = ws.filter(p=>T(p)>mid);
  if(early.length<2 || recent.length<2) return {ok:false, why:"Log a couple more weigh-ins spread across the 2 weeks so both halves have data."};
  const avgW = a => a.reduce((x,p)=>x+p.w,0)/a.length, avgT = a => a.reduce((x,p)=>x+T(p),0)/a.length;
  const dW = avgW(recent)-avgW(early), weeks = (avgT(recent)-avgT(early))/86400000/7, wAvg = (avgW(early)+avgW(recent))/2;
  /* logged food over the span, against each day's own maintenance */
  let sur = 0, mSum = 0, prot = 0, n = 0;
  for(let i=0;i<=spanD;i++){ const ds = addDays(ws[0].d, i), t = totals(ds), m = dayMaint(ds);
    if(t.cal>0 && m>0){ n++; sur += t.cal-m; mSum += m; prot += t.p; } }
  const avgSurPct = n && mSum>0 ? sur/mSum*100 : 0;
  const protPerKg = (n && wAvg>0) ? (prot/n)/(wAvg/2.20462) : 0;
  let sess = 0;
  for(let i=0;i<=spanD;i++) if(trainDay(addDays(ws[0].d, i)).done) sess++; /* 2026.12.02-i: Workout panel + Apple Health */
  const sessWk = weeks>0 ? sess/(spanD/7) : 0;
  let lean = sessWk>=3 ? 0.55 : sessWk>=1 ? 0.45 : 0.30;
  if(protPerKg>=1.6) lean += sessWk>=1 ? 0.10 : 0.05;
  if(avgSurPct>0 && avgSurPct<=15) lean += 0.05;
  else if(avgSurPct>25) lean -= 0.10;
  lean = Math.min(0.70, Math.max(0.20, lean));
  const muscle = Math.max(0, dW)*lean;
  return {ok:true, dW, weeks, muscle, fat:Math.max(0,dW)-muscle, lean, avgSurPct, protPerKg, sessWk, n, rateMo: weeks>0 ? muscle/weeks*4.33 : 0};
}
function paintMuscle(){
  const ring = document.getElementById("muscleArc"), num = document.getElementById("muscleNum"), out = document.getElementById("muscleOut");
  const goal = S.goals.muscleGoal||0; /* blank slate: honest zero, no hidden 4 lb default */
  const wu = wUnit();
  const wd = v => wDisp(v).toFixed(1);
  const mu = document.getElementById("muscleUnit"); if(mu) mu.textContent = wu+" muscle"; /* 2026.12.10-c: said "lb" under a kg number */
  document.getElementById("muscleGoalLbl").textContent = goal>0 ? wd(goal)+" "+wu : "Set goal";
  const mrv = document.getElementById("muscleRowVal"), mrg = document.getElementById("muscleRowGoal");
  if(mrv) mrv.textContent = "–";
  if(mrg) mrg.textContent = goal>0 ? "Goal "+wd(goal)+" "+wu : "Estimated gain — set a goal";
  const C = 2*Math.PI*52, st = muscleStats();
  if(!st.ok){ ring.setAttribute("stroke-dasharray","0 "+C); num.textContent = "–"; out.textContent = st.why; return; }
  ring.setAttribute("stroke-dasharray", (goal>0?Math.min(1,st.muscle/goal)*C:0)+" "+C);
  num.textContent = wd(st.muscle);
  if(mrv) mrv.textContent = wd(st.muscle)+" "+wu;
  const f1 = v => sgnFix(wDisp(v));
  let h = "Scale: <b>"+f1(st.dW)+" "+wu+"</b> over "+Math.max(2,Math.round(st.weeks))+" wks<br>";
  h += "Est. muscle: <b>"+f1(st.muscle)+" "+wu+"</b> · est. fat: "+wd(st.fat)+" "+wu+"<br>";
  h += "<span style=\"color:var(--muted)\">Lean share "+Math.round(st.lean*100)+"% — surplus "+st.avgSurPct.toFixed(0)+"%, protein "+st.protPerKg.toFixed(1)+" g/kg, "+st.sessWk.toFixed(1)+" sessions/wk.</span><br>";
  if(st.rateMo>0){
    if(goal<=0){ h += "Set a muscle goal above to track against it."; }
    else {
      const eta = st.muscle<goal ? Math.ceil((goal-st.muscle)/(st.rateMo/4.33)) : 0;
      h += st.muscle>=goal ? "<b style=\"color:var(--green)\">Goal hit.</b> Set a bigger one."
        : "Pace: <b>"+wd(st.rateMo)+" "+wu+"/mo</b> — realistic for a beginner is "+wd(0.5)+"–"+wd(1.5)+" "+wu+"/mo."+(eta>0?" At this pace the goal lands in ~"+eta+" wk"+(eta>1?"s":"")+".":"");
    }
  } else h += "Not gaining yet — the scale has to move up first.";
  out.innerHTML = h;
}
function openMuscleInfo(){
  document.getElementById("infoTitle").textContent = "Muscle estimate";
  document.getElementById("infoBody").innerHTML =
    `<div class="irow"><b>An honest estimate, not a measurement.</b><br><span style="color:var(--muted)">Only DEXA or similar truly measures muscle. This takes your scale trend and multiplies it by an estimated lean share.</span></div>`+
    `<div class="irow"><b>Training sets the lean share.</b><br><span style="color:var(--muted)">Eating more without lifting adds about 2 lb of fat for every 1 lb of lean (Forbes 1986, Bray 2012), so with no workouts logged it's 30%. 1–2 sessions a week: 45%. 3 or more: 55%.</span></div>`+
    `<div class="irow"><b>Then protein and the size of your surplus.</b><br><span style="color:var(--muted)">Protein at 1.6 g/kg a day or more (Morton et al. 2018) adds 10 points when you train. A surplus within 15% of maintenance adds 5; more than 25% over takes 10 away. It stays between 20% and 70%.</span></div>`+
    `<div class="irow"><b>Realistic pace: 0.5–1.5 lb/month</b><br><span style="color:var(--muted)">for a beginner (Aragon/Helms models). No hidden default — set your own goal with the button above (4 lb is about 3–4 months of solid beginner gains). Weigh-ins are the real answer.</span></div>`;
  document.getElementById("infoSheet").classList.add("open");
}
const MEDAL_DEFS = [
  {id:"silver", name:"Silver", color:"#a9b0c2", desc:"Hit your maintenance calories for the day."},
  {id:"bronze", name:"Bronze", color:"#cd7f32", desc:"Log all three meals: breakfast, lunch, and dinner."},
  {id:"gold", name:"Gold", color:"#f2b705", desc:"Hit your full daily target — maintenance plus surplus."},
  {id:"maxdiamond", name:"Max Diamond", color:"#5ec8f2", chroma:true, desc:"Go 1% over your 100% daily goal. All medals combine into one diamond award."}
];

/* ================= MEDAL COLLECTION SYSTEM (2026.09.24) =================
   Research-backed design — variable rewards, streaks + loss aversion,
   visible progress, collection/completionism, tiered rarity, PRs vs self:
   - 100+ medals in 5 rarity tiers (Common -> Legendary). Still called medals.
   - Every day gets 3 featured daily medals, seeded by date so they're
     different each day. Earn all 3 -> they merge into the Daily Crown.
   - Lifetime medals (streaks, volumes, firsts) are always being chased in
     the background. Everything earned lands in the medal case on the profile.
   2026.12.03-d, the same goals in the app's current look:
   - A medal is a seal: a scalloped rim and a round face in its rarity's metal
     (Common bronze, Uncommon silver, Rare gold, Epic amethyst, Legendary obsidian
     with a prism rim), a white glyph and one soft sheen. Metals rather than green,
     blue and purple, so green keeps meaning "good" everywhere else in the app.
     No pulses, glints or spinning rings: the only motion is the pop when you earn one.
   - A medal you haven't earned is a grey socket whose ring fills in your theme colour
     as you get close (lifetime medals and today's three), like every other progress
     bar in the app. Visible progress keeps people going: effort speeds up as a goal
     nears (Kivetz, Urminsky & Zheng 2006) and progress already made raises completion
     (Nunes & Drèze 2006).
   - Sheets use the app's one layout: a line on what it means, squares, cards.
   ========================================================================= */
const RARITY = {
  common:   {label:"Common",    metal:"Bronze",   ink:"#8a4a1f", bar:"#c27a43", rim:["#f4c99d","#b2652f"], face:["#c47a40","#6f3514"]},
  uncommon: {label:"Uncommon",  metal:"Silver",   ink:"#535e70", bar:"#8e98a8", rim:["#ffffff","#c2c8d2"], face:["#a9b2c0","#626c80"]},
  rare:     {label:"Rare",      metal:"Gold",     ink:"#7f5200", bar:"#e2a51f", rim:["#fff2c6","#efb52e"], face:["#e0a11b","#8f5c00"]},
  epic:     {label:"Epic",      metal:"Amethyst", ink:"#6237c8", bar:"#8b5cf0", rim:["#ece1ff","#a27af3"], face:["#9466f2","#5329b8"]},
  legendary:{label:"Legendary", metal:"Obsidian", ink:"#1b1b1f", bar:"#1b1b1f", rim:["#ffe8a8","#ffb3cf","#c2b5ff","#99e2ff"], face:["#3b3e4d","#0f1016"]},
};
const RORDER = ["common","uncommon","rare","epic","legendary"];
/* 24x24 glyphs for the medal faces (no emoji in app UI). 2026.12.03-d: drawn in currentColor, so a
   glyph is white on a metal face and grey in an empty socket (the old hard-coded white strokes
   vanished on the pale "not earned" disc: an unearned target showed as a lone dot) */
const GLYPHS = {
  target:'<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.6"/><circle cx="12" cy="12" r="4.6" fill="none" stroke="currentColor" stroke-width="2.6"/><circle cx="12" cy="12" r="1.9"/>',
  bolt:'<path d="M13.5 2 5.5 13.5h5L10 22l8.5-11.5h-5.5z"/>',
  bowl:'<path d="M3.5 12.5h17c0 4.8-3.8 8-8.5 8s-8.5-3.2-8.5-8z"/><path d="M9 8.5c1.5-2 6-2 7.5-4.5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M13.5 8.5c1.5-2 5-2 6.5-4" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>',
  drop:'<path d="M12 2.8c3.6 4.6 6.2 8.2 6.2 11.8a6.2 6.2 0 0 1-12.4 0C5.8 11 8.4 7.4 12 2.8z"/>',
  leaf:'<path d="M5 19C5 10.5 10 5.5 19 5c.5 9-4.5 14-14 14z"/>',
  grid:'<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  flame:'<path d="M12 2.5s5.5 5 5.5 10a5.5 5.5 0 0 1-11 0c0-2 1-3.8 2.2-5.2.4 1.2 1.2 2.2 2.3 2.7-.3-2.7.2-5.2 1-7.5z"/>',
  scale:'<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M12 12l3.6-4.2" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="12" r="1.6"/>',
  chart:'<rect x="4" y="12" width="4.2" height="8" rx="1.2"/><rect x="9.9" y="8" width="4.2" height="12" rx="1.2"/><rect x="15.8" y="4" width="4.2" height="16" rx="1.2"/>',
  plus:'<path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z"/>',
  clock:'<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M12 7.5V12l3.4 2" stroke="currentColor" stroke-width="2.6" fill="none" stroke-linecap="round"/>',
  camera:'<path d="M4 8.5h3l1.8-2.5h6.4L17 8.5h3A1.5 1.5 0 0 1 21.5 10v7.5a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 17.5V10A1.5 1.5 0 0 1 4 8.5z"/><circle cx="12" cy="13.8" r="3.4" fill="rgba(0,0,0,.35)"/>',
  flask:'<path d="M10 2.5h4V8l5.2 9.8a1.8 1.8 0 0 1-1.6 2.7H6.4a1.8 1.8 0 0 1-1.6-2.7L10 8z"/>',
  crown:'<path d="M3.5 16.5 2.5 7.5l5 3.4L12 4.5l4.5 6.4 5-3.4-1 9z"/><rect x="3.5" y="18" width="17" height="2.6" rx="1.3"/>',
  star:'<path d="M12 2.8l2.8 5.7 6.2.9-4.5 4.3 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.4l6.2-.9z"/>',
  heart:'<path d="M12 20.5S3.8 14.8 3.8 9.4A4.6 4.6 0 0 1 12 6.6a4.6 4.6 0 0 1 8.2 2.8c0 5.4-8.2 11.1-8.2 11.1z"/>',
  sun:'<circle cx="12" cy="12" r="5"/><g stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5 5l1.8 1.8M17.2 17.2 19 19M19 5l-1.8 1.8M6.8 17.2 5 19"/></g>',
  moon:'<path d="M20 14.8A8.6 8.6 0 0 1 9.2 4 8.6 8.6 0 1 0 20 14.8z"/>',
  /* 2026.12.08-b: binder rings and a grid of days (it was a box with a dark panel, which read as a screen) */
  cal:'<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><rect x="7" y="2.6" width="2.6" height="5" rx="1.3"/><rect x="14.4" y="2.6" width="2.6" height="5" rx="1.3"/><g fill="rgba(0,0,0,.32)"><rect x="6.3" y="10.6" width="3" height="3" rx=".7"/><rect x="10.5" y="10.6" width="3" height="3" rx=".7"/><rect x="14.7" y="10.6" width="3" height="3" rx=".7"/><rect x="6.3" y="15" width="3" height="3" rx=".7"/><rect x="10.5" y="15" width="3" height="3" rx=".7"/></g>',
  spark:'<path d="M12 2l2.1 7.9L22 12l-7.9 2.1L12 22l-2.1-7.9L2 12l7.9-2.1z"/>',
};
/* the seal's rim: 18 shallow scallops around r 21.3 (peaks at about r 22.6), drawn once */
const MSEAL = (()=>{ const N = 18, R = 21.3; let d = "";
  for(let i=0;i<=N;i++){ const a = -Math.PI/2 + i*2*Math.PI/N, x = (24 + R*Math.cos(a)).toFixed(2), y = (24 + R*Math.sin(a)).toFixed(2);
    d += i ? "A5 5 0 0 1 "+x+" "+y : "M"+x+" "+y; }
  return d + "Z"; })();
const MRING = 2*Math.PI*22.2; /* the progress ring around an empty socket */
/* the metals, defined once for the whole page: every medal points at them, so no medal carries ids
   of its own (a medal drawn twice can't duplicate an id) */
function ensureMedalDefs(){
  if(typeof document==="undefined" || document.getElementById("mDefs")) return;
  const lg = (id, cols)=>`<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">`+cols.map((c,i)=>`<stop offset="${cols.length>1 ? (i/(cols.length-1)).toFixed(3) : 0}" stop-color="${c}"/>`).join("")+`</linearGradient>`;
  const box = document.createElement("div");
  box.innerHTML = `<svg id="mDefs" width="0" height="0" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden"><defs>`
    + Object.keys(RARITY).map(k=>lg("mr-"+k, RARITY[k].rim) + lg("mf-"+k, RARITY[k].face)).join("") + `</defs></svg>`;
  document.body.appendChild(box.firstChild);
}
/* one medal. Earned: the seal in its metal. Not earned: a socket; o.pct (0..1) fills its ring
   in your theme colour. It never shows a full ring before the medal is yours. */
function medalArt(md, earned, o){
  o = o || {};
  ensureMedalDefs();
  const k = RARITY[md.rarity] ? md.rarity : "common", g = GLYPHS[md.icon] || "";
  const glyph = `<g class="m-sh" transform="translate(15.6 16.3) scale(.7)" fill="currentColor">${g}</g><g class="m-gl" transform="translate(15.6 15.6) scale(.7)" fill="currentColor">${g}</g>`;
  if(earned) return `<svg class="mart r-${k}" viewBox="0 0 48 48" aria-hidden="true" focusable="false">`
    + `<path d="${MSEAL}" fill="url(#mr-${k})"/>`
    + `<circle cx="24" cy="24" r="17.2" fill="url(#mf-${k})"/>`
    + `<circle cx="24" cy="24" r="16.6" fill="none" stroke="#fff" stroke-opacity=".42" stroke-width=".9"/>`
    + `<circle cx="24" cy="24" r="13.7" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width=".7"/>`
    + `<path d="M7.4 24a16.6 16.6 0 0 1 33.2 0a16.6 10.5 0 0 0-33.2 0z" fill="#fff" fill-opacity=".14"/>`
    + glyph + `</svg>`;
  const p = o.pct==null ? 0 : Math.max(0, Math.min(.97, +o.pct||0));
  return `<svg class="mart off r-${k}" viewBox="0 0 48 48" aria-hidden="true" focusable="false">`
    + `<circle class="m-track" cx="24" cy="24" r="22.2" fill="none" stroke-width="2.4"/>`
    + (p>0 ? `<circle class="m-prog" cx="24" cy="24" r="22.2" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="${Math.max(1, MRING*p).toFixed(2)} 200" transform="rotate(-90 24 24)"/>` : "")
    + `<circle class="m-sock" cx="24" cy="24" r="17.2"/>`
    + `<g class="m-gl" transform="translate(15.6 15.6) scale(.7)" fill="currentColor">${g}</g></svg>`;
}
/* a tiered medal's family ("On Target" 40% … 125%); a one-off medal is its own family */
function mFam(md){ return md.fam || md.id; }
function medalFamily(md){ const f = mFam(md); return MDEF.filter(m=>mFam(m)===f); }
/* how close you are, or null when a medal has no measure. Daily medals only count on a day they're
   featured, so their progress shows only then (no "100%" on a medal that can't be won today). */
function medalLive(md){ return md.kind==="life" || dailyMedals(todayStr()).some(x=>x.id===md.id); }
function medalProg(md){
  if(!md || !md.prog || !medalLive(md)) return null;
  let p; try{ p = md.prog(); }catch(e){ return null; }
  if(!p || !(p.t>0)) return null;
  const f = p.invert ? null : Math.max(0, Math.min(1, p.v/p.t));
  return {f, v:p.v, t:p.t, big:!!p.big, invert:!!p.invert, water:!!p.water};
}
/* the unit each family counts in, for "2 of 5 foods" */
const MUNIT = {cal:"%", pro:" g", meals:" meals", water:"%", fiber:" g", variety:" foods", photo:" photos", "sugar-1":" g", "bigpro-1":" g",
  logstreak:" days", goalstreak:" days", waterstreak:" days", prostreak:" days", weighstreak:" weeks", weighins:" weigh-ins", "weigh20-1":" weeks",
  calvol:" kcal", provol:" kg", watervol:" L", customs:" foods", daycount:" days", "adherence-1":"%", "supp-1":" days"};
function medalProgTxt(md, p){
  if(!p) return "";
  const u = MUNIT[mFam(md)] || "", n = v => p.big ? fmtBig(v) : (Math.round(v*10)/10).toLocaleString();
  /* a percent reads "40% of 50%", a count "3 of 5 foods" */
  if(p.water && typeof waterFmt==="function") return waterFmt(Math.min(p.v, p.t))+" of "+waterFmt(p.t);
  return p.invert ? n(p.v)+u+" so far, under "+n(p.t)+u : n(Math.min(p.v, p.t))+(u==="%"?"%":"")+" of "+n(p.t)+u;
}
const mDate = ds => ds ? new Date(ds+"T12:00:00").toLocaleDateString(undefined, {month:"short", day:"numeric"}) : "";
/* the first word of a tier's goal is its step on the ladder: "40%", "3-day", "50k", "1kg" */
const mTierLbl = md => String(md.goal||"").split(" ")[0];
function medalAria(md, earned, p){
  const R = RARITY[md.rarity] || RARITY.common;
  return md.name+", "+(md.goal||"")+", "+R.label+(earned ? ", earned" : p && p.f!=null ? ", "+Math.round(p.f*100)+"% of the way" : ", not earned yet");
}
/* ---------- data helpers for medal tests ---------- */
const FOOD_MEALS = ["breakfast","lunch","dinner","snacks"];
function mDayHasLog(ds){ const d=S.days[ds]; return !!(d && FOOD_MEALS.some(m=>((d.meals||{})[m]||[]).length>0)); }
function mNutrG(ds, canon){ /* grams of a nutrient for the day */
  const d=S.days[ds]; let v=0;
  if(d) FOOD_MEALS.forEach(m=>((d.meals||{})[m]||[]).forEach(e=>(e.nutrs||[]).forEach(x=>{
    if(canonNutr(x.n)===canon){ const u=String(x.u||"").toLowerCase(); v += u==="g"?x.amt : u==="mg"?x.amt/1000 : u==="mcg"?x.amt/1e6 : x.amt; }
  })));
  return v;
}
/* 2026.12.06-p: a "stay under" medal needs two things the month test found missing:
   - the foods have to carry label data. Foods made with only calories and macros read 0 g of sugar
     and 0 mg of sodium, and earned Low Sugar Day and Salt Smart without anything being tracked. A
     food counts as labelled when it lists any nutrient row; most of the day's calories must be.
   - the day has to be over: closed, or dinner logged in the evening. "Under 15 g of sugar" was
     earned at breakfast. */
function mLabelled(ds){
  const d=S.days[ds]; let all=0, lab=0;
  if(d) FOOD_MEALS.forEach(m=>((d.meals||{})[m]||[]).forEach(e=>{ const k=+e.cal||0; all+=k; if((e.nutrs||[]).length) lab+=k; }));
  return all>0 && lab/all>=0.6;
}
function mDayEnded(ds){ return dayEnded(ds); } /* the dial's rule (core.js) */
function mCalPct(ds){ const g=dayGoal(ds); return g>0 ? totals(ds).cal/g*100 : 0; }
const mOnGoal = ds => mDayHasLog(ds) && calOnGoal(ds, totals(ds).cal);
function mStreak(pred){ /* consecutive days; today may still be in progress.
   2026.10.08-f: locked days are neutral skips — neither counted nor breaking. */
  let ds=todayStr(), n=0, guard=0;
  if(!pred(ds) && !isLocked(ds)) ds=addDays(ds,-1);
  for(;;){
    if(isLocked(ds)) ds=addDays(ds,-1);
    else if(pred(ds)){ n++; ds=addDays(ds,-1); }
    else break;
    if(++guard>1300) break;
  }
  return n;
}
function mWeekKey(ds){ const dt=new Date(ds+"T12:00:00"); const dow=(dt.getDay()+6)%7; const mon=new Date(dt); mon.setDate(dt.getDate()-dow); return mon.getFullYear()+"-"+String(mon.getMonth()+1).padStart(2,"0")+"-"+String(mon.getDate()).padStart(2,"0"); }
function mWeighWeekStreak(){
  const ws=new Set((S.weights||[]).map(w=>mWeekKey(w.d)));
  let n=0, cur=mWeekKey(todayStr());
  if(!ws.has(cur)) cur=mWeekKey(addDays(todayStr(),-7));
  while(ws.has(cur)){ n++; cur=mWeekKey(addDays(cur,-7)); if(n>300) break; }
  return n;
}
function mAllTime(){ let cal=0,p=0,woz=0,days=0,foods=new Set();
  for(const k in (S.days||{})){ if(isLocked(k)) continue; const dd=S.days[k]; if(!dd) continue; const t=totals(k); cal+=t.cal; p+=t.p; woz+=fluidOz(k); /* 2026.12.08-b: drinks too, like the daily water medals (it read only the water button's count) */
    if(mDayHasLog(k)) days++;
    FOOD_MEALS.forEach(m=>((dd.meals||{})[m]||[]).forEach(e=>foods.add((e.n||"").toLowerCase()))); }
  return {cal,p,woz,days,foods:foods.size};
}
function mDistinctFoods(ds){ const s=new Set(); const d=S.days[ds]; if(!d) return 0;
  FOOD_MEALS.forEach(m=>((d.meals||{})[m]||[]).forEach(e=>s.add((e.n||"").toLowerCase()))); return s.size; }
function mEntryHour(ds, h0, h1){ const d=S.days[ds]; if(!d) return false;
  return FOOD_MEALS.some(m=>((d.meals||{})[m]||[]).some(e=>{ if(!e.t) return false; const dt=new Date(e.t); const h=dt.getHours()+dt.getMinutes()/60; return h>=h0 && h<h1; })); }
function mPhotoCount(ds){ const d=S.days[ds]; let n=0; if(!d) return 0;
  FOOD_MEALS.forEach(m=>((d.meals||{})[m]||[]).forEach(e=>{ if(entryImg(e)) n++; })); return n; }
function mHasSupps(ds){ const d=S.days[ds]; return !!(d && ((d.meals||{}).supplements||[]).length>0); }
function mWaterPct(ds){ const t=waterTarget(ds)*8; return t>0 ? fluidOz(ds)/t*100 : 0; }
function mLoggedDays(){ let n=0; for(const k in (S.days||{})) if(!isLocked(k) && mDayHasLog(k)) n++; return n; }
function fmtBig(n){ if(n>=1e6) return (n/1e6).toFixed(n%1e6?1:0)+"M"; if(n>=1e3) return (n/1e3).toFixed(n%1e3?1:0)+"k"; return String(Math.round(n)); }

/* ---------- catalog ---------- */
const MDEF = [];
function defMedal(o){ MDEF.push(Object.assign({kind:"daily", prog:null}, o)); return o; }
/* tiered builder: o = {id, name, cat, icon, kind, desc(v)->str, goal(v)->str,
   test(v)->bool, prog(v)->{v,t}|null, tiers:[[v, rarity], ...]} */
function defTiered(o){
  o.tiers.forEach(tr=>{
    const v=tr[0], rarity=tr[1];
    defMedal({id:o.id+"-"+String(v).replace(/\./g,"p"), name:o.name, goal:o.goal(v), fam:o.id,
      cat:o.cat, icon:o.icon, rarity, kind:o.kind||"daily",
      desc:o.desc(v), test:()=>o.test(v), prog:o.prog?()=>o.prog(v):null});
  });
}
/* ===== DAILY medals — 3 featured per day, seeded by date ===== */
defTiered({id:"cal", name:"On Target", cat:"goal", icon:"target", kind:"daily",
  goal:v=>v+"% of goal", desc:v=>`Hit ${v}% of your daily calorie goal.`,
  tiers:[[40,"common"],[50,"common"],[75,"common"],[90,"uncommon"],[100,"rare"],[110,"epic"],[125,"legendary"]],
  test:v=>mCalPct(todayStr())>=v, prog:v=>({v:Math.round(mCalPct(todayStr())), t:v})});
defTiered({id:"pro", name:"Protein Power", cat:"protein", icon:"bolt", kind:"daily",
  goal:v=>v+"% protein", desc:v=>`Hit ${v}% of your protein target.`,
  tiers:[[50,"common"],[80,"uncommon"],[100,"rare"],[130,"epic"]],
  test:v=>{ const t=S.goals.protein; return t>0 && totals(todayStr()).p>=t*v/100; },
  prog:v=>{ const t=S.goals.protein; return t>0?{v:Math.round(totals(todayStr()).p), t:Math.round(t*v/100)}:null; }});
defTiered({id:"meals", name:"Full Table", cat:"meals", icon:"bowl", kind:"daily",
  goal:v=>v+" meal"+(v>1?"s":""), desc:v=>`Log ${v} meal${v>1?"s":""} today.`,
  tiers:[[1,"common"],[2,"common"],[3,"uncommon"],[4,"rare"]],
  test:v=>FOOD_MEALS.filter(m=>(((S.days[todayStr()]||{}).meals||{})[m]||[]).length>0).length>=v,
  prog:v=>({v:FOOD_MEALS.filter(m=>(((S.days[todayStr()]||{}).meals||{})[m]||[]).length>0).length, t:v})});
defTiered({id:"water", name:"Hydrated", cat:"water", icon:"drop", kind:"daily",
  goal:v=>v+"% water", desc:v=>`Drink ${v}% of your water target.`,
  tiers:[[25,"common"],[50,"common"],[100,"rare"],[150,"epic"]],
  test:v=>mWaterPct(todayStr())>=v, prog:v=>({v:fluidOz(todayStr()), t:waterTarget(todayStr())*8*v/100, water:true})}); /* 2026.12.06-o: in your water units ("18 of 64 oz"), not "0% of 100%" */
defTiered({id:"fiber", name:"Roughage", cat:"fiber", icon:"leaf", kind:"daily",
  goal:v=>v+"% fiber", desc:v=>`Hit ${v}% of your fiber target.`,
  tiers:[[50,"common"],[100,"uncommon"]],
  test:v=>{ const t=fiberTarget(); return t>0 && mNutrG(todayStr(),"Fiber")>=t*v/100; },
  prog:v=>{ const t=fiberTarget(); return t>0?{v:Math.round(mNutrG(todayStr(),"Fiber")), t:Math.round(t*v/100)}:null; }});
defTiered({id:"variety", name:"Variety Plate", cat:"variety", icon:"grid", kind:"daily",
  goal:v=>v+" foods", desc:v=>`Log ${v} different foods today.`,
  tiers:[[5,"common"],[8,"uncommon"],[12,"rare"]],
  test:v=>mDistinctFoods(todayStr())>=v, prog:v=>({v:mDistinctFoods(todayStr()), t:v})});
defMedal({id:"early-1", name:"Early Bird", goal:"log before 8am", cat:"time", icon:"sun", rarity:"uncommon",
  desc:"Log a meal before 8am.", test:()=>mEntryHour(todayStr(),0,8)});
defMedal({id:"night-1", name:"Night Owl", goal:"log after 10pm", cat:"time", icon:"moon", rarity:"uncommon",
  desc:"Log a meal after 10pm.", test:()=>mEntryHour(todayStr(),22,24)});
defTiered({id:"photo", name:"Food Paparazzi", cat:"photo", icon:"camera", kind:"daily",
  goal:v=>v+" photo"+(v>1?"s":""), desc:v=>`Log ${v} food${v>1?"s":""} with a photo.`,
  tiers:[[1,"common"],[5,"rare"]],
  test:v=>mPhotoCount(todayStr())>=v, prog:v=>({v:mPhotoCount(todayStr()), t:v})});
defMedal({id:"sugar-1", name:"Sugar Smart", goal:"under sugar target", cat:"goal", icon:"target", rarity:"uncommon",
  desc:"Stay under 50 g of sugar for the day.", test:()=>{ const t=todayStr(); return mDayHasLog(t)&&mLabelled(t)&&mDayEnded(t)&&mNutrG(t,"Total Sugars")<=50; },
  prog:()=>({v:Math.round(mNutrG(todayStr(),"Total Sugars")), t:50, invert:true})});
defMedal({id:"macros-1", name:"Macro Master", goal:"all macros ±15%", cat:"goal", icon:"spark", rarity:"legendary",
  desc:"Land protein, carbs, and fat all within 15% of target.",
  test:()=>{ const g=S.goals; if(!(g.protein>0&&g.carbs>0&&g.fat>0)) return false; const t=totals(todayStr());
    return [t.p/g.protein,t.c/g.carbs,t.f/g.fat].every(r=>r>=0.85&&r<=1.15); }});
defMedal({id:"bfast-1", name:"Breakfast Club", goal:"log breakfast", cat:"meals", icon:"sun", rarity:"common",
  desc:"Log breakfast today.", test:()=>(((S.days[todayStr()]||{}).meals||{}).breakfast||[]).length>0});
defMedal({id:"snack-1", name:"Snack Attack", goal:"log a snack", cat:"meals", icon:"bowl", rarity:"common",
  desc:"Log a snack today.", test:()=>(((S.days[todayStr()]||{}).meals||{}).snacks||[]).length>0});
defMedal({id:"weekend-1", name:"Weekend Warrior", goal:"goal on weekend", cat:"goal", icon:"star", rarity:"rare",
  desc:"Hit 100% of your calorie goal on a Saturday or Sunday.",
  test:()=>{ const dow=new Date().getDay(); return (dow===0||dow===6)&&mCalPct(todayStr())>=100; }});
defMedal({id:"permeal-1", name:"Protein Each Meal", goal:"20g+ per meal", cat:"protein", icon:"bolt", rarity:"rare",
  desc:"Get 20 g or more of protein at breakfast, lunch and dinner.",
  test:()=>["breakfast","lunch","dinner"].every(m=>(((S.days[todayStr()]||{}).meals||{})[m]||[]).reduce((a,e)=>a+(e.p||0),0)>=20)});
defMedal({id:"green-1", name:"Green Day", goal:"fiber + water 100%", cat:"fiber", icon:"leaf", rarity:"epic",
  desc:"Hit 100% of both your fiber and water targets.",
  test:()=>{ const ft=fiberTarget(); return ft>0&&mNutrG(todayStr(),"Fiber")>=ft&&mWaterPct(todayStr())>=100; }});
defMedal({id:"carbs-1", name:"Carb Loader", goal:"80% carbs", cat:"goal", icon:"chart", rarity:"common",
  desc:"Hit 80% of your carb target.", test:()=>{ const t=S.goals.carbs; return t>0&&totals(todayStr()).c>=t*0.8; }});
defMedal({id:"fat-1", name:"Fat in Check", goal:"fat ≤110%", cat:"goal", icon:"chart", rarity:"common",
  desc:"Keep fat at or under 110% of target.", test:()=>{ const t=S.goals.fat, k=todayStr(); return t>0&&totals(k).f<=t*1.1&&mDayHasLog(k)&&mDayEnded(k); }});
defMedal({id:"bigpro-1", name:"Protein Machine", goal:"150g protein", cat:"protein", icon:"bolt", rarity:"epic",
  desc:"Eat 150 g of protein in a day.", test:()=>totals(todayStr()).p>=150,
  prog:()=>({v:Math.round(totals(todayStr()).p), t:150})});
defMedal({id:"nosugar-1", name:"Low Sugar Day", goal:"≤15g sugar", cat:"goal", icon:"leaf", rarity:"rare",
  desc:"Keep total sugar at or under 15 g.", test:()=>{ const t=todayStr(); return mDayHasLog(t)&&mLabelled(t)&&mDayEnded(t)&&mNutrG(t,"Total Sugars")<=15; }});
defMedal({id:"doubleday-1", name:"Double Down", goal:"6+ foods", cat:"variety", icon:"grid", rarity:"common",
  desc:"Log 6 or more foods in a day.", test:()=>{ let n=0; const d=S.days[todayStr()]; if(d) FOOD_MEALS.forEach(m=>n+=((d.meals||{})[m]||[]).length); return n>=6; }});

/* ===== LIFETIME medals — always being chased in the background ===== */
defTiered({id:"logstreak", name:"On a Roll", cat:"streak", icon:"flame", kind:"life",
  goal:v=>v+"-day log streak", desc:v=>`Log food ${v} days in a row.`,
  tiers:[[3,"uncommon"],[7,"rare"],[14,"epic"],[30,"epic"],[60,"legendary"],[100,"legendary"],[150,"legendary"],[200,"legendary"]],
  test:v=>mStreak(mDayHasLog)>=v, prog:v=>({v:mStreak(mDayHasLog), t:v})});
defTiered({id:"goalstreak", name:"Bullseye Streak", cat:"streak", icon:"target", kind:"life",
  goal:v=>v+"-day goal streak", desc:v=>`Land on your calorie goal ${v} days in a row.`,
  tiers:[[2,"rare"],[5,"epic"],[10,"legendary"],[20,"legendary"],[30,"legendary"]],
  test:v=>mStreak(mOnGoal)>=v, prog:v=>({v:mStreak(mOnGoal), t:v})}); /* 2026.12.08-b: the shared on-goal band (calOnGoal), like every other "on goal" count; it was 90%+ with no top. 2026.09.25-d: 90% band matches dayHit's definition of a hit — the old >=100% broke streaks on days adherence counted as hits */
defTiered({id:"waterstreak", name:"Flow State", cat:"water", icon:"drop", kind:"life",
  goal:v=>v+"-day water streak", desc:v=>`Hit your water target ${v} days in a row.`,
  tiers:[[3,"uncommon"],[7,"rare"],[14,"epic"]],
  test:v=>mStreak(ds=>mWaterPct(ds)>=100)>=v, prog:v=>({v:mStreak(ds=>mWaterPct(ds)>=100), t:v})});
defTiered({id:"prostreak", name:"Protein Streak", cat:"protein", icon:"bolt", kind:"life",
  goal:v=>v+"-day protein streak", desc:v=>`Hit your protein target ${v} days in a row.`,
  tiers:[[3,"uncommon"],[7,"rare"],[14,"epic"]],
  /* 2026.12.02-ae: each day against the protein target it was logged under */
  test:v=>mStreak(ds=>{ const t=dayMacGoals(ds).p; return t>0&&totals(ds).p>=t; })>=v,
  prog:v=>({v:mStreak(ds=>{ const t=dayMacGoals(ds).p; return t>0&&totals(ds).p>=t; }), t:v})});
defTiered({id:"weighstreak", name:"Scale Regular", cat:"weigh", icon:"scale", kind:"life",
  goal:v=>v+"-week weigh streak", desc:v=>`Weigh in ${v} weeks in a row.`,
  tiers:[[2,"common"],[4,"uncommon"],[8,"rare"],[12,"epic"]],
  test:v=>mWeighWeekStreak()>=v, prog:v=>({v:mWeighWeekStreak(), t:v})});
defTiered({id:"weighins", name:"Step On Up", cat:"weigh", icon:"scale", kind:"life",
  goal:v=>v+" weigh-ins", desc:v=>`Log ${v} weigh-ins all time.`,
  tiers:[[10,"common"],[25,"uncommon"],[50,"rare"],[100,"epic"]],
  test:v=>(S.weights||[]).length>=v, prog:v=>({v:(S.weights||[]).length, t:v})});
defMedal({id:"weigh20-1", name:"Scale Veteran", goal:"20-week streak", cat:"weigh", icon:"scale", rarity:"legendary", kind:"life",
  desc:"Weigh in 20 weeks in a row.", test:()=>mWeighWeekStreak()>=20, prog:()=>({v:mWeighWeekStreak(), t:20})});
defTiered({id:"calvol", name:"Fuel Tank", cat:"volume", icon:"chart", kind:"life",
  goal:v=>fmtBig(v)+" kcal all time", desc:v=>`Log ${fmtBig(v)} calories all time.`,
  tiers:[[50000,"common"],[100000,"uncommon"],[250000,"rare"],[500000,"epic"],[1000000,"legendary"]],
  test:v=>mAllTime().cal>=v, prog:v=>{ const a=mAllTime(); return {v:Math.round(a.cal), t:v, big:true}; }});
defTiered({id:"provol", name:"Protein Vault", cat:"volume", icon:"bolt", kind:"life",
  goal:v=>v+"kg protein all time", desc:v=>`Log ${v} kg of protein all time.`,
  tiers:[[1,"uncommon"],[5,"rare"],[10,"epic"]],
  test:v=>mAllTime().p>=v*1000, prog:v=>({v:Math.round(mAllTime().p/100)/10, t:v})});
defTiered({id:"watervol", name:"Reservoir", cat:"volume", icon:"drop", kind:"life",
  goal:v=>v+"L water all time", desc:v=>`Log ${v} L of water all time.`,
  tiers:[[50,"common"],[200,"rare"],[500,"epic"]],
  test:v=>mAllTime().woz>=v*33.814, prog:v=>({v:Math.round(mAllTime().woz/33.814), t:v})});
defTiered({id:"customs", name:"Mad Scientist", cat:"create", icon:"flask", kind:"life",
  goal:v=>v+" custom food"+(v>1?"s":""), desc:v=>`Create ${v} custom food${v>1?"s":""}.`,
  tiers:[[1,"common"],[5,"uncommon"],[15,"rare"]],
  test:v=>(S.customFoods||[]).length>=v, prog:v=>({v:(S.customFoods||[]).length, t:v})});
defTiered({id:"daycount", name:"Day Counter", cat:"volume", icon:"cal", kind:"life",
  goal:v=>v+" days logged", desc:v=>`Log food on ${v} different days.`,
  tiers:[[30,"common"],[60,"uncommon"],[100,"rare"],[200,"epic"],[365,"legendary"]],
  test:v=>mLoggedDays()>=v, prog:v=>({v:mLoggedDays(), t:v})});
defMedal({id:"first-log", name:"First Bite", goal:"first log", cat:"first", icon:"plus", rarity:"common", kind:"life",
  desc:"Log your very first food.", test:()=>mLoggedDays()>=1});
defMedal({id:"first-water", name:"First Sip", goal:"first water", cat:"first", icon:"drop", rarity:"common", kind:"life",
  desc:"Log water for the first time.", test:()=>mAllTime().woz>0});
defMedal({id:"first-weigh", name:"First Weigh-In", goal:"first weigh-in", cat:"first", icon:"scale", rarity:"common", kind:"life",
  desc:"Log your first weigh-in.", test:()=>(S.weights||[]).length>=1});
defMedal({id:"first-photo", name:"Say Cheese", goal:"first food photo", cat:"first", icon:"camera", rarity:"common", kind:"life",
  desc:"Log a food with a photo.", test:()=>{ for(const k in (S.days||{})) if(mPhotoCount(k)>0) return true; return false; }});
defMedal({id:"comeback-1", name:"Comeback Kid", goal:"return after 5+ days", cat:"streak", icon:"flame", rarity:"rare", kind:"life",
  desc:"Log food after 5 or more days away.",
  /* 2026.12.04-k: a comeback needs a day you logged before the break. A new phone's first log used
     to count as a return after 400 empty days. */
  test:()=>{ const t=todayStr(); if(!mDayHasLog(t)) return false;
    const prev=Object.keys(S.days||{}).filter(k=>k<t&&mDayHasLog(k)).sort().pop(); if(!prev) return false;
    return Math.round((new Date(t+"T12:00:00")-new Date(prev+"T12:00:00"))/864e5)-1>=5; }});
defMedal({id:"tdee-1", name:"Metabolism Mapped", goal:"unlock adaptive TDEE", cat:"goal", icon:"chart", rarity:"epic", kind:"life",
  desc:"Unlock the adaptive TDEE panel: 7+ complete days with weigh-ins spanning 7+ days.",
  test:()=>{ try{ return adaptiveCalc().ok; }catch(e){ return false; } }}); /* 2026.09.25-d: gate on the real adaptiveCalc gates (7+ complete days, 7-day trend span) — the old test counted any 7 logged days and a 6-day span, awarding before the panel could unlock */
defMedal({id:"profile-1", name:"All Set", goal:"complete About you", cat:"first", icon:"star", rarity:"common", kind:"life",
  /* 2026.12.04-k: the profile that sets your goal (it used to need a name and a photo, which no setup step asks for) */
  desc:"Fill in About you: sex, age, height, weight and activity.", test:()=>profileReady()});
defMedal({id:"adherence-1", name:"Locked In", goal:"80% adherence", cat:"streak", icon:"heart", rarity:"epic", kind:"life",
  desc:"Reach 80% adherence over the last 14 days, with 10 or more of them logged.",
  /* 2026.12.06-p: it was earned on day one (one logged day on goal is 100%) */
  test:()=>{ try{ const a=adherenceStats(); return a.n>=10 && (a.pct||0)>=80; }catch(e){ return false; } },
  prog:()=>{ try{ const p=adherenceStats().pct; return p==null?null:{v:p, t:80}; }catch(e){ return null; } }});
defMedal({id:"earlyweek-1", name:"Early Bird Week", goal:"3 early mornings", cat:"time", icon:"sun", rarity:"rare", kind:"life",
  desc:"Log before 8am on 3 of the last 7 days.",
  test:()=>{ let n=0; for(let i=0;i<7;i++) if(mEntryHour(addDays(todayStr(),-i),0,8)) n++; return n>=3; }});
defMedal({id:"nightweek-1", name:"Night Owl Week", goal:"3 late nights", cat:"time", icon:"moon", rarity:"rare", kind:"life",
  desc:"Log after 10pm on 3 of the last 7 days.",
  test:()=>{ let n=0; for(let i=0;i<7;i++) if(mEntryHour(addDays(todayStr(),-i),22,24)) n++; return n>=3; }});
defMedal({id:"hydraweek-1", name:"Hydration Hero", goal:"3-day 150% streak", cat:"water", icon:"drop", rarity:"epic", kind:"life",
  desc:"Drink 150% of your water target 3 days in a row.", test:()=>mStreak(ds=>mWaterPct(ds)>=150)>=3});
defMedal({id:"wedweigh-1", name:"Weigh-in Wednesday", goal:"weigh on Wednesday", cat:"weigh", icon:"cal", rarity:"common", kind:"life",
  desc:"Weigh in on a Wednesday.", test:()=>(S.weights||[]).some(w=>new Date(w.d+"T12:00:00").getDay()===3)});
defMedal({id:"monthstart-1", name:"Fresh Start", goal:"log on the 1st", cat:"first", icon:"cal", rarity:"common", kind:"life",
  desc:"Log food on the 1st of a month.", test:()=>{ for(const k in (S.days||{})) if(k.slice(8)==="01"&&mDayHasLog(k)) return true; return false; }});
defMedal({id:"sodium-1", name:"Salt Smart", goal:"3-day low sodium", cat:"streak", icon:"heart", rarity:"uncommon", kind:"life",
  desc:"Stay under 2,300mg sodium 3 days in a row.",
  test:()=>mStreak(ds=>mDayHasLog(ds)&&mLabelled(ds)&&mDayEnded(ds)&&mNutrG(ds,"Sodium")<=2.3)>=3});
defMedal({id:"proweek-1", name:"Protein Week", goal:"7-day protein avg", cat:"protein", icon:"bolt", rarity:"rare", kind:"life",
  desc:"Average your protein target or better over 7 days.",
  test:()=>{ if(!(S.goals.protein>0)) return false; let s=0,n=0,tg=0; for(let i=0;i<7;i++){ const ds=addDays(todayStr(),-i); if(isLocked(ds)) continue; if(mDayHasLog(ds)){ s+=totals(ds).p; tg+=dayMacGoals(ds).p||S.goals.protein; n++; } } return n>=5&&s>=tg; }}); /* 2026.12.02-ae: against each day's own target */
defMedal({id:"supp-1", name:"Stacked", goal:"7-day supp streak", cat:"streak", icon:"plus", rarity:"uncommon", kind:"life",
  desc:"Log supplements 7 days in a row.", test:()=>mStreak(mHasSupps)>=7, prog:()=>({v:mStreak(mHasSupps), t:7})});
/* ===== special: the daily crown + legacy ===== */
defMedal({id:"crown", name:"Daily Crown", goal:"all 3 dailies", cat:"crown", icon:"crown", rarity:"legendary", kind:"special",
  desc:"Earn all 3 daily medals in one day.", test:()=>false});
defMedal({id:"legacy-crown", name:"OG Triple Crown", goal:"from the old system", cat:"crown", icon:"crown", rarity:"legendary", kind:"special",
  desc:"Carried over from the original 3-medal system.", test:()=>false});

/* ---------- engine ---------- */
function medalCase(){ if(!S.medalCase) S.medalCase={}; return S.medalCase; }
/* 2026.12.08-b: the medals your case holds and counts. OG Triple Crown shows only if you carried it
   over: nobody can earn it now, so it sat locked in every newer case and made a full one impossible.
   An id no longer in the set doesn't count either (the count could pass the total). */
function caseMedals(){ const c = medalCase(); return MDEF.filter(m => m.id!=="legacy-crown" || c[m.id]); }
function caseGot(){ const c = medalCase(); return caseMedals().filter(m => c[m.id]).length; }
function awardMedal(id){ const c=medalCase(); const e=c[id]||(c[id]={d:todayStr(),n:0}); e.n++; e.ld=todayStr(); save(); }
function medalEarned(id){ return !!medalCase()[id]; }
function medalEarnedToday(id){ const e=medalCase()[id]; return !!(e&&e.ld===todayStr()); }
function hashStr(s){ let h=2166136261; for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); } return h>>>0; }
/* 3 featured daily medals: one easy, one medium, one hard — seeded by date
   so every day brings a different set (variable rewards). */
function dailyMedals(ds){
  const pool=MDEF.filter(m=>m.kind==="daily");
  const bands=[pool.filter(m=>m.rarity==="common"||m.rarity==="uncommon"),
               pool.filter(m=>m.rarity==="rare"),
               pool.filter(m=>m.rarity==="epic"||m.rarity==="legendary")];
  const h=hashStr("medals:"+ds), out=[];
  const fam=id=>id.replace(/-\d+$/,"");
  bands.forEach((arr,bi)=>{ if(!arr.length) return;
    const base=(h+bi*0x9E3779B9)>>>0;
    for(let t=0;t<arr.length;t++){ const m=arr[(base+t)%arr.length]; /* 2026.10.21-e (audit): the old multiplicative step could share a factor with the band length and visit only a subset — some days got 2 featured medals and an unreachable Crown */
      if(out.every(o=>fam(o.id)!==fam(m.id))){ out.push(m); break; } }
  });
  return out.slice(0,3);
}
function safeTest(md){ try{ return !!md.test(); }catch(e){ return false; } }
/* first run: silently bank everything already earned (no fanfare storm),
   and carry over the old triple-crown merges as a legacy medal. */
function seedMedalCase(){
  if(S.medalSeeded) return;
  const c=medalCase();
  MDEF.forEach(md=>{ if(md.kind==="life"&&!c[md.id]&&safeTest(md)) c[md.id]={d:todayStr(),n:1,ld:todayStr()}; });
  let legacyN=0, firstD=null;
  if(S.medalPop) for(const k in S.medalPop){ if((S.medalPop[k]||[]).indexOf("chroma")>=0){ legacyN++; if(!firstD||k<firstD) firstD=k; } }
  if(legacyN>0) c["legacy-crown"]={d:firstD,n:legacyN,ld:firstD};
  S.medalSeeded=1; save();
}
function checkMedals(){
  seedMedalCase();
  const featured=dailyMedals(todayStr()), fresh=[];
  featured.forEach(md=>{ if(!medalEarnedToday(md.id)&&safeTest(md)){ awardMedal(md.id); fresh.push(md); } });
  MDEF.forEach(md=>{ if(md.kind!=="life"||medalEarned(md.id)) return; if(safeTest(md)){ awardMedal(md.id); fresh.push(md); } });
  let crowned=false;
  if(featured.length===3&&featured.every(md=>medalEarnedToday(md.id))&&!medalEarnedToday("crown")){ awardMedal("crown"); crowned=true; }
  if(!fresh.length&&!crowned) return;
  /* 2026.12.04-k: everything earned at once shares one toast. For the crown, today's three fly from
     the diary row into it, so measure them before the row redraws. */
  const list=crowned?[MDEF.find(m=>m.id==="crown")].concat(fresh):fresh;
  const from=crowned?crownFrom():null;
  refreshMedalRows();
  if(from) crownFly(from, ()=>medalToast(list)); else medalToast(list);
}
function refreshMedalRows(){
  const pm=document.getElementById("pMedals"); if(pm){ pm.innerHTML=medalRowHTML(todayStr()); wireMedals(pm); }
  paintMedalSub();
  renderMedalsPage();
}
/* the line under your name on the diary: how today's three are going */
function paintMedalSub(){
  const el=document.getElementById("pMedalSub"); if(!el) return;
  const got=dailyMedals(todayStr()).filter(m=>medalEarnedToday(m.id)).length;
  el.textContent = medalEarnedToday("crown") ? "Daily Crown today" : "Today's medals · "+got+" of 3";
}
/* Earning medals (2026.12.04-k): a small toast at the top, never a card over the page. It covers
   only itself, so a tap anywhere else lands where you meant it; × or 6 seconds puts it away, and a
   screen reader hears it (role=status). Medals earned together share one toast, and one earned
   while it shows joins it. The crown leads when there is one, else the rarest medal. */
let mtList=[], mtTimer=0, mtGone=0;
function medalToast(list){
  list=(list||[]).filter(Boolean); if(!list.length) return;
  const box=document.getElementById("medalToast"), live=document.getElementById("medalLive"), x=document.getElementById("mtX");
  if(!box||!live) return;
  const showing=box.classList.contains("show");
  mtList=showing?list.concat(mtList.filter(m=>list.indexOf(m)<0)):list.slice();
  /* 2026.12.06-p: tiers of one medal earned together name the top one ("Mad Scientist", not three
     of them: 1, 5 and 15 custom foods on a new user's first day). All of them are still in the case. */
  mtList=mtList.filter(m=>!mtList.some(o=>o!==m&&mFam(o)===mFam(m)&&MDEF.indexOf(o)>MDEF.indexOf(m)));
  const head=mtList.find(m=>m.id==="crown")||mtList.slice().sort((a,b)=>RORDER.indexOf(b.rarity)-RORDER.indexOf(a.rarity))[0];
  const R=RARITY[head.rarity]||RARITY.common, rest=mtList.filter(m=>m!==head);
  const names=a=>a.length<=1?a.join(""):a.slice(0,-1).join(", ")+" and "+a[a.length-1];
  const kick=head.id==="crown"?"All three today":mtList.length>1?mtList.length+" medals earned":"Medal earned";
  const sub=rest.length?"and "+esc(names(rest.map(m=>m.name)))
    :`<i class="mrar r-${head.rarity}">${R.label}</i>${head.goal&&head.kind!=="special"?" "+esc(head.goal):""}`;
  const say=head.id==="crown"?"Daily Crown earned: all three of today's medals"+(rest.length?". Also earned: "+names(rest.map(m=>m.name)):"")
    :mtList.length>1?"Medals earned: "+names(mtList.map(m=>m.name)):"Medal earned: "+head.name+", "+R.label;
  box.dataset.r=head.rarity;
  live.innerHTML=`<span class="mt-coin r-${head.rarity}" aria-hidden="true"><span class="tm-coin">${medalArt(head,true)}<i class="tm-shine"></i></span></span>`+
    `<span class="mt-txt" aria-hidden="true"><small>${kick}</small><b>${esc(head.name)}</b><span>${sub}</span></span><span class="sr-only">${esc(say)}.</span>`;
  clearTimeout(mtGone); x.hidden=false;
  if(!showing){ box.classList.remove("show"); void box.offsetWidth; box.classList.add("show"); }
  clearTimeout(mtTimer); mtTimer=setTimeout(medalToastHide, 6000);
}
function medalToastHide(){
  const box=document.getElementById("medalToast"); if(!box||!box.classList.contains("show")) return;
  clearTimeout(mtTimer); box.classList.remove("show"); mtList=[];
  /* empty it once it has slid away, so nothing invisible stays reachable */
  mtGone=setTimeout(()=>{ if(box.classList.contains("show")) return; document.getElementById("medalLive").innerHTML=""; document.getElementById("mtX").hidden=true; }, 350);
}
document.getElementById("mtX").onclick=medalToastHide;
/* a finger or pointer resting on it keeps it up */
document.getElementById("medalToast").addEventListener("pointerenter",()=>clearTimeout(mtTimer));
document.getElementById("medalToast").addEventListener("pointerleave",()=>{ if(document.getElementById("medalToast").classList.contains("show")){ clearTimeout(mtTimer); mtTimer=setTimeout(medalToastHide, 3000); } });
/* all three of today's medals: they fly from the diary row up into the toast's coin */
function crownFrom(){
  const row=document.getElementById("pMedals"); if(!row) return null;
  if(typeof matchMedia==="function"&&matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
  const kids=[...row.children].map(b=>({html:b.innerHTML, r:b.getBoundingClientRect()})).filter(k=>k.r.width>0&&k.r.bottom>0&&k.r.top<innerHeight);
  return kids.length?kids:null;
}
function crownFly(from, done){
  const row=document.getElementById("pMedals"), box=document.getElementById("medalToast");
  const top=parseFloat(getComputedStyle(box).top)||8, tx=innerWidth/2, ty=top+30;
  const clones=from.map(k=>{
    const c=document.createElement("div");
    c.className="mergemedal"; c.innerHTML=k.html;
    c.style.left=k.r.left+"px"; c.style.top=k.r.top+"px"; c.style.width=k.r.width+"px"; c.style.height=k.r.height+"px";
    document.body.appendChild(c); return {c, r:k.r};
  });
  if(row) row.style.visibility="hidden";
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    clones.forEach(({c, r})=>{ c.style.transform=`translate(${tx-r.left-r.width/2}px,${ty-r.top-r.height/2}px) scale(1.05)`; c.style.opacity="0"; });
  }));
  setTimeout(()=>{ clones.forEach(({c})=>c.remove()); if(row) row.style.visibility=""; done(); }, 850);
}
/* the diary's row under your name: today's three, each filling its ring as you go */
function medalRowHTML(ds){
  if(medalEarnedToday("crown")){
    const crown=MDEF.find(m=>m.id==="crown");
    return `<button class="medal r-legendary" data-crown="1" aria-label="Daily Crown, earned today">${medalArt(crown,true)}</button>`;
  }
  return dailyMedals(ds).map(md=>{ const earned=medalEarnedToday(md.id), p=earned?null:medalProg(md);
    return `<button class="medal r-${md.rarity}${earned?" on":""}" data-m="${md.id}" aria-label="${esc(medalAria(md,earned,p))}">${medalArt(md,earned,{pct:p&&p.f})}</button>`; }).join("");
}
function wireMedals(el){ el.querySelectorAll(".medal").forEach(b=>b.onclick=openDailySheet); }
/* the medal case's theme card: today's three, larger, with names and how far along each is */
function medalTodayHTML(){
  return dailyMedals(todayStr()).map(md=>{ const earned=medalEarnedToday(md.id), p=earned?null:medalProg(md);
    const sub = earned ? "Earned ✓" : p && p.f!=null ? medalProgTxt(md,p) : esc(md.goal||"");
    return `<button type="button" class="medal mtm r-${md.rarity}${earned?" on":""}" data-m="${md.id}" aria-label="${esc(medalAria(md,earned,p))}">`
      + `<span class="mt-art">${medalArt(md,earned,{pct:p&&p.f})}</span><b>${esc(md.name)}</b><small>${sub}</small></button>`; }).join("");
}
function medalHintHTML(){
  const crown=MDEF.find(m=>m.id==="crown"), e=medalCase().crown;
  const got=dailyMedals(todayStr()).filter(m=>medalEarnedToday(m.id)).length, today=medalEarnedToday("crown");
  return `<span class="mt-crart">${medalArt(crown,today,{pct:got/3})}</span><span class="mt-crtx">`
    + (today ? `<b>Daily Crown earned today</b>` : `<b>Earn all 3 for the Daily Crown</b>`)
    + `<small>${today ? (e&&e.n>1 ? "×"+e.n+" all time" : "your first") : got+" of 3 so far"+(e ? " · ×"+e.n+" all time" : "")}</small></span>`;
}
/* ---------- sheets: the app's one layout ---------- */
/* a medal card in a sheet: art, rarity, name, what it asks, and how far along you are */
function medalCardHTML(md, earned, o){
  o = o || {};
  const R=RARITY[md.rarity]||RARITY.common, p=earned?null:medalProg(md);
  const bar = p && p.f!=null ? `<i class="sqbar"><u class="acc" style="width:${p.f>0 ? Math.max(3,Math.round(p.f*100)) : 0}%"></u></i>` : "";
  const state = earned ? `<em class="md-ok">${o.okTxt||"Earned ✓"}</em>` : p ? `${bar}<em>${medalProgTxt(md,p)}</em>` : (o.noneTxt ? `<em>${o.noneTxt}</em>` : "");
  return `<button type="button" class="mdcard r-${md.rarity}${earned?" on":""}" data-mid="${md.id}" aria-label="${esc(medalAria(md,earned,p))}">`
    + `<span class="md-art">${medalArt(md,earned,{pct:p&&p.f})}</span>`
    + `<span class="md-t"><i class="mrar r-${md.rarity}">${R.label}${md.goal&&md.kind!=="special"?` · ${esc(md.goal)}`:""}</i><b>${esc(md.name)}</b><small>${esc(md.desc)}</small>${state}</span></button>`;
}
function openDailySheet(){
  const featured=dailyMedals(todayStr()), crown=MDEF.find(m=>m.id==="crown");
  const got=featured.filter(m=>medalEarnedToday(m.id)).length, ce=medalCase().crown;
  document.getElementById("infoTitle").textContent="Today's medals";
  document.getElementById("infoBody").innerHTML=
    uiCap(`Three new medals every day: one easy, one medium and one hard, picked by the date. Earn all three for the <b>Daily Crown</b>.`)
    + `<div class="mdcards">`+featured.map(md=>medalCardHTML(md, medalEarnedToday(md.id), {okTxt:"Earned today ✓"})).join("")
    + `<div class="mdcard mdcrown${medalEarnedToday("crown")?" on":""}" data-mid="crown"><span class="md-art">${medalArt(crown,medalEarnedToday("crown"),{pct:got/3})}</span>`
    + `<span class="md-t"><i class="mrar r-legendary">Legendary</i><b>Daily Crown</b><small>${medalEarnedToday("crown")?"All three earned today.":got+" of 3 earned today."}${ce?` ×${ce.n} all time.`:""}</small></span></div></div>`
    + uiSub("Lifetime medals")
    + `<div class="wocap" style="margin-bottom:12px">Streaks, all-time totals and firsts are checked in the background and land in your case when you get there.</div>`
    + `<button class="mcasebtn" id="openCaseBtn">Open medal case · ${caseGot()}/${caseMedals().length}</button>`;
  document.getElementById("infoSheet").classList.add("open");
  document.querySelectorAll("#infoBody .mdcard[data-mid]").forEach(b=>b.onclick=()=>openMedalDetail(b.dataset.mid));
  document.getElementById("openCaseBtn").onclick=()=>{ document.getElementById("infoSheet").classList.remove("open"); openMedalCase(); };
}
function openMedalDetail(id){
  const md=MDEF.find(m=>m.id===id); if(!md) return;
  const c=medalCase(), e=c[id], R=RARITY[md.rarity]||RARITY.common, p=e?null:medalProg(md);
  const feat=dailyMedals(todayStr()).some(m=>m.id===id);
  const ofR=caseMedals().filter(m=>m.rarity===md.rarity), gotR=ofR.filter(m=>c[m.id]).length;
  const sq=[];
  if(e){
    sq.push(uiSq("Earned", mDate(e.d), null, e.n>1 ? "most recently "+mDate(e.ld) : md.kind==="life" ? "a lifetime medal, yours to keep" : "your first time"));
    sq.push(uiSq("Times", "×"+(e.n||1), null, md.kind==="daily" ? "once each day it's featured and you hit it" : md.id==="crown" ? "once each day you earn all three" : md.kind==="life" ? "earned once" : "carried over"));
  } else if(p && p.f!=null){
    /* a percent medal shows where you are (120%) against what it needs (150%), not "80% of the way" */
    const pc = MUNIT[mFam(md)]==="%" && !p.water; /* water counts in your units now ("18 of 64 oz") */
    sq.push(uiSq(md.kind==="daily" ? "Today" : "So far", Math.round(pc ? p.v : p.f*100)+"%", p.f*100, pc ? "it needs "+Math.round(p.t)+"%" : medalProgTxt(md,p), {tone:"acc"}));
  } else if(p){
    sq.push(uiSq("Today", medalProgTxt(md,p).split(",")[0], null, "it counts once the day is logged", {tone:""}));
  } else {
    sq.push(uiSq("Status", "Not yet", null, md.kind==="daily" ? (feat ? "one of today's three" : "comes up in the daily rotation") : md.id==="crown" ? "earn all three of today's medals" : md.kind==="special" ? "from the old medal system" : "Fuel checks it in the background", {none:true}));
  }
  sq.push(uiSq("Rarity", R.label, null, R.metal+" · "+gotR+" of "+ofR.length+" "+R.label.toLowerCase()+" earned"));
  const fam=medalFamily(md);
  const ladder = fam.length>1 ? uiSub(esc(md.name)+" · "+fam.filter(m=>c[m.id]).length+" of "+fam.length+" earned")
    + `<div class="mtiers">`+fam.map(m=>{ const me=!!c[m.id], mp=me?null:medalProg(m);
        return `<button type="button" class="mtier${m.id===id?" cur":""}${me?" on":""}" data-mid="${m.id}" aria-label="${esc(medalAria(m,me,mp))}"><span class="mti-art">${medalArt(m,me,{pct:mp&&mp.f})}</span><small>${esc(mTierLbl(m))}</small></button>`; }).join("")+`</div>` : "";
  const how = md.kind==="daily" ? (feat ? "One of today's three: hit it before midnight." : "A daily medal: it can only be earned on a day it's one of the three.")
    : md.kind==="life" ? "A lifetime medal: Fuel checks it in the background and it lands in your case when you get there."
    : md.id==="crown" ? "Earn all three of a day's medals and they merge into the crown. You can earn it every day." : "Carried over from the original 3-medal system.";
  document.getElementById("infoTitle").textContent=md.name;
  document.getElementById("infoBody").innerHTML=
    `<div class="mdhero r-${md.rarity}${e?" on":""}"><span class="mdh-art">${medalArt(md,!!e,{pct:p&&p.f})}</span>`
    + `<span class="mdh-t"><i class="mrar r-${md.rarity}">${R.label}${md.goal&&md.kind!=="special"?` · ${esc(md.goal)}`:""}</i><b>${esc(md.desc)}</b></span></div>`
    + uiSqs(sq) + ladder + uiCap(how);
  document.getElementById("infoSheet").classList.add("open");
  /* a long ladder (On a Roll has 8 tiers) scrolls sideways: bring the open tier into view */
  const lad=document.querySelector("#infoBody .mtiers"), cur=lad&&lad.querySelector(".mtier.cur");
  if(cur && lad.scrollWidth>lad.clientWidth) lad.scrollLeft=Math.max(0, cur.offsetLeft-(lad.clientWidth-cur.offsetWidth)/2);
  document.querySelectorAll("#infoBody .mtier[data-mid]").forEach(b=>b.onclick=()=>{ if(b.dataset.mid!==id){ haptic(); openMedalDetail(b.dataset.mid); } });
}
/* ---------- medal case: its own page ---------- */
const CAT_LABEL={goal:"Goals",protein:"Protein",meals:"Meals",water:"Water",fiber:"Fiber",variety:"Variety",streak:"Streaks",weigh:"Weigh-ins",volume:"All-time",first:"Firsts",time:"Time",photo:"Photos",create:"Created",crown:"Crowns"};
/* 2026.12.02-p: the rarity counts are squares that work as tabs (All, or one rarity) */
let mCaseTab = "all";
/* the nearest medals: the next tier of each lifetime family you're part way to, closest first */
function medalNext(n){
  const c=medalCase(), seen=new Set(), out=[];
  MDEF.forEach(md=>{ if(md.kind!=="life" || c[md.id] || seen.has(mFam(md))) return; seen.add(mFam(md));
    const p=medalProg(md); if(p && p.f!=null && p.f>0 && p.f<1) out.push({md, p}); });
  return out.sort((a,b)=>b.p.f-a.p.f).slice(0, n||3);
}
function renderMedalCase(){
  const c=medalCase(), all=caseMedals(), n=caseGot();
  const bar=document.getElementById("mCaseBar");
  if(bar){
    const tabs=[["all","All",n,all.length,"var(--acc-ink)"]].concat(RORDER.map(r=>{
      const ms=all.filter(m=>m.rarity===r);
      return [r,(RARITY[r]&&RARITY[r].label)||r,ms.filter(m=>c[m.id]).length,ms.length,(RARITY[r]&&RARITY[r].bar)||"var(--ink)"]; }));
    bar.innerHTML=tabs.map(([k,l,got,tot,col])=>`<button type="button" class="rtab r-${k}${k===mCaseTab?" on":""}" data-rtab="${k}" aria-pressed="${k===mCaseTab}"><span>${k!=="all"?`<i class="rcoin r-${k}"></i>`:""}${esc(l)}</span><b>${got}<small>/${tot}</small></b><i class="sqbar"><u style="width:${tot?Math.max(3,Math.round(got/tot*100)):0}%;background:${col}"></u></i></button>`).join("");
    bar.querySelectorAll("[data-rtab]").forEach(b=>b.onclick=()=>{ mCaseTab=b.dataset.rtab; haptic(); renderMedalCase(); });
  }
  const host=document.getElementById("mCaseGroups");
  if(!host) return;
  host.innerHTML=RORDER.filter(r=>mCaseTab==="all"||r===mCaseTab).map(r=>{
    const ms=all.filter(m=>m.rarity===r), rn=ms.filter(m=>c[m.id]).length;
    const label=(RARITY[r]&&RARITY[r].label)||r;
    return `<div class="flabel mc-lbl"><i class="rcoin r-${r}"></i>${esc(label)} · ${rn}/${ms.length}</div>`
      +`<div class="casegrid">`+ms.map(md=>{ const e=c[md.id], p=e?null:medalProg(md);
        return `<button type="button" class="medal mcell r-${md.rarity}${e?" on":""}" data-m="${md.id}" aria-label="${esc(medalAria(md,!!e,p))}">`
          + `<span class="mc-art">${medalArt(md,!!e,{pct:p&&p.f})}${e&&e.n>1?`<i class="mx">×${e.n}</i>`:""}</span>`
          + `<b>${esc(md.name)}</b><small>${esc(md.kind==="special"?(md.id==="crown"?"all 3 in a day":"old system"):md.goal||"")}</small></button>`; }).join("")+`</div>`;
  }).join("");
  host.querySelectorAll(".medal").forEach(b=>b.onclick=()=>openMedalDetail(b.dataset.m));
}
function renderMedalsPage(){
  const c=medalCase(), feat=dailyMedals(todayStr());
  const mm=document.getElementById("mMedals");
  if(!mm) return;
  mm.innerHTML=medalTodayHTML();
  mm.querySelectorAll(".medal").forEach(b=>b.onclick=()=>openMedalDetail(b.dataset.m));
  const tn=document.getElementById("mTodayN"); if(tn) tn.textContent=medalEarnedToday("crown") ? "Crowned" : feat.filter(m=>medalEarnedToday(m.id)).length+" of 3";
  const mh=document.getElementById("mMedalHint"); if(mh){ mh.innerHTML=medalHintHTML(); mh.onclick=openDailySheet; }
  /* the collection as squares */
  const st=document.getElementById("mStats");
  if(st){
    const ids=caseMedals().filter(m=>c[m.id]).map(m=>m.id), n=ids.length, tot=caseMedals().length, T=todayStr(), wk=addDays(T,-6);
    const week=ids.filter(k=>(c[k].ld||c[k].d||"")>=wk).length;
    const last=ids.sort((a,b)=>String(c[b].ld||c[b].d).localeCompare(String(c[a].ld||c[a].d)))[0], lm=last && MDEF.find(m=>m.id===last);
    const cr=c.crown ? c.crown.n||1 : 0;
    st.innerHTML=uiSq("Collected", n+"<small>/"+tot+"</small>", n/tot*100, Math.round(n/tot*100)+"% of the case", {tone:"acc"})
      + uiSq("Daily Crowns", String(cr), null, cr ? "most recently "+mDate(c.crown.ld) : "earn all 3 in a day")
      + uiSq("This week", String(week), null, week===1 ? "medal earned in the last 7 days" : "medals earned in the last 7 days")
      + uiSq("Latest", lm ? esc(lm.name) : "None yet", null, lm ? mDate(c[last].ld||c[last].d)+" · "+(RARITY[lm.rarity]||RARITY.common).label : "your first is a log away", {none:!lm});
  }
  /* the nearest medals */
  const nx=document.getElementById("mNext"), nc=document.getElementById("mNextCard");
  if(nx){
    const list=medalNext(3);
    if(nc) nc.style.display=list.length ? "" : "none";
    nx.innerHTML=`<div class="mdcards">`+list.map(o=>medalCardHTML(o.md,false)).join("")+`</div>`;
    nx.querySelectorAll(".mdcard[data-mid]").forEach(b=>b.onclick=()=>openMedalDetail(b.dataset.mid));
  }
  renderMedalCase();
}
/* jump to the case from the daily sheet */
function openMedalCase(){
  showView("medals");
}

function avatarHTML(pr, px){
  const initial = ((pr.name||"").trim().charAt(0)||"•").toUpperCase();
  const im = safeImg(pr.img);
  return im ? `<img src="${im}" alt="Profile photo">` : `<span>${esc(initial)}</span>`;
}
/* 2026.12.06-h: the bar's background. Its top edge is flat across the middle (under the + and Foods) and
   eases DOCK_DIP pt down on each side with an S-curve (flat at both ends), reaching the bottom right at
   the Diary and Profile circles' centres, so the edge passes behind them the way it does behind the +.
   Measured from the real buttons, so it fits every phone width; redrawn when the bar resizes. */
const DOCK_DIP = 14;
function dockBgPath(W, H, cx, a, b){
  const n = v => Math.round(v*100)/100, k = (b-a)/2, S = DOCK_DIP;
  const top = `M0 ${S}L${n(cx-b)} ${S}C${n(cx-b+k)} ${S} ${n(cx-a-k)} 0 ${n(cx-a)} 0L${n(cx+a)} 0C${n(cx+a+k)} 0 ${n(cx+b-k)} ${S} ${n(cx+b)} ${S}L${n(W)} ${S}`;
  return {edge: top, fill: top + `L${n(W)} ${n(H)}L0 ${n(H)}Z`};
}
let dockBgKey = "";
function paintDockBg(){
  const nav = document.querySelector(".tabbar.dock"), svg = nav && nav.querySelector(".dock-bg"); if(!svg) return;
  const fab = document.getElementById("tabFab"), mini = nav.querySelector(".dock-mini .mini-circ"), ctr = nav.querySelector(".dock-center");
  const nr = nav.getBoundingClientRect(), W = nr.width, H = nr.height;
  if(!(W > 0) || !fab || !mini || !ctr) return;
  const fr = fab.getBoundingClientRect(), mr = mini.getBoundingClientRect();
  const cx = fr.left + fr.width/2 - nr.left;
  const a = ctr.getBoundingClientRect().width/2 + 2;                       /* flat a little past the Foods button */
  const b = Math.max(a + 24, cx - (mr.left + mr.width/2 - nr.left));       /* down by the small circles' centres */
  const key = [W, H, cx, a, b].map(v => Math.round(v)).join();
  if(key === dockBgKey) return; dockBgKey = key;
  const p = dockBgPath(W, H, cx, a, b);
  svg.setAttribute("viewBox", "0 0 "+W+" "+H);
  svg.querySelector(".db-fill").setAttribute("d", p.fill);
  svg.querySelector(".db-edge").setAttribute("d", p.edge);
}
(function(){
  const nav = document.querySelector(".tabbar.dock"); if(!nav) return;
  if(typeof ResizeObserver==="function") new ResizeObserver(()=>paintDockBg()).observe(nav);
  else window.addEventListener("resize", paintDockBg);
  paintDockBg();
})();
/* 2026.12.06-i: the app draws up under the iPhone status bar and Dynamic Island (black-translucent), where the
   clock and icons are always white. While a page's accent panel sits under them it shows through, so the
   colour runs to the top of the screen; once it scrolls away, the Diary summary bar slides in, or the page
   has a light title bar, #sbBand paints that strip in the accent colour. In the dark look everything under
   it is already dark, so the strip stays clear (styles.css). */
function paintStatusBand(){
  const heroes = '.progcard, .bodycard, .goalbig, .pfhero, #profPanels > .punit[data-pid="goals"]:first-child';
  const band = document.getElementById("sbBand"), v = activeViewEl(); if(!band) return;
  const sat = band.getBoundingClientRect().height, sum = document.getElementById("dSum");
  const clear = !!v && !(v.id==="view-diary" && sum && sum.classList.contains("show")) &&
    Array.prototype.some.call(v.querySelectorAll(heroes), el => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.top <= 6 && r.bottom >= sat;      /* 6: a page fades in from 4px down */
    });
  document.body.classList.toggle("sb-solid", !clear);
}
(function(){
  const paint = () => paintStatusBand();
  document.addEventListener("scroll", paint, {capture:true, passive:true});   /* any page scrolling (fires once a frame) */
  document.addEventListener("animationend", paint, true);                     /* a page has finished fading in */
  window.addEventListener("resize", paint);
  const sum = document.getElementById("dSum");                                /* the Diary summary bar sliding in or out */
  if(sum && typeof MutationObserver==="function") new MutationObserver(paint).observe(sum, {attributes:true, attributeFilter:["class"]});
  paint();
})();
/* 2026.12.06-g: the Diary button's circle is a ring of today's calories against today's goal (full at the
   goal; past it the ring stays full). VoiceOver hears it as part of the button's name. */
function paintDockRing(){
  const ring = document.getElementById("dockRing"); if(!ring) return;
  const td = todayStr(), eaten = totals(td).cal || 0, goal = dayGoal(td) || 0;
  const pct = goal>0 ? Math.max(0, Math.min(100, eaten/goal*100)) : 0;
  ring.setAttribute("stroke-dasharray", (Math.round(pct*10)/10)+" 100");
  const wrap = ring.closest(".dock-ring"); if(wrap){ wrap.toggleAttribute("data-full", pct>=100); wrap.toggleAttribute("data-empty", pct<0.5); }
  const btn = ring.closest("button");
  if(btn) btn.setAttribute("aria-label", goal>0 ? "Diary, "+Math.round(eaten/goal*100)+"% of today's calories" : "Diary");
}
/* 2026.12.06-c: the dock's Profile button shows your photo once you've added one */
const DOCK_PERSON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg>';
function paintDockAvatar(pr){
  const el = document.getElementById("dockAvatar"); if(!el) return;
  const im = safeImg((pr || {}).img);
  el.classList.toggle("photo", !!im);
  el.innerHTML = im ? `<img src="${im}" alt="">` : DOCK_PERSON;
}
function renderProfileStrip(){
  const pr = S.profile || {name:"", img:""};
  document.getElementById("pAvatar").innerHTML = avatarHTML(pr);
  paintDockAvatar(pr);
  paintDockRing();
  document.getElementById("pName").textContent = pr.name || "You";
  const pm = document.getElementById("pMedals");
  pm.innerHTML = medalRowHTML(todayStr());
  wireMedals(pm);
  paintMedalSub();
  checkMedals();
}
document.getElementById("pAvatar").onclick = ()=>showView("profile");
function renderProfileCard(){
  const pr = S.profile || {name:"", img:""};
  const sa = document.getElementById("sAvatar");
  if(sa) sa.innerHTML = avatarHTML(pr);
  const nm = document.getElementById("sName");
  if(nm && document.activeElement!==nm) nm.value = pr.name || "";
  paintScoreWheel();
  renderThemePicker();
  renderPhotoStrip();
}
document.getElementById("sName").addEventListener("change", e=>{
  if(!S.profile) S.profile = {};
  S.profile.name = e.target.value.trim() || "";
  save(); renderProfileStrip(); renderProfileCard(); if(curView==="profile") renderProfile();
});
document.getElementById("pPhotoFile").onchange = e=>{
  const file = e.target.files[0];
  if(!file) return;
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = ()=>{
    try{
      const max = 256, scale = Math.min(1, max/Math.max(img.width, img.height));
      const cv = document.createElement("canvas");
      cv.width = Math.max(1, Math.round(img.width*scale)); cv.height = Math.max(1, Math.round(img.height*scale));
      cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
      if(!S.profile) S.profile = {};
      S.profile.img = cv.toDataURL("image/jpeg", 0.85);
      save(); renderProfileCard(); renderProfileStrip(); if(curView==="profile") renderProfile();
    }catch(err){ fuelTell("Couldn't use that photo."); }
    URL.revokeObjectURL(url);
  };
  img.onerror = ()=>{ URL.revokeObjectURL(url); fuelTell("Couldn't read that photo."); };
  img.src = url;
};
/* ============ WATER TARGET (settings UI) ============ */
function paintWater(){
  const w = waterCalc();
  const hv = document.getElementById("waterHeadVal");
  if(hv) hv.textContent = "Auto";
  const av = document.getElementById("waterAutoVal");
  if(av) av.textContent = w.unset ? "Auto · add your stats" : "Auto · " + waterFmt(w.target*8) + " (" + w.target + " glasses)";
}
/* Macro split steppers (2026.10.14-i): % of the goal, GymGeek-style. The
   percentages shown are always derived from the stored grams, so the tiles,
   the segbar, and the steppers can never disagree. */
function paintSplit(){
  const g = S.goals, tot = goalTotal();
  const pc = v => tot>0 ? Math.round(v/tot*100)+"%" : "–";
  const eP = document.getElementById("spP"), eF = document.getElementById("spF"), eC = document.getElementById("spC");
  if(!eP) return;
  eP.textContent = pc((g.protein||0)*4);
  eF.textContent = pc((g.fat||0)*9);
  eC.textContent = pc((g.carbs||0)*4);
  document.getElementById("splitReset").style.display = g.splitPct ? "" : "none";
}
document.querySelectorAll("#splitCtl .sbtn").forEach(b=>b.onclick=()=>{
  const g = S.goals, tot = goalTotal(); if(!(tot>0)) return;
  if(!g.splitPct) g.splitPct = { p: Math.round((g.protein||0)*4/tot*100), f: Math.round((g.fat||0)*9/tot*100) };
  const np = g.splitPct.p + (b.dataset.sp==="p" ? parseInt(b.dataset.d, 10) : 0);
  const nf = g.splitPct.f + (b.dataset.sp==="f" ? parseInt(b.dataset.d, 10) : 0);
  if(np<5 || np>45 || nf<10 || nf>50 || (100-np-nf)<20) return; /* keep the split sane */
  g.splitPct = {p: np, f: nf};
  commitGoals("split");
  renderGoals(); renderDiary();
});
document.getElementById("splitReset").onclick = ()=>{
  S.goals.splitPct = null;
  commitGoals("split-reset");
  renderGoals(); renderDiary();
};
function renderGoals(){
  const g = S.goals, tot = goalTotal();
  document.getElementById("goalTotal").textContent = tot>0 ? Math.round(tot).toLocaleString() : "—";
  document.getElementById("gmCg").textContent = Math.round(g.carbs||0).toLocaleString();
  document.getElementById("gmPg").textContent = Math.round(g.protein||0).toLocaleString();
  document.getElementById("gmFg").textContent = Math.round(g.fat||0).toLocaleString();
  renderGoalsProfile();
  paintAdaptive();
  document.querySelectorAll("#goalMode .chip").forEach(c=>{
    const r = parseFloat(c.dataset.r);
    const sel = S.goals.surplusMode==="rate" ? Math.abs((S.goals.gainRate||0)-r)<0.01 : (r===0 && S.goals.mode==="maintain");
    c.classList.toggle("sel", sel);
  });
  paintSplit();
  paintGainProj();
  updateMacroSplit(); paintWater();
  if(typeof paintGoalsHealth==="function") paintGoalsHealth(); /* js/health.js: Apple Health stats + watch-measured activity */
  paintGoalHow();
  const bv = document.getElementById("view-body"); if(bv && bv.classList.contains("active")) paintBodyMatch();
}
/* ============ ABOUT YOU + HOW IT'S SET (2026.12.03) ============
   The user's ask: "improve profile > data match so user intake is accurate and it gives a spot on
   goal based on collected data and starting data". About you holds the stats the goal starts from
   and a Data match card: the weight the goal uses (a one-off reading is held, with It's right /
   Delete it), how much of the last 3 weeks is logged start to finish, what your stats and your own
   data each say you burn, and whether they agree. The Calorie Goal page shows how the number is
   built (stats, data correction, gain rate) with the switch for the data correction. Every line
   reads the functions the goal itself runs on (goodWeights, goalWeight, formulaGoal,
   calibrationCalc, the stamped S.goals.formula), so these pages can't disagree with the goal. */
function htText(inches, met){
  if(!(inches>0)) return "";
  if(met) return Math.round(inches*2.54)+" cm";
  let ft = Math.floor(inches/12), inch = Math.round((inches-ft*12)*10)/10;
  if(inch>=12){ ft += 1; inch = Math.round((inch-12)*10)/10; }
  return ft+" ft "+inch+" in";
}
function profileLine(noWeight){
  const p = S.goals.profile||{}, parts = [];
  if(p.sex) parts.push(/^f/i.test(p.sex) ? "Female" : "Male");
  const age = effAge(p); if(age>0) parts.push(age+" yrs");
  const ht = htText(p.heightIn, p.units==="met"); if(ht) parts.push(ht);
  const gw = goalWeight(); if(gw.lb>0 && !noWeight) parts.push(wDisp(gw.lb).toFixed(1)+" "+wUnit());
  const t = actTier(p); if(t) parts.push(t.label);
  return parts.join(" · ");
}
const shortDate = d => new Date(d+"T12:00:00").toLocaleDateString(undefined,{month:"short", day:"numeric"});
function bodyMatch(){
  const g = S.goals, p = g.profile||{}, gw = goodWeights(), ready = profileReady(), wu = wUnit(), on = g.calib !== false;
  const fg = ready ? formulaGoal() : null, cb = calibrationCalc(fg);
  const kc = v => Math.round(v).toLocaleString()+" kcal", f1 = v => wDisp(v).toFixed(1);
  const rows = [];
  if(!ready) rows.push({lvl:"warn", t:"Your stats", v:"Missing", s:"Add your "+profileMissingText()+" below. Your goal starts from them."});
  else if(fg) rows.push({lvl:"ok", t:"Your stats say", v:kc(fg.maintenance), s:"What you burn a day: "+String(fg.eq).split(":")[0]+" BMR "+fg.bmr.toLocaleString()+" × "+fg.tierLabel+" "+fg.pal+"."});
  const gwt = goalWeight(), last = gw.latest;
  if(!last) rows.push({lvl:"info", t:"Weight your goal uses", v:p.weightLb>0 ? f1(p.weightLb)+" "+wu : "—",
    s:"No weigh-ins yet, so it's the weight below. Weigh in a few mornings a week and your goal follows your 7-day average."});
  else {
    const lastG = gw.good.length ? gw.good[gw.good.length-1] : last;
    const ago = Math.round((new Date(todayStr()+"T12:00:00") - new Date(lastG.d+"T12:00:00"))/864e5);
    const agoT = ago<=0 ? "today" : ago===1 ? "yesterday" : ago+" days ago";
    rows.push({lvl: ago>10 ? "warn" : "ok", t:"Weight your goal uses", v:f1(gwt.lb)+" "+wu,
      s:gwt.src.charAt(0).toUpperCase()+gwt.src.slice(1)+" · last counted weigh-in "+agoT+(ago>10 ? ". Weigh in so your goal keeps up with you." : ".")});
  }
  if(gw.held){ const h = gw.held;
    rows.push({lvl:"warn", k:"held", d:h.d, t:"Held for a check", v:shortDate(h.d)+" · "+f1(h.w)+" "+wu,
      s:(h.off>0 ? "+" : "−")+f1(Math.abs(h.off))+" "+wu+" from the weigh-in before it, more than a body changes that fast. A typo or a one-off (a salty meal, travel) shouldn't move your goal, so it counts once your next weigh-in backs it up."});
  }
  const older = gw.flagged.filter(f=>!(gw.held && f.d===gw.held.d)).length;
  if(older) rows.push({lvl:"info", t:"One-off readings left out", v:String(older),
    s:"Each is far from the readings on both sides, so it stays in your history but not in your trend or goal."});
  if(ready){
    const full = cb.days||0;
    rows.push({lvl: full>=14 ? "ok" : "info", t:"Days logged in full", v:full+" of 21",
      s: full>=14 ? "Enough to check your stats against what really happens." : "Your own data counts once 10+ full days and 10+ days of weigh-ins are in. A day counts when it's logged start to finish."});
  }
  if(ready && cb.D!=null){
    const sub = cb.state==="ok"
      ? "From what you ate and how your weight moved. " + (on ? "Your goal uses "+Math.round(cb.w*100)+"% of the difference: "+(cb.adj>=0 ? "+" : "−")+Math.abs(cb.adj)+" kcal." : "Not used: Adjust from my data is off (Calorie Goal).")
      : cb.state==="low" ? "Less than you'd burn on a day sitting still ("+cb.lo.toLocaleString()+" kcal, your resting burn × 1.2), so some food probably isn't logged, or your weight moved for another reason (water, creatine, a new scale). Your goal stays on your stats."
      : "Far more than your stats say: some food may be logged twice, or you're losing water weight. Your goal stays on your stats.";
    rows.push({lvl: cb.state==="ok" ? "ok" : "warn", t:"Your data says", v:kc(cb.D), s:sub});
  } else if(ready && cb.state==="shift" && cb.shift){
    rows.push({lvl:"info", t:"Your data says", v:"Restarting", s:"Your weight stepped around "+shortDate(cb.shift)+" (a new scale, or water). Your data restarts from there and counts again after about 10 days."});
  }
  let st;
  if(!ready) st = {lvl:"warn", t:"Add your stats to set your goal"};
  else if(gw.held) st = {lvl:"warn", t:"A weigh-in is held for a check"};
  else if(cb.state==="low" || cb.state==="high") st = {lvl:"warn", t:"Your log and your weight don't add up yet"};
  else if(cb.state==="ok" && on) st = {lvl:"ok", t: cb.adj ? "Goal tuned to your data ("+(cb.adj>0 ? "+" : "−")+Math.abs(cb.adj)+"\u00a0kcal)" /* 2026.12.10-c: "(−260 kcal)" stays on one line */ : "Your data agrees with your stats"};
  else if(cb.state==="ok") st = {lvl:"info", t:"Goal from your stats only"};
  else st = {lvl:"info", t:"Goal from your stats · learning from your log"};
  return {rows, st, cb};
}
function paintBodyMatch(){
  const box = document.getElementById("bodyMatch"); if(!box) return;
  const m = bodyMatch();
  box.innerHTML = '<div class="bm-head '+m.st.lvl+'"><i class="bm-dot"></i>'+esc(m.st.t)+'</div>' + m.rows.map(r=>
    '<div class="bm-row '+r.lvl+'"><div class="bm-top"><b>'+esc(r.t)+'</b><span>'+esc(r.v)+'</span></div><div class="bm-sub">'+esc(r.s)+'</div>'
    +(r.k==="held" ? '<div class="bm-act"><button type="button" class="chip" data-bm="okw" data-d="'+esc(r.d)+'">It\'s right</button><button type="button" class="chip bm-del" data-bm="delw" data-d="'+esc(r.d)+'">Delete it</button></div>' : '')
    +'</div>').join("");
}
function renderBody(){
  renderGoalsProfile();
  paintBodyMatch();
  if(typeof paintGoalsHealth==="function") paintGoalsHealth();
}
/* the weigh-in is gone everywhere: the goal follows the newest one that's left */
function deleteWeighIn(d){
  S.weights = (S.weights||[]).filter(p=>p.d!==d);
  const rest = S.weights.slice().sort((a,c)=>a.d<c.d?-1:1);
  if(rest.length) syncWeightFromLog(rest[rest.length-1].w, rest[rest.length-1].d);
  else { S.goals.profile.weightLb = 0; S.goals.profHash = profHash(); commitGoals("weight-cleared"); } /* 2026.11.25-c: no weigh-ins left, the synced weight blanks and so does the goal */
}
document.getElementById("bodyMatch").addEventListener("click", async e=>{
  const b = e.target.closest("[data-bm]"); if(!b) return;
  const d = b.getAttribute("data-d");
  if(b.getAttribute("data-bm")==="okw") confirmWeighIn(d);
  else { if(!(await fuelAsk({title:"Delete the "+shortDate(d)+" weigh-in?", ok:"Delete", danger:true}))) return; deleteWeighIn(d); }
  save(); renderBody(); renderDiary();
});
function paintGoalHow(){
  const box = document.getElementById("goalHowRows"); if(!box) return;
  const g = S.goals, on = g.calib !== false, ci = g.calibInfo || {}, tot = goalTotal();
  const n = v => Math.round(v).toLocaleString(), sg = sgnInt;
  const row = (t, s, v, cls) => '<div class="ghow-row'+(cls ? " "+cls : "")+'"><span><b>'+esc(t)+'</b>'+(s ? '<span>'+esc(s)+'</span>' : "")+'</span><em>'+esc(v)+'</em></div>';
  const tg = document.getElementById("calibTgl"), tr = document.getElementById("calibRow");
  if(tg) tg.classList.toggle("on", on);
  if(tr) tr.setAttribute("aria-checked", on ? "true" : "false");
  const bv = document.getElementById("goalBodyVal"); if(bv) bv.textContent = profileLine() || "Add your stats";
  const note = document.getElementById("goalHowNote");
  if(!(g.maintenance>0)){
    box.innerHTML = '<div class="ghow-empty">Add your stats on About you and your goal is worked out from them, then checked against what you log.</div>';
    if(note) note.textContent = "";
    return;
  }
  const fm = g.formula && g.formula.maintenance>0 ? g.formula : null;
  const statsM = fm ? fm.maintenance : g.maintenance;
  const adj = g.derived && g.derived.src==="formula+data" ? g.maintenance - statsM : 0;
  const dataSub = !on ? "Off" : ci.state==="ok" ? "Last 3 weeks of your log and weigh-ins" : ci.state==="low" || ci.state==="high" ? "Not used: doesn't add up yet" : ci.state==="shift" ? "Restarting after a weight step" : "Learning: needs 10+ full days";
  const es = effSurplus(); /* 2026.12.04-c: what the goal really carries, after the floor */
  const rate = g.surplusMode==="rate" && g.gainRate>0 ? "+"+g.gainRate+" lb a week"
    : g.surplusMode==="rate" && g.gainRate<0 ? "−"+Math.abs(g.gainRate)+" lb a week"+(goalFloored() ? ", held at the "+n(calFloor())+" kcal floor" : "")
    : es>0 ? ({lean:"Lean bulk", bulk:"Bulk"})[g.mode] || "Surplus" : es<0 ? "Deficit"+(goalFloored() ? ", held at the "+n(calFloor())+" kcal floor" : "") : "Maintain";
  box.innerHTML =
    row("Your stats", fm ? "BMR "+n(fm.bmr)+" × "+fm.tierLabel+" "+fm.pal : "Maintenance", n(statsM)) +
    row("Your data", dataSub, adj ? sg(adj) : "±0") +
    row(es<0 ? "Loss rate" : "Gain rate", rate, es ? sg(es) : "±0") +
    row("Eat daily", "", n(tot)+" kcal", "tot");
  if(note){
    const gw = goalWeight().lb, lo = gw*0.0025, hi = gw*0.005, wu = wUnit();
    let t = !on ? "Your goal comes from your stats only. Turn this on to let your own log and weigh-ins correct it."
      : ci.state==="ok" ? "Over the last 3 weeks you burned about "+n(ci.D)+" kcal a day; your goal moves "+(ci.w||0)+"% of the way there."
      : ci.state==="low" || ci.state==="high" ? "Your log and your weight don't add up yet, so your goal stays on your stats. About you › Data match says why."
      : "Your own data starts counting after 10+ fully logged days and 10+ days of weigh-ins.";
    if(gw>0 && es<0) t += " Losing: 0.5–1% of your weight a week ("+wDisp(gw*0.005).toFixed(1)+"–"+wDisp(gw*0.01).toFixed(1)+" "+wu+" for you) keeps most of your muscle; keep protein high and keep lifting.";
    else if(gw>0 && !(es>0)) t += " Maintaining: day-to-day swings of 1–2% are water and food, not fat. Your trend staying within about ±"+wDisp(gw*0.0025).toFixed(1)+" "+wu+" a week is holding steady.";
    else if(gw>0) t += " Lean gain: research suggests 0.25–0.5% of your weight a week ("+wDisp(lo).toFixed(1)+"–"+wDisp(hi).toFixed(1)+" "+wu+" for you) keeps fat gain low.";
    note.textContent = t;
  }
}
function toggleCalib(){
  S.goals.calib = S.goals.calib === false; /* off → on, on → off */
  commitGoals("calib");
  save(); renderGoals(); renderDiary();
  showToast(S.goals.calib ? "Your goal adjusts from your data" : "Your goal uses your stats only");
}
document.getElementById("calibRow").addEventListener("click", toggleCalib);
document.getElementById("calibRow").addEventListener("keydown", e=>{ if(e.key==="Enter" || e.key===" "){ e.preventDefault(); toggleCalib(); } });
document.getElementById("goalBodyRow").onclick = ()=>showView("body");
document.getElementById("bodyInfo").onclick = ()=>openInfo("aboutyou");
function bodyBackNav(){ if(!(window.__goBack && window.__goBack())) showView(viewReturn); }
document.getElementById("bodyBack").onclick = bodyBackNav;
document.getElementById("bodyDone").onclick = ()=>{
  commitGoalsInputs();
  if(!profileReady()){ showToast("Still needed: "+profileMissingText()); focusMissingStat(); return; }
  S.goals.macroAuto = true;
  commitGoals("calculate");
  save(); renderDiary(); bodyBackNav();
};
function focusMissingStat(){
  const first = {sex:"pfSex", age:"pfAge", height:(S.goals.profile.units==="met" ? "pfHtCm" : "pfHtFt"), weight:"pfWeight", activity:"pfAct"}[profileMissing()[0]];
  const el = document.getElementById(first);
  if(el){ if(el.scrollIntoView) el.scrollIntoView({block:"center"}); if(el.focus) el.focus(); }
}
(function(){
  const pb = document.getElementById("pfBody"); if(!pb) return;
  pb.addEventListener("click", ()=>showView("body"));
  pb.addEventListener("keydown", e=>{ if(e.key==="Enter" || e.key===" "){ e.preventDefault(); showView("body"); } });
})();
/* Macro split: read-only analysis (2026.10.14-i). Percentages are % of the daily
   calorie goal, uncapped — if the numbers go past 100% that's the truth. */
function updateMacroSplit(){
  const g = S.goals, tot = goalTotal();
  const c = Math.max(0, g.carbs||0), p = Math.max(0, g.protein||0), f = Math.max(0, g.fat||0);
  const cc = c*4, pc = p*4, fc = f*9, sum = cc+pc+fc;
  const pg = v => tot>0 ? Math.round(v/tot*100)+"%" : "–";
  document.getElementById("gmCp").textContent = pg(cc);
  document.getElementById("gmPp").textContent = pg(pc);
  document.getElementById("gmFp").textContent = pg(fc);
  const kc = v => v>0 ? Math.round(v).toLocaleString()+" kcal" : "";
  document.getElementById("gmCk").textContent = kc(cc);
  document.getElementById("gmPk").textContent = kc(pc);
  document.getElementById("gmFk").textContent = kc(fc);
  const w = v => (sum>0 ? v/sum*100 : 0)+"%";
  document.getElementById("segC").style.width = w(cc);
  document.getElementById("segP").style.width = w(pc);
  document.getElementById("segF").style.width = w(fc);
  /* fiber: always the research auto-target now (14 g / 1,000 kcal) */
  const fi = fiberTarget();
  document.getElementById("gmFip").textContent = fi>0 ? Math.round(fi)+" g" : "–";
  /* do the macros actually add up to the goal? */
  const an = document.getElementById("macroAnalysis");
  if(!(tot>0)){ an.textContent = ""; return; }
  const diff = Math.round(sum-tot);
  let st = "Macros total " + Math.round(sum).toLocaleString() + " kcal";
  if(Math.abs(diff) > 5) st += " · " + Math.abs(diff).toLocaleString() + (diff>0 ? " over" : " under") + " the goal"; /* grams round, so a few kcal either way is the same goal */
  const pref = proteinRefWeight(), kg2 = pref.lb*KG_PER_LB; /* the weight the protein target is set from */
  if(kg2>0 && p>0) st += " · protein " + (p/kg2).toFixed(1) + " g/kg" + (pref.capped ? " of your weight at BMI 30 ("+wDisp(pref.lb).toFixed(0)+" "+wUnit()+")" : "");
  an.textContent = st;
  paintGoalChecks();
}
/* ---- Goal checks (2026.12.01-c): does the plan agree with itself? ----
   Calorie goal vs the macros it's split into, protein for your weight and goal, fat and
   carbs inside the ranges that keep training and health on track, the goal type vs its
   surplus, and the target weight vs the direction the plan moves you.
   Sources: protein 1.6 g/kg is where added muscle levels off (Morton et al. 2018 meta-
   analysis); 1.2 g/kg+ for active people keeping muscle (ISSN position stand 2017);
   fat 20–35% of calories (IOM/NASEM AMDR); carbs 3–5 g/kg for moderate training
   (ACSM / IOC sports nutrition consensus). */
function goalChecks(){
  const g = S.goals, tot = goalTotal(), out = [];
  if(!(tot>0)) return out;
  const ph = goalPhase(), label = PHASE_LABEL[ph], kg = proteinRefWeight().lb*KG_PER_LB; /* BMI-30 cap (2026.12.01-h) */
  const p = +g.protein||0, c = +g.carbs||0, f = +g.fat||0, sum = p*4 + c*4 + f*9;
  if((g.mode==="bulk" || g.mode==="lean") && !(+g.surplus>0))
    out.push({lvl:"warn", t:"Your goal says "+label.toLowerCase()+" but there's no calorie surplus, so the plan holds your weight. Pick a gain rate on this page."});
  /* 2026.12.04-c: the cut's own checks: the floor, and a pace past 1% of your weight a week */
  if(g.mode==="cut" && !(effSurplus()<0))
    out.push({lvl:"warn", t:"Your goal says cut but there's no calorie deficit, so the plan holds your weight. Pick a loss rate on this page."});
  if(goalFloored())
    out.push({lvl:"warn", t:"Your loss rate would put you under "+calFloor().toLocaleString()+" kcal a day, the lowest advised without a doctor (NIH). Your goal stops there, so expect to lose about "+wDisp(-effSurplus()*7/3500).toFixed(1)+" "+wUnit()+"/wk instead. Moving more is the safer way to lose faster."});
  if(ph==="cut"){
    const lbWk = -effSurplus()*7/3500, wNow = goalWeight().lb;
    if(wNow>0 && lbWk > wNow*0.01 + 0.05)
      out.push({lvl:"warn", t:"Losing "+wDisp(lbWk).toFixed(1)+" "+wUnit()+" a week is over 1% of your weight. Faster than that, more of what you lose is muscle (Helms 2014). The −0.5 rate is gentler."});
  }
  if(sum>0 && Math.abs(sum - tot) > tot*0.05)
    out.push({lvl:"warn", t:"Your macros add up to "+Math.round(sum).toLocaleString()+" kcal but your calorie goal is "+tot.toLocaleString()+" kcal. Meal plans and the day plan aim at the calorie goal, so the macro targets won't line up. Tap Calculate & Save to re-split them."});
  if(kg>0 && p>0){
    const gpk = p/kg, minP = ph==="maintain" ? 1.2 : 1.6;
    if(gpk < minP - 0.05) out.push({lvl:"warn", t:"Protein is "+gpk.toFixed(1)+" g/kg. For "+label.toLowerCase()+", aim for at least "+minP+" g/kg (about "+Math.round(minP*kg)+" g): "+
      (ph==="maintain" ? "that keeps muscle for people who train." : ph==="cut" ? "in a deficit, high protein is what keeps the weight you lose from being muscle." : "muscle gain levels off around 1.6 g/kg, so less than that leaves gains on the table.")});
    if(gpk > 3.0) out.push({lvl:"note", t:"Protein is "+gpk.toFixed(1)+" g/kg. Past about 2.2 g/kg it doesn't build more muscle; those calories could go to carbs for training."});
  }
  if(sum>0 && f>0){
    const fs = f*9/tot;
    if(fs < 0.20) out.push({lvl:"warn", t:"Fat is "+Math.round(fs*100)+"% of calories. Below 20% makes it hard to absorb vitamins A, D, E and K; 20–35% is the healthy range."});
    else if(fs > 0.40) out.push({lvl:"note", t:"Fat is "+Math.round(fs*100)+"% of calories, above the 20–35% range. That can be fine on a bulk, but it leaves less room for carbs to fuel training."});
  }
  if(kg>0 && c>0 && (ph==="bulk" || ph==="lean") && c/kg < 3)
    out.push({lvl:"note", t:"Carbs are "+(c/kg).toFixed(1)+" g/kg. For training while gaining, 3–5 g/kg keeps workouts fueled."});
  const gw = +g.weight||0, cur = goalWeight().lb, wu = wUnit();
  if(gw>0 && cur>0){
    const w1 = v => wDisp(v).toFixed(1);
    if((ph==="bulk" || ph==="lean") && gw < cur - 1) out.push({lvl:"warn", t:"Your target weight ("+w1(gw)+" "+wu+") is below your weight now ("+w1(cur)+" "+wu+"), but your plan is a "+label.toLowerCase()+". The plan moves you away from your target. Pick a loss rate to head down."});
    if(ph==="cut" && gw > cur + 1) out.push({lvl:"warn", t:"Your target weight ("+w1(gw)+" "+wu+") is above your weight now ("+w1(cur)+" "+wu+"), but your plan is a cut. The plan moves you away from your target. Pick a gain rate to head up."});
    if(ph==="maintain" && Math.abs(gw - cur) > 3) out.push({lvl:"note", t:"Maintain holds your weight, so it won't move you toward your target of "+w1(gw)+" "+wu+". Pick a "+(gw>cur ? "gain" : "loss")+" rate to get there."});
  }
  return out;
}
function paintGoalChecks(){
  const box = document.getElementById("goalWarn"); if(!box) return;
  const cs = goalChecks();
  box.innerHTML = cs.map(x=>'<div class="'+x.lvl+'">'+(x.lvl==="warn" ? "<b>Check:</b> " : "")+esc(x.t)+'</div>').join("");
  box.style.display = cs.length ? "" : "none";
}
document.querySelectorAll("#pfAct .chip").forEach(c=>c.onclick=()=>{
  commitGoalsInputs();
  S.goals.profile.activityKey = c.dataset.k;
  document.querySelectorAll("#pfAct .chip").forEach(x=>x.classList.toggle("sel", x===c));
  /* FORMULA LAW: the activity chip is a direct input to the goal —
     maintenance is BMR x this multiplier, re-derived on the tap. */
  commitGoals("activity");
  renderGoals(); renderDiary();
});
document.querySelectorAll("#pfUnits .chip").forEach(c=>c.onclick=()=>{
  commitGoalsInputs();
  S.goals.profile.units = c.dataset.u;
  save(); renderGoalsProfile(); renderAll(); /* 2026.12.03: Settings › Units, so every screen redraws in them */
});
document.querySelectorAll("#pfBmiScale .chip").forEach(c=>c.onclick=()=>{
  commitGoalsInputs();
  S.goals.profile.bmiScale = c.dataset.b==="lower" ? "lower" : "";
  save(); renderGoalsProfile(); renderProgress(); /* display only: the calorie goal doesn't use BMI cut-offs */
});
document.querySelectorAll("#pfSex .chip").forEach(c=>c.onclick=()=>{
  commitGoalsInputs();
  S.goals.profile.sex = c.dataset.x;
  document.querySelectorAll("#pfSex .chip").forEach(x=>x.classList.toggle("sel", x===c));
  commitGoals("profile"); /* single derivation — same rule as the activity chips */
  renderGoals(); renderDiary();
});
/* 2026.09.27-h: "Needs extra water" is a schedule-style switch row now */
function paintXWTgl(){ const c=document.getElementById("cXW"), b=document.getElementById("cXWTgl"), r=document.getElementById("cXWRow"); if(c&&b) b.classList.toggle("on", c.checked); if(c&&r) r.setAttribute("aria-checked", String(c.checked)); }
document.getElementById("cXWRow").onclick = ()=>{ const c=document.getElementById("cXW"); c.checked=!c.checked; paintXWTgl(); };
/* 2026.12.04-g: a switch VoiceOver reads and a keyboard flips, like the grocery switch */
document.getElementById("cXWRow").onkeydown = e=>{ if(e.key==="Enter" || e.key===" "){ e.preventDefault(); e.currentTarget.click(); } };
document.querySelectorAll("#goalMode .chip").forEach(c=>c.onclick=()=>{
  commitGoalsInputs();
  if(!(S.goals.maintenance>0)){ fuelTell(profileReady() ? "Tap Calculate & Save first." : "Add your " + profileMissingText() + " on Profile › About you first — the rate builds on your maintenance."); return; }
  const r = parseFloat(c.dataset.r);
  S.goals.gainRate = r;
  S.goals.surplusMode = "rate";
  S.goals.mode = r<0 ? "cut" : r===0 ? "maintain" : (r<=0.5 ? "lean" : "bulk"); /* labels other pages read; 2026.12.04-c: below 0 is a cut */
  commitGoals("rate"); /* surplus (rate x 500) + macros re-derive atomically */
  renderGoals(); renderDiary();
});
document.getElementById("goalsDone").onclick = ()=>{
  commitGoalsInputs();
  /* THE one calculation (2026.10.21-b): the formula from your stats (About you since 2026.12.03),
     corrected by your own log and weigh-ins when they add up (calibrationCalc). One button. */
  S.goals.macroAuto = true;
  if(S.goals.nutrTargets) delete S.goals.nutrTargets["Fiber"]; /* fiber is auto now */
  commitGoals("calculate");
  save(); paintAdaptive(); renderGoals(); renderDiary();
  /* never silently "not work": if there's still nothing to calculate from, put the cursor on the missing weight field */
  /* 2026.11.25-c: never leave with a blank goal and no reason — say what is missing and stay */
  /* 2026.12.03: the stats live on About you now, so that's where a missing one is filled in */
  if(!profileReady()){ showView("body"); showToast("Still needed: "+profileMissingText()); focusMissingStat(); return; }
  showView("profile");
};
/* Typed values commit on every field change (blur/return), so nothing the user
   typed can ever be lost or silently reverted — Calculate & Save finalizes. */
["pfAge","pfHtFt","pfHtIn","pfHtCm","pfWeight","pfFat","pfWaist"].forEach(id=>document.getElementById(id).addEventListener("change", ()=>{
  commitGoalsInputs();
  if(profileReady()) commitGoals("profile"); /* 2026.12.03: FORMULA LAW for typed stats too: the goal always matches the page */
  save(); paintMaintNote(); paintBodyMatch(); renderDiary();
})); /* 2026.10.21-e (audit): pfWaist was the only stats field with no instant commit */
document.getElementById("goalsBack").onclick = ()=>{ commitGoalsInputs(); save(); showView(viewReturn); };

/* ============ SETTINGS ============ */
/* Settings › Units (2026.12.03): an older profile with no units saved is imperial */
function paintUnitsPick(){
  const u = ((S.goals||{}).profile||{}).units==="met" ? "met" : "imp";
  document.querySelectorAll("#pfUnits .chip").forEach(c=>c.classList.toggle("sel", c.dataset.u===u));
  paintLookPick();
}
/* Settings › Appearance (2026.12.04-j): Light, Dark, or Auto (the iPhone's own setting). js/theme.js
   keeps the choice and flips <html class="dark">; colours baked into SVG by JS (tc()) need a redraw. */
function paintLookPick(){
  if(typeof fuelLook==="undefined") return;
  const v = fuelLook.get();
  document.querySelectorAll("#pfLook .chip").forEach(c=>{ const on = c.dataset.look===v; c.classList.toggle("sel", on); c.setAttribute("aria-checked", on); });
}
document.querySelectorAll("#pfLook .chip").forEach(c=>c.onclick=()=>{ if(typeof fuelLook!=="undefined"){ fuelLook.set(c.dataset.look); paintLookPick(); } });
if(typeof fuelLook!=="undefined") fuelLook.onChange(()=>{ applyTheme(themeColor()); renderAll(); paintLookPick(); });
function renderSettings(){
  const g = S.goals;
  renderProfileCard();
  paintUnitsPick();
  /* Profile hero (2026.10.14-i): painted from S.goals — the same stored
     maintenance/surplus/macros the Goals page runs on. Never the formula. */
  const hg = document.getElementById("pfHeroGoal");
  if(hg){
    hg.textContent = goalTotal()>0 ? Math.round(goalTotal()).toLocaleString() : "—";
    /* 2026.11.25-c: no surplus = maintaining, whatever the stored mode says */
    const es = effSurplus(); /* 2026.12.04-c: a deficit reads as one */
    const md = document.getElementById("pfHeroMode"); if(md) md.textContent = !(g.maintenance>0) ? "not set" : es<0 ? "Cut" : !(es>0) ? "Maintain" : (({lean:"Lean Bulk", bulk:"Bulk", maintain:"Maintain", custom:"Custom"})[g.mode] || ""); /* local map: renderSettings runs at boot, before MODE_LABEL's script */
    const hs = document.getElementById("pfHeroSub");
    if(hs) hs.textContent = g.maintenance > 0
      ? Math.round(g.maintenance).toLocaleString() + " maintenance " + (es<0 ? "− " + Math.abs(es).toLocaleString() + " deficit" : "+ " + Math.round(es).toLocaleString() + " surplus")
      : (profileReady() ? "Tap to calculate your goal" : "Add your " + profileMissingText() + " to calculate your goal" + (typeof hlCanFill==="function" && hlCanFill() ? " · Apple Health can fill some of these" : ""));
    const hp = document.getElementById("pfHeroP"); if(hp) hp.textContent = g.protein>0 ? g.protein + "g" : "—";
    const hc = document.getElementById("pfHeroC"); if(hc) hc.textContent = g.carbs>0 ? g.carbs + "g" : "—";
    const hf = document.getElementById("pfHeroF"); if(hf) hf.textContent = g.fat>0 ? g.fat + "g" : "—";
  }
  document.getElementById("appVer").textContent = "Fuel " + APP_VERSION;
    const mrv=document.getElementById("medalCaseRowVal"); if(mrv) mrv.textContent=caseGot()+"/"+caseMedals().length;
  const swv=document.getElementById("schedRowVal"); if(swv) swv.textContent=workDaysSummary();
  const srv=document.getElementById("snapRowVal"); if(srv) srv.textContent=listSnapshots().length+" saved";
  const grv=document.getElementById("grocRowVal"); if(grv){ const gl=(S.groceries||[]); const left=gl.filter(i=>!i.done).length; grv.textContent = gl.length ? (left ? left+" to buy" : "All bought") : "Empty"; }
}
/* ============ GROCERIES (2026.11.12-a) ============
   Weekly shopping list at the top of Settings. Categories are automatic —
   derived from each food's name/kind and ordered like a store path. Photos
   and nutrition come from the food library (the same records logging uses).
   Patterns borrowed from AnyList (auto-categories in aisle order, staples
   and recents one tap away, one reusable weekly list) and Cooklist
   (restock prediction from consumption history). "Running low?" reads the
   last 14 days of diary logs — servings eaten and days eaten — and shows
   its basis per item; pack counts use the food's package size (ps). */
const GROC_CATS = ["Produce","Meat & Seafood","Dairy & Eggs","Bakery & Grains","Pantry","Frozen","Drinks","Snacks","Household","Supplements","Other"];
function grocCategory(f){
  if(f && typeof f === "object" && f.kind === "supp") return "Supplements";
  const n = ((f && typeof f === "object" ? f.n : f) || "").toLowerCase();
  const has = (...ws) => ws.some(w => n.indexOf(w) >= 0);
  if(has("paper towel","dish soap","detergent","trash bag","foil","cleaner","batteries","shampoo","toothpaste","laundry")) return "Household";
  if(has("frozen","ice cream")) return "Frozen";
  if(has("soup","broth")) return "Pantry";
  if(has("banana","apple","avocado","lettuce","tomato","onion","garlic","lemon","lime","orange","grape","berr","spinach","kale","carrot","potato","broccoli","cucumber","celery","zucchini","squash","melon","peach","pear","plum","mango","pineapple","fruit","salad","mushroom","bell pepper")) return "Produce";
  if(has("beef","chicken","turkey","pork","bacon","sausage","ham","steak","salmon","tuna","shrimp","crab","lobster","tilapia","fish","meatball","jerky","ground")) return "Meat & Seafood";
  if(has("peanut butter","almond butter","nut butter")) return "Pantry";
  if(has("milk","cheese","yogurt","egg","butter","cream","cottage","mozzarella","cheddar","parmesan")) return "Dairy & Eggs";
  if(has("bread","bagel","tortilla","wrap","bun","muffin","pancake","waffle","rice","oat","pasta","macaroni","noodle","cereal","flour","quinoa","spaghetti","croissant","dough")) return "Bakery & Grains";
  if(has("juice","soda","coffee","tea","lemonade","kombucha","drink","sparkling")) return "Drinks";
  if(has("chips","cookie","cracker","candy","chocolate","popcorn","pretzel","granola","trail mix","snack")) return "Snacks";
  if(has("oil","sauce","marinara","honey","jam","jelly","syrup","spice","salt","sugar","vinegar","dressing","mayo","ketchup","mustard","beans","salsa","seasoning","powder")) return "Pantry";
  return "Other";
}
function grocItems(){ if(!Array.isArray(S.groceries)) S.groceries = []; return S.groceries; }
/* ============ GROCERY ITEM OR NOT (2026.11.30-j) ============
   Each food is a grocery item or not (fast food, restaurant meals). Your own foods keep it
   on the food (f.groc); other foods you log keep it in S.grocFlags. Not set yet: a food from
   a known fast-food chain or restaurant isn't one, everything else is. Only grocery items
   show in Groceries suggestions, staples and the food list there. */
const GROC_FASTFOOD = /mcdonald|burger king|wendy|taco bell|chick-?fil-?a|\bkfc\b|popeyes|subway|chipotle|domino|pizza hut|papa john|five guys|in-?n-?out|\bsonic\b|arby|jack in the box|panda express|starbucks|dunkin|culver|whataburger|raising cane|wingstop|jimmy john|panera|qdoba|\bcava\b|sweetgreen|shake shack|dairy queen|little caesars|del taco|el pollo|carl'?s jr|hardee|zaxby|bojangles|white castle|steak n shake|applebee|chili'?s|olive garden|ihop|denny|on the border|\brestaurant\b|fast foods?\b|food truck|drive[- ]thru/i;
function isGrocery(f){
  const n = typeof f==="string" ? f : (f && f.n);
  if(!n || n==="Quick add" || n==="Photo log") return false;
  const cf = (S.customFoods||[]).find(x=>x.n===n);
  if(cf && typeof cf.groc==="boolean") return cf.groc;
  const fl = S.grocFlags && S.grocFlags[n];
  if(typeof fl==="boolean") return fl;
  const food = cf || findFood(n);
  if(!food) return false; /* a logged name that isn't a food (a named quick add) */
  return !GROC_FASTFOOD.test((food.loc||"")+" "+food.n);
}
function setGrocery(n, on){
  const cf = (S.customFoods||[]).find(x=>x.n===n);
  if(cf) cf.groc = !!on; else (S.grocFlags = S.grocFlags || {})[n] = !!on;
  save();
}
/* a new food from a place: follow what your other foods from that place are; else the chain list */
function grocDefaultFor(loc, name){
  const l = String(loc||"").trim().toLowerCase();
  if(l){
    const same = (S.customFoods||[]).filter(f=>f.loc && f.loc.trim().toLowerCase()===l && typeof f.groc==="boolean");
    if(same.length) return same.filter(f=>f.groc).length >= same.length/2;
  }
  return !GROC_FASTFOOD.test(l+" "+(name||""));
}
function grocFood(name){ try{ return findFood(name) || null; }catch(e){ return null; } }
function grocNutrLine(f){
  if(!f) return "";
  let s = Math.round(f.cal || 0) + " kcal · P" + Math.round(f.p || 0) + " C" + Math.round(f.c || 0) + " F" + Math.round(f.f || 0);
  if(f.s) s += " · " + f.s;
  return s;
}
function grocThumb(f){
  const im = f && (safeImg(f.img) || foodPhoto(f.n));
  const fit = f ? planFitAttr(f) : "";
  if(im) return `<img class="gthumb" src="${im}" alt=""${fit}>`;
  return `<span class="gthumbph"${fit}>${FOOD_ICON}</span>`;
}
function grocLogStats(daysBack){
  const cut = new Date(); cut.setDate(cut.getDate() - (daysBack - 1));
  const cutKey = dstr(cut);
  const stats = {};
  Object.keys(S.days || {}).forEach(k => {
    if(k < cutKey) return;
    const d = S.days[k]; if(!d || !d.meals) return;
    const add = (n, v) => { const s = stats[n] || (stats[n] = { serv: 0, days: new Set() }); s.serv += v; s.days.add(k); };
    MEALS.forEach(m => (d.meals[m] || []).forEach(e => {
      const q = (e.qty == null || isNaN(e.qty)) ? 1 : e.qty;
      add(e.n, q);
      /* 2026.12.02-ae: a combo's foods count too: five slices of bacon in a bagel use up bacon */
      if(typeof comboIngUse === "function") comboIngUse(e, q).forEach(x => { if(x.v > 0) add(x.n, x.v); });
    }));
  });
  return stats;
}
function grocSuggestions(){
  const stats = grocLogStats(14);
  const onList = new Set(grocItems().map(i => i.n));
  return Object.keys(stats)
    .filter(n => !onList.has(n) && isGrocery(n) && (stats[n].serv >= 4 || stats[n].days.size >= 3))
    .map(n => ({ n, serv: stats[n].serv, days: stats[n].days.size }))
    .sort((a, b) => b.serv - a.serv).slice(0, 8);
}
function grocSuggestedQty(name, servPerWeek){
  const f = grocFood(name);
  if(f && f.ps > 0) return Math.max(1, Math.ceil(servPerWeek / f.ps));
  return 1;
}
function addGroc(name, qty){
  const items = grocItems();
  const ex = items.find(i => i.n === name);
  if(ex){ ex.qty = Math.min(99, (ex.qty || 1) + (qty || 1)); ex.done = false; }
  else items.push({ n: name, qty: qty || 1, done: false });
  save(); renderGroceries();
}
function grocRowHTML(it){
  const f = grocFood(it.n);
  const price = (f && f.pr > 0) ? " · $" + (f.pr * (it.qty || 1)).toFixed(2) : "";
  const sub = (grocNutrLine(f) + (price ? " · " + price.slice(3) : "")).trim();
  return `<div class="grow${it.done ? " done" : ""}">
    <button class="gcheck${it.done ? " on" : ""}" data-gact="tog" data-n="${esc(it.n)}" aria-pressed="${it.done ? "true" : "false"}" aria-label="${it.done ? "Uncheck" : "Check off"} ${esc(it.n)}">${it.done ? "✓" : ""}</button>
    ${grocThumb(f)}
    <div class="gmain"><div class="gname">${esc(it.n)}</div>${sub ? `<div class="gsub">${esc(sub)}</div>` : ""}</div>
    <div class="gqty"><button class="gqbtn" data-gact="dec" data-n="${esc(it.n)}" aria-label="One less ${esc(it.n)}">−</button><span class="gqval">${it.qty || 1}</span><button class="gqbtn" data-gact="inc" data-n="${esc(it.n)}" aria-label="One more ${esc(it.n)}">+</button></div>
    <button class="gdel" data-gact="del" data-n="${esc(it.n)}" aria-label="Remove ${esc(it.n)}">✕</button>
  </div>`;
}
function grocPickRowHTML(f, mode){
  const ex = grocItems().find(i => i.n === f.n);
  const right = ex
    ? `<span class="gsub" style="flex:none; font-weight:700; color:var(--acc-ink)">On list · ${ex.qty || 1}</span>`
    : `<button class="gadd" data-gact="add" data-n="${esc(f.n)}" aria-label="Add">+</button>`;
  const why = GOAL_SORTS[mode] && f.kind!=="supp" ? " · " + goalFoodReason(f, mode) : "";
  return `<div class="grow">${grocThumb(f)}<div class="gmain"><div class="gname">${esc(f.n)}</div><div class="gsub">${esc(grocNutrLine(f) + why)}</div></div>${right}</div>`;
}
function grocPickPool(){
  const seen = new Map();
  recentFoods().forEach(f => seen.set(f.n, f));
  allFoods().forEach(f => { if(!seen.has(f.n)) seen.set(f.n, f); });
  return [...seen.values()].filter(f => isGrocery(f));
}
/* Sort your foods in the Add to list picker (2026.12.01-j): the same goal sorts and macro
   sorts as the Foods page, so a bulk day's list and the Foods page agree. */
const GPICK_SORTS = [["recent","Recent"],["name","A–Z"],["bulk","Bulk"],["lean","Lean"],["bal","Balanced"],
  ["p","Protein ↓"],["c","Carbs ↓"],["f","Fat ↓"],["cal","Calories ↓"]];
let grocPickSort = "recent";
try { grocPickSort = (JSON.parse(localStorage.getItem("fuel.grocPickSort.v1")||"null")||{}).s || "recent"; } catch(e) {}
if(GPICK_SORTS.findIndex(x=>x[0]===grocPickSort)<0) grocPickSort = "recent";
function sortGrocPool(list, mode){
  if(mode==="recent") return list;
  if(mode==="name") return list.slice().sort((a,b)=>a.n.localeCompare(b.n));
  if(GOAL_SORTS[mode]) return sortByGoal(list, mode);
  return list.slice().sort((a,b)=>(b[mode]||0)-(a[mode]||0) || a.n.localeCompare(b.n));
}
function paintGrocPickChips(){
  const box = document.getElementById("grocPickChips"); if(!box) return;
  box.innerHTML = GPICK_SORTS.map(([k,l])=>`<button class="chip${k===grocPickSort?" sel":""}" data-gp="${k}">${l}</button>`).join("");
  box.querySelectorAll(".chip").forEach(c=>c.onclick=()=>{
    grocPickSort = c.dataset.gp;
    try { localStorage.setItem("fuel.grocPickSort.v1", JSON.stringify({s: grocPickSort})); } catch(e) {}
    renderGrocPick();
  });
}
function renderGrocPick(){
  const box = document.getElementById("grocPick"); if(!box) return;
  paintGrocPickChips();
  const input = document.getElementById("grocSearch");
  const q = ((input && input.value) || "").trim().toLowerCase();
  let pool = grocPickPool();
  if(q){
    pool = pool.filter(f => f.n.toLowerCase().indexOf(q) >= 0 || (f.loc || "").toLowerCase().indexOf(q) >= 0);
    /* 2026.11.30-h: blank slate, no built-in foods here either */
  }
  pool = sortGrocPool(pool, grocPickSort);
  if(!q){ const ta = document.getElementById("grocTabAdd"); if(ta) ta.textContent = pool.length; }
  /* 2026.12.02-a: every one of your foods, in a box that scrolls on its own (like the
     Log food list), instead of the first 8. The box keeps the page short. */
  const head = document.getElementById("grocPickHead");
  if(head) head.innerHTML = pool.length
    ? `<span>${pool.length} ${pool.length===1 ? "food" : "foods"}${q ? " match" : ""}${pool.length > 6 ? " · scroll for more" : ""}</span>` + planFitLegendHTML()
    : "";
  const prevSort = box.dataset.sort, prevQ = box.dataset.q;
  let html = pool.map(f => grocPickRowHTML(f, grocPickSort)).join("");
  if(q && !pool.some(f => f.n.toLowerCase() === q)){
    const typed = (input.value || "").trim();
    html += `<div class="grow"><span class="gthumbph">${FOOD_ICON}</span><div class="gmain"><div class="gname">${esc(typed)}</div><div class="gsub">Not in your foods — add as a plain item</div></div><button class="gadd" data-gact="add" data-n="${esc(typed)}" aria-label="Add ${esc(typed)} to the list">+</button></div>`;
  }
  const top = box.scrollTop;
  box.innerHTML = html || (q ? "" : `<div class="hint" style="padding:6px 0 2px">Foods you log and save will show up here.</div>`);
  /* adding a food re-renders the list: stay where you were; a new sort or search starts at the top */
  box.scrollTop = (prevSort === grocPickSort && prevQ === q) ? top : 0;
  box.dataset.sort = grocPickSort; box.dataset.q = q;
}
function renderGrocStaples(){
  const box = document.getElementById("grocStaples"); if(!box) return;
  const stats = grocLogStats(28);
  const onList = new Set(grocItems().map(i => i.n));
  const top = Object.keys(stats).filter(n => !onList.has(n) && isGrocery(n)).sort((a, b) => stats[b].serv - stats[a].serv).slice(0, 6);
  box.innerHTML = top.length
    ? `<span class="gsub" style="font-weight:700">Staples:</span>` + top.map(n => `<button class="gchip" data-gact="add" data-n="${esc(n)}">+ ${esc(n)}</button>`).join("")
    : "";
}
function renderGrocSugg(){
  const card = document.getElementById("grocSuggCard");
  const box = document.getElementById("grocSugg"); if(!box) return;
  const sugg = grocSuggestions();
  if(card) card.style.display = sugg.length ? "" : "none";
  const em = document.getElementById("grocLowEmpty"); if(em) em.style.display = sugg.length ? "none" : "";
  const tc = document.getElementById("grocTabLow"); if(tc) tc.textContent = sugg.length;
  box.innerHTML = sugg.map(s => {
    const perWk = s.serv / 2;
    const qty = grocSuggestedQty(s.n, perWk);
    const f = grocFood(s.n);
    const basis = (Math.round(s.serv * 10) / 10) + " servings on " /* 2026.12.10-c: it printed 4.2189000000000005 */ + s.days + (s.days === 1 ? " day" : " days") + " (2 wks) · ~" + (Math.round(perWk * 10) / 10) + "/wk" + ((f && f.ps > 0) ? " · ≈" + qty + " pack" + (qty > 1 ? "s" : "") : "");
    return `<div class="grow">${grocThumb(f)}<div class="gmain"><div class="gname">${esc(s.n)}</div><div class="gsub">${esc(basis)}</div></div><button class="gnot" data-gact="notgroc" data-n="${esc(s.n)}" aria-label="${esc(s.n)} is not a grocery item">Not a grocery</button><button class="gadd" data-gact="addsugg" data-n="${esc(s.n)}" data-q="${qty}" aria-label="Add ${esc(s.n)} to the list">+</button></div>`;
  }).join("");
}
/* Grocery list sort (2026.12.01-i): aisle (default), A–Z, price high to low, or the order you added.
   Checked items always sink to the bottom, so the list reads as "what's left to get". */
const GROC_SORTS = [["aisle","By aisle"],["name","A–Z"],["price","Price ↓"],["added","Added order"]];
let grocSort = "aisle";
try { grocSort = (JSON.parse(localStorage.getItem("fuel.grocSort.v1")||"null")||{}).s || "aisle"; } catch(e) {}
if(GROC_SORTS.findIndex(x=>x[0]===grocSort)<0) grocSort = "aisle";
function grocLineUnit(it){ const f = grocFood(it.n); return (f && f.pr > 0) ? f.pr * (it.qty || 1) : 0; }
function sortGroceries(items, mode){
  const idx = new Map(items.map((it,i)=>[it,i]));
  const cmp = {
    name: (a,b)=> a.n.localeCompare(b.n),
    price: (a,b)=> grocLineUnit(b) - grocLineUnit(a) || a.n.localeCompare(b.n),
    added: (a,b)=> idx.get(a) - idx.get(b)
  }[mode];
  return items.slice().sort((a,b)=> (a.done?1:0) - (b.done?1:0) || (cmp ? cmp(a,b) : 0));
}
function paintGrocSortChips(){
  const box = document.getElementById("grocSortChips"); if(!box) return;
  box.innerHTML = GROC_SORTS.map(([k,l])=>`<button class="chip${k===grocSort?" sel":""}" data-gs="${k}">${l}</button>`).join("");
  box.querySelectorAll(".chip").forEach(c=>c.onclick=()=>{
    grocSort = c.dataset.gs;
    try { localStorage.setItem("fuel.grocSort.v1", JSON.stringify({s: grocSort})); } catch(e) {}
    renderGroceries();
  });
}
function renderGroceries(){
  const listEl = document.getElementById("grocList"); if(!listEl) return;
  const items = grocItems();
  paintGrocSortChips();
  const done = items.filter(i => i.done).length;
  const total = items.reduce((t, i) => { const f = grocFood(i.n); return t + ((f && f.pr > 0) ? f.pr * (i.qty || 1) : 0); }, 0);
  const sum = document.getElementById("grocSummary");
  if(sum) sum.textContent = items.length
    ? done + " of " + items.length + " in the cart"
    : "Your list is empty. Add foods from the Add tab, or take one from Running low.";
  /* 2026.12.02-p: the tab squares carry the counts */
  const tl = document.getElementById("grocTabList"), tls = document.getElementById("grocTabListSub");
  if(tl) tl.textContent = items.length - done;
  if(tls) tls.textContent = items.length && done===items.length ? "all in the cart" : total > 0 ? "$" + total.toFixed(2) : "to buy";
  const priceEl = document.getElementById("grocPrice");
  if(priceEl){
    if(!items.length) priceEl.innerHTML = "";
    else if(total > 0){
      const remaining = items.filter(i => !i.done).reduce((t, i) => { const f = grocFood(i.n); return t + ((f && f.pr > 0) ? f.pr * (i.qty || 1) : 0); }, 0);
      const unpriced = items.filter(i => { const f = grocFood(i.n); return !(f && f.pr > 0); }).length;
      priceEl.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:baseline"><span style="font-weight:700">Predicted total</span><b style="font-size:19px">$${total.toFixed(2)}</b></div>`
        + `<div class="gsub">Still to buy $${remaining.toFixed(2)} · from saved package prices${unpriced ? " · " + unpriced + " item" + (unpriced > 1 ? "s" : "") + " without a price" : ""}</div>`;
    } else priceEl.innerHTML = `<div class="gsub">Add a package price to a food and the list gets a predicted total.</div>`;
  }
  const prog = document.getElementById("grocProg");
  if(prog) prog.style.width = items.length ? Math.round(done / items.length * 100) + "%" : "0%";
  if(!items.length) listEl.innerHTML = "";
  else if(grocSort !== "aisle"){
    /* flat list in the chosen order; checked items at the bottom */
    listEl.innerHTML = sortGroceries(items, grocSort).map(grocRowHTML).join("");
  } else {
    const byCat = {};
    items.forEach(it => { const c = grocCategory(grocFood(it.n) || it.n); (byCat[c] || (byCat[c] = [])).push(it); });
    listEl.innerHTML = GROC_CATS.filter(c => byCat[c]).map(c =>
      `<div class="gcat">${c}</div>` + sortGroceries(byCat[c], "added").map(grocRowHTML).join("")
    ).join("");
  }
  renderGrocPick();
  renderGrocStaples();
  renderGrocSugg();
}
/* 2026.12.02-p: pages split into tabs: squares on top (.vtabs [data-vtab]) pick which cards
   ([data-vpane]) show. The choice holds while the app is open. */
const VTAB_CUR = {};
function vtabSet(root, k){
  if(!root) return;
  VTAB_CUR[root.id] = k; root.dataset.vtab = k;
  root.querySelectorAll(".vtabs [data-vtab]").forEach(b=>{ const on = b.dataset.vtab===k; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
  root.querySelectorAll("[data-vpane]").forEach(p=>p.classList.toggle("vshow", p.dataset.vpane===k));
}
document.querySelectorAll(".vtabbed").forEach(root=>{
  root.querySelector(".vtabs").addEventListener("click", e=>{
    const b = e.target.closest("[data-vtab]"); if(!b) return;
    vtabSet(root, b.dataset.vtab); haptic();
    root.scrollTop = 0;
  });
});
function grocTabInit(){
  const root = document.getElementById("view-groceries");
  vtabSet(root, VTAB_CUR[root.id] || (grocItems().length ? "list" : "add"));
}
["grocList","grocPick","grocSugg","grocStaples"].forEach(id => {
  const el = document.getElementById(id); if(!el) return;
  el.addEventListener("click", e => {
    const b = e.target.closest("[data-gact]"); if(!b) return;
    const act = b.dataset.gact, name = b.dataset.n;
    const items = grocItems();
    const it = items.find(i => i.n === name);
    if(act === "tog" && it){ it.done = !it.done; save(); renderGroceries(); }
    else if(act === "inc" && it){ it.qty = Math.min(99, (it.qty || 1) + 1); save(); renderGroceries(); }
    else if(act === "dec" && it){ it.qty = Math.max(1, (it.qty || 1) - 1); save(); renderGroceries(); }
    else if(act === "del"){ S.groceries = items.filter(i => i.n !== name); save(); renderGroceries(); }
    else if(act === "add"){ addGroc(name, 1); }
    else if(act === "addsugg"){ addGroc(name, parseInt(b.dataset.q || "1", 10) || 1); }
    else if(act === "notgroc"){ setGrocery(name, false); renderGroceries(); showToast(name+" won't show in Groceries", "Undo", ()=>{ setGrocery(name, true); renderGroceries(); }); }
  });
});
const grocSearchEl = document.getElementById("grocSearch");
if(grocSearchEl) grocSearchEl.addEventListener("input", renderGrocPick);
document.getElementById("grocClearDone").onclick = () => { S.groceries = grocItems().filter(i => !i.done); save(); renderGroceries(); };
document.getElementById("grocReset").onclick = () => { grocItems().forEach(i => i.done = false); save(); renderGroceries(); };
document.getElementById("grocRow").onclick = () => showView("groceries");
document.getElementById("grocBack").onclick = () => showView(viewReturn);
document.getElementById("schedRow").onclick = ()=>{ wsSel = new Date().getDay(); showView("worksched"); };
document.getElementById("wschedBack").onclick = ()=>showView(viewReturn);
document.getElementById("wschedInfo").onclick = ()=>openInfo("schedule");
document.getElementById("wDetTgl").onclick = ()=>setWorkDay(wsSel, workDays().indexOf(wsSel)<0);
document.getElementById("medalCaseRow").onclick = ()=>showView("medals");
document.getElementById("medalsBack").onclick = ()=>showView(viewReturn);
document.getElementById("snapRow").onclick = ()=>showView("snaps");
document.getElementById("snapsBack").onclick = ()=>showView(viewReturn);
document.getElementById("pfGoalsHero").onclick = ()=>{ renderGoals(); showView("goals"); };
document.getElementById("settingsRow").onclick = ()=>showView("settings");
/* 2026.12.06-g: Progress opens from Diary, and its ‹ goes back to Diary. 2026.12.10-d: from the button in the
   intake card's header row (the edge tab and its pull are gone) */
document.getElementById("diaryToProg").onclick = e=>{ e.stopPropagation(); haptic(); showView("progress"); };
document.getElementById("progBack").onclick = ()=>showView("diary");
document.getElementById("settingsBack").onclick = ()=>showView("profile");
document.getElementById("exportBtn").onclick = ()=>{
  /* 2026.10.21-e (audit): quit timelines, locked days and flags live OUTSIDE S in their
     own localStorage keys and were silently missing from backups — a phone switch lost
     the quit streaks for good. They now ride along in a __side envelope (old backups
     without it still import fine). Snapshots stay on-device by design. */
  const side = {};
  try{ sideKeys().forEach(k=>{ side[k] = localStorage.getItem(k); }); }catch(e){}
  const blob = new Blob([JSON.stringify(Object.assign({}, S, {__side: side}),null,2)],{type:"application/json"});
  const a = document.createElement("a"); a.href=URL.createObjectURL(blob);
  a.download="fuel-data.json"; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
};
document.getElementById("importBtn").onclick = ()=>document.getElementById("importFile").click();
document.getElementById("muscleInfo").onclick = openMuscleInfo;
document.getElementById("muscleGoalBtn").onclick = async ()=>{
  const cur = S.goals.muscleGoal||0, wu = wUnit();
  const v = await fuelAsk({title:"Muscle goal", msg:"How much muscle you'd like to gain, in "+wu+".", ok:"Save",
    input:{value:cur>0 ? wDisp(cur) : "", type:"number", inputmode:"decimal", label:"Muscle goal in "+wu}});
  if(v===null) return;
  const n = Math.round(wToLb(parseFloat(v))*10)/10;
  if(n>0 && n<=50){ S.goals.muscleGoal = n; save(); paintMuscle(); }
};
document.getElementById("importFile").onchange = e=>{
  const file = e.target.files[0];
  e.target.value = "";
  if(!file) return;
  const rd = new FileReader();
  rd.onload = async ()=>{
    try{
      const obj = JSON.parse(rd.result);
      if(!obj || typeof obj!=="object" || !obj.goals || typeof obj.goals!=="object") throw new Error("bad");
      if(!(await fuelAsk({title:"Replace everything with this backup?", msg:"Everything in the app now is replaced by the backup. This can't be undone.", ok:"Replace", danger:true}))) return;
      const side = (obj.__side && typeof obj.__side==="object") ? obj.__side : null;
      delete obj.__side;
      /* 2026.12.02-z: the diary goes in first. If it doesn't fit, nothing changes (the side data used to be
         written first, so a failed restore left this phone's diary mixed with the backup's quit, health and
         helper data, and still said "Backup restored"). */
      if(!adoptState(obj)){ fuelTell("There isn't enough storage on this phone to restore that backup. Nothing was changed."); return; }
      if(side){
        /* replace, don't combine: this phone's side data that the backup doesn't have goes too.
           Only Fuel's own keys are accepted from the file. */
        sideKeys().forEach(k=>{ if(!(k in side)){ try{ localStorage.removeItem(k); }catch(_){} } });
        for(const k in side){ if(isSideKey(k) && typeof side[k]==="string"){ try{ localStorage.setItem(k, side[k]); }catch(_){} } }
      }
      resetSideCaches();
      /* 2026.09.27-c: pre-split backup holds untagged numbers the learners now
         ignore — re-tag them from the restored entry timestamps instead of
         dropping to "still learning" */
      if(mealTimesNeedRebuild()) rebuildMealTimes();
      if(!S.goals.profHash){ const p0=S.goals.profile||{}; S.goals.profHash=[p0.weightLb,p0.heightIn,p0.age,p0.sex,p0.bodyFat,p0.activityKey].join("|"); }
      if(!S.days) S.days = {};
      save(); dayOffset = 0; renderAll(); showView("diary");
      fuelTell("Backup restored.");
    }catch(err){ fuelTell("That file doesn't look like a Fuel backup."); }
  };
  rd.onerror = ()=>fuelTell("Couldn't read that file.");
  rd.readAsText(file);
};
document.getElementById("wipeBtn").onclick = async ()=>{
  /* 2026.12.23-a: starting over keeps the foods you added (foodsOnlyState in core.js); typing them all
     in again was the reason not to. Everything else goes. */
  const nf = (S.customFoods||[]).length;
  if(!(await fuelAsk({title:"Erase data?", msg:"Every logged meal, weigh-in, goal, workout and setting on this phone is deleted, with its automatic snapshots."+(nf ? " Your saved foods, combos, supplements and drinks stay ("+nf+" in all)." : "")+" Export a backup first if you might want the rest back. This can't be undone.", ok:"Erase data", danger:true}))) return;
  /* The new state goes in first, over the old one, so the foods are never out of storage: if it can't
     be written, nothing has been deleted yet. The flags go before it: a state with foods in it looks
     like an old one, and the next launch would run the one-time migrations over it (foodFresh1 deletes
     foods by name). Then every other key of the app's goes (fuel.* and fuel_*), and so does what the
     page holds in memory: open sheets, the back history, the look, the week and chart positions. */
  try{
    localStorage.setItem(FLAG_KEY, JSON.stringify(ONE_TIME_FLAGS.reduce((o,k)=>{ o[k]=1; return o; }, {})));
    localStorage.setItem(KEY, JSON.stringify(foodsOnlyState()));
  }catch(e){ console.error("erase", e); fuelTell("Couldn't erase: this phone's storage didn't accept the change. Nothing was deleted."); return; }
  try{
    const gone = [];
    for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); if(k && k!==KEY && k!==FLAG_KEY && (k.indexOf("fuel.")===0 || k.indexOf("fuel_")===0)) gone.push(k); }
    gone.forEach(k=>{ try{ localStorage.removeItem(k); }catch(_){} });
    localStorage.setItem("fuel.erased","1"); /* for older builds that still read it */
  }catch(e){}
  S=load(); resetSideCaches();
  document.querySelectorAll(".sheet.open, .lightbox.open").forEach(x=>x.classList.remove("open"));
  if(typeof medalToastHide==="function") medalToastHide();
  if(window.fuelLook) fuelLook.apply(); /* the look was one of the keys: back to Light, before anything is drawn */
  dayOffset = 0; weekOffset = 0; wRange = 90; tray = [];
  document.querySelectorAll("#wRange button").forEach(x=>x.classList.toggle("on", x.dataset.r==="90"));
  renderAll(); showView("diary");
  if(window.__navHist) window.__navHist.length = 0;
  showToast(nf ? "Data erased. Your foods are still here" : "All data erased");
};

/* ============ NAV ============ */
let curView = "diary";
let viewReturn = "diary"; /* 2026.10.11-d: subview backs return to the tab you came from */
const MAIN_TABS = ["diary","progress","foods","profile"];
const SUB_PARENT = {weight:"progress"}; /* sub-pages that always belong to one tab */
const SUB_VIEWS = ["weight","quit","medals","info","goals","body","snaps","worksched","analysis","settings","groceries","health","hmetric"]; /* 2026.10.21-e (audit): "calendar" had no view section — a stray showView("calendar") would have blanked the screen */
/* 2026.09.22-o: body no longer scrolls — the active .view owns the scroll, so
   scroll helpers target it instead of window. */
function activeViewEl(){ return document.querySelector(".view.active"); }
function viewAtTop(){ const v = activeViewEl(); return !v || v.scrollTop<=0; }
function showView(v){
  /* leaving the Goals page by any path (tab bar, back arrow, Done) commits typed
     values first — a tap can never silently wipe an edit */
  if(curView==="goals" && v!=="goals"){ commitGoalsInputs(); save(); }
  /* 2026.12.03: leaving About you keeps what was typed and the goal follows it */
  if(curView==="body" && v!=="body"){ commitGoalsInputs(); if(profileReady()) commitGoals("profile"); save(); }
  /* 2026.12.06-a: leaving Progress or Profile mid-rearrange saves the order and closes the list
     (it used to stay open, hiding the page, and the order was lost) */
  if(curView!==v && document.body.classList.contains("reordering")) saveProgEdit();
  if(curView!==v && profEditing) saveProfEdit();
  if(curView!==v && MAIN_TABS.indexOf(curView)>=0 && SUB_VIEWS.indexOf(v)>=0){ viewReturn = curView; }
  /* 2026.12.12: the Weight page belongs to Progress whichever page led to it. Reached from another
     page (About you, say), it kept that page's tab, so the bar lit Profile on a Progress page. */
  if(SUB_PARENT[v]) viewReturn = SUB_PARENT[v];
  curView = v;
  document.querySelectorAll(".view").forEach(x=>x.classList.toggle("active", x.id==="view-"+v));
  /* 2026.11.25-a: a sub-page keeps the tab you opened it from lit (Settings,
     Groceries, Goals… come from Profile) instead of always lighting Diary */
  let litTab = MAIN_TABS.indexOf(v)>=0 ? v : viewReturn;
  if(litTab==="progress") litTab = "diary"; /* 2026.12.06-g: Progress opens from Diary, so Diary stays lit */
  document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("active", t.dataset.v===litTab));
  if(v==="progress"){ weekOffset = 0; renderProgress(); } /* always open on the current 7 days 2026.09.21-j */
  if(v==="weight") renderProgress(); /* 2026.12.07-a: the Weight page is painted with Progress */
  if(curView!=="weight" && typeof closeWtGoalEdit==="function") closeWtGoalEdit();
  if(v==="profile") renderProfile();
  if(v==="groceries"){ renderGroceries(); grocTabInit(); }
  if(v==="health" && typeof renderHealth==="function") renderHealth();
  if(v==="hmetric" && typeof renderHMetric==="function") renderHMetric();
  if(v==="settings") renderSettings();
  if(v==="medals") renderMedalsPage();
  if(v==="worksched") renderWorkSched();
  if(v==="quit") renderQuit();
  if(v==="snaps") renderSnaps();
  if(v==="info") renderInfo();
  if(v==="foods") renderFoods();
  if(v==="analysis") renderAnalysis();
  if(v==="goals") renderGoals();
  if(v==="body") renderBody();
  const av = activeViewEl(); if(av) av.scrollTop = 0;
  paintSigned();
  paintStatusBand();
}
/* 2026.09.22-k: Apple-Photos-style reorder — compact row list with drag handles, checkmark saves */
const PROG_UNITS = ["body","week","review","auto","heatmap","photos"]; /* 2026.12.04: the weekly review is its own section; Autopilot follows it */ /* 2026.12.03: progress photos moved here from Settings */
const PROG_TITLES = {body:"Weight",week:"This week",review:"Weekly review",heatmap:"Consistency",photos:"Progress photos",auto:"Autopilot"};
const LINES_SVG = '<svg viewBox="0 0 24 24"><path d="M5 8h14M5 12h14M5 16h14"/></svg>';
const CHECK_SVG = '<svg viewBox="0 0 24 24"><path d="M4 12.5l5 5L20 6.5"/></svg>';
function progUnits(){ return Array.prototype.slice.call(document.querySelectorAll("#progOverview .punit")); }
function progOrder(){
  const saved = (typeof S!=="undefined" && S && Array.isArray(S.progLayout)) ? S.progLayout.filter(function(p){ return PROG_UNITS.indexOf(p)>=0; }) : [];
  /* 2026.11.25-a: keep the SAVED order — this used to re-sort saved panels
     back into the default order, so Edit → drag → ✓ never stuck */
  const order = saved.filter(function(p, i){ return saved.indexOf(p)===i; });
  /* 2026.12.04: a section the saved order doesn't know yet (Weekly review) goes in after the one it follows by default */
  PROG_UNITS.forEach(function(p, i){
    if(order.indexOf(p)>=0) return;
    const after = i>0 ? order.indexOf(PROG_UNITS[i-1]) : -1;
    if(after>=0) order.splice(after+1, 0, p); else order.push(p);
  });
  const bIdx = order.indexOf("body");
  if(bIdx > 0){ order.splice(bIdx, 1); order.unshift("body"); }
  return order;
}
function applyProgLayout(){
  const box = document.getElementById("progOverview"); if(!box) return;
  const map = {}; progUnits().forEach(function(u){ map[u.getAttribute("data-pid")] = u; });
  progOrder().forEach(function(pid){ if(map[pid]) box.appendChild(map[pid]); });
}
/* 2026.12.06-a: one rearrange list for every page (Progress and Profile): a row per panel, a drag
   handle on the right, and the page's ✓ saves. Profile used to have its own list of ↑ / ↓ buttons. */
function buildReorderList(list, order, titles){
  list.innerHTML = "";
  order.forEach(function(pid){
    const row = document.createElement("div");
    row.className = "pr-row"; row.setAttribute("data-pid", pid);
    const t = document.createElement("span"); t.className = "pr-title"; t.textContent = titles[pid] || pid;
    const h = document.createElement("span"); h.className = "pr-handle"; h.setAttribute("role","button"); h.setAttribute("aria-label","Drag to reorder " + (titles[pid] || pid)); h.innerHTML = LINES_SVG;
    h.tabIndex = 0;
    h.addEventListener("pointerdown", prHandleDown);
    /* arrow keys move the row (VoiceOver and keyboards can't drag) */
    h.addEventListener("keydown", function(e){
      const dir = e.key==="ArrowUp" ? -1 : e.key==="ArrowDown" ? 1 : 0; if(!dir) return;
      e.preventDefault();
      const sib = dir<0 ? row.previousElementSibling : row.nextElementSibling; if(!sib) return;
      if(dir<0) list.insertBefore(row, sib); else list.insertBefore(sib, row);
      h.focus();
    });
    row.appendChild(t); row.appendChild(h); list.appendChild(row);
  });
}
function reorderListOrder(list){ return Array.prototype.map.call(list.children, function(r){ return r.getAttribute("data-pid"); }); }
/* the Edit button turns into the round ✓ while a list is open, on every page */
function setEditBtn(btn, on){
  btn.classList.toggle("psave", on);
  if(on){ btn.innerHTML = CHECK_SVG; btn.setAttribute("aria-label","Save order"); }
  else { btn.textContent = "Edit"; btn.setAttribute("aria-label","Rearrange panels"); }
}
function setProgEdit(on){
  const btn = document.getElementById("progEditBtn"), box = document.getElementById("progOverview"), list = document.getElementById("progReorder");
  if(!btn || !box || !list) return;
  document.body.classList.toggle("reordering", on);
  if(on){
    buildReorderList(list, progOrder(), PROG_TITLES);
    box.style.display = "none"; list.hidden = false;
  } else {
    box.style.display = ""; list.hidden = true; list.innerHTML = "";
    applyProgLayout();
  }
  setEditBtn(btn, on);
}
function prHandleDown(e){
  e.preventDefault();
  const handle = e.currentTarget;
  const row = handle ? handle.closest(".pr-row") : null, list = row ? row.parentNode : null;
  if(!row || !list) return;
  const rows = Array.prototype.slice.call(list.children);
  const H = row.offsetHeight + (parseFloat(getComputedStyle(row).marginBottom) || 0);
  const startIdx = rows.indexOf(row);
  const others = rows.filter(function(x){ return x !== row; });
  let target = startIdx, finished = false;
  const y0 = e.clientY;
  row.classList.add("dragging");
  list.classList.add("pr-dragging");
  try{ handle.setPointerCapture(e.pointerId); }catch(_){}
  const move = function(ev){
    if(finished) return;
    const dy = ev.clientY - y0;
    row.style.transform = "translateY(" + dy + "px)";
    const n = Math.max(0, Math.min(rows.length - 1, startIdx + Math.round(dy / H)));
    if(n !== target){
      target = n;
      others.forEach(function(r){
        const i = rows.indexOf(r);
        let off = 0;
        if(target > startIdx && i > startIdx && i <= target) off = -H;
        else if(target < startIdx && i >= target && i < startIdx) off = H;
        r.style.transform = off ? "translateY(" + off + "px)" : "";
      });
    }
  };
  const end = function(){
    if(finished) return; finished = true;
    handle.removeEventListener("pointermove", move);
    handle.removeEventListener("pointerup", end);
    handle.removeEventListener("pointercancel", end);
    handle.removeEventListener("lostpointercapture", end);
    others.forEach(function(r){ r.style.transform = ""; });
    row.style.transform = "";
    row.classList.remove("dragging");
    list.classList.remove("pr-dragging");
    if(target !== startIdx){
      list.removeChild(row);
      const kids = list.children;
      if(target >= kids.length) list.appendChild(row);
      else list.insertBefore(row, kids[target]);
    }
  };
  handle.addEventListener("pointermove", move);
  handle.addEventListener("pointerup", end);
  handle.addEventListener("pointercancel", end);
  handle.addEventListener("lostpointercapture", end);
}
/* ============ PROFILE VIEW (2026.10.11-a) ============ */
/* 2026.11.25-a: Groceries, the calorie card and the streaks are all
   rearrangeable (the ≡ button used to have only one panel to move);
   Settings stays pinned at the bottom of Profile. */
/* 2026.12.03: your plan, About you (stats + data match), Apple Health, habits, then Tools (Groceries,
   Medals and Work schedule in one list; an order saved with "groceries" keeps its place as "tools") */
const PROF_UNITS = ["goals","body","health","streaks","tools"];
const PROF_TITLES = {goals:"Your plan", body:"About you", health:"Apple Health", streaks:"Habits", tools:"Tools"};
function profOrder(){
  let saved = (S && Array.isArray(S.profOrder)) ? S.profOrder.map(function(p){ return p==="groceries" ? "tools" : p; }).filter(function(p){ return PROF_UNITS.indexOf(p)>=0; }) : [];
  if(saved.length < 2) saved = []; /* one panel can't express an order (old saves were ["streaks"]) */
  const out = saved.filter(function(p, i){ return saved.indexOf(p)===i; });
  /* 2026.11.30-a: a panel added in a later version slots in right after the
     panel it follows by default (Health lands under the Habit Trackers), not
     at the bottom of an order you saved before it existed */
  PROF_UNITS.forEach(function(p, i){
    if(out.indexOf(p)>=0) return;
    const after = i>0 ? out.indexOf(PROF_UNITS[i-1]) : -1;
    if(after>=0) out.splice(after+1, 0, p); else out.push(p);
  });
  return out;
}
function applyProfLayout(){
  const box = document.getElementById("profPanels"); if(!box) return;
  const map = {};
  box.querySelectorAll(".punit").forEach(function(u){ map[u.getAttribute("data-pid")] = u; });
  profOrder().forEach(function(pid){ if(map[pid]) box.appendChild(map[pid]); });
}
/* Profile streak panels (2026.10.11-e): full diary-Streaks feature parity —
   tap circle = date picker, tap satellite = healing info, tap i = phase info,
   tap panel body = Quit Tracker. */
function pfStreakHTML(key){
  var isNic = key==="nicotine";
  var label = isNic ? "Nicotine-free" : "Alcohol-free";
  var organ = isNic ? "Lungs" : "Liver";
  var days = quitDays(key), started = ohStartMs(key)!=null; /* the tracker's count (2026.12.04-k) */
  var unit = days===1 ? "day" : "days";
  var ph = started ? streakPhase(key, days, started) : "none";
  var ringCol = ph==="none" ? "rgba(255,255,255,.45)" : PHASE_COLOR[ph];
  var stageName = ph==="none" ? "Not started" : PHASE_NAME[key][ph];
  var BC = 2*Math.PI*28, boff = BC*(1-(started?Math.min(days,30)/30:0));
  var pct = 0;
  if(started){
    var x = (wallMs(ohStartMs(key))/36e5)/(isNic?1:24);
    pct = ohProgress(isNic?OH_LUNGS:OH_LIVER, x);
  }
  var SC = 2*Math.PI*15.5, soff = SC*(1-pct/100);
  var num = started ? days : "\u2013";
  return '<div class="pf-streak" data-key="'+key+'" role="button" tabindex="0" aria-label="'+(started ? days+" "+unit+" "+label.toLowerCase() : label+", not started")+', '+stageName+'">'
    + '<span class="pf-dbl" data-act="cal" role="button" tabindex="0" aria-label="Set last day">'
    + '<svg class="pf-bigring" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="none" stroke="rgba(255,255,255,.28)" stroke-width="5"/>'
    + '<circle cx="32" cy="32" r="28" fill="none" stroke="'+ringCol+'" stroke-width="5" stroke-linecap="round" stroke-dasharray="'+BC.toFixed(1)+'" stroke-dashoffset="'+boff.toFixed(1)+'" transform="rotate(-90 32 32)"/></svg>'
    + '<span class="pf-bignum"><b>'+num+'</b><span>'+(started ? unit : "days")+'</span></span>'
    + '<span class="pf-sat" data-act="heal" role="button" tabindex="0" aria-label="'+organ+' healing info"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,.30)" stroke-width="4"/>'
    + '<circle cx="18" cy="18" r="15.5" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-dasharray="'+SC.toFixed(1)+'" stroke-dashoffset="'+soff.toFixed(1)+'" transform="rotate(-90 18 18)"/></svg>'
    + '<span class="pf-satpct">'+Math.round(pct)+'%</span></span></span>'
    + '<span class="pf-organ">'+organ+'</span>'
    + '<span>'+label+'</span>'
    + '<span class="pf-stage">'+stageName+'<span class="pf-ibtn" data-act="phase" role="button" tabindex="0" aria-label="About phases">i</span></span></div>';
}
function paintPfStreaks(){
  var st = document.getElementById("pfStreaks");
  if(st) st.innerHTML = pfStreakHTML("nicotine") + pfStreakHTML("alcohol");
}
/* one delegated listener for the profile streak panels (survives re-renders) */
(function(){
  var wrap = document.getElementById("pfStreaks");
  if(!wrap) return;
  function go(key, a){
    if(a==="cal") openCal(key);
    else if(a==="heal") openInfo(key==="nicotine"?"quitlung":"quitliver");
    else if(a==="phase") openInfo(key==="nicotine"?"nicphase":"alcphase");
    else showView("quit");
  }
  wrap.addEventListener("click", function(e){
    var p = e.target.closest(".pf-streak"); if(!p) return;
    var t = e.target.closest("[data-act]");
    go(p.getAttribute("data-key"), t ? t.getAttribute("data-act") : null);
  });
  wrap.addEventListener("keydown", function(e){
    if(e.key!=="Enter" && e.key!==" ") return;
    var p = e.target.closest(".pf-streak"); if(!p) return;
    e.preventDefault();
    var t = e.target.closest("[data-act]");
    go(p.getAttribute("data-key"), (t && e.target!==p) ? t.getAttribute("data-act") : null);
  });
})();
function renderProfile(){
  renderSettings();
  const pr = S.profile || {};
  const av = document.getElementById("pfAvatar");
  if(av) av.innerHTML = avatarHTML(pr);
  const nm = document.getElementById("pfName");
  if(nm) nm.textContent = pr.name || "You";
  const ws = goodWeights().good, wu = wUnit(); /* 2026.12.03: a held one-off reading isn't your weight */
  const ndays = Object.keys(S.days||{}).filter(function(k){ return !isLocked(k)&&dayHasData(S.days[k]); }).length;
  const sk = streak(); /* 2026.12.03: your weight is on the About you card; the header says how you're doing */
  const sub = document.getElementById("pfSub");
  if(sub) sub.textContent = ndays+" day"+(ndays===1?"":"s")+" logged"+(sk>1 ? " · "+sk+"-day streak" : "");
  paintPfStreaks();
  if(typeof paintPfHealth==="function") paintPfHealth(); /* js/health.js loads after this file */

  /* About you card: who the goal is for, the three numbers it runs on, and whether your data agrees */
  const bsP = bodyStats(), bmi = bsP.ok ? bsP.bmiR : 0; /* the same BMI as the Progress card (2026.12.01-h) */
  const gwP = goalWeight(), gwl = gwP.lb, maint = S.goals.maintenance>0 ? Math.round(S.goals.maintenance) : 0;
  const bs = document.getElementById("pfBodySub"); if(bs) bs.textContent = profileLine(true) || "Add your stats to set your goal"; /* the weight is the first tile */
  const mx = document.getElementById("pfMetrics");
  if(mx){
    const tile = function(v,l){ return '<div class="pf-met"><b>'+v+'</b><span>'+l+'</span></div>'; };
    mx.innerHTML =
      /* 2026.12.06-a: this is the 7-day average your goal runs on; Progress shows the latest weigh-in,
         so the same label on two different numbers read as a mismatch */
      tile(gwl>0 ? wDisp(gwl).toFixed(1)+" "+wu : "\u2013", gwP.n>=2 ? "7-day avg" : "Weight") +
      tile(bmi>0 ? bmi.toFixed(1) : "\u2013", "BMI") + /* same number, same weight as Progress */
      tile(maint>0 ? maint.toLocaleString() : "\u2013", "Maintenance");
  }
  const pm = document.getElementById("pfMatch");
  if(pm){ const st = bodyMatch().st; pm.className = "pf-match "+st.lvl; pm.innerHTML = '<i class="bm-dot"></i>'+esc(st.t)+(ws.length ? '<span>'+ws.length+' weigh-in'+(ws.length===1 ? "" : "s")+'</span>' : ""); }
  applyProfLayout();
}
var profEditing = false; /* var: showView reads it, and may run before this line at boot */
function setProfEdit(on){
  profEditing = on;
  const btn = document.getElementById("profReorderBtn"), box = document.getElementById("profPanels"), list = document.getElementById("profReorder");
  if(!btn || !box || !list) return;
  btn.classList.toggle("on", on);
  document.body.classList.toggle("prof-reordering", on);
  if(on){
    buildReorderList(list, profOrder(), PROF_TITLES);
    box.style.display = "none"; list.hidden = false;
  }else{
    box.style.display = ""; list.hidden = true; list.innerHTML = "";
    applyProfLayout();
  }
  setEditBtn(btn, on);
}
/* ✓ keeps the order on screen; leaving the page mid-edit keeps it too (nothing you dragged is lost) */
function saveProfEdit(){
  const list = document.getElementById("profReorder");
  if(profEditing && list && list.children.length) S.profOrder = reorderListOrder(list);
  save(); setProfEdit(false);
}
function saveProgEdit(){
  const list = document.getElementById("progReorder");
  if(document.body.classList.contains("reordering") && list && list.children.length) S.progLayout = reorderListOrder(list);
  save(); setProgEdit(false);
}
document.getElementById("profReorderBtn").onclick = function(){ if(profEditing) saveProfEdit(); else setProfEdit(true); };
document.getElementById("pfAvatar").onclick = function(){ const f=document.getElementById("pPhotoFile"); if(f) f.click(); };
document.getElementById("progEditBtn").onclick = function(){ if(document.body.classList.contains("reordering")) saveProgEdit(); else setProgEdit(true); };
/* 2026.09.24-l: expandable rows (BMI, Muscle, Target check). The week card's metric squares
   wire themselves in paintWeekTiles (2026.12.04). */
document.querySelectorAll(".xrow").forEach(function(r){
  r.onclick=function(){
    var d=document.getElementById("xdetail-"+r.dataset.x); if(!d) return;
    var open=d.classList.toggle("open"); r.classList.toggle("open",open);
  };
});
/* 2026.10.05-e/f: signed values are color-coded app-wide — negatives dark red,
   positives dark green. Runs after every render; walks text nodes once and
   wraps standalone signed numbers (−25.5, -1,254, +150). Skips dates
   (2026-10-05), ranges (5-10, +100–150), SVG, scripts, inputs, and
   already-wrapped nodes, so it is idempotent across re-renders. */
/* 2026.12.06-p: the colour follows your plan, not the sign. Signed numbers here are weight and
   calorie balance, so on a cut −0.8 lb/wk and −892 kcal are progress (green) and on a gain +0.8 is.
   Maintaining has no good direction, so they stay uncoloured. It read red for every loss before. */
function signDir(){ var sp = +((typeof S!=="undefined" && S.goals) || {}).surplus || 0; return sp<0 ? -1 : sp>0 ? 1 : 0; }
/* 2026.12.08-b: a zero ("+0.0") has no direction, so it stays uncoloured */
function signCls(txt, dir){ var neg = txt[0]==="−" || txt[0]==="-"; return !dir || !/[1-9]/.test(txt) ? "sgn-0" : ((neg ? -1 : 1)===dir ? "sgn-pos" : "sgn-neg"); }
/* 2026.12.08-b: the number goes in its own <sgn-num> tag, put straight into the text with no wrapper.
   It used two <span>s, and every "label span" rule (.wstat span, .stat2 span, ...) shrank and greyed
   the number: the Weight Stats "Weekly rate" read in 13px grey. */
function paintSigned(root){
  var r = root || document.body, dir = signDir();
  /* numbers painted under an earlier plan follow a change of plan */
  r.querySelectorAll && r.querySelectorAll("sgn-num.neg").forEach(function(sp){
    var want = signCls(sp.textContent, dir); if(!sp.classList.contains(want)){ sp.classList.remove("sgn-pos","sgn-neg","sgn-0"); sp.classList.add(want); }
  });
  var walker = document.createTreeWalker(r, NodeFilter.SHOW_TEXT, {
    acceptNode: function(n){
      var v = n.nodeValue;
      if(!v || (v.indexOf("-")<0 && v.indexOf("−")<0 && v.indexOf("+")<0)) return NodeFilter.FILTER_REJECT;
      var p = n.parentElement;
      if(!p || p.closest("svg") || p.closest("script,style")) return NodeFilter.FILTER_REJECT;
      var tag = p.tagName;
      if(tag==="INPUT"||tag==="TEXTAREA"||tag==="SELECT") return NodeFilter.FILTER_REJECT;
      if(p.classList && p.classList.contains("neg")) return NodeFilter.FILTER_REJECT;
      if(p.closest(".nosign")) return NodeFilter.FILTER_REJECT; /* a block that colors its own numbers (2026.12.02-c) */
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  var nodes = [], n;
  while((n = walker.nextNode())) nodes.push(n);
  var re = /(^|[\s(])((?:−|-|\+)(?=\d)\d(?:[\d,]*\d)?(?:\.\d+)?)(?![\d-])/g, m;
  nodes.forEach(function(tn){
    var txt = tn.nodeValue, last = 0, frag = null;
    re.lastIndex = 0;
    while((m = re.exec(txt))){
      if(!frag) frag = document.createDocumentFragment();
      var at = m.index + m[1].length;
      if(at > last) frag.appendChild(document.createTextNode(txt.slice(last, at)));
      var el = document.createElement("sgn-num");
      el.className = "neg " + signCls(m[2], dir);
      el.textContent = m[2];
      frag.appendChild(el);
      last = m.index + m[0].length;
    }
    if(!frag) return;
    if(last < txt.length) frag.appendChild(document.createTextNode(txt.slice(last)));
    tn.parentNode.replaceChild(frag, tn);
  });
}
/* 2026.12.06-a: signed numbers looked different depending on how you reached a page. Only a full
   render and a tab change ran paintSigned, so logging a weigh-in, flipping the week or Autopilot's
   repaint left "+1.2 lb" plain, and the next tab change gave it a chip again. It now runs after any
   change to the page, once per batch, before the browser paints. Its own wrapping changes nothing
   the second time round, so it settles in one extra pass. */
(function(){
  if(typeof MutationObserver!=="function" || !document.body) return;
  var queued = false;
  function run(){ queued = false; try{ paintSigned(); }catch(e){} }
  new MutationObserver(function(){
    if(queued) return; queued = true;
    Promise.resolve().then(run);
  }).observe(document.body, {childList:true, subtree:true, characterData:true});
})();
/* 2026.11.25-a: Progress is ~3/4 of a full render (17 of 23 ms with 5 months
   of logs) and showView("progress") already re-renders it on open, so a full
   render only repaints it while it is the screen being looked at. */
/* 2026.12.10-c: …and while Weight is open: it's painted with Progress. Left open overnight, its date box and
   morning/night switch stayed on yesterday's night, so the morning weigh-in was saved as last night's */
function renderAll(){ renderDiary(); renderFoods(); if(curView==="progress" || curView==="weight") renderProgress(); renderSettings(); applyProgLayout(); if(curView==="profile") renderProfile(); paintSigned(); }
document.querySelectorAll(".tab").forEach(t=>t.onclick=()=>showView(t.dataset.v));
/* Progress sub-tabs were removed in 2026.09.22-a: Progress is a single view whose
   weight circle opens the full-screen #wtDetail sheet. */
document.getElementById("tabFab").onclick = ()=>openSheet(mealForNow());
document.getElementById("dayPrev").onclick = ()=>{ dayOffset--; renderDiary(); };
document.getElementById("todayPill").onclick = ()=>{ dayOffset = 0; weekOff = 0; renderDiary(); };
document.getElementById("gearBtn").onclick = ()=>showView("profile");
document.getElementById("analysisRow").onclick = ()=>showView("analysis"); /* 2026.12.05-b: from Profile now, not the Diary panel */
document.getElementById("analysisBack").onclick = ()=>showView(viewReturn);
function mealForNow(){ const h = new Date().getHours(); return h<11?"breakfast":h<15?"lunch":h<21?"dinner":"snacks"; }
document.getElementById("trayIco").insertAdjacentHTML("afterbegin", FOOD_ICON);
applyTheme(themeColor());
/* Boot (2026.11.01-a): there is no bundled backup — a fresh install simply starts
   blank. If the saved state is damaged, stash the bytes and try the daily
   snapshots newest-first; with no snapshot the app starts blank and says so. */
/* 2026.10.21-e (audit): wholesale state replacements (snapshot / import) used to
   bypass load() entirely — no default-filling, no water migration, no null purge — so an
   older backup shape reached renderers raw. adoptState writes the object, then reloads it
   through load() so every restore gets the full normalization. */
function adoptState(obj){
  /* 2026.12.02-z: false when it can't be stored, so callers never report a restore that didn't happen.
     2026.12.08-b: on a full phone the automatic snapshots make room first, oldest first, as they do for
     every save (a restore was refused with 7 spare copies still stored). If even that isn't enough,
     they're put back, so "nothing was changed" stays true. */
  const txt = JSON.stringify(obj), freed = [];
  const putBack = ()=>freed.forEach(([k, v])=>{ try{ localStorage.setItem(k, v); }catch(_){} });
  for(;;){
    try{ localStorage.setItem(KEY, txt); break; }
    catch(e){
      const snaps = isQuotaErr(e) ? listSnapshots() : []; /* newest first */
      if(!snaps.length){ putBack(); return false; }
      const k = snaps[snaps.length-1], v = localStorage.getItem(k);
      try{ localStorage.removeItem(k); }catch(_){ putBack(); return false; }
      if(v!=null) freed.push([k, v]);
    }
  }
  S = load();
  if(!S.streaks) S.streaks = {};
  if(!S.streaks.nicotine) S.streaks.nicotine = { lastUse:null };
  if(!S.streaks.alcohol) S.streaks.alcohol = { lastUse:null };
  save();
  return true;
}
/* Fuel's data outside the main key (2026.12.02-z: one list for export, import and erase) */
function isSideKey(k){
  return typeof k==="string" && (k.indexOf("fuel.quit.")===0 || ["fuel.lockedDays.v1","fuel.health.v1","fuel.ai.v1","fuel.flags.v1",
    "fuel.foodSort.v1","fuel.grocSort.v1","fuel.grocPickSort.v1","fuel_ncat_collapsed","fuel_goals_secs"].indexOf(k)>=0);
}
function sideKeys(){
  const out = [];
  try{ for(let i=0;i<localStorage.length;i++){ const k = localStorage.key(i); if(isSideKey(k)) out.push(k); } }catch(e){}
  return out;
}
/* 2026.12.02-z: after an import or an erase, nothing read at boot may outlive the data it came from.
   The helper's chat memory used to stay in memory and be written back on the next message, so an
   erased conversation came back; locked days and sort choices kept the old phone's values. */
function resetSideCaches(){
  if(typeof _lkCache!=="undefined") _lkCache = null;
  if(typeof hlTouch==="function") hlTouch(); /* 2026.12.02-ae: the Health export may have changed */
  if(typeof flagPending!=="undefined") flagPending = null;
  if(typeof aiLoadMem==="function"){
    AIM = aiLoadMem(); aiPend = null; aiCtx = null; aiLast = null; aiPhoto = null; aiSessionStart = 0;
    if(typeof aiTalk!=="undefined") aiTalk = null;
    const m = document.getElementById("aiMsgs"); if(m) m.innerHTML = "";
  }
  try{ const fp = JSON.parse(localStorage.getItem("fuel.foodSort.v1") || "null") || {}; foodSort = fp.s || "recent"; foodFavOnly = !!fp.fav; foodPer100 = !!fp.per; }catch(e){}
  try{ grocPickSort = (JSON.parse(localStorage.getItem("fuel.grocPickSort.v1")||"null")||{}).s || "recent"; }catch(e){}
  try{ grocSort = (JSON.parse(localStorage.getItem("fuel.grocSort.v1")||"null")||{}).s || "aisle"; }catch(e){}
  try{ ncatCollapsed = JSON.parse(localStorage.getItem("fuel_ncat_collapsed")||"{}")||{}; }catch(e){ ncatCollapsed = {}; }
  if(typeof syncDiaryPanels==="function") syncDiaryPanels();
}
let bootNote = "";
if(corruptBoot){
  /* 2026.10.09-h: fuel.v1 existed but would not parse — stash the damaged bytes,
     try daily snapshots newest-first instead of ever swapping in other data. */
  try{ /* 2026.10.21-e (audit): cap the stash — unbounded corrupt backups eat the same quota the app saves into */
    const cks = []; for(let ci=0; ci<localStorage.length; ci++){ const ck = localStorage.key(ci); if(ck && ck.indexOf("fuel.corrupt.")===0) cks.push(ck); }
    cks.sort(); while(cks.length>=2){ try{ localStorage.removeItem(cks.shift()); }catch(e){} }
    localStorage.setItem("fuel.corrupt."+Date.now(), String(corruptRaw).slice(0,300000)); }catch(e){}
  let restored = false;
  listSnapshots().forEach(function(k){
    if(restored) return;
    try{ const st = JSON.parse(localStorage.getItem(k));
      if(st && st.goals && adoptState(st)){
        bootNote = "Your saved data was damaged \u2014 restored from the "+k.slice(SNAP_PRE.length)+" backup. If anything looks off, check Settings \u2192 Snapshots.";
        restored = true; } }catch(e){}
  });
  if(!restored) bootNote = "Your saved data was damaged and no backup snapshot was found \u2014 the app has started fresh.";
  renderAll(); showSaveWarn(bootNote, true);
}else renderAll();
/* 2026.10.09-h: cross-tab guard — two tabs silently overwrite each other (last-writer-wins). Warn instead. */
window.addEventListener("storage", function(e){
  if(e && e.key===KEY) showSaveWarn("Fuel is open in another tab — use one tab so you don't lose changes.", true);
});
/* ---- Grocery item switches (2026.11.30-j): the create/edit food form and the logging screen ---- */
(function(){
  const flip = (row, fn)=>{ if(!row) return; row.addEventListener("click", fn); row.addEventListener("keydown", e=>{ if(e.key==="Enter" || e.key===" "){ e.preventDefault(); fn(); } }); };
  flip(document.getElementById("cGrocRow"), ()=>{ cGroc = !cGroc; cGrocTouched = true; paintCGroc(); });
  ["cLoc","cName"].forEach(id=>{ const el = document.getElementById(id); if(el) el.addEventListener("input", cGrocFollow); });
  flip(document.getElementById("dGrocRow"), ()=>{
    if(!sheetFood) return;
    const on = !isGrocery(sheetFood);
    setGrocery(sheetFood.n, on); paintDGroc(sheetFood);
    if(typeof renderGroceries==="function") renderGroceries();
  });
})();
function paintDGroc(f){
  const r = document.getElementById("dGrocRow"), t = document.getElementById("dGrocTgl"); if(!r || !f) return;
  const on = isGrocery(f), supp = f.kind==="supp";
  r.parentElement.style.display = supp ? "none" : "";
  t.classList.toggle("on", on); r.setAttribute("aria-checked", String(on));
}
