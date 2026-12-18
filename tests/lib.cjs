// E2E 共用：瀏覽器、CDN 改用本機 node_modules、order-batcher 與 after-service 掛在同一個網域（http://t.local）
const {chromium} = require('playwright');
const fs = require('fs'), path = require('path');
const NM = process.env.LIBS || path.join(__dirname, 'node_modules');
const OB = path.join(__dirname, '..'), AS = path.join(__dirname, '..', '..', 'after-service');
const XLSX = require(path.join(NM, 'xlsx'));
function chromePath(){
  if(process.env.PW_CHROME) return process.env.PW_CHROME;
  try{ if(fs.existsSync(chromium.executablePath())) return undefined; }catch(e){}
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(process.env.LOCALAPPDATA || path.join(require('os').homedir(), '.cache'), 'ms-playwright');
  const dirs = fs.existsSync(root) ? fs.readdirSync(root).filter(d => /^chromium-\d+$/.test(d)).sort((x, y) => +y.split('-')[1] - +x.split('-')[1]) : [];
  for(const d of dirs) for(const exe of ['chrome-win64/chrome.exe', 'chrome-linux64/chrome', 'chrome-linux/chrome']){ const f = path.join(root, d, exe); if(fs.existsSync(f)) return f; }
  throw new Error('找不到 chromium：請設定 PW_CHROME');
}
const MAP = {
  'jszip/3.10.1/jszip.min.js': 'jszip/dist/jszip.min.js', 'pdf-lib/1.17.1/pdf-lib.min.js': 'pdf-lib/dist/pdf-lib.min.js',
  'pdf.js/3.11.174/pdf.min.js': 'pdfjs-dist/build/pdf.min.js', 'pdf.js/3.11.174/pdf.worker.min.js': 'pdfjs-dist/build/pdf.worker.min.js',
  'xlsx-js-style@1.2.0/dist/xlsx.bundle.js': 'xlsx-js-style/dist/xlsx.bundle.js', 'xlsx/0.18.5/xlsx.full.min.js': 'xlsx/dist/xlsx.full.min.js',
  'qrcodejs/1.0.0/qrcode.min.js': 'qrcodejs/qrcode.min.js', 'firebase-app-compat.js': 'firebase/firebase-app-compat.js',
  'firebase-auth-compat.js': 'firebase/firebase-auth-compat.js', 'firebase-firestore-compat.js': 'firebase/firebase-firestore-compat.js',
};
async function open(){
  const browser = await chromium.launch({executablePath: chromePath()});
  const ctx = await browser.newContext({viewport: {width: 1400, height: 900}, acceptDownloads: true});
  await ctx.route(/^https:\/\//, r => { const u = r.request().url(), k = Object.keys(MAP).find(k => u.endsWith(k));
    if(!k) return r.fulfill({status: 404, body: ''}); r.fulfill({contentType: 'application/javascript', body: fs.readFileSync(path.join(NM, MAP[k]))}); });
  await ctx.route('http://t.local/**', r => { const u = new URL(r.request().url()).pathname;
    const file = u.startsWith('/after-service/') ? path.join(AS, 'index.html') : path.join(OB, path.basename(u));
    fs.existsSync(file) && fs.statSync(file).isFile() ? r.fulfill({contentType: 'text/html; charset=utf-8', body: fs.readFileSync(file)}) : r.fulfill({status: 404, body: ''}); });
  const errs = [];
  const watch = (p, tag) => { p.notes = []; p.on('pageerror', e => errs.push(`${tag}: ${e.message}`)); p.on('dialog', d => { p.notes.push(d.message()); d.accept(); });
    p.on('console', m => { const t = m.text(); if(t.startsWith('[notice] ')) p.notes.push(t.slice(9)); else if(m.type() === 'error' && !/Failed to load resource/.test(t)) errs.push(`${tag} console: ${t}`); }); return p; };
  return {browser, ctx, errs,
    ob: async () => { const p = watch(await ctx.newPage(), 'OB'); await p.goto('http://t.local/order-batcher/order-batcher.html'); return p; },
    as: async () => { const p = watch(await ctx.newPage(), 'AS'); await p.goto('http://t.local/after-service/'); await p.waitForFunction(() => BASE.settings != null); await p.waitForTimeout(500); return p; }};
}
function checker(){ const s = {pass: 0, fail: 0};
  s.ok = (name, cond, extra = '') => { if(cond){ s.pass++; console.log('✓', name); } else { s.fail++; console.log('✗', name, extra); } };
  s.end = () => { console.log(`\n${s.pass} 通過、${s.fail} 失敗`); process.exit(s.fail ? 1 : 0); }; return s; }
function book(file, sheets){ const wb = XLSX.utils.book_new(); sheets.forEach(([n, a]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(a), n)); XLSX.writeFile(wb, file); return file; }
module.exports = {open, checker, book, XLSX, fs, path, NM};
