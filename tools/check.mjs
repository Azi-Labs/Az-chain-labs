#!/usr/bin/env node
/* Az-chain-labs 全站体检 —— 提交前必跑：node tools/check.mjs
   约定沿用 azi36.com 主站：共享资源版本号全站一致、深色规则成对、head 必备项齐全。
   加了新页面：在下面的 PAGES 里补一行，其余检查自动覆盖。 */
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const R = (p) => readFileSync(join(ROOT, p), 'utf8');

const PAGES = [
  { f: 'index.html',                   unit: '',    base: '',    cls: 'home'  },
  { f: 'lessons/01-basics.html',       unit: 'L1',  base: '../', cls: 'ch-l1' },
  { f: 'lessons/02-advanced.html',     unit: 'L2',  base: '../', cls: 'ch-l2' },
  { f: 'lessons/03-mechanics.html',    unit: 'L3',  base: '../', cls: 'ch-l3' },
  { f: 'dashboard/indicator-lab.html', unit: 'LAB', base: '../', cls: 'ch-lab' },
];
const SHARED = ['assets/style.css', 'assets/site.js', 'assets/glossary.js', 'assets/labs.js', 'assets/shell.js'];

let fail = 0, warn = 0;
const bad = (m) => { console.log('  ✗ ' + m); fail++; };
const soft = (m) => { console.log('  ! ' + m); warn++; };
const sec = (t) => console.log('\n' + t);

/* ---------- 1. head 必备项 ---------- */
sec('head 必备项');
const NEED = [
  [/<meta charset=/i, 'charset'],
  [/<meta name="viewport"/i, 'viewport'],
  [/<title>[^<]+<\/title>/i, 'title'],
  [/<meta name="description" content="[^"]{20,}"/i, 'description（至少 20 字）'],
  [/<meta name="theme-color"[^>]*prefers-color-scheme: light/i, 'theme-color 浅色'],
  [/<meta name="theme-color"[^>]*prefers-color-scheme: dark/i, 'theme-color 深色'],
  [/localStorage\.getItem\("azi-theme"\)/, '主题初始化脚本（防深色闪白）'],
  [/<link rel="icon"/i, 'favicon'],
];
for (const p of PAGES) {
  const s = R(p.f);
  for (const [re, name] of NEED) if (!re.test(s)) bad(`${p.f} 缺 ${name}`);
}
if (!fail) console.log('  ✓ 五个页面 head 齐全');

/* ---------- 2. 共享资源版本号全站一致 ---------- */
sec('共享资源版本号');
const vers = new Map();
for (const p of PAGES) {
  const s = R(p.f);
  for (const m of s.matchAll(/(assets\/[\w.-]+)\?v=(\d+)/g)) {
    const k = m[1], v = m[2];
    if (!vers.has(k)) vers.set(k, new Map());
    const g = vers.get(k);
    g.set(v, (g.get(v) || 0) + 1);
  }
}
for (const [file, vs] of vers) {
  if (vs.size > 1) bad(`${file} 版本号不一致：${[...vs.keys()].join(' / ')} —— CDN 会缓存出两份`);
}
if (![...vers.values()].some((v) => v.size > 1)) console.log(`  ✓ ${vers.size} 个共享资源版本号一致`);

/* ---------- 3. 深色规则必须成对 ---------- */
sec('深色规则成对');
const css = R('assets/style.css');
const a = (css.match(/:root\[data-theme="dark"\]/g) || []).length;
const bcount = (css.match(/:root:not\(\[data-theme="light"\]\)/g) || []).length;
if (a !== bcount) bad(`data-theme 块 ${a} 条、媒体查询块 ${bcount} 条，没有成对`);
else console.log(`  ✓ ${a} 对成对出现`);

/* ---------- 4. 页面契约 ---------- */
sec('页面契约');
for (const p of PAGES) {
  const s = R(p.f);
  const m = s.match(/<body([^>]*)>/);
  if (!m) { bad(`${p.f} 没有 body`); continue; }
  const attrs = m[1];
  if (!attrs.includes(`data-unit="${p.unit}"`)) bad(`${p.f} data-unit 应为 "${p.unit}"`);
  if (!attrs.includes(`data-base="${p.base}"`)) bad(`${p.f} data-base 应为 "${p.base}"`);
  if (!attrs.includes(p.cls)) bad(`${p.f} 缺课程点缀类 ${p.cls}`);
  if (p.unit && !/id="railList"/.test(s)) bad(`${p.f} 缺 #railList（左侧目录挂载点）`);
  if (/<style[\s>]/.test(s)) bad(`${p.f} 有内联 <style>，样式应该进 assets/style.css`);
  for (const sh of SHARED) if (!s.includes(sh)) bad(`${p.f} 没有引用 ${sh}`);
}
if (!fail) console.log('  ✓ 五个页面契约正确');

/* ---------- 5. 站内链接指向的文件存在 ---------- */
sec('站内链接');
let links = 0, dead = 0;
for (const p of PAGES) {
  const s = R(p.f);
  const dir = dirname(join(ROOT, p.f));
  for (const m of s.matchAll(/(?:href|src)="([^"#?:]+\.(?:html|css|js|svg|png))(?:\?[^"]*)?"/g)) {
    links++;
    if (!existsSync(resolve(dir, m[1]))) { bad(`${p.f} → ${m[1]} 不存在`); dead++; }
  }
}
if (!dead) console.log(`  ✓ ${links} 条站内链接全部有效`);

/* ---------- 6. site.js 索引与页面对得上 ---------- */
sec('站点索引');
const siteSrc = R('assets/site.js');
const site = (() => { const w = {}; new Function('window', siteSrc)(w); return w.SITE; })();
let miss = 0, chapters = 0, labs = 0;
for (const u of site.units) {
  if (!existsSync(join(ROOT, u.path))) { bad(`site.js 里的 ${u.path} 不存在`); continue; }
  const s = R(u.path);
  for (const c of u.chapters) {
    chapters++;
    labs += c.labs.length;
    // 搜索、首页演示和下一项实验共用片段地址。必须在 JS 启动前就能定位。
    for (const lab of c.labs) {
      if (!/^\d+$/.test(lab.n)) continue;
      const anchor = 'id="lab-' + lab.n + '"';
      if (s.split(anchor).length !== 2) {
        bad(u.path + ' 里实验 ' + lab.n + ' 的定位点缺失或重复');
        miss++;
      }
    }
    if (!s.includes(`id="${c.id}"`)) { bad(`${u.path} 里找不到章节 #${c.id}（${c.t}）`); miss++; }
  }
  /* 只数带编号的实验；附录那种没有编号的面板不算 */
  const real = (s.match(/<span class="lab-id">[^<]*\d[^<]*<\/span>/g) || []).length;
  if (u.labCount && real !== u.labCount) soft(`${u.path} 实际实验 ${real} 个，site.js 写的是 ${u.labCount}`);
}
const labTotal = site.units.reduce((n, u) => n + (u.labCount || 0), 0);
if (labs !== labTotal + 1) soft(`site.js 章节里挂了 ${labs} 个条目，labCount 合计 ${labTotal}（差额应为「附录·全站术语表」这一个不计分面板）`);
if (!miss) console.log(`  ✓ ${site.units.length} 个单元 / ${chapters} 章 / ${labTotal} 个计分实验，索引与页面一致`);

/* ---------- 7. 不该出现的东西 ---------- */
sec('残留检查');
const OLD = ['--paper', '--rule', '--muted', '--ink', '--green-soft', '--red-soft'];
const files = [...PAGES.map((p) => p.f), 'assets/labs.js', 'assets/shell.js', 'assets/home.js',
               'lessons/01-basics.js', 'lessons/02-advanced.js', 'lessons/03-mechanics.js', 'dashboard/indicator-lab.js'];
let old = 0;
for (const f of files) {
  const s = R(f);
  for (const t of OLD) {
    const re = new RegExp(`["'(]${t}(?![a-z-])`, 'g');
    const n = (s.match(re) || []).length;
    if (n) { bad(`${f} 还在用旧变量名 ${t}（${n} 处）`); old++; }
  }
  if (/fonts\.googleapis\.com/.test(s)) bad(`${f} 引用了 Google Fonts —— 本仓库不依赖外部字体`);
  if (/claude\.ai\/code\/artifact/.test(s)) soft(`${f} 还留着 claude.ai 的绝对链接`);
}
if (!old) console.log('  ✓ 没有旧变量名残留，也没有外部字体依赖');

/* ---------- 8. 「深入」弹窗：按钮与模板一一对应 ---------- */
sec('深入弹窗');
let deepBad = 0, deepN = 0;
for (const p of PAGES) {
  const s = R(p.f);
  const btns = [...s.matchAll(/data-deep="([^"]+)"/g)].map((m) => m[1]);
  const tpls = [...s.matchAll(/<template[^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
  for (const b of btns) { deepN++; if (!tpls.includes(b)) { bad(`${p.f} 按钮 data-deep="${b}" 没有对应的 <template id>`); deepBad++; } }
  for (const t of tpls) if (!btns.includes(t)) { bad(`${p.f} 模板 #${t} 没有任何按钮指向它`); deepBad++; }
  for (const m of s.matchAll(/<template(?![^>]*data-title)[^>]*\bid="([^"]+)"/g)) soft(`${p.f} 模板 #${m[1]} 缺 data-title，弹窗标题会退回按钮文字`);
}
if (!deepBad) console.log(`  ✓ ${deepN} 个深入弹窗按钮都有模板`);

/* ---------- 收尾 ---------- */
console.log('\n' + '─'.repeat(46));
if (fail) { console.log(`✗ ${fail} 项不通过${warn ? `，另有 ${warn} 项提醒` : ''}，别推。`); process.exit(1); }
console.log(`✓ 全部通过${warn ? `，${warn} 项提醒` : ''}。`);
