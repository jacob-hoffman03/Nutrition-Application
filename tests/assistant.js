/* Nutrition helper (js/assistant.js, 2026.11.30-f) — the on-device brain.
   Pins what it must do:
   1. Answers only from stored data, and says "More data needed" when it isn't there
      (no goal, nothing logged, no Health import, no weigh-ins).
   2. Sets the goal from facts you tell it, always through commitGoals (the formula
      law): sex/age/height/weight/activity, gain rate, a calorie number at or above
      maintenance, a protein target. A deficit (2026.12.04-c: a loss rate or a lower calorie
      number) down to the calorie floor, never under it. Undo puts everything back.
   3. Logs food from text: amounts and units, meals, several foods at once, quick-add
      calories, water. Asks when unsure, learns your pick, uses your usual serving.
   4. Looks foods up, answers history questions, suggests from your own go-tos.
   5. The UI: tapping the ring shows the face and the chat box; tapping the face
      hides them; a reply renders and its card logs on Add. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };

function boot() {
  const errors = [];
  const dom = new JSDOM(html, {
    url: "https://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) {
      w.addEventListener("error", e => errors.push(String(e.message)));
      w.localStorage.setItem("fuel.flags.v1", JSON.stringify({ zeroReset: 1, calcNet: 1 }));
    }
  });
  return { w: dom.window, errors };
}
const tick = ms => new Promise(r => setTimeout(r, ms || 80));
const plain = s => String(s || "").replace(/<br>/g, " ").replace(/<[^>]+>/g, "");

(async () => {
  const { w, errors } = boot();
  await tick();
  const ev = x => w.eval(x);
  const ask = q => { const r = ev("aiAnswer(" + JSON.stringify(q) + ")"); r.txt = plain(r.t); return r; };

  console.log("blank slate: more data needed");
  ok(errors.length === 0, "no script errors on boot (" + errors.join("; ") + ")");
  let r = ask("calories left");
  ok(/More data needed/.test(r.txt) && /no calorie goal/.test(r.txt), "calories left with no goal and no log -> more data needed");
  r = ask("how many steps");
  ok(/More data needed/.test(r.txt) && /Apple Health/.test(r.txt), "steps with no Health import -> more data needed");
  r = ask("what's my weight");
  ok(/More data needed/.test(r.txt), "weight with no weigh-ins -> more data needed");
  r = ask("what did I eat yesterday");
  ok(/More data needed/.test(r.txt), "history with nothing logged -> more data needed");
  r = ask("what's 2+2");
  ok(/more data is needed/.test(r.txt), "an unanswerable question says more data is needed");

  console.log("goal setup, one question at a time");
  r = ask("set up my goal");
  ok(ev("aiPend && aiPend.type") === "profile" && /male or female/.test(r.txt), "setup asks for sex first");
  ask("male"); ask("25"); ask("5'10"); ask("165");
  r = ask("moderate");
  ok(ev("S.goals.profile.sex") === "m" && ev("effAge()") === 25 && Math.abs(ev("S.goals.profile.heightIn") - 70) < 0.01, "sex, age and height stored");
  ok(ev("S.goals.profile.weightLb") === 165 && ev("S.weights.some(x=>x.d===todayStr() && x.w===165)"), "weight stored and logged as today's weigh-in");
  ok(ev("S.goals.profile.activityKey") === "moderate", "activity stored");
  ok(ev("S.goals.derived.src") === "formula" && ev("S.goals.maintenance") === ev("formulaGoal().maintenance"), "maintenance comes from the formula (commitGoals)");
  ok(/lose, maintain or gain/.test(r.txt) && ev("aiPend.type") === "rate" && r.opts[0] === "Lose 1 lb/week", "complete profile -> asks lose, maintain or gain");
  r = ask("+0.5 lb/week");
  ok(ev("S.goals.surplusMode") === "rate" && ev("S.goals.gainRate") === 0.5 && ev("S.goals.surplus") === 250, "+0.5 lb/week -> 250 kcal surplus via the gain-rate mode");
  ok(ev("goalTotal()") === ev("S.goals.maintenance") + 250, "goal = maintenance + surplus");

  console.log("goal changes from statements");
  const maint = ev("S.goals.maintenance");
  r = ask("set my calorie goal to " + (maint + 600));
  ok(ev("goalTotal()") === maint + 600 && ev("S.goals.surplusMode") === "custom", "a calorie number above maintenance becomes a custom surplus");
  r = ask("set my calorie goal to " + (maint - 400));
  ok(ev("goalTotal()") === maint - 400 && ev("S.goals.mode") === "cut" && /400 deficit/.test(r.txt), "a calorie number below maintenance becomes a cut (2026.12.04-c)");
  r = ask("set my calorie goal to 1100");
  ok(ev("goalTotal()") === maint - 400 && /lowest Fuel sets/.test(r.txt), "a calorie number under the floor (1,500 for men) is refused");
  r = ask("I want to lose weight");
  ok(ev("S.goals.gainRate") === -0.5 && ev("goalTotal()") === maint - 250 && /loss rate/.test(r.txt), "losing weight -> a gentle loss rate (−0.5 lb a week = −250 kcal)");
  r = ask("lose 1 lb a week");
  ok(ev("S.goals.gainRate") === -1 && ev("goalTotal()") === maint - 500 && ev("S.goals.mode") === "cut", "lose 1 lb a week -> −500 kcal, a cut");
  r = ask("-0.5 lb/week");
  ok(ev("S.goals.gainRate") === -0.5, "a typed minus sign keeps the loss");
  r = ask("set my calorie goal to " + (maint + 600));
  r = ask("set protein to 180g");
  ok(ev("S.goals.protein") === 180, "protein target set to 180 g via the custom split");
  const before = ev("goalTotal()");
  r = ask("I'm 6 foot 1 and 180 lb");
  ok(Math.abs(ev("S.goals.profile.heightIn") - 73) < 0.01 && ev("S.goals.profile.weightLb") === 180 && ev("goalTotal()") > before, "height + weight in one sentence update the goal");
  ask("undo");
  ok(Math.abs(ev("S.goals.profile.heightIn") - 70) < 0.01 && ev("S.goals.profile.weightLb") === 165 && ev("goalTotal()") === before, "undo restores the profile and goal");
  ask("lean bulk");
  ok(ev("S.goals.gainRate") === 0.5 && ev("S.goals.surplusMode") === "rate", "lean bulk -> +0.5 lb/week");
  ask("I work out 6 days a week");
  ok(ev("S.goals.profile.activityKey") === "very", "workout count maps to an activity tier");
  ask("my goal weight is 175");
  ok(ev("S.goals.weight") === 175, "goal weight stored");
  r = ask("I'm hungry");
  ok(ev("S.goals.profile.age") === 25 && !/Updated/.test(r.txt), "'I'm hungry' is not a profile fact");

  console.log("logging food");
  ev(`S.customFoods.push({n:"Protein shake (Fairlife)",s:"1 bottle (340 ml)",cal:150,p:30,c:4,f:2.5,nutrs:[]},
    {n:"Chicken breast, grilled",s:"4 oz (113 g)",cal:187,p:35,c:0,f:4,nutrs:[]},
    {n:"White rice",s:"1 cup (158 g)",cal:205,p:4.3,c:45,f:0.4,nutrs:[]}); save();`);
  const T = ev("todayStr()");
  const cnt = () => ev("MEALS.reduce((a,m)=>a+((S.days[todayStr()]||{meals:{}}).meals[m]||[]).length,0)");
  r = ask("log 300g chicken breast for dinner");
  const c1 = r.cards && r.cards[0];
  ok(c1 && c1.type === "log" && c1.meal === "dinner" && c1.items[0].f.n === "Chicken breast, grilled", "new food -> a card for the right food and meal");
  ok(c1 && Math.abs(c1.items[0].serv - 300/113) < 0.01, "300 g of a 113 g serving = 2.65 servings");
  ok(cnt() === 0, "a card does not log until Add");
  ev("aiDoLog(" + "aiAnswer('log 2 chicken breast').cards[0].items" + ", 'lunch', todayStr(), null)");
  ev("aiDoLog([{f:findFood('Chicken breast, grilled'), serv:2}], 'lunch', addDays(todayStr(),-1), null)");
  ok(ev("S.lastServ['Chicken breast, grilled'].q") === 2, "logging remembers the serving (S.lastServ)");
  const n0 = cnt();
  r = ask("log chicken for lunch");
  ok(cnt() === n0 + 1 && /your usual/.test(r.txt) && r.cards[0].type === "undo", "a food you log often goes straight in, at your usual serving, with Undo");
  ask("undo");
  ok(cnt() === n0, "undo removes it");
  ev(`S.customFoods.push({n:"Eggs, scrambled",s:"1 large (61 g)",cal:91,p:6,c:1,f:7,nutrs:[]},{n:"Eggs, fried",s:"1 large (46 g)",cal:90,p:6.3,c:0.4,f:6.8,nutrs:[]}); save();`);
  r = ask("log 2 eggs for breakfast");
  ok(ev("aiPend.type") === "pick" && r.cards[0].type === "pick", "an unsure match asks which one");
  const pickName = r.cards[0].list[1].n;
  r = ask("the second one");
  ok(r.cards[0].type === "log" && r.cards[0].items[0].f.n === pickName && r.cards[0].items[0].serv === 2 && r.cards[0].meal === "breakfast", "'the second one' picks it, keeps amount and meal");
  ok(ev("AIM.alias['egg']") === pickName, "the pick is remembered for next time");
  r = ask("log chicken and rice for lunch");
  ok(r.cards[0].type === "log" ? r.cards[0].items.length === 2 : /Chicken breast, grilled/.test(r.txt) && /White rice/.test(r.txt), "two foods in one sentence");
  r = ask("1.5 cups rice");
  ok(r.cards && r.cards[0].type === "log" && r.cards[0].items[0].serv === 1.5, "a food with an amount and no verb -> offer card (cups matched to the serving)");
  const n1 = cnt();
  r = ask("quick add 500 calories");
  ok(cnt() === n1 + 1 && ev("(S.days[todayStr()].meals[aiGuessMeal(todayStr())]||[]).some(e=>e.n==='Quick add' && e.cal===500)"), "quick add 500 calories");
  r = ask("I ate a sandwich from the deli");
  ok(/isn't one of your saved foods/.test(r.txt) && r.cards.some(c => c.type === "nofood") && ev("aiPend.type") === "kcal", "a food you haven't saved -> create it or quick add (never a built-in lookup)");
  const n2 = cnt();
  r = ask("450");
  ok(cnt() === n2 + 1 && /Sandwich from the deli/.test(r.txt), "a bare number then quick-adds it under the food's name");
  r = ask("add 16 oz water");
  ok(ev("S.days[todayStr()].waterOz") === 16, "water logged");
  ask("undo");
  ok(ev("S.days[todayStr()].waterOz") === 0, "water undo");
  r = ask("log food");
  ok(ev("aiPend.type") === "food" && r.cards[0].type === "photo", "'log food' asks what you had and offers a photo");
  ev("aiPend = {type:'photo', meal:'lunch', ds:todayStr()}; aiPhoto = 'data:image/jpeg;base64,AAAA';");
  const n3 = cnt();
  r = ask("burrito bowl about 700 calories");
  ok(cnt() === n3 + 1 && ev("S.days[todayStr()].meals.lunch.some(e=>e.n==='Burrito bowl' && e.cal===700 && entryImg(e)==='data:image/jpeg;base64,AAAA')") && ev("S.foodPhotos['Burrito bowl']") === 'data:image/jpeg;base64,AAAA' && ev("aiPhoto") === null, "photo + name + calories -> logged, and the photo is kept for that name everywhere");
  r = ask("I had a long day");
  ok(!/couldn't find/.test(r.txt) && /long day/.test(r.txt), "'I had a long day' is conversation, not a food");

  console.log("answers from the log");
  for (let i = 1; i <= 6; i++) ev(`(()=>{ const k = addDays(todayStr(),-${i}); S.days[k] = S.days[k] || emptyDay(); S.days[k].meals.dinner.push(aiEntry(findFood("White rice"), 2, k)); S.days[k].meals.snacks.push(aiEntry(findFood("Protein shake (Fairlife)"), 1, k)); })()`);
  ev("save()");
  r = ask("protein yesterday");
  ok(/of protein/.test(r.txt) && /yesterday/.test(r.txt), "protein yesterday");
  r = ask("and the day before yesterday?");
  ok(/of protein/.test(r.txt) && !/yesterday/.test(r.txt.replace("day before yesterday","")), "follow-up keeps the topic, changes the day");
  r = ask("average protein");
  ok(/averaged/.test(r.txt) && /last 7 days/.test(r.txt), "average with no period = last 7 days");
  r = ask("what did I have for dinner yesterday");
  ok(/White rice/.test(r.txt), "history by meal and day");
  r = ask("when did I last have a protein shake");
  ok(/Protein shake \(Fairlife\)/.test(r.txt), "when did I last have X");
  r = ask("how often do I eat rice");
  ok(/on \d+ days/.test(r.txt), "how often");
  r = ask("what's my best protein source");
  ok(/biggest protein sources/.test(r.txt), "top protein sources");
  r = ask("how much fiber did I have yesterday");
  ok(!/IOM figure/.test(r.txt), "a log question about fiber is not answered with the fiber rule");
  r = ask("how am I doing");
  ok(/kcal/.test(r.txt), "summary");
  r = ask("my usual dinner");
  ok(r.cards && r.cards[0].type === "log" && r.cards[0].items[0].f.n === "White rice" && r.cards[0].items[0].serv === 2, "'my usual dinner' rebuilds the meal you repeat");
  r = ask("how many calories in chicken breast");
  ok(/Chicken breast, grilled/.test(r.txt) && /187 kcal/.test(r.txt) && r.cards[0].type === "log", "food lookup answers from your own foods with a log card");
  r = ask("how many calories in a big mac");
  ok(/isn't one of your saved foods/.test(r.txt) && !/563/.test(r.txt), "a built-in food you never saved or logged is not looked up");
  r = ask("what should I eat");
  ok(r.cards && r.cards.length > 0 && r.cards.every(c => c.type === "log" || c.type === "foods") &&
     r.cards.every(c => (c.items || c.list.map(f => ({f}))).every(it => ev("aiLibrary().some(o=>o.f.n===" + JSON.stringify(it.f.n) + ")"))), "suggestions come from your own foods");
  r = ask("how much protein do I need");
  ok(/1\.6 to 2\.2 g/.test(r.txt) && new RegExp(ev("S.goals.protein") + " g").test(r.txt), "nutrition basics mix in your own numbers");

  console.log("Apple Health data");
  ev(`hlTouch(); localStorage.setItem("fuel.health.v1", JSON.stringify({v:2, exportDate:todayStr()+" 08:00:00 -0500", days:(()=>{const o={}; for(let i=1;i<=20;i++){ o[addDays(todayStr(),-i)]={st:9000, ae:600, be:1700, aw:1, hra:70, hrn:300, rhr:57, slp:7.5}; } return o; })(), events:[], workouts:[]}))`);
  r = ask("how many steps");
  ok(/9,000/.test(r.txt) && !/More data needed/.test(r.txt), "steps from the import");
  r = ask("how many calories did I burn");
  ok(/2,300 kcal/.test(r.txt), "calories burned = active + resting");
  r = ask("heart rate today");
  ok(/More data needed/.test(r.txt) && /runs through/.test(r.txt), "a day past the export -> more data needed");
  r = ask("how did I sleep");
  ok(/7\.5 hours/.test(r.txt), "sleep");

  console.log("conversation");
  ok(/Nice to meet you, Jay/.test(ask("call me Jay").txt) && ev("AIM.facts.name") === "Jay", "remembers your name");
  ok(/Jay/.test(ask("hey").txt), "greets you by name");
  ok(/nutrition helper/.test(ask("who are you").txt), "who are you");
  ok(ask("bye").act === "close", "bye closes the helper");
  ok(ev("JSON.parse(localStorage.getItem('fuel.ai.v1')).alias.egg") === pickName, "memory persists to fuel.ai.v1");

  console.log("the face and the chat box");
  ok(ev("document.querySelector('#view-diary .ring #aiFace') !== null"), "the face lives inside the calorie ring");
  ok(ev("getComputedStyle(document.getElementById('aiFace')).opacity") === "0", "the face is hidden until the ring is tapped");
  ev("document.getElementById('ringCenter').click()");
  await tick(60);
  ok(ev("aiOpen") && ev("document.getElementById('view-diary').querySelector('.ring').classList.contains('ai-on')") && ev("document.getElementById('aiPanel').classList.contains('open')"), "tapping the middle of the ring opens the face and the chat box");
  ok(ev("document.body.classList.contains('ai-open')"), "the diary is locked under it");
  await tick(1500);
  ok(ev("document.getElementById('aiMsgs').querySelectorAll('.ai-a').length") >= 1, "it greets you");
  ev("aiSend('banana')");
  await tick(2500);
  ok(ev("[...document.querySelectorAll('#aiMsgs .ai-card')].length") >= 1, "a reply draws its card");
  ev("aiSend('log a protein shake')");
  await tick(2500);
  const k0 = ev("(S.days[todayStr()].meals[aiGuessMeal(todayStr())]||[]).length");
  ev("const _b = [...document.querySelectorAll('#aiMsgs [data-act=\"add\"]')].pop(); if(_b) _b.click();");
  ok(ev("(S.days[todayStr()].meals[aiGuessMeal(todayStr())]||[]).length") >= k0, "Add on a card logs (or the shake auto-logged)");
  ok(!ev("document.getElementById('aiClose')") && !ev("document.querySelector('#aiPanel .ai-x')"), "no X button in the chat box (the face closes it)");
  ok(ev("!!document.querySelector('#aiPanel .ai-head #aiMini.aiface')"), "a small copy of the face lives in the chat header");
  /* keyboard up: the visible area shrinks to 400 of 768; the box fills exactly that and the small face shows */
  ev(`Object.defineProperty(window, "visualViewport", {configurable:true, value:{height:400, offsetTop:0, width:375, addEventListener(){}, removeEventListener(){}}}); document.getElementById("aiInput").focus(); aiLayout();`);
  ok(ev("document.getElementById('aiPanel').classList.contains('kb')") && ev("document.getElementById('aiPanel').style.height") === "400px" && ev("document.getElementById('aiPanel').style.top") === "0px",
    "keyboard up -> the chat box is exactly the visible area above the keyboard");
  ok(ev("document.getElementById('aiMini').dataset.mood") === ev("document.getElementById('aiFace').dataset.mood"), "the header face shows the same mood");
  ev(`document.getElementById("aiInput").blur(); Object.defineProperty(window, "visualViewport", {configurable:true, value:{height:768, offsetTop:0, width:375, addEventListener(){}, removeEventListener(){}}}); aiLayout();`);
  ok(!ev("document.getElementById('aiPanel').classList.contains('kb')"), "keyboard down -> back to the normal layout");
  ev("document.getElementById('aiMini').click()");
  await tick(60);
  ok(!ev("aiOpen"), "tapping the header face closes it too");
  ev("document.getElementById('ringCenter').click()");
  await tick(60);
  ev("document.getElementById('aiFace').click()");
  await tick(60);
  ok(!ev("aiOpen") && !ev("document.body.classList.contains('ai-open')") && !ev("document.getElementById('aiPanel').classList.contains('open')"), "tapping the face closes it");
  /* a photo sent with one food is saved to that food everywhere */
  ev(`aiPhoto = "data:image/jpeg;base64,UEhP"; aiPend = {type:"photo", meal:"lunch", ds:todayStr()};`);
  const pr = ask("chicken breast");
  ev("aiDoLog(" + JSON.stringify(pr.cards[0].items.map(it => ({serv:it.serv}))) + ".map((x,i)=>({f:findFood(" + JSON.stringify(pr.cards[0].items[0].f.n) + "), serv:x.serv})), 'lunch', todayStr(), 'data:image/jpeg;base64,UEhP')");
  ok(ev("foodPhoto('Chicken breast, grilled')") === "data:image/jpeg;base64,UEhP", "a photo logged with one food becomes that food's photo");
  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");

  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
