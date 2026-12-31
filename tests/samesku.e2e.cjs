// 同一個 SKU、廠商中文品名兩種寫法：order-batcher → 播種頁 會不會分成兩行（2026-12-08 同仁疑慮）
// 流程：真的 order-batcher 匯入訂單檔 → 取出發布播種要送的資料（seedRounds／seedBatches）→ 丟進真的播種頁（?demo=1）的撿貨清單／放籃清單函式。v1.65 起應全部通過
// 執行：cd tests && node samesku.e2e.cjs    （播種頁 repo 放在 ../../seeding，或設定 SEEDING=路徑）
const {chromium} = require('playwright');
const fs = require('fs'), path = require('path');
const NM = process.env.LIBS || path.join(__dirname, 'node_modules');
const OB = path.join(__dirname, '..'), SEED = process.env.SEEDING || path.join(OB, '..', 'seeding'), TMP = require('os').tmpdir();
const XLSX = require(path.join(NM, 'xlsx'));
const MAP = {
  'jszip/3.10.1/jszip.min.js': 'jszip/dist/jszip.min.js', 'pdf-lib/1.17.1/pdf-lib.min.js': 'pdf-lib/dist/pdf-lib.min.js',
  'pdf.js/3.11.174/pdf.min.js': 'pdfjs-dist/build/pdf.min.js', 'pdf.js/3.11.174/pdf.worker.min.js': 'pdfjs-dist/build/pdf.worker.min.js',
  'xlsx-js-style@1.2.0/dist/xlsx.bundle.js': 'xlsx-js-style/dist/xlsx.bundle.js', 'xlsx/0.18.5/xlsx.full.min.js': 'xlsx/dist/xlsx.full.min.js',
  'qrcodejs/1.0.0/qrcode.min.js': 'qrcodejs/qrcode.min.js', 'firebase-app-compat.js': 'firebase/firebase-app-compat.js',
  'firebase-auth-compat.js': 'firebase/firebase-auth-compat.js', 'firebase-firestore-compat.js': 'firebase/firebase-firestore-compat.js',
};
let pass = 0, fail = 0; const errs = [];
const ok = (name, cond, extra = '') => { if(cond){ pass++; console.log('✓', name); } else { fail++; console.log('✗', name, extra); } };

const A = 'mollis無痕日拋褲-2號 (咖)', B = '莫莉絲 無痕日拋內褲 2號 咖啡色', B0 = B, SKU = 'MU-F032';
// 散單：每單都混別的商品，避免變成批次；第 1 單同時有 A 和 B
function makeFile(f, skuA, skuB, batch, nameB){
  const B = nameB || B0;
  const rows = [['單號', '收件人', '收件人電話', '收件人地址', '物流方式', '商品編號', '商品名稱', '數量']];
  const add = (id, sku, nm, q = 1) => rows.push([id, '客' + id, '0912' + String(id).padStart(6, '0').slice(-6), '台北市測試路' + id + '號', '7-11超商', sku, nm, q]);
  for(let k = 1; k <= 12; k++){
    const id = 'T' + (1000 + k);
    if(k === 1){ add(id, skuA, A); add(id, skuB, B); }
    else add(id, k % 2 ? skuA : skuB, k % 2 ? A : B);
    if(!batch) add(id, 'MU-X' + k, '其他商品' + k);   // 每單不同，全部變散單
  }
  // 批次模式：再加 40 張只買 A 或只買 B 的單（同內容＝批次）
  if(batch) for(let k = 1; k <= 40; k++) add('B' + (2000 + k), k % 2 ? skuA : skuB, k % 2 ? A : B);
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), '工作表1'); XLSX.writeFile(wb, f);
}
async function route(page){
  await page.route(/^https:\/\/(cdnjs|cdn\.jsdelivr|www\.gstatic)/, r => {
    const u = r.request().url(), k = Object.keys(MAP).find(k => u.endsWith(k));
    if(!k) return r.fulfill({status: 404, body: ''});
    r.fulfill({contentType: 'application/javascript', body: fs.readFileSync(path.join(NM, MAP[k]))});
  });
  await page.route('http://t.local/**', r => { const u = new URL(r.request().url()), f = path.basename(u.pathname);
    r.fulfill({contentType: 'text/html; charset=utf-8', body: fs.readFileSync(f === 'seeding.html' ? path.join(SEED, f) : path.join(OB, f))}); });
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.dialogs = []; page.on('dialog', d => { page.dialogs.push(d.message()); d.accept(); });
  page.on('console', m => { const t = m.text(); if(t.startsWith('[notice] ')){ page.dialogs.push(t.slice(9)); page.evaluate(() => document.querySelectorAll('.notice').forEach(n => n.remove())).catch(() => {}); } });   // v1.87 只有「確定」的跳窗改成頁面提示條；收到就關掉，免得蓋住後面要按的按鈕
}
// order-batcher：匯入 → 發布播種要送的波次；skuMap＝SKU 對照表（存在瀏覽器）
async function obRounds(browser, skuA, skuB, skuMap = {}, sgName = {}, batch = false, pre = null, nameB = null){
  const f = path.join(TMP, 'ob_samesku.xlsx'); makeFile(f, skuA, skuB, batch, nameB);
  const ctx = await browser.newContext({acceptDownloads: true}), page = await ctx.newPage();
  await ctx.addInitScript(([s, g]) => { if(!sessionStorage.getItem('__s')){ localStorage.setItem('ezfun-order-batcher-sku', s); localStorage.setItem('ezfun-order-batcher-sgname', g); sessionStorage.setItem('__s', '1'); } }, [JSON.stringify(skuMap), JSON.stringify(sgName)]);
  await route(page); await page.goto('http://t.local/order-batcher.html');
  if(pre) await page.evaluate(pre);
  await page.setInputFiles('#file', f); await page.locator('.stats').waitFor({timeout: 15000});
  await page.evaluate(() => { $('#maxKinds').value = ''; group(); });   // v2.49 不受種數預設影響
  const out = await page.evaluate(() => ({rounds: seedRounds(), batches: seedBatches(), sku: Object.fromEntries(skuNames().map(n => [n, skuOf(n)])),
    skuTab: skuTable(), sgAlert: !!document.querySelector('#sgNameAlert'),
    warn: [...document.querySelectorAll('.alert, .warn, .warns li, #msgs *')].map(e => e.innerText).join('\n'),
    sgT1: (() => { const o = state.parsed.orders.get('T1001'), si = SG_HEADERS.indexOf('商品SKU'), qi = SG_HEADERS.indexOf('商品數量'), ni = SG_HEADERS.indexOf('商品名稱');
      return sgSheetRows([o]).slice(1).filter(r => /F03/i.test(r[si])).map(r => `${r[si]}｜${r[ni]}｜${r[qi]}`); })()}));
  // SG 出庫單下載：看會不會擋
  page.dialogs.length = 0; await page.evaluate(() => { state.outSys = state.outSys || 'sg'; }); await page.click('#dlSg').catch(() => {}); await page.waitForTimeout(300);
  out.sgDialogs = [...page.dialogs]; await ctx.close(); return out;
}
// 播種頁：真的 pickList（撿貨清單）／productsOf（以商品為主放籃）
async function seedLines(browser, rounds){
  const ctx = await browser.newContext(), page = await ctx.newPage();
  await route(page); await page.goto('http://t.local/seeding.html?demo=1'); await page.waitForTimeout(500);
  const r = await page.evaluate(rs => rs.map(r => ({pick: pickList({...r, placed: {}, flags: {}}).map(p => ({name: p.name, sku: p.sku, all: p.all})),
    prod: productsOf({...r, placed: {}, flags: {}}).map(p => ({name: p.name, sku: p.sku, total: p.total}))})), rounds);
  await ctx.close(); return r;
}
const linesOf = (lines, pred) => lines.flatMap(x => x.pick).filter(pred);
const isTarget = p => /日拋/.test(p.name) || p.name === SGN || /F032/i.test(p.sku);
const SGN = 'mollis無痕日拋褲-2號(咖)';

(async () => {
  const browser = await chromium.launch(process.env.PW_CHROME ? {executablePath: process.env.PW_CHROME} : {});
  const CASES = [
    // [名稱, A 的 SKU, B 的 SKU, SKU 對照表, 期望播種頁幾行]
    ['① 兩種品名，訂單檔 SKU 都填 MU-F032', SKU, SKU, {}, 1],
    ['② B 的 SKU 大小寫不同（mu-f032）', SKU, 'mu-f032', {}, 1],
    ['③ B 的 SKU 前後有空白／全形（ＭＵ－Ｆ０３２）', SKU, 'ＭＵ－Ｆ０３２', {}, 1],
    ['④ B 的訂單檔 SKU 空白，SKU 對照表也沒填（沒有 SKU 無從判斷，維持 2 行，SG 出庫單擋缺 SKU）', SKU, '', {}, 2],
    ['⑤ B 的訂單檔 SKU 空白，SKU 對照表填 MU-F032', SKU, '', {[B]: SKU}, 1],
    ['⑥ 訂單檔都沒有 SKU，SKU 對照表都填 MU-F032', '', '', {[A]: SKU, [B]: SKU}, 1],
    ['⑦ ① 再把兩個的 SG 商品名稱填成同一個', SKU, SKU, {}, 1, {[A]: SGN, [B]: SGN}],
    ['⑧ 批次：40 張只買 A 或只買 B、12 張散單', SKU, SKU, {}, 1, {}, true],
    // ---- SKU 對照表 ----
    ['⑨ 訂單檔 B 的 SKU 寫錯（MU-F031），SKU 對照表填 MU-F032（對照表優先？）', SKU, 'MU-F031', {[B]: SKU}, 1],
    ['⑩ 對照表記的是「莫莉絲 無痕…」，這次廠商少一個空白、訂單檔沒 SKU', SKU, '', {[B]: SKU}, 1, {}, false, null, '莫莉絲無痕日拋內褲 2號 咖啡色'],
    ['⑪ 訂單檔 B 的 SKU 寫錯（MU-F32），之前發布時做過 SKU 更正 → MU-F032', SKU, 'MU-F32', {}, 1, {}, false, () => { skuFixAll[skuFixKey('MU-F32')] = 'MU-F032'; saveSkuFix(); }],
    // ---- v1.66 ----
    ['⑬ ① 只有 B 填了 SG 商品名稱（亂填）：B 已併入 A，那格不會用到、不該跳紅框', SKU, SKU, {}, 1, {[B]: 'mollis無痕日拋褲-9號(紅)'}],
    ['⑭ 同一個品名，SKU 只差大小寫（MU-F032／mu-f032）：品名不該多出（SKU）', SKU, 'mu-f032', {}, 1, {}, false, null, A],
    ['⑫ 對照表填錯：B → MU-F031（訂單檔是對的 MU-F032；照對照表分 2 行，但要黃框提醒）', SKU, SKU, {[B]: 'MU-F031'}, 2],
  ];
  for(const [nm, sa, sb, map, want, sg = {}, batch = false, pre = null, nameB = null] of CASES){
    console.log('\n' + nm);
    const ob = await obRounds(browser, sa, sb, map, sg, batch, pre, nameB);
    const sl = await seedLines(browser, ob.rounds);
    const t = linesOf(sl, isTarget);
    console.log('   order-batcher SKU：', JSON.stringify(Object.fromEntries(Object.entries(ob.sku).filter(([n]) => /日拋/.test(n)))), '散單波次', ob.rounds.length, '批次', ob.batches.length);
    console.log('   播種頁撿貨清單：', t.map(p => `${p.name}｜${p.sku || '（無SKU）'}｜${p.all}件`).join('  ／  '));
    console.log('   SG 出庫單下載：', ob.sgDialogs.length ? ob.sgDialogs[0].split('\n').slice(0, 3).join(' ') : '沒跳提示');
    ok(`${nm} → 播種頁 ${want} 行`, t.length === want, `實際 ${t.length} 行`);
    ok(`${nm} → SG 出庫單沒有被「同一個 SKU」擋下`, !ob.sgDialogs.some(m => m.includes('同一個 SKU')), ob.sgDialogs[0]);
    if(want === 1){
      const names = new Set(t.map(p => p.name)); ok(`${nm} → 播種頁每一籃顯示同一個名稱`, ob.rounds.every(r => r.orders.every(o => o.items.filter(it => /日拋/.test(it.name)).every(it => names.has(it.name)))));
      if(!nm.startsWith('⑭')) ok(`${nm} → SKU 對照分頁標「已併入」`, ob.skuTab.includes('已併入'));
      if(!nm.startsWith('⑭')) ok(`${nm} → 畫面黃框列出合併`, /已當成同一個商品/.test(ob.warn), ob.warn.slice(0, 200));
      ok(`${nm} → SG 出庫單第 1 單（同時買 A、B）合成一列 2 件`, ob.sgT1.length === 1 && ob.sgT1[0].endsWith('｜2'), JSON.stringify(ob.sgT1));
    }
    if(want === 1 && !nm.startsWith('⑭') && !Object.keys(sg).length) ok(`${nm} → 合併後名稱＝訂單檔第一列的「${A}」`, t.every(p => p.name === A), t.map(p => p.name).join('／'));
    if(nm.startsWith('⑬')){
      ok(`${nm} → 播種頁名稱用 A，不用 B 亂填的`, t.every(p => p.name === A), t.map(p => p.name).join('／'));
      ok(`${nm} → 沒有跳 SG 商品名稱紅框`, !ob.sgAlert);
      ok(`${nm} → SKU 對照分頁說明那格不會用到`, ob.skuTab.includes('不會用到'));
    }
    if(nm.startsWith('⑭')) ok(`${nm} → 品名沒有（SKU）`, t.every(p => !/（/.test(p.name)), t.map(p => p.name).join('／'));
    if(nm.startsWith('⑨') || nm.startsWith('⑫')) ok(`${nm} → 黃框提醒 SKU 跟訂單檔不一樣`, /跟訂單檔不一樣/.test(ob.warn), ob.warn.slice(0, 200));
    if(!batch) ok(`${nm} → 總件數 13`, t.reduce((a, p) => a + p.all, 0) === 13, `實際 ${t.reduce((a, p) => a + p.all, 0)}`);
    else { ok(`${nm} → 合成 1 個批次`, ob.batches.length === 1, `實際 ${ob.batches.length} 批`); ob.batches.forEach(b => console.log(`   批次 ${b.code}（${b.n} 單）揀貨：`, b.pick.map(p => `${p.name}｜${p.sku}｜${p.qty}`).join('  ／  '))); }
  }
  await browser.close();
  console.log(errs.length ? '\n頁面錯誤：\n' + [...new Set(errs)].join('\n') : '\n頁面錯誤： 無');
  console.log(`\n${pass} 通過，${fail} 失敗`);
  process.exit(fail ? 1 : 0);
})();
