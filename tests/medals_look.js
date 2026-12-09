/* Fuel 2026.12.03-d: medals keep every goal and get the app's current look.
   1. The catalog: every medal has a metal (Common bronze … Legendary obsidian).
   2. Art: an earned medal is a seal in its metal; the metals are defined once for the page and
      no medal carries ids of its own; an unearned one is a socket whose ring shows only with
      progress and never fills before the medal is yours; glyphs follow currentColor.
   3. Progress text: counts read "3 of 5 foods", percents "25% of 50%", water "18 oz of 64 oz"; a percent medal's sheet
      shows where you are against what it needs; an empty bar has no nub.
   4. The Medals page: the theme card holds today's three and the crown row, then the stat
      squares, Next up and a case with every medal; goals wrap to two lines.
   5. Every medal's sheet opens cleanly; a family shows its tier ladder and a tier opens.
   6. The pop-up names the medal and its rarity and tells a screen reader; the diary strip
      says how many of today's three are done. */
const fs = require("fs"), path = require("path");
const { JSDOM } = require("jsdom");
const H = require("./_harness"), html = H.appHtml();
const css = fs.readFileSync(path.join(H.ROOT, "styles.css"), "utf8");

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 80));

(async () => {
  const errors = [];
  const dom = new JSDOM(html, {
    url: "https://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) {
      w.addEventListener("error", e => errors.push(String(e.message)));
      w.localStorage.setItem("fuel.flags.v1", JSON.stringify({ zeroReset: 1, calcNet: 1, snap1: 1, liq1: 1 }));
    }
  });
  const w = dom.window, d = w.document;
  await tick();
  const ev = x => w.eval(x), $ = id => d.getElementById(id), J = x => JSON.parse(ev("JSON.stringify(" + x + ")"));
  ev(`S.customFoods.push({n:"Meal", s:"1 plate", g:400, cal:600, p:40, c:60, f:20, nutrs:[], kind:"food"});
    S.goals.maintenance = 2400; S.goals.surplus = 0; S.goals.protein = 150; S.days = {}; S.weights = []; S.medalCase = {}; save();`);
  const log = ds => ev(`(()=>{ const k=${JSON.stringify(ds)}||todayStr(); if(!S.days[k]) S.days[k]=emptyDay(); const e=snapEntry(findFood("Meal"), 1); e.t=Date.now(); S.days[k].meals.lunch.push(e); save(); })()`);
  for (let i = 1; i <= 27; i++) log(ev(`addDays(todayStr(),-${i})`));
  log();
  ev(`["logstreak-3","logstreak-7","logstreak-14"].forEach(awardMedal)`);
  /* today's three, pinned so the test doesn't depend on the date: an easy count, a percent, an empty percent */
  ev(`window.__dm = dailyMedals; dailyMedals = () => ["variety-5","cal-50","water-150"].map(id=>MDEF.find(m=>m.id===id));`);

  console.log("catalog and art");
  ok(ev("MDEF.length") >= 100 && ev("new Set(MDEF.map(m=>m.id)).size") === ev("MDEF.length"), "100+ medals, ids unique (" + ev("MDEF.length") + ")");
  ok(ev("RORDER.join()") === "common,uncommon,rare,epic,legendary" && ev("RORDER.map(k=>RARITY[k].metal).join()") === "Bronze,Silver,Gold,Amethyst,Obsidian", "five rarities, each a metal");
  ok(ev("MDEF.every(m=>RARITY[m.rarity] && GLYPHS[m.icon])"), "every medal has a metal and a glyph");
  const art = J(`MDEF.map(m=>[medalArt(m,true), medalArt(m,false,{pct:.5}), medalArt(m,false), medalArt(m,false,{pct:1})])`);
  ok(art.every(([a], i) => a.includes(`url(#mr-${J("MDEF[" + i + "].rarity")})`) && /url\(#mf-/.test(a) && /class="m-gl"/.test(a)), "an earned medal is a seal in its own metal with a glyph");
  ok(art.every(([, b, c]) => /mart off/.test(b) && /m-prog/.test(b) && /mart off/.test(c) && !/m-prog/.test(c)), "an unearned medal is a socket; its ring shows only with progress");
  const full = J(`2*Math.PI*22.2`), dash = art.map(a => +((a[3].match(/stroke-dasharray="([\d.]+)/) || [])[1]));
  ok(dash.every(v => v > 0 && v < full), "the ring never closes before the medal is yours");
  ok(!art.some(a => a.some(s => /NaN|undefined/.test(s))), "no NaN or undefined in any medal");
  ok(!art.some(a => a.some(s => / id="/.test(s))), "a medal carries no ids of its own");
  ok(d.querySelectorAll("#mDefs").length === 1 && ev(`RORDER.every(k=>document.getElementById("mr-"+k) && document.getElementById("mf-"+k))`), "the metals are defined once for the page");
  ok($("mr-legendary").querySelectorAll("stop").length === 4, "Legendary's rim is a prism");
  ok(!/stroke="#fff"/.test(ev("Object.values(GLYPHS).join('')")), "glyphs follow currentColor (an unearned glyph no longer vanishes)");

  console.log("progress text");
  ok(ev(`medalProgTxt({fam:"variety"},{v:3,t:5})`) === "3 of 5 foods", "a count: 3 of 5 foods");
  ok(ev(`medalProgTxt({fam:"cal"},{v:25,t:50})`) === "25% of 50%", "a percent: 25% of 50%");
  ok(ev(`medalProgTxt({fam:"sugar-1"},{v:12,t:15,invert:true})`) === "12 g so far, under 15 g", "a cap: 12 g so far, under 15 g");
  ok(ev(`medalProgTxt({fam:"logstreak"},{v:40,t:30})`) === "30 of 30 days", "never past the goal");
  const water = ev(`medalCardHTML(MDEF.find(m=>m.id==="water-150"), false)`);
  ok(/width:0%/.test(water) && /0 oz of [\d,.]+ oz/.test(water), "an empty bar has no nub, and water reads in your units: " + (water.match(/<em>[^<]*/) || [""])[0]);

  console.log("medals page");
  ev(`showView("medals")`); await tick();
  ok($("mMedals").querySelectorAll(".medal.mtm").length === 3, "the theme card holds today's three");
  ok($("mTodayN").textContent === "0 of 3", "the card counts them: " + $("mTodayN").textContent);
  const tm = [...$("mMedals").querySelectorAll(".mtm small")].map(s => s.textContent);
  ok(tm[0] === "1 of 5 foods" && tm[1] === Math.round(ev("mCalPct(todayStr())")) + "% of 50%" && /^0 oz of [\d,.]+ oz$/.test(tm[2]), "each shows how far along (water in oz, not \"0% of 150%\"): " + tm.join(" · "));
  ok($("mMedals").querySelectorAll(".m-prog").length === 2, "rings fill for the two in progress, not the empty one");
  ok(/Daily Crown/.test($("mMedalHint").textContent), "the crown row: " + $("mMedalHint").textContent.trim().slice(0, 40));
  ok($("mStats").querySelectorAll(".wosq").length === 4 && /Collected/i.test($("mStats").textContent), "four stat squares");
  const next = $("mNext").textContent;
  ok($("mNext").querySelectorAll(".mdcard").length >= 1 && /28 of 30 days/.test(next) && !$("mNextCard").hidden, "Next up shows the nearest tier: 28 of 30 days");
  ok(d.querySelectorAll("#mCaseGroups .mcell").length === ev("caseMedals().length") && ev("caseMedals().length") === ev("MDEF.length") - (ev("medalEarned('legacy-crown')") ? 0 : 1), "the case shows every medal you can hold");
  ok(!d.querySelector('#mCaseGroups [data-m="legacy-crown"]') || ev("medalEarned('legacy-crown')"), "the old system's crown shows only to those who carried it over");
  const got = ev("MDEF.filter(m=>medalEarned(m.id)).length");
  ok(got > 0 && d.querySelectorAll("#mCaseGroups .mcell.on").length === got, "earned medals are the bright ones (" + got + ")");
  ok(/\.mcell small\{[^}]*-webkit-line-clamp:2/.test(css) && !/\.mcell small\{[^}]*nowrap/.test(css), "goals wrap to two lines instead of cutting off");

  console.log("sheets");
  const bad = J(`MDEF.filter(m=>{ openMedalDetail(m.id); const b=document.getElementById("infoBody");
      return !(document.getElementById("infoTitle").textContent===m.name && b.querySelector(".mdhero .mart") && b.querySelectorAll(".wosq").length>=2)
        || /NaN|undefined|null%/.test(b.innerHTML); }).map(m=>m.id)`);
  ok(bad.length === 0, "every medal's sheet opens cleanly" + (bad.length ? ": " + bad.join(", ") : ""));
  ev(`openMedalDetail("logstreak-30")`);
  const tiers = [...d.querySelectorAll("#infoBody .mtier")];
  ok(tiers.length === 8 && tiers.filter(t => t.classList.contains("on")).length === 3 && d.querySelector("#infoBody .mtier.cur").dataset.mid === "logstreak-30", "On a Roll's ladder: 8 tiers, 3 earned, 30-day open");
  ok(/28 of 30 days/.test($("infoBody").textContent) && /So far/i.test($("infoBody").textContent), "a lifetime medal shows how far you are");
  d.querySelector('#infoBody .mtier[data-mid="logstreak-60"]').click();
  ok(d.querySelector("#infoBody .mtier.cur").dataset.mid === "logstreak-60" && /60-day/.test($("infoBody").textContent), "tapping a tier opens that tier");
  ev(`openMedalDetail("cal-50")`);
  const sq = [...d.querySelectorAll("#infoBody .wosq")][0].textContent;
  ok(new RegExp("Today\\s*" + Math.round(ev("mCalPct(todayStr())")) + "%").test(sq) && /it needs 50%/.test(sq), "a percent medal: where you are against what it needs");
  ev(`openDailySheet()`);
  ok(d.querySelectorAll("#infoBody .mdcard").length === 4 && $("openCaseBtn"), "today's sheet: three cards, the crown and the case button");
  const info = ev(`infoContent("medals")`), infoTxt = typeof info === "string" ? info : JSON.stringify(info);
  ok(/bronze/.test(infoTxt) && /obsidian/.test(infoTxt) && /Kivetz/.test(infoTxt), "the info sheet explains the metals and cites its research");

  console.log("toast and strip");
  ev(`medalToast([MDEF.find(m=>m.id==="water-150")])`);
  const vis = () => $("medalLive").querySelector(".mt-txt").textContent;
  ok($("medalToast").dataset.r === "epic" && $("medalToast").classList.contains("show") && /Hydrated/.test(vis()) && /Epic/.test(vis()), "the toast names the medal and its rarity");
  ok(/Medal earned: Hydrated, Epic/.test($("medalLive").querySelector(".sr-only").textContent) && $("medalLive").getAttribute("role") === "status", "and tells a screen reader (role=status)");
  ev(`medalToast([MDEF.find(m=>m.id==="crown")])`);
  ok(/All three today/.test(vis()) && /Daily Crown/.test(vis()) && /Daily Crown earned/.test($("medalLive").textContent), "the crown leads the toast it joins");
  ok(/and Hydrated/.test(vis()), "the medal already showing stays in it: " + vis());
  $("mtX").click(); await tick(400);
  ok(!$("medalToast").classList.contains("show") && $("medalLive").innerHTML === "" && $("mtX").hidden, "× puts it away");
  ev(`renderProfileStrip()`);
  ok($("pMedalSub").textContent === "Today's medals · 0 of 3" && $("pMedals").querySelectorAll(".medal").length === 3, "the diary strip: " + $("pMedalSub").textContent);

  ev(`dailyMedals = window.__dm`);
  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
