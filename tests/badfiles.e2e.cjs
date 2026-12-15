// 廠商拋單有問題時，畫面會不會跳出白話提示（v1.60）
// 每個案例：做一個「廠商常拋錯」的檔案 → 匯入 → 收集紅框（錯誤）、黃框（留意）、跳窗、頁面錯誤 → 檢查是否提到問題
// 執行：cd tests && node badfiles.e2e.cjs   （只跑某個：node badfiles.e2e.cjs 數量）
const {chromium} = require('playwright');
const fs = require('fs'), path = require('path');
const NM = path.join(__dirname, 'node_modules'), OB = path.join(__dirname, '..'), TMP = path.join(require('os').tmpdir(), 'ob_bad');
fs.mkdirSync(TMP, {recursive: true});
const XLSX = require(path.join(NM, 'xlsx'));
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
const H = ['訂單編號', '收件人', '收件人電話', '收件人地址', '商品名稱', '商品編號', '數量', '物流方式'];
const row = (id, n, item = '毛巾', qty = 1, ship = '新竹物流', phone = '0912345678', sku = 'SKU1') => [id, '王小' + n, phone, '新北市汐止區測試路' + n + '號', item, sku, qty, ship];
const good = n => Array.from({length: n}, (_, i) => row('A' + (1001 + i), i));
const xlsx = (name, sheets, opts = {}) => { const wb = XLSX.utils.book_new();
  for(const [sn, aoa, fix] of sheets){ const ws = XLSX.utils.aoa_to_sheet(aoa); if(fix) fix(ws); XLSX.utils.book_append_sheet(wb, ws, sn); }
  const f = path.join(TMP, name); XLSX.writeFile(wb, f, opts); return f; };

// [名稱, 建檔, 期望畫面提到的字（正規式），說明]
const CASES = [
  ['空白檔', () => xlsx('empty.xlsx', [['工作表1', [[]]]]), /空的|沒有讀到|請在欄位對應/, '廠商傳了空白 Excel'],
  ['只有表頭', () => xlsx('headonly.xlsx', [['訂單', [H]]]), /沒有讀到任何訂單|空的/, '有表頭沒資料'],
  ['表頭上面有標題列', () => xlsx('title.xlsx', [['訂單', [['XX公司 12月出貨單'], [], H, ...good(5)]]]), null, '前兩列是標題／空白，應自動找到表頭（不該報錯）'],
  ['沒有訂單編號欄', () => xlsx('noid.xlsx', [['訂單', [['姓名', '電話', '地址', '品名', '數量'], ...good(5).map(r => [r[1], r[2], r[3], r[4], r[6]])]]]), /單號|訂單編號|無單號/, '廠商漏了單號欄'],
  ['沒有商品名稱欄', () => xlsx('noitem.xlsx', [['訂單', [['訂單編號', '收件人', '數量'], ...good(5).map(r => [r[0], r[1], r[6]])]]]), /商品名稱/, '廠商漏了品名欄'],
  ['表頭改名（品項／件數）', () => xlsx('rename.xlsx', [['訂單', [['單號', '姓名', '手機', '地址', '品項', '貨號', '件數', '配送'], ...good(5)]]]), null, '別名，應自動對應'],
  ['數量是文字或空白', () => xlsx('qty.xlsx', [['訂單', [H, row('A1', 1, '毛巾', '兩個'), row('A2', 2, '毛巾', ''), row('A3', 3, '毛巾', 0), row('A4', 4, '毛巾', -1), row('A5', 5, '毛巾', 1.5), row('A6', 6)]]]), /數量.*無法辨識/, '數量寫「兩個」、空白、0、負數、小數'],
  ['同一單號不同收件人', () => xlsx('dupid.xlsx', [['訂單', [H, row('A1', 1), row('A1', 2, '貼紙'), ...good(3)]]]), /前後不一致/, '兩個人被填成同一個單號（會包在一起寄錯人）'],
  ['同一單號不同物流', () => xlsx('dupship.xlsx', [['訂單', [H, row('A1', 1, '毛巾', 1, '7-11'), row('A1', 1, '貼紙', 1, '新竹物流'), ...good(3)]]]), /物流前後不一致/, '同一張單兩列物流不同'],
  ['電話少了開頭 0', () => xlsx('phone.xlsx', [['訂單', [H, row('A1', 1, '毛巾', 1, '新竹物流', 912345678), row('A2', 2, '毛巾', 1, '新竹物流', '02-2345'), row('A3', 3, '毛巾', 1, '新竹物流', '+86 13800138000'), ...good(3)]]]), /電話/, 'Excel 把 09 開頭吃掉、位數不對、國外號碼'],
  ['長數字單號被 Excel 改成科學記號', () => xlsx('sci.xlsx', [['訂單', [H, row(2611031800701555, 1), row(2611031800701557, 2), ...good(3)]]]), /15 位|數字格式|尾數/, '16 位數字單號尾數被 Excel 吃掉，兩張單會被合併'],
  ['物流寫錯字', () => xlsx('shiptypo.xlsx', [['訂單', [H, row('A1', 1, '毛巾', 1, '7-1l'), row('A2', 2, '毛巾', 1, '自取'), row('A3', 3, '毛巾', 1, '隔日配'), ...good(3)]]]), /認不出.*7-1l/, '物流欄寫「7-1l」「自取」「隔日配」這種認不出來的'],
  ['品名有了但沒填 SKU', () => xlsx('nosku.xlsx', [['訂單', [H, row('A1', 1, '新商品', 1, '新竹物流', '0912345678', ''), ...good(3)]]]), /SKU/, '新品還沒給 SKU'],
  ['同一個 SKU 兩種品名', () => xlsx('skudup.xlsx', [['訂單', [H, row('A1', 1, '毛巾 藍', 1, '新竹物流', '0912345678', 'X1'), row('A2', 2, '毛巾 紅', 1, '新竹物流', '0912345678', 'X1'), ...good(3)]]]), /SKU/, '廠商把兩種商品填同一個 SKU'],
  ['整列空白夾在中間', () => xlsx('blankrow.xlsx', [['訂單', [H, ...good(3), [], [], ...good(6).slice(3)]]]), null, '中間有空白列（不該少單、不該報錯）'],
  ['只有第一列有單號（樞紐）', () => xlsx('pivot.xlsx', [['訂單', [H, row('A1', 1), ['', '', '', '', '貼紙', 'SKU2', 1, ''], row('A2', 2)]]]), /併入上一張|單號空白/, '續行沒有單號'],
  ['貨到付款沒填金額', () => xlsx('cod.xlsx', [['訂單', [[...H, '付款方式', '訂單金額'], [...row('A1', 1), '貨到付款', ''], ...good(3).map(r => [...r, '信用卡', 100])]]]), /貨到付款/, '貨到付款但金額空白'],
  ['兩個分頁', () => xlsx('2sheets.xlsx', [['宅配', [H, ...good(3)]], ['超商', [H, row('B1', 9, '毛巾', 1, '7-11')]]]), null, '分成兩個分頁（應自動合併）'],
  ['舊版 xls', () => xlsx('old.xls', [['訂單', [H, ...good(4)]]], {bookType: 'biff8'}), null, '舊格式 .xls'],
  ['CSV（Big5 編碼）', () => { const f = path.join(TMP, 'big5.csv'); const cp = require(path.join(NM, 'codepage'));
    fs.writeFileSync(f, Buffer.from(cp.utils.encode(950, [H, ...good(3)].map(r => r.join(',')).join(String.fromCharCode(13, 10))))); return f; }, 'ORDERS3', '新竹系統這類 Big5 CSV（中文不能變亂碼）'],
  ['傳錯檔（PDF 改名成 xlsx）', () => { const f = path.join(TMP, 'fake.xlsx'); fs.writeFileSync(f, '%PDF-1.4\n%fake pdf\n'); return f; }, /不是訂單|無法讀取/, '同仁選錯檔'],
];

(async () => {
  const only = process.argv[2];
  const browser = await chromium.launch({executablePath: chromePath()});
  const out = [];
  for(const [name, build, expect, note] of CASES.filter(c => !only || c[0].includes(only))){
    let file; try{ file = build(); }catch(e){ out.push({name, verdict: 'SKIP', why: '建檔失敗 ' + e.message}); continue; }
    const ctx = await browser.newContext({acceptDownloads: true}); const page = await ctx.newPage();
    await page.route(/^https:\/\/(cdnjs|cdn\.jsdelivr|www\.gstatic)/, r => { const u = r.request().url(), k = Object.keys(MAP).find(k => u.endsWith(k));
      if(!k) return r.fulfill({status: 404, body: ''}); r.fulfill({contentType: 'application/javascript', body: fs.readFileSync(path.join(NM, MAP[k]))}); });
    await page.route('http://t.local/**', r => r.fulfill({contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(OB, 'order-batcher.html'))}));
    const errs = [], dialogs = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
    page.on('console', m => { const t = m.text(); if(t.startsWith('[notice] ')){ dialogs.push(t.slice(9)); page.evaluate(() => document.querySelectorAll('.notice').forEach(n => n.remove())).catch(() => {}); } });   // v1.87 只有「確定」的跳窗改成頁面提示條；收到就關掉，免得蓋住後面要按的按鈕
    await page.goto('http://t.local/order-batcher.html');
    await page.setInputFiles('#file', file);
    await page.waitForTimeout(2500);
    const s = await page.evaluate(() => ({
      // v1.85 出貨前檢查的「必須處理」裡，沒選出庫系統、寄件人沒填這類設定項目（ck-setup）不是訂單檔的問題，不算紅框
      red: [...document.querySelectorAll('.alert.error:not(.ck-must)'), ...document.querySelectorAll('.ck-must li:not(.ck-setup)')].map(e => e.innerText.trim()),
      yellow: [...document.querySelectorAll('.alert:not(.error) li')].map(e => e.innerText.trim()),
      first: (typeof state !== 'undefined' && state.result) ? [...state.result.orders.values()][0].name : '',
      orders: (typeof state !== 'undefined' && state.result) ? state.result.orders.size : 0,
      map: (typeof state !== 'undefined' && state.map) ? Object.entries(state.map).filter(([, v]) => v >= 0).map(([k]) => k).join(',') : '',
      tabs: [...document.querySelectorAll('.tgroup')].map(e => e.innerText.replace(/\s+/g, '')).join(' '),
    }));
    // SKU 類問題要按下載才會擋：試按 SG 出庫單
    if(expect instanceof RegExp && /SKU/.test(String(expect))){
      await page.evaluate(() => { const y = document.querySelector('input[value="sg"]'); if(y){ y.checked = true; y.dispatchEvent(new Event('change', {bubbles: true})); } });
      await page.waitForTimeout(300);
      if(await page.locator('#dlSg').isEnabled().catch(() => false)){ await page.click('#dlSg').catch(() => {}); await page.waitForTimeout(800); }
    }
    const all = [...s.red, ...s.yellow, ...dialogs].join('\n');
    const hit = expect === 'ORDERS3' ? s.orders === 3 && !s.red.length && s.first === '王小0' : expect ? expect.test(all + s.tabs) : !s.red.length && !errs.length && s.orders > 0;
    out.push({name, note, verdict: errs.length ? 'CRASH' : hit ? 'OK' : 'MISS', orders: s.orders, red: s.red.map(x => x.slice(0, 160)), yellow: s.yellow.map(x => x.slice(0, 160)), dialogs: dialogs.map(x => x.slice(0, 160)), errs, tabs: s.tabs});
    await ctx.close();
  }
  for(const o of out){
    console.log(`\n### [${o.verdict}] ${o.name}（${o.note || ''}）— 讀到 ${o.orders} 單`);
    if(o.why) console.log('   ', o.why);
    (o.red || []).forEach(x => console.log('   紅框：', x.replace(/\n/g, ' ')));
    (o.yellow || []).forEach(x => console.log('   留意：', x.replace(/\n/g, ' ')));
    (o.dialogs || []).forEach(x => console.log('   跳窗：', x.replace(/\n/g, ' ')));
    (o.errs || []).forEach(x => console.log('   頁面錯誤：', x));
  }
  console.log('\n=== 總結'); out.forEach(o => console.log(o.verdict.padEnd(6), o.name));
  fs.writeFileSync(path.join(TMP, 'result.json'), JSON.stringify(out, null, 1));
  await browser.close();
})().catch(e => { console.error(e); process.exit(2); });
