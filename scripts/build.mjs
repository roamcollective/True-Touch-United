// TrueTouch United — static site builder (zero dependencies).
// Reads content/*.json (edited through the /admin CMS) and src/templates/*.html,
// and writes the finished site into public/. Run: node scripts/build.mjs
import { readFileSync, writeFileSync, mkdirSync, readdirSync, cpSync, rmSync, existsSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public");

// ---------- content ----------
const content = {};
for (const f of readdirSync(join(ROOT, "content")).filter((f) => f.endsWith(".json"))) {
  content[f.replace(/\.json$/, "")] = JSON.parse(readFileSync(join(ROOT, "content", f), "utf8"));
}
// values the old hand-written pages computed themselves
const fund = content.site.fundraising;
const raised = Number(fund.raised), goal = Number(fund.goal);
content.computed = { pct1: (Math.round((raised / goal) * 1000) / 10).toFixed(1) };

// ---------- escaping / filters ----------
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escAttr = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
// plain text with two helpers for editors: **bold** and a new line = line break
const text = (s) => esc(s).replace(/\*\*(.+?)\*\*/gs, "<strong>$1</strong>").replace(/\r?\n/g, "<br>");
// headings: new line = line break, [[word]] = highlighted word
const spanFor = (cls) => (cls.startsWith("s-") ? '<span style="color:var(--' + cls.slice(2) + ')">' : '<span class="' + cls + '">');
const heading = (s, cls) => {
  const [c1, c2] = cls.split("+");
  let out = esc(s).replace(/\[\[(.+?)\]\]/g, spanFor(c1) + "$1</span>");
  if (c2) out = out.replace(/\(\((.+?)\)\)/g, spanFor(c2) + "$1</span>");
  return out.replace(/\r?\n/g, "<br>");
};
const FILTERS = {
  text,
  a: escAttr,
  raw: (s) => String(s),
  rawnum: (s) => String(s),
  spaced: (s) => String(s).split("").join(" "),
  money: (s) => Number(s).toLocaleString("en-US"),
};
function applyFilter(v, filter) {
  filter = filter || "text";
  if (filter.startsWith("h:")) return heading(v, filter.slice(2));
  const fn = FILTERS[filter];
  if (!fn) throw new Error("Unknown filter: " + filter);
  return fn(v);
}

// ---------- tiny template engine ----------
function tokenize(src) {
  const re = /\{\{([^{}]+?)\}\}/g;
  const out = [];
  let last = 0, m;
  while ((m = re.exec(src))) {
    if (m.index > last) out.push({ t: "str", v: src.slice(last, m.index) });
    out.push({ t: "tag", v: m[1].trim() });
    last = re.lastIndex;
  }
  if (last < src.length) out.push({ t: "str", v: src.slice(last) });
  return out;
}
function parse(tokens) {
  let i = 0;
  function block(stop) {
    const nodes = [];
    while (i < tokens.length) {
      const tk = tokens[i];
      if (tk.t === "str") { nodes.push(tk); i++; continue; }
      const v = tk.v;
      if (stop.includes(v)) return nodes;
      if (v.startsWith("#each ")) {
        i++;
        const m = v.match(/^#each\s+(\S+)(?:\s+sep="([^"]*)")?(?:\s+limit="(\d+)")?$/);
        const body = block(["/each"]);
        i++;
        nodes.push({ t: "each", path: m[1], sep: (m[2] || "").replace(/\\n/g, "\n"), limit: m[3] ? Number(m[3]) : Infinity, body });
      } else if (v.startsWith("#if ")) {
        i++;
        const yes = block(["else", "/if"]);
        let no = [];
        if (tokens[i] && tokens[i].v === "else") { i++; no = block(["/if"]); }
        i++;
        nodes.push({ t: "if", path: v.slice(4).trim(), yes, no });
      } else { nodes.push({ t: "var", v }); i++; }
    }
    return nodes;
  }
  return block([]);
}
function lookup(path, scopes) {
  if (path === ".") return scopes[0].item;
  const parts = path.split(".");
  for (const sc of scopes) {
    let cur = sc.item, ok = true;
    if (cur === null || typeof cur !== "object") continue;
    for (const p of parts) { if (cur != null && typeof cur === "object" && p in cur) cur = cur[p]; else { ok = false; break; } }
    if (ok) return cur;
  }
  return undefined;
}
function render(nodes, scopes, file) {
  let out = "";
  for (const n of nodes) {
    if (n.t === "str") out += n.v;
    else if (n.t === "var") {
      const sc = scopes[0];
      if (n.v.startsWith("@")) {
        const [name, arg] = n.v.slice(1).split(/\s+/);
        const i = sc.index ?? 0;
        if (name === "d") out += Math.min(i + 1, 4);
        else if (name === "n") out += String(i + 1).padStart(2, "0");
        else if (name === "i") out += i;
        else if (name === "seq") out += Math.min(++sc.ctr.n, 4);
        else if (name === "dx") out += i === 0 ? "" : " d" + Math.min(i, 4);
        else if (name === "cyc") { const a = arg.split(","); out += a[i % a.length]; }
        else throw new Error("Unknown @" + name + " in " + file);
        continue;
      }
      const [path, filter] = n.v.split("|").map((s) => s.trim());
      const val = lookup(path, scopes);
      if (val === undefined) throw new Error('Missing content value "' + path + '" used by ' + file);
      out += val === null ? "" : applyFilter(val, filter);
    } else if (n.t === "if") {
      const v = lookup(n.path, scopes);
      const on = Array.isArray(v) ? v.length > 0 : !!v && v !== "false";
      out += render(on ? n.yes : n.no, scopes, file);
    } else if (n.t === "each") {
      const arr = lookup(n.path, scopes) || [];
      const ctr = { n: 0 };
      const parts = arr.slice(0, n.limit).map((item, index) => render(n.body, [{ item, index, ctr }, ...scopes], file));
      out += parts.join(n.sep);
    }
  }
  return out;
}

// ---------- build ----------
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const root = [{ item: content, index: 0, ctr: { n: 0 } }];
const tplDir = join(ROOT, "src", "templates");
let pages = 0;
for (const f of readdirSync(tplDir).filter((f) => f.endsWith(".html"))) {
  const html = render(parse(tokenize(readFileSync(join(tplDir, f), "utf8"))), root, f);
  writeFileSync(join(OUT, f), html);
  pages++;
}
for (const dir of ["images", "admin"]) if (existsSync(join(ROOT, dir))) cpSync(join(ROOT, dir), join(OUT, dir), { recursive: true });

// The editor saves to the branch this deployment edits: main on production, its own branch on previews.
// The server (/api/gh) enforces the same rule, so a preview can never save to the live site.
const cmsBranch = process.env.CMS_GIT_BRANCH
  || (process.env.VERCEL_ENV === "production" ? "main" : process.env.VERCEL_GIT_COMMIT_REF && process.env.VERCEL_GIT_COMMIT_REF !== "main" ? process.env.VERCEL_GIT_COMMIT_REF : "");
const cfgPath = join(OUT, "admin", "config.yml");
if (existsSync(cfgPath) && cmsBranch) {
  writeFileSync(cfgPath, readFileSync(cfgPath, "utf8").replace(/^  branch: ".*"$/m, "  branch: " + JSON.stringify(cmsBranch)));
}
console.log("Editor saves to branch: " + (cmsBranch || "(none: preview of main, saving disabled)"));
console.log("Built " + pages + " pages into public/");
