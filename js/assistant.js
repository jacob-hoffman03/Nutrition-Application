"use strict";
/* ============ NUTRITION HELPER (2026.11.30-f) ============
   Tap the middle of the calorie ring: a face (eyes + mouth) pops up inside the
   ring and a chat box drops in from the top of the screen.

   The brain is written for this app and runs entirely on the phone: no server,
   no model download, nothing leaves the device. It answers from the data Fuel
   already keeps (food log, goals, weigh-ins, water, the Apple Health import)
   and says "more data needed" when that data isn't there. It learns as you
   use it:
   - the words you use for foods ("shake" -> the food you picked last time),
   - your usual serving of each food (S.lastServ, the same memory the add sheet uses),
   - your usual meal times (S.mealTimes) to guess which meal you mean.
   It can log food (by name, search, or with a photo), set your goal from facts
   you tell it (always through commitGoals, the one writer of the goal), and
   keep a simple conversation. Its own memory lives in fuel.ai.v1.

   aiAnswer(text) is the whole brain: text in, a reply object out
   {t: html, cards: [...], opts: [...], mood}. The UI at the bottom draws it. */

/* ---------- memory ---------- */
const AI_KEY = "fuel.ai.v1";
function aiLoadMem(){
  try{
    const o = JSON.parse(localStorage.getItem(AI_KEY) || "null");
    if(o && o.v===1){
      o.msgs = Array.isArray(o.msgs) ? o.msgs : [];
      o.alias = (o.alias && typeof o.alias==="object") ? o.alias : {};
      o.facts = (o.facts && typeof o.facts==="object") ? o.facts : {};
      return o;
    }
  }catch(e){}
  return {v:1, msgs:[], alias:{}, facts:{}};
}
let AIM = aiLoadMem();
function aiSaveMem(){
  AIM.msgs = AIM.msgs.slice(-40);
  try{ localStorage.setItem(AI_KEY, JSON.stringify(AIM)); }catch(e){}
}
let aiPend = null;  /* what the helper is waiting for (a choice, a profile answer, a photo's name) */
let aiCtx = null;   /* the last data topic, so "and yesterday?" works */
let aiPhoto = null; /* a photo waiting to ride along with the next logged food */
let aiLast = null;  /* the last change the helper made, for Undo */

/* ---------- formatting ---------- */
const aiN = v => Math.round(+v||0).toLocaleString();
const aiG = v => (Math.round((+v||0)*10)/10).toLocaleString();
const aiS = v => { const r = Math.round((+v||0)*10)/10; return (r<0 ? "−" : "+")+Math.abs(r).toLocaleString(); }; /* 2026.12.08-b: signed, never "−0" */
function aiDayLbl(ds){
  const T = todayStr();
  if(ds===T) return "today";
  if(ds===addDays(T,-1)) return "yesterday";
  return new Date(ds+"T12:00:00").toLocaleDateString(undefined, {weekday:"short", month:"short", day:"numeric"});
}
function aiOnDay(ds){ const l = aiDayLbl(ds); return (l==="today" || l==="yesterday") ? l : "on "+l; }
function aiPick(a){ return a[Math.floor(Math.random()*a.length)]; }
function aiList(a){ return a.length<=1 ? (a[0]||"") : a.slice(0,-1).join(", ")+" and "+a[a.length-1]; }
function aiName(){ return String(AIM.facts.name || (S.profile && S.profile.name) || "").trim(); }
function aiHt(inches){
  if((S.goals.profile||{}).units==="met") return Math.round(inches*2.54)+" cm";
  const t = Math.round(inches); return Math.floor(t/12)+"′"+(t%12)+"″";
}
function aiW(lb){ return aiG(wDisp(lb))+" "+wUnit(); }
function aiNeed(what, how, extra){
  return Object.assign({t:"More data needed: "+what+"."+(how ? " "+how : ""), mood:"sad"}, extra||{});
}

/* ---------- language ---------- */
const AI_NUMW = {one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10, eleven:11, twelve:12,
  fifteen:15, twenty:20, thirty:30, forty:40, fifty:50};
function aiNorm(s){
  s = String(s||"").toLowerCase().replace(/[’‘`´′]/g,"'").replace(/[“”″]/g,'"').replace(/\s+/g," ").trim();
  [[/\bcan'?t\b/g,"cannot"], [/\bwon'?t\b/g,"will not"],
   [/\b(do|did|does|is|are|was|were|have|has|had|should|could|would)n'?t\b/g,"$1 not"],
   [/\bwhat'?s\b/g,"what is"], [/\bhow'?s\b/g,"how is"], [/\bwho'?s\b/g,"who is"], [/\bi'm\b|\bim\b/g,"i am"],
   [/\bi've\b/g,"i have"], [/\bi'd\b/g,"i would"], [/\bi'll\b/g,"i will"], [/\bit's\b/g,"it is"], [/\bthat'?s\b/g,"that is"],
   [/\byou'?re\b/g,"you are"], [/\bu\b/g,"you"], [/\bur\b/g,"your"], [/\bpl[sz]\b/g,"please"], [/\bthx\b|\bty\b/g,"thanks"],
   [/\bk?cals?\b|\bcalorie\b/g,"calories"], [/\bcarbohydrates?\b|\bcarb\b/g,"carbs"], [/\bgrams?\b|\bgr\b/g,"g"],
   [/\bounces?\b/g,"oz"], [/\bpounds?\b|\blbs\b/g,"lb"], [/\bkilos?\b|\bkilograms?\b|\bkgs\b/g,"kg"]
  ].forEach(r=>{ s = s.replace(r[0], r[1]); });
  s = s.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty)\b/g, w=>String(AI_NUMW[w]));
  s = s.replace(/\b(\d+)\s+(\d)\/([2348])\b/g, (m,a,b,c)=> +b<+c ? String(Math.round((+a + b/c)*100)/100) : m);
  /* 2026.12.08-b: "on 1/2" is a date (Jan 2), not a half: "what did I eat on 1/2" answered for today */
  s = s.replace(/(^|[^\d\/.])(\d)\/([2348])(?![\d\/])/g, (m,pre,b,c,off,str)=> +b<+c && !/\b(?:on|since|from|until|till|through|between)\s*$/.test(str.slice(0, off)+pre) ? pre+String(Math.round(b/c*100)/100) : m);
  s = s.replace(/\b(\d+(?:\.\d+)?) and (?:a|1) half\b/g, (m,a)=>String(+a+0.5));
  s = s.replace(/\bhalf (?:of )?(?:an?|the|1)\b/g, "0.5").replace(/\b(?:a|1) half\b/g, "0.5").replace(/\b(?:a|1) quarter\b/g, "0.25");
  s = s.replace(/\ba couple(?: of)?\b/g, "2").replace(/\ba few\b/g, "3").replace(/\ba dozen\b/g, "12");
  s = s.replace(/(\d),(\d{3})(?!\d)/g, "$1$2");
  return s;
}
/* plain text for matching: words, numbers, and the ' " a height needs */
function aiPlain(n){
  /* 2026.12.08-b: a slash between digits stays ("on 1/2"): aiPeriod's dates need it, and it was blanked */
  return String(n||"").replace(/'s\b/g,"").replace(/[^a-z0-9.%'"\/ ]+/g," ").replace(/(^|[^\d])\/|\/(?!\d)/g,"$1 ").replace(/\.(?!\d)/g," ").replace(/\s+/g," ").trim();
}
function aiIsQ(p, raw){
  return /^(what|how|when|which|why|who|where|did|do|does|is|are|was|were|can|could|should|will|would|am|have|has)\b/.test(p) || /\?\s*$/.test(String(raw||""));
}
/* a date or range named in the text, or null */
const AI_WD = ["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
const AI_MON = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
function aiPeriod(p){
  const T = todayStr();
  const one = (ds, label)=>({from:ds, to:ds, one:true, label:label||aiDayLbl(ds)});
  const rng = (a, b, label)=>({from:a, to:b, one:a===b, label});
  if(/\bday before yesterday\b/.test(p)) return one(addDays(T,-2));
  if(/\byesterday\b/.test(p)) return one(addDays(T,-1), "yesterday");
  /* 2026.12.08-b: night: last night's sleep is filed under this morning (see aiHealthQ) */
  if(/\blast night\b/.test(p)) return Object.assign(one(addDays(T,-1), "yesterday"), {night:true});
  if(/\btoday\b|\bthis morning\b|\btonight\b|\bright now\b|\bthis afternoon\b|\bthis evening\b/.test(p)) return one(T, "today");
  let m = p.match(/\b(?:last|past|previous)\s+(\d+)\s+days?\b/);
  if(m){ const k = Math.max(1, Math.min(365, +m[1])); return rng(addDays(T,-(k-1)), T, "the last "+k+" days"); }
  m = p.match(/\b(?:last|past|previous)\s+(\d+)\s+weeks?\b/);
  if(m){ const k = Math.max(1, Math.min(52, +m[1])); return rng(addDays(T,-(k*7-1)), T, "the last "+k+" weeks"); }
  m = p.match(/\b(?:last|past|previous)\s+(\d+)\s+months?\b/);
  if(m){ const k = Math.max(1, Math.min(12, +m[1])); return rng(addDays(T,-(k*30-1)), T, "the last "+k+" months"); }
  if(/\b(?:this )?past week\b|\blast 7 days\b/.test(p)) return rng(addDays(T,-6), T, "the last 7 days");
  const dow = new Date(T+"T12:00:00").getDay(), mon = addDays(T, -((dow+6)%7));
  if(/\bthis week\b|\bweek so far\b/.test(p)) return rng(mon, T, "this week");
  if(/\blast week\b|\bprevious week\b/.test(p)) return rng(addDays(mon,-7), addDays(mon,-1), "last week");
  const first = T.slice(0,8)+"01";
  if(/\bthis month\b/.test(p)) return rng(first, T, "this month");
  if(/\blast month\b|\bprevious month\b/.test(p)){ const lm = addDays(first,-1); return rng(lm.slice(0,8)+"01", lm, "last month"); }
  if(/\b(?:past|last) month\b/.test(p)) return rng(addDays(T,-29), T, "the last 30 days");
  /* 2026.12.08-b: after the week and month phrases: "this week so far" answered for today */
  if(/\bso far\b/.test(p)) return one(T, "today");
  m = p.match(/\b(last |on |this )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/) ||
      p.match(/\b(last |on |this )(sun|mon|tues?|wed|thu(?:rs?)?|fri|sat)\b/);
  if(m){
    const idx = AI_WD.findIndex(w=>w.indexOf(m[2].slice(0,3))===0);
    let diff = (dow - idx + 7) % 7;
    if(diff===0 && m[1] && m[1].trim()==="last") diff = 7;
    return one(addDays(T, -diff));
  }
  m = p.match(/\b(1[0-2]|0?[1-9])\/(3[01]|[12]\d|0?[1-9])(?:\/(\d{2,4}))?\b/);
  const mk = (mo, da, yr)=>{
    let y = yr ? (+yr<100 ? 2000 + +yr : +yr) : +T.slice(0,4);
    let ds = y+"-"+String(mo).padStart(2,"0")+"-"+String(da).padStart(2,"0");
    if(!yr && ds>T){ y--; ds = y+ds.slice(4); }
    return one(ds);
  };
  if(m) return mk(+m[1], +m[2], m[3]);
  /* 2026.12.08-b: a month's name or its short form, whole: "maybe 2 eggs" read as May 2, "decaf 2" as Dec 2 */
  m = p.match(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b/);
  if(m) return mk(AI_MON.indexOf(m[1].slice(0,3))+1, +m[2]);
  return null;
}
function aiMealOf(p){
  if(/\bbreakfast\b|\bthis morning\b|\bbrekkie\b/.test(p)) return "breakfast";
  if(/\blunch\b|\bmidday\b/.test(p)) return "lunch";
  if(/\bdinner\b|\bsupper\b|\btonight\b|\blast night\b|\bthis evening\b/.test(p)) return "dinner";
  if(/\bsnacks?\b|\bdessert\b/.test(p)) return "snacks";
  if(/\bsupplements?\b|\bsupps?\b|\bvitamins?\b/.test(p)) return "supplements";
  return null;
}
/* which meal "now" is: your learned meal times first, the clock second */
function aiGuessMeal(ds){
  const now = new Date(), mins = now.getHours()*60 + now.getMinutes();
  if(ds && ds!==todayStr()) return "dinner";
  let best = null, learned = 0;
  LEARN_MEALS.filter(m=>m!=="snacks").forEach(m=>{
    const st = mealTimeStats(m, workToday());
    if(st.n>=3){
      learned++;
      let d = Math.abs(st.avg - mins); d = Math.min(d, 1440-d);
      if(!best || d<best.d) best = {m, d};
    }
  });
  if(best && best.d<=90) return best.m;
  if(learned>=2) return "snacks";
  const h = now.getHours();
  return h<11 ? "breakfast" : h<15 ? "lunch" : h<21 ? "dinner" : "snacks";
}

/* ---------- foods: find, size, log ---------- */
const AI_SYN = {pb:"peanut butter", chix:"chicken", oj:"orange juice", cfa:"chick fil", bk:"burger king", yoghurt:"yogurt", mcds:"mcdonald"};
const AI_STOP = new Set(["a","an","the","of","my","some","with","and","for","to","at","in","on","please","i","just","ate","had",
  "have","log","add","track","record","serving","servings","piece","pieces","x","me","it","that","this","about","like","around","from"]);
function aiStem(w){
  if(w.length<=3) return w;
  /* 2026.12.08-b: cookie and cookies (brownie, smoothie, veggie) share a stem. "cookies" was "cooky"
     and "cookie" stayed "cookie", so "2 cookies" missed a food named Cookie. */
  if(/ies$/.test(w)) return w.length<=4 ? w.slice(0,-1) : w.slice(0,-3)+"y";
  if(/[^aeiou]ie$/.test(w)) return w.slice(0,-2)+"y";
  if(/(sh|ch|x|ss|o)es$/.test(w)) return w.slice(0,-2);
  if(/[^su]s$/.test(w)) return w.slice(0,-1);
  return w;
}
function aiToks(s){
  const out = [];
  String(s||"").toLowerCase().replace(/'s\b/g,"").replace(/[^a-z0-9 ]+/g," ").split(/\s+/).forEach(w=>{
    if(!w) return;
    (AI_SYN[w] ? AI_SYN[w].split(" ") : [w]).forEach(x=>{
      if(x.length<2 && !/\d/.test(x)) return;
      if(AI_STOP.has(x)) return;
      out.push(aiStem(x));
    });
  });
  return out;
}
/* only YOUR foods (2026.11.30-g): the ones you've saved, plus any you've logged or
   starred. A built-in food you've never used (a Big Mac) is never looked up. */
function aiLibrary(){ return myFoods().map(f=>({f, own:true})); }
/* how often each food was logged (name -> {n, last, cal, p, days}) */
function aiUsage(from, to){
  const u = {}, T = todayStr();
  Object.keys(S.days||{}).forEach(k=>{
    if((from && k<from) || k>(to||T)) return;
    const ms = (S.days[k]||{}).meals || {};
    MEALS.forEach(m=>(ms[m]||[]).forEach(e=>{
      if(!e || !e.n || e.n==="Quick add" || e.n==="Photo log") return;
      const r = u[e.n] || (u[e.n] = {n:0, last:"", cal:0, p:0, days:{}});
      r.n++; r.cal += +e.cal||0; r.p += +e.p||0; r.days[k] = 1; if(k>r.last) r.last = k;
    }));
  });
  return u;
}
function aiFind(q, lim){
  const qn = aiPlain(aiNorm(q)), qt = aiToks(qn);
  if(!qt.length) return [];
  const al = AIM.alias[qt.join(" ")], use = aiUsage(addDays(todayStr(), -120)), out = [];
  aiLibrary().forEach(o=>{
    const f = o.f, nt = aiToks(f.n+" "+(f.loc||""));
    let s = 0, hit = 0;
    qt.forEach(q1=>{
      let b = 0;
      nt.forEach(t=>{
        if(t===q1) b = Math.max(b, 3);
        else if(q1.length>=3 && t.length>=3 && (t.indexOf(q1)===0 || q1.indexOf(t)===0)) b = Math.max(b, 2);
        else if(q1.length>=4 && t.indexOf(q1)>=0) b = Math.max(b, 1);
      });
      if(b) hit++;
      s += b || -2.5;
    });
    if(!hit) return;
    if(qn.length>=3 && f.n.toLowerCase().indexOf(qn)>=0) s += 2.5;
    if(aiToks(f.n).join(" ")===qt.join(" ")) s += 3;
    if(nt[0]===qt[0]) s += 1.5; /* the food is named for your word first: "Bananas, Raw" over "Pepper, Banana, Raw" */
    s -= Math.max(0, nt.length - qt.length)*0.5; /* "Big Mac" beats "Big Mac (Without Big Mac Sauce)" */
    const u = use[f.n];
    if(o.own) s += 2;                             /* your own foods, and the ones you log most, come first */
    if(u) s += Math.min(5, 1.5 + u.n*0.4);
    if((S.favorites||[]).indexOf(f.n)>=0) s += 1;
    if(al===f.n) s += 25;
    out.push({f, sc:s, all:hit===qt.length, own:o.own, used:u ? u.n : 0, alias:al===f.n});
  });
  out.sort((a,b)=>b.sc-a.sc || a.f.n.length-b.f.n.length);
  return out.slice(0, lim||6);
}
/* is the top match safe to use without asking? */
function aiSure(r){
  if(!r.length) return false;
  const a = r[0];
  if(a.alias) return true;
  if(!a.all) return false;
  const gap = r.length>1 ? a.sc - r[1].sc : 99;
  return (a.used>=2 && gap>=1.5) || (a.own && gap>=2) || gap>=3;
}
function aiLearn(q, f){
  const k = aiToks(aiPlain(aiNorm(q))).join(" ");
  if(k && f && f.n){ AIM.alias[k] = f.n; aiSaveMem(); }
}
const AI_UNIT = {g:"g", kg:"kg", oz:"oz", lb:"lb", ml:"ml", cup:"cup", cups:"cup", tbsp:"tbsp", tablespoon:"tbsp", tablespoons:"tbsp",
  tsp:"tsp", teaspoon:"tsp", teaspoons:"tsp", calories:"kcal"};
const AI_UNIT_RE = "g|kg|oz|lb|ml|cups?|tbsp|tablespoons?|tsp|teaspoons?|servings?|scoops?|slices?|pieces?|bowls?|plates?|cans?|bars?|glass(?:es)?|x|calories";
/* "2 eggs", "200 g chicken", "rice x2", "a banana" -> {q, u, rest} */
function aiQty(chunk){
  /* 2026.12.08-b: "a tbsp of peanut butter" is 1 tbsp; it looked for a food called “tbsp of peanut butter”.
     w keeps the unit word as said ("slices", "servings"), for aiServ. */
  const s = String(chunk||"").trim().replace(/^(?:maybe|about|around|roughly|approximately|approx|like|~)\s*(?=\d)/, "").replace(new RegExp("^an?\\s+(?=(?:"+AI_UNIT_RE+")\\b)"), "1 ");
  let m = s.match(new RegExp("^(\\d+(?:\\.\\d+)?)\\s*("+AI_UNIT_RE+")?\\b\\s*(?:of\\s+)?(.*)$"));
  if(m && m[3].trim()) return {q:+m[1], u:m[2] ? (AI_UNIT[m[2]] || "n") : "n", rest:m[3].trim(), w:m[2]||""};
  m = s.match(new RegExp("^(.*?)\\s+(?:x\\s*)?(\\d+(?:\\.\\d+)?)\\s*("+AI_UNIT_RE+")?$"));
  if(m && m[1].trim() && !/\d$/.test(m[1])) return {q:+m[2], u:m[3] ? (AI_UNIT[m[3]] || "n") : "n", rest:m[1].trim(), w:m[3]||""};
  m = s.match(/^(?:an?|1)\s+(.+)$/);
  if(m) return {q:1, u:"n", rest:m[1]};
  return {q:null, u:null, rest:s};
}
/* servings of f for a parsed amount; no amount = your usual serving */
function aiServ(f, qy){
  const ls = S.lastServ && S.lastServ[f.n];
  if(!qy || qy.q==null){
    if(ls && ls.q>0){ const v = round2(lastServServings(f, ls)); if(v>0 && v<50) return {serv:v, how:"usual"}; }
    return {serv:1, how:""};
  }
  const q = qy.q, gp = gramPerFood(f), G = {g:1, kg:1000, oz:28.3495, lb:453.592}[qy.u];
  if(G){
    if(gp>0) return {serv:Math.max(0.05, round2(q*G/gp)), how:trimNum(q)+" "+qy.u};
    return {serv:1, how:"", warn:"“"+f.n+"” has no weight on its serving, so I used 1 serving. Adjust it below."};
  }
  if(qy.u==="kcal" && f.cal>0) return {serv:round2(q/f.cal), how:aiN(q)+" kcal"};
  if(qy.u==="cup" || qy.u==="tbsp" || qy.u==="tsp" || qy.u==="ml"){
    const re = {cup:/([\d.]+)\s*cups?\b/, tbsp:/([\d.]+)\s*tbsp\b/, tsp:/([\d.]+)\s*tsp\b/, ml:/([\d.]+)\s*ml\b/}[qy.u];
    const sm = String(f.s||"").toLowerCase().match(re);
    if(sm && +sm[1]>0) return {serv:round2(q/(+sm[1])), how:trimNum(q)+" "+qy.u};
    return {serv:q, how:"", warn:"I counted "+trimNum(q)+" "+qy.u+" as "+trimNum(q)+" servings of “"+f.n+"” ("+f.s+"). Adjust it below."};
  }
  /* 2026.12.08-b: when the serving is a count of pieces ("2 large" eggs, "3 cookies"), a bare number,
     "pieces" or the serving's own word counts pieces: "log 2 eggs" logged 2 servings, 4 eggs.
     "2 servings" stays servings; cups and spoons are measures, not pieces. */
  const hh = qy.u==="n" && typeof foodHH==="function" ? foodHH(f) : null, w = String(qy.w||"").toLowerCase().replace(/s$/,"");
  if(hh && hh.q>0 && Math.abs(hh.q-1)>1e-9 && !/^(cups?|c|tbsp|tbs|tablespoons?|tsp|teaspoons?|fl)$/i.test(hh.unit)
     && (!w || w==="piece" || w===hh.unit.toLowerCase().replace(/s$/,"")))
    return {serv:round2(q/hh.q), how:typeof hhAmountTxt==="function" ? hhAmountTxt(f, q) : ""};
  return {serv:q, how:""};
}
function aiEntry(f, serv, ds){
  const e = snapEntry(f, serv); /* full snapshot, same as the add sheet (2026.12.01-c) */
  if(ds===todayStr()) e.t = Date.now();
  return e;
}
/* writes the entries; returns the Undo record */
function aiDoLog(items, meal, ds, photo){ return logItems(items, meal, ds, photo); } /* js/meals.js, shared with the add sheet */
function aiQuickParse(p, bare){
  const kc = p.match(/\b(\d{2,4}(?:\.\d+)?)\s*calories\b/) || (bare ? p.match(/^(?:about |around |roughly |like |maybe |~)?(\d{2,4})(?:\s*calories)?$/) : null);
  const gx = k => { const m = p.match(new RegExp("(\\d{1,3}(?:\\.\\d+)?)\\s*g?\\s*(?:of\\s+)?"+k+"\\b")); return m ? +m[1] : 0; };
  const pr = gx("protein"), cb = gx("carbs"), ft = gx("fat");
  const cal = kc ? +kc[1] : (pr+cb+ft>0 ? Math.round(pr*4 + cb*4 + ft*9) : 0);
  return cal>0 && cal<10000 ? {cal, p:pr, c:cb, f:ft} : null;
}
function aiQuickLog(q, meal, ds, name, photo){
  const e = {id:uid(), n:name || (photo ? "Photo log" : "Quick add"), s:"manual entry", qty:1, cal:Math.round(q.cal),
    p:q.p||0, c:q.c||0, f:q.f||0, kind:"food", img:photo||null};
  /* a named photo keeps that photo for the name everywhere (2026.11.30-h) */
  if(name && photo && typeof setFoodPhoto==="function"){ setFoodPhoto(name, photo); e.img = null; }
  if(ds===todayStr()) e.t = Date.now();
  if(!S.days[ds]) S.days[ds] = emptyDay();
  const d = S.days[ds];
  (d.meals[meal] || (d.meals[meal] = [])).push(e);
  const mt = [];
  if(ds===todayStr()){ const o = recordMealTime(meal); if(o) mt.push({m:meal, o}); }
  save(); if(typeof renderDiary==="function") renderDiary();
  aiLast = {kind:"log", ds, ids:[{m:meal, id:e.id}], mt};
  if(photo && aiPhoto===photo) aiPhoto = null;
  return {t:"Logged <b>"+aiN(e.cal)+" kcal</b>"+(name ? " as “"+esc(name)+"”" : "")+" to "+MEAL_LABEL[meal]+(ds!==todayStr() ? " ("+esc(aiDayLbl(ds))+")" : "")+". "+aiAfterLog(ds),
    cards:[{type:"undo"}], mood:"happy"};
}
function aiAfterLog(ds){
  if(!(goalTotal()>0)) return "";
  const goal = dayGoal(ds); /* 2026.12.08-b: the day's goal, as the ring has it (a workout's extra, a sick day) */
  const left = goal - totals(ds).cal, when = ds===todayStr() ? " today" : "";
  const cheer = typeof talkCheer==="function" ? talkCheer(ds) : ""; /* 🎉 when a log crosses a goal (js/talk.js) */
  return (left>=0 ? aiN(left)+" kcal left"+when+"." : aiN(-left)+" kcal over"+when+".")+(cheer ? " "+cheer : "");
}
function aiUndo(rec){
  const a = rec || aiLast; if(!a || a.undone) return null;
  a.undone = true;
  if(a===aiLast) aiLast = null;
  if(a.kind==="log"){
    const d = S.days[a.ds];
    if(d) a.ids.forEach(x=>{ d.meals[x.m] = (d.meals[x.m]||[]).filter(e=>e.id!==x.id); });
    (a.mt||[]).forEach(x=>unrecordMealTime(x.m, x.o));
    save(); renderDiary(); return "Done — I took that back off your log.";
  }
  if(a.kind==="water"){
    const d = S.days[a.ds];
    if(d){ d.waterOz = Math.max(0, Math.round(((d.waterOz||0) - a.oz)*10)/10); const h = d.waterHist||[]; const i = h.lastIndexOf(a.oz); if(i>=0) h.splice(i,1); }
    save(); renderDiary(); return "Done — water taken back off.";
  }
  if(a.kind==="goals"){
    const o = JSON.parse(a.snap);
    /* 2026.12.02-z: put back only the weigh-in this change touched; weigh-ins logged since stay */
    S.goals = o.goals;
    if(o.wD) S.weights = (S.weights||[]).filter(x=>x.d!==o.wD).concat(o.wDay||[]);
    else if(Array.isArray(o.weights)) S.weights = o.weights;
    save(); renderDiary(); return "Done — your goal and stats are back the way they were.";
  }
  return null;
}

/* ---------- answers from your data ---------- */
function aiDaysIn(per, keepToday){
  const T = todayStr(), out = []; let skipped = false;
  for(let k=per.from, i=0; k<=per.to && i<400; k=addDays(k,1), i++){
    if(isLocked(k)) continue;
    const t = dayTotals(k);
    if(!t.foodLogged) continue;
    if(k===T && !keepToday && !per.one){ skipped = t; continue; }
    out.push(t);
  }
  if(!out.length && skipped){ out.push(skipped); skipped = false; }
  out.skippedToday = !!skipped;
  return out;
}
function aiDaySummary(ds){
  const t = totals(ds), goal = dayGoal(ds), g = S.goals, isT = ds===todayStr(), lbl = aiDayLbl(ds);
  const mg = dayMacGoals(ds); /* the targets that day was logged under (2026.12.01-g) */
  if(!(goal>0)){
    if(!(t.cal>0)) return aiNeed("there's no food logged "+(isT ? "yet today" : aiOnDay(ds))+" and no calorie goal yet", "Tell me what you ate, or say “set up my goal”.", {opts:["Set up my goal"]});
    return {t:"You've eaten <b>"+aiN(t.cal)+" kcal</b> "+lbl+" (P "+aiN(t.p)+" · C "+aiN(t.c)+" · F "+aiN(t.f)+" g). I can't say how much is left. More data needed: your goal needs your "+esc(profileMissingText())+".", opts:["Set up my goal"], mood:"sad"};
  }
  if(!(t.cal>0)) return isT
    ? {t:"Nothing logged yet today, so you have the full <b>"+aiN(goal)+" kcal</b>"+(g.protein>0 ? " and "+aiN(g.protein)+" g of protein" : "")+" to go."}
    : aiNeed("nothing is logged for "+lbl);
  const left = goal - t.cal, done = !isT && dayDone(ds);
  /* a finished day is told in the past tense: "you were 852 kcal under", not "you have 852 left" */
  let s = Math.round(left)===0 ? (done ? "You hit your calorie goal exactly "+lbl : "You've hit your calorie goal "+lbl) : done ? (left>=0 ? "You were <b>"+aiN(left)+" kcal under</b> "+lbl : "You were <b>"+aiN(-left)+" kcal over</b> "+lbl)
    : (left>=0 ? "You have <b>"+aiN(left)+" kcal left</b> "+lbl : "You're <b>"+aiN(-left)+" kcal over</b> "+lbl);
  s += " ("+aiN(t.cal)+" eaten of "+aiN(goal)+").";
  if(mg.p>0){ const pl = mg.p - t.p; s += pl>0 ? " Protein: "+aiN(t.p)+" of "+aiN(mg.p)+" g, <b>"+aiN(pl)+(done ? " g short</b>." : " g to go</b>.") : " Protein target hit ("+aiN(t.p)+" g)."; }
  return {t:s, mood: left>=0 ? "happy" : "idle"};
}
function aiCalRange(per){
  const days = aiDaysIn(per);
  if(!days.length) return aiNeed("nothing is logged for "+per.label, "Log a few days and ask me again.");
  const n = days.length, avg = days.reduce((a,d)=>a+d.cal,0)/n, pAvg = days.reduce((a,d)=>a+d.p,0)/n;
  const goal = goalTotal()>0 ? Math.round(days.reduce((a,d)=>a+dayGoal(d.ds),0)/n) : 0; /* the goals those days were logged under */
  let t = "For "+per.label+" you averaged <b>"+aiN(avg)+" kcal</b> a day over "+n+" logged day"+(n>1?"s":"");
  if(goal>0){
    const hits = days.filter(d=>dayHit(d.ds)).length;
    t += ". Your goal is "+aiN(goal)+", so that's "+(avg>=goal ? aiN(avg-goal)+" above" : aiN(goal-avg)+" short")+" on average. You hit it on "+hits+" of "+n+".";
  } else t += ".";
  t += " Protein averaged "+aiN(pAvg)+" g"+(S.goals.protein>0 ? " (target "+aiN(S.goals.protein)+")" : "")+".";
  if(n>=3){
    const hi = days.reduce((a,d)=>d.cal>a.cal?d:a), lo = days.reduce((a,d)=>d.cal<a.cal?d:a);
    t += " Highest: "+esc(aiDayLbl(hi.ds))+" ("+aiN(hi.cal)+"). Lowest: "+esc(aiDayLbl(lo.ds))+" ("+aiN(lo.cal)+").";
  }
  if(days.skippedToday) t += " Today isn't counted, it isn't finished.";
  return {t};
}
const AI_NUT = {
  p:{l:"protein", u:"g", get:t=>t.p, tgt:()=>S.goals.protein||0},
  c:{l:"carbs", u:"g", get:t=>t.c, tgt:()=>S.goals.carbs||0},
  f:{l:"fat", u:"g", get:t=>t.f, tgt:()=>S.goals.fat||0},
  fiber:{l:"fiber", u:"g", get:t=>t.fiber, tgt:()=>fiberTarget()||0, opt:true},
  sugars:{l:"sugar", u:"g", get:t=>t.sugars, tgt:()=>0, opt:true},
  sodium:{l:"sodium", u:"mg", get:t=>t.sodium, tgt:()=>0, lim:2300, opt:true}
};
function aiNutr(k, agg, per, ds){
  const N = AI_NUT[k], tgt = N.tgt();
  if(agg==="target"){
    if(N.lim) return {t:"The FDA's daily value for sodium is under <b>2,300 mg</b> a day."};
    if(!(tgt>0)) return aiNeed("your "+N.l+" target comes from your goal, which needs your "+esc(profileMissingText()||"stats"), "", {opts:["Set up my goal"]});
    let why = "";
    if(k==="p") why = S.goals.splitPct ? " (your custom split)" : " (2.2 g per kg at your "+aiW(goalWeight().lb)+" "+esc(goalWeight().src)+")";
    if(k==="fiber") why = " (14 g per 1,000 kcal of your goal, the IOM figure)";
    return {t:"Your "+N.l+" target is <b>"+aiN(tgt)+" "+N.u+"</b> a day"+why+"."};
  }
  if(per && !per.one){
    const days = aiDaysIn(per);
    if(!days.length) return aiNeed("nothing is logged for "+per.label);
    const tot = days.reduce((a,d)=>a+N.get(d),0), avg = tot/days.length;
    if(N.opt && !(tot>0)) return aiNeed("none of the foods you logged in "+per.label+" list "+N.l);
    let t = "For "+per.label+" you averaged <b>"+aiN(avg)+" "+N.u+" of "+N.l+"</b> a day ("+aiN(tot)+" "+N.u+" over "+days.length+" logged day"+(days.length>1?"s":"")+")";
    if(tgt>0) t += ". Target: "+aiN(tgt)+" "+N.u+", "+(avg>=tgt ? "you're at or above it" : aiN(tgt-avg)+" "+N.u+" short on average");
    return {t:t+"."+(days.skippedToday ? " Today isn't counted, it isn't finished." : "")};
  }
  const t = dayTotals(ds);
  if(!t.foodLogged) return aiNeed("nothing is logged "+(ds===todayStr() ? "yet today" : "for "+aiDayLbl(ds)), ds===todayStr() ? "Tell me what you've had and I'll log it." : "");
  const v = N.get(t);
  if(N.opt && !(v>0)) return aiNeed("none of the foods logged "+aiDayLbl(ds)+" list "+N.l);
  let s = "You've had <b>"+aiN(v)+" "+N.u+" of "+N.l+"</b> "+aiDayLbl(ds);
  if(tgt>0){ const left = tgt - v; s += left>0 ? ", <b>"+aiN(left)+" "+N.u+" to go</b> of "+aiN(tgt)+"." : ". Target of "+aiN(tgt)+" hit"+(left<0 ? " (+"+aiN(-left)+")" : "")+"."; }
  else if(N.lim) s += ". The daily value is under "+aiN(N.lim)+" mg.";
  else s += ".";
  return {t:s, mood: tgt>0 && v>=tgt ? "happy" : "idle"};
}
function aiMacros(ds){
  const g = S.goals;
  if(!(goalTotal()>0)) return aiNeed("your macro targets come from your goal, which needs your "+esc(profileMissingText()), "", {opts:["Set up my goal"]});
  const t = totals(ds), row = (l, v, tg)=>l+" "+aiN(v)+" / "+aiN(tg)+" g", mg = dayMacGoals(ds);
  return {t:"Macros "+aiDayLbl(ds)+": "+row("protein", t.p, mg.p)+" · "+row("carbs", t.c, mg.c)+" · "+row("fat", t.f, mg.f)+". Calories "+aiN(t.cal)+" / "+aiN(dayGoal(ds))+"."};
}
function aiGoalInfo(){
  const g = S.goals, tot = goalTotal();
  if(!(tot>0)) return {t:"There's no calorie goal yet. More data needed: your "+esc(profileMissingText())+". Want to set it up?", opts:["Set up my goal"], mood:"sad"};
  const fg = g.formula || formulaGoal();
  let t = "Your goal is <b>"+aiN(tot)+" kcal</b> a day: maintenance "+aiN(g.maintenance);
  if(fg && !(g.derived && g.derived.src==="auto-tune")){
    const adj = g.derived && g.derived.src==="formula+data" ? Math.round(g.maintenance - fg.maintenance) : 0; /* 2026.12.03 */
    t += " ("+esc(String(fg.eq).split(":")[0])+" BMR "+aiN(fg.bmr)+" × "+esc(fg.tierLabel)+" "+fg.pal+(adj ? ", "+(adj>0 ? "+" : "−")+aiN(Math.abs(adj))+" from your last 3 weeks of logs and weigh-ins" : "")+")";
  }
  const es = effSurplus(); /* 2026.12.04-c: a deficit, after the calorie floor */
  if(es>0) t += " + "+aiN(es)+" surplus"+(g.surplusMode==="rate" && g.gainRate>0 ? " for +"+g.gainRate+" lb a week" : "");
  else if(es<0) t += " − "+aiN(-es)+" deficit"+(g.surplusMode==="rate" && g.gainRate<0 ? " for −"+Math.abs(g.gainRate)+" lb a week" : "")+(goalFloored() ? " (held at the "+aiN(calFloor())+" kcal floor)" : "");
  else t += ", no surplus (maintaining)";
  t += ". Macros: protein <b>"+aiN(g.protein)+" g</b>, carbs "+aiN(g.carbs)+" g, fat "+aiN(g.fat)+" g.";
  return {t, opts:["Change my goal"]};
}
function aiWaterQ(agg, per, ds){
  const w = waterCalc(ds), tgt = w.target>0 && !w.unset ? w.target*8 : 0;
  if(agg==="target"){
    if(!tgt) return aiNeed("your water target comes from your calorie goal", "Set up your goal first.", {opts:["Set up my goal"]});
    return {t:"Your water target is <b>"+waterFmt(tgt)+"</b> "+aiDayLbl(ds)+": "+waterFmt(w.baseOz)+" base, about 1 mL per kcal of your "+aiN(w.tdee)+" kcal maintenance with 80% from drinks (IOM)"+(w.adds.length ? ", plus "+w.adds.map(a=>waterFmt(Math.round(a.ml/HY_ML_OZ))+" for "+esc(a.label)).join(" and ") : "")+"."};
  }
  if(per && !per.one){
    const vals = [];
    for(let k=per.from, i=0; k<=per.to && i<400; k=addDays(k,1), i++){ const d = S.days[k]; if(d && !isLocked(k)){ const f = fluidOz(k); if(f>0) vals.push(f); } }
    if(!vals.length) return aiNeed("no water is logged for "+per.label);
    return {t:"For "+per.label+" you averaged <b>"+waterFmt(vals.reduce((a,v)=>a+v,0)/vals.length)+"</b> of water on "+vals.length+" day"+(vals.length>1?"s":"")+" with water logged"+(tgt ? " (target "+waterFmt(tgt)+")" : "")+"."};
  }
  const oz = fluidOz(ds), drinkOz = hyDay(ds).drinkOz;
  if(!(oz>0)) return ds===todayStr()
    ? {t:"No water logged yet today"+(tgt ? ". Your target is "+waterFmt(tgt)+"." : ".")+(waterMet() ? " Say “add 500 mL water” to log some." : " Say “add 16 oz water” to log some.")}
    : aiNeed("no water is logged for "+aiDayLbl(ds));
  return {t:"You've had <b>"+waterFmt(oz)+"</b> of water "+aiDayLbl(ds)+(drinkOz>0 ? ", "+waterFmt(Math.round(drinkOz))+" of it from drinks in your log" : "")+(tgt ? ", of "+waterFmt(tgt)+" ("+Math.round(oz/tgt*100)+"%)." : "."), mood: tgt && oz>=tgt ? "happy" : "idle"};
}
function aiWeightQ(per){
  const ws = sortedWeights();
  if(!ws.length){
    const pw = (S.goals.profile||{}).weightLb;
    return pw>0 ? {t:"Your profile weight is "+aiW(pw)+", but there are no weigh-ins to show a trend. More data needed. Tell me “I weigh …” and I'll log one."}
                : aiNeed("no weigh-ins yet", "Tell me “I weigh 165” and I'll log it.");
  }
  const last = ws[ws.length-1];
  /* 2026.12.12: lead with the one current weight every screen shows (the 7-day average) */
  const gwq = goalWeight();
  let t = gwq.n>=2
    ? "Your weight is <b>"+aiW(gwq.lb)+"</b>, the "+esc(gwq.src)+". Latest: "+aiW(last.w)+", "+aiDayLbl(last.d)+"."
    : "Your latest weigh-in is <b>"+aiW(last.w)+"</b>, "+aiDayLbl(last.d)+".";
  if(per && !per.one){
    const inR = ws.filter(w=>w.d>=per.from && w.d<=per.to);
    if(inR.length>=2){ const ch = inR[inR.length-1].w - inR[0].w; t += " Over "+per.label+": "+aiS(wDisp(ch))+" "+wUnit()+" ("+inR.length+" weigh-ins)."; }
    else t += " There aren't enough weigh-ins in "+per.label+" to compare. More data needed.";
  }
  const tr = weightTrend();
  if(tr && tr.rateWk!=null) t += " Trend: <b>"+aiS(wDisp(tr.rateWk))+" "+wUnit()+" a week</b> over "+tr.spanD+" days.";
  else t += " I need a few more weigh-ins to show a trend. More data needed.";
  const gw = S.goals.weight;
  if(gw>0){ const d = gw - (curBodyWeight() || last.w); t += /* 2026.12.04-c: a held one-off reading isn't your weight */ " Goal weight "+aiW(gw)+": "+(Math.abs(d)<0.5 ? "you're there." : aiW(Math.abs(d))+" to "+(d>0?"gain":"lose")+"."); }
  return {t};
}
function aiHealthQ(metric, per){
  const h = typeof hlLoad==="function" ? hlLoad() : null;
  if(!h) return aiNeed("I don't have any Apple Health data yet", "Import your Health export in Profile → Apple Health and I can answer about steps, calories burned, heart rate and sleep.", {cards:[{type:"go", v:"profile", label:"Open Profile"}]});
  let mk = {steps:"st", burn:"kcal", hr:"hra", rhr:"rhr", hrv:"hrv", sleep:"slp"}[metric];
  /* 2026.12.08-b: a night's sleep is filed under the morning you woke, so last night is today's */
  if(mk==="slp" && per && per.night) per = {from:todayStr(), to:todayStr(), one:true, label:"last night", night:true};
  const fmt = (k, v)=> k==="slp" ? aiG(v)+" hours" : aiN(v)+" "+HL_M[k].u;
  if(per && per.one){
    const k = per.from;
    /* 2026.12.02-ac: an export from today answers for today, so far */
    const tdy = typeof hlToday==="function" ? hlToday(h) : null;
    if(tdy && k===tdy.ds){
      const d = h.days[k] || {}, so = " so far today (Apple Health, "+esc(tdy.at)+")";
      if(mk==="kcal" || mk==="ae"){
        if(tdy.ae==null) return aiNeed("your watch's calories for today aren't in this export yet", "Open the Fitness app so your watch syncs, then export again.");
        let t = (tdy.be!=null ? "Burned <b>"+aiN(tdy.ae+tdy.be)+" kcal</b> ("+aiN(tdy.ae)+" active)" : "Active calories <b>"+aiN(tdy.ae)+" kcal</b>")+so+".";
        if(tdy.paceA!=null) t += " On pace for "+aiN(tdy.pace!=null ? tdy.pace : tdy.paceA)+(tdy.pace!=null ? " kcal" : " active kcal")+(tdy.extra>0 ? ", "+aiN(tdy.extra)+" more than a usual day, so eat about that much more to stay on your plan." : ", about a usual day.");
        return {t};
      }
      if(mk==="st") return d.st>0 ? {t:"Steps: <b>"+aiN(d.st)+"</b>"+so+"."} : aiNeed("no steps in today's export yet");
    }
    const nightIn = mk==="slp" && h.days[k] && HL_M.slp.get(h.days[k])!=null; /* this morning's export already has last night */
    if(k > h.lastFull && !nightIn) return aiNeed("your Health data runs through "+hlDate(h.lastFull), "Re-import a fresh export to see "+per.label+".");
    const d = h.days[k]; let v = d ? HL_M[mk].get(d) : null;
    if(v==null && mk==="kcal" && d){ v = HL_M.ae.get(d); if(v!=null) mk = "ae"; }
    const when = per.night ? "last night" : aiOnDay(k);
    if(v==null) return aiNeed("no "+HL_M[mk].n.toLowerCase()+" recorded "+when);
    return {t:esc(HL_M[mk].n)+" "+when+": <b>"+fmt(mk, v)+"</b>."};
  }
  let keys;
  if(per){ keys = []; const a = per.from>hlFrom(h) ? per.from : hlFrom(h), b = per.to<h.lastFull ? per.to : h.lastFull; for(let k=a, i=0; k<=b && i<400; k=addDays(k,1), i++) keys.push(k); }
  else keys = hlKeys(h, 7);
  let vals = hlVals(h, keys, mk);
  if(!vals.length && mk==="kcal"){ vals = hlVals(h, keys, "ae"); if(vals.length) mk = "ae"; }
  if(!vals.length) return aiNeed("no "+HL_M[mk].n.toLowerCase()+" in your Health data for "+(per ? per.label : "the last 7 days of your export"));
  const every = mk==="slp" ? " a night" : (mk==="st" || mk==="kcal" || mk==="ae") ? " a day" : "";
  const val = v => mk==="st" ? aiN(v) : fmt(mk, v);
  let t = esc(HL_M[mk].n)+" averaged <b>"+val(hlMean(vals))+"</b>"+every+" over "+(per ? per.label : "the last 7 days of your export")+" ("+vals.length+" day"+(vals.length>1?"s":"")+" with data)";
  if(!per){ const v30 = hlVals(h, hlKeys(h, 30), mk); if(v30.length>vals.length) t += ", and "+val(hlMean(v30))+" over 30 days"; }
  t += ". Your Health data runs through "+esc(hlDate(h.lastFull))+".";
  if((mk==="kcal" || mk==="ae") && goalTotal()>0) t += " Your calorie goal is "+aiN(goalTotal())+" kcal.";
  return {t};
}
function aiHistory(per, meal){
  if(!per.one){
    const lines = [];
    for(let k=per.to, i=0; k>=per.from && i<10; k=addDays(k,-1)){
      const t = dayTotals(k); if(!t.foodLogged) continue;
      lines.push(esc(aiDayLbl(k))+": <b>"+aiN(t.cal)+" kcal</b> · P "+aiN(t.p)+" g"); i++;
    }
    if(!lines.length) return aiNeed("nothing is logged for "+per.label);
    return {t:"Here's "+esc(per.label)+":<br>"+lines.join("<br>")};
  }
  const ds = per.from, ms = (S.days[ds]||{}).meals || {}, lines = [];
  (meal ? [meal] : MEALS).forEach(m=>{
    const items = ms[m] || []; if(!items.length) return;
    const kc = items.reduce((a,e)=>a+(+e.cal||0),0);
    lines.push("<b>"+MEAL_LABEL[m]+"</b> ("+aiN(kc)+" kcal): "+items.map(e=>esc(e.n)+(e.qty && e.qty!==1 ? " ×"+trimNum(e.qty) : "")).join(", "));
  });
  if(!lines.length) return aiNeed("nothing is logged for "+(meal ? MEAL_LABEL[meal].toLowerCase()+" " : "")+aiDayLbl(ds), ds===todayStr() ? "Tell me what you had and I'll log it." : "");
  const t = totals(ds);
  return {t:"Here's "+esc(aiDayLbl(ds))+(meal ? ", "+MEAL_LABEL[meal].toLowerCase() : "")+":<br>"+lines.join("<br>")+
    (meal ? "" : "<br>Total <b>"+aiN(t.cal)+" kcal</b> · P "+aiN(t.p)+" · C "+aiN(t.c)+" · F "+aiN(t.f)+" g.")};
}
function aiNameHas(name, qt){ const nt = aiToks(name); return qt.every(q=>nt.some(t=>t===q || (q.length>=3 && t.indexOf(q)===0))); }
function aiLastAte(q){
  const qt = aiToks(q); if(!qt.length) return null;
  const T = todayStr(), keys = Object.keys(S.days||{}).filter(k=>k<=T).sort().reverse();
  for(const k of keys){
    const ms = (S.days[k]||{}).meals || {};
    for(const m of MEALS.slice().reverse()){
      const hit = (ms[m]||[]).slice().reverse().find(e=>e && e.n && aiNameHas(e.n, qt));
      if(hit) return {t:"You last had <b>"+esc(hit.n)+"</b> "+esc(aiOnDay(k))+", at "+MEAL_LABEL[m].toLowerCase()+" ("+aiN(hit.cal)+" kcal)."};
    }
  }
  return aiNeed("I don't see “"+esc(q)+"” anywhere in your log");
}
function aiOften(q, per){
  const qt = aiToks(q); if(!qt.length) return null;
  per = per && !per.one ? per : {from:addDays(todayStr(),-29), to:todayStr(), label:"the last 30 days"};
  let times = 0; const days = {};
  Object.keys(S.days||{}).forEach(k=>{
    if(k<per.from || k>per.to) return;
    const ms = (S.days[k]||{}).meals || {};
    MEALS.forEach(m=>(ms[m]||[]).forEach(e=>{ if(e && e.n && aiNameHas(e.n, qt)){ times++; days[k] = 1; } }));
  });
  const nd = Object.keys(days).length;
  if(!times) return aiNeed("I don't see “"+esc(q)+"” in "+per.label);
  return {t:"You've had “"+esc(q)+"” on <b>"+nd+" day"+(nd>1?"s":"")+"</b> in "+per.label+" ("+times+" time"+(times>1?"s":"")+" in all)."};
}
function aiTop(kind, per){
  per = per && !per.one ? per : {from:addDays(todayStr(),-29), to:todayStr(), label:"the last 30 days"};
  const u = aiUsage(per.from, per.to), names = Object.keys(u);
  if(!names.length) return aiNeed("nothing is logged for "+per.label);
  const key = kind==="p" ? "p" : kind==="cal" ? "cal" : "n";
  names.sort((a,b)=>u[b][key]-u[a][key]);
  const top = names.slice(0,5).filter(n=>u[n][key]>0);
  if(!top.length) return aiNeed("none of your foods in "+per.label+" list protein");
  const head = key==="p" ? "Your biggest protein sources in "+per.label+":" : key==="cal" ? "Where your calories came from in "+per.label+":" : "Your most-logged foods in "+per.label+":";
  return {t:head+"<br>"+top.map((n,i)=>(i+1)+". "+esc(n)+" · "+(key==="p" ? aiN(u[n].p)+" g protein" : key==="cal" ? aiN(u[n].cal)+" kcal" : u[n].n+"×")).join("<br>")};
}
function aiCost(per){
  let tot = 0, n = 0;
  for(let k=per.from, i=0; k<=per.to && i<400; k=addDays(k,1), i++){ const d = S.days[k]; if(!d) continue; const c = dayCost(d); if(c>0){ tot += c; n++; } }
  if(!(tot>0)) return aiNeed("none of the foods logged for "+per.label+" have a price", "Add a price to a food in Foods and I'll total it.");
  return {t:"Your food cost "+esc(per.label)+": <b>"+fmtCost(tot)+"</b>"+(n>1 ? " over "+n+" days ("+fmtCost(tot/n)+" a day)" : "")+"."};
}
function aiStreakQ(){
  const s = streak();
  return s>0 ? {t:"You're on a <b>"+s+"-day</b> logging streak.", mood:"happy"} : {t:"No streak right now. Log something today to start one."};
}
function aiAdhQ(){
  const a = adherenceStats();
  if(a.pct==null) return aiNeed(a.n ? "your goal isn't set, so there's nothing to score against" : "no logged days in the last 2 weeks", "", a.n ? {opts:["Set up my goal"]} : null);
  /* 2026.12.08-b: the count is calories in the shared on-goal band (dayHit); it described an old rule */
  const b = goalBand(todayStr()), pc = v => Math.round(v*100)+"%";
  const how = !b ? "" : b.kind==="cut" ? " ("+pc(ON_GOAL.cutLo)+" to "+pc(ON_GOAL.cutHi)+" of your target)" : b.kind==="gain" ? " (from maintenance up to "+pc(ON_GOAL.hi)+" of your goal)" : " (within 10% of your goal)";
  return {t:"In the last 2 weeks you landed on your calorie goal"+how+" on <b>"+a.hit+" of "+a.n+"</b> logged days, "+a.pct+"%.", mood: a.pct>=60 ? "happy" : "idle"};
}
function aiTiredQ(ds){
  const r = tiredLevel(ds);
  return {t:"Your food-fatigue score "+aiDayLbl(ds)+" is <b>"+r.score+"</b> ("+esc(r.label)+")."+(r.why && r.why.length ? " Biggest factor: "+esc(r.why[0]) : " Nothing in the log is pushing it up.")};
}
function aiBloatQ(ds){
  const r = bloatScore(ds);
  return {t:"Your bloat score "+aiDayLbl(ds)+" is <b>"+r.score+"</b> ("+esc(r.label)+")."+(r.why && r.why.length ? " Biggest factor: "+esc(r.why[0]) : " Nothing in the log is pushing it up.")};
}
function aiSummary(per){
  const ds = per && per.one ? per.from : viewDate(), a = aiDaySummary(ds);
  let t = a.t;
  const st = streak(); if(st>1) t += " You're on a <b>"+st+"-day</b> logging streak.";
  const ad = adherenceStats(); if(ad.pct!=null && ad.n>=3) t += " In the last 2 weeks you hit your goal on "+ad.hit+" of "+ad.n+" logged days.";
  const tr = weightTrend(); if(tr && tr.rateWk!=null) t += " Weight trend: "+aiS(wDisp(tr.rateWk))+" "+wUnit()+" a week.";
  return {t, mood:a.mood, opts:a.opts};
}
function aiMetricOf(p){
  if(/\bsteps?\b|\bwalked\b/.test(p)) return "steps";
  if(/\bburn(ed|t|ing)?\b|\bactive (energy|calories)\b|\bexpend/.test(p)) return "burn";
  if(/\bresting heart\b|\brhr\b/.test(p)) return "rhr";
  if(/\bhrv\b|\bheart rate variability\b/.test(p)) return "hrv";
  if(/\bheart\b|\bbpm\b|\bpulse\b/.test(p)) return "hr";
  if(/\bsleep|\bslept\b/.test(p)) return "sleep";
  if(/\bweigh|\bweight\b|\bscale\b|\bhave i (gained|lost)\b/.test(p)) return "weight";
  if(/\bwater\b|\bhydrat|\bfluids?\b/.test(p)) return "water";
  if(/\bprotein\b/.test(p)) return "p";
  if(/\bcarbs?\b/.test(p)) return "c";
  if(/\bfib(er|re)\b/.test(p)) return "fiber";
  if(/\bsugars?\b/.test(p)) return "sugars";
  if(/\bsodium\b|\bsalt\b/.test(p)) return "sodium";
  if(/\bfats?\b/.test(p)) return "f";
  if(/\bspen[dt]\b|\bcost\b|\bmoney\b/.test(p)) return "cost";
  if(/\bstreak\b/.test(p)) return "streak";
  if(/\badherence\b|\bon track\b|\bhit (my )?goal\b|\bconsisten/.test(p)) return "adh";
  if(/\bfatigue\b|\btired\b|\bdrained\b/.test(p)) return "tired";
  if(/\bbloat/.test(p)) return "bloat";
  if(/\bmacros?\b/.test(p)) return "macros";
  if(/\bmaintenance\b|\btdee\b|\bbmr\b/.test(p)) return "goal";
  if(/\bgoal\b|\btarget\b/.test(p)) return "goal";
  if(/\bcalories\b|\beat(en)?\b|\bate\b|\bintake\b|\bleft\b|\bremaining\b/.test(p)) return "cal";
  return null;
}
function aiAggOf(p){
  if(/\b(left|remaining|to go|until|short|missing|more can i)\b/.test(p)) return "left";
  if(/\baverage\b|\bavg\b|\bper day\b|\ba day\b|\bdaily\b|\busually\b|\btypically\b|\bnormally\b/.test(p)) return "avg";
  if(/\btrend\b|\bchang|\bprogress\b|\bgoing (up|down)\b|\bover time\b/.test(p)) return "trend";
  if(/\b(goal|target|supposed to|should i (eat|get|drink|have)|do i need)\b/.test(p)) return "target";
  if(/\btotal\b/.test(p)) return "total";
  return null;
}
function aiMetric(metric, agg, per){
  const ds = per && per.one ? per.from : viewDate(), multi = per && !per.one;
  switch(metric){
    case "cal": return multi ? aiCalRange(per) : (agg==="target" ? aiGoalInfo() : aiDaySummary(ds));
    case "p": case "c": case "f": case "fiber": case "sugars": case "sodium": return aiNutr(metric, agg, per, ds);
    case "water": return aiWaterQ(agg, per, ds);
    case "weight": return aiWeightQ(per);
    case "steps": case "burn": case "hr": case "rhr": case "hrv": case "sleep": return aiHealthQ(metric, per);
    case "cost": return aiCost(per || {from:ds, to:ds, one:true, label:aiDayLbl(ds)});
    case "streak": return aiStreakQ();
    case "adh": return aiAdhQ();
    case "tired": return aiTiredQ(ds);
    case "bloat": return aiBloatQ(ds);
    case "macros": return agg==="target" ? aiGoalInfo() : aiMacros(ds);
    case "goal": return aiGoalInfo();
  }
  return null;
}
function aiDataSay(p, isQ){
  const per = aiPeriod(p), metric = aiMetricOf(p), agg = aiAggOf(p);
  if(/\bhow am i doing\b|\bhow is (my|it) (day|week|diet|progress|going)\b|\bstatus\b|\bsummary\b|\brecap\b|\bhow did i do\b|\bcheck in\b|\boverview\b/.test(p) && (!metric || metric==="cal"))
    return aiSummary(per);
  if(!metric) return null;
  if(!isQ && !agg && !per && !/\b(show|tell|give|check|see)\b/.test(p) && p.split(" ").length>3) return null;
  /* "average protein" with no period (or "this week" on a Monday) means the last 7 days */
  const T = todayStr(), avgish = (agg==="avg" || agg==="trend") && ["cal","p","c","f","fiber","sugars","sodium","water"].indexOf(metric)>=0;
  const per2 = avgish && (!per || (per.one && per.label==="this week")) ? {from:addDays(T,-6), to:T, one:false, label:"the last 7 days"} : per;
  aiCtx = {metric, agg, per:per2};
  return aiMetric(metric, agg, per2);
}
/* "and yesterday?" / "what about protein?" reuse the last topic */
function aiFollow(p){
  if(!aiCtx) return null;
  const per = aiPeriod(p), metric = aiMetricOf(p);
  if(!per && !metric) return null;
  aiCtx = {metric:metric||aiCtx.metric, agg:metric ? aiAggOf(p) : aiCtx.agg, per:per||aiCtx.per};
  return aiMetric(aiCtx.metric, aiCtx.agg, aiCtx.per);
}
function aiHistorySay(p){
  let m;
  if(/\bwhat (did|have) i (eat|eaten|had|have|log|logged)\b|\bwhat i (ate|had)\b|\bshow (me )?my (food|log|meals|diary)\b|\bwhat is in my (log|diary)\b|\bwhat was (my )?(breakfast|lunch|dinner)\b/.test(p)){
    const vd = viewDate();
    return aiHistory(aiPeriod(p) || {from:vd, to:vd, one:true, label:aiDayLbl(vd)}, aiMealOf(p));
  }
  m = p.match(/\bwhen did i (?:last )?(?:eat|have|log|had)\s+(.+?)(?:\s+last)?$/) || p.match(/\blast time i (?:ate|had|logged)\s+(.+)$/);
  if(m) return aiLastAte(m[1]);
  m = p.match(/\bhow (?:often|many times) (?:do|did|have) i (?:eat|eaten|had|have|log|logged)\s+(.+?)(?:\s+(?:this|last|in|per|a)\b.*)?$/);
  if(m) return aiOften(m[1], aiPeriod(p));
  if(/\b(best|top|biggest|main) (source|sources) of protein\b|\bwhere (does|do) my protein come from\b|\bbest protein\b/.test(p)) return aiTop("p", aiPeriod(p));
  if(/\bwhere (does|do) my calories come from\b|\b(biggest|main|top) (calorie )?sources?\b|\bmost calories (from|come)\b/.test(p)) return aiTop("cal", aiPeriod(p));
  if(/\b(most|top|favorite|usual|common)\b.*\b(foods?|meals?|eat|ate|logged)\b|\bwhat do i eat (the )?most\b/.test(p)) return aiTop(/\bcalories\b/.test(p) ? "cal" : "n", aiPeriod(p));
  return null;
}

/* ---------- food lookup ---------- */
function aiNotFood(s){ return /\b(my|today|yesterday|week|month|day|diet|total|i|me|left|so far|this|last|goal|target|average|avg|daily|weekly|much|many|remaining)\b/.test(s); }
function aiFoodFacts(f, what){
  const nu = k => { const x = (f.nutrs||[]).find(n=>new RegExp(k,"i").test(n.n||"")); return x ? x.amt : null; };
  const fib = nu("fiber"), na = nu("sodium");
  let s = "<b>"+locPrefixHTML(f.loc)+esc(f.n)+"</b>, "+esc(f.s)+": <b>"+aiN(f.cal)+" kcal</b> · P "+aiG(f.p)+" g · C "+aiG(f.c)+" g · F "+aiG(f.f)+" g";
  if(fib!=null) s += " · fiber "+aiG(fib)+" g";
  if(na!=null) s += " · sodium "+aiN(na)+" mg";
  s += ".";
  const pc = f.cal>0 ? (f.p||0)*4/f.cal : 0;
  if(what==="healthy"){
    const bits = [], b = foodBadges(f);
    if(pc>=0.3) bits.push("protein-forward ("+Math.round(pc*100)+"% of its calories)"); else if(pc<0.12) bits.push("low in protein");
    if(b.fiber) bits.push("a good fiber source");
    if(na!=null && na>=800) bits.push("high in sodium");
    if(f.cal>=500) bits.push("calorie-dense, which helps when you're trying to eat a surplus");
    s += " Fuel doesn't grade foods as good or bad"+(bits.length ? ", but it's "+aiList(bits)+"." : ".");
  } else if(what==="protein" && f.cal>0) s += " "+Math.round(pc*100)+"% of its calories come from protein.";
  const ls = S.lastServ && S.lastServ[f.n];
  if(ls && ls.q>0){ const v = lastServServings(f, ls); if(v>0 && Math.abs(v-1)>0.01) s += " You usually have "+trimNum(v)+" servings ("+aiN(f.cal*v)+" kcal)."; }
  return s;
}
function aiOffer(f, meal, ds, qy){
  ds = ds || viewDate();
  const sv = aiServ(f, qy||null);
  return {type:"log", items:[{f, serv:sv.serv}], meal:meal || (f.kind==="supp" ? "supplements" : f.kind==="drink" ? "drinks" : aiGuessMeal(ds)), ds, photo:aiPhoto};
}
function aiNoFood(q, meal, ds){
  aiPend = {type:"kcal", q, meal:meal || aiGuessMeal(ds), ds, soft:true};
  return {t:"“"+esc(q)+"” isn't one of your saved foods. You can create it, or tell me its calories (e.g. “450 calories”) and I'll log it as a quick add.",
    cards:[{type:"nofood", q, meal:aiPend.meal, ds}], mood:"sad"};
}
function aiLookup(q, what){
  q = String(q||"").replace(/\?/g,"").trim();
  const r = aiFind(q, 6);
  if(!r.length) return aiNoFood(q, null, viewDate());
  if(r.length===1 || aiSure(r) || (r[0].all && r[0].sc - (r[1] ? r[1].sc : 0) >= 2)){
    aiCtx = {food:r[0].f};
    return {t:aiFoodFacts(r[0].f, what), cards:[aiOffer(r[0].f)]};
  }
  return {t:"Here's what I found for “"+esc(q)+"”. Tap one to see it and log it.", cards:[{type:"pick", list:r.map(x=>x.f), purpose:"food", q}]};
}
function aiLookupSay(p){
  let m = p.match(/^(?:search(?: for)?|find|look up|lookup|look for)\s+(.+)$/);
  if(m) return aiLookup(m[1]);
  m = p.match(/\b(calories|protein|carbs|fat|fiber|sugar|sodium|macros|nutrition(?: facts)?|nutrients)\s+(?:is |are |does |do )?(?:there\s+)?(?:in|of|for)\s+(?:an?\s+|the\s+|1\s+)?(.+?)(?:\s+(?:have|has|contain))?$/);
  if(m && !aiNotFood(m[2])) return aiLookup(m[2], m[1]);
  m = p.match(/^(?:is|are)\s+(?:an?\s+|the\s+)?(.+?)\s+(healthy|good for (?:me|you|bulking|gaining|muscle)|bad|bad for (?:me|you)|high in protein|high protein|fattening|ok to eat|good)\b/);
  if(m && !aiNotFood(m[1])) return aiLookup(m[1], "healthy");
  m = p.match(/^(?:how many calories|what are the macros|what is the protein)\s+(?:is |are )?(?:an?\s+|the\s+)?(.+)$/);
  if(m && !aiNotFood(m[1])) return aiLookup(m[1], "calories");
  m = p.match(/^(.+?)\s+(calories|macros|nutrition|protein)$/);
  if(m && !aiNotFood(m[1]) && m[1].split(" ").length<=5 && aiFind(m[1], 1).length) return aiLookup(m[1], m[2]);
  return null;
}

/* ---------- logging by text ---------- */
const AI_LOGV = /^(?:(?:can|could|would|will) you\s+|please\s+)*(?:log|add|track|record|enter|save|put)\b\s*(?:in\s+)?/;
/* 2026.12.08-b: "I ate too much" / "I had a lot today" is how you feel, not a food: aiLogSay leaves it to aiChat */
const AI_OVEREAT = /\bi (?:have )?(?:ate|had|eaten) (?:way |so |far |much )?(?:too much|too many)\b|\bi (?:ate|had) (?:so much|a lot|a ton|tons)(?:\s+(?:today|tonight|yesterday|last night|this weekend|again))?$|\bi overate\b|\bbinge|\bi blew it\b|\bi messed up\b/;
const AI_ATEV = /^(?:i\s+)?(?:just\s+|also\s+|then\s+)?(?:ate|had|have had|have eaten|drank|grabbed|am eating|am having|snacked on|finished)\b\s*/;
function aiStripLog(s){
  return s
    .replace(/\b(?:for|at|in|to|with|from|during|as)\s+(?:my\s+|a\s+)?(?:breakfast|lunch|dinner|supper|snacks?|dessert|supplements?)\b/g, " ")
    .replace(/^(?:breakfast|lunch|dinner|supper|snack)\s*(?:was|is)?\s+/, " ")
    .replace(/\b(?:today|yesterday|this morning|this afternoon|this evening|tonight|last night|the day before yesterday|just now|earlier|right now)\b/g, " ")
    .replace(/\b(?:on|last)\s+(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/g, " ")
    .replace(/\b(?:to|in|into|on) (?:my |the )?(?:diary|log|journal|food log|tracker)\b/g, " ")
    .replace(/\b(?:for me|please|real quick|quickly)\b/g, " ")
    .replace(/\s+/g, " ").trim();
}
function aiLogSay(p){
  if(AI_OVEREAT.test(p)) return null;
  let s = p.replace(/^(?:ok|okay|so|um|also|and)\s+/, ""), verb = false, said = false;
  if(AI_LOGV.test(s)){ verb = true; s = s.replace(AI_LOGV, ""); }
  else if(AI_ATEV.test(s)){ verb = said = true; s = s.replace(AI_ATEV, ""); }
  else{
    const m = s.match(/^for (breakfast|lunch|dinner|supper|snacks?)\s+(?:i\s+)?(?:had|ate)\s+(.+)$/);
    if(m){ verb = true; s = m[2]+" for "+m[1]; }
  }
  if(!verb) return null;
  const per = aiPeriod(s), ds = per && per.one ? per.from : viewDate(), meal = aiMealOf(s);
  s = aiStripLog(s);
  if(/\bwater\b/.test(s) && !/\b(coconut|tonic|vitamin|flavored|sparkling)\s+water\b/.test(s)){
    const w = aiWaterLog(p); if(w) return w;
    aiPend = {type:"water"};
    return {t:"How much water? For example “16 oz” or “a bottle”.", mood:"listen"};
  }
  const um = p.match(/\b(?:my\s+)?(?:usual|normal|regular|same)\s+(breakfast|lunch|dinner|supper|snacks?)\b/);
  if(um) return aiUsualMeal(aiMealOf(um[1]) || "dinner", ds);
  if(!s || /^(?:some\s+)?(?:food|foods|a meal|meal|something|some food|my (?:food|meal)|an? (?:entry|item))$/.test(s) ||
     /^(?:my\s+|a\s+)?(?:breakfast|lunch|dinner|supper|snacks?|dessert)$/.test(s)){
    aiPend = {type:"food", meal:meal || aiMealOf(s), ds};
    return {t:"What did you have? Type it (e.g. “2 eggs and toast”), or snap a photo and I'll attach it.", cards:[{type:"photo"}], mood:"listen"};
  }
  const qa = s.match(/^(?:quick ?add\s+)?(\d{2,4})\s*calories(?:\s+(?:of|for)\s+(.+))?$/);
  if((qa && !(qa[2] && aiFind(qa[2], 1).length)) || /^quick ?add\b/.test(s)){
    const q = aiQuickParse(s, true);
    if(q) return aiQuickLog(q, meal || aiGuessMeal(ds), ds, qa && qa[2] ? aiCapName(qa[2]) : null, aiPhoto);
  }
  /* "I had a long day" is not a food: with no food match and no amount, let the rest of the brain answer.
     "I ate a sandwich" is a food you haven't saved: offer to create it or quick-add it. */
  if(said && !/\d/.test(s) && !s.split(/\s*(?:,|\band\b|\bwith\b|\bplus\b)\s*/).some(x=>aiFind(aiQty(x).rest, 1).length)){
    if(/^(?:i\s+)?(?:just\s+|also\s+|then\s+)?had\b/.test(p.replace(/^(?:ok|okay|so|um|also|and)\s+/, "")) &&
       /\b(day|night|week|time|morning|afternoon|evening|shift|workout|meeting|class|nap|dream|talk|fight|blast|fun|weekend|session|game|practice|idea|feeling|question|problem)\b/.test(s)) return null;
    return aiNoFood(aiQty(s).rest, meal || aiGuessMeal(ds), ds);
  }
  return aiLogFoods(s, meal, ds, true);
}
function aiCapName(s){ s = String(s||"").trim(); return s.charAt(0).toUpperCase()+s.slice(1); }
/* "log my usual breakfast": the set of foods you've logged together for that meal most often (last 30 days) */
function aiUsualMeal(meal, ds){
  const T = todayStr(), combos = {};
  Object.keys(S.days||{}).forEach(k=>{
    if(k<addDays(T,-30) || k>T || k===ds) return;
    const items = (((S.days[k]||{}).meals||{})[meal]||[]).filter(e=>e && e.n && findFood(e.n));
    if(!items.length) return;
    const key = items.map(e=>e.n).sort().join("\u0001");
    const c = combos[key] || (combos[key] = {n:0, last:"", items});
    c.n++; if(k>c.last){ c.last = k; c.items = items; }
  });
  const best = Object.values(combos).sort((a,b)=>b.n-a.n || (a.last<b.last?1:-1))[0];
  if(!best || best.n<2) return aiNeed("I haven't seen a "+MEAL_LABEL[meal].toLowerCase()+" you repeat yet", "Log it a couple of times and I'll learn it. What did you have?", {mood:"listen"});
  aiPend = null;
  const card = {type:"log", items:best.items.map(e=>({f:findFood(e.n), serv:round2(e.qty>0 ? e.qty : 1)})), meal, ds, photo:aiPhoto};
  return {t:"Your usual "+MEAL_LABEL[meal].toLowerCase()+" ("+best.n+" times in the last 30 days):", cards:[card], mood:"happy"};
}
function aiLogFoods(s, meal, ds, verb){
  const whole = aiQty(s), rw = aiFind(whole.rest, 6);
  const parts = (rw.length && aiSure(rw)) ? [s] : s.split(/\s*(?:,|;|\band then\b|\band\b|\bwith\b|\bplus\b|&|\+)\s*/).filter(Boolean).slice(0, 6);
  const items = [], queue = [], miss = [];
  parts.forEach(pt=>{
    const qy = aiQty(pt), r = aiFind(qy.rest, 6);
    if(!r.length) miss.push(qy.rest);
    else if(aiSure(r)) items.push({f:r[0].f, qy, used:r[0].used, alias:r[0].alias});
    else queue.push({q:qy.rest, qy, list:r.map(x=>x.f), exact:r[0].all});
  });
  meal = meal || aiGuessMeal(ds);
  if(queue.length){ aiPend = {type:"pick", items, queue, miss, meal, ds, verb}; return aiAskPick(); }
  return aiFinishLog(items, miss, meal, ds, verb);
}
function aiAskPick(){
  const u = aiPend.queue[0];
  if(!u.exact) return {t:"I couldn't find “"+esc(u.q)+"” exactly. Is it one of these? If not, say “none” and you can create it or quick-add its calories.",
    cards:[{type:"pick", list:u.list, purpose:"log"}], opts:["None of these"], mood:"listen"};
  return {t:"Which “"+esc(u.q)+"” do you mean? I'll remember your pick.", cards:[{type:"pick", list:u.list, purpose:"log"}], mood:"listen"};
}
function aiPicked(f){
  const pd = aiPend, u = pd.queue.shift();
  aiLearn(u.q, f);
  pd.items.push({f, qy:u.qy, used:0, alias:true, picked:true});
  if(pd.queue.length) return aiAskPick();
  aiPend = null;
  return aiFinishLog(pd.items, pd.miss, pd.meal, pd.ds, pd.verb);
}
function aiFinishLog(items, miss, meal, ds, verb){
  if(!items.length){ aiPend = null; return miss.length ? aiNoFood(miss[0], meal, ds) : {t:"I didn't catch a food in that. What did you have?"}; }
  const rows = items.map(it=>{ const sv = aiServ(it.f, it.qy); return {f:it.f, serv:sv.serv, how:sv.how, warn:sv.warn, known:it.alias || it.used>=2}; });
  const warns = rows.filter(r=>r.warn).map(r=>esc(r.warn));
  const card = {type:"log", items:rows.map(r=>({f:r.f, serv:r.serv})), meal, ds, photo:aiPhoto};
  /* foods you log all the time go straight in (with Undo); anything new gets a card to check first */
  if(verb && !miss.length && !warns.length && rows.every(r=>r.known && !items.find(it=>it.f===r.f && it.picked))){
    const act = aiDoLog(card.items, meal, ds, aiPhoto); aiPhoto = null; aiLast = act;
    const kc = card.items.reduce((a,it)=>a+it.f.cal*it.serv, 0);
    AIM.msgs.push({r:"a", t:"Logged "+esc(card.items.map(i=>i.f.n).join(", "))}); aiSaveMem();
    return {t:"Logged "+aiList(rows.map(r=>"<b>"+esc(r.f.n)+"</b>"+(r.how && r.how!=="usual" ? " ("+esc(r.how)+")" : Math.abs(r.serv-1)>0.01 ? " ×"+trimNum(r.serv) : "")+(r.how==="usual" ? " (your usual)" : "")))+
      " to "+MEAL_LABEL[meal]+(ds!==todayStr() ? " ("+esc(aiDayLbl(ds))+")" : "")+": <b>"+aiN(kc)+" kcal</b>. "+aiAfterLog(ds),
      cards:[{type:"undo"}], mood:"happy"};
  }
  let t = rows.length===1
    ? "Here's <b>"+esc(rows[0].f.n)+"</b>"+(rows[0].how==="usual" ? ", your usual amount" : "")+". Adjust it if you need to, then add it."
    : "Here's what I found. Adjust anything, then add it.";
  if(warns.length) t += " "+warns.join(" ");
  const cards = [card];
  if(miss.length){ t += " I couldn't find “"+esc(miss.join("”, “"))+"”."; cards.push({type:"nofood", q:miss[0], meal, ds}); }
  return {t, cards};
}
/* 2026.12.04-g: your bottles are saved Water drinks now */
const aiBottles = () => typeof waterBottles==="function" ? waterBottles() : [];
function aiWaterOz(p){
  let m = p.match(/(\d+(?:\.\d+)?)\s*(oz|ml|l|liters?|litres?|cups?|glass(?:es)?|bottles?)\b/);
  if(m){
    const v = +m[1], u = m[2];
    if(u==="oz") return v;
    if(u==="ml") return v/29.5735;
    if(u==="l" || /^lit/.test(u)) return v*33.814;
    if(/^cup|^glass/.test(u)) return v*8;
    if(/^bottle/.test(u)){ const b = aiBottles()[0]; return v*(b && b.oz>0 ? b.oz : 16.9); }
  }
  const nb = aiBottles().find(b=>b && b.name && p.indexOf(String(b.name).toLowerCase())>=0);
  if(nb) return nb.oz;
  if(/\bbottle\b/.test(p)){ const b = aiBottles()[0]; return b && b.oz>0 ? b.oz : 16.9; }
  if(/\bglass\b|\bcup\b/.test(p)) return 8;
  return null;
}
function aiWaterLog(p){
  if(/^(how|what|did|do|is|am|when)\b/.test(p)) return null;
  const oz = aiWaterOz(p);
  if(oz==null || !(oz>0) || oz>300) return null;
  const per = aiPeriod(p), ds = per && per.one ? per.from : viewDate();
  if(!S.days[ds]) S.days[ds] = emptyDay();
  const d = S.days[ds], v = Math.round(oz*10)/10;
  d.waterOz = Math.round(((d.waterOz||0) + v)*10)/10; (d.waterHist = d.waterHist || []).push(v);
  save(); if(typeof renderDiary==="function") renderDiary();
  aiLast = {kind:"water", ds, oz:v};
  const tgt = waterTarget(ds)*8;
  const fl = fluidOz(ds);
  return {t:"Added <b>"+waterFmt(v)+"</b> of water. "+(tgt>0 ? waterFmt(fl)+" of "+waterFmt(tgt)+" "+aiDayLbl(ds)+" ("+Math.round(fl/tgt*100)+"%)." : waterFmt(fl)+" so far."),
    cards:[{type:"undo"}], mood:"happy"};
}

/* ---------- setting your goal ---------- */
function aiActOf(p, loose){
  if(/\bextra active\b|\bphysical job\b|\bmanual labou?r\b|\bconstruction\b|\btwice a day\b|\bathlete\b/.test(p) || (loose && /\bextra\b/.test(p))) return "extra";
  if(/\bsedentary\b|\bdesk job\b|\bdo not (exercise|work ?out)\b|\bno exercise\b|\bnot (very )?active\b|\bnever (exercise|work ?out)\b/.test(p)) return "sedentary";
  if(/\bvery active\b|\b(6|7|6-7) (days|times)\b/.test(p) && (loose || /\b(work ?out|exercise|train|lift|gym|run|active)/.test(p)) || (loose && /\bvery\b/.test(p))) return "very";
  if(/\b(4|5|4-5|4 to 5|3-5) (days|times)\b/.test(p) && /\b(work ?out|exercise|train|lift|gym|run)/.test(p)) return "moderate";
  if(/\bmoderately active\b/.test(p) || (loose && /\bmoderate\b/.test(p))) return "moderate";
  if(/\b(1|2|3|1-3|1 to 3|2-3) (days|times)\b/.test(p) && /\b(work ?out|exercise|train|lift|gym|run)/.test(p)) return "light";
  if(/\blightly active\b|\blight exercise\b/.test(p) || (loose && /\blight\b/.test(p))) return "light";
  if(/\bi am (pretty |fairly |quite )?active\b|\b(exercise|work ?out|train) (daily|every day)\b/.test(p) || (loose && /\bactive\b/.test(p))) return "active";
  return null;
}
function aiHeight(n, p, loose){
  let m = n.match(/\b([4-7])\s*(?:'|ft\.?|feet|foot)\s*(?:(\d{1,2}(?:\.\d+)?)\s*(?:"|''|in\b|inch(?:es)?)?)?/);
  if(m){ const i = m[2]!=null ? +m[2] : 0; if(i<12) return +m[1]*12 + i; }
  m = p.match(/\b(1[3-9]\d|2[0-2]\d)\s*cm\b/); if(m) return +m[1]/2.54;
  m = p.match(/\b([5-8]\d)\s*(?:in|inches)\b/); if(m) return +m[1];
  if(loose){
    m = p.match(/^([4-7])\s+(\d{1,2})$/); if(m && +m[2]<12) return +m[1]*12 + +m[2];
    m = p.match(/^(1[3-9]\d|2[0-2]\d)$/); if(m) return +m[1]/2.54;
    m = p.match(/^([4-7])$/); if(m) return +m[1]*12;
  }
  return null;
}
/* facts about you in a sentence: "I'm 25, 5'10, 165 lb, male, moderately active" */
function aiFacts(n, p){
  const f = {};
  let m, q = p;
  m = q.match(/\b(?:goal weight|target weight|weight goal)(?: is| of| to| at)?\s*(\d{2,3}(?:\.\d+)?)\s*(lb|kg)?|\b(?:get to|reach|want to (?:weigh|be|hit|get to))\s*(\d{2,3}(?:\.\d+)?)\s*(lb|kg)?/);
  if(m){
    const v = +(m[1]||m[3]), u = m[2]||m[4]||((S.goals.profile||{}).units==="met" ? "kg" : "lb"), lb = u==="kg" ? v*2.20462 : v;
    if(lb>60 && lb<700) f.goalW = lb;
    q = q.replace(m[0], " ");
  }
  if(/\b(?:i am|sex is|sex|gender is|gender)\s+(?:a\s+)?(?:male|man|guy|dude|boy)\b/.test(q)) f.sex = "m";
  else if(/\b(?:i am|sex is|sex|gender is|gender)\s+(?:a\s+)?(?:female|woman|girl|lady)\b/.test(q)) f.sex = "f";
  /* 2026.12.08-b: "i am 16" is an age when nothing follows it, or more about you does (", male", "and 180 lb").
     "i am 16 hours into my fast" and "i am 20 minutes late" set your age. */
  m = q.match(/\b(\d{2})\s*(?:years? old|yrs? old|yrs\b|yo\b|y o\b)/) || q.match(/\b(?:age(?: is)?|aged)\s+(\d{2})\b(?!\s*(?:lb|kg|g|cm|in|inches|%|calories|oz|ft|feet|foot|'|"|\.\d))/)
    || q.match(/\bi am\s+(\d{2})(?=\s*$|\s+(?:and|years?|yrs?|male|female|man|woman|guy|girl|i|my|now)\b|\s+\d)/);
  if(m && +m[1]>=10 && +m[1]<=100) f.age = +m[1];
  if(/\b(i am|height|tall|stand)\b/.test(q)){ const h = aiHeight(n, q, false); if(h && h>=48 && h<=96) f.heightIn = h; }
  const wre = /\b(?:i weigh|weigh in at|weighed|weighing|my weight is|weight is|weight|i am)\s*(\d{2,3}(?:\.\d+)?)\s*(lb|kg)?\b/g;
  let wm;
  while((wm = wre.exec(q))){
    const unit = wm[2] || (/\b(weigh|weight)/.test(wm[0]) ? ((S.goals.profile||{}).units==="met" ? "kg" : "lb") : null);
    if(unit){ const lb = unit==="kg" ? +wm[1]*2.20462 : +wm[1]; if(lb>60 && lb<700){ f.weightLb = lb; break; } }
  }
  /* 2026.12.08-b: a change isn't a weight: "I've lost 80 lbs this year" logged an 80 lb weigh-in */
  if(!f.weightLb && (m = q.match(/\b(\d{2,3}(?:\.\d+)?)\s*(lb|kg)\b/)) && !/\b(gain|gained|gaining|lose|lost|losing|dropped|goal|target|reach|get to|lift|bench|squat|deadlift|press|curl|week)\b|\b(?:down|up)\s+\d/.test(q)){
    const lb = m[2]==="kg" ? +m[1]*2.20462 : +m[1]; if(lb>60 && lb<700) f.weightLb = lb;
  }
  m = q.match(/(\d{1,2}(?:\.\d+)?)\s*%\s*(?:body\s*)?fat\b|\bbody\s*fat(?: percentage)?(?: is| of| at)?\s*(\d{1,2}(?:\.\d+)?)/);
  if(m){ const v = +(m[1]||m[2]); if(v>=3 && v<=60) f.bodyFat = v; }
  const act = aiActOf(q, false); if(act) f.act = act;
  /* 2026.12.04-c: losing is a plan now: "lose 1 lb a week" → −1, "cut" / "lose weight" → −0.5 */
  const negR = String(n||"").match(/[−-]\s*(\d(?:\.\d+)?)\s*(lb|kg)\s*(?:a|per|each|\/)?\s*(?:week|wk)\b/); /* "−0.5 lb/week": the plain text drops the sign */
  /* 2026.12.08-b: "30 days into my bulk" says how it's going, not what to set (it set +0.5 lb a week) */
  const ongoing = /\b(?:into|through|since|during)\s+(?:my|the|this)\s+(?:bulk|bulking|cut|cutting|diet)\b/.test(q);
  if(ongoing){ /* nothing to change */ }
  else if(negR) f.rate = -(+negR[1]*(negR[2]==="kg" ? 2.20462 : 1));
  else if(/\b(lose|losing|cut|cutting|deficit|shred|slim down|drop weight|lean out)\b/.test(q) && !/\bgoal weight\b/.test(p)){
    m = q.match(/\b(?:lose|losing|drop|cut)\s+(\d(?:\.\d+)?)\s*(lb|kg)?\s*(?:a|per|each|every)?\s*(?:week|wk)\b/) || q.match(/(\d(?:\.\d+)?)\s*(lb|kg)\s*(?:a|per|each)?\s*(?:week|wk)\b/);
    f.rate = m ? -(+m[1]*(m[2]==="kg" ? 2.20462 : 1)) : (/\b(aggressive|fast|quick)\b/.test(q) ? -1 : -0.5);
  }
  else if(/\b(maintain|maintenance|stay the same|keep my weight)\b/.test(q) && !/\bwhat\b/.test(q)) f.rate = 0;
  else{
    m = q.match(/\bgain\s+(\d(?:\.\d+)?)\s*(lb|kg)?\s*(?:a|per|each|every)?\s*week\b/) || q.match(/(\d(?:\.\d+)?)\s*(lb|kg)\s*(?:a|per|each)?\s*(?:week|wk)\b/);
    if(m) f.rate = +m[1]*(m[2]==="kg" ? 2.20462 : 1);
    else if(/\b(lean bulk|slow bulk|gain slowly|slowly gain|clean bulk)\b/.test(q)) f.rate = 0.5;
    else if(/\b(dirty bulk|gain fast|fast bulk|aggressive bulk)\b/.test(q)) f.rate = 1.5;
    else if(/\b(bulk|bulking|gain weight|put on weight|gain muscle|build muscle|get bigger|gain mass|weight gain)\b/.test(q)) f.rate = 0.5;
  }
  m = q.match(/\b(?:calorie |calories )?(?:goal|target|intake)\s*(?:to|at|of|is)?\s*(\d{4})\b/) || q.match(/\b(\d{4})\s*calories\s*(?:a|per|each)\s*day\b/);
  if(m && +m[1]>=1000 && +m[1]<=8000) f.kcal = +m[1];
  m = q.match(/\bprotein(?: goal| target)?\s*(?:to|at|of)\s*(\d{2,3})\s*g?\b/) || q.match(/\b(\d{2,3})\s*g\s*(?:of\s*)?protein\s*(?:a|per|each)\s*day\b/);
  if(m && +m[1]>=30 && +m[1]<=400) f.prot = +m[1];
  return f;
}
const AI_DEFICIT = "To lose, pick a loss rate: −0.5 lb a week is gentle, −1 lb a week is faster. Past about 1% of your weight a week more of the loss is muscle, and Fuel never sets a goal under 1,200 kcal (women) or 1,500 (men)."; /* 2026.12.04-c */
function aiAskField(k, pre){
  aiPend = {type:"profile", field:k};
  const Q = {sex:["Are you male or female? The calorie formula needs it.", ["Male","Female"]],
    age:["How old are you?", []],
    height:["How tall are you? For example 5'10 or 178 cm.", []],
    weight:["What do you weigh right now? For example 165 lb.", []],
    activity:["How active are you?", ["Sedentary","Light (1–3×/week)","Moderate (4–5×/week)","Active (daily)","Very active (6–7× hard)","Extra active (physical job)"]]}[k];
  return {t:(pre||"")+Q[0], opts:Q[1], mood:"listen"};
}
function aiAskRate(pre){
  aiPend = {type:"rate"};
  return {t:(pre||"")+"Do you want to lose, maintain or gain?", opts:["Lose 1 lb/week","Lose 0.5 lb/week","Maintain","+0.5 lb/week","+1 lb/week","+1.5 lb/week"], mood:"listen"};
}
function aiSetupGoal(){
  const miss = profileMissing();
  if(miss.length) return aiAskField(miss[0], "Let's set up your goal. "+(miss.length>1 ? "I need "+miss.length+" things. " : "I need one thing. "));
  return aiAskRate("Your stats are complete, and your maintenance is <b>"+aiN(S.goals.maintenance)+" kcal</b>. ");
}
function aiRateTxt(r){ return r>0 ? "gain rate (+"+r+" lb a week)" : r<0 ? "loss rate (−"+Math.abs(r)+" lb a week)" : "plan (maintain)"; }
function aiSetRate(r){
  const g = S.goals;
  g.gainRate = r; g.surplusMode = "rate"; g.mode = r<0 ? "cut" : r===0 ? "maintain" : (r<=0.5 ? "lean" : "bulk");
  commitGoals("rate");
}
function aiApplyFacts(f, o){
  o = o || {};
  const g = S.goals, p = g.profile, T = todayStr(), did = [], notes = [];
  const snap = JSON.stringify({goals:g, wD:T, wDay:(S.weights||[]).filter(x=>x.d===T)}), before = goalTotal(), wasMissing = profileMissing().length>0;
  let rated = false;
  if(f.sex){ p.sex = f.sex; did.push("sex ("+(f.sex==="m" ? "male" : "female")+")"); }
  if(f.age){ p.age = f.age; p.ageAsOf = T; did.push("age ("+f.age+")"); }
  if(f.heightIn){ p.heightIn = f.heightIn; did.push("height ("+aiHt(f.heightIn)+")"); }
  if(f.bodyFat){ p.bodyFat = f.bodyFat; did.push("body fat ("+f.bodyFat+"%)"); }
  if(f.act){ p.activityKey = f.act; const tr = ACT_TIERS.find(t=>t.key===f.act); did.push("activity ("+(tr ? tr.label : f.act)+")"); }
  let w = 0;
  if(f.weightLb){
    w = Math.round(f.weightLb*10)/10;
    S.weights = (S.weights||[]).filter(x=>x.d!==T); S.weights.push({d:T, w});
    p.weightLb = w; did.push("weight ("+aiW(w)+", logged as today's weigh-in)");
  }
  if(f.goalW){ setWeightGoal(f.goalW); did.push("goal weight ("+aiW(g.weight)+")"); }
  if(did.length){
    p.updatedAt = T;
    if(w && typeof syncWeightFromLog==="function") syncWeightFromLog(w, T);
    commitGoals("helper");
  }
  if(f.rate!=null){
    const r = [-1, -0.5, 0, 0.5, 1, 1.5].reduce((a,b)=>Math.abs(b-f.rate)<Math.abs(a-f.rate) ? b : a, 0);
    if(f.rate>1.5) notes.push("Fuel tops out at +1.5 lb a week (faster gain is mostly fat, Helms 2023), so I used 1.5.");
    if(f.rate<-1) notes.push("Fuel tops out at −1 lb a week (faster loss costs more muscle, Helms 2014), so I used −1.");
    if(g.maintenance>0){ aiSetRate(r); rated = true; did.push(aiRateTxt(r)); AIM.facts.wantRate = null; }
    else { AIM.facts.wantRate = r; rated = true; notes.push("I'll set "+(r ? (r>0 ? "+" : "−")+Math.abs(r)+" lb a week" : "Maintain")+" as soon as your goal can be calculated."); }
  } else if(AIM.facts.wantRate!=null && g.maintenance>0){
    const r = AIM.facts.wantRate; aiSetRate(r); rated = true; AIM.facts.wantRate = null; did.push(aiRateTxt(r));
  }
  if(rated && g.maintenance>0 && typeof goalFloored==="function" && goalFloored()) notes.push("That rate would go under "+aiN(calFloor())+" kcal a day, so your goal stops at "+aiN(calFloor())+", the lowest advised without a doctor.");
  if(f.kcal){
    if(!(g.maintenance>0)) notes.push("I need your stats before I can set a calorie number.");
    else if(f.kcal < calFloor()) notes.push(aiN(f.kcal)+" is under "+aiN(calFloor())+" kcal a day, the lowest Fuel sets without a doctor. "+AI_DEFICIT);
    else { g.surplus = Math.round(f.kcal - g.maintenance); g.mode = g.surplus <= -100 ? "cut" : "custom"; g.surplusMode = "custom"; commitGoals("helper"); did.push("calorie goal ("+aiN(goalTotal())+" kcal)"); } /* 2026.12.04-c: under maintenance is a cut */
  }
  if(f.prot){
    const tot = goalTotal();
    if(!(tot>0)) notes.push("I need your goal before I can set a protein target.");
    else{
      const fp = g.fat>0 ? g.fat*9/tot*100 : 25;
      g.splitPct = {p:Math.round(f.prot*4/tot*1000)/10, f:Math.round(fp*10)/10}; g.macroAuto = true;
      commitGoals("helper"); did.push("protein target ("+aiN(g.protein)+" g)");
    }
  }
  if(!did.length && !notes.length) return null;
  if(did.length){ aiLast = {kind:"goals", snap}; save(); if(typeof renderDiary==="function") renderDiary(); }
  aiSaveMem();
  const after = goalTotal();
  let t = did.length ? "Updated your "+aiList(did)+"." : "";
  if(did.length && after>0){
    t += " Your goal is <b>"+aiN(after)+" kcal</b>"+(before>0 && before!==after ? " (was "+aiN(before)+")" : "")+": maintenance "+aiN(g.maintenance)+(effSurplus()>0 ? " + "+aiN(effSurplus())+" surplus" : effSurplus()<0 ? " − "+aiN(-effSurplus())+" deficit" : "")+
      ". Protein "+aiN(g.protein)+" g · carbs "+aiN(g.carbs)+" g · fat "+aiN(g.fat)+" g.";
  }
  if(notes.length) t += " "+notes.join(" ");
  const rep = {t:t.trim(), cards:did.length ? [{type:"undo"}] : [], mood:did.length ? "happy" : "idle"};
  if(notes.some(x=>x.indexOf(AI_DEFICIT)>=0) && g.maintenance>0 && !rated) rep.opts = ["Lose 0.5 lb/week","Lose 1 lb/week","Maintain"];
  const miss = profileMissing();
  if(miss.length && (did.length || o.flow)){
    const a = aiAskField(miss[0], "");
    rep.t += " To work out your goal I still need your "+esc(profileMissingText())+". "+a.t; rep.opts = a.opts; rep.mood = "listen";
  } else if(!miss.length && wasMissing && !rated && !f.kcal){
    /* the profile just became complete: the last setup question is maintain or gain */
    const a = aiAskRate(" "); rep.t += a.t; rep.opts = a.opts;
  }
  return rep;
}
function aiGoalSay(p, n, isQ){
  if(AI_LOGV.test(p) || AI_ATEV.test(p)) return null;
  if(/^(?:please\s+)?(?:set ?up|setup|change|update|set|redo|calculate|make)\s+(?:my\s+|a\s+)?(?:calorie\s+)?(?:goal|goals|plan|targets?|profile)$/.test(p) ||
     /\b(?:help me (?:set|with|make|figure)|figure out|work out|calculate)\b.*\b(?:goal|calories|targets?|macros)\b/.test(p)){
    if(/^change\b/.test(p) && profileReady()) return aiAskRate("Sure. ");
    return aiSetupGoal();
  }
  const setVerb = /\b(set|change|update|make|switch|adjust|start)\b/.test(p);
  if(isQ && !setVerb) return null;
  const f = aiFacts(n, p);
  if(!Object.keys(f).length) return null;
  return aiApplyFacts(f, {flow:true});
}

/* ---------- suggestions ---------- */
/* whole meals put together from your own foods (js/meals.js), sized to what's left */
/* "help me hit my protein" (2026.12.04-k): your own foods with real protein in them, most per serving
   first (per calorie when calories are tight). Water, coffee, capsules and anything else without
   protein are never offered; this used to fall through to your most-logged items, which could be
   water and a vitamin D capsule. */
function aiProteinPicks(ds, slot){
  const t = totals(ds), g = S.goals, pg = +g.protein || 0, left = pg>0 ? Math.max(0, pg - t.p) : 0;
  const goal = typeof planGoal==="function" ? planGoal(ds) : goalTotal(), kLeft = goal>0 ? goal - t.cal : 0;
  const tight = goal>0 && kLeft<600; /* little or no room left: rank by protein per calorie */
  const sc = f => tight ? (+f.p)*4/(+f.cal) : +f.p;
  const list = myFoods().filter(f=>f && f.kind!=="supp" && (+f.p||0)>=5 && +f.cal>0 && !(typeof hyIsAlc==="function" && hyIsAlc(f)))
    .sort((a,b)=>sc(b)-sc(a) || (+b.p)-(+a.p)).slice(0, 3);
  if(!list.length) return aiNeed("none of your foods has much protein yet",
    "Add one you eat, like Greek yogurt, eggs, chicken or a protein shake, and I'll suggest it.");
  const when = ds===todayStr() ? "today" : aiDayLbl(ds);
  const lead = !(pg>0) ? "Your foods with the most protein"+(tight ? " for the calories" : "")+":"
    : left<=0 ? "You've hit your protein "+when+" ("+aiN(t.p)+" of "+aiN(pg)+" g). If you want more anyway, your best sources:"
    : "You have <b>"+aiN(left)+" g</b> of protein left"+(goal>0 ? (kLeft>0 ? " and "+aiN(kLeft)+" kcal" : ", and you're at your calories") : "")+". From your foods, the most protein"+(tight ? " for the calories" : " per serving")+":";
  return {t:lead, cards:[{type:"foods", list, meal:slot, prot:true}], mood:"happy"};
}
function aiSuggest(p){
  const ds = viewDate(), meal = aiMealOf(p) || aiGuessMeal(ds), t = totals(ds);
  const sick = typeof daySick==="function" && daySick(ds), goal = typeof planGoal==="function" ? planGoal(ds) : goalTotal(); /* a sick day: maintenance (2026.12.03-c) */
  const slot = meal==="supplements" ? "snacks" : meal, lbl = slot==="snacks" ? "a snack" : MEAL_LABEL[slot].toLowerCase();
  if(/\bprotein\b/.test(p)) return aiProteinPicks(ds, slot);
  if(goal>0 && goal - t.cal < 150) return {t:"You're at your calories for "+(ds===todayStr() ? "today" : aiDayLbl(ds))+(goal - t.cal<0 ? " ("+aiN(t.cal-goal)+" over)" : "")+", so I'd hold off on another meal."+(S.goals.protein>0 && t.p<S.goals.protein ? " If you're still hungry, go for something high in protein: you have "+aiN(S.goals.protein-t.p)+" g of protein left." : "")};
  const ideas = typeof mealIdeas==="function" ? mealIdeas(slot, ds, 2) : [];
  if(!ideas.length){
    const n = typeof mealIdeasData==="function" ? mealIdeasData(slot) : 0;
    const got = gotoFoods(slot).map(r=>r.f).filter(f=>f.kind!=="supp" && +f.cal>0).slice(0, 3); /* a meal isn't water or a capsule */
    const what = slot==="snacks" ? (n===1 ? "snack" : "snacks") : slot==="breakfast" ? (n===1 ? "breakfast" : "breakfasts") : (n===1 ? "lunch or dinner" : "lunches or dinners");
    return aiNeed("I've only seen "+n+" logged "+what+" so far",
      "Log a few full meals and I'll start putting meals together from the foods you eat together."+(got.length ? " Your go-tos for now:" : ""),
      got.length ? {cards:[{type:"foods", list:got, meal:slot}]} : null);
  }
  let lead = goal>0 ? "You have <b>"+aiN(goal - t.cal)+" kcal</b> left"+(S.goals.protein>0 ? " and "+aiN(Math.max(0, S.goals.protein - t.p))+" g of protein" : "")+". " : "";
  lead += sick ? "It's a sick day, so "+(ideas.length>1 ? "here are two easy ideas" : "here's an easy idea")+" for "+lbl+" from your own foods. Fluids count too:"
    : (ideas.length>1 ? "Two ideas" : "An idea")+" for "+lbl+", put together from foods you eat together:";
  return {t:lead, cards:ideas.map(m=>({type:"log", items:m.items.map(it=>({f:it.f, serv:it.serv})), meal:slot, ds, photo:null, note:m.why+" · "+m.fit})), mood:"happy"};
}

/* ---------- nutrition basics (with your numbers mixed in) ---------- */
const AI_KNOW = [
  [/\bhow much protein\b.*\b(need|should|eat|get)\b|\bprotein (requirement|needs?)\b|\benough protein\b/, ()=>{
    const g = S.goals, gw = goalWeight();
    return "For building muscle, research lands on 1.6 to 2.2 g of protein per kg of body weight a day (Morton 2018 meta-analysis). "+
      (g.protein>0 ? "Your target is <b>"+aiN(g.protein)+" g</b>"+(S.goals.splitPct ? " (your custom split)." : ", 2.2 g/kg at your "+aiW(gw.lb)+" "+esc(gw.src)+".") : "Tell me your weight and I'll work out yours.");
  }],
  [/\bhow many calories (should|do) i (eat|need|have)\b|\bhow (much|many) should i eat\b/, ()=>aiGoalInfo().t],
  [/\bhow (much|many) calories\b.*\b(gain|bulk)\b|\bhow fast (should|can) i gain\b|\bwhat is a (calorie )?surplus\b|\bhow (do|can|should) i (gain|bulk)\b/, ()=>{
    const g = S.goals;
    return "About 3,500 kcal of surplus is roughly 1 lb of gain, so +500 kcal a day is about +1 lb a week. For a lean bulk, aim for 0.25 to 0.5% of body weight a week (Helms 2023); bigger surpluses mostly add fat. "+
      (g.surplus>0 ? "You're set to +"+aiN(g.surplus)+" kcal a day, about +"+aiG(g.surplus*7/3500)+" lb a week." : g.maintenance>0 ? "You're at maintenance right now." : "");
  }],
  [/\bwhat is (my )?(maintenance|tdee|bmr)\b|\bhow (is|was) my (goal|maintenance|calorie goal) (calculated|worked out|figured)\b|\bwhy is my goal\b|\bwhere does my goal come from\b/, ()=>aiGoalInfo().t],
  [/\bhow much fib(er|re)\b|\bfib(er|re) (target|goal|need)/, ()=>"The IOM figure is 14 g of fiber per 1,000 kcal. "+(fiberTarget()>0 ? "Yours is <b>"+aiN(fiberTarget())+" g</b> a day." : "Set up your goal and I'll work out yours.")],
  [/\bhow much water\b.*\b(drink|need|should)\b|\bwater (target|goal)\b/, ()=>aiWaterQ("target", null, viewDate()).t],
  [/\bcreatine\b/, ()=>"3 to 5 g of creatine monohydrate a day is the well-studied dose. It doesn't dehydrate you, and you don't need extra water for it (ISSN position stand, Kreider 2017)."],
  [/\bprotein per meal\b|\bhow much protein (at|in|per) (1|a|one|each) (meal|sitting)\b|\bmeal timing\b|\bhow (many|often) (meals|should i eat)\b/, ()=>{
    const kg = goalWeight().lb/2.20462;
    return "A practical spread is 0.3 to 0.4 g of protein per kg per meal across 3 to 5 meals. There's no hard 30 g limit per meal (Trommelen 2023)."+(kg>0 ? " For you that's about "+aiN(kg*0.3)+" to "+aiN(kg*0.4)+" g a meal." : "");
  }],
  [/\b(sodium|salt)\b.*\b(too much|limit|should|max|a day|per day)\b|\bhow much (sodium|salt)\b/, ()=>"The FDA's daily value for sodium is under 2,300 mg a day."],
  [/\bsugar\b.*\b(limit|too much|should|max|a day|per day)\b|\bhow much sugar\b/, ()=>"The FDA's daily value for added sugar is 50 g a day (10% of calories on a 2,000 kcal diet). Sugar in fruit and milk isn't counted as added."],
  [/\b(alcohol|beer|wine|drinking)\b/, ()=>"Alcohol has 7 kcal per gram. Heavy drinking after training cut muscle protein synthesis by roughly a quarter to a third in one study (Parr 2014), and it breaks up sleep."],
  [/\b(caffeine|coffee)\b/, ()=>"For healthy adults the FDA's figure is up to 400 mg of caffeine a day, about 4 cups of brewed coffee."],
  [/\bwhy (did|is|does) my weight (go up|jump|spike|change|fluctuate)\b|\bweight (fluctuat|jump)|\bwater weight\b/, ()=>"Day-to-day swings of 1 to 2 lb are mostly water and food in your gut. That's why Fuel sets your goal from a 7-day average of weigh-ins, not one morning."],
  [/\b(how (do|can|should) i|help me|i want to|i need to) (lose|cut)\b|\blose weight\b|\bweight loss\b/, ()=>{
    const g = S.goals, es = effSurplus();
    return "About 3,500 kcal of deficit is roughly 1 lb lost, so −500 kcal a day is about −1 lb a week. Aim for 0.5 to 1% of your weight a week, keep protein high (your target is "+aiN(g.protein||0)+" g) and keep lifting, so the weight you lose is fat, not muscle (Helms 2014). "+
      (es<0 ? "You're set to −"+aiN(-es)+" kcal a day, about −"+aiG(-es*7/3500)+" lb a week." : g.maintenance>0 ? "Say “lose 0.5 lb a week” and I'll set it." : "Tell me your stats first and I'll work out your goal.");
  }],
  [/\bwhat (is|are) (a )?calories\b/, ()=>"A calorie (kcal) is a unit of food energy. Protein and carbs have 4 per gram, fat has 9, alcohol 7."],
  [/\bwhat (are|is) (a )?macros?\b/, ()=>"Macros are protein, carbs and fat. Protein and carbs have 4 kcal per gram, fat has 9. "+(goalTotal()>0 ? "Yours: protein "+aiN(S.goals.protein)+" g, carbs "+aiN(S.goals.carbs)+" g, fat "+aiN(S.goals.fat)+" g." : "")],
  [/\bare carbs bad\b|\bhow (much|many) carbs\b.*\b(need|should)\b/, ()=>"Carbs aren't bad. Lifters do well on about 3 to 6 g per kg a day, and in Fuel carbs fill whatever is left after protein and fat."+(S.goals.carbs>0 ? " Yours: "+aiN(S.goals.carbs)+" g." : "")],
  [/\bhow much fat\b.*\b(need|should|eat)\b/, ()=>"The accepted range is 20 to 35% of calories from fat (AMDR). Fuel uses 25%."+(S.goals.fat>0 ? " Yours: "+aiN(S.goals.fat)+" g." : "")],
  [/\b(pre|post)[- ]?workout\b|\b(before|after) (the )?(gym|workout|training|lifting)\b/, ()=>"A meal with carbs and protein 1 to 3 hours before training works well. Total protein for the day matters more than a tight window after (Schoenfeld 2013)."]
];
function aiKnow(p){
  /* "how much fiber did I have yesterday" is a question about your log, not about fiber */
  if(/\b(did i|have i|i had|i have had|i ate|today|yesterday|so far|this week|last week|this month|last month)\b/.test(p)) return null;
  for(const k of AI_KNOW){ if(k[0].test(p)) return {t:k[1]()}; }
  return null;
}

/* ---------- conversation ---------- */
const AI_JOKES = [
  "Why did the banana go to the doctor? It wasn't peeling well.",
  "What do you call cheese that isn't yours? Nacho cheese.",
  "I told my protein shake a secret. It whey-ed in on everything.",
  "Why don't eggs tell jokes? They'd crack each other up."
];
function aiCan(){
  return "I read your Fuel data on this phone and can:<br>• Answer questions: “calories left”, “protein this week”, “what did I eat yesterday”, “my weight trend”, “steps” (from Apple Health)<br>"+
    "• Log food: “2 eggs and toast for breakfast”, or send a photo<br>• Put a meal together from your foods: “what should I eat for dinner?”<br>• Look up your foods: “calories in my chicken breast”<br>• Set your goal: “I'm 25, 5'10, 165 lb, moderately active”, “lean bulk”<br>"+
    "• Explain basics: protein, fiber, water, surplus<br>When I don't have the data for something, I'll say more data is needed.";
}
function aiHello(){
  const h = new Date().getHours(), nm = aiName();
  return (h<5 ? "Hey" : h<12 ? "Good morning" : h<17 ? "Good afternoon" : "Good evening")+(nm ? ", "+esc(nm) : "")+".";
}
function aiChat(p){
  const words = p.split(" ").length;
  if(/^(hi|hello|hey|yo|sup|hiya|howdy|good (morning|afternoon|evening)|what is up|whats up)\b/.test(p) && words<=5){
    if(typeof talkGreet==="function") return talkGreet(p); /* 2026.12.02-e: warmer, checks back on last time */
    const s = aiDaySummary(todayStr());
    return {t:aiHello()+" "+(goalTotal()>0 ? s.t : "What can I help with?"), mood:"happy"};
  }
  if(/\bhow are you\b|\bhow is it going\b|\bhow are things\b|\bhow have you been\b|\bhow you doing\b/.test(p)) return {t:aiPick(["I'm good, thanks for asking.","Doing well. I've been keeping an eye on your log."])+" How are you feeling today?", mood:"happy"};
  if(/\b(thanks|thank you|appreciate it|cheers)\b/.test(p)) return {t:aiPick(["Anytime.","Happy to help.","You got it."]), mood:"happy"};
  if(/^(bye|goodbye|see you|see ya|later|good ?night|gn|close|that is all|i am done|done|nothing)\b/.test(p) && words<=5) return {t:aiPick(["See you. Tap the ring when you need me.","Bye for now."]), act:"close", mood:"happy"};
  if(/\b(who|what) are you\b|\byour name\b|\bare you (an? )?(ai|bot|robot|real|human|person)\b/.test(p))
    return {t:"I'm Fuel's nutrition helper. I run on this phone and answer from your own data: your food log, goals, weigh-ins and Apple Health import. Nothing you tell me leaves the device.", mood:"happy"};
  if(/\bwhat can you do\b|^help\b|\bhow do (i use|you work)\b|\bwhat do you know\b/.test(p)) return {t:aiCan()};
  if(/\bjoke\b|\bmake me laugh\b|\bsomething funny\b/.test(p)) return {t:aiPick(AI_JOKES), mood:"happy"};
  if(/\b(you are|you're) (awesome|great|cool|smart|the best|amazing|helpful|nice)\b|\bgood (bot|job)\b|\blove you\b/.test(p)) return {t:"Thank you! That made my day.", mood:"happy"};
  if(/\b(you are|you're) (dumb|stupid|useless|bad|wrong|annoying)\b|\bthat is (wrong|not right)\b|\bnot what i (meant|asked)\b/.test(p))
    return {t:"Sorry about that. Try asking it another way, or use one of the buttons below. I do best with specific questions like “protein left today”.", mood:"sad"};
  if(AI_OVEREAT.test(p)){
    const goal = goalTotal()>0 ? dayGoal(todayStr()) : 0, t = totals(todayStr());
    return {t:(goal>0 && t.cal>goal ? "You're "+aiN(t.cal-goal)+" kcal over today. " : "")+"Hey, be kind to yourself. One day doesn't make a trend, and a single big day barely moves your weight. Logging it honestly is the hard part, and you did it. Tomorrow's a fresh start, and I'm here for it.", mood:"idle"};
  }
  let dm = p.match(/\b(long|rough|hard|tough|bad|busy|stressful|good|great|awesome|nice|productive) (day|week|night|shift)\b/);
  if(dm){
    const good = /good|great|awesome|nice|productive/.test(dm[1]);
    const s = aiDaySummary(todayStr());
    return {t:(good ? "Love that. " : "Sorry, that sounds like a "+dm[1]+" "+dm[2]+". ")+(goalTotal()>0 && totals(todayStr()).cal>0 ? s.t+" " : "")+(good ? "Keep it rolling." : "A solid meal and some water help more than you'd think."), mood:good ? "happy" : "idle"};
  }
  if(/\b(great|good|hard|tough|long|big|heavy|solid) (workout|lift|session|run|training|leg day|push day|pull day)\b|\bjust (worked out|lifted|trained|ran)\b|\bhit the gym\b|\bleg day\b/.test(p)){
    const g = S.goals, t = totals(todayStr()), pl = g.protein>0 ? g.protein - t.p : 0;
    return {t:"Nice work. A meal with protein and carbs in the next few hours helps you recover"+(pl>0 ? ", and you have "+aiN(pl)+" g of protein left today" : "")+". Want a meal idea?", opts:["What should I eat?"], mood:"happy"};
  }
  if(/\bi am (so |really |very )?(tired|exhausted|sleepy|drained)\b/.test(p)) return aiTiredQ(todayStr());
  if(/\bi (feel|am) (so |really |very )?bloated\b/.test(p)) return aiBloatQ(todayStr());
  if(/\bmotivat|\bencourage\b/.test(p)){ const s = streak(); return {t:(s>1 ? "You've logged "+s+" days in a row. " : "")+"Small, boring consistency wins. Hit your protein, log what you eat, and let the weekly trend do the talking.", mood:"happy"}; }
  if(/^(ok|okay|cool|nice|great|got it|alright|sure|k|kk|perfect|awesome|sounds good)$/.test(p)) return {t:aiPick(["👍","Anything else?","Great."])};
  if(/^(yes|yeah|yep|yup|no|nope|nah)$/.test(p)) return {t:"Okay. What would you like to do?", opts:["Calories left","Log food","What should I eat?"]};
  if(/\bi am (so |really |very )?(hungry|starving|peckish)\b|\bstarving\b/.test(p)) return aiSuggest(p);
  return null;
}

/* ---------- pending answers ---------- */
function aiOnPend(p, n){
  const pd = aiPend;
  if(pd.type==="pick"){
    const list = pd.queue[0].list;
    let idx = -1, m = p.match(/^(?:the\s+)?(?:number\s+|#)?(\d)(?:st|nd|rd|th)?(?:\s+1)?$/);
    if(m) idx = +m[1]-1;
    const ord = {first:0, second:1, third:2, fourth:3, fifth:4, sixth:5, top:0};
    m = p.match(/\b(first|second|third|fourth|fifth|sixth|last|top)\b/);
    if(idx<0 && m && p.split(" ").length<=4) idx = m[1]==="last" ? list.length-1 : ord[m[1]];
    if(idx<0){
      const qt = aiToks(p);
      if(qt.length){
        const hits = list.map((f,i)=>({i, ok:aiNameHas(f.n, qt)})).filter(x=>x.ok);
        if(hits.length===1) idx = hits[0].i;
      }
    }
    if(idx>=0 && idx<list.length) return aiPicked(list[idx]);
    if(/^(none|neither|no|nope|other|something else|none of (them|those))\b/.test(p)){
      pd.miss.push(pd.queue.shift().q);
      if(pd.queue.length) return aiAskPick();
      aiPend = null; return aiFinishLog(pd.items, pd.miss, pd.meal, pd.ds, pd.verb);
    }
    return null;
  }
  if(pd.type==="profile"){
    const k = pd.field, f = {};
    if(k==="sex"){ if(/\b(male|man|guy|boy|m|dude)\b/.test(p)) f.sex = "m"; else if(/\b(female|woman|girl|lady|f)\b/.test(p)) f.sex = "f"; }
    else if(k==="age"){ const m = p.match(/\b(\d{2,3})\b/); if(m && +m[1]>=10 && +m[1]<=100) f.age = +m[1]; }
    else if(k==="height"){ const h = aiHeight(n, p, true); if(h && h>=48 && h<=96) f.heightIn = h; }
    else if(k==="weight"){ const m = p.match(/(\d{2,3}(?:\.\d+)?)\s*(lb|kg)?/); if(m){ const u = m[2] || ((S.goals.profile||{}).units==="met" ? "kg" : "lb"), lb = u==="kg" ? +m[1]*2.20462 : +m[1]; if(lb>60 && lb<700) f.weightLb = lb; } }
    else if(k==="activity"){ const a = aiActOf(p, true); if(a) f.act = a; }
    const more = aiFacts(n, p); Object.keys(more).forEach(x=>{ if(f[x]==null && x!=="rate") f[x] = more[x]; });
    if(!Object.keys(f).length){ if(p.split(" ").length<=3) return aiAskField(k, "Sorry, I didn't catch that. "); return null; }
    aiPend = null;
    return aiApplyFacts(f, {flow:true});
  }
  if(pd.type==="rate"){
    let r = null;
    const neg = /\b(lose|cut|deficit|drop)\b/.test(p) || /^\s*[−-]\s*\d/.test(String(n||"")); /* 2026.12.04-c: a loss rate (the plain text drops a minus sign) */
    if(/\b(maintain|maintenance|stay|keep|same)\b|^0$/.test(p)) r = 0;
    else{ const m = p.match(/(\d(?:\.\d+)?)/); if(m) r = neg ? -(+m[1]) : +m[1]; else if(neg) r = -0.5; else if(/\b(lean|slow|bulk|gain)\b/.test(p)) r = 0.5; }
    if(r==null) return null;
    aiPend = null;
    return aiApplyFacts({rate:r}, {flow:false});
  }
  if(pd.type==="food"){
    if(aiIsQ(p)) return null;
    aiPend = null;
    const s = aiStripLog(p.replace(AI_ATEV, "").replace(AI_LOGV, ""));
    const q = aiQuickParse(s, true);
    if(q && !aiToks(s.replace(/\d+(\.\d+)?/g," ").replace(/\b(calories|g|protein|carbs|fat|about|around)\b/g," ")).length) return aiQuickLog(q, pd.meal || aiGuessMeal(pd.ds), pd.ds, null, aiPhoto);
    return aiLogFoods(s, pd.meal || aiMealOf(p), pd.ds, true);
  }
  if(pd.type==="photo"){
    if(aiIsQ(p)) return null;
    aiPend = null;
    const s = aiStripLog(p.replace(AI_ATEV, "").replace(AI_LOGV, "").replace(/^(it is|it's|this is|that is|its)\s+/, ""));
    const q = aiQuickParse(s, true);
    const rest = aiToks(s.replace(/\d+(\.\d+)?/g," ").replace(/\b(calories|g|protein|carbs|fat|about|around|roughly|maybe)\b/g," "));
    if(q && !rest.length) return aiQuickLog(q, pd.meal || aiMealOf(p) || aiGuessMeal(pd.ds), pd.ds, null, aiPhoto);
    if(q && rest.length) return aiQuickLog(q, pd.meal || aiMealOf(p) || aiGuessMeal(pd.ds), pd.ds, aiCapName(s.replace(/,?\s*(about|around|roughly|maybe)?\s*\d{2,4}\s*calories?.*$/,"").trim()), aiPhoto);
    return aiLogFoods(s, pd.meal || aiMealOf(p), pd.ds, false);
  }
  if(pd.type==="kcal"){
    const q = aiQuickParse(p, true);
    if(!q){ if(pd.soft) return null; return {t:"How many calories? For example “450” or “450 calories, 30 g protein”."}; }
    aiPend = null;
    return aiQuickLog(q, pd.meal, pd.ds, pd.q ? aiCapName(pd.q) : null, aiPhoto);
  }
  if(pd.type==="water"){
    aiPend = null;
    return aiWaterLog("add "+p) || null;
  }
  if(pd.type==="search"){
    aiPend = null;
    return aiIsQ(p) ? null : aiLookup(p);
  }
  return null;
}

/* ---------- the router: text in, reply out ---------- */
function aiSuppAnswer(){
  const p = suppPlan(todayStr());
  if(p.none) return {t:"You haven't added any supplements yet. Add the ones you take (Foods › + Add custom food › Supplement) and I'll time them for you: morning, midday, evening or night."};
  const cur = SUPP_SLOTS.indexOf(p.nowSlot), nm = it=>esc(it.f.n);
  const skip = it=> it.lateWarn || (it.rule.key==="protein" && it.prio<1);
  const due = p.items.filter(it=>!it.taken && !skip(it) && SUPP_SLOTS.indexOf(it.slot)<=cur);
  const later = p.items.filter(it=>!it.taken && !skip(it) && SUPP_SLOTS.indexOf(it.slot)>cur);
  const done = p.items.filter(it=>it.taken);
  let t = due.length ? "Due now: "+due.map(it=>"<b>"+nm(it)+"</b> ("+esc(it.rule.short)+")").join(", ")+"." : "Nothing due right now.";
  if(later.length) t += " Later: "+later.map(it=>nm(it)+" in the "+SUPP_SLOT_LABEL[it.slot].toLowerCase()).join(", ")+".";
  if(done.length) t += " Already taken today: "+done.map(nm).join(", ")+".";
  const notes = due.concat(later).filter(it=>it.notes.length && it.prio>=2).slice(0,2).map(it=>esc(it.f.n)+": "+esc(it.notes[0]));
  if(notes.length) t += " "+notes.join(" ");
  return {t, mood: due.length ? "listen" : "happy"};
}
function aiAnswer(raw){
  const n = aiNorm(raw), p = aiPlain(n);
  if(!p) return {t:"Ask me anything about your food, goals or health, or tell me what you ate."};
  const isQ = aiIsQ(p, raw);
  /* 2026.12.02-e: safety first on every message (js/talk.js), even mid-question */
  const safe = typeof talkSafety==="function" ? talkSafety(p) : null;
  if(safe){ aiPend = null; return safe; }
  if(aiPend){
    const r = aiOnPend(p, n);
    if(r) return r;
    aiPend = null;
  }
  if(/^(cancel|never ?mind|nvm|forget it|stop)\b/.test(p)){ aiPhoto = null; return {t:"Okay, dropped it."}; }
  if(/^(undo|oops|undo that|remove (that|it|the last( one| thing| food| entry)?)|delete (that|it|the last( one| thing| food| entry)?)|take (that|it) (off|back|out))\b/.test(p)){
    const u = aiUndo(); return u ? {t:u} : {t:"There's nothing for me to undo yet."};
  }
  let m = p.match(/^(?:my name is|call me|i go by)\s+([a-z][a-z'-]{0,20})(?:\s+[a-z][a-z'-]{0,20})?$/);
  if(m){ AIM.facts.name = m[1].charAt(0).toUpperCase()+m[1].slice(1); aiSaveMem(); return {t:"Nice to meet you, "+esc(AIM.facts.name)+". I'll remember that.", mood:"happy"}; }
  if(/^(hi|hello|hey|yo|sup|hiya|howdy|good (morning|afternoon|evening))\b/.test(p) && p.split(" ").length<=4){ const r = aiChat(p); if(r) return r; }
  /* wins, a day wrap-up, how you're feeling, a conversation in progress (js/talk.js) */
  if(typeof talkFirst==="function"){ const r = talkFirst(p, raw, isQ); if(r) return r; }
  if(aiCtx && /^(and|what about|how about|same for|now)\b/.test(p) && p.split(" ").length<=6){ const r = aiFollow(p); if(r) return r; }
  let r = aiGoalSay(p, n, isQ); if(r) return r;
  /* 2026.12.01-k: "what supplements should I take now?" — from your saved supplements only */
  if(/\b(supplements?|vitamins?|pills?|supps?)\b/.test(p) && /\b(what|which|when|should|take|now|today|tonight|morning|evening|night|plan|due|left)\b/.test(p) && typeof suppPlan==="function") return aiSuppAnswer();
  if(!isQ && /\bwater\b|\bbottle\b/.test(p) && !/\b(coconut|tonic|vitamin|flavored|sparkling)\s+water\b/.test(p) && /\b(add|log|drank|drink|had|track)\b|^\d/.test(p)){ r = aiWaterLog(p); if(r) return r; }
  m = p.match(/^(?:my\s+)?(?:usual|normal|regular)\s+(breakfast|lunch|dinner|supper|snacks?)$/);
  if(m) return aiUsualMeal(aiMealOf(m[1]) || "dinner", viewDate());
  r = aiLogSay(p); if(r) return r;
  if(/\b(photo|picture|pic|camera|snap)\b/.test(p) && !isQ) return {t:"Sure. Take a photo of your food or pick one, then tell me what it is and I'll log it with the photo.", cards:[{type:"photo"}]};
  if(!isQ && /^(?:quick ?add\s+)?\d{2,4}\s*calories\b/.test(p)){ const q = aiQuickParse(p, false); if(q) return aiQuickLog(q, aiMealOf(p) || aiGuessMeal(viewDate()), viewDate(), null, aiPhoto); }
  r = aiLookupSay(p); if(r) return r;
  r = aiHistorySay(p); if(r) return r;
  if(/\bwhat (should|can|could) i (eat|have)\b|\bsuggest|\bideas?\b|\brecommend|\bwhat to eat\b|\bneed (more )?protein\b|\bhelp me (hit|reach|get to) my\b|\b(make|build|plan|create|put together|give) (me )?(a |my )?(meal|breakfast|lunch|dinner|snack)\b|\bwhat is for (breakfast|lunch|dinner)\b/.test(p)) return aiSuggest(p);
  r = aiKnow(p); if(r) return r;
  r = aiDataSay(p, isQ); if(r) return r;
  r = aiChat(p); if(r) return r;
  /* just a food ("banana", "300g chicken breast for dinner", "2 slices pizza and a coke"): offer to log it */
  if(!isQ){
    const per = aiPeriod(p), ds = per && per.one ? per.from : viewDate(), s = aiStripLog(p);
    if(s && s.split(" ").length<=8){
      const parts = s.split(/\s*(?:,|\band\b|\bwith\b|\bplus\b)\s*/).filter(Boolean);
      if(parts.some(x=>{ const r = aiFind(aiQty(x).rest, 1); return r.length && r[0].all; })){
        if(parts.length===1){
          const qy = aiQty(s), f = aiFind(qy.rest, 6);
          if(aiSure(f) || (f[0].sc - (f[1] ? f[1].sc : 0) >= 2)) return {t:"Want to log <b>"+esc(f[0].f.n)+"</b>?", cards:[aiOffer(f[0].f, aiMealOf(p), ds, qy.q!=null ? qy : null)]};
        }
        return aiLogFoods(s, aiMealOf(p), ds, false);
      }
    }
  }
  /* a short phrase that isn't anything else is probably a food you haven't saved */
  if(!isQ && /^[a-z][a-z' -]*$/.test(p) && p.split(" ").length<=4 && !/^(yes|no|ok|okay|hm+|lol|what|why|huh)\b/.test(p) && !(typeof talkPersonal==="function" && talkPersonal(p))) return aiNoFood(p, null, viewDate());
  if(typeof talkFallback==="function") return talkFallback(p, isQ);
  if(isQ) return {t:"I don't have the data to answer that, so more data is needed. I can answer from your food log, goals, weigh-ins and Apple Health import, or explain basics like protein, fiber and water.", opts:["What can you do?","Calories left","How am I doing?"], mood:"sad"};
  return {t:"I didn't catch that. Try “log 2 eggs”, “calories left” or “set up my goal”.", opts:["What can you do?","Log food","Calories left"], mood:"sad"};
}

/* ================= the face + the chat box ================= */
let aiOpen = false, aiShift = 0, aiNatTop = 0, aiCardSeq = 0, aiBusy = false;
const aiCards = new Map();
const aiReduced = ()=>!!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
const aiRing = ()=>document.querySelector("#view-diary .ring");
const AI_CHIPS = ["Calories left","Log food","What should I eat?","How am I doing?","Set up my goal","What can you do?"];

/* face: moods are idle / listen / think / talk / happy / sad */
let aiMoodT = null, aiBlinkT = null, aiWanderT = null, aiGazeRaf = 0;
/* the ring face and its small copy in the chat header (shown while the keyboard is up) move together */
function aiFaces(){ return [$("aiFace"), $("aiMini")].filter(Boolean); }
function aiMood(m, ms){
  const f = $("aiFace"); if(!f) return;
  aiFaces().forEach(x=>{ x.dataset.mood = m; });
  clearTimeout(aiMoodT);
  if(m!=="idle" && m!=="listen") aiLook(0, m==="think" ? -5 : 0);
  if(ms) aiMoodT = setTimeout(()=>aiMood(document.activeElement===$("aiInput") ? "listen" : "idle"), ms);
}
function aiLook(x, y){ aiFaces().forEach(f=>{ f.style.setProperty("--lx", x.toFixed(1)+"px"); f.style.setProperty("--ly", y.toFixed(1)+"px"); }); }
function aiBlink(){
  aiFaces().forEach(f=>{ f.classList.add("blink"); setTimeout(()=>f.classList.remove("blink"), 140); });
}
function aiBlinkLoop(){
  clearTimeout(aiBlinkT);
  if(!aiOpen) return;
  aiBlinkT = setTimeout(()=>{
    aiBlink();
    if(Math.random()<0.25) setTimeout(aiBlink, 320);
    aiBlinkLoop();
  }, 2200 + Math.random()*3200);
}
function aiWander(){
  clearTimeout(aiWanderT);
  if(!aiOpen) return;
  aiWanderT = setTimeout(()=>{
    const f = $("aiFace");
    if(f && f.dataset.mood==="idle" && !aiReduced()){ const s = aiPick([[0,0],[-3,1],[3,1],[0,-3],[2,-2],[-2,-2]]); aiLook(s[0], s[1]); }
    aiWander();
  }, 2600 + Math.random()*2600);
}
/* eyes follow your finger or cursor while you're in the chat */
function aiGaze(e){
  if(!aiOpen || aiGazeRaf) return;
  const x = e.clientX, y = e.clientY;
  aiGazeRaf = requestAnimationFrame(()=>{
    aiGazeRaf = 0;
    const f = $("aiFace"); if(!f || (f.dataset.mood!=="idle" && f.dataset.mood!=="listen")) return;
    const r = f.getBoundingClientRect(), cx = r.left + r.width/2, cy = r.top + r.height/2;
    const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d/160);
    aiLook(dx/d*5*k, dy/d*5*k);
  });
}

/* layout: the chat box sits on top; the diary slides down so the face stays just under it */
function aiLayout(){
  const panel = $("aiPanel"), view = $("view-diary"), ring = aiRing();
  if(!panel || !view || !ring) return;
  const vv = window.visualViewport, vh = vv ? vv.height : window.innerHeight;
  /* 2026.11.30-h keyboard fix: with the keyboard up, the chat box fills exactly the visible area above
     it (iOS shrinks only the visual viewport and may pan the page), the small face rides in the header,
     and the diary underneath is left alone instead of re-shifting mid-animation. */
  const kb = !!vv && (window.innerHeight - vh) > 120 && document.activeElement===$("aiInput");
  panel.classList.toggle("kb", kb);
  if(kb){
    panel.style.top = Math.max(0, vv.offsetTop)+"px";
    panel.style.height = Math.round(vh)+"px";
    panel.classList.toggle("tight", vh < 540);
    return;
  }
  panel.style.top = (vv ? Math.max(0, vv.offsetTop) : 0)+"px";
  /* eyes and mouth (the top ~75% of the ring) must stay visible above the tab bar, or above the keyboard when it's up */
  const tb = document.querySelector(".tabbar"), tbTop = tb ? tb.getBoundingClientRect().top : vh;
  const avail = Math.min(vh, tbTop > 0 ? tbTop : vh), faceNeed = ring.offsetHeight*0.75 + 6;
  let H = Math.min(Math.round(vh*0.56), 470);
  H = Math.max(200, Math.min(H, avail - faceNeed - 12));
  panel.classList.toggle("tight", vh < 540); /* small screen with the keyboard up: drop the suggestion chips */
  panel.style.height = H+"px";
  /* aiNatTop: the ring's top with no shift, measured on open. Ring too high -> pad the diary down;
     ring too low (short screens) -> scroll the diary up. Either way it lands just under the chat box. */
  const d = Math.round(H + 12 - aiNatTop);
  aiShift = Math.max(0, d);
  view.style.setProperty("--ai-shift", aiShift+"px");
  const want = d<0 ? -d : 0;
  if(Math.abs(view.scrollTop - want) > 1){ try{ view.scrollTo({top:want, behavior:aiReduced() ? "auto" : "smooth"}); }catch(e){ view.scrollTop = want; } }
}
function aiScroll(){ const b = $("aiMsgs"); if(b) b.scrollTop = b.scrollHeight; }
function aiSafe(html){ return String(html||"").replace(/<(?!\/?(?:b|br|i)\s*\/?>)[^>]*>/gi, ""); }
function aiEl(cls, html){ const d = document.createElement("div"); d.className = cls; if(html!=null) d.innerHTML = html; return d; }

function aiThumb(f){ return foodThumb(f); }
function aiItemSub(it){
  const f = it.f, s = it.serv;
  return esc(fmtAmount(f, s))+" · <b>"+aiN(f.cal*s)+" kcal</b> · P "+aiN((f.p||0)*s)+" C "+aiN((f.c||0)*s)+" F "+aiN((f.f||0)*s);
}
function aiLogCardHTML(c){
  const kc = c.items.reduce((a,it)=>a+it.f.cal*it.serv, 0);
  if(c.done) return '<div class="ai-done"><span class="ai-tick">✓</span><span>Added to '+MEAL_LABEL[c.meal]+' · '+aiN(kc)+' kcal. '+esc(aiAfterLog(c.ds))+'</span><button class="ai-link" data-act="undo">Undo</button></div>';
  /* a whole meal reads as a compact list: totals on top, one short line per food, photos only when a food has one */
  const multi = c.items.length>1;
  const tot = multi ? c.items.reduce((a,it)=>({p:a.p+(it.f.p||0)*it.serv, c:a.c+(it.f.c||0)*it.serv, f:a.f+(it.f.f||0)*it.serv}), {p:0, c:0, f:0}) : null;
  return (multi ? '<div class="ai-tot"><b>'+aiN(kc)+'</b> kcal · P '+aiN(tot.p)+' · C '+aiN(tot.c)+' · F '+aiN(tot.f)+' g</div>' : '')+
    c.items.map((it,i)=>{ const img = multi ? foodPhoto(it.f.n) : null;
      return '<div class="ai-item'+(multi ? ' ai-item-sm' : '')+'">'+(!multi ? '<span class="ai-th">'+aiThumb(it.f)+'</span>' : img ? '<span class="ai-th ai-th-sm"><img src="'+img+'" alt=""></span>' : '')+
      '<span class="ai-in"><b>'+locPrefixHTML(it.f.loc)+esc(it.f.n)+'</b><span>'+(multi ? esc(fmtAmount(it.f, it.serv))+" · "+aiN(it.f.cal*it.serv)+" kcal" : aiItemSub(it))+'</span></span>'+
      '<span class="ai-step"><button data-act="dec" data-i="'+i+'" aria-label="Less">−</button><button data-act="inc" data-i="'+i+'" aria-label="More">+</button></span></div>'; }).join("")+
    (safeImg(c.photo) ? '<div class="ai-ph"><img src="'+safeImg(c.photo)+'" alt=""><span>Your photo goes with it</span></div>' : "")+
    '<div class="ai-meals">'+MEALS.map(m=>'<button data-act="meal" data-m="'+m+'"'+(m===c.meal ? ' class="sel"' : '')+'>'+MEAL_LABEL[m]+'</button>').join("")+'</div>'+
    (c.note ? '<div class="ai-note">'+esc(c.note)+'</div>' : '')+
    '<button class="ai-go" data-act="add">Add to '+MEAL_LABEL[c.meal]+(c.ds!==todayStr() ? ' · '+esc(aiDayLbl(c.ds)) : '')+' · '+aiN(kc)+' kcal</button>';
}
function aiCardHTML(c){
  if(c.type==="log") return aiLogCardHTML(c);
  if(c.type==="pick" || c.type==="foods") return c.list.map((f,i)=>'<button class="ai-row" data-act="pick" data-i="'+i+'"><span class="ai-th">'+aiThumb(f)+'</span><span class="ai-in"><b>'+locPrefixHTML(f.loc)+esc(f.n)+'</b><span>'+(c.prot ? aiN(f.p)+' g protein · ' : '')+aiN(f.cal)+' kcal · '+esc(f.s)+'</span></span><span class="ai-plus" aria-hidden="true">+</span></button>').join("");
  if(c.type==="photo") return '<button class="ai-go ai-go2" data-act="photo">'+AI_CAM+' Take or choose a photo</button>';
  if(c.type==="undo") return '<button class="ai-link" data-act="undo">Undo</button>';
  if(c.type==="nofood") return '<div class="ai-btns"><button class="ai-go ai-go2" data-act="create">Create “'+esc(c.q)+'”</button><button class="ai-go ai-go2" data-act="qadd">Quick add calories</button></div>';
  if(c.type==="go") return '<button class="ai-go ai-go2" data-act="go" data-v="'+esc(c.v)+'">'+esc(c.label)+'</button>';
  return "";
}
function aiPaintCard(el, c){ el.innerHTML = aiCardHTML(c); }
function aiAddCard(c){
  const id = "c"+(++aiCardSeq); c.id = id; aiCards.set(id, c);
  if(c.type==="undo" && !c.act) c.act = aiLast; /* this Undo undoes this change, even after later ones */
  const el = aiEl("ai-card ai-card-"+c.type); el.dataset.cid = id;
  aiPaintCard(el, c);
  $("aiMsgs").appendChild(el);
  return el;
}
function aiTyping(on){
  let t = $("aiTyping");
  if(on && !t){ t = aiEl("ai-m ai-a ai-dots", "<i></i><i></i><i></i>"); t.id = "aiTyping"; $("aiMsgs").appendChild(t); aiScroll(); }
  if(!on && t) t.remove();
}
/* reveal the reply word by word while the mouth moves */
function aiType(el, html, done){
  el.innerHTML = html;
  const words = [];
  (function walk(node){
    Array.prototype.slice.call(node.childNodes).forEach(ch=>{
      if(ch.nodeType===3){
        const frag = document.createDocumentFragment();
        ch.textContent.split(/(\s+)/).forEach(pt=>{
          if(!pt) return;
          if(/^\s+$/.test(pt)) frag.appendChild(document.createTextNode(pt));
          else{ const sp = document.createElement("span"); sp.className = "aw"; sp.textContent = pt; frag.appendChild(sp); words.push(sp); }
        });
        ch.parentNode.replaceChild(frag, ch);
      } else if(ch.nodeType===1) walk(ch);
    });
  })(el);
  if(aiReduced() || !words.length){ words.forEach(w=>w.classList.add("on")); done(); return; }
  const step = Math.max(14, Math.min(42, 1300/words.length));
  let i = 0;
  (function tick(){
    if(!aiOpen){ words.forEach(w=>w.classList.add("on")); done(); return; }
    if(i<words.length){ words[i++].classList.add("on"); if(i%4===0) aiScroll(); setTimeout(tick, step); }
    else done();
  })();
}
function aiShow(rep, quiet){
  if(!rep) return;
  if(rep.pend) aiPend = rep.pend;
  const box = $("aiMsgs"), b = aiEl("ai-m ai-a");
  box.appendChild(b);
  AIM.msgs.push({r:"a", t:aiSafe(rep.t), at:Date.now()}); aiSaveMem();
  const fin = ()=>{
    (rep.cards||[]).forEach(c=>aiAddCard(c));
    if(rep.opts && rep.opts.length){
      const o = aiEl("ai-opts");
      o.innerHTML = rep.opts.map(x=>'<button data-act="opt" data-v="'+esc(x)+'">'+esc(x)+'</button>').join("");
      box.appendChild(o);
    }
    aiScroll();
    const md = rep.mood || "idle";
    aiMood(md, md==="happy" || md==="sad" ? 1800 : 0);
    if(md==="idle" && document.activeElement===$("aiInput")) aiMood("listen");
    aiBusy = false;
    if(rep.act==="close") setTimeout(aiCloseUI, 1100);
  };
  if(quiet){ b.innerHTML = aiSafe(rep.t); fin(); return; }
  aiMood("talk");
  aiType(b, aiSafe(rep.t), fin);
}
function aiUserBubble(html, cls){ const u = aiEl("ai-m ai-u"+(cls ? " "+cls : ""), html); $("aiMsgs").appendChild(u); aiScroll(); return u; }
function aiThink(fn, ms){
  aiBusy = true; aiMood("think"); aiTyping(true);
  setTimeout(()=>{
    aiTyping(false);
    let rep;
    try{ rep = fn(); }catch(e){ console.error(e); rep = {t:"Something went wrong on my end. Try asking another way.", mood:"sad"}; }
    aiShow(rep);
  }, aiReduced() ? 120 : ms);
}
function aiSend(text){
  text = String(text||"").trim();
  if(!text) return;
  $("aiInput").value = "";
  aiUserBubble(esc(text));
  AIM.msgs.push({r:"u", t:esc(text), at:Date.now()}); aiSaveMem();
  aiThink(()=>aiAnswer(text), 320 + Math.min(520, text.length*9));
}
function aiGreet(){
  const ds = todayStr();
  if(!profileReady()) return {t:aiHello()+" I'm your nutrition helper. I can't work out your calorie goal yet. More data needed: your "+esc(profileMissingText())+". Want to set it up?", opts:["Set up my goal","What can you do?"], mood:"happy"};
  const t = totals(ds), goal = dayGoal(ds), left = goal - t.cal;
  let s = aiHello()+" ";
  s += t.cal>0 ? (left>=0 ? "<b>"+aiN(left)+" kcal left</b> today" : "<b>"+aiN(-left)+" kcal over</b> today") : "Nothing logged yet today, <b>"+aiN(goal)+" kcal</b> to go";
  if(S.goals.protein>0){ const pl = S.goals.protein - t.p; s += pl>0 ? " and "+aiN(pl)+" g of protein to go." : ", and your protein is done."; } else s += ".";
  const meal = aiGuessMeal(ds), d = S.days[ds];
  const has = d && d.meals && (d.meals[meal]||[]).length;
  /* a whole meal for this time of day, put together from foods you eat together (js/meals.js) */
  const idea = !has && meal!=="snacks" && left>=150 && typeof mealIdeas==="function" ? mealIdeas(meal, ds, 1)[0] : null;
  if(idea){
    const learned = mealTimeStats(meal, workToday()).n>=3;
    s += (learned ? " It's around when you usually have "+MEAL_LABEL[meal].toLowerCase()+"." : "")+" A "+MEAL_LABEL[meal].toLowerCase()+" idea from your foods:";
    return {t:s, cards:[{type:"log", items:idea.items.map(it=>({f:it.f, serv:it.serv})), meal, ds, photo:null, note:idea.why+" · "+idea.fit}], mood:"happy"};
  }
  return {t:s, mood:"happy"};
}
function aiRenderHistory(){
  const box = $("aiMsgs"); box.innerHTML = "";
  AIM.msgs.slice(-14).forEach(x=>{
    if(x.r==="u") box.appendChild(aiEl("ai-m ai-u ai-old", x.t==="[photo]" ? "📷 Photo" : aiSafe(x.t)));
    else box.appendChild(aiEl("ai-m ai-a ai-old", aiSafe(x.t)));
  });
  if(AIM.msgs.length) box.appendChild(aiEl("ai-sep", "<span>Now</span>"));
}
function aiChipsPaint(){
  const c = $("aiChips"); if(!c) return;
  c.innerHTML = AI_CHIPS.map(x=>'<button data-v="'+esc(x)+'">'+esc(x)+'</button>').join("");
}
let aiSessionStart = 0;
function aiOpenUI(){
  if(aiOpen) return;
  const ring = aiRing(), panel = $("aiPanel"), view = $("view-diary");
  if(!ring || !panel || !view) return;
  aiOpen = true;
  view.scrollTop = 0;
  view.style.setProperty("--ai-shift", "0px");
  const cs = parseFloat(getComputedStyle(view).paddingTop)||0, base = parseFloat(view.dataset.aiPad || cs);
  view.dataset.aiPad = base; /* padding without any shift (a reopen mid-animation must not measure a half-shifted ring) */
  aiNatTop = ring.getBoundingClientRect().top - (cs - base);
  document.body.classList.add("ai-open");
  ring.classList.add("ai-on");
  panel.classList.add("open"); panel.setAttribute("aria-hidden", "false");
  $("ringCenter").setAttribute("aria-expanded", "true");
  aiLayout();
  const f = $("aiFace"); aiLook(0, -2); aiMood("happy");
  setTimeout(aiBlink, 520); setTimeout(aiBlink, 820);
  aiBlinkLoop(); aiWander();
  const fresh = !aiSessionStart || Date.now() - aiSessionStart > 20*60*1000;
  if(fresh){ aiSessionStart = Date.now(); aiRenderHistory(); aiChipsPaint(); aiThink(aiGreet, 450); }
  else { aiScroll(); setTimeout(()=>aiMood("idle"), 900); }
  if(f) f.setAttribute("tabindex", "0");
  if(window.matchMedia && window.matchMedia("(pointer:fine)").matches) setTimeout(()=>{ if(aiOpen) $("aiInput").focus(); }, 420);
}
function aiCloseUI(){
  if(!aiOpen) return;
  aiOpen = false;
  const ring = aiRing(), panel = $("aiPanel"), view = $("view-diary");
  document.body.classList.remove("ai-open");
  if(ring) ring.classList.remove("ai-on");
  if(panel){ panel.classList.remove("open", "kb"); panel.setAttribute("aria-hidden", "true"); }
  $("ringCenter").setAttribute("aria-expanded", "false");
  const inp = $("aiInput"); if(inp) inp.blur();
  aiShift = 0; if(view) view.style.setProperty("--ai-shift", "0px");
  clearTimeout(aiBlinkT); clearTimeout(aiWanderT); clearTimeout(aiMoodT);
  aiTyping(false);
  const f = $("aiFace"); if(f){ f.setAttribute("tabindex", "-1"); f.dataset.mood = "idle"; }
}
function aiTapPick(c, i){
  const f = c.list[i]; if(!f) return;
  aiUserBubble(esc(f.n));
  if(c.type==="pick" && c.purpose==="log" && aiPend && aiPend.type==="pick" && aiPend.queue[0] && aiPend.queue[0].list===c.list){
    aiThink(()=>aiPicked(f), 260);
    return;
  }
  if(c.q) aiLearn(c.q, f);
  aiThink(()=>({t:aiFoodFacts(f), cards:[aiOffer(f, c.meal)]}), 260);
}
function aiCommitCard(c, el){
  if(c.done) return;
  const act = aiDoLog(c.items, c.meal, c.ds, c.photo);
  aiLast = act; c.act = act; c.done = true;
  if(c.photo && c.photo===aiPhoto) aiPhoto = null;
  aiPaintCard(el, c);
  AIM.msgs.push({r:"a", t:"Logged "+esc(c.items.map(it=>it.f.n).join(", "))+" to "+MEAL_LABEL[c.meal]+".", at:Date.now()}); aiSaveMem();
  aiMood("happy", 1800); try{ haptic(); }catch(e){}
}
const AI_CAM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.2"/></svg>';

/* ---- wiring (elements are static HTML above the scripts) ---- */
(function(){
  const center = $("ringCenter"), face = $("aiFace"), panel = $("aiPanel");
  if(!center || !face || !panel) return;
  center.addEventListener("click", aiOpenUI);
  center.addEventListener("keydown", e=>{ if(e.key==="Enter" || e.key===" "){ e.preventDefault(); aiOpenUI(); } });
  face.addEventListener("click", e=>{ e.stopPropagation(); aiCloseUI(); });
  $("aiMini").addEventListener("click", e=>{ e.stopPropagation(); aiCloseUI(); });
  $("aiForm").addEventListener("submit", e=>{ e.preventDefault(); if(!aiBusy) aiSend($("aiInput").value); });
  $("aiCam").addEventListener("click", ()=>$("aiPhotoFile").click());
  $("aiChips").addEventListener("click", e=>{ const b = e.target.closest("button[data-v]"); if(b && !aiBusy) aiSend(b.dataset.v); });
  const inp = $("aiInput");
  inp.addEventListener("focus", ()=>{ const f = $("aiFace"); if(f && f.dataset.mood==="idle") aiMood("listen"); aiLook(0, -5); setTimeout(aiLayout, 320); });
  inp.addEventListener("blur", ()=>{
    const f = $("aiFace"); if(f && f.dataset.mood==="listen") aiMood("idle");
    /* iOS can leave the page panned up after the keyboard goes away; put it back */
    setTimeout(()=>{ if(window.scrollY) window.scrollTo(0, 0); aiLayout(); aiScroll(); }, 320);
  });
  inp.addEventListener("input", ()=>{ const f = $("aiFace"); if(f && (f.dataset.mood==="idle" || f.dataset.mood==="listen")){ aiMood("listen"); aiLook((Math.random()*2-1)*1.5, -5); } });
  $("aiPhotoFile").addEventListener("change", function(){
    const file = this.files && this.files[0]; this.value = "";
    if(!file) return;
    downscalePhoto(file, 480, url=>{
      aiPhoto = url;
      aiUserBubble('<img src="'+safeImg(url)+'" alt="Food photo">', "ai-photo");
      AIM.msgs.push({r:"u", t:"[photo]", at:Date.now()}); aiSaveMem();
      const pd = aiPend && (aiPend.type==="food" || aiPend.type==="photo") ? aiPend : null;
      aiPend = {type:"photo", meal:pd ? pd.meal : null, ds:pd ? pd.ds : viewDate()};
      aiThink(()=>({t:"Got it. What is it? Type the food (e.g. “chicken burrito bowl”) and I'll find it, or just tell me the calories (“about 650”).", mood:"happy"}), 380);
    });
  });
  $("aiMsgs").addEventListener("click", e=>{
    const b = e.target.closest("[data-act]"); if(!b) return;
    const cel = b.closest("[data-cid]"), c = cel ? aiCards.get(cel.dataset.cid) : null, act = b.dataset.act;
    if(act==="opt"){ if(!aiBusy){ const o = b.closest(".ai-opts"); if(o) o.remove(); aiSend(b.dataset.v); } return; }
    if(act==="photo"){ $("aiPhotoFile").click(); return; }
    if(act==="undo"){
      const u = aiUndo(c ? c.act : null);
      if(c && c.type==="log" && u){ c.done = false; c.act = null; aiPaintCard(cel, c); }
      else if(cel && c && c.type==="undo") cel.remove();
      aiShow({t:u || "There's nothing for me to undo.", mood:u ? "idle" : "sad"});
      return;
    }
    if(!c) return;
    if(c.type==="log" && !c.done){
      const i = +b.dataset.i;
      if(act==="inc" || act==="dec"){
        const it = c.items[i]; if(!it) return;
        const st = typeof mbStep==="function" && mbStep(it.f, it.serv)===1 ? 1 : (it.serv<1 || (act==="dec" && it.serv<=1) ? 0.25 : 0.5);
        const min = st===1 ? 1 : 0.25;
        if(act==="dec" && it.serv<=min && c.items.length>1) c.items.splice(i, 1); /* − at the smallest amount takes the food out */
        else it.serv = Math.max(min, Math.min(50, round2(it.serv + (act==="inc" ? st : -st))));
        aiPaintCard(cel, c); return;
      }
      if(act==="meal"){ c.meal = b.dataset.m; aiPaintCard(cel, c); return; }
      if(act==="add"){ aiCommitCard(c, cel); return; }
    }
    if(act==="pick"){ aiTapPick(c, +b.dataset.i); return; }
    if(act==="create"){ const q = c.q; aiPend = null; aiCloseUI(); openCustomFromSheet(aiCapName(q)); return; }
    if(act==="qadd"){ aiPend = {type:"kcal", q:c.q, meal:c.meal, ds:c.ds}; aiShow({t:"How many calories? Add protein, carbs and fat if you know them, e.g. “450, 30 g protein”.", mood:"listen"}); $("aiInput").focus(); return; }
    if(act==="go"){ aiCloseUI(); showView(b.dataset.v); return; }
  });
  /* swipe the chat box up to put it away */
  let sy = null;
  panel.querySelector(".ai-head").addEventListener("touchstart", e=>{ sy = e.touches[0].clientY; }, {passive:true});
  panel.querySelector(".ai-head").addEventListener("touchmove", e=>{ if(sy!=null && e.touches[0].clientY - sy < -40){ sy = null; aiCloseUI(); } }, {passive:true});
  /* a tap anywhere else closes it (tabs still switch) */
  document.addEventListener("click", e=>{
    if(!aiOpen) return;
    const t = e.target;
    if(!t || !t.closest || t.closest("#aiPanel") || t.closest("#aiFace") || t.closest("#ringCenter") || t.closest("#toast") || t.closest(".sheet")) return;
    if(t.closest(".tabbar")){ aiCloseUI(); return; }
    e.preventDefault(); e.stopPropagation(); aiCloseUI();
  }, true);
  document.addEventListener("keydown", e=>{ if(aiOpen && e.key==="Escape") aiCloseUI(); });
  document.addEventListener("pointermove", aiGaze, {passive:true});
  document.addEventListener("touchstart", e=>{ if(aiOpen && e.touches[0]) aiGaze(e.touches[0]); }, {passive:true});
  window.addEventListener("resize", ()=>{ if(aiOpen) aiLayout(); });
  if(window.visualViewport){
    window.visualViewport.addEventListener("resize", ()=>{ if(aiOpen){ aiLayout(); requestAnimationFrame(aiScroll); } });
    window.visualViewport.addEventListener("scroll", ()=>{ if(aiOpen) aiLayout(); });
  }
})();
