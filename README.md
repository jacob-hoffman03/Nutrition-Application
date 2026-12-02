# Fuel — Personal Nutrition Tracker

A private, phone-first nutrition tracker in the style of the RENPHO Health app, but nutrition-only with extra features:

- Calorie ring + protein/carbs/fat macro bars with daily targets
- Meal sections (breakfast, lunch, dinner, snacks) with per-meal totals
- Food search over your own foods: the ones you create, star or have logged. Fuel ships no built-in foods.
- Serving-size picker when logging, in servings, grams or ounces
- Grams per serving: required on every food you add, so weights, per-100 g comparisons, the Bulk score and the day plan all work from one exact number. Foods missing it, or with numbers that don't add up, are flagged on the Foods page.
- Liquids: a drink's label gives a volume. Choose Liquid on the food form, type the mL or fl oz per serving and a density (grams per mL; presets for water, milk, juice, oil, syrup, honey). Grams are worked out from the two. Log it in servings, grams, mL or fl oz. Named drinks in cups (like "Whole milk, 1 cup") start as liquids.
- Raw or cooked: meat, fish, rice, pasta and dried beans can be marked raw/dry or cooked, with a cooking yield filled in from USDA cooking-yield tables (editable). Log the weight you actually have ("150 g cooked") and Fuel converts it.
- Snapshot entries: every logged entry keeps its own numbers, grams, raw/cooked state, price and the amount you typed, so editing or deleting a food never changes a past day.
- Goal checks: the Goals page flags a plan that disagrees with itself: macros that don't add up to the calorie goal, protein under 1.6 g/kg on a bulk, fat under 20%, a bulk with no surplus, or a target weight the plan moves away from.
- Finished days only: averages, adherence, weekly review and the day-by-day charts count a day once it is over (or closed), so a half-logged morning never drags them down. Totals still include today so far.
- History stays put: each logged day keeps the calorie goal and macro targets it was logged under, so changing your goal re-judges nothing already logged. The diary's week strip, Progress, the heatmap and Analysis all use Monday-to-Sunday weeks.
- Per 100 g: the Foods page can show and sort every food per 100 g instead of per serving.
- Water tracker (fl oz, or mL with metric units), body-weight log with trend chart
- BMI that holds up: kg/m² with exact unit conversions from your 7-day average weight; WHO adult classes, NICE's lower cut-offs as an option, CDC BMI-for-age percentiles for ages 10–19, and a note for 65+. Add your waist and the card shows waist-to-height (NICE), body fat estimated as relative fat mass (Woolcott & Bergman 2018), lean mass and FFMI, so it can tell muscle from fat. Above BMI 30, protein targets use your weight at BMI 30 unless your waist is under half your height.
- 7-day calorie chart, weekly averages, logging streak
- Day-by-day history navigation, JSON data export
- Nutrition helper: tap the middle of the calorie ring and a face pops up with a chat box. It answers from your own data (log, goals, weigh-ins, Apple Health import), logs food by name or with a photo, sets your goal from what you tell it, and says "more data needed" when it doesn't have the data. It only looks up foods you've saved or logged. It runs on the phone (`js/assistant.js`), with no AI service and no download. It also keeps a real conversation (`js/talk.js`): it reflects back how you're feeling and asks follow-up questions, celebrates what you finish with specifics from your data, wraps up your day, checks back on a hard day, and puts safety first (988 for thoughts of self-harm, eating-disorder support for disordered-eating signs). It isn't a therapist and says so.
- Water, fatigue, bloat and adherence (`js/core.js`): drinks you log as food (milk, coffee, shakes, soup) count toward water, and the target rises for fiber supplements, alcohol and high-protein or salty days; powders get a one-tap "mixed in water". Fatigue and bloat read the day you're viewing, scale alcohol and meal size to your profile, count caffeine, carbonation, sugar alcohols and creatine doses, and say what's coming (tomorrow's scale after a salty day). Adherence shows why misses missed, what today still needs, and where your eating is taking your weight. On the diary everything forms one dial of two full circles, with what you've eaten in big numbers in the middle (tap there for the nutrition helper). Over the top, the outer arc fills to maintenance and the inner arc fills your surplus (green once you hit your goal); tap either for your calorie goal. Under the bottom, the inner circle is Fatigue, Bloat and Adherence, each with its name and number curved along it; tap one and Day scores opens at that tab. The outer circle's bottom half shows your calorie zone (deficit, past maintenance, on track) filled to the share of your goal you've eaten, with a tick at maintenance; tap it for what the colours mean.
- Workouts (`js/workouts.js`): the diary's meal card is three panels (Breakfast–Dinner, Snacks + Supplements, Workout). Log an exercise like a food: a starter list by muscle and equipment (machine, barbell, dumbbell, cable…) or your own, sets × reps × weight, how many reps you had left, or minutes, distance and heart rate for cardio. A photo stays with the exercise; edit, undo, repeat a past day, and PRs from estimated 1-rep max (Epley). Apple Health workouts show on their day with calories and heart rate, with the exercises you logged during them grouped under them. Import after a workout and Fuel names the new strength or cardio workouts it found for today and yesterday, and they glow once in the diary. Health never records sets, so a strength workout asks what it trained (Push, Pull, Legs, Upper, Full body, Core) and counts about one hard set every 3.5 minutes after a 5-minute warm-up for those muscles. Exercises you log during it count instead. The panel keeps to three meters, Growth, Recovery and this week's workouts against your target, plus one line when food around a workout needs attention. Growth (hard sets per muscle per week, twice a week, protein 1.6 g/kg, fuel in the 4 h before and protein within 2 h after (or about 5 h after a protein meal before), enough calories, sleep, heavy drinking) scores training days; Recovery (muscle load fading over 72 h, sleep, HRV and resting heart rate vs your normal, yesterday's food) scores rest days. The log form shows what you did last time, the sets and the time; type, equipment, muscles and notes sit behind More. When you under-eat before or after a workout, the Gain or lose tile glows (amber while the window after is still open, red once it's missed) and opens to a timeline of what you ate around it. Sleep comes from Apple Health, or tap your hours in until it syncs. Tap the meters for the Training sheet: Growth, Recovery and Adherence are tabs, each with one line on what it means and its points as a grid of squares; sets per muscle, muscles still recovering and the food around each workout fold below, and the sources sit at the bottom. Calories burned are shown, never added to your goal.
- Meal ideas: Add food shows whole meals for that time of day, put together only from your own foods (chicken + rice + soy sauce), in each food's units ("4 oz", "1 cup"), with their photos. Meals you repeat come at exactly the amounts you log; your goal (Bulk, Lean bulk or Maintain) re-ranks them, and the first card is your goal plan's meal for that slot. Adjust any food, then add the whole meal in one tap (`js/meals.js`).
- Supplement timing: Fuel times the supplements and vitamins you've added (never ones you haven't): morning, midday, evening or night, with the right meal, from research (creatine daily with a meal, vitamin D and fish oil with your fattiest meal, iron in the morning away from dairy and coffee, calcium 500 mg or less with food, magnesium in the evening, no caffeine within 6 hours of bed). Your habit or your own "When to take" choice wins where research allows. Notes come from your data (protein short today, how much of a nutrient your food gave over 7 days). Supplements ride along on breakfast–dinner meal ideas and log to Supplements; the diary shows what's due, and the Supplements sheet shows the full plan with one-tap logging (`js/supps.js`).
- Day plan: the Foods page builds the rest of today from the foods you've added, aimed at your goal. Bulk leans on your most calorie-dense foods, Lean bulk on protein per calorie, Maintain on your macro split. Portions are sized to your calories and protein left, and each meal adds in one tap.
- Goal sorts: Foods page and Add food sort by Bulk (calorie-dense, easy to eat a surplus), Lean (most protein per calorie) or Balanced (closest to your macro split), with the reason under each food.
- Food photos: a photo you add while logging a food (tap its picture on the food screen) stays with that food everywhere.
- Nutrition Analysis: calories by meal, macro rings, your calorie split against your goal's, and today's biggest contributors. The full nutrient list starts folded into Vitamins, Minerals, Fats and Carbs & fiber.
- One colour scale: every bar, ring, line and verdict number runs green (good) → yellow (medium) → red (bad), blended smoothly, flipped where high is bad (fatigue, bloat, sodium). Macros are black → light grey, meals orange → pale yellow, progress with no verdict uses your theme colour, and the calorie and surplus arcs stay white and grey.
- Look: Poppins for every word and number, tight corners (10 px cards, 5–6 px controls), white cards with hairline edges on a soft grey page, small uppercase page titles and section labels, and a flat white tab bar with an accent dash over the active tab. Your theme colour fills one card per page (Diary intake, Progress weight, Profile goal, Calorie Goal), the + button and main buttons; selected chips are black.
- Short by default: cards and sheets lead with the number and one line on what to do. The research, citations and method behind a number fold under "Research and sources", "How it's worked out" or "Where the numbers come from", one tap away.
- One layout everywhere: every sheet works like the Training sheet. It opens with one line on what it means. The numbers show as squares (label, value, thin bar, one line why; tap for the whole line), and the reasons behind a score show as short cards. Detail folds by topic: a "Label: detail" paragraph folds under its label, while the lead line and safety notes stay open. Where a page or sheet covers several things, squares on top work as tabs:
  - Day scores in Information: Adherence, Fatigue, Bloat
  - Training: Growth, Recovery, Adherence
  - Groceries: List, Add, Running low, each with its count
  - Medal case: All, or one rarity
- Other folds and squares: Progress's weekly review is a grid of squares, Calorie Goal folds the BMR math, and the custom food form folds price, store and the grocery switch (they open when a food has them set).

All data is stored in the phone's browser (localStorage). Nothing you log is sent to any server. The only outside request is the Poppins font, which loads from Google Fonts.

## Deploy to Cloudflare Pages (free, your own link)

1. In the [Cloudflare dashboard](https://dash.cloudflare.com), go to **Workers & Pages → Create → Pages → Connect to Git**.
2. Select this repository (`Nutrition-Application`).
3. Build settings: **no build command**, **output directory** = `/` (the site is static files: `index.html`, `styles.css`, `js/`).
4. Deploy. You'll get a `*.pages.dev` link.

## Add to iPhone home screen

1. Open your Pages link in **Safari**.
2. Tap **Share** → **Add to Home Screen** → **Add**.

The app then opens full-screen like a native app. On iPhone a home-screen app keeps its own storage, apart from Safari's: to move your data, use Export in one and Import in the other. It does not work offline: there is no service worker, so the page needs a network connection to load. Your logged data stays on your phone.

## Tests

The tests boot the real app (`index.html` with `styles.css` and `js/*.js` inlined back in by `tests/_harness.js`) in [jsdom](https://github.com/jsdom/jsdom). With Node.js installed:

```bash
npm install --no-save jsdom
node tests/run_all.js
```

A few tests replay a private data export (`fuel-data-8.json`). It is never committed; put it in `tests/fixtures/` (git-ignored) or set `FUEL_FIXTURE=/path/to/file`. Without it those tests are skipped, not failed.
