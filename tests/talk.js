/* The helper as a warm companion (js/talk.js, 2026.12.02-e) + snack pairings.
   1. Safety first: thoughts of suicide or self-harm get 988 straight away, even mid-question;
      signs of disordered eating get care and eating-disorder support, no numbers.
   2. Feelings get a reflection, a small optional tip, and an open question; the next
      messages stay in the conversation and, after a few, it sums up and offers a choice.
   3. Wins get congratulated with specifics from your data; "I hit my protein" is checked.
   4. "Done for the day" wraps the day up; logging past a goal gets a 🎉 once.
   5. Hello checks back on a hard day from earlier this week.
   6. Food still logs: "I finished my chicken" is a food, not a celebration.
   7. Snacks in the day plan are pairings in snack-sized amounts. */
const { JSDOM } = require("jsdom");
const html = require("./_harness").appHtml();

let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; console.log("  ✓ " + name); } else { fail++; console.log("  ✗ FAIL: " + name); } };
const tick = ms => new Promise(r => setTimeout(r, ms || 80));
const plain = s => String(s || "").replace(/<br>/g, " ").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&");

(async () => {
  const errors = [];
  const dom = new JSDOM(html, {
    url: "https://localhost/", runScripts: "dangerously", pretendToBeVisual: true,
    beforeParse(w) {
      w.addEventListener("error", e => errors.push(String(e.message)));
      w.localStorage.setItem("fuel.flags.v1", JSON.stringify({ zeroReset: 1, calcNet: 1, snap1: 1, liq1: 1 }));
    }
  });
  const w = dom.window;
  await tick();
  const ev = x => w.eval(x);
  const ask = q => { const r = ev("aiAnswer(" + JSON.stringify(q) + ")"); r.txt = plain(r.t); return r; };
  ev(`S.customFoods.push(
    {n:"Chicken breast", s:"4 oz (113 g)", g:113, cal:187, p:35, c:0, f:4, nutrs:[], kind:"food"},
    {n:"Greek yogurt nonfat", s:"1 container (170 g)", g:170, cal:100, p:17, c:6, f:0, nutrs:[], kind:"food"},
    {n:"Banana", s:"1 medium (118 g)", g:118, cal:105, p:1.3, c:27, f:0.4, nutrs:[], kind:"food"},
    {n:"Peanut butter", s:"2 tbsp (32 g)", g:32, cal:190, p:7, c:7, f:16, nutrs:[], kind:"food"},
    {n:"Trail mix", s:"1/4 cup (38 g)", g:38, cal:175, p:5, c:17, f:11, nutrs:[], kind:"food"},
    {n:"Eggs", s:"1 large (50 g)", g:50, cal:72, p:6, c:0.4, f:5, nutrs:[], kind:"food"},
    {n:"Jasmine rice", s:"1 cup cooked (158 g)", g:158, cal:205, p:4, c:45, f:0.4, nutrs:[], kind:"food"},
    {n:"Old fashioned oats", s:"1/2 cup dry (40 g)", g:40, cal:150, p:5, c:27, f:3, nutrs:[], kind:"food"},
    {n:"Broccoli", s:"1 cup (91 g)", g:91, cal:31, p:2.6, c:6, f:0.3, nutrs:[], kind:"food"},
    {n:"Salmon", s:"4 oz (113 g)", g:113, cal:230, p:25, c:0, f:14, nutrs:[], kind:"food"});
    S.goals.maintenance = 2600; S.goals.surplus = 250; S.goals.mode = "lean"; S.goals.protein = 150; S.goals.carbs = 330; S.goals.fat = 80;
    S.profile.name = "Jay"; save();`);

  console.log("safety first");
  let r = ask("honestly I want to kill myself");
  ok(/988/.test(r.txt) && /findahelpline\.com/.test(r.txt) && /911/.test(r.txt) && /Are you safe right now/.test(r.txt), "suicidal thoughts → 988, international lines, 911, and a check-in");
  ok(r.opts && r.opts.length === 2, "two easy answers offered: " + (r.opts || []).join(" / "));
  r = ask("I’m not safe");
  ok(/988/.test(r.txt) && /911/.test(r.txt), "not safe → call or text 988 now");
  ev(`aiTalk = null; aiPend = {type:"field", k:"age"};`);
  r = ask("i dont want to be alive anymore");
  ok(/988/.test(r.txt) && ev("aiPend") === null, "safety wins even while the helper is waiting on a goal question");
  ev(`aiTalk = null;`);
  r = ask("I've been making myself throw up after eating");
  ok(/anad\.org/.test(r.txt) && /988/.test(r.txt) && !/kcal|calories left/i.test(r.txt), "disordered eating → care and ANAD, no numbers");

  console.log("feelings: reflect, care, ask");
  ev(`aiTalk = null;`);
  r = ask("I'm so stressed about work, my boss keeps piling stuff on");
  ok(/plate|thin|pressure/i.test(r.txt) && /Work stuff/.test(r.txt) && /\?/.test(r.txt), "stress at work → reflection, topic, open question: " + r.txt);
  ok(ev(`AIM.moods[AIM.moods.length-1].e`) === "stressed" && ev(`AIM.moods[AIM.moods.length-1].topic`) === "work", "remembers the mood and topic");
  r = ask("yeah I have like three deadlines this week and I cannot keep up");
  ok(!/log|kcal/i.test(r.txt) && /\?/.test(r.txt), "the next message stays in the conversation: " + r.txt);
  ok(!/Work stuff/.test(r.txt), "…without repeating the same line");
  r = ask("and my coworkers are no help either honestly");
  r = ask("I just feel like I am always behind");
  ok(/So you’ve been/.test(r.txt) && r.opts && r.opts.indexOf("Give me a small win") >= 0, "after a few turns: sums up and offers a choice: " + r.txt);
  r = ask("Give me a small win");
  ok(/small one/.test(r.txt) && /celebrate/.test(r.txt), "a small win, with a promise to celebrate it");
  r = ask("thanks that helps");
  ok(/glad|happy/i.test(r.txt) && ev("aiTalk") === null, "thanks closes the conversation warmly");
  ev(`aiTalk = null;`);
  r = ask("I am low on protein today");
  ok(!/sadness|painful|really hard/.test(r.txt), "“low on protein” isn't read as sad: " + r.txt.slice(0, 80));

  console.log("celebrations");
  ev(`aiTalk = null;`);
  r = ask("I just finished my workout, hit a new pr on bench!");
  ok(/Congrat|Let’s go|huge|Yes!/.test(r.txt) && /protein and carbs/.test(r.txt) && r.mood === "happy", "workout + PR → congrats and a recovery tip: " + r.txt);
  ok(!ev(`(S.days[todayStr()]||{meals:{}}).meals.dinner||[]`).length, "…and nothing was logged as food");
  r = ask("I passed my exam!");
  ok(/Congrat|Let’s go|huge|Yes!/.test(r.txt) && /effort|time you put in|stuck with it/.test(r.txt), "passed an exam → congrats for the effort: " + r.txt);
  r = ask("I hit my protein");
  ok(/close/.test(r.txt) && /150/.test(r.txt), "“I hit my protein” is checked kindly against the log: " + r.txt);
  r = ask("i finished my chicken breast");
  ok(!/Congrat/.test(r.txt) && (/Chicken breast/.test(r.txt) || r.cards && r.cards.length), "“I finished my chicken breast” is still food");

  ev(`aiTalk = null;`);
  r = ask("I ran my first 5k today!");
  r = ask("it was hard but I kept going the whole time");
  ok(/awesome|Love that|big deal/.test(r.txt) && r.mood === "happy", "after a win, the follow-up stays upbeat: " + r.txt);

  console.log("logging past a goal gets a 🎉 once");
  ev(`S.days[todayStr()] = emptyDay(); S.days[todayStr()].meals.lunch = [snapEntry(findFood("Chicken breast"), 4)]; save(); AIM.cele = {};`);
  const c1 = ev(`talkCheer(todayStr())`), c2 = ev(`talkCheer(todayStr())`);
  ok(c1 === "" && c2 === "", "140 of 150 g protein: nothing to celebrate yet");
  ev(`S.days[todayStr()].meals.dinner = [snapEntry(findFood("Greek yogurt nonfat"), 1)]; save(); AIM.cele = {};`);
  ok(/protein/i.test(ev(`talkCheer(todayStr())`)), "crossing 150 g protein → 🎉");
  ok(ev(`talkCheer(todayStr())`) === "", "…only once a day");

  console.log("day wrap-up and goodnight");
  r = ask("I'm done eating for today");
  ok(/hit your protein|calories|logged/.test(r.txt) && /Sleep well/.test(r.txt), "done for the day → a wrap-up with what went well: " + r.txt);

  console.log("hello checks back");
  ev(`AIM.moods = [{d:"2000-01-01", e:"stressed", topic:"work", t:Date.now()-864e5}]; aiTalk = null;`);
  r = ask("hey");
  ok(/Jay/.test(r.txt) && /work was weighing on you/.test(r.txt) && /How are you feeling today/.test(r.txt), "hey → greets by name and asks about yesterday's work stress: " + r.txt);
  r = ask("better today thanks");
  ok(/glad|happy/i.test(r.txt), "and listens to the answer: " + r.txt);
  ev(`AIM.moods = []; aiTalk = null;`);
  r = ask("how are you");
  ok(/How about you/.test(r.txt), "how are you → answers and asks back");
  r = ask("i am good");
  ok(/Love to hear|great|Glad/.test(r.txt), "i am good → warm reply");
  r = ask("motivate me");
  ok(/What’s one thing/.test(r.txt) && r.mood === "happy", "motivate me → a data-backed pep talk");

  console.log("falls back to conversation, not a shrug");
  ev(`aiTalk = null;`);
  r = ask("my sister is visiting this weekend and i do not know what we will do");
  ok(!/didn't catch/.test(r.txt) && /\?/.test(r.txt), "personal chit-chat gets a curious reply: " + r.txt);

  console.log("snacks are pairings, snack-sized");
  ev(`S.days[todayStr()] = emptyDay(); save();`);
  const dp = ev("dayPlan()"), sn = dp.meals.find(m => m.slot === "snacks");
  ok(sn && sn.items.length >= 2 && sn.items.length <= 3, "snack is a pairing: " + sn.items.map(i => i.f.n + " ×" + i.serv).join(" + "));
  ok([sn].concat(sn.alts).every(m => m.items.every(it => it.serv <= 2.01)), "no snack food over 2 servings (was 2½ yogurts)");
  ok([sn].concat(sn.alts).every(m => m.items.every(it => !/rice|broccoli|salmon/i.test(it.f.n))), "no dinner foods as snacks");
  ok(ev(`fmtAmount(findFood("Trail mix"), 1.5, {noLast:true})`) === "⅜ cup", "1½ × ¼ cup reads ⅜ cup");

  ok(errors.length === 0, "no script errors (" + errors.join("; ") + ")");
  console.log("\n" + pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
