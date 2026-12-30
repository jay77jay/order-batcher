// 一萬單壓力測試（v1.60）：假資料 10,000 單、10 種物流混在一起
// 檢查：匯入時間、單數、單序 1..N 不重複、每張物流歸類正確、依物流分段、各下載檔、發布播種（假 Firebase）、重新整理後專案還在
// 執行：cd tests && node stress10k.e2e.cjs   （N=20000 node stress10k.e2e.cjs 可改單量）
const {chromium} = require('playwright');
const fs = require('fs'), path = require('path');
const NM = path.join(__dirname, 'node_modules'), OB = path.join(__dirname, '..'), TMP = require('os').tmpdir();
const XLSX = require(path.join(NM, 'xlsx'));
const N = +process.env.N || 10000;
const MAP = {
  'jszip/3.10.1/jszip.min.js': 'jszip/dist/jszip.min.js', 'pdf-lib/1.17.1/pdf-lib.min.js': 'pdf-lib/dist/pdf-lib.min.js',
  'pdf.js/3.11.174/pdf.min.js': 'pdfjs-dist/build/pdf.min.js', 'pdf.js/3.11.174/pdf.worker.min.js': 'pdfjs-dist/build/pdf.worker.min.js',
  'xlsx-js-style@1.2.0/dist/xlsx.bundle.js': 'xlsx-js-style/dist/xlsx.bundle.js', 'xlsx/0.18.5/xlsx.full.min.js': 'xlsx/dist/xlsx.full.min.js',
  'qrcodejs/1.0.0/qrcode.min.js': 'qrcodejs/qrcode.min.js', 'firebase-app-compat.js': 'firebase/firebase-app-compat.js',
  'firebase-auth-compat.js': 'firebase/firebase-auth-compat.js', 'firebase-firestore-compat.js': 'firebase/firebase-firestore-compat.js',
};
function chromePath(){
  try{ if(fs.existsSync(chromium.executablePath())) return undefined; }catch(e){}
  const root = path.join(process.env.LOCALAPPDATA, 'ms-playwright');
  const d = fs.readdirSync(root).filter(d => /^chromium-\d+$/.test(d)).sort((x, y) => +y.split('-')[1] - +x.split('-')[1])[0];
  return path.join(root, d, 'chrome-win64/chrome.exe');
}
let pass = 0, fail = 0; const errs = [];
const ok = (name, cond, extra = '') => { if(cond){ pass++; console.log('✓', name); } else { fail++; console.log('✗', name, extra); } };
const t0 = () => Date.now();

// 物流原文 → 程式應該歸成的物流
const SHIPS = [['7-ELEVEN', '7-11'], ['7-11超商取貨', '7-11'], ['711', '7-11'], ['全家超商取貨', '全家'], ['萊爾富', '萊爾富'], ['OK超商', 'OK'],
  ['蝦皮店到店 - 隔日到貨', '蝦皮店到店'], ['店到家宅配 - 標準包裹', '蝦皮店到家'], ['新竹物流', '新竹'], ['宅配通', '宅配通'], ['黑貓宅急便', '黑貓'],
  ['中華郵政', '郵局'], ['順豐速運', '順豐'], ['宅配到府', '新竹']];
function makeFile(file){
  const items = Array.from({length: 60}, (_, i) => [`商品${String(i + 1).padStart(2, '0')} ${['紅', '藍', '綠'][i % 3]}`, `SKU${1000 + i}`]);
  let seed = 7; const R = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const rows = [['訂單編號', '收件人', '收件人電話', '收件人地址', '商品名稱', '商品編號', '數量', '寄送方式', '訂單備註']], expect = {};
  for(let n = 1; n <= N; n++){
    const id = 'T' + String(n).padStart(6, '0'), [raw, grp] = SHIPS[Math.floor(R() * SHIPS.length)]; expect[id] = grp;
    // 40% 單品（會成批次）、60% 2～4 品散單
    const its = R() < .4 ? [items[Math.floor(R() * 5)]] : [...new Set(Array.from({length: 2 + Math.floor(R() * 3)}, () => items[Math.floor(R() * items.length)]))];
    its.forEach(([nm, sku]) => rows.push([id, '測試' + n, '09' + String(10000000 + n).padStart(8, '0'), '新北市汐止區測試路' + n + '號', nm, sku, 1 + Math.floor(R() * 2), raw, n % 50 === 0 ? '不要發票' : '']));
  }
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), '訂單'); XLSX.writeFile(wb, file);
  return {expect, rows: rows.length - 1};
}

(async () => {
  const file = path.join(TMP, `ob_stress_${N}.xlsx`);
  let t = t0(); const {expect, rows} = makeFile(file);
  console.log(`   產生 ${N} 單、${rows} 列（${((Date.now() - t) / 1000).toFixed(1)} 秒），檔案 ${(fs.statSync(file).size / 1e6).toFixed(1)} MB`);
  const browser = await chromium.launch({executablePath: chromePath()});
  const ctx = await browser.newContext({viewport: {width: 1400, height: 900}, acceptDownloads: true});
  const page = await ctx.newPage();
  await page.route(/^https:\/\/(cdnjs|cdn\.jsdelivr|www\.gstatic)/, r => { const u = r.request().url(), k = Object.keys(MAP).find(k => u.endsWith(k));
    if(!k) return r.fulfill({status: 404, body: ''}); r.fulfill({contentType: 'application/javascript', body: fs.readFileSync(path.join(NM, MAP[k]))}); });
  await page.route('http://t.local/**', r => r.fulfill({contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(OB, 'order-batcher.html'))}));
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if(m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('console: ' + m.text().slice(0, 300)); });
  const dialogs = []; page.on('dialog', d => { dialogs.push(d.message().slice(0, 200)); d.accept(); });
  page.on('console', m => { const t = m.text(); if(t.startsWith('[notice] ')){ dialogs.push(t.slice(9)); page.evaluate(() => document.querySelectorAll('.notice').forEach(n => n.remove())).catch(() => {}); } });   // v1.87 只有「確定」的跳窗改成頁面提示條；收到就關掉，免得蓋住後面要按的按鈕
  await page.goto('http://t.local/order-batcher.html');

  // ---- 1. 匯入 ----
  t = t0(); await page.setInputFiles('#file', file);
  await page.locator('.stats').waitFor({timeout: 180000});
  const tImport = (Date.now() - t) / 1000; console.log(`   匯入＋整理 ${tImport.toFixed(1)} 秒`);
  ok(`匯入 ${N} 單在 60 秒內`, tImport < 60, tImport + 's');
  const r = await page.evaluate(() => { const os = [...state.result.orders.values()];
    return {n: os.length, seqs: os.filter(o => o.seq != null).map(o => o.seq), held: os.filter(o => o.held).length, ship: Object.fromEntries(os.map(o => [o.id, o.shipName])), mode: state.mode}; });
  ok(`訂單數 = ${N}`, r.n === N, r.n);
  const s = [...r.seqs].sort((a, b) => a - b);
  ok('單序 1..N 連續不重複', s.length === N - r.held && s.every((v, i) => v === i + 1), `len=${s.length} held=${r.held} first=${s.slice(0, 3)} last=${s.slice(-3)}`);
  const wrong = Object.entries(expect).filter(([id, g]) => r.ship[id] !== g);
  ok('每張訂單物流歸類正確（14 種寫法 → 11 家）', !wrong.length, JSON.stringify(wrong.slice(0, 5).map(([id, g]) => [id, g, r.ship[id]])));
  ok('單量 ≥300 自動切到「專案出貨」', r.mode === 'project', r.mode);

  // ---- 2. 依物流分段 ----
  t = t0();
  await page.evaluate(() => { const c = document.querySelector('#carrierSplit'); c.checked = true; c.dispatchEvent(new Event('change', {bubbles: true})); });
  await page.waitForFunction(() => (state.carrierKeys || []).filter(Boolean).length > 5, null, {timeout: 120000});
  console.log(`   依物流分段重算 ${((Date.now() - t) / 1000).toFixed(1)} 秒；`, await page.evaluate(() => state.carrierKeys.join('、')));
  ok('依物流分段：11 家物流都分得開', (await page.evaluate(() => state.carrierKeys.filter(Boolean).length)) === 11);
  ok('分段後每家物流的單序連續', await page.evaluate(() => { const os = [...state.result.orders.values()].filter(o => o.seq != null);
    return state.carrierKeys.every(c => { const q = os.filter(o => o.carrier === c).map(o => o.seq).sort((a, b) => a - b); return q.every((v, i) => !i || v === q[i - 1] + 1); }); }));

  // ---- 3. 下載檔 ----
  await page.evaluate(() => { const y = document.querySelector('input[name="sys"][value="sg"], input[value="sg"]'); if(y){ y.checked = true; y.dispatchEvent(new Event('change', {bubbles: true})); } });
  await page.waitForTimeout(500);
  await page.evaluate(() => { const e = document.querySelector('#sender'); e.value = 'EZFUN 測試'; e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); });
  for(const id of ['dlSg', 'dlHct', 'dlPack']){
    const b = page.locator('#' + id);
    if(!(await b.count()) || !(await b.isEnabled().catch(() => false))){ ok(`下載 ${id}`, false, '按鈕不存在或不能按'); continue; }
    t = t0();
    try{
      const files = [];
      page.on('download', d => files.push(d));
      await b.click({timeout: 10000});
      await page.waitForTimeout(3000);
      for(let k = 0; k < 60 && !files.length; k++) await page.waitForTimeout(1000);
      const names = files.map(d => d.suggestedFilename());
      let sizes = 0; for(const d of files){ const p = await d.path(); sizes += fs.statSync(p).size; }
      page.removeAllListeners('download');
      console.log(`   ${id}：${names.length} 個檔（${((Date.now() - t) / 1000).toFixed(1)} 秒）`, names.slice(0, 4).join('、'), names.length > 4 ? '…' : '');
      ok(`下載 ${id} 有檔案`, names.length > 0 && sizes > 0);
    }catch(e){ ok(`下載 ${id}`, false, e.message.split('\n')[0]); }
  }
  // 新竹上傳檔：只放宅配單（超商、蝦皮不放）
  const homeN = Object.values(expect).filter(g => !['7-11', '全家', '萊爾富', 'OK', '蝦皮店到店', '蝦皮店到家'].includes(g)).length;
  console.log(`   宅配單（應進新竹上傳檔）${homeN} 張`);

  // ---- 4. 發布播種（假 Firebase）----
  await page.evaluate(() => {
    window.__writes = []; window.__commits = 0;
    const users = {'boss@test.com': {name: '主管', warehouses: ['汐止倉']}};
    fb = {auth: {currentUser: {email: 'boss@test.com', displayName: 'Boss'}},
      db: {collection: name => ({add: async () => ({id: 'P1'}), doc: id => name === 'hub_settings' ? {get: async () => ({exists: true, data: () => users})}
        : {id: 'TASK1', path: 'seeding_tasks/TASK1', collection: sub => ({doc: d => ({path: 'seeding_tasks/TASK1/' + sub + '/' + d})})}}),
        batch: () => { const W = []; return {set: (ref, data) => { W.push(1); window.__writes.push([ref.path, JSON.stringify(data).length]); }, commit: async () => { window.__commits++; if(W.length > 500) throw new Error('batch>500:' + W.length); }}; }}};
  });
  const pub = page.locator('#pubSeed');
  if(await pub.isEnabled().catch(() => false)){
    await pub.click(); await page.locator('#sdForm').waitFor({state: 'visible'});
    await page.waitForFunction(() => !document.querySelector('#sdGo').disabled, null, {timeout: 30000});
    console.log('   發布摘要：', (await page.locator('#sdSum').textContent()).slice(0, 200));
    t = t0(); await page.click('#sdGo'); await page.waitForTimeout(300); if(await page.locator('#spDlg[open]').count()){ await page.check('[name=spBy][value=us]'); await page.click('#spGo'); }
    await page.waitForFunction(() => /已發布|失敗|錯誤/.test(document.querySelector('#sdMsg').textContent), null, {timeout: 120000}).catch(() => {});
    const msg = await page.locator('#sdMsg').textContent();
    const W = await page.evaluate(() => ({n: window.__writes.length, commits: window.__commits, maxDoc: Math.max(...window.__writes.map(w => w[1]))}));
    console.log(`   發布 ${((Date.now() - t) / 1000).toFixed(1)} 秒：${W.n} 筆寫入、${W.commits} 次 commit、最大文件 ${(W.maxDoc / 1024).toFixed(0)} KB；訊息：${msg.slice(0, 120)}`);
    ok('發布成功', /已發布/.test(msg), msg);
    ok('每份文件 < 1 MB（Firestore 上限）', W.maxDoc < 1000000, W.maxDoc);
  }else ok('發布播種按鈕可按', false);

  // ---- 5. 重新整理後專案還在 ----
  await page.waitForTimeout(2500);   // 等自動儲存
  t = t0(); await page.reload();
  const back = await page.waitForFunction(() => typeof state !== 'undefined' && state.result && state.result.orders.size, null, {timeout: 120000}).then(h => h.jsonValue()).catch(() => 0);
  ok(`重新整理後專案自動開回（${back} 單）`, back === N, back);
  console.log(`   重新開啟 ${((Date.now() - t) / 1000).toFixed(1)} 秒`);

  console.log('\n跳出的對話框：', dialogs.length ? dialogs.join(' ／ ') : '無');
  console.log('頁面錯誤：', errs.length ? '\n  ' + errs.slice(0, 10).join('\n  ') : '無');
  ok('沒有頁面錯誤', !errs.length);
  console.log(`\n${pass} 通過，${fail} 失敗`);
  await browser.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
