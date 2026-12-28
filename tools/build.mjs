// Splits the full site into two pages.
//   node tools/build.mjs full.html out/
//   out/index.html   free page: A1 only. A2 and B1 content is REMOVED, not hidden.
//   out/member.html  full page for members. Never commit it: /dev/ uploads it to Firestore.
// Needs: npm i --no-save acorn
import fs from "node:fs";
import path from "node:path";
import * as acorn from "acorn";

const [, , src, out] = process.argv;
if (!src || !out) { console.error("usage: node tools/build.mjs full.html out/"); process.exit(1); }
const html = fs.readFileSync(src, "utf8");
const PAID = new Set(["A2", "B1"]);
const TEST_A2 = 10;                    // the level test needs ten A2 questions; they stay in the free page

// Whole blocks that only hold A2 or B1 content
const DROP = new Set(["a2DeMap", "artxA2", "a2GramJs", "b1Full1-grammar", "b1Full2-vocab", "b1Full3-lesen", "b1Full4-exams", "b1Full5-units", "b1Full6-practice", "b1Full7-games"]);
// Named data inside shared blocks -> what the free page gets instead
const NAMED = {
  a2CourseUnits: "{}", B1GR: "[]", B1V: "[]", B1SEPV: "[]", "window.LB_A2": "[]", "a1PlusJs:U2": "{}",
  "XC.a2": '""', "XC.b1": '""', "XC.hb": "[]", EXAM_B1: "{hoeren:[],lesen:[],schreiben:[],sprechen:{}}"
};
// Lists of names that the locked study plan still shows
const KEEP = new Set(["units", "TM_MIN", "levelNames"]);
// Dictionaries: entries that only the removed content used are removed too
const MAPS = ["I18N_DATA", "I18N_EXACT", "DEMAP", "RUMAP", "EXTRA", "RUV", "VX", "VPH", "PHR_PH"];

const lit = n => n && n.type === "Literal" && typeof n.value === "string" ? n.value : null;
const key = p => p.key ? String(p.key.name ?? p.key.value) : "";
const parse = code => { try { return acorn.parse(code, {ecmaVersion: "latest", sourceType: "script"}); } catch (e) { throw new Error(e.message + " near: " + code.slice(Math.max(0, e.pos - 120), e.pos + 60)); } };
function walk(n, f, up = []) {
  if (!n || typeof n !== "object") return;
  if (Array.isArray(n)) { for (const x of n) walk(x, f, up); return; }
  if (!n.type || f(n, up) === false) return;
  for (const k in n) if (k !== "type") walk(n[k], f, [...up, n]);
}
function apply(code, cuts) {
  cuts.sort((a, b) => b[0] - a[0]);
  let end = Infinity;
  for (const [s, e, t] of cuts) { if (e > end) throw new Error("overlap"); code = code.slice(0, s) + t + code.slice(e); end = s; }
  return code;
}
// Replaces a list by the items that stay
const listOf = (code, items) => items.map(e => code.slice(e.start, e.end)).join(",\n");

// The level an item belongs to: ["A2", …] or {lv:"A2", …}
const level = e => e && (e.type === "ArrayExpression" ? e.elements.length > 2 && lit(e.elements[0]) :
  e.type === "ObjectExpression" ? lit(e.properties.find(p => ["lv", "level"].includes(key(p)))?.value) : null);

let removed = "", kept10 = 0;
const seen = new Set();
function strip(id, code) {
  const cuts = [], ast = parse(code);
  const cut = (n, t) => { removed += code.slice(n.start, n.end) + "\n"; cuts.push([n.start, n.end, t]); return false; };
  const nameOf = up => {                       // XC.a2, window.LB_A2, vocab …
    const parts = [];
    for (let i = up.length - 1; i >= 0; i--) {
      const u = up[i];
      if (u.type === "Property") parts.unshift(key(u));
      else if (u.type === "VariableDeclarator") { parts.unshift(u.id.name); break; }
      else if (u.type === "AssignmentExpression") { parts.unshift(code.slice(u.left.start, u.left.end)); break; }
      else if (u.type !== "ObjectExpression") return "";
    }
    return parts.join(".");
  };
  walk(ast, (n, up) => {
    if (n.type === "VariableDeclarator" && n.init?.type === "CallExpression" && NAMED[n.id.name]) { seen.add(n.id.name); return cut(n.init, NAMED[n.id.name]); }
    if (!["ObjectExpression", "ArrayExpression", "Literal", "TemplateLiteral"].includes(n.type)) {
      // vocab.A2.push(…), grammar.B1=[…]
      if (n.type === "CallExpression" && /\.(A2|B1)\.(push|unshift|splice)(\.apply)?$/.test(code.slice(n.callee.start, n.callee.end))) return cut(n, "0");
      // B1V.push(…), STORIES.push({lv:"B1",…},…)
      if (n.type === "CallExpression" && /\.push$/.test(code.slice(n.callee.start, n.callee.end))) {
        if (NAMED[code.slice(n.callee.start, n.callee.end - 5)] !== undefined) return cut(n, "0");
        const paid = n.arguments.filter(a => PAID.has(level(a)) && a.end - a.start > 60);
        if (paid.length) {
          paid.forEach(a => { removed += code.slice(a.start, a.end) + "\n"; });
          cuts.push([n.arguments[0].start, n.arguments.at(-1).end, listOf(code, n.arguments.filter(a => !paid.includes(a)))]);
          return false;
        }
      }
      if (n.type === "AssignmentExpression" && /\.(A2|B1)$/.test(code.slice(n.left.start, n.left.end)) && n.end - n.start > 300 && !/^units/.test(code.slice(n.left.start, n.left.end))) return cut(n.right, n.right.type === "ObjectExpression" ? "{}" : "[]");
      return;
    }
    if (up[up.length - 1]?.type === "Property" && up[up.length - 1].key === n) return;
    const name = nameOf(up), full = NAMED[id + ":" + name] !== undefined ? id + ":" + name : name;
    if (NAMED[full] !== undefined) { seen.add(full); return cut(n, NAMED[full]); }
    if (n.type === "ArrayExpression" && (name === "U" || name === "Q")) {     // B1 units and B1 quiz questions
      const fn = up.filter(u => u.type === "FunctionExpression").pop(), text = fn ? code.slice(fn.start, fn.end) : "";
      if (text.includes(name === "U" ? "window.b1CourseUnits=" : 'id:"b1q"')) { seen.add("B1 " + name); return cut(n, "[]"); }
    }
    if (KEEP.has(name.split(".")[0])) return false;
    const parent = up[up.length - 1];
    if (parent?.type === "Property" && parent.value === n && PAID.has(key(parent)) && n.end - n.start > 200) {
      const sub = n.type === "ObjectExpression" ? n.properties.map(p => key(p) + ":" + (p.value.type === "ObjectExpression" ? "{}" : "[]")).join(",") : "";
      return cut(n, n.type === "ArrayExpression" ? "[]" : "{" + sub + "}");
    }
    if (n.type === "ArrayExpression" && n.elements.length > 3) {
      if (n.elements.some(e => PAID.has(level(e)) && e.end - e.start > 60)) {
        let k = 0;
        const stay = n.elements.filter(e => !PAID.has(level(e)) || (name === "QUESTIONS_DATA" && level(e) === "A2" && ++k <= TEST_A2));
        if (name === "QUESTIONS_DATA") kept10 = k;
        n.elements.filter(e => !stay.includes(e)).forEach(e => { removed += code.slice(e.start, e.end) + "\n"; });
        cuts.push([n.start, n.end, "[" + listOf(code, stay) + "]"]);
        return false;
      }
    }
  });
  return apply(code, cuts);
}

const SCRIPT = /<script(?: id="([^"]*)")?>([\s\S]*?)<\/script>/g;
const blocks = f => page => page.replace(SCRIPT, (all, id = "", code) => f(all, id, code));
let page = blocks((all, id, code) => {
  if (DROP.has(id)) { removed += code + "\n"; return ""; }
  return all.replace(code, () => strip(id, code));
})(html);

// ---- dictionaries ----
const strings = code => { const s = []; walk(parse(code), n => { if (lit(n)) s.push(n.value); else if (n.type === "TemplateElement") s.push(n.value.cooked ?? n.value.raw); else if (n.type === "Property" && n.key.type === "Identifier") s.push(n.key.name); }); return s; };
const isMap = (n, up, code) => {
  const p = up[up.length - 1];
  if (n.type !== "ObjectExpression" || n.properties.length < 4) return false;
  if (p?.type === "VariableDeclarator") return MAPS.includes(p.id.name);
  return p?.type === "CallExpression" && code.slice(p.callee.start, p.callee.end) === "Object.assign" && MAPS.includes(p.arguments[0].name) && p.arguments[0].name;
};
// all strings of a page outside the keys of the dictionaries, plus dictionary values
function used(p, withValues) {
  const s = [p.replace(SCRIPT, "")];
  blocks((all, id, code) => {
    const ast = parse(code), skip = [];
    walk(ast, (n, up) => { if (isMap(n, up, code)) { skip.push(n); return false; } });
    s.push(...strings(apply(code, skip.map(n => [n.start, n.end, "({})"]))));
    if (withValues) skip.forEach(n => n.properties.forEach(q => s.push(...strings("(" + code.slice(q.value.start, q.value.end) + ")"))));
    return all;
  })(p);
  return s.join("\u0001");
}
const gone = (() => { let t = ""; try { t = JSON.stringify(removed); } catch { } return removed + t; })().replace(/\\(["'`])/g, "$1");
let droppedKeys = 0;
for (let pass = 0, last = -1; pass < 6 && last !== droppedKeys; pass++) {
  last = droppedKeys;
  const live = used(page, true);
  page = blocks((all, id, code) => {
    const cuts = [];
    walk(parse(code), (n, up) => {
      if (!isMap(n, up, code)) return;
      const stay = n.properties.filter(q => {
        const k = key(q), bare = k.replace(/^[·\s\d.]+/, "").trim();
        if (k.length < 4 || live.includes(k) || (bare.length > 3 && live.includes(bare))) return true;
        if (!gone.includes(k) && !(bare.length > 5 && gone.includes(bare))) return true;
        removed += code.slice(q.start, q.end) + "\n"; droppedKeys++;
        return false;
      });
      if (stay.length < n.properties.length) cuts.push([n.start, n.end, "{" + listOf(code, stay) + "}"]);
      return false;
    });
    return cuts.length ? all.replace(code, () => apply(code, cuts)) : all;
  })(page);
}

const missing = [...Object.keys(NAMED), "B1 U", "B1 Q"].filter(k => !seen.has(k));
if (missing.length) throw new Error("not found, so nothing was removed: " + missing.join(", "));
if (kept10 < TEST_A2) throw new Error("level test needs A2 questions");
// Members go straight to app/ (app/ sends them back with ?stay when the membership is over)
page = page.replace(/<head>/, () => '<head>\n<script>try{if(localStorage.getItem("stl-member")&&!/[?&]stay/.test(location.search))location.replace("app/");}catch(e){}</script>');
page = page.replace('<script id="stAuthJs">', () => '<script>window.ST_FREE=1;</script>\n<script id="stAuthJs">');
if (!page.includes("window.ST_FREE=1;")) throw new Error("stAuthJs not found");

// The member page is served from app/, one folder down.
const member = html.replace('SDK="./assets/', 'SDK="../assets/').replace('dv.href="dev/"', 'dv.href="../dev/"').replace(/<script id="stAuthJs">/, () => '<script>window.ST_MEMBER=1;</script>\n<script id="stAuthJs">');
fs.mkdirSync(out, {recursive: true});
fs.writeFileSync(path.join(out, "index.html"), page);
fs.writeFileSync(path.join(out, "member.html"), member);
fs.writeFileSync(path.join(out, "removed.txt"), removed);
console.log(`free ${(page.length / 1e6).toFixed(2)}M chars, member ${(member.length / 1e6).toFixed(2)}M, ${droppedKeys} dictionary entries removed`);
