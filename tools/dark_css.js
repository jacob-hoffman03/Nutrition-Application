#!/usr/bin/env node
/* Dark mode for styles.css (2026.12.04-j).
   Every colour that only works on white gets its dark twin, written in place as
   light-dark(light, dark): the light theme stays exactly as it was and the cascade is untouched.
   The dark values come from fuelDarkColor() in js/theme.js, the same rules the app uses for
   colours that JavaScript bakes in.

     node tools/dark_css.js           rewrite styles.css
     node tools/dark_css.js --check   list colours still missing a dark twin (tests/dark_mode.js runs this)

   A colour that works on both (white text on a coloured button, a vivid green, a shadow) is left
   alone. To keep a colour the same on purpose where the rules would change it, write it as
   light-dark(#fff, #fff). Values already inside light-dark() are never touched again. */
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const { fuelDarkColor } = require(path.join(ROOT, "js/theme.js"));
const FILE = path.join(ROOT, "styles.css");

/* the role of a colour, from the property it's in */
function roleOf(prop){
  prop = prop.toLowerCase();
  if(/^-(webkit-)?mask/.test(prop) || prop==="mask-image") return null;
  if(prop==="--bg") return "page";
  /* the macro greys run black → light grey on white; in dark they run near-white → mid grey, the same
     spread as text (FG_GREY), and the same as MAC_COLOR in js/core.js */
  if(/^--(g-)?(carb|pro|fat|fib)$/.test(prop)) return "fg";
  if(prop.startsWith("--")){
    if(/^--(ink|muted|text|fg)\b|-ink$/.test(prop) && prop!=="--m-ink") return "fg";
    if(prop==="--m-ink") return null; /* dark text on the pale meal colours, which stay pale */
    if(/^--(sh|shadow)/.test(prop)) return "shadow";
    return "auto";
  }
  if(prop==="color" || prop==="caret-color" || prop==="-webkit-text-fill-color" || prop.startsWith("text-decoration") || prop==="accent-color") return "fg";
  if(prop==="fill" || prop==="stroke" || prop==="stop-color" || prop==="flood-color") return "art";
  if(prop==="box-shadow" || prop==="text-shadow" || prop==="filter") return "shadow";
  if(/^(background|border|outline|column-rule)/.test(prop)) return "bg";
  return null;
}
const COLOR = /#[0-9a-fA-F]{3,8}\b|rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*(?:,\s*[\d.]+%?\s*)?\)|\bwhite\b|\bblack\b/g;

/* light-dark( ... ) segments, with nested parentheses, are left as they are */
function maskLD(v){
  const keep = [];
  let outS = "", i = 0;
  while(i < v.length){
    const j = v.indexOf("light-dark(", i);
    if(j<0){ outS += v.slice(i); break; }
    outS += v.slice(i, j);
    let depth = 0, k = j + "light-dark".length;
    for(; k < v.length; k++){ if(v[k]==="(") depth++; else if(v[k]===")"){ depth--; if(!depth){ k++; break; } } }
    keep.push(v.slice(j, k)); outS += "\u0000" + (keep.length-1) + "\u0000"; i = k;
  }
  return {s: outS, back: x => x.replace(/\u0000(\d+)\u0000/g, (_, n)=>keep[+n])};
}
function darkenValue(prop, value, found){
  const role = roleOf(prop); if(!role) return value;
  const m = maskLD(value);
  const s = m.s.replace(COLOR, c=>{
    const d = fuelDarkColor(c, role);
    if(!d || d.toLowerCase()===c.toLowerCase()) return c;
    found.push(prop+": "+c+" → "+d);
    return "light-dark("+c+", "+d+")";
  });
  return m.back(s);
}
/* innermost { … } blocks are declaration blocks; comments pass through untouched */
function transform(css){
  const found = [];
  const res = css.replace(/([^{};]*)\{([^{}]*)\}/g, (all, sel, body)=>{
    /* rules written for dark mode only (:root.dark …) already hold dark colours */
    if(/:root\.dark\b/.test(sel.replace(/\/\*[\s\S]*?\*\//g, ""))) return all;
    const parts = body.split(/(\/\*[\s\S]*?\*\/)/);
    const nb = parts.map(seg=>{
      if(seg.startsWith("/*")) return seg;
      return seg.replace(/(^|;|\s)(--[\w-]+|-?[a-zA-Z][\w-]*)(\s*:\s*)([^;]+)/g, (m0, pre, prop, colon, val)=>pre+prop+colon+darkenValue(prop, val, found));
    }).join("");
    return sel+"{"+nb+"}";
  });
  return {css: res, found};
}
if(require.main===module){
  const css = fs.readFileSync(FILE, "utf8");
  /* a { inside a comment would confuse the block scan: comments can't contain braces here */
  const r = transform(css);
  if(process.argv.includes("--check")){
    if(r.found.length){ console.log(r.found.length+" colours without a dark twin:\n  "+r.found.join("\n  ")); process.exit(1); }
    console.log("every colour has its dark twin"); process.exit(0);
  }
  fs.writeFileSync(FILE, r.css);
  console.log("styles.css: "+r.found.length+" colours given a dark twin");
}
module.exports = { transform, roleOf };
