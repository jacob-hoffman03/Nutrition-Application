/* ============ SOCIAL (2026.12.06-f) ============
   Profile › Social. Two tabs:
   • Share: your progress drawn as picture cards (weight journey, your week, today, streak) in a stack
     you flip through. Send opens the phone's share sheet (Messages, WhatsApp, Mail…); Save keeps the
     card here under Saved and offers Save to Photos. Nothing leaves the phone unless you send it.
   • News: new nutrition research and news, gathered every day by a GitHub Action (tools/build_news.js)
     from ScienceDaily, Medical Xpress, the Harvard Nutrition Source and PubMed's newest trials and
     meta-analyses. The app only downloads the public feed file; nothing about you is sent. */

const SC_W = 1080, SC_H = 1350;           /* 4:5, the shape Instagram and Messages show whole */
const SC_KINDS = ["weight", "week", "today", "streak"];
const SC_TITLES = {weight:"Weight journey", week:"My week", today:"Today", streak:"Streak"};
let scDeck = [], scFront = 0;              /* the cards in the stack, which one is on top */
const scImgCache = new Map();              /* snapshot key -> PNG data URL, so redraws are free */

function scSaved(){ if(!Array.isArray(S.socialSaved)) S.socialSaved = []; return S.socialSaved; }
const scNum = v => Math.round(v).toLocaleString();
const scSign = v => (v>0 ? "+" : v<0 ? "−" : "") + Math.abs(v).toFixed(1);
const scDay = ds => new Date(ds+"T12:00:00").toLocaleDateString(undefined, {month:"short", day:"numeric"});

/* What each card shows, frozen at the moment it's made so a saved card never changes. */
function scSnap(kind){
  const td = todayStr(), pr = S.profile || {}, base = {kind, d: td, name: (pr.name || "").slice(0, 40)};
  if(kind==="weight"){
    const ws = goodWeights().good, c = wgCore(), u = wUnit();
    if(!ws.length) return null;
    const tl = typeof wTrendLine==="function" ? wTrendLine(ws) : ws;
    const recent = tl.filter(p => p.d >= addDays(td, -60)).map(p => Math.round(wDisp(p.w)*10)/10);
    const start = c.set ? c.start : ws[0].w, startD = c.set ? (c.startD || ws[0].d) : ws[0].d;
    return Object.assign(base, {u, cur: wDisp(ws[ws.length-1].w), start: wDisp(start), startD,
      goal: c.set ? wDisp(c.g) : 0, pct: c.set ? Math.round(c.pct) : -1, reached: !!c.reached, line: recent.slice(-40)});
  }
  if(kind==="week"){
    const days = [];
    for(let i=6;i>=0;i--){ const ds = addDays(td, -i), t = dayTotals(ds); days.push({ds, cal: t.foodLogged ? Math.round(t.cal) : 0, goal: Math.round(dayGoal(ds)||0), hit: dayHit(ds)}); }
    const logged = days.filter(x => x.cal>0);
    if(!logged.length) return null;
    const avg = logged.reduce((a, x) => a+x.cal, 0)/logged.length;
    return Object.assign(base, {days, avg: Math.round(avg), goal: Math.round(dayGoal(td)||0), hits: days.filter(x => x.hit).length, logged: logged.length});
  }
  if(kind==="today"){
    const t = dayTotals(td), mg = dayMacGoals(td) || {};
    if(!t.foodLogged) return null;
    return Object.assign(base, {cal: Math.round(t.cal), goal: Math.round(dayGoal(td)||0),
      mac: [["Protein", t.p, +mg.p||0], ["Carbs", t.c, +mg.c||0], ["Fat", t.f, +mg.f||0]].map(m => [m[0], Math.round(m[1]), Math.round(m[2])])});
  }
  if(kind==="streak"){
    const n = typeof streak==="function" ? streak() : 0, dots = [];
    for(let i=13;i>=0;i--){ const ds = addDays(td, -i); dots.push(dayHasData(S.days[ds]) ? 1 : 0); }
    if(!n && !dots.some(Boolean)) return null;
    return Object.assign(base, {n, medals: Object.keys(medalCase()).length, medalsAll: MDEF.length, dots});
  }
  return null;
}
const scKey = s => JSON.stringify(s) + "|" + scTheme().a;

function scTheme(){
  const cs = getComputedStyle(document.documentElement);
  const a = (cs.getPropertyValue("--acc") || "").trim() || "#5b5bf0";
  const b = (cs.getPropertyValue("--acc-deep") || "").trim() || "#4a4ad6";
  return {a, b};
}

/* Draw one card. Returns a canvas, or null where canvas isn't available (old browsers, tests). */
function scDraw(s){
  if(!s) return null;
  const cv = document.createElement("canvas"); cv.width = SC_W; cv.height = SC_H;
  let g; try{ g = cv.getContext("2d"); }catch(e){ g = null; }
  if(!g) return null;
  const th = scTheme(), F = (w, px) => w+" "+px+"px Poppins, -apple-system, 'SF Pro Text', sans-serif";
  const W = "#ffffff", soft = "rgba(255,255,255,.72)", faint = "rgba(255,255,255,.16)";
  /* background: the theme colour, with two soft circles for depth */
  const bg = g.createLinearGradient(0, 0, SC_W*0.4, SC_H); bg.addColorStop(0, th.a); bg.addColorStop(1, th.b);
  g.fillStyle = bg; g.fillRect(0, 0, SC_W, SC_H);
  g.fillStyle = "rgba(255,255,255,.07)"; g.beginPath(); g.arc(SC_W-80, 170, 330, 0, Math.PI*2); g.fill();
  g.beginPath(); g.arc(-60, SC_H-120, 260, 0, Math.PI*2); g.fill();
  const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x+r, y); g.arcTo(x+w, y, x+w, y+h, r); g.arcTo(x+w, y+h, x, y+h, r); g.arcTo(x, y+h, x, y, r); g.arcTo(x, y, x+w, y, r); g.closePath(); };
  const bar = (x, y, w, h, p, col) => { rr(x, y, w, h, h/2); g.fillStyle = faint; g.fill(); if(p>0){ rr(x, y, Math.max(h, w*Math.min(1, p)), h, h/2); g.fillStyle = col || W; g.fill(); } };
  g.textBaseline = "alphabetic";
  /* header */
  g.fillStyle = soft; g.font = F(700, 34); g.textAlign = "left"; g.fillText("F U E L", 90, 130);
  g.textAlign = "right"; g.font = F(500, 34); g.fillText(new Date(s.d+"T12:00:00").toLocaleDateString(undefined, {month:"short", day:"numeric", year:"numeric"}), SC_W-90, 130);
  g.textAlign = "left"; g.fillStyle = W; g.font = F(700, 72); g.fillText(SC_TITLES[s.kind], 90, 290);
  /* the big number and its line */
  const big = (num, unit, sub) => {
    g.fillStyle = W; g.font = F(700, 230); g.fillText(num, 82, 560);
    const nw = g.measureText(num).width;
    if(unit){ g.font = F(600, 72); g.fillStyle = soft; g.fillText(unit, 82+nw+22, 560); }
    g.font = F(500, 48); g.fillStyle = soft; g.fillText(sub, 90, 650);
  };
  const panel = () => { rr(70, 730, SC_W-140, 470, 48); g.fillStyle = "rgba(255,255,255,.12)"; g.fill(); };
  if(s.kind==="weight"){
    const ch = s.cur - s.start;
    big(s.cur.toFixed(1), s.u, Math.abs(ch)<0.05 ? "Holding steady since "+scDay(s.startD) : scSign(ch)+" "+s.u+" since "+scDay(s.startD));
    panel();
    const L = s.line.length>1 ? s.line : [s.cur, s.cur], lo = Math.min.apply(null, L), hi = Math.max.apply(null, L), span = Math.max(0.5, hi-lo);
    const X = i => 130 + i*(SC_W-260)/(L.length-1), Y = v => 1000 - (v-lo)/span*190;
    const fill = g.createLinearGradient(0, 800, 0, 1010); fill.addColorStop(0, "rgba(255,255,255,.32)"); fill.addColorStop(1, "rgba(255,255,255,0)");
    g.beginPath(); L.forEach((v, i) => i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v))); g.lineTo(X(L.length-1), 1010); g.lineTo(X(0), 1010); g.closePath(); g.fillStyle = fill; g.fill();
    g.beginPath(); L.forEach((v, i) => i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v))); g.strokeStyle = W; g.lineWidth = 9; g.lineJoin = g.lineCap = "round"; g.stroke();
    g.beginPath(); g.arc(X(L.length-1), Y(L[L.length-1]), 15, 0, Math.PI*2); g.fillStyle = W; g.fill();
    if(s.pct>=0){
      bar(130, 1080, SC_W-260, 26, s.pct/100);
      g.font = F(600, 38); g.fillStyle = W; g.textAlign = "left"; g.fillText(s.reached ? "Goal reached!" : s.pct+"% to "+s.goal.toFixed(1)+" "+s.u, 130, 1160);
    } else { g.font = F(600, 38); g.fillStyle = soft; g.fillText("Last "+(s.line.length)+" weigh-ins, trend line", 130, 1120); }
  }
  if(s.kind==="week"){
    big(scNum(s.avg), "kcal", "a day on average"+(s.goal>0 ? " · goal "+scNum(s.goal) : ""));
    panel();
    const mx = Math.max.apply(null, s.days.map(x => Math.max(x.cal, x.goal)).concat([1]));
    const cw = (SC_W-260)/7, H = 280, base = 1080;
    s.days.forEach((x, i) => {
      const bx = 130 + i*cw + cw*0.18, bw = cw*0.64, h = Math.max(x.cal>0 ? 14 : 0, x.cal/mx*H);
      rr(bx, base-H, bw, H, 22); g.fillStyle = "rgba(255,255,255,.1)"; g.fill();
      if(h>0){ rr(bx, base-h, bw, h, Math.min(22, h/2)); g.fillStyle = x.hit ? W : "rgba(255,255,255,.55)"; g.fill(); }
      g.font = F(600, 34); g.fillStyle = soft; g.textAlign = "center";
      g.fillText(new Date(x.ds+"T12:00:00").toLocaleDateString(undefined, {weekday:"narrow"}), bx+bw/2, base+56);
    });
    if(s.goal>0){ const gy = base - s.goal/mx*H; g.setLineDash([14, 12]); g.beginPath(); g.moveTo(120, gy); g.lineTo(SC_W-120, gy); g.strokeStyle = "rgba(255,255,255,.7)"; g.lineWidth = 4; g.stroke(); g.setLineDash([]); }
    g.textAlign = "left"; g.font = F(600, 38); g.fillStyle = W; g.fillText(s.hits+" of 7 days on target · "+s.logged+" logged", 130, 1170);
  }
  if(s.kind==="today"){
    big(scNum(s.cal), "kcal", s.goal>0 ? "of "+scNum(s.goal)+" today" : "eaten today");
    panel();
    s.mac.forEach((m, i) => {
      const y = 830 + i*120;
      g.textAlign = "left"; g.font = F(600, 40); g.fillStyle = W; g.fillText(m[0], 130, y);
      g.textAlign = "right"; g.font = F(500, 38); g.fillStyle = soft; g.fillText(m[1]+(m[2]>0 ? " / "+m[2] : "")+" g", SC_W-130, y);
      bar(130, y+24, SC_W-260, 24, m[2]>0 ? m[1]/m[2] : 0);
    });
    g.textAlign = "left";
  }
  if(s.kind==="streak"){
    big(String(s.n), s.n===1 ? "day" : "days", "logged in a row");
    panel();
    const dw = (SC_W-260)/7;
    s.dots.forEach((on, i) => {
      const x = 130 + (i%7)*dw + dw/2, y = 850 + Math.floor(i/7)*120;
      g.beginPath(); g.arc(x, y, 40, 0, Math.PI*2); g.fillStyle = on ? W : "rgba(255,255,255,.14)"; g.fill();
    });
    g.textAlign = "left"; g.font = F(600, 40); g.fillStyle = W; g.fillText(s.medals+" of "+s.medalsAll+" medals collected", 130, 1130);
    g.font = F(500, 34); g.fillStyle = soft; g.fillText("Last 14 days", 130, 1180);
  }
  /* footer */
  g.textAlign = "left"; g.font = F(600, 36); g.fillStyle = soft; g.fillText(s.name ? s.name : "", 90, SC_H-80);
  g.textAlign = "right"; g.fillText("Made with Fuel", SC_W-90, SC_H-80);
  return cv;
}
function scImage(s){
  const k = scKey(s);
  if(scImgCache.has(k)) return scImgCache.get(k);
  const cv = scDraw(s); let url = "";
  try{ url = cv ? cv.toDataURL("image/png") : ""; }catch(e){ url = ""; }
  if(url){ if(scImgCache.size > 40) scImgCache.delete(scImgCache.keys().next().value); scImgCache.set(k, url); }
  return url;
}
function scCardHTML(s, i){
  const url = scImage(s);
  return url ? `<img src="${url}" alt="${esc(SC_TITLES[s.kind])} card" draggable="false">`
    : `<div class="sc-fallback"><b>${esc(SC_TITLES[s.kind])}</b><span>${esc(scDay(s.d))}</span></div>`;
}

/* ---- the stack ---- */
function renderSocialShare(){
  scDeck = SC_KINDS.map(scSnap).filter(Boolean);
  if(scFront >= scDeck.length) scFront = 0;
  const deck = document.getElementById("scDeck"), act = document.getElementById("scActions"), empty = document.getElementById("scEmpty");
  if(!deck) return;
  empty.hidden = !!scDeck.length; deck.hidden = act.hidden = !scDeck.length;
  deck.innerHTML = scDeck.map((s, i) => `<button type="button" class="sc-card" data-i="${i}" aria-label="${esc(SC_TITLES[s.kind])} card. Tap for the next card">${scCardHTML(s, i)}</button>`).join("");
  scLayout();
  renderSocialSaved();
}
function scLayout(){
  const deck = document.getElementById("scDeck"); if(!deck) return;
  const n = scDeck.length;
  deck.querySelectorAll(".sc-card").forEach(el => {
    const i = +el.dataset.i, pos = (i - scFront + n) % n;   /* 0 = on top */
    el.style.zIndex = String(10 - pos);
    el.style.transform = pos===0 ? "" : `translateY(${pos*16}px) scale(${1 - pos*0.055}) rotate(${pos%2 ? 2.2 : -2.2}deg)`;
    el.style.opacity = pos > 2 ? "0" : "1";
    el.setAttribute("aria-hidden", pos===0 ? "false" : "true");
    el.tabIndex = pos===0 ? 0 : -1;
  });
  const dots = document.getElementById("scDots");
  if(dots) dots.innerHTML = scDeck.map((s, i) => `<i class="${i===scFront ? "on" : ""}"></i>`).join("");
  const lbl = document.getElementById("scWhich"); if(lbl && scDeck[scFront]) lbl.textContent = SC_TITLES[scDeck[scFront].kind];
}
function scFlip(dir){
  if(scDeck.length < 2) return;
  scFront = (scFront + (dir || 1) + scDeck.length) % scDeck.length;
  scLayout(); haptic();
}

/* ---- share and save ---- */
function scBlob(s){
  return new Promise(res => {
    const cv = scDraw(s); if(!cv) return res(null);
    try{ cv.toBlob(b => res(b), "image/png"); }catch(e){ res(null); }
  });
}
async function scSend(s, saveOnly){
  if(!s) return;
  const blob = await scBlob(s);
  if(!blob){ showToast("This browser can't make the picture"); return; }
  const name = "fuel-"+s.kind+"-"+s.d+".png";
  let file = null; try{ file = new File([blob], name, {type:"image/png"}); }catch(e){}
  const data = saveOnly ? {files:[file]} : {files:[file], title:"My progress", text: SC_TITLES[s.kind]+" · made with Fuel"};
  if(file && navigator.canShare && navigator.canShare({files:[file]}) && navigator.share){
    try{ await navigator.share(data); }catch(e){ /* closed the sheet: nothing to do */ }
    return;
  }
  /* no share sheet (desktop browsers): download the picture instead */
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function scSave(s){
  if(!s) return;
  const list = scSaved();
  const dup = list.find(x => JSON.stringify(x.snap) === JSON.stringify(s));
  if(dup){ showToast("Already in Saved"); return; }
  list.unshift({id: Date.now().toString(36)+Math.random().toString(36).slice(2, 6), at: new Date().toISOString(), snap: s});
  if(list.length > 40) list.length = 40;
  save(); renderSocialSaved(); haptic();
  showToast("Saved", "Save to Photos", () => scSend(s, true));
}
function renderSocialSaved(){
  const box = document.getElementById("scSaved"), wrap = document.getElementById("scSavedWrap"); if(!box) return;
  const list = scSaved().filter(x => x && x.snap && SC_TITLES[x.snap.kind]);
  wrap.hidden = !list.length;
  const n = document.getElementById("scSavedN"); if(n) n.textContent = list.length ? String(list.length) : "";
  box.innerHTML = list.map(x => {
    const url = scImage(x.snap);
    return `<div class="sc-saved" data-id="${esc(x.id)}">
      ${url ? `<img src="${url}" alt="">` : `<div class="sc-thumbfb"></div>`}
      <div class="sc-sv-tx"><b>${esc(SC_TITLES[x.snap.kind])}</b><span>${esc(scDay(x.snap.d))}</span></div>
      <button type="button" class="sc-sv-send" data-sact="send" aria-label="Send ${esc(SC_TITLES[x.snap.kind])} card">Send</button>
      <button type="button" class="sc-sv-del" data-sact="del" aria-label="Delete ${esc(SC_TITLES[x.snap.kind])} card">×</button>
    </div>`;
  }).join("");
  const row = document.getElementById("socialRowVal"); if(row) row.textContent = list.length ? list.length+" saved" : "";
}

/* ---- news ---- */
const NEWS_LIVE = "https://raw.githubusercontent.com/jacob-hoffman03/Nutrition-Application/news/news.json";
const NEWS_BUNDLED = "data/news.json";
const NEWS_KEY = "fuel.news.v1";
let newsFilter = "all", newsLoading = false;
function newsCache(){ try{ const o = JSON.parse(localStorage.getItem(NEWS_KEY) || "null"); return o && o.data && Array.isArray(o.data.items) ? o : null; }catch(e){ return null; } }
function newsClean(d){
  if(!d || !Array.isArray(d.items)) return null;
  const items = d.items.filter(x => x && typeof x.t==="string" && /^https:\/\//.test(x.u || "") && !isNaN(Date.parse(x.d))).slice(0, 120)
    .map(x => ({t: x.t.slice(0, 240), u: x.u, s: String(x.s || "").slice(0, 60), d: x.d, x: String(x.x || "").slice(0, 400), k: x.k==="research" ? "research" : "news", tag: String(x.tag || "").slice(0, 40)}));
  return {updated: isNaN(Date.parse(d.updated)) ? "" : d.updated, items};
}
async function newsGet(url){
  const r = await fetch(url, {cache: "no-cache"});
  if(!r.ok) throw new Error(String(r.status));
  return newsClean(await r.json());
}
async function newsLoad(force){
  const c = newsCache();
  if(!force && c && Date.now() - c.at < 6*3600e3) return c.data;
  if(newsLoading || typeof fetch!=="function") return c ? c.data : null;
  newsLoading = true; paintNewsStatus();
  try{
    const got = await Promise.allSettled([newsGet(NEWS_LIVE), newsGet(NEWS_BUNDLED)]);
    const ok = got.filter(g => g.status==="fulfilled" && g.value).map(g => g.value)
      .sort((a, b) => (Date.parse(b.updated) || 0) - (Date.parse(a.updated) || 0));
    if(ok.length){ try{ localStorage.setItem(NEWS_KEY, JSON.stringify({at: Date.now(), data: ok[0]})); }catch(e){} return ok[0]; }
    return c ? c.data : null;
  } finally { newsLoading = false; }
}
function newsAgo(iso){
  const t = Date.parse(iso); if(!t) return "";
  const days = Math.floor((Date.now() - t)/864e5);
  return days<=0 ? "today" : days===1 ? "yesterday" : days<7 ? days+" days ago" : new Date(t).toLocaleDateString(undefined, {month:"short", day:"numeric"});
}
function paintNewsStatus(data){
  const st = document.getElementById("newsStatus"); if(!st) return;
  if(newsLoading && !data){ st.textContent = "Loading the latest…"; return; }
  st.textContent = data && data.updated ? "Updated "+newsAgo(data.updated)+" · new every day" : "Couldn't load the news. Check your connection and tap Refresh.";
}
function renderNewsList(data){
  const box = document.getElementById("newsList"); if(!box) return;
  paintNewsStatus(data);
  if(!data){ box.innerHTML = ""; return; }
  const wk = Date.now() - 7*864e5;
  const items = data.items.filter(x => newsFilter==="all" || x.k===newsFilter).sort((a, b) => Date.parse(b.d) - Date.parse(a.d));
  const fresh = items.filter(x => Date.parse(x.d) >= wk), older = items.filter(x => Date.parse(x.d) < wk).slice(0, 20);
  const row = x => `<a class="nw-item" href="${esc(x.u)}" target="_blank" rel="noopener noreferrer">
      <span class="nw-meta"><span class="nw-src ${x.k}">${esc(x.k==="research" ? (x.tag || "Study") : x.s)}</span><span>${esc(x.k==="research" ? x.s : "")}${x.k==="research" ? " · " : ""}${esc(newsAgo(x.d))}</span></span>
      <b>${esc(x.t)}</b>${x.x ? `<span class="nw-sum">${esc(x.x)}</span>` : ""}</a>`;
  box.innerHTML = (fresh.length ? `<div class="pfsec">This week</div><div class="card nw-card">${fresh.map(row).join("")}</div>` : `<div class="hint nw-none">Nothing new this week yet.</div>`)
    + (older.length ? `<div class="pfsec">Earlier</div><div class="card nw-card">${older.map(row).join("")}</div>` : "");
  const n = document.getElementById("socTabNewsN"); if(n) n.textContent = String(data.items.filter(x => Date.parse(x.d) >= wk).length);
}
function renderSocialNews(force){
  const c = newsCache();
  renderNewsList(c ? c.data : null);
  newsLoad(force).then(d => { if(d) renderNewsList(d); else paintNewsStatus(null); }).catch(() => paintNewsStatus(c ? c.data : null));
}

/* ---- page ---- */
function renderSocial(){
  const root = document.getElementById("view-social"); if(!root) return;
  vtabSet(root, VTAB_CUR[root.id] || "share");
  renderSocialShare();
  const sn = document.getElementById("socTabShareN"); if(sn) sn.textContent = String(scDeck.length);
  /* the network is only used once you open News (the app makes no requests otherwise) */
  if(root.dataset.vtab==="news") renderSocialNews(false);
  else { const c = newsCache(); if(c) renderNewsList(c.data); }
}
(function(){
  const $ = id => document.getElementById(id);
  if(!$("view-social")) return;
  $("socialRow").onclick = () => showView("social");
  $("socialBack").onclick = () => showView(viewReturn);
  const deck = $("scDeck");
  deck.addEventListener("click", e => { if(e.target.closest(".sc-card")) scFlip(1); });
  deck.addEventListener("keydown", e => { if(e.key==="ArrowRight"){ scFlip(1); e.preventDefault(); } if(e.key==="ArrowLeft"){ scFlip(-1); e.preventDefault(); } });
  let sx = null;
  deck.addEventListener("touchstart", e => { sx = e.touches[0].clientX; }, {passive:true});
  deck.addEventListener("touchend", e => { if(sx==null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if(Math.abs(dx) > 40){ scFlip(dx<0 ? 1 : -1); e.preventDefault(); } });
  $("scSend").onclick = () => scSend(scDeck[scFront]);
  $("scSave").onclick = () => scSave(scDeck[scFront]);
  $("scSaved").addEventListener("click", e => {
    const b = e.target.closest("[data-sact]"); if(!b) return;
    const id = b.closest(".sc-saved").dataset.id, list = scSaved(), i = list.findIndex(x => x.id===id); if(i<0) return;
    if(b.dataset.sact==="send") scSend(list[i].snap);
    else { const gone = list.splice(i, 1)[0]; save(); renderSocialSaved(); showToast("Card deleted", "Undo", () => { scSaved().splice(Math.min(i, scSaved().length), 0, gone); save(); renderSocialSaved(); }); }
  });
  $("newsFilter").addEventListener("click", e => {
    const b = e.target.closest("[data-nf]"); if(!b) return;
    newsFilter = b.dataset.nf;
    $("newsFilter").querySelectorAll("[data-nf]").forEach(x => { const on = x===b; x.classList.toggle("sel", on); x.setAttribute("aria-pressed", on); });
    const c = newsCache(); renderNewsList(c ? c.data : null);
  });
  $("newsRefresh").onclick = () => renderSocialNews(true);
  $("socTabs").addEventListener("click", e => { const b = e.target.closest("[data-vtab]"); if(b && b.dataset.vtab==="news") renderSocialNews(false); });
  renderSocialSaved();
})();
