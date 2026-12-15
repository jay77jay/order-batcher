// SG 商品名稱防呆（v1.58）E2E：同仁把「2號 (咖)」的 SG 商品名稱填成「1號(咖)」，散單明細、播種頁都變成 1號，撿錯貨（mollis 12/04）
// 執行：cd tests && node sgname.e2e.cjs
const {chromium} = require('playwright');
const fs = require('fs'), path = require('path');
const NM = process.env.LIBS || path.join(__dirname, 'node_modules');
const OB = path.join(__dirname, '..'), TMP = require('os').tmpdir();
const XLSX = require(path.join(NM, 'xlsx'));
const MAP = {
  'jszip/3.10.1/jszip.min.js': 'jszip/dist/jszip.min.js',
  'pdf-lib/1.17.1/pdf-lib.min.js': 'pdf-lib/dist/pdf-lib.min.js',
  'pdf.js/3.11.174/pdf.min.js': 'pdfjs-dist/build/pdf.min.js',
  'pdf.js/3.11.174/pdf.worker.min.js': 'pdfjs-dist/build/pdf.worker.min.js',
  'xlsx-js-style@1.2.0/dist/xlsx.bundle.js': 'xlsx-js-style/dist/xlsx.bundle.js',
  'xlsx/0.18.5/xlsx.full.min.js': 'xlsx/dist/xlsx.full.min.js',
  'qrcodejs/1.0.0/qrcode.min.js': 'qrcodejs/qrcode.min.js',
  'firebase-app-compat.js': 'firebase/firebase-app-compat.js',
  'firebase-auth-compat.js': 'firebase/firebase-auth-compat.js',
  'firebase-firestore-compat.js': 'firebase/firebase-firestore-compat.js',
};
function chromePath(){
  if(process.env.PW_CHROME) return process.env.PW_CHROME;
  try{ if(fs.existsSync(chromium.executablePath())) return undefined; }catch(e){}
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH || path.join(process.env.LOCALAPPDATA || path.join(require('os').homedir(), '.cache'), 'ms-playwright');
  const dirs = fs.existsSync(root) ? fs.readdirSync(root).filter(d => /^chromium-\d+$/.test(d)).sort((x, y) => +y.split('-')[1] - +x.split('-')[1]) : [];
  for(const d of dirs) for(const exe of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium']){
    const f = path.join(root, d, exe); if(fs.existsSync(f)) return f; }
  throw new Error('找不到 chromium：請在 tests 執行 npx playwright install chromium，或設定 PW_CHROME');
}
let pass = 0, fail = 0; const errs = [];
const ok = (name, cond, extra = '') => { if(cond){ pass++; console.log('✓', name); } else { fail++; console.log('✗', name, extra); } };

const N1 = 'mollis無痕日拋褲-1號 (咖)', N2 = 'mollis無痕日拋褲-2號 (咖)', WRONG = 'mollis無痕日拋褲-1號(咖)';
function makeFile(f){
  const rows = [['單號', '收件人', '收件人電話', '收件人地址', '物流方式', '商品編號', '商品名稱', '數量']];
  for(let k = 1; k <= 10; k++){ const two = k % 4 !== 0;
    rows.push(['T' + (1000 + k), '客' + k, '09123456' + String(k).padStart(2, '0'), '台北市測試路' + k + '號', '7-11超商', two ? 'MU-F032' : 'MU-F031', two ? N2 : N1, 1]); }
  // 另一種商品，讓訂單不會全部同組合
  rows.push(['T2000', '客X', '0912000000', '台北市測試路99號', '7-11超商', 'MU-F033', 'mollis無痕日拋褲-3號 (紫)', 1]);
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), '工作表1'); XLSX.writeFile(wb, f);
}

async function open(browser, sgname){
  const ctx = await browser.newContext({viewport: {width: 1400, height: 900}, acceptDownloads: true});
  await ctx.addInitScript(s => { if(!sessionStorage.getItem('__seeded')){ localStorage.setItem('ezfun-order-batcher-sgname', s); sessionStorage.setItem('__seeded', '1'); } }, JSON.stringify(sgname));
  const page = await ctx.newPage();
  await page.route(/^https:\/\/(cdnjs|cdn\.jsdelivr|www\.gstatic)/, r => {
    const u = r.request().url(), k = Object.keys(MAP).find(k => u.endsWith(k));
    if(!k) return r.fulfill({status: 404, body: ''});
    r.fulfill({contentType: 'application/javascript', body: fs.readFileSync(path.join(NM, MAP[k]))});
  });
  await page.route('http://t.local/**', r => r.fulfill({contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(OB, 'order-batcher.html'))}));
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.dialogs = [];
  page.on('dialog', d => { page.dialogs.push(d.message()); d.accept(); });
  page.on('console', m => { const t = m.text(); if(t.startsWith('[notice] ')){ page.dialogs.push(t.slice(9)); page.evaluate(() => document.querySelectorAll('.notice').forEach(n => n.remove())).catch(() => {}); } });   // v1.87 只有「確定」的跳窗改成頁面提示條；收到就關掉，免得蓋住後面要按的按鈕
  await page.goto('http://t.local/order-batcher.html');
  return page;
}
// 每個商品在散單明細、播種頁、作業表顯示的名稱＋SKU
const looseNames = page => page.evaluate(() => skuNames().map(n => (nameMap[n] || n) + '@' + skuOf(n)));

(async () => {
  const browser = await chromium.launch({executablePath: chromePath()});
  const f = path.join(TMP, 'ob_sgname.xlsx'); makeFile(f);

  // ===== A. 同仁的狀況：兩個 SKU 的 SG 商品名稱都填成「1號(咖)」 =====
  let page = await open(browser, {[N1]: WRONG, [N2]: WRONG});
  await page.setInputFiles('#file', f);
  await page.locator('.stats').waitFor({timeout: 15000});
  const alert = page.locator('#sgNameAlert');
  ok('最上面出現紅色警告', await alert.count() === 1 && await alert.isVisible());
  const at = await alert.count() ? await alert.innerText() : '';
  ok('警告寫出原始品名與 SKU', at.includes(N2) && at.includes('MU-F032') && at.includes('MU-F031'), at.slice(0, 200));
  ok('「需要確認」分頁組出現', (await page.locator('.tgroup').allInnerTexts()).some(x => x.includes('需要確認')));

  page.dialogs.length = 0;
  await page.click('#pubSeed');
  await page.waitForTimeout(300);
  ok('發布播種被擋下並說明', page.dialogs.some(m => m.includes('SG 商品名稱')), JSON.stringify(page.dialogs));
  ok('發布視窗沒有打開', !(await page.evaluate(() => document.querySelector('#seedDlg').open)));

  page.dialogs.length = 0;
  await page.click('#dlPack');
  await page.waitForTimeout(300);
  ok('包裝作業表下載被擋下', page.dialogs.some(m => m.includes('SG 商品名稱')), JSON.stringify(page.dialogs));

  await page.click('#sgNameClear');
  await page.waitForTimeout(300);
  ok('按「清空」後警告消失', await page.locator('#sgNameAlert').count() === 0);
  const after = await looseNames(page);
  ok('清空後 F032 顯示 2號', after.some(x => x === N2 + '@MU-F032') && !after.some(x => x.startsWith(WRONG)), after.join(' / '));
  ok('清空有存回瀏覽器', await page.evaluate(n => !(JSON.parse(localStorage.getItem('ezfun-order-batcher-sgname') || '{}')[n]), N2));

  // ===== B. 只有號碼不同（另一個沒填）：也要警告 =====
  page = await open(browser, {[N2]: WRONG});
  await page.setInputFiles('#file', f);
  await page.locator('.stats').waitFor({timeout: 15000});
  const bt = await page.locator('#sgNameAlert').count() ? await page.locator('#sgNameAlert').innerText() : '';
  ok('號碼不同也警告', bt.includes(N2) && bt.includes(WRONG), bt.slice(0, 200));

  // ===== C. 正確的 SG 商品名稱（只差空白、或號碼顏色一致）：不警告 =====
  page = await open(browser, {[N1]: 'mollis無痕日拋褲-1號(咖)', [N2]: 'MOLLIS 無痕日拋褲 2號 (咖)'});
  await page.setInputFiles('#file', f);
  await page.locator('.stats').waitFor({timeout: 15000});
  ok('填對時不警告', await page.locator('#sgNameAlert').count() === 0);
  page.dialogs.length = 0;
  await page.click('#dlPack'); await page.waitForTimeout(300);
  ok('填對時包裝作業表照常下載（沒跳 SG 名稱提示）', !page.dialogs.some(m => m.includes('SG 商品名稱')), JSON.stringify(page.dialogs));

  // ===== D. 沒填 SG 商品名稱：完全不影響 =====
  page = await open(browser, {});
  await page.setInputFiles('#file', f);
  await page.locator('.stats').waitFor({timeout: 15000});
  ok('沒填時不警告', await page.locator('#sgNameAlert').count() === 0);

  await browser.close();
  console.log(errs.length ? '\n頁面錯誤：\n' + errs.join('\n') : '\n頁面錯誤： 無');
  console.log(`\n${pass} 通過，${fail} 失敗`);
  process.exit(fail || errs.length ? 1 : 0);
})();
