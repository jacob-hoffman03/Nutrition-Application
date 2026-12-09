/* ============ COMBOS: A FOOD MADE OF YOUR FOODS (2026.12.02-aa; called "Combo" everywhere since 2026.12.02-ab) ============
   A food built from your own foods: a bacon, egg and cheese bagel is 5 slices of bacon,
   1 egg, 1 slice of cheese and 1 bagel. You pick the ingredients (foods you already have,
   a meal you already logged, or a new food made on the spot), say how many servings the
   whole thing makes (1 for a sandwich, 6 for a pot of chili), and it logs as one entry.

   How the big trackers do it, and what Fuel keeps from each:
   - MyFitnessPal / Lose It "recipes": ingredients + "servings per recipe". Kept: Makes.
   - Cronometer: nutrients add up from each ingredient's full label. Kept: every nutrient
     on the ingredients (fiber, sodium, vitamins) adds up, not just calories and macros.
   - "Save meal" from the diary (MyFitnessPal, Lose It). Kept: add a whole logged meal
     as ingredients in one tap, so foods you already log one by one become one food.

   Data: a custom food with ing = [{n, q, u, snap}] and mk = servings it makes.
   - u is "serv" (servings of the ingredient), "g" or "oz"; q is the amount in that unit.
   - snap is the ingredient's numbers per serving, so the food still adds up if an
     ingredient is deleted later. Editing an ingredient updates its snap (comboRefresh),
     so foods made of it pick up the change; past log entries never change.
   - The food's own cal/p/c/f/nutrs/g are the ingredients added up ÷ mk, so every other
     part of the app (logging, sorts, the helper, meal ideas, day plan) treats it like any
     other food. A logged entry also keeps e.ing = [{n, a}] to show what went into it. */

/* ---------- data ---------- */
function comboSnap(f){
  const o = {s:(f && f.s) || "1 serving", cal:+f.cal||0, p:+f.p||0, c:+f.c||0, f:+f.f||0, kind:f.kind||"food",
    nutrs:(f.nutrs||[]).map(x=>({n:x.n, amt:+x.amt||0, u:x.u}))};
  const g = foodGrams(f); if(g>0) o.g = g;
  const uc = foodUnitCost(f); if(uc>0) o.uc = uc;
  return o;
}
/* a logged entry → numbers per serving (what you actually ate, from its own snapshot) */
function comboSnapFromEntry(e){
  const q = +e.qty>0 ? +e.qty : 1;
  const o = {s:e.s && e.s!=="manual entry" ? e.s : "1 serving", cal:(+e.cal||0)/q, p:(+e.p||0)/q, c:(+e.c||0)/q, f:(+e.f||0)/q, kind:e.kind||"food",
    nutrs:(e.nutrs||[]).map(x=>({n:x.n, amt:(+x.amt||0)/q, u:x.u}))};
  if(+e.g>0) o.g = +e.g;
  if(+e.uc>0) o.uc = +e.uc;
  return o;
}
/* servings of the ingredient this line stands for */
function ingServ(it){
  const sn = (it && it.snap) || {}, q = +it.q||0;
  if(it.u==="g" && sn.g>0) return q/sn.g;
  if(it.u==="oz" && sn.g>0) return q*28.3495/sn.g;
  return q;
}
function ingAmtTxt(it, scale){
  scale = scale==null ? 1 : +scale;
  const sn = it.snap || {}, q = (+it.q||0)*scale;
  if(it.u==="g" && sn.g>0) return Math.round(q)+" g";
  if(it.u==="oz" && sn.g>0) return fracTxt(Math.round(q*4)/4)+" oz";
  return fmtAmount({n:it.n, s:sn.s, g:sn.g}, q, {noLast:true});
}
/* the ingredients added up, per serving of the whole (÷ mk) */
function comboCalc(ing, mk){
  mk = +mk>0 ? +mk : 1;
  const t = {cal:0, p:0, c:0, f:0, g:0, cost:0}, nm = {}, nutrs = [];
  const missingG = [];
  (ing||[]).forEach(it=>{
    const sn = it.snap || {}, sv = ingServ(it);
    t.cal += (+sn.cal||0)*sv; t.p += (+sn.p||0)*sv; t.c += (+sn.c||0)*sv; t.f += (+sn.f||0)*sv;
    if(sn.g>0) t.g += sn.g*sv; else missingG.push(it.n);
    if(sn.uc>0) t.cost += sn.uc*sv;
    (sn.nutrs||[]).forEach(x=>{
      const k = String(x.n).toLowerCase()+"|"+String(x.u||"").toLowerCase();
      if(!nm[k]){ nm[k] = {n:x.n, amt:0, u:x.u}; nutrs.push(nm[k]); }
      nm[k].amt += (+x.amt||0)*sv;
    });
  });
  const r = v => Math.round(v/mk*10)/10;
  return {cal:r(t.cal), p:r(t.p), c:r(t.c), f:r(t.f),
    g: (ing||[]).length && !missingG.length && t.g>0 ? r(t.g) : 0,
    cost: t.cost/mk, missingG,
    nutrs: nutrs.map(x=>({n:x.n, amt:Math.round(x.amt/mk*1000)/1000, u:x.u})).filter(x=>x.amt>0)};
}
/* writes the totals onto the food. 2026.12.02-ab: the price is always the ingredients' prices at the
   amounts used (no typed price, store or grocery switch: those belong to the single foods) */
function comboApply(rec){
  const t = comboCalc(rec.ing, rec.mk);
  rec.cal = t.cal; rec.p = t.p; rec.c = t.c; rec.f = t.f; rec.nutrs = t.nutrs;
  if(t.g>0) rec.g = t.g; else delete rec.g;
  if(t.cost>0){ rec.pr = Math.round(t.cost*(rec.mk||1)*100)/100; rec.ps = rec.mk||1; rec.prAuto = true; }
  else { delete rec.pr; delete rec.ps; delete rec.prAuto; }
  delete rec.loc; rec.groc = false;
  return rec;
}
/* an ingredient changed (or was renamed): foods made of it, and foods made of those, follow */
function comboRefresh(oldName, food, seen){
  if(!food) return;
  seen = seen || {};
  if(seen[oldName]) return; seen[oldName] = 1;
  (S.customFoods||[]).forEach(c=>{
    if(!c || c===food || !Array.isArray(c.ing)) return;
    let hit = false;
    c.ing.forEach(it=>{ if(it.n===oldName){ it.n = food.n; it.snap = comboSnap(food); hit = true; } });
    if(hit){ comboApply(c); comboRefresh(c.n, c, seen); }
  });
}
/* does food f contain target, directly or through another food made of foods? */
function comboContains(f, target, seen){
  if(!f || !Array.isArray(f.ing) || !target) return false;
  seen = seen || {}; if(seen[f.n]) return false; seen[f.n] = 1;
  return f.ing.some(it=>it.n===target || comboContains((S.customFoods||[]).find(x=>x.n===it.n), target, seen));
}
/* what a logged entry shows went into it, at the amount logged */
function comboEntryIng(f, qty){
  const scale = (+qty||0)/((+f.mk>0) ? +f.mk : 1);
  /* v = servings of that food (2026.12.02-ae), so Groceries can count what the combo used */
  return (f.ing||[]).map(it=>({n:it.n, a:ingAmtTxt(it, scale), k:Math.round((+(it.snap||{}).cal||0)*ingServ(it)*scale), v:Math.round(ingServ(it)*scale*1000)/1000}));
}
/* 2026.12.02-ae: servings of each of your foods a logged combo used. Logs from before -ae have no
   v, so they're worked out from the combo as it's saved now. */
function comboIngUse(e, qty){
  if(!e || !Array.isArray(e.ing) || !e.ing.length) return [];
  if(e.ing.every(x=>typeof x.v==="number")) return e.ing.map(x=>({n:x.n, v:x.v}));
  const f = typeof findFood==="function" ? findFood(e.n) : null;
  if(!f || !Array.isArray(f.ing) || !f.ing.length) return [];
  const scale = (+qty||0)/((+f.mk>0) ? +f.mk : 1);
  return f.ing.map(it=>({n:it.n, v:ingServ(it)*scale}));
}
/* small tags under a food's name: what went into it ("Chicken breast 4 oz", "Rice 2 cups cooked") */
function ingTagsHtml(list, cls){
  if(!Array.isArray(list) || !list.length) return "";
  return '<span class="ingtags'+(cls ? " "+cls : "")+'">'+list.map(x=>'<span class="ingtag">'+esc(x.n)+(x.a ? ' <em>'+esc(x.a)+'</em>' : '')+'</span>').join("")+'</span>';
}
/* the Log food sheet: the tags follow the amount you're about to log */
function paintDIngs(f, serv){
  const box = document.getElementById("dIngs"); if(!box) return;
  const on = f && Array.isArray(f.ing) && f.ing.length;
  box.innerHTML = on ? ingTagsHtml(comboEntryIng(f, serv)) : "";
  box.style.display = on ? "" : "none";
}
/* tap a logged food made of foods: what went into it, at the amount you logged */
function comboOpenEntry(e){
  if(!e || !Array.isArray(e.ing) || !e.ing.length) return;
  const f = (S.customFoods||[]).find(x=>x.n===e.n);
  const rows = e.ing.map(x=>'<div class="ingsheet-row"><span><b>'+esc(x.n)+'</b><small>'+esc(x.a||"")+'</small></span><em>'+(x.k!=null ? Math.round(x.k)+' kcal' : '')+'</em></div>').join("");
  document.querySelectorAll(".sheet.open").forEach(x=>x.classList.remove("open"));
  document.getElementById("infoTitle").textContent = e.n;
  document.getElementById("infoBody").innerHTML =
    '<div class="ingsheet-lead">'+esc(entryAmount(e))+' · '+Math.round(+e.cal||0)+' kcal · P '+r1(+e.p||0)+' · C '+r1(+e.c||0)+' · F '+r1(+e.f||0)+'</div>'
    + '<div class="cfsec" style="margin:14px 2px 6px">'+e.ing.length+' ingredient'+(e.ing.length===1 ? "" : "s")+'</div>'
    + '<div class="ingsheet">'+rows+'</div>'
    + '<div class="cing-totnote" style="padding-top:10px">These are the amounts in what you logged. '+(f ? 'Editing the food changes what you log next, not this entry.' : 'The food has since been deleted; this entry keeps its numbers.')+'</div>'
    + (f ? '<button type="button" class="bigbtn" data-ingedit="'+esc(f.n)+'" style="margin-top:12px">Edit '+esc(f.n)+'</button>' : '');
  document.getElementById("infoSheet").classList.add("open");
}

/* ---------- the form ---------- */
let cIng = [];          /* ingredients on the form */
let cIngReturn = null;  /* the food you were building while you make a new ingredient */
const $c = id => document.getElementById(id);

function comboMode(on){
  const cs = $c("csheet"); if(!cs) return;
  cs.classList.toggle("combo", !!on);
  $c("cComboSec").style.display = on ? "" : "none";
  /* 2026.12.02-ab: called a Combo everywhere (a meal or part of one); the title follows when you're creating */
  const h2 = document.querySelector("#csheet h2");
  if(h2 && !cEditing && /^Create (Custom Food|Combo)$/.test(h2.textContent)) h2.textContent = on ? "Create Combo" : "Create Custom Food";
  const sv = $c("cServ");
  sv.placeholder = on ? "e.g. 1 sandwich, 1 bowl" : "e.g. 1/2 cup, 100 g";
  if(on){
    if(!sv.dataset.dirty || /^\s*100\s*g\s*$/i.test(sv.value)) sv.value = "1 serving";
    paintCombo();
  } else {
    if(!sv.dataset.dirty && cKind==="food") sv.value = "100 "+cFoodUnit;
  }
}
function comboReset(){
  cIng = [];
  const mk = $c("cMk"); if(mk) mk.value = "1";
  const cs = $c("csheet"); if(cs) cs.classList.remove("combo");
  const sec = $c("cComboSec"); if(sec) sec.style.display = "none";
  const pk = $c("cIngPick"); if(pk) pk.hidden = true;
  const sv = $c("cServ"); if(sv) sv.placeholder = "e.g. 1/2 cup, 100 g";
}
function comboSelectKind(){
  const chip = document.querySelector('#cKindChips [data-kind="combo"]');
  if(chip && chip.onclick) chip.onclick(); else { cKind = "combo"; comboMode(true); }
}
function comboLoad(f){
  if(!f || !Array.isArray(f.ing)) return;
  comboSelectKind();
  cIng = f.ing.map(it=>({n:it.n, q:+it.q||0, u:it.u||"serv", snap:JSON.parse(JSON.stringify(it.snap||{}))}));
  $c("cMk").value = trimNum(+f.mk>0 ? +f.mk : 1);
  document.querySelector("#csheet h2").textContent = "Edit Combo";
  paintCombo();
}
function ingUnitOpts(it){
  const sn = it.snap || {}, s = String(sn.s||"1 serving").replace(/\s*\([^)]*\)\s*/g, " ").trim();
  const out = [["serv", "× "+s]];
  if(sn.g>0) out.push(["g", "grams"], ["oz", "ounces"]);
  return out;
}
function ingHint(it){
  const sn = it.snap || {}, sv = ingServ(it), kc = Math.round((+sn.cal||0)*sv);
  let t = ingAmtTxt(it);
  if(it.u==="serv" && sn.g>0) t += " · "+Math.round(sn.g*sv)+" g";
  return esc(t)+" · "+kc+" kcal";
}
function ingRowHtml(it, i){
  const img = foodPhoto(it.n);
  const opts = ingUnitOpts(it);
  return '<div class="cing" data-i="'+i+'">'
    + '<span class="cing-th">'+(img ? '<img src="'+img+'" alt="">' : esc(String(it.n||"?").charAt(0).toUpperCase()))+'</span>'
    + '<span class="cing-n"><b>'+esc(it.n)+'</b><small data-ih>'+ingHint(it)+'</small></span>'
    + '<button type="button" class="cing-x" data-irm aria-label="Remove '+esc(it.n)+'">×</button>'
    + '<span class="cing-q"><button type="button" data-istep="-1" aria-label="Less '+esc(it.n)+'">−</button>'
    + '<input type="number" inputmode="decimal" min="0" step="any" value="'+trimNum(+it.q||0)+'" data-iq aria-label="Amount of '+esc(it.n)+'">'
    + '<button type="button" data-istep="1" aria-label="More '+esc(it.n)+'">+</button>'
    + '<select data-iu aria-label="Unit for '+esc(it.n)+'">'+opts.map(o=>'<option value="'+o[0]+'"'+(o[0]===it.u ? " selected" : "")+'>'+esc(o[1])+'</option>').join("")+'</select></span>'
    + '</div>';
}
function paintCombo(){
  const box = $c("cIngList"); if(!box) return;
  box.innerHTML = cIng.length ? cIng.map(ingRowHtml).join("")
    : '<div class="cing-empty">Add the foods that make up this combo, like bacon, egg, cheese and a bagel. Pick foods you already have, a meal you logged, or make a new one.</div>';
  paintComboTot();
}
function comboMk(){ const v = parseFloat($c("cMk").value); return v>0 ? v : 1; }
function paintComboTot(){
  const box = $c("cIngTot"), hd = $c("cIngTotHd"); if(!box) return;
  const mk = comboMk(), t = comboCalc(cIng, mk);
  if(hd) hd.textContent = mk===1 ? "Per serving (the whole thing)" : "Per serving (1 of "+trimNum(mk)+")";
  if(!cIng.length){ box.innerHTML = '<div class="cing-totnote" style="padding-top:12px">Add ingredients and the totals show here.</div>'; return; }
  const notes = [];
  if(t.g>0) notes.push("Weighs "+Math.round(t.g)+" g");
  else if(t.missingG.length) notes.push("Add grams per serving to "+t.missingG.slice(0,3).join(", ")+" to weigh it");
  if(t.cost>0) notes.push(fmtCost(t.cost)+" a serving");
  notes.push("Worked out from the ingredients. Change an ingredient food and this updates; foods you already logged stay as they were.");
  box.innerHTML = '<div class="cing-tot"><div><b>'+Math.round(t.cal)+'</b><span>kcal</span></div><div><b>'+r1(t.p)+' g</b><span>Protein</span></div>'
    + '<div><b>'+r1(t.c)+' g</b><span>Carbs</span></div><div><b>'+r1(t.f)+' g</b><span>Fat</span></div></div>'
    + '<div class="cing-totnote">'+esc(notes.join(" · "))+'</div>';
}
function ingStep(it, dir){
  let q = +it.q||0;
  if(it.u==="g") q += dir*10;
  else if(it.u==="oz") q += dir*0.5;
  else if(dir>0) q = q<=0 ? 0.25 : q<1 ? Math.min(1, q*2) : q+1;     /* ¼ → ½ → 1 → 2 → 3; from 0 (typed or cleared) it starts at ¼ (2026.12.08-b: 0×2 stayed 0) */
  else q = q>1 ? q-1 : Math.max(0.25, q/2);             /* 2 → 1 → ½ → ¼, never 0 (× removes it) */
  it.q = Math.max(0, Math.round(q*100)/100);
}
function ingSetUnit(it, u){
  const sv = ingServ(it), g = (it.snap||{}).g;
  it.u = u;
  it.q = u==="g" && g>0 ? Math.round(sv*g) : u==="oz" && g>0 ? Math.round(sv*g/28.3495*4)/4 : Math.round(sv*100)/100;
}
function comboAddFood(f){
  if(!f || !f.n) return;
  const have = cIng.find(it=>it.n===f.n && it.u==="serv");
  if(have) have.q = Math.round(((+have.q||0)+1)*100)/100;
  else cIng.push({n:f.n, q:1, u:"serv", snap:comboSnap(f)});
}
function comboAddEntry(e){
  const sn = comboSnapFromEntry(e), q = +e.qty>0 ? +e.qty : 1;
  if(e.eq && e.eq.u==="g" && +e.eq.q>0 && sn.g>0) cIng.push({n:e.n, q:Math.round(+e.eq.q), u:"g", snap:sn});
  else if(e.eq && e.eq.u==="oz" && +e.eq.q>0 && sn.g>0) cIng.push({n:e.n, q:+e.eq.q, u:"oz", snap:sn});
  else cIng.push({n:e.n, q:Math.round(q*100)/100, u:"serv", snap:sn});
}

/* ---------- the picker ---------- */
function ingPickCandidates(q){
  const self = cEditing || "", typed = ($c("cName").value||"").trim();
  q = String(q||"").trim().toLowerCase();
  return myFoods().filter(f=>f && f.n && f.n!==self && f.n!==typed
    && !(self && comboContains(f, self)) && !(typed && comboContains(f, typed))
    && (!q || f.n.toLowerCase().indexOf(q)>=0 || String(f.loc||"").toLowerCase().indexOf(q)>=0));
}
function paintIngPick(){
  const q = ($c("cIngSearch").value||"").trim();
  $c("cIngNew").style.display = cIngReturn ? "none" : ""; /* one new ingredient at a time */
  const hd = document.querySelector("#cIngPick .cingpick-h b");
  if(hd) hd.textContent = cIng.length ? "Add ingredient · "+cIng.length+" in it" : "Add ingredient";
  /* a meal you logged on the day you're viewing: all of it in one tap */
  const ds = viewDate(), d = (S.days||{})[ds] || {}, ms = d.meals || {};
  const meals = q ? [] : MEALS.filter(m=>m!=="supplements").map(m=>({m, es:(ms[m]||[]).filter(e=>e && e.n && e.kind!=="supp")})).filter(x=>x.es.length);
  $c("cIngMeals").innerHTML = meals.length
    ? '<div class="cing-lbl">Logged '+(ds===todayStr() ? "today" : "this day")+'</div>'+meals.map(x=>'<button type="button" class="cing-meal" data-imeal="'+x.m+'"><span><b>All of '+esc(MEAL_LABEL[x.m])+'</b><br><span>'+esc(x.es.map(e=>e.n).join(", "))+'</span></span><em>+</em></button>').join("")
    : "";
  const list = ingPickCandidates(q).slice(0, 80);
  $c("cIngResults").innerHTML = '<div class="cing-lbl">Your foods</div>' + (list.length ? list.map(f=>{
    const img = foodPhoto(f.n), inIt = cIng.filter(it=>it.n===f.n).length;
    return '<button type="button" class="cing-res" data-ifood="'+esc(f.n)+'"><span class="cing-th">'+(img ? '<img src="'+img+'" alt="">' : esc(f.n.charAt(0).toUpperCase()))+'</span>'
      + '<span class="cing-n"><b>'+locPrefixHTML(f.loc)+esc(f.n)+'</b><small>'+Math.round(+f.cal||0)+' kcal · '+esc(f.s||"")+(inIt ? ' · in it' : '')+'</small></span><em>+</em></button>';
  }).join("") : '<div class="cing-empty">'+(q ? 'No food called "'+esc(q)+'" yet. Tap + New food to make it.' : 'No foods yet. Tap + New food to make your first ingredient.')+'</div>');
}
function openIngPick(){
  $c("cIngSearch").value = "";
  paintIngPick();
  $c("cIngPick").hidden = false;
  if(window.matchMedia && window.matchMedia("(pointer:fine)").matches) setTimeout(()=>$c("cIngSearch").focus(), 60);
}
function closeIngPick(){ $c("cIngPick").hidden = true; paintCombo(); }

/* ---------- a new ingredient made from inside the form ---------- */
function comboDraft(){
  return {editing:cEditing, name:$c("cName").value, serv:$c("cServ").value, servDirty:$c("cServ").dataset.dirty||"",
    mk:$c("cMk").value, ing:JSON.parse(JSON.stringify(cIng)), photo:cPhotoData,
    title:document.querySelector("#csheet h2").textContent, btn:$c("cSave").textContent};
}
function comboRestore(d){
  resetCustomForm();
  comboSelectKind();
  cEditing = d.editing;
  $c("cName").value = d.name; $c("cServ").value = d.serv; $c("cServ").dataset.dirty = d.servDirty;
  $c("cMk").value = d.mk; cIng = d.ing; setCPhoto(d.photo || "");
  document.querySelector("#csheet h2").textContent = d.title; $c("cSave").textContent = d.btn;
  paintCombo();
}
function comboAfterSave(rec){
  if(!cIngReturn) return false;
  const d = cIngReturn; cIngReturn = null;
  comboRestore(d);
  comboAddFood(rec);
  paintCombo();
  const b = document.querySelector("#csheet .body"); if(b) b.scrollTop = 0;
  if(typeof showToast==="function") showToast("Added "+rec.n+" to "+(d.name.trim() || "your combo"));
  return true;
}
function comboCancelIngredient(){
  if(!cIngReturn) return false;
  const d = cIngReturn; cIngReturn = null;
  comboRestore(d);
  return true;
}

/* ---------- save ---------- */
function comboSave(){
  const n = $c("cName").value.trim();
  if(!n){ fuelTell("Give the combo a name, like Bacon egg and cheese bagel."); return; }
  if(!cIng.length){ fuelTell("Add at least one ingredient."); return; }
  const sTxt = $c("cServ").value.trim() || "1 serving";
  if(!parseServQty(sTxt)){ fuelTell("Enter the serving with an amount, like 1 sandwich or 1 bowl."); return; }
  const mk = parseFloat($c("cMk").value);
  if(!(mk>0 && mk<=100)){ fuelTell("Enter how many servings the whole thing makes (1 for a single sandwich).").then(()=>$c("cMk").focus()); return; }
  const zero = cIng.find(it=>!(ingServ(it)>0));
  if(zero){ fuelTell("Give "+zero.n+" an amount above 0, or remove it."); return; }
  if(cIng.some(it=>it.n===n)){ fuelTell("A food can't be one of its own ingredients. Give it a different name."); return; }
  if(!cEditing && S.customFoods.some(x=>x.n===n)){ fuelTell("You already have a food called \""+n+"\". Give this one a different name."); return; }
  if(cEditing && n!==cEditing && S.customFoods.some(x=>x.n===n)){ fuelTell("You already have a food called \""+n+"\"."); return; }
  const rec = {n, s:sTxt, img:cPhotoData, kind:"food", unit:null, nutrs:[], xw:false, createdAt:Date.now(),
    ing:cIng.map(it=>({n:it.n, q:Math.round((+it.q||0)*100)/100, u:it.u, snap:it.snap})), mk:Math.round(mk*100)/100};
  comboApply(rec); /* numbers, weight and price all from the ingredients; never a location or grocery item */
  if(cEditing){
    const ix = S.customFoods.findIndex(x=>x.n===cEditing);
    if(ix>=0){ rec.createdAt = S.customFoods[ix].createdAt || rec.createdAt; S.customFoods[ix] = rec; }
    else S.customFoods.push(rec);
    if(rec.n!==cEditing) renameFoodRefs(cEditing, rec.n);
    comboRefresh(cEditing, rec);
  } else S.customFoods.push(rec);
  resetCustomForm();
  save(); renderFoods();
  if(comboAfterSave(rec)) return; /* made as an ingredient of another food */
  $c("csheet").classList.remove("open");
  if(customFromSheet){ customFromSheet = false; renderSheetResults($c("sheetSearch").value); sheet.classList.add("open"); }
  if(typeof showToast==="function") showToast("Saved "+rec.n+" · "+Math.round(rec.cal)+" kcal");
}

/* ---------- wiring ---------- */
(function(){
  if(typeof document==="undefined" || !$c("cIngList")) return;
  /* a logged food made of foods opens its ingredients; Edit goes to the food */
  /* 2026.12.04-g: the Drinks list draws the same rows, so a shake made of foods opens there too */
  [$c("meals"), $c("drinkList")].forEach(meals=>{
    if(!meals) return;
    const open = ev=>{
      /* 2026.12.04-h: Drinks now draws inside #meals, so a tap there reaches both listeners: act once */
      if(ev.__fuelCombo) return;
      const row = ev.target.closest(".logrow.hasing"); if(!row || ev.target.closest(".logdel")) return;
      ev.__fuelCombo = true;
      if(ev.type==="keydown"){ if(ev.key!=="Enter" && ev.key!==" ") return; ev.preventDefault(); }
      const d = (S.days||{})[viewDate()] || {}, e = (((d.meals||{})[row.dataset.m])||[]).find(x=>x.id===row.dataset.id);
      if(e) comboOpenEntry(e);
    };
    meals.addEventListener("click", open);
    meals.addEventListener("keydown", open);
  });
  const ib = $c("infoBody");
  if(ib) ib.addEventListener("click", ev=>{
    const b = ev.target.closest("[data-ingedit]"); if(!b) return;
    $c("infoSheet").classList.remove("open");
    editCustomFood(b.dataset.ingedit);
  });
  $c("cIngAdd").onclick = openIngPick;
  $c("cIngPickX").onclick = closeIngPick;
  $c("cIngSearch").addEventListener("input", paintIngPick);
  $c("cMk").addEventListener("input", paintComboTot);
  $c("cIngNew").onclick = ()=>{
    const nm = ($c("cIngSearch").value||"").trim();
    cIngReturn = comboDraft();
    $c("cIngPick").hidden = true;
    resetCustomForm();
    if(nm){ $c("cName").value = nm; }
    document.querySelector("#csheet h2").textContent = "New ingredient";
    $c("cSave").textContent = "Save and add";
    const b = document.querySelector("#csheet .body"); if(b) b.scrollTop = 0;
  };
  $c("cIngMeals").addEventListener("click", e=>{
    const b = e.target.closest("[data-imeal]"); if(!b) return;
    const d = (S.days||{})[viewDate()] || {}, es = ((d.meals||{})[b.dataset.imeal]||[]).filter(x=>x && x.n && x.kind!=="supp");
    es.forEach(comboAddEntry);
    if(typeof haptic==="function") haptic();
    closeIngPick();
  });
  $c("cIngResults").addEventListener("click", e=>{
    const b = e.target.closest("[data-ifood]"); if(!b) return;
    const f = findFood(b.dataset.ifood); if(!f) return;
    comboAddFood(f);
    if(typeof haptic==="function") haptic();
    paintIngPick(); paintComboTot();
  });
  const list = $c("cIngList");
  list.addEventListener("click", e=>{
    const row = e.target.closest(".cing"); if(!row) return;
    const i = +row.dataset.i, it = cIng[i]; if(!it) return;
    if(e.target.closest("[data-irm]")){ cIng.splice(i, 1); paintCombo(); return; }
    const st = e.target.closest("[data-istep]");
    if(st){ ingStep(it, +st.dataset.istep); paintCombo(); }
  });
  list.addEventListener("input", e=>{
    if(!e.target.matches("[data-iq]")) return;
    const row = e.target.closest(".cing"), it = cIng[+row.dataset.i]; if(!it) return;
    it.q = Math.max(0, parseFloat(e.target.value)||0);
    const h = row.querySelector("[data-ih]"); if(h) h.innerHTML = ingHint(it);
    paintComboTot();
  });
  list.addEventListener("change", e=>{
    if(!e.target.matches("[data-iu]")) return;
    const row = e.target.closest(".cing"), it = cIng[+row.dataset.i]; if(!it) return;
    ingSetUnit(it, e.target.value); paintCombo();
  });
})();
