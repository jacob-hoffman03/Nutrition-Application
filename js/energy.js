/* ============ ENERGY: THE WEEK AND WHAT YESTERDAY SAYS (2026.12.12-a) ============
   Two things under the five faces on Energy today:
   1. Last 7 days: a bar for each day, as tall as the face you picked and in its colour (red Sick →
      yellow Okay → green Great). A day you didn't pick shows an empty stub, never a made-up bar.
   2. What yesterday says: once you pick today's face, Fuel reads the day before (and last night's
      sleep, which is filed under the day you woke up) from what the app actually has: sleep, calories
      and macros against that day's own goals, water, alcohol, caffeine timing, a big meal close to
      bed, training, yesterday's Fatigue and Bloat scores, and resting heart rate and HRV from Apple
      Health. Good or Great: what went right, to repeat. Okay, Low or Sick: the likely reasons, why,
      and what to change today. Nothing is guessed: a factor with no data is listed as not logged.
      After enough check-ins it adds your own pattern (what your better mornings had in common),
      stated as a link, not a cause.
   Research: adults need 7 h+ of sleep (AASM/SRS 2015); under 6 h raised the odds of catching a cold
   about fourfold (Prather et al. 2015); next-day fatigue rises with evening alcohol (Ebrahim et al.
   2013); a coffee within about 8.8 h of bed costs sleep (Gardiner et al. 2023); even mild
   dehydration brings fatigue (Ganio et al. 2011); days running under on calories build a drag (low
   energy availability, Mountjoy et al. 2018); carbs refill glycogen for training (Burke et al.
   2011); a big meal close to bed is linked with worse sleep (Crispim et al. 2011); exercise lifts
   perceived energy (Loy et al. 2013); a resting heart rate above your normal often means poor
   recovery, stress or illness coming on (Buchheit 2014). */

const EN_DAYS = 7;
const enEsc = s => typeof esc==="function" ? esc(s) : String(s);
const enCap = s => s ? s.charAt(0).toUpperCase()+s.slice(1) : s;
const enHrs = h => { const m = Math.round(h*60); return Math.floor(m/60)+" h "+String(m%60).padStart(2,"0")+" min"; };
const enK = n => Math.round(n).toLocaleString();
function enLevel(ds){ const v = +(((S.days||{})[ds]||{}).energy)||0; return v>=1 && v<=5 ? v : 0; }
function enWd(ds){ return new Date(ds+"T12:00:00").toLocaleDateString(undefined, {weekday:"short"}); }
/* the first clause of a Fatigue or Bloat reason ("1,900mg sodium — high salt drives…" → "1,900mg sodium") */
const enClause = s => String(s||"").split(/ — | \(/)[0].replace(/\.$/, "");

/* ---------- 1. the week ---------- */
function energyWeekHtml(ds){
  const days = [];
  for(let i=EN_DAYS-1; i>=0; i--){ const k = addDays(ds,-i); days.push({k, v:enLevel(k)}); }
  const got = days.filter(x=>x.v), avg = got.length ? got.reduce((a,x)=>a+x.v,0)/got.length : 0;
  const lvAvg = avg ? Math.round(avg) : 0;
  const aria = "Energy, last 7 days: "+days.map(x=>enWd(x.k)+" "+(x.v ? ENERGY_LV[x.v] : "not logged")).join(", ");
  const bars = days.map(x=>{
    const cur = x.k===ds, h = x.v ? Math.round(x.v/5*100) : 0;
    return '<div class="ewk-d'+(cur ? " cur" : "")+'"><div class="ewk-t">'+
      (x.v ? '<i class="ewk-b" style="height:'+h+'%;--ec:'+energyColor(x.v)+'"><span>'+x.v+'</span></i>' : '<i class="ewk-b none"></i>')+
      '</div><span class="ewk-l">'+enEsc(enWd(x.k))+'</span></div>';
  }).join("");
  return '<div class="ewk"><div class="ewk-h"><b>Last 7 days</b><span>'+
    (got.length ? 'Average <b class="ewk-avg" style="--ec:'+energyColor(lvAvg)+'">'+avg.toFixed(1)+'</b> · '+got.length+' of 7 logged' : 'Nothing logged yet')+
    '</span></div><div class="ewk-g" role="img" aria-label="'+enEsc(aria)+'">'+bars+'</div></div>';
}

/* ---------- 2. what yesterday says ----------
   Each factor: {k, label, tone: "good" | "bad" | "meh", txt (what happened), why (the research),
   fix (what to do today), w (how much it weighs, for the order)} */
function energyFactors(ds){
  const y = addDays(ds,-1), yd = (S.days||{})[y] || {}, out = [], missing = [];
  const locked = typeof isLocked==="function" && isLocked(y);
  const t = totals(y), ate = !locked && t.cal>0;
  const bed = typeof dkBed==="function" ? dkBed(y) : {h:23};
  const add = o => out.push(o);

  /* sleep, filed under the day you woke up (Apple Health, else the hours you tapped in) */
  const sl = typeof woSleep==="function" ? woSleep(ds) : null;
  if(sl && sl.h>0){
    const hs = enHrs(sl.h)+(sl.src==="you" ? " (you entered)" : "");
    if(sl.h>=7) add({k:"sleep", tone:"good", w:5, label:"Slept "+hs, txt:"7 h or more, the amount adults need."});
    else add({k:"sleep", tone:"bad", w:sl.h<6 ? 6 : 4, label:(sl.h<6 ? "Short night: " : "A bit short: ")+hs,
      txt:"Under 7 h, the amount adults need (AASM/SRS 2015)"+(sl.h<6 ? ". Under 6 h also leaves you more open to colds (Prather et al. 2015)." : "."),
      fix:"Aim for 7 h+ tonight: in bed by "+(typeof dkHClock==="function" ? dkHClock(bed.h) : "your usual time")+", or earlier if you wake early."});
  } else missing.push("sleep");

  /* calories against that day's own goal (on-goal band shared with the rest of the app) */
  const g = ate && typeof dayGoal==="function" ? dayGoal(y) : 0;
  if(ate && g>0){
    const r = t.cal/g, band = typeof goalBand==="function" ? goalBand(y) : null;
    const on = typeof calOnGoal==="function" ? calOnGoal(y, t.cal) : r>=0.9 && r<=1.15;
    const amt = enK(t.cal)+" of "+enK(g)+" kcal";
    if(on) add({k:"cal", tone:"good", w:3, label:"Ate on goal: "+amt, txt:"Enough fuel for the day without overdoing it."});
    else if(r<0.8) add({k:"cal", tone:"bad", w:r<0.6 ? 5 : 4, label:"Under-ate: "+amt+" ("+Math.floor(r*100)+"%)",
      txt:"Running short on food leaves you flat the next day (low energy availability, Mountjoy et al. 2018)."+(r<0.5 ? " If some of it didn't get logged, this one may not apply." : ""),
      fix:"Eat to your goal today, with a real breakfast and lunch rather than catching up at night."});
    else if(band && t.cal>band.hi*1.1) add({k:"cal", tone:"meh", w:2, label:"A big day: "+amt+" ("+Math.round(r*100)+"%)",
      txt:"Well past your goal. Very large meals bring on sleepiness (Wells et al. 1997).", fix:"Back to your goal today, spread over your usual meals."});
    else add({k:"cal", tone:"meh", w:1, label:"Close to goal: "+amt, txt:"A little off your goal, not enough to explain much."});
  } else if(!ate) missing.push("food");

  /* macros against that day's own targets */
  const mg = ate && typeof dayMacGoals==="function" ? dayMacGoals(y) : null;
  const trained = !locked && typeof trainDay==="function" && !!trainDay(y).done;
  if(mg){
    if(mg.p>0){
      const r = t.p/mg.p;
      if(r>=0.9) add({k:"prot", tone:"good", w:2, label:"Hit protein: "+Math.round(t.p)+" of "+Math.round(mg.p)+" g", txt:"Protein repairs what training breaks down."});
      else if(r<0.7 && trained) add({k:"prot", tone:"bad", w:3, label:"Low protein on a training day: "+Math.round(t.p)+" of "+Math.round(mg.p)+" g",
        txt:"Muscles rebuild from the protein you eat after training, so they recover slower without it.", fix:"Get protein in at every meal today, about a palm-sized portion each."});
    }
    if(mg.c>0){
      const r = t.c/mg.c;
      if(r<0.5) add({k:"carb", tone:"bad", w:trained ? 4 : 3, label:"Low carbs: "+Math.round(t.c)+" of "+Math.round(mg.c)+" g",
        txt:"Carbs refill the glycogen your muscles and brain run on"+(trained ? ", and a training day burns through it" : "")+" (Burke et al. 2011). Well under your target can leave you flat.",
        fix:"Add carbs you like at breakfast and around training: rice, oats, bread, fruit."});
      else if(r>=0.85 && trained) add({k:"carb", tone:"good", w:1, label:"Fuelled training with carbs: "+Math.round(t.c)+" g", txt:"Enough to refill what the workout used."});
    }
  }

  /* water: bottles and drinks you logged */
  if(!locked && typeof dayTotals==="function"){
    const dt = dayTotals(y);
    if(dt.waterRatio!=null && dt.fluidOz>0){
      const pct = Math.round(dt.waterRatio*100), amt = (typeof waterFmt==="function" ? waterFmt(Math.round(dt.fluidOz)) : Math.round(dt.fluidOz)+" fl oz");
      if(dt.waterRatio>=0.9) add({k:"water", tone:"good", w:2, label:"Drank enough: "+amt+" ("+pct+"%)", txt:"Well hydrated."});
      else if(dt.waterRatio<0.7) add({k:"water", tone:"bad", w:3, label:"Low on water: "+amt+" ("+pct+"% of target)",
        txt:"Even mild dehydration (about 1.5% of body weight) brings fatigue and a lower mood (Ganio et al. 2011).", fix:"Front-load water this morning: a big glass now and one with each meal."});
    } else missing.push("water");
  }

  /* alcohol */
  const std = locked ? 0 : (typeof alcData==="function" ? alcData(yd).std : 0);
  if(std>0){
    const n = Math.round(std*10)/10;
    add({k:"alc", tone:"bad", w:Math.min(7, 3+std), label:n+" drink"+(n===1 ? "" : "s")+" yesterday",
      txt:"Next-day fatigue rises with every evening drink (Ebrahim et al. 2013): alcohol breaks up sleep in the second half of the night.",
      fix:"Water and a normal breakfast this morning. If you drink again, stop 3 h before bed and keep it to 1–2."});
  } else if(!locked && ate && enDrankLately(y)) add({k:"alc", tone:"good", w:2, label:"No alcohol", txt:"Sleep isn't broken up by it overnight."});

  /* caffeine too close to bed for its size */
  const caf = !locked && typeof cafDay==="function" ? cafDay(y) : null;
  if(caf && caf.late.length){
    const c = caf.late[caf.late.length-1];
    add({k:"caf", tone:"bad", w:3, label:enCap(c.n)+" at "+(typeof fmtHr==="function" ? fmtHr(c.t) : "night"),
      txt:"Too close to bed for its dose. Caffeine that late costs about 45 min of sleep (Gardiner et al. 2023), even when you fall asleep fine.",
      fix:"Have your last coffee by "+(typeof dkMsClock==="function" ? dkMsClock(cafDay(ds).coffeeBy) : "early afternoon")+" today."});
  } else if(caf && caf.mg>0 && caf.list.every(c=>c.t>0)) add({k:"caf", tone:"good", w:1, label:"Caffeine done early", txt:"Nothing late enough to cost sleep."});

  /* a big meal close to bed (2 h) */
  if(ate){
    const bedMs = typeof dkBedMs==="function" ? dkBedMs(y, bed) : 0;
    let late = 0;
    if(bedMs) MEALS.forEach(m=>{ if(m==="drinks" || m==="supplements") return; ((yd.meals||{})[m]||[]).forEach(e=>{ if(e && +e.t>0 && +e.t>=bedMs-2*3600e3) late += +e.cal||0; }); });
    const big = typeof bigMealKcal==="function" ? bigMealKcal()*0.72 : 650;
    if(late>=big) add({k:"late", tone:"bad", w:3, label:"A big meal close to bed: "+enK(late)+" kcal",
      txt:"Eaten within 2 h of bedtime. Large late meals are linked with worse sleep (Crispim et al. 2011).",
      fix:"Make dinner the earlier, bigger meal and keep anything after it light."});
  }

  /* training */
  if(trained){
    const ses = typeof woSessions==="function" ? woSessions(y) : [];
    const name = ((ses.find(s=>s.hl)||{}).hl||{}).n || (trainDay(y).split||"");
    const rec = typeof woRecovery==="function" ? woRecovery(ds) : null;
    const sore = rec && rec.mus ? rec.mus.filter(x=>!x.ok) : [];
    if(sore.length>=3) add({k:"train", tone:"meh", w:2, label:"Trained"+(name ? " ("+name+")" : "")+": muscles still recovering",
      txt:sore.length+" muscle groups are inside 48 h of a hard session, which can feel heavy.", fix:"Train something else today, or go lighter."});
    else add({k:"train", tone:"good", w:2, label:"Trained"+(name ? ": "+name : ""), txt:"Exercise lifts how energetic you feel (Loy et al. 2013)."});
  } else if(typeof woTrainDays==="function" && (S.training||woTrainDays(ds, 30).length)){
    const recent = woTrainDays(y, 4).length;
    if(!recent && woTrainDays(ds, 30).length) add({k:"train", tone:"meh", w:1, label:"No workout in 4 days",
      txt:"Regular exercise lifts energy, even a short session (Loy et al. 2013).", fix:"A 20–30 min session or a brisk walk today."});
  }

  /* yesterday's Fatigue and Bloat (Day scores) */
  if(ate && typeof tiredLevel==="function"){
    const f = tiredLevel(y);
    if(f.level>=4) add({k:"fatigue", tone:"bad", w:2, label:"Fatigue ran "+f.label.toLowerCase()+" ("+f.score+")",
      txt:f.why.length ? f.why.slice(0,2).map(enClause).join(". ")+"." : "From what you ate and drank.", fix:""});
    else if(f.level<=2) add({k:"fatigue", tone:"good", w:1, label:"Fatigue stayed "+f.label.toLowerCase()+" ("+f.score+")", txt:"Nothing you ate or drank dragged on you."});
  }
  if(ate && typeof bloatScore==="function"){
    const b = bloatScore(y);
    if(b.score!=null && b.score>50) add({k:"bloat", tone:"bad", w:2, label:"Bloat ran high ("+b.score+", "+b.label.toLowerCase()+")",
      txt:b.why.length ? b.why.slice(0,2).map(enClause).join(". ")+"." : "", fix:"Go easier on salt, fizzy drinks and very big meals today, and drink water."});
    else if(b.score!=null && b.score<=25) add({k:"bloat", tone:"good", w:1, label:"Bloat stayed low ("+b.score+")", txt:"Comfortable."});
  }

  /* resting heart rate and HRV from Apple Health, against your own normal */
  const hl = typeof woHealth==="function" ? woHealth() : null, hd = (hl && hl.days) || null;
  if(hd){
    const vals = (key, a, b) => { const o = []; for(let i=a;i<=b;i++){ const v = (hd[addDays(ds,-i)]||{})[key]; if(v>0) o.push(+v); } return o; };
    const mean = a => a.reduce((s,v)=>s+v,0)/a.length;
    const cur = +((hd[ds]||{}).rhr || (hd[y]||{}).rhr || 0), rb = vals("rhr", 2, 31);
    if(cur>0 && rb.length>=10){
      const diff = cur-mean(rb);
      if(diff>=5) add({k:"rhr", tone:"bad", w:4, label:"Resting heart rate up "+Math.round(diff)+" bpm",
        txt:Math.round(cur)+" bpm vs your normal "+Math.round(mean(rb))+". That often means poor recovery, stress or an illness coming on (Buchheit 2014).", fix:"Take it easier today: lighter training, more water, an early night."});
      else if(diff<=2) add({k:"rhr", tone:"good", w:1, label:"Resting heart rate normal ("+Math.round(cur)+" bpm)", txt:"Your body looks recovered."});
    }
    const hv = +((hd[ds]||{}).hrv || (hd[y]||{}).hrv || 0), hb = vals("hrv", 2, 31);
    if(hv>0 && hb.length>=10){
      const mb = mean(hb), sd = Math.sqrt(hb.reduce((s,v)=>s+(v-mb)*(v-mb),0)/(hb.length-1)) || 1;
      if(hv<mb-sd) add({k:"hrv", tone:"bad", w:3, label:"HRV below your normal ("+Math.round(hv)+" ms)",
        txt:"Your usual is about "+Math.round(mb)+" ms. A low HRV tends to follow short sleep, alcohol, hard training or stress (Buchheit 2014).", fix:"Keep today's training easy and protect tonight's sleep."});
    }
  }
  out.sort((a,b)=>b.w-a.w);
  return {y, list:out, missing};
}
/* "No alcohol" is only worth saying to someone who sometimes drinks */
function enDrankLately(y){
  if(typeof alcData!=="function") return false;
  for(let i=1;i<=14;i++){ const d = (S.days||{})[addDays(y,-i)]; if(d && alcData(d).std>0) return true; }
  return false;
}

/* ---------- your own pattern: better mornings vs the rest ----------
   Over the last 60 days, each check-in is paired with the day before it. Good and Great mornings are
   compared with Okay, Low and Sick ones, factor by factor, and the biggest difference (in units that
   matter: half an hour of sleep, 10% of a goal, a quarter of days) is the line. 3+ mornings on each
   side, or nothing. A link in your own data, never proof of a cause. */
const EN_PAT = [
  {k:"sleep", unit:0.5, better:1, get:(k, y)=>{ const s = typeof woSleep==="function" ? woSleep(k) : null; return s && s.h>0 ? s.h : null; }, fmt:v=>enHrs(v)+" of sleep"},
  {k:"cal", unit:0.1, better:0, get:(k, y)=>{ const c = totals(y).cal, g = c>0 && typeof dayGoal==="function" ? dayGoal(y) : 0; return g>0 ? c/g : null; }, fmt:v=>Math.round(v*100)+"% of your calorie goal"},
  {k:"prot", unit:0.1, better:1, get:(k, y)=>{ const t = totals(y), g = t.cal>0 && typeof dayMacGoals==="function" ? dayMacGoals(y).p : 0; return g>0 ? t.p/g : null; }, fmt:v=>Math.round(v*100)+"% of your protein target"},
  {k:"water", unit:0.15, better:1, get:(k, y)=>{ if(typeof dayTotals!=="function") return null; const d = dayTotals(y); return d.waterRatio!=null && d.fluidOz>0 ? d.waterRatio : null; }, fmt:v=>Math.round(v*100)+"% of your water target"},
  {k:"alc", unit:0.25, better:-1, get:(k, y)=>{ const d = (S.days||{})[y]; return d && totals(y).cal>0 && typeof alcData==="function" ? (alcData(d).std>0 ? 1 : 0) : null; }, fmt:v=>"a drink the night before on "+Math.round(v*100)+"% of them"},
  {k:"train", unit:0.25, better:1, get:(k, y)=>typeof trainDay==="function" && (S.days||{})[y] ? (trainDay(y).done ? 1 : 0) : null, fmt:v=>"a workout the day before on "+Math.round(v*100)+"% of them"}
];
function energyPattern(ds){
  const hi = {}, lo = {}, n = {hi:0, lo:0};
  for(let i=0;i<60;i++){
    const k = addDays(ds,-i), e = enLevel(k); if(!e) continue;
    const y = addDays(k,-1); if(typeof isLocked==="function" && isLocked(y)) continue;
    const side = e>=4 ? hi : lo; n[e>=4 ? "hi" : "lo"]++;
    EN_PAT.forEach(f=>{ const v = f.get(k, y); if(v!=null && isFinite(v)) (side[f.k] || (side[f.k] = [])).push(v); });
  }
  let best = null;
  EN_PAT.forEach(f=>{
    const a = hi[f.k]||[], b = lo[f.k]||[]; if(a.length<3 || b.length<3) return;
    const ma = a.reduce((s,v)=>s+v,0)/a.length, mb = b.reduce((s,v)=>s+v,0)/b.length, gap = Math.abs(ma-mb)/f.unit;
    if(gap<1) return;
    /* calories: no "better" direction, but report it only when better mornings were closer to goal */
    if(f.better===0 && Math.abs(ma-1)>=Math.abs(mb-1)) return;
    if(f.better && Math.sign(ma-mb)!==f.better) return;
    if(!best || gap>best.gap) best = {f, ma, mb, na:a.length, nb:b.length, gap};
  });
  return best ? {txt:"Before your Good and Great mornings: "+best.f.fmt(best.ma)+", vs "+best.f.fmt(best.mb)+" before the rest ("+best.na+" and "+best.nb+" mornings). A link in your own data, not proof.", n} : {txt:"", n};
}

function energyWhyHtml(ds, lv){
  const isT = ds===todayStr();
  if(!lv) return isT ? '<div class="ein ein-wait">Pick how you feel and Fuel will look at what you did yesterday: sleep, food, water, drinks, training, fatigue and bloat.</div>' : "";
  const F = energyFactors(ds), good = F.list.filter(x=>x.tone==="good"), bad = F.list.filter(x=>x.tone!=="good");
  const yName = isT ? "yesterday" : enWd(F.y);
  const row = x => '<div class="ein-r '+x.tone+'"><i aria-hidden="true"></i><span><b>'+enEsc(x.label)+'</b>'+(x.txt ? '<em>'+enEsc(x.txt)+'</em>' : "")+'</span></div>';
  const great = lv>=4;
  let h = "", lead = "";
  if(!F.list.length){
    lead = "Nothing from "+yName+" to go on yet.";
  } else if(great){
    lead = good.length ? (lv===5 ? "Great start. " : "Good start. ")+"Here’s what "+yName+" got right, worth repeating:" : "You feel good, though "+yName+"’s log doesn’t show why.";
    h += good.slice(0,5).map(row).join("");
    const watch = bad.filter(x=>x.tone==="bad")[0];
    if(watch) h += '<div class="ein-s">Worth watching</div>'+row(watch);
  } else {
    const real = bad.filter(x=>x.tone==="bad"), soft = bad.filter(x=>x.tone==="meh");
    lead = lv===1 ? "Sorry you’re sick. From "+yName+", what may have worn you down:"
      : (real.length || soft.length) ? (lv===2 ? "What likely dragged you down:" : "What may be holding you back:")
      : "Nothing in "+yName+"’s log explains it.";
    h += real.concat(soft).slice(0,4).map(row).join("");
    if(!real.length && !soft.length) h += '<div class="ein-r meh"><i aria-hidden="true"></i><span><b>Things Fuel can’t see</b><em>How deeply you slept (not just how long), stress, or a bug coming on.</em></span></div>';
    const fixes = real.concat(soft).map(x=>x.fix).filter(Boolean).slice(0,3);
    if(lv===1) fixes.unshift("Fluids first, then easy food as you can manage, and rest. Your goal is maintenance today.");
    if(fixes.length) h += '<div class="ein-s">Today</div><ul class="ein-do">'+fixes.map(f=>'<li>'+enEsc(f)+'</li>').join("")+'</ul>';
    if(good.length) h += '<div class="ein-s">What went right</div><div class="ein-ok">'+good.slice(0,3).map(x=>enEsc(x.label)).join(" · ")+'</div>';
  }
  const mName = {sleep:(isT ? "last night’s" : "that night’s")+" sleep", food:yName+"’s food", water:yName+"’s water"};
  const miss = F.missing.length ? '<div class="ein-miss">Not logged: '+F.missing.map(k=>mName[k]).join(", ")+'. Log '+(F.missing.length>1 ? "them" : "it")+' and this gets sharper.</div>' : "";
  const pat = energyPattern(ds);
  const patH = pat.txt ? '<div class="ein-pat"><b>Your pattern</b> '+enEsc(pat.txt)+'</div>'
    : (pat.n.hi+pat.n.lo>=3 ? '<div class="ein-miss">After a few more check-ins on good and bad mornings, this shows what your better mornings have in common.</div>' : "");
  const src = typeof uiSrc==="function" ? uiSrc("Reads "+yName+" against that day’s own goals: sleep (Apple Health, or the hours you enter), calories, protein and carbs, water, alcohol, caffeine timing, food within 2 h of bed, training, the Fatigue and Bloat scores, and resting heart rate and HRV against your last 30 days. Only what you logged counts. Sources: AASM/SRS 2015 (7 h+ of sleep); Prather et al. 2015 (under 6 h and colds); Ebrahim et al. 2013 (alcohol and sleep); Gardiner et al. 2023 (caffeine before bed); Ganio et al. 2011 (mild dehydration); Mountjoy et al. 2018 (low energy availability); Burke et al. 2011 (carbs for training); Crispim et al. 2011 (late meals); Wells et al. 1997 (big meals); Loy et al. 2013 (exercise and energy); Buchheit 2014 (heart rate and HRV).", "How it’s worked out") : "";
  return '<div class="ein lv'+lv+'"><div class="ein-h">'+enEsc(lead)+'</div>'+h+miss+patH+src+'</div>';
}

/* called at the end of paintEnergy (core.js) */
function paintEnergyMore(ds, lv){
  const w = $("energyWeek"), y = $("energyWhy");
  if(w) w.innerHTML = energyWeekHtml(ds);
  if(y) y.innerHTML = energyWhyHtml(ds, lv);
}
/* after a pick, the drop-down stays open when there's something to read about yesterday; otherwise it
   closes as before */
function energyKeepOpen(lv){
  if(!lv) return false;
  const ds = viewDate(), F = energyFactors(ds);
  return F.list.length>0;
}
