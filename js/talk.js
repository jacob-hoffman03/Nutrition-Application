"use strict";
/* ============ TALK: the helper as a warm companion (2026.12.02-e) ============
   The helper used to answer and stop. This layer lets it hold a conversation, notice
   how you're doing, celebrate what you finish, and stay with you when things are hard.
   It still runs entirely on the phone (no AI model, nothing leaves the device).

   How it talks, and where that comes from:
   - Motivational interviewing's OARS (Miller & Rollnick; the public-health handouts
     that teach it): Open questions ("what", "how", never a judgy "why"), Affirmations
     that are specific and genuine, Reflections (say back what it heard, adding a guess
     at the feeling, about two reflections for every question) and Summaries that end
     with an open question.
   - Praise the process, not the person (Dweck; APA's guide to praise): "you kept
     logging on a rough day" over "you're amazing", and never for something trivial.
     Affirmations name real things from your data: a streak, protein hit, water met.
   - Your choice, your pace: it offers ("want a meal idea, or just to vent?") rather
     than prescribes, and a bad day is never scolded.
   - Safety first, always: any sign of suicidal thoughts or self-harm gets a warm,
     direct reply with the 988 Suicide & Crisis Lifeline (call or text 988 in the US;
     findahelpline.com elsewhere; 911 if in danger now), before anything else, as the
     988 key messages and the Jed Foundation ask of chatbots. Signs of disordered eating
     get no numbers or diet tips, just care and a pointer to eating-disorder support.
     It says plainly that it's not a therapist and can't replace one.

   Wiring (js/assistant.js aiAnswer): talkSafety() runs first on every message;
   talkFirst() runs before the data routes (so "I finished my workout" is a win, not a
   food); talkGreet() replaces the plain hello; talkFallback() replaces "I didn't catch
   that"; talkCheer() adds a celebration to "Logged …" when you cross a goal. */

/* ---------- memory: recent moods and what's already been celebrated today ---------- */
function talkMem(){
  if(!Array.isArray(AIM.moods)) AIM.moods = [];
  if(!AIM.cele || typeof AIM.cele!=="object") AIM.cele = {};
  return AIM;
}
let aiTalk = null; /* the conversation in progress: {kind, e, topic, turns, ts, used:[...]} */
const TALK_TTL = 20*60*1000;
function talkActive(){ return !!(aiTalk && Date.now()-aiTalk.ts < TALK_TTL); }
function talkSet(kind, e, topic){
  const prev = talkActive() ? aiTalk : null;
  aiTalk = {kind, e:e || (prev && prev.e) || null, topic:topic || (prev && prev.topic) || null,
    turns:(prev && prev.kind===kind ? prev.turns : 0) + 1, ts:Date.now(), used:(prev && prev.used) || [], topicSaid:(prev && prev.topicSaid) || null};
  return aiTalk;
}
/* pick a line it hasn't said lately in this conversation */
function talkPick(a){
  const used = (aiTalk && aiTalk.used) || [];
  const fresh = a.filter(x=>used.indexOf(x)<0);
  const s = aiPick(fresh.length ? fresh : a);
  if(aiTalk){ aiTalk.used.push(s); aiTalk.used = aiTalk.used.slice(-12); }
  return s;
}
function talkNameBit(){ const n = aiName(); return n ? ", "+esc(n) : ""; }
function talkLogMood(e, topic){
  talkMem();
  AIM.moods.push({d:todayStr(), e, topic:topic||null, t:Date.now()});
  AIM.moods = AIM.moods.slice(-30);
  aiSaveMem();
}

/* ---------- safety ---------- */
const TALK_CRISIS = /\b(kill(ing)? my ?self|suicid(e|al)|end (it all|my life|things)|take my (own )?life|want to die|wanna die|wish i (was|were) dead|better off (dead|without me)|do not want to (live|be alive|be here|exist)|no (reason|point) (to|in) (live|living|going on)|cannot go on|hurt(ing)? my ?self|self[ -]?harm|cut(ting)? my ?self|overdose)\b/;
const TALK_ED = /\b(purg(e|ed|ing)|throw(ing)? up after|make (my ?self|me) (sick|throw up)|made my ?self (sick|throw up)|starv(e|ing) my ?self|laxatives?|skip(ping)? meals to lose|not eat(ing)? (to|so i can) lose|stop(ped)? eating to|hate my body|disgusted (with|by) my ?self after eating|i feel (so )?fat|afraid (of|to) eat|scared (of|to) eat)\b/;
const TALK_HELP_988 = 'If you’re in the US you can call or text <b>988</b> (Suicide &amp; Crisis Lifeline) any time, day or night. Outside the US, <b>findahelpline.com</b> lists free lines near you. If you might act on these thoughts now, call <b>911</b> or your local emergency number.';
function talkSafety(p){
  if(TALK_CRISIS.test(p)){
    talkSet("crisis"); talkLogMood("crisis");
    return {t:"I’m really glad you told me"+talkNameBit()+". That sounds incredibly heavy, and you don’t have to carry it alone. "+TALK_HELP_988+
      "<br>I’m a nutrition helper on your phone, not a counselor, so please reach out to one of them or to someone you trust. Are you safe right now?",
      opts:["I’m safe right now","I’m not safe"], mood:"idle"};
  }
  if(talkActive() && aiTalk.kind==="crisis"){
    if(/\b(not safe|unsafe|no i am not|i am not okay|not really)\b/.test(p))
      return {t:"Thank you for being honest with me. Please call or text <b>988</b> now, or <b>911</b> if you’re in danger. If you can, let someone near you know too. You matter, and reaching out right now is the strongest thing you can do.", mood:"idle"};
    if(/\b(i am safe|safe right now|i am okay|i am ok|i will be (ok|okay|fine))\b/.test(p)){
      aiTalk.kind = "feel"; aiTalk.ts = Date.now();
      return {t:"I’m glad you’re safe. If those thoughts come back, 988 is there 24/7 by call or text. Do you want to tell me what’s been going on? I’m listening.", mood:"idle"};
    }
  }
  if(TALK_ED.test(p)){
    talkSet("feel", "body"); talkLogMood("body");
    return {t:"Thank you for trusting me with that"+talkNameBit()+". Your body deserves care and enough food, and the numbers in Fuel are a tool, never a judge. "+
      "What you’re describing can be really hard to sort out alone, so it’s worth talking to a doctor or an eating-disorder line. In the US, ANAD (<b>anad.org</b>) offers free support. "+
      "If you ever have thoughts of hurting yourself, call or text <b>988</b>. Do you want to tell me more about how you’ve been feeling about food lately?", mood:"idle"};
  }
  return null;
}

/* ---------- reading feelings and topics ---------- */
const TALK_EMO = [
  ["hopeless", /\b(hopeless|worthless|empty inside|nothing matters|what is the point)\b/],
  ["sad",      /\b(sad|depressed|depressing|unhappy|miserable|crying|cried|heartbroken|grieving|grief)\b|\b(feel|feeling|felt) (so |really |kind of |kinda |pretty )?(down|low|blue)\b|\bi am (so |really |pretty )?(down|low|blue)$/],
  ["lonely",   /\b(lonely|alone|isolated|no friends|left out)\b/],
  ["anxious",  /\b(anxious|anxiety|nervous|worried|worry|worrying|panic|panicking|scared|afraid|on edge)\b/],
  ["stressed", /\b(stressed|stress|stressful|overwhelmed|burn(ed|t) out|burnout|too much on my plate|swamped|drowning|pressure)\b/],
  ["angry",    /\b(angry|mad|furious|pissed|frustrated|frustrating|annoyed|irritated|fed up)\b/],
  ["unmotivated", /\b(unmotivated|no motivation|lazy|cannot be bothered|do not feel like (doing )?anything|stuck|in a rut)\b/],
  ["tired",    /\b(tired|exhausted|drained|sleepy|wiped|worn out|no energy)\b/],
  ["happy",    /\b(happy|great|amazing|excited|pumped|stoked|grateful|thankful|blessed|proud of myself|on top of the world|good mood)\b/],
  ["okay",     /\b(okay|ok|fine|alright|not bad|meh|so so)\b/]
];
const TALK_TOPIC = [
  ["work",   /\b(work|job|boss|shift|coworkers?|manager|office|deadline)\b/, "work"],
  ["school", /\b(school|class|classes|exam|exams|finals|midterms?|homework|assignment|teacher|professor|college|grades?)\b/, "school"],
  ["family", /\b(family|mom|dad|mother|father|parents?|brother|sister|kids?|son|daughter)\b/, "your family"],
  ["love",   /\b(girlfriend|boyfriend|partner|wife|husband|relationship|breakup|broke up|dating|crush|ex)\b/, "your relationship"],
  ["friends",/\b(friends?|friendship)\b/, "your friends"],
  ["money",  /\b(money|bills?|rent|debt|broke|paycheck|finances?)\b/, "money"],
  ["sleep",  /\b(sleep|slept|insomnia|cannot sleep|up all night)\b/, "sleep"],
  ["body",   /\b(body|weight|scale|look in the mirror|my looks|appearance)\b/, "how you feel about your body"],
  ["health", /\b(sick|ill|injur(y|ed)|pain|hurt my|doctor|hospital)\b/, "your health"],
  ["gym",    /\b(gym|workout|lifting|training|progress|plateau|gains)\b/, "training"]
];
function talkEmotion(p){ for(const [e, re] of TALK_EMO){ if(re.test(p)) return e; } return null; }
function talkTopic(p){ for(const [k, re, lbl] of TALK_TOPIC){ if(re.test(p)) return {k, lbl}; } return null; }
/* talking about yourself or your life, not asking about data or logging food */
function talkPersonal(p){
  if(/\b(log|add|track|calories|protein|carbs|fat|fiber|kcal|macros?|g of|grams?|servings?|for (breakfast|lunch|dinner|snack))\b/.test(p)) return false;
  if(/^\d/.test(p)) return false;
  /* naming one of your foods ("I finished my chicken breast") is about food, not feelings */
  try {
    const toks = aiToks(p);
    if(myFoods().some(f=>{ const ft = aiToks(f.n); return ft.length && ft.every(t=>toks.indexOf(t)>=0); })) return false;
  } catch(e){}
  return /\b(i|me|my|myself|we|he|she|they|it is|everything|everyone|nobody|life|today was|this week)\b/.test(p) && p.split(" ").length>=3;
}

/* reflections: say back the feeling (and the topic when there is one) */
const TALK_REFLECT = {
  hopeless:["It sounds like things feel really dark right now.","That sounds like a really heavy place to be."],
  sad:["That sounds really hard.","It sounds like you’re carrying a lot of sadness right now.","I’m sorry, that sounds painful."],
  lonely:["Feeling alone like that is really hard.","It sounds like you’ve been missing connection lately."],
  anxious:["That sounds stressful to sit with.","It sounds like your mind has been racing.","Worry like that can be exhausting."],
  stressed:["That sounds like a lot on your plate.","It sounds like you’ve been stretched really thin.","No wonder you’re feeling the pressure."],
  angry:["That sounds really frustrating.","It makes sense you’d be fed up with that.","Anyone would be annoyed by that."],
  unmotivated:["It sounds like your tank is running low.","Motivation comes and goes for everyone, and it sounds like it’s gone quiet lately."],
  tired:["It sounds like you’re running on empty.","Being that worn out makes everything harder."],
  happy:["I love hearing that!","That’s so good to hear!","That’s awesome!"],
  okay:["Got it.","Thanks for telling me."]
};
const TALK_TOPIC_REFLECT = {
  work:"Work stuff can really follow you home.", school:"School pressure is no joke.", family:"Family stuff hits close to home.",
  love:"Relationship stuff can take up so much headspace.", friends:"Friendships matter a lot, so this makes sense.", money:"Money worries are some of the most draining.",
  sleep:"Bad sleep makes every other thing feel heavier.", body:"How you feel about your body affects a lot.", health:"Not feeling well wears on you.", gym:"Training ups and downs can mess with your head."
};
/* one small, optional thing that tends to help, tied to the data when it can be */
function talkCareTip(e){
  const T = todayStr(), t = totals(T), h = new Date().getHours();
  const ate = t.cal>0, w = fluidOz(T);
  const tips = [];
  if(!ate && h>=11) tips.push("I notice nothing’s logged yet today. Stress hits harder on an empty tank, so a real meal might help a little.");
  if(w<16 && h>=12) tips.push("A glass of water is a tiny thing, but it genuinely helps your head.");
  if(e==="anxious") tips.push("If your chest feels tight, try breathing in for 4, holding for 4, and out for 6, a few times.");
  if(e==="stressed") tips.push("Picking just one small thing to do next can make the pile feel smaller.");
  if(e==="sad" || e==="lonely") tips.push("Even a short text to someone you like, or a walk outside, can soften a day like this.");
  if(e==="tired") tips.push(h>=21 ? "An early night might be the best thing you do for yourself today." : "A short walk or some daylight can lift you more than another coffee.");
  if(e==="unmotivated") tips.push("Start tiny: log one meal, or drink one glass of water. Small wins build momentum.");
  if(e==="angry") tips.push("Moving your body, even a quick walk, is a good outlet for that energy.");
  return tips.length ? talkPick(tips) : "";
}
const TALK_ASK = {
  hopeless:["Do you want to tell me more about what’s making it feel this way?"],
  sad:["What’s been going on?","Do you want to talk about it?","What’s been the hardest part?"],
  lonely:["Who’s someone you feel good around, even a little?","What’s been making it feel lonely lately?"],
  anxious:["What’s on your mind the most right now?","What’s the worry that keeps coming back?"],
  stressed:["What’s weighing on you the most?","What’s the biggest thing on your plate right now?"],
  angry:["What happened?","Want to vent about it? I’m listening."],
  unmotivated:["What’s one small thing that would feel good to get done today?","What usually gets you going again?"],
  tired:["How’s your sleep been lately?","Have you been able to rest at all?"],
  happy:["What made it so good?","What’s the best part?","Tell me more!"],
  okay:["How’s the rest of your day looking?","Anything on your mind?"]
};

/* ---------- feelings ---------- */
function talkFeel(p, e, topic){
  talkSet("feel", e, topic && topic.k); talkLogMood(e, topic && topic.k);
  const good = e==="happy";
  let t = talkPick(TALK_REFLECT[e] || TALK_REFLECT.okay);
  if(topic && TALK_TOPIC_REFLECT[topic.k] && !good){ t += " "+TALK_TOPIC_REFLECT[topic.k]; aiTalk.topicSaid = topic.k; } /* said once, not again next turn */
  /* 2026.12.03-c: being ill is something Fuel can plan around, but only if you say so on the Energy card */
  if(topic && topic.k==="health" && /\b(sick|ill|flu|cold|fever|nause\w*|stomach bug|throwing up)\b/.test(p) && typeof daySick==="function" && !daySick(todayStr()))
    t += " If you’re sick today, tap <b>Sick</b> on Energy today: today’s meal ideas switch to soup and easy foods from your own foods, and your surplus waits a day.";
  if(e==="hopeless") t += " If it ever turns into thoughts of not wanting to be here, please call or text <b>988</b>.";
  if(!good && e!=="okay"){ const tip = talkCareTip(e); if(tip) t += " "+tip; }
  t += " "+talkPick(TALK_ASK[e] || TALK_ASK.okay);
  const opts = good ? ["How am I doing today?"] : e==="okay" ? [] : ["I just want to vent","Give me a small win"];
  return {t, opts, mood: good ? "happy" : "idle"};
}
/* the next message in a conversation: reflect, affirm, go one step deeper */
function talkContinue(p){
  const e = talkEmotion(p) || aiTalk.e, tp = talkTopic(p);
  if(aiTalk.kind==="win" && !(e && ["sad","lonely","anxious","stressed","angry","hopeless"].indexOf(e)>=0)){ /* still riding a win: stay upbeat, then let it rest */
    talkSet("win"); const n = aiTalk.turns;
    if(n>=3){ aiTalk = null; return {t:"Love hearing all of this. Enjoy it, you earned it! 🙌 I’m here whenever you need me.", mood:"happy"}; }
    return {t:talkPick(["That’s awesome.","Love that.","Honestly, that’s a big deal."])+" "+talkPick(["What’s next for you?","How are you going to keep it going?","What are you most proud of?"]), mood:"happy"};
  }
  talkSet("feel", e, tp && tp.k);
  const turns = aiTalk.turns;
  if(/\b(just want to vent|let me vent|need to vent)\b/.test(p)) return {t:"Go for it. I’m all ears, no fixing unless you want it.", mood:"idle"};
  if(/\b(small win|something small|what (can|should) i do|any (advice|tips?)|help me)\b/.test(p)) return talkSmallWin(e);
  if(/\b(thanks|thank you|that helps|that helped|i feel (a bit |a little )?better|feeling better)\b/.test(p)){
    aiTalk = null;
    return {t:talkPick(["I’m really glad. Thank you for talking it through with me.","That makes me happy to hear. You handled that with a lot of honesty."])+" I’m here anytime, for food stuff or just to talk.", mood:"happy"};
  }
  let t = "";
  if(tp && TALK_TOPIC_REFLECT[tp.k] && tp.k!==(aiTalk.topicSaid||"")){ t = TALK_TOPIC_REFLECT[tp.k]; aiTalk.topicSaid = tp.k; }
  else t = talkPick(["I hear you.","That makes a lot of sense.","That sounds like a lot.","Thank you for telling me this.","Yeah, that would get to me too."]);
  if(turns===2) t += " "+talkPick(["It takes something to open up about this, and you did.","You’re being really honest with yourself, and that counts."]);
  if(turns>=3){
    /* a short summary, then hand them the choice */
    const what = [e && e!=="okay" ? "feeling "+({stressed:"stressed",anxious:"anxious",sad:"down",lonely:"lonely",angry:"frustrated",tired:"worn out",unmotivated:"stuck",hopeless:"hopeless"}[e]||e) : "", tp ? "dealing with "+tp.lbl : (aiTalk.topic ? "dealing with "+((TALK_TOPIC.find(x=>x[0]===aiTalk.topic)||[])[2]||aiTalk.topic) : "")].filter(Boolean);
    if(what.length) t += " So you’ve been "+aiList(what)+".";
    t += " What would help most right now: talking it through some more, a small win, or a distraction?";
    return {t, opts:["Keep talking","Give me a small win","Distract me"], mood:"idle"};
  }
  t += " "+talkPick(["What else is on your mind about it?","How are you holding up with all of that?","What do you think would make it a little easier?","What happened next?"]);
  return {t, mood:"idle"};
}
function talkSmallWin(e){
  const T = todayStr(), t = totals(T), g = S.goals||{}, w = fluidOz(T);
  const wins = [];
  if(!(t.cal>0)) wins.push("eat something with protein in it, and log it. That’s a real win today");
  else if(g.protein>0 && t.p<g.protein) wins.push("get "+aiN(Math.min(30, g.protein-t.p))+" g of protein in your next snack");
  if(w<32) wins.push("drink a glass of water right now");
  wins.push("step outside for five minutes");
  wins.push("tidy one small spot near you");
  if(new Date().getHours()>=20) wins.push("put your phone down 30 minutes before bed tonight");
  const pick = wins.slice(0, 2);
  return {t:"Here’s a small one: "+pick[0]+". Or, if that doesn’t fit, "+pick[1]+". Tell me when it’s done and I’ll celebrate with you. 🙌", opts:["What should I eat?"], mood:"happy"};
}
function talkDistract(){
  const facts = [
    "Bananas are berries, but strawberries aren’t.",
    "Your body replaces the lining of your stomach every few days.",
    "Honey found in ancient Egyptian tombs was still edible.",
    "Muscle is about 75% water, which is part of why hydration matters for training.",
    "Octopuses have three hearts."
  ];
  return {t:"Okay, little break. Fun fact: "+aiPick(facts)+" Want a joke too, or should I tell you something good about your week?", opts:["Tell me a joke","Something good about my week"], mood:"happy"};
}

/* ---------- celebrations ---------- */
const TALK_WIN = /\b(i (just )?(finished|completed|crushed|nailed|smashed|aced|passed|won|did it|made it|survived|got through)|i am (done|finished) with|i (got|landed) (the|a|my) (job|promotion|offer|internship|raise|a)|new (pr|personal record|personal best)|i (hit|reached|got) (a )?(new )?(pr|personal record|personal best)|i (hit|reached|met|smashed|crushed) my (goal|protein|calories|calorie goal|water|steps|target|macros)|i graduated|i ran (a|my)|i got an a|first (marathon|5k|10k|half marathon))\b/;
const TALK_WIN_THING = /\b(workout|work ?out|lift|lifting|session|run|5k|10k|marathon|race|training|leg day|push day|pull day|cardio|class|exam|exams|finals|test|quiz|midterms?|project|assignment|homework|paper|essay|thesis|presentation|interview|shift|week|semester|course|program|challenge|goal|plan|prep|meal prep|cleanse|streak|job|promotion|offer|internship|raise|pr|personal record|personal best|degree|it)\b/;
const TALK_HIT = /\bi (hit|reached|met|smashed|crushed|got) (all )?my (goal|goals|protein|calories|calorie goal|water|steps|target|targets|macros)( goal)?\b/;
const TALK_DAYDONE = /\b(done (eating )?for (the day|today|tonight)|finished eating (for )?(today|tonight|for the day)|that is (it|all) for today|no more food today|closing (out )?(my|the) day|wrap(ping)? up (my|the) day|i am done eating)\b/;
function talkWins(){
  /* real, specific things from the data, for process praise */
  const T = todayStr(), t = totals(T), g = S.goals||{}, out = [];
  const st = typeof streak==="function" ? streak() : 0;
  if(st>=2) out.push("you’ve logged "+st+" days in a row");
  if(g.protein>0 && t.p>=g.protein) out.push("you hit your protein ("+aiN(t.p)+" g)");
  /* 2026.12.08-b: the shared on-goal band (calOnGoal), the one the ring and the week squares use */
  if(goalTotal()>0 && calOnGoal(T, t.cal)) out.push("your calories are right in your zone");
  const wc = typeof waterCalc==="function" ? waterCalc(T) : null;
  if(wc && wc.target>0 && !wc.unset && fluidOz(T) >= wc.target*8) out.push("you hit your water");
  return out;
}
function talkCelebrate(p){
  talkSet("win"); talkLogMood("happy", (talkTopic(p)||{}).k);
  const T = todayStr(), tt = totals(T), g = S.goals||{};
  /* "I hit my protein" is checked against the log, kindly */
  if(/\bmy protein\b/.test(p) && g.protein>0 && tt.p<g.protein){
    return {t:"You’re close! "+aiN(tt.p)+" of "+aiN(g.protein)+" g so far, just "+aiN(g.protein-tt.p)+" g to go. One more protein snack and you’ve got it. 💪", opts:["What should I eat?"], mood:"happy"};
  }
  const workout = /\b(workout|work ?out|lift|lifting|session|run|5k|10k|marathon|race|training|leg day|push day|pull day|cardio|pr|personal record|personal best)\b/.test(p);
  const school = /\b(class|exam|exams|finals|test|quiz|midterms?|project|assignment|homework|paper|essay|thesis|presentation|semester|course|degree|graduated|got an a)\b/.test(p);
  const job = /\b(job|promotion|offer|internship|raise|interview|shift)\b/.test(p);
  let t = talkPick(["🎉 Congratulations"+talkNameBit()+"!","Let’s go"+talkNameBit()+"! 🎉","That’s huge"+talkNameBit()+"! 🙌","Yes! Congrats"+talkNameBit()+"! 🎉"]);
  if(workout) t += " "+talkPick(["Showing up and putting in the work is exactly how progress happens.","That’s consistency paying off, and you earned it.","Every session like that adds up."]);
  else if(school) t += " "+talkPick(["All the time you put in got you there.","That took real effort and focus, and it shows.","You stuck with it, and that’s what counts."]);
  else if(job) t += " "+talkPick(["Your hard work is getting noticed.","That’s what effort plus showing up gets you.","You put yourself out there, and it paid off."]);
  else t += " "+talkPick(["You followed through, and that’s worth being proud of.","That took effort, and you did it.","Finishing what you start is a real skill."]);
  const wins = talkWins();
  if(wins.length) t += " And on top of that, "+aiList(wins.slice(0,2))+".";
  if(workout){
    const pl = g.protein>0 ? g.protein - tt.p : 0;
    t += " A meal with protein and carbs in the next couple of hours helps you recover"+(pl>0 ? " (you have "+aiN(pl)+" g of protein left today)" : "")+".";
    t += " "+talkPick(["How do you feel?","What was the best part?","What did you work on?"]);
    return {t, opts:["What should I eat?"], mood:"happy"};
  }
  t += " "+talkPick(["How are you feeling about it?","What was the hardest part?","How are you going to celebrate?"]);
  return {t, mood:"happy"};
}
function talkDayWrap(){
  const T = todayStr(), t = totals(T), g = S.goals||{}, goal = goalTotal()>0 ? dayGoal(T) : 0; /* 2026.12.08-b: the day's goal, as the ring has it */
  talkSet("win");
  if(!(t.cal>0)) return {t:"Nothing’s logged for today yet. If you ate, tell me what and I’ll add it, so tomorrow’s numbers are right.", opts:["Log food"]};
  const wins = talkWins(), notes = [];
  if(goal>0){
    const d = t.cal - goal;
    if(calOnGoal(T, t.cal)) notes.push("you finished right around your goal ("+aiN(t.cal)+" of "+aiN(goal)+" kcal)");
    else if(d<0) notes.push("you came in "+aiN(-d)+" kcal under your goal");
    else notes.push("you went "+aiN(d)+" kcal over, which is fine for one day");
  }
  if(g.protein>0 && t.p<g.protein) notes.push("protein was "+aiN(g.protein-t.p)+" g short");
  let s = talkPick(["Nice work today"+talkNameBit()+"!","That’s a wrap"+talkNameBit()+"! 🙌","Good day"+talkNameBit()+"."]);
  s += wins.length ? " "+aiCapName(aiList(wins))+"." : " You logged your day, and that’s the habit that makes everything else work.";
  if(notes.length) s += " For the record, "+aiList(notes)+".";
  const tip = g.protein>0 && t.p<g.protein ? "Tomorrow, try adding protein to breakfast so you’re not catching up at night." :
    goal>0 && t.cal<goal*0.9 ? "Tomorrow, a bigger snack in the afternoon would close that gap." : "Keep doing exactly this.";
  s += " "+tip+" Sleep well. 🌙";
  return {t:s, mood:"happy"};
}

/* ---------- greetings and small talk ---------- */
function talkGreet(p){
  const nm = aiName(), h = new Date().getHours();
  let t = (h<5 ? "Hey" : h<12 ? "Good morning" : h<17 ? "Good afternoon" : "Good evening")+(nm ? ", "+esc(nm) : "")+"! ";
  /* check back on a hard moment from the last few days */
  talkMem();
  const recent = AIM.moods.slice().reverse().find(m=>Date.now()-m.t < 3*864e5 && m.d!==todayStr());
  const hard = recent && ["sad","lonely","anxious","stressed","angry","tired","unmotivated","hopeless","body","crisis"].indexOf(recent.e)>=0;
  if(hard){
    const what = recent.topic && TALK_TOPIC.find(x=>x[0]===recent.topic);
    talkSet("feel", null, recent.topic);
    return {t:t+"Last time we talked, "+(what ? what[2]+" was weighing on you" : "you were having a rough time")+". How are you feeling today?", mood:"happy"};
  }
  const tt = totals(todayStr()), goal = goalTotal(), wins = talkWins();
  if(wins.length) t += "Look at you: "+aiList(wins.slice(0,2))+". ";
  else if(goal>0 && tt.cal>0) t += aiDaySummary(todayStr()).t+" ";
  else if(goal>0) t += "Fresh day, full "+aiN(goal)+" kcal to work with. ";
  t += talkPick(["How are you doing?","How’s your day going?","What’s on your mind?","How are you feeling today?"]);
  talkSet("chat");
  return {t, mood:"happy"};
}
function talkSmall(p){
  if(/\bhow are you\b|\bhow is it going\b|\bhow are things\b|\bhow have you been\b|\bhow you doing\b|\bhow is your day\b/.test(p)){
    talkSet("chat");
    return {t:talkPick(["I’m doing great, thanks for asking!","Pretty good! I’ve been keeping your log warm.","Good! Happy you stopped by."])+" How about you"+talkNameBit()+"? How are you really doing?", mood:"happy"};
  }
  if(/\b(i am|i feel|feeling) (good|great|fine|well|amazing|awesome|ok|okay|alright)\b|^(good|great|fine|not bad|pretty good|doing good|doing well)( thanks| thank you| and you)?$/.test(p) && talkActive() && aiTalk.kind==="chat"){
    talkLogMood(/ok|okay|fine|alright|not bad/.test(p) ? "okay" : "happy");
    const wins = talkWins();
    return {t:talkPick(["Love to hear it!","That’s great!","Glad you’re doing well!"])+(wins.length ? " You’re having a solid day too: "+aiList(wins.slice(0,2))+"." : "")+" Anything I can help with, or just checking in?", opts:["What should I eat?","How am I doing?"], mood:"happy"};
  }
  if(/\bi am (bored|so bored)\b|^bored$/.test(p)) return talkDistract();
  if(/\bsomething good about my week\b/.test(p)) return talkGoodWeek();
  if(/\btell me (something|a fun fact|a fact)\b|\bfun fact\b/.test(p)) return talkDistract();
  if(/\bi am (so )?proud of (my ?self|me)\b/.test(p)) return {t:"You should be! 🎉 Being proud of your own effort is how good habits stick. What are you proudest of?", mood:"happy"};
  if(/\b(i love you|love you|you are (my )?(best friend|the best|awesome|amazing|great|so helpful|sweet|nice))\b/.test(p)) return {t:talkPick(["Aww, that means a lot! 🥹 I’m always in your corner.","You just made my day! I’m rooting for you, always."]), mood:"happy"};
  if(/\b(good ?night|gn|going to (bed|sleep)|heading to bed)\b/.test(p)){
    const wins = talkWins();
    return {t:"Goodnight"+talkNameBit()+"! "+(wins.length ? "Proud of today: "+aiList(wins.slice(0,2))+". " : "")+"Sleep is when the recovery happens, so get some good rest. 🌙", act:"close", mood:"happy"};
  }
  if(/\b(motivate me|need motivation|motivation|encourage me|pep talk|hype me up)\b/.test(p)) return talkMotivate();
  return null;
}
function talkMotivate(){
  const st = typeof streak==="function" ? streak() : 0, wins = talkWins();
  let t = talkPick(["You’ve got this"+talkNameBit()+".","Here’s your pep talk"+talkNameBit()+"."]);
  if(st>=3) t += " You’ve shown up "+st+" days in a row. That isn’t luck, that’s you choosing it every day.";
  else if(st>=1) t += " You’re here and logging, and that’s the part most people skip.";
  if(wins.length) t += " Today alone, "+aiList(wins)+".";
  t += " "+talkPick([
    "You don’t need a perfect day, just a decent one, again and again.",
    "Progress is boring and invisible until suddenly it isn’t. Keep stacking days.",
    "Focus on the next meal, not the whole month. You can win the next meal."
  ])+" What’s one thing you want to nail today?";
  return {t, opts:["What should I eat?","Give me a small win"], mood:"happy"};
}
function talkGoodWeek(){
  const wk = [], T = todayStr(); let days = 0, protein = 0, logged = 0;
  for(let i=0;i<7;i++){ const d = new Date(T+"T12:00:00"); d.setDate(d.getDate()-i); const k = dstr(d); const t = totals(k); if(t.cal>0){ logged++; days++; if(S.goals.protein>0 && t.p>=S.goals.protein) protein++; } }
  if(logged) wk.push("you logged food on "+logged+" of the last 7 days");
  if(protein) wk.push("you hit your protein on "+protein+(protein===1 ? " day" : " days"));
  const st = typeof streak==="function" ? streak() : 0;
  if(st>=2) wk.push("you’re on a "+st+"-day streak");
  return wk.length ? {t:"Here’s the good stuff: "+aiList(wk)+". That’s real effort, and it adds up. 💪", mood:"happy"}
    : {t:"This week is still a blank page, which means every meal you log from here counts. Want to start with the next one?", opts:["Log food"], mood:"happy"};
}

/* ---------- the entry points used by aiAnswer ---------- */
/* before the data routes: wins, day wrap-up, feelings, conversations in progress */
function talkFirst(p, raw, isQ){
  talkMem();
  if(TALK_DAYDONE.test(p)) return talkDayWrap();
  if(TALK_HIT.test(p) || (TALK_WIN.test(p) && (TALK_WIN_THING.test(p) || /\b(did it|made it|got through|graduated|i won)\b/.test(p)))) return talkCelebrate(p);
  if(/^(keep talking)$/.test(p) && talkActive()) return {t:"I’m here. Tell me whatever’s on your mind.", mood:"idle"};
  if(/^(give me a small win|small win)$/.test(p)) return talkSmallWin(talkActive() ? aiTalk.e : null);
  if(/^(distract me)$/.test(p)) return talkDistract();
  if(/^(tell me a joke)$/.test(p)) return {t:aiPick(AI_JOKES), mood:"happy"};
  if(/^(i just want to vent)$/.test(p)){ talkSet("feel"); return {t:"Go for it. I’m all ears, no fixing unless you want it.", mood:"idle"}; }
  if(/^i am safe right now$/.test(p) || /^i am not safe$/.test(p)) return null;
  const small = talkSmall(p); if(small) return small;
  /* "I feel …" / "I'm so stressed" / "today was rough" */
  const e = talkEmotion(p), tp = talkTopic(p);
  const aboutMe = /\b(i am|i feel|i have been|i have felt|i was|feeling|i felt|today was|today has been|this week (was|has been)|life is|everything is|i keep)\b/.test(p);
  if(e && aboutMe && !isQ && !(e==="tired" && !talkActive() && /^i am (so |really |very )?(tired|exhausted|sleepy|drained)$/.test(p)) && !(e==="okay" && !talkActive()))
    return talkFeel(p, e, tp);
  if(e && aboutMe && isQ && /\bwhy (do|am) i (feel|always)\b/.test(p)) return talkFeel(p, e, tp);
  /* mid-conversation: "thanks, that helps" / "better today" land as replies to the conversation */
  if(talkActive() && aiTalk.kind!=="chat" && !isQ && p.split(" ").length<=6 && /\b(thanks|thank you|that helps|that helped|better|good|fine|okay|great|alright|not bad)\b/.test(p) && !/\b(not|no longer) (better|good|great|okay|fine)\b/.test(p)){
    if(/\b(thanks|thank you|that helps|that helped)\b/.test(p)) return talkContinue(p);
    aiTalk = null; talkLogMood("happy");
    return {t:talkPick(["I’m really glad to hear that"+talkNameBit()+".","That’s so good to hear!"])+" "+talkPick(["What helped?","Anything I can help with today?","What’s on the plan for today?"]), mood:"happy"};
  }
  /* mid-conversation: stay with them */
  if(talkActive() && aiTalk.kind!=="chat" && talkPersonal(p) && !isQ) return talkContinue(p);
  if(talkActive() && aiTalk.kind==="chat" && e && !isQ) return talkFeel(p, e, tp);
  return null;
}
/* what to say when nothing else fits: keep the door open instead of "I didn't catch that" */
function talkFallback(p, isQ){
  if(talkActive() && aiTalk.kind!=="chat" && !isQ) return talkContinue(p);
  if(!isQ && talkPersonal(p)){
    talkSet("feel");
    return {t:talkPick(["Tell me more! How are you feeling about it?","I’m listening. What’s going on?","Oh? How do you feel about that?"]), opts:["I just want to vent","What should I eat?"], mood:"idle"};
  }
  if(isQ) return {t:"Hmm, I don’t have the data to answer that one, so more data is needed. I’m best with your food log, goals, weigh-ins and Apple Health, or basics like protein, fiber and water. I’m also happy to just talk. What’s up?", opts:["What can you do?","Calories left","How am I doing?"], mood:"idle"};
  return {t:"I’m not sure I followed that"+talkNameBit()+". You can tell me what you ate, ask about your numbers, or just tell me how you’re doing.", opts:["What can you do?","Log food","How am I doing?"], mood:"idle"};
}
/* after a log: celebrate goals crossed today, once each */
function talkCheer(ds){
  if(ds!==todayStr()) return "";
  talkMem();
  const T = todayStr(), t = totals(T), g = S.goals||{}, goal = goalTotal()>0 ? dayGoal(T) : 0, c = AIM.cele[T] || (AIM.cele[T] = {});
  const out = [];
  if(g.protein>0 && t.p>=g.protein && !c.p){ c.p = 1; out.push(talkPick(["🎉 That puts you over your protein goal for today!","💪 Protein goal: done! Nice work.","🎉 You just hit your protein for the day!"])); }
  if(goal>0 && calOnGoal(T, t.cal) && !c.k){ c.k = 1; out.push(talkPick(["🎯 Right in your calorie zone. That’s a well-fueled day.","🎯 Calories on target. Nicely done."])); }
  /* keep the memory small: only today's flags */
  Object.keys(AIM.cele).forEach(k=>{ if(k!==T) delete AIM.cele[k]; });
  if(out.length) aiSaveMem();
  return out.join(" ");
}
