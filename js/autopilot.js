/* ============ AUTOPILOT 2026.09.30-b — everything automatic from progressive data ============
   The reshape: Fuel no longer waits to be managed. Once a day, on boot, the engine reads
   Jay's own logged progress — intake trend, weight trend, adherence — and moves every number
   itself: maintenance (learned, same ±150/wk cap and ±400 sanity band as Calorie Check),
   surplus via the goal-mode percent, and macros from the current targets. Every change lands
   in the one-line feed with its reason. The only thing that ever asks permission is a big
   move (stall → raise the goal), which arrives as an approve/dismiss card. Nothing is ever
   deleted or reset — worst case a target stays where it was. */
var AUTO_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 3v4h-4"/></svg>';
function autoState(){
  if(!S.auto) S.auto = {};
  var a = S.auto;
  if(!Array.isArray(a.feed)) a.feed = [];
  if(!Array.isArray(a.props)) a.props = [];
  return a;
}
function autoLog(text){
  var a = autoState();
  a.feed.unshift({d: todayStr(), t: text});
  if(a.feed.length > 40) a.feed.length = 40;
}
function autoCheckStall(){
  /* flat trend + strong adherence = the goal is the ceiling (bulk), or the floor (cut, 2026.12.04-c) */
  var a = autoState(), g = S.goals;
  var es = typeof effSurplus === "function" ? effSurplus() : (+g.surplus || 0);
  if(!(es > 0) && !(es < 0)) return; /* maintaining: nothing to propose */
  /* 2026.12.03: when your data already adjusts the goal, a stall moves maintenance by itself;
     a proposal on top would count the same gap twice */
  if(g.calib !== false && g.calibInfo && g.calibInfo.state === "ok") return;
  var st = trendState();
  if(st.conf !== "solid" || st.rateWk == null) return;
  var comp = completeDayCals();
  if(comp.cals.length < 7) return;
  var recent = comp.cals.slice(-7);
  var avg = recent.reduce(function(x,y){ return x+y; }, 0) / recent.length;
  var goal = goalTotal();
  var kind = null, to = 0, txt = "";
  if(es < 0){
    /* the cut: you're eating to the goal (within 10% over) and the scale won't move → lower it by
       150, never under the calorie floor; losing faster than 1% of your weight a week → raise it by 100 */
    if(!(goal > 0) || avg > goal * 1.1) return;
    var cur = typeof curBodyWeight === "function" ? curBodyWeight() : 0;
    var floorS = Math.min(0, Math.round(calFloor() - g.maintenance));
    if(st.rateWk > -0.15 && es - 150 >= floorS){
      kind = "cutstall"; to = es - 150;
      txt = "Weight's been flat for 2+ weeks and you're eating " + Math.round(avg).toLocaleString() +
        " against your " + Math.round(goal).toLocaleString() + " kcal goal — the deficit isn't there. Lower the goal to " +
        Math.round(goal - 150).toLocaleString() + " kcal?";
    } else if(cur > 0 && st.rateWk < -Math.max(0.5, cur * 0.01) && avg >= goal * 0.9){
      kind = "cutfast"; to = Math.min(0, es + 100);
      txt = "Losing " + fmtRate(st.rateWk).replace("−", "") + " " + wUnit() + "/wk — over 1% of your weight a week, where a cut starts costing muscle. Raise the goal to " +
        Math.round(goal + 100).toLocaleString() + " kcal?";
    }
  } else {
  if(!(goal > 0) || avg < goal * 0.9) return;
  if(Math.abs(st.rateWk) < 0.15){
    kind = "stall"; to = g.surplus + 150;
    txt = "Weight's been flat for 2+ weeks and you're hitting " + Math.round(avg).toLocaleString() +
      " of your " + Math.round(goal).toLocaleString() +
      " kcal goal — that's a stall, not a willpower problem. Raise the goal to " +
      Math.round(goal + 150).toLocaleString() + " kcal?";
  } else if(st.rateWk > 1.0){
    kind = "fast"; to = Math.max(0, g.surplus - 100);
    txt = "Gaining " + fmtRate(st.rateWk) + " " + wUnit() + "/wk — faster than a lean bulk needs. Trim the goal to " +
      Math.round(goal - 100).toLocaleString() + " kcal to keep it mostly muscle?";
  }
  }
  if(!kind) return;
  var quiet = addDays(todayStr(), -14);
  if(a.props.some(function(p){ return p.kind === kind && p.d >= quiet; })) return; /* acted or dismissed in the last 14d: stay quiet */
  /* 2026.12.08-b: the new card replaces any goal card still unanswered. Both showed ("Raise the goal to
     2,642 kcal?" over "…2,742 kcal?"), and applying the older one after the newer lowered the goal. */
  a.props.forEach(function(p){ if(!p.done){ p.done = 1; p.stale = 1; } });
  a.props.unshift({id: uid(), d: todayStr(), kind: kind, from: es, to: to, text: txt, done: 0});
  if(a.props.length > 12) a.props.length = 12;
}
function autoApplyProp(id){
  var a = autoState(), g = S.goals;
  var p = null;
  for(var i = 0; i < a.props.length; i++) if(a.props[i].id === id) p = a.props[i];
  if(!p || p.done) return;
  p.done = 1;
  if(p.kind === "stall" || p.kind === "fast" || p.kind === "cutstall" || p.kind === "cutfast"){
    var cutK = p.kind === "cutstall" || p.kind === "cutfast";
    g.surplus = p.to; g.mode = cutK ? "cut" : "custom"; g.surplusMode = "custom"; /* 2026.10.21-e (audit): without this, the next commitGoals() re-derived the surplus from the mode and the applied proposal silently reverted */
    autoDeriveMacros();
    autoLog("Goal → " + Math.round(goalTotal()).toLocaleString() + " kcal (" + ({stall:"+150", fast:"−100", cutstall:"−150", cutfast:"+100"})[p.kind] + " — your call).");
  }
  save(); renderAll();
  showToast("Goal updated");
}
function autoDismissProp(id){
  var a = autoState();
  for(var i = 0; i < a.props.length; i++) if(a.props[i].id === id) a.props[i].done = 1;
  save(); paintAutoZone();
}

/* Consistency heatmap painter (2026.10.14-i). One yardstick — today's goal —
   applied to every day, so the colors can never disagree with the targets. */
function paintHeatmap(){
  var grid = document.getElementById("hmGrid"); if(!grid) return;
  var today = todayStr();
  var end = new Date(today + "T12:00:00");
  end.setDate(end.getDate() + (6 - (end.getDay() + 6) % 7)); /* Sunday of this week */
  var start = new Date(end); start.setDate(start.getDate() - 97); /* Monday, 14 weeks back */
  var html = "", logged = 0, inZone = 0;
  for(var i = 0; i < 98; i++){
    var d = new Date(start); d.setDate(d.getDate() + i);
    var ds = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    if(ds > today){ html += '<span class="hmcell fut"></span>'; continue; }
    if(isLocked(ds)){ html += '<button class="hmcell locked" data-hm="' + ds + '" aria-label="' + ds + ' (locked)"></button>'; continue; }
    var cal = dayTotals(ds).cal, goal = dayGoal(ds), pct = goal > 0 ? cal / goal : 0, op = "";
    if(cal > 0 && dayDone(ds)){ logged++; if(calOnGoal(ds, cal)) inZone++; } /* 2026.12.06-j: the one shared on-goal rule */ /* today joins "in zone" once it's over (2026.12.01-g) */
    if(cal > 0){
      op = ' style="background:var(--acc-ink);opacity:' + (pct < 0.5 ? ".3" : pct < 0.85 ? ".55" : pct <= 1.15 ? ".85" : "1") + '"'; }
    html += '<button class="hmcell" data-hm="' + ds + '" aria-label="' + ds + '"' + op + '></button>';
  }
  grid.innerHTML = html;
  var sum = document.getElementById("hmSum");
  if(sum) sum.textContent = logged ? Math.round(inZone / logged * 100) + "% on goal" : "";
  grid.querySelectorAll("[data-hm]").forEach(function(b){ b.onclick = function(){
    var now = new Date(todayStr() + "T12:00:00");
    dayOffset = Math.round((new Date(b.getAttribute("data-hm") + "T12:00:00") - now) / 864e5);
    renderDiary(); showView("diary");
  }; });
}

/* Autopilot card (2026.12.04): everything about the calorie goal in one section, laid out like
   the app's sheets. Squares lead with the two numbers that matter (the maintenance the goal
   uses now, and the daily goal on top of it), a suggestion that needs your OK sits under them,
   then Target check (in index.html), the maintenance trend line, and the change history folded
   under "Changes". The squares always show the live number, so a feed entry written earlier
   in the day is never presented as current (2026.12.03). */
function paintAutoZone(){
  var z = document.getElementById("autoZoneP");
  if(!z) return;
  var a = autoState(), g = S.goals || {};
  var fmtD = function(ds){ var p = String(ds || "").split("-"); if(p.length !== 3) return ds || ""; var mo = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"]; return (mo[parseInt(p[1], 10) - 1] || "") + " " + parseInt(p[2], 10); };
  /* 2026.12.08-b: maintenance lines only. "Goal → 2,742 kcal (+150 — your call)." matched too and was
     listed as maintenance, with a made-up change against the line before it. */
  var maintVal = function(t){ var m = /^Maintenance\b[^→]*→\s*([\d,]+)\s*kcal/.exec(t); return m ? parseInt(m[1].replace(/,/g, ""), 10) : null; };
  /* 1. squares */
  var sq = document.getElementById("autoSqs");
  if(sq){
    var liveM = g.maintenance > 0 ? Math.round(g.maintenance) : 0;
    var goal = typeof goalTotal === "function" ? Math.round(goalTotal()) : 0, sur = Math.round(+g.surplus || 0);
    var src = g.derived && g.derived.src === "formula+data" ? "your stats + your last 3 weeks" : "from your stats";
    sq.className = "wosqs nosign";
    sq.innerHTML = [
      uiSq("Maintenance", liveM ? liveM.toLocaleString() + "<small> kcal</small>" : "—", null, liveM ? src : "add your stats in About you", {none: !liveM}),
      uiSq("Daily goal", goal > 0 ? goal.toLocaleString() + "<small> kcal</small>" : "—", null,
        !(goal > 0) ? "set once maintenance is known" : sur > 0 ? sur.toLocaleString() + " kcal surplus" : sur < 0 ? Math.abs(sur).toLocaleString() + " kcal deficit" : "eat at maintenance", {none: !(goal > 0)})
    ].join("");
  }
  /* 2. a suggestion that needs your OK */
  var pz = document.getElementById("autoProps"), ph = "";
  a.props.forEach(function(p){
    if(p.done) return;
    ph += '<div class="ap-prop"><div class="ap-prop-h">Suggestion</div>' +
      '<div class="ap-prop-t">' + esc(p.text) + '</div>' +
      '<div class="ap-prop-b"><button class="bigbtn" data-ap-apply="' + p.id + '">Apply</button>' +
      '<button class="bigbtn ap-ghost" data-ap-dismiss="' + p.id + '">Not now</button></div></div>';
  });
  if(pz){
    pz.innerHTML = ph;
    pz.querySelectorAll("[data-ap-apply]").forEach(function(b){ b.onclick = function(){ autoApplyProp(b.getAttribute("data-ap-apply")); }; });
    pz.querySelectorAll("[data-ap-dismiss]").forEach(function(b){ b.onclick = function(){ autoDismissProp(b.getAttribute("data-ap-dismiss")); }; });
  }
  var html = "";
  /* 3. Maintenance sparkline (2026.10.18-c): the learned number over its stored history */
  var hist = g.adaptiveHist || [];
  if(hist.length >= 2){
    /* 2026.12.10-d: drawn like the Health charts (scale on the left, gridlines, dots on the line, dates
       under it); it was a bare line with its first and last numbers in the corners */
    var hw = 320, hh = 118, L = 40, R = 8, T = 8, B = 20, pw = hw - L - R, ph = hh - T - B;
    var vs = hist.map(function(h){ return h.v; });
    var mn2 = Math.min.apply(null, vs), mx2 = Math.max.apply(null, vs);
    if(mx2 - mn2 < 60){ var mid2 = (mx2 + mn2) / 2; mn2 = mid2 - 30; mx2 = mid2 + 30; }
    var tk = hlTicks(mn2 - (mx2 - mn2) * 0.1, mx2 + (mx2 - mn2) * 0.1, false), y0 = tk[0], y1 = tk[tk.length - 1];
    var tOf = function(h){ return new Date(String(h.d).slice(0, 10) + "T12:00:00").getTime(); };
    var t0 = tOf(hist[0]), t1 = tOf(hist[hist.length - 1]);
    var px = function(i){ return (L + (t1 > t0 ? (tOf(hist[i]) - t0) / (t1 - t0) : i / (hist.length - 1)) * pw).toFixed(1); };
    var py = function(v){ return (T + ph - (v - y0) / (y1 - y0) * ph).toFixed(1); };
    var line = hist.map(function(h, i){ return (i ? "L" : "M") + px(i) + "," + py(h.v); }).join("");
    var lastH = hist[hist.length - 1];
    var svg = '<svg class="hl-chart ap-chart" viewBox="0 0 ' + hw + ' ' + hh + '" role="img" aria-label="Learned maintenance, ' + Math.round(hist[0].v).toLocaleString() + ' to ' + Math.round(lastH.v).toLocaleString() + ' kcal">';
    tk.forEach(function(v){ var y = py(v); svg += '<line class="hl-grid" x1="' + L + '" x2="' + (hw - R) + '" y1="' + y + '" y2="' + y + '"/><text class="hl-ax" x="' + (L - 5) + '" y="' + (+y + 3.5) + '" text-anchor="end">' + Math.round(v).toLocaleString() + '</text>'; });
    svg += '<path class="hl-line" d="' + line + '"/>';
    hist.forEach(function(h, i){ svg += '<circle class="hl-dot" cx="' + px(i) + '" cy="' + py(h.v) + '" r="' + (hist.length > 30 ? 2.5 : 3.5) + '"/>'; });
    svg += '<text class="hl-ax" x="' + L + '" y="' + (hh - 5) + '">' + fmtD(hist[0].d) + '</text><text class="hl-ax" x="' + (hw - R) + '" y="' + (hh - 5) + '" text-anchor="end">' + fmtD(lastH.d) + '</text></svg>';
    html += '<div class="ap-trend">' +
      '<div class="ap-trend-h"><span>Maintenance trend</span><em>' + Math.round(hist[0].v).toLocaleString() + ' → ' + Math.round(lastH.v).toLocaleString() + ' kcal</em></div>' + svg + '</div>';
  }
  /* 4. what changed, newest first: one slim row per entry (value, change, date), folded */
  var feed = a.feed.slice(0, 8);
  if(feed.length){
    var rows = feed.map(function(f, ix){
      var v = maintVal(f.t);
      if(v != null){
        var older = null;
        for(var k = ix + 1; k < a.feed.length; k++){ var ov = maintVal(a.feed[k].t); if(ov != null){ older = ov; break; } }
        var dHtml = older != null && v !== older ? '<span class="ap-d">' + (v > older ? "+" : "−") + Math.abs(v - older).toLocaleString() + '</span>' : ""; /* a new estimate is neither good nor bad: grey */
        return '<div class="ap-row"><b>' + v.toLocaleString() + '</b><span class="ap-u">kcal maintenance</span>' + dHtml + '<span class="ap-date">' + fmtD(f.d) + '</span></div>';
      }
      return '<div class="ap-row ap-txt"><span>' + esc(f.t) + '</span><span class="ap-date">' + fmtD(f.d) + '</span></div>';
    }).join("");
    html += uiFold("Changes", feed.length + (feed.length === 1 ? " entry" : " entries"), rows, false);
  }
  z.innerHTML = html;
  var lr = document.getElementById("autoLastRun");
  if(lr) lr.textContent = a.lastRun ? "Updated " + fmtD(a.lastRun) : ""; /* 2026.12.02-l: "Dec 2", not 2026-12-02 */
}

function autoPilot(){
  var a = autoState(), g = S.goals, today = todayStr(), changed = false;
  if(a.lastRun !== today){
    a.lastRun = today;
    /* 1. FORMULA LAW (2026.10.21-b): once a day the goal re-derives from the
       CURRENT profile (formula, through the single derivation). It moves when
       a profile input moved, or (2026.12.03, Adjust from my data on) when the
       last 3 weeks of your own log and weigh-ins say so and add up. A changed
       number lands in the feed with its reason. */
    var prevMaint = g.maintenance || 0;
    commitGoals("formula");
    if(g.maintenance > 0 && prevMaint > 0 && g.maintenance !== prevMaint){
      changed = true;
      /* 2026.12.03: says what moved it: your stats, or your stats plus your last 3 weeks */
      var ci = g.calibInfo || {}, fm = g.formula ? g.formula.maintenance : g.maintenance;
      autoLog("Maintenance \u2192 " + g.maintenance.toLocaleString() + " kcal — " + (g.derived && g.derived.src === "formula+data"
        ? "your stats (" + fm.toLocaleString() + ") " + (ci.adj >= 0 ? "+ " : "\u2212 ") + Math.abs(ci.adj).toLocaleString() + " from your last 3 weeks of logs and weigh-ins."
        : "recalculated from your current stats."));
    }
    /* 2. stall / too-fast proposals — the one approve step */
    autoCheckStall();
    save();
    if(changed) renderAll();
  }
  paintAutoZone();
}

/* ============ QUIT TRACKER (2026.10.09-f) ============
   Research-grounded phase timelines (cessation research, report 2026-10-09).
   Start dates live under their own keys (fuel.quit.<nicotine|alcohol>.v1) —
   fuel.v1 is never touched here. */
var QT_NIC = [
 {id:"onset",name:"Onset",range:"First 24 hours",color:"#e8484d",d1:0,
  happening:"Blood nicotine halves within ~2 hours. Heart rate and blood pressure begin settling toward baseline, and the brain\u2019s nicotine receptors go quiet as withdrawal begins. A 2025 study found modern disposables deliver nicotine essentially like cigarettes \u2014 same dependence, not weaker.",
  expect:["First urges within 1\u20132 hours, building through the day \u2014 each lasts only minutes","Grazing all day with no break points makes the first 24\u201348h feel like a harder cliff","Restlessness","Appetite starts rising","Edgy, low mood, hard to focus, mild anxiety"],
  tips:["Pre-plan distractions for the 2-hour craving waves","Stay hydrated","Avoid pairing routines (coffee, alcohol) that cue use"],
  danger:null},
 {id:"peak",name:"The Peak",range:"Days 2\u20133",color:"#ed7d27",d1:2,
  happening:"Nicotine fully clears by ~72 hours. Receptors are at their sharpest point of recalibration and dopamine production hits a low point.",
  expect:["Strongest, most frequent cravings \u2014 each still lasts minutes","Same withdrawal syndrome as cigarettes \u2014 same symptoms, same day 2\u20133 peak","Headaches as nicotine leaves the system","Poor sleep / insomnia","Fatigue and possible quitters\u2019 cough","Peak irritability, anxiety, restlessness, trouble concentrating","Constipation can begin"],
  tips:["Expect one genuinely hard day \u2014 treat everything after as downhill","Eat 5 small meals a day to separate hunger from cravings","Lots of water; limit caffeine near bedtime","Short walks; a long evening walk helps insomnia","Breathe through cravings; nap or go to bed early"],
  danger:"Day 3 is widely reported as the single hardest day."},
 {id:"winddown",name:"Wind-down",range:"Days 4\u20137",color:"#f2b200",d1:6,
  happening:"Taste and smell nerve endings begin regenerating \u2014 breathing gets easier. Receptor density starts declining and sleep architecture normalizes.",
  expect:["Cravings still frequent but shorter and arriving less often","Headaches mostly resolving","Sleep starting to settle; fatigue common","Anxiety and restlessness persist but the constant background discomfort eases"],
  tips:["Keep routines; light exercise; consistent bedtime","Keep a ritual replacement (mints, water, walks) \u2014 losing the hand-to-mouth habit itself worsens withdrawal (VCU research)","Give yourself concentration breaks \u2014 brain fog is temporary","Celebrate the 1-week mark: reaching it predicts long-term success"],
  danger:"Overconfidence trap (~days 7\u20138): feeling \u201ccured\u201d and rationalizing \u201cjust one.\u201d Most relapses happen after physical withdrawal passes, not during it."},
 {id:"easing",name:"Easing",range:"Weeks 2\u20134",color:"#8ab43c",d1:29,
  happening:"Circulation (gums/teeth) matches a nonsmoker by 2 weeks and lung function is improving. Dopamine production climbs back; natural reward function stabilizes.",
  expect:["Cravings much less frequent \u2014 mostly cue-triggered, 2\u201310 minutes each","Most physical symptoms gone; insomnia eased","Appetite still elevated","Withdrawal irritability/anxiety largely gone by ~2 weeks \u2014 but thought-triggered cravings can feel like square one"],
  tips:["Map your top-3 triggers and pre-decide replacements (walk, water, 2-minute game)","Use H.A.L.T.: hungry, angry, lonely, tired","Keep a written reasons-to-quit list and revisit it","Redirect romanticized thoughts; lean on support"],
  danger:"Week 3 (\u201cicky three #2\u201d): motivation wears off and cravings return through thought triggers. Stress and social situations are classic cues."},
 {id:"consol",name:"Consolidation",range:"Days 30\u201390",color:"#22b573",d1:90,
  happening:"Receptors keep normalizing. PET research shows dopamine-production deficits return to normal after ~3 months \u2014 matching never-smokers. Lung function measurably improved; heart-attack risk dropping.",
  expect:["Cravings rare and brief, tied to old cues \u2014 each one survived weakens the habit loop","Appetite settling","Cough and shortness of breath decreasing","Mood generally stable; occasional \u201cblahs\u201d"],
  tips:["Use the five Ds: delay, distract, drink water, deep breathing, discuss","Plan ahead for surprise cravings at month 3 rather than being ambushed","Positive self-talk: feelings are temporary","Celebrate milestones"],
  danger:"Month 3 (\u201cicky three #3\u201d): the \u201cblahs\u201d \u2014 \u201cis that all there is?\u201d \u2014 plus \u201ccelebration\u201d or \u201cone to prove it\u201d thoughts."}
];
var QT_NIC_MILES = [
 {d:3,label:"Nicotine fully cleared (~72h)"},
 {d:7,label:"1 week \u2014 cravings shorter; predicts long-term success"},
 {d:14,label:"2 weeks \u2014 circulation like a nonsmoker"},
 {d:30,label:"1 month \u2014 entering consolidation"},
 {d:90,label:"3 months \u2014 dopamine back to normal (Rademacher 2016)"}
];
var QT_ALC = [
 {id:"reset",name:"Reset",range:"Days 1\u20137",color:"#8ab43c",d1:6,
  happening:"The liver starts reducing inflammation within 24 hours and clears the toxin backlog. The body rehydrates as alcohol\u2019s diuretic effect ends.",
  expect:["Sleep briefly unsettled, then improving \u2014 better mornings by week\u2019s end","Mild grumpiness for a day or two (habit interruption, not withdrawal)","Digestion improving within days","Reduced facial puffiness may begin"],
  tips:["Hydrate deliberately","Keep sleep routines","Plan social situations: alternate drinks, mocktails","The first-days\u2019 irritability is temporary"],
  danger:null},
 {id:"repair",name:"Visible repair",range:"Days 8\u201330",color:"#22b573",d1:29,
  happening:"REM sleep normalizes. Liver enzymes (ALT/AST) typically normalize around 2 weeks; liver fat drops up to ~20% by 1 month. In a controlled study of regular drinkers (Mehta et al. 2018, BMJ Open), one month off meant weight \u22121.5%, insulin resistance \u221225.9%, systolic BP \u22126.6%.",
  expect:["Sleep quality improves dramatically","Skin: less puffiness, more even tone, redness fading","Weight loss often begins as empty alcohol calories disappear","Sharper thinking (~18 days); mood evens out","Sugar cravings in weeks 2\u20133, then fade","Gut symptoms resolve within 4 weeks"],
  tips:["Have low-calorie snacks ready for the sugar cravings","Exercise to support mood and weight","Track weight and sleep to make the gains visible","Plan for weekend and social triggers"],
  danger:"Social occasions, weekends, celebrations (\u201cI\u2019ve earned one\u201d) and habit cues like after-work drinks are the classic trip points."},
 {id:"healing",name:"Deep healing",range:"Days 31\u201390",color:"#0e7a4a",d1:90,
  happening:"Sleep becomes deeper and more consistent. Dopamine systems blunted by regular drinking recover. Fatty liver keeps reversing, cardiovascular risk trends down, and immune response strengthens.",
  expect:["Steadier daytime energy, fewer afternoon slumps","Anxiety and low mood tied to drinking ease","Continued gradual weight loss; leaner appearance","Stronger hair and nails with better nutrient absorption","Any urges are social/habit cues \u2014 easier to ride out than week 1"],
  tips:["Rebuild social rituals that don\u2019t center on alcohol","Keep tracking to lock in the habit","Benefits compound \u2014 long-term research finds former drinkers\u2019 health comparable to lifetime abstainers"],
  danger:null}
];
var QT_ALC_MILES = [
 {d:7,label:"1 week \u2014 first genuinely good sleep"},
 {d:14,label:"2 weeks \u2014 liver enzymes normalizing"},
 {d:30,label:"1 month \u2014 BP down, insulin sensitivity up (Mehta 2018)"},
 {d:90,label:"3 months \u2014 sustained energy, liver substantially repaired"}
];
var QT_DEF = {
 nicotine:{title:"Nicotine-free",phases:QT_NIC,miles:QT_NIC_MILES,seedTime:"T14:00:00",info:"quitnic"},
 alcohol:{title:"Alcohol-free",phases:QT_ALC,miles:QT_ALC_MILES,seedTime:"T00:00:00",info:"quitalc"}
};
function qtKey(key){ return "fuel.quit."+key+".v1"; }
function qtGet(key){
  try{ var v = JSON.parse(localStorage.getItem(qtKey(key))); if(v && typeof v==="object") return v; }catch(e){}
  return null;
}
function qtSet(key, obj){ try{ localStorage.setItem(qtKey(key), JSON.stringify(obj)); }catch(e){} }
/* Seed once: a tracker adopts the diary streak's last-use date when it has one;
   otherwise it starts empty until the user taps Start. Additive only. */
function qtSeed(){
  ["nicotine","alcohol"].forEach(function(key){
    var cur = qtGet(key);
    var lu = null;
    try{ lu = S.streaks && S.streaks[key] && S.streaks[key].lastUse; }catch(e){}
    if(key==="nicotine"){
      if(cur) return;
      if(lu) qtSet(key, {start:lu + QT_DEF[key].seedTime}); else if(!cur) qtSet(key, {start:null});
    }else{
      /* 2026.10.11-e: alcohol adopts the diary streak when the Timeline has no
         start yet — fixes "input data" showing while a streak is going */
      if(cur && cur.start) return;
      if(lu) qtSet(key, {start:lu + QT_DEF[key].seedTime});
      else if(!cur) qtSet(key, {start:null});
    }
  });
}
function qtHours(key, nowMs){
  var s = qtGet(key); if(!s || !s.start) return null;
  var t = new Date(s.start).getTime(); if(isNaN(t)) return null;
  return Math.max(0, wallMs(t, nowMs)/36e5); /* wall-clock hours (2026.12.10-c) */
}
function qtDayNum(h){ return Math.floor(h/24)+1; } /* "Day 2": the day you're on, as the phase ranges count them */
function qtDaysFree(h){ return Math.floor(h/24); } /* whole days done: the number Profile shows (2026.12.04-k) */
function qtPhaseIdx(phases, h){
  var d = Math.floor(h/24);
  for(var i=0;i<phases.length;i++){ if(d<=phases[i].d1) return i; }
  return phases.length; /* past day 90: complete */
}
var qtSelIdx = {nicotine:-1, alcohol:-1};
function qtEsc(s){ return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;"); }
function qtRenderTracker(key){
  var def = QT_DEF[key];
  var el = document.getElementById(key==="nicotine"?"qtNic":"qtAlc");
  if(!el) return;
  qtSeed();
  var st = qtGet(key), startISO = st && st.start;
  var h = startISO ? qtHours(key) : null;
  var html = '<div class="card qt-tracker">';
  html += '<div class="qt-head"><span class="qt-title">'+def.title+'</span>'
    + '<button class="ginfo sm" data-qtinfo="'+def.info+'" aria-label="About '+def.title+' phases">i</button>'
    /* 2026.12.04-k: the big number is whole days free, the same count as Profile; "Day N" stays in the
       phase line below, where the phase ranges ("Days 2–3") count that way */
    + (h==null ? '' : '<span class="qt-day"><span class="qt-daynum">'+qtDaysFree(h)+'</span><br><span class="qt-daylbl">'+(qtDaysFree(h)===1 ? "DAY FREE" : "DAYS FREE")+'</span></span>')
    + '</div>';
  if(h==null){
    var n0 = new Date();
    var dv = n0.getFullYear()+"-"+String(n0.getMonth()+1).padStart(2,"0")+"-"+String(n0.getDate()).padStart(2,"0");
    html += '<div class="qt-sub">Not started yet \u2014 set your last day and tap start.</div>'
      + '<div class="qt-editrow"><input type="date" id="qt-'+key+'-date" value="'+dv+'" max="'+dv+'" aria-label="Last day">'
      + '<button class="qt-start" id="qt-'+key+'-start" style="width:auto;flex:1">Start counter</button></div>'
      /* 2026.12.02-p: the nicotine card showed the alcohol note too */
      + '<div class="qt-note">'+(key==="nicotine"
        ? "The timeline follows withdrawal, cravings, your lungs and circulation, day by day."
        : "For a social drinker there is no withdrawal here. The timeline follows sleep, hydration, liver, mood, weight and skin.")+'</div>';
  } else {
    var pi = qtPhaseIdx(def.phases, h);
    var done = pi>=def.phases.length;
    var shown = qtSelIdx[key]>=0 ? qtSelIdx[key] : Math.min(pi, def.phases.length-1);
    var cur = def.phases[Math.min(pi, def.phases.length-1)];
    var dNow = Math.floor(h/24);
    html += '<div class="qt-sub">'+(done
      ? "90+ days \u2014 past the timeline. This is just life now."
      : ("Day "+Math.min(qtDayNum(h),90)+" \u00b7 "+cur.name+" ("+cur.range+")"))+'</div>'; /* 2026.10.09-h: was "Day 91 · …(Days 30–90)" on the last phase day */
    var segs="", lbls="";
    def.phases.forEach(function(p,i){
      var prev = i===0?0:def.phases[i-1].d1+1, dur = p.d1-prev+1, fg = 1; /* 2026.11.25-a: equal-width phase steps so every label fits; the dot track below stays to scale */
      var cls = "qt-seg"+((i===pi&&!done)?" qt-cur":"")+(i===shown?" qt-sel":"");
      segs += '<button class="'+cls+'" data-qtkey="'+key+'" data-qti="'+i+'" title="'+qtEsc(p.name+" \u00b7 "+p.range)+'" aria-label="'+qtEsc(p.name+", "+p.range)+'" style="flex:'+fg+' 1 0%;background:'+p.color+'59;color:'+p.color+'"></button>';
      lbls += '<span class="qt-seglbl" style="flex:'+fg+' 1 0%">'+p.name+'</span>';
    });
    html += '<div class="qt-tl">'+segs+'</div><div class="qt-seglbls">'+lbls+'</div>';
    html += '<div class="qt-mtrack">'+def.miles.map(function(m){
      var pct = Math.min(100, m.d/91*100).toFixed(1);
      return '<span class="qt-mdot'+(dNow>=m.d?" done":"")+'" style="left:'+pct+'%" title="'+qtEsc(m.label)+'"></span>';
    }).join("")+'</div>';
    var p = def.phases[shown];
    html += '<div class="card qt-card" style="border-top-color:'+p.color+';margin:10px 0 0">'
      + '<div class="qt-phname">'+p.name+' <span class="qt-phrange">'+p.range+'</span></div>'
      + '<div class="qt-phsec"><b>What\u2019s happening</b><p>'+p.happening+'</p></div>'
      + '<div class="qt-phsec"><b>Expect</b><ul>'+p.expect.map(function(x){return '<li>'+x+'</li>';}).join("")+'</ul></div>'
      + '<div class="qt-phsec"><b>Try this</b><ul>'+p.tips.map(function(x){return '<li>'+x+'</li>';}).join("")+'</ul></div>'
      + (p.danger?'<div class="qt-danger"><b>\u26a0 Watch out</b>'+p.danger+'</div>':'')
      + '</div>';
    html += '<div class="card" style="margin:10px 0 0"><div class="flabel" style="margin-bottom:2px">Milestones</div>'
      + def.miles.map(function(m){
        var reached = dNow>=m.d;
        return '<div class="qt-mrow"><span class="qt-mdot2'+(reached?" done":"")+'"></span><span>'+m.label+'</span><span class="qt-mwhen">'+(reached?"done":"day "+m.d)+'</span></div>';
      }).join("")+'</div>';
    html += '<div class="card" style="margin:10px 0 0"><div class="flabel" style="margin-bottom:8px">Quit start</div>'
      + '<div class="qt-editrow"><input type="date" id="qt-'+key+'-date" value="'+startISO.slice(0,10)+'" aria-label="Start date">'
      + '<input type="time" id="qt-'+key+'-time" value="'+startISO.slice(11,16)+'" aria-label="Start time">'
      + '<button class="qt-save" id="qt-'+key+'-save">Save</button></div>'
      + '<button class="qt-reset" id="qt-'+key+'-reset">Restart counter from now</button></div>';
  }
  html += '</div>';
  el.innerHTML = html;
  el.querySelectorAll(".qt-seg").forEach(function(b){
    b.onclick = function(){
      var k = b.getAttribute("data-qtkey"), i = +b.getAttribute("data-qti");
      qtSelIdx[k] = (qtSelIdx[k]===i ? -1 : i);
      renderQuit();
    };
  });
  var ib = el.querySelector("[data-qtinfo]");
  if(ib) ib.onclick = function(){ openInfo(ib.getAttribute("data-qtinfo")); };
  var sv = document.getElementById("qt-"+key+"-save") || document.getElementById("qt-"+key+"-start");
  if(sv) sv.onclick = function(){
    var dEl = document.getElementById("qt-"+key+"-date");
    var tEl = document.getElementById("qt-"+key+"-time");
    var d = dEl && dEl.value; if(!d) return;
    var t = (tEl && tEl.value) || "00:00";
    var iso = d+"T"+t+":00";
    if(isNaN(new Date(iso).getTime())) return;
    qtSet(key, {start:iso}); qtSync(key, d); qtSelIdx[key] = -1; renderQuit();
  };
  var rs = document.getElementById("qt-"+key+"-reset");
  if(rs) rs.onclick = async function(){
    if(!(await fuelAsk({title:"Restart the counter?", msg:"The "+def.title.toLowerCase()+" counter starts again from right now.", ok:"Restart", danger:true}))) return;
    var n = new Date();
    var iso = n.getFullYear()+"-"+String(n.getMonth()+1).padStart(2,"0")+"-"+String(n.getDate()).padStart(2,"0")
      +"T"+String(n.getHours()).padStart(2,"0")+":"+String(n.getMinutes()).padStart(2,"0")+":00";
    qtSet(key, {start:iso}); qtSync(key, iso.slice(0,10)); qtSelIdx[key] = -1; renderQuit();
  };
}
/* 2026.12.10-c: the Quit page's Start, Save and Restart also set the streak's last-use day, so the
   Profile circle and its date sheet see the same counter (the sheet read only lastUse) */
function qtSync(key, ymd){
  try{ streakGet(key).lastUse = ymd; save(); if(typeof renderStreaks==="function") renderStreaks(); if(typeof paintPfStreaks==="function") paintPfStreaks(); }catch(e){}
}
function renderQuit(){
  qtSeed();
  qtRenderTracker("nicotine");
  qtRenderTracker("alcohol");
}
(function(){
  var qo = document.getElementById("quitOpen");
  if(qo) qo.onclick = function(){ showView("quit"); };
  var qb = document.getElementById("quitBack");
  if(qb) qb.onclick = function(){ showView(viewReturn); }; /* 2026.10.11-d: back to where you came from */
})();
