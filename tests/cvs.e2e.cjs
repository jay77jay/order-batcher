// 超商店到店上傳檔 E2E（v1.64）：仿味全龍嘖嘖匯出檔（宅配／711／全家 三個分頁）
// 執行：cd tests && npm i && node cvs.e2e.cjs　（chromium 找不到時設定 PW_CHROME）
// 也可以拿真實檔案跑：node cvs.e2e.cjs 檔案.xls（只印出統計與待修正，不做斷言）
const {chromium} = require('playwright');
const fs = require('fs'), path = require('path');
const NM = process.env.LIBS || path.join(__dirname, 'node_modules');
const OB = path.join(__dirname, '..'), TMP = require('os').tmpdir();
const XLSX = require(path.join(NM, 'xlsx')), JSZip = require(path.join(NM, 'jszip'));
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
let pass = 0, fail = 0; const errs = [];
const ok = (name, cond, extra = '') => { if(cond){ pass++; console.log('✓', name); } else { fail++; console.log('✗', name, extra); } };

// ---- 仿味全龍的訂單檔 ----
const H7 = ['單號','訂單日期','收件人','收件人電話','收件人地址','超商名稱','收件人Email','付款方式','物流方式','訂單備註','訂單金額','發票抬頭','統一編號','商品編號','商品名稱','數量','小計','單位','明細備註'];
const HH = H7.filter(h => h !== '超商名稱');
function makeFile(f){
  const home = [HH], sev = [H7], fam = [H7];
  for(let i = 1; i <= 20; i++) home.push(['H' + i, '2026-12-10', '宅配' + i, '0912' + String(100000 + i), '新北市汐止區測試路' + i + '號', 'h' + i + '@x.com', '', '宅配', '', '', '', '', 'UE54', '一組(書+戰術版)', 1, '', '', '']);
  // 7-11：60 單（第 7 單兩個品項）；壞電話 3 種、一張 +886 可自動修正、一張品牌不符、一對重複
  for(let i = 1; i <= 60; i++){
    let phone = '0955' + String(200000 + i), store = `7-11,測${i}門市,${String(100000 + i)}`, name = '七' + i;
    if(i === 3) phone = '091880638';
    if(i === 4) phone = '09';
    if(i === 5) phone = '+886910686097';
    if(i === 6) store = '全家,全家錯店,012345';
    if(i === 9) phone = '0955200008', name = '七8', store = '7-11,測8門市,100008';   // 跟第 8 單同人同店
    sev.push(['S' + i, '2026-12-10', name, phone, '台北市某路' + i + '號', store, i % 10 ? `s${i}@x.com` : '', '', '7-11', '', '', '', '', 'UE54', '一組(書+戰術版)', 1, '', '', '']);
    if(i === 7) sev.push(['S7', '2026-12-10', name, phone, '台北市某路7號', store, 's7@x.com', '', '7-11', '', '', '', '', 'UE55', '加價購戰術版', 2, '', '', '']);
  }
  // 全家：30 單；一張姓名 5 個字、一張店號只有 5 碼、一張收件人電話空白（手機放錯在「訂單日期」欄：不自動抓，列待修正）
  for(let i = 1; i <= 30; i++){
    const name = i === 2 ? '歐陽娜娜娜' : '全' + i, store = i === 3 ? '全家,全家汐止長虹店,50487' : `全家,全家測${i}店,${String(20000 + i).padStart(6, '0')}`;
    const ph = '0966' + String(300000 + i), [d, p] = i === 4 ? [ph, ''] : ['2026-12-10', ph];
    fam.push(['F' + i, d, name, p, '新北市某路' + i + '號', store, `f${i}@x.com`, '', '全家', '', '', '', '', 'UE54', '一組(書+戰術版)', 1, '', '', '']);
  }
  const wb = XLSX.utils.book_new();
  [['宅配', home], ['711', sev], ['全家', fam]].forEach(([n, a]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(a), n));
  XLSX.writeFile(wb, f);
}

async function grab(page, sel){
  const [dl] = await Promise.all([page.waitForEvent('download', {timeout: 15000}), page.click(sel)]);
  const f = path.join(TMP, dl.suggestedFilename()); await dl.saveAs(f);
  if(process.env.DBG) console.log('DL', dl.suggestedFilename(), fs.statSync(f).size, fs.readFileSync(f).slice(0, 4));
  // 測試環境的下載檔名可能是「download」：看內容判斷是 xlsx 還是 ZIP（裡面一堆 xlsx）
  const z0 = await JSZip.loadAsync(fs.readFileSync(f));
  if(!z0.files['[Content_Types].xml']){
    const z = z0, out = [];
    for(const n of Object.keys(z.files).sort()) out.push([n, XLSX.read(await z.files[n].async('uint8array'), {type: 'array'})]);
    return {name: dl.suggestedFilename(), books: out};
  }
  return {name: dl.suggestedFilename(), books: [[dl.suggestedFilename(), XLSX.readFile(f)]]};
}
const rowsOf = wb => XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {header: 1, raw: true, defval: null});

(async () => {
  const real = process.argv[2];
  const f = real || path.join(TMP, 'cvs_orders.xlsx'); if(!real) makeFile(f);
  const browser = await chromium.launch({executablePath: chromePath()});
  const ctx = await browser.newContext({viewport: {width: 1400, height: 900}, acceptDownloads: true});
  const page = await ctx.newPage();
  await page.route(/^https:\/\/(cdnjs|cdn\.jsdelivr|www\.gstatic)/, r => { const u = r.request().url(), k = Object.keys(MAP).find(k => u.endsWith(k));
    if(!k) return r.fulfill({status: 404, body: ''}); r.fulfill({contentType: 'application/javascript', body: fs.readFileSync(path.join(NM, MAP[k]))}); });
  await page.route('http://t.local/**', r => r.fulfill({contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(OB, path.basename(new URL(r.request().url()).pathname)))}));
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if(m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('console: ' + m.text()); });
  const dialogs = []; page.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
  await page.goto('http://t.local/order-batcher/order-batcher.html');
  await page.setInputFiles('#file', f);
  await page.locator('.stats').waitFor({timeout: 20000});

  ok('全家、7-11 按鈕出現', await page.locator('#dlFam').isVisible() && await page.locator('#dlSev').isVisible());
  const mapStore = await page.evaluate(() => state.headers[state.map.store]);
  ok('「取件門市」自動對應到「超商名稱」', mapStore === '超商名稱', mapStore);

  // 寄件人沒填 → 不能下載、說清楚
  dialogs.length = 0;
  await page.click('#dlFam'); await page.waitForTimeout(300);
  ok('寄件人沒填：擋下並說明', dialogs.some(d => /寄件人姓名沒填/.test(d) && /寄件人手機沒填/.test(d)), dialogs.join(' / '));

  await page.fill('#cvsSender', '吳測試'); await page.fill('#cvsPhone', '0966000000');
  const issues = await page.locator('#cvsIssues').innerText();
  console.log('   ' + issues.replace(/\n/g, '\n   '));
  if(real){ console.log('   全家：', await page.locator('#famNote').innerText(), '／ 7-11：', await page.locator('#sevNote').innerText()); }

  if(!real){
    ok('7-11 待修正 3 單（少一碼、只有 09、品牌不符）', /7-11 交貨便 待修正 3 單/.test(issues), issues);
    ok('全家 待修正 2 單（姓名 5 個字、電話空白）', /全家店到店 待修正 2 單/.test(issues) && /歐陽娜娜娜/.test(issues) && /全4/.test(issues));
    ok('重複提醒：七8 單序兩張', /同一個收件人、手機、門市出現多次/.test(issues) && /七8/.test(issues));
    ok('7-11 備註：57 單可上傳、3 單待修正（300 單以下預設不分檔＝1 個檔）', /57 單可上傳、3 單待修正.*1 個檔/.test(await page.locator('#sevNote').innerText()), await page.locator('#sevNote').innerText());

    // ---- 全家上傳檔 ----
    const fam = await grab(page, '#dlFam');
    ok('全家：一個檔（28 單 < 50）', fam.books.length === 1, fam.name);
    const fr = rowsOf(fam.books[0][1]);
    ok('全家表頭 19 欄、照官方範本', fr[0].length === 19 && fr[0][0] === '寄件類型' && fr[0][16] === '指定退貨店舖店號' && fr[0][18] === '備註', JSON.stringify(fr[0]));
    ok('全家工作表名 sheet1', fam.books[0][1].SheetNames[0] === 'sheet1');
    ok('全家 28 列資料、電話空白的單不在檔案裡', fr.length - 1 === 28 && !fr.some(r => r[7] === '全4'), String(fr.length - 1));
    const r1 = fr[1];
    ok('全家第一列欄位值', r1[0] === 'A' && r1[1] === '吳測試' && r1[2] === 886 && r1[3] === '0966000000' && r1[4] === 1 && r1[5] === '全家測1店' && r1[6] === '020001'
      && r1[7] === '全1' && r1[8] === 886 && r1[9] === '0966300001' && r1[10] === 0 && r1[16] === '050487' && r1[17] === '全家汐止長虹店', JSON.stringify(r1));
    ok('全家手機全部 09 開頭 10 碼', fr.slice(1).every(r => /^09\d{8}$/.test(r[9])));
    const r3 = fr.slice(1).find(r => r[7] === '全3');
    ok('全家店號 5 碼補 0 → 050487', r3 && r3[6] === '050487', JSON.stringify(r3));
    ok('全家備註＝單序_訂單編號', fr.slice(1).every(r => /^\d+_F\d+$/.test(r[18])));
    const seqs = fr.slice(1).map(r => +r[18].split('_')[0]);
    ok('全家照單序排', seqs.every((s, i) => !i || s > seqs[i - 1]));
    const famCells = fam.books[0][1].Sheets.sheet1;
    ok('全家手機、店號存文字格式', famCells.D2.t === 's' && famCells.G2.t === 's' && famCells.J2.t === 's' && famCells.Q2.t === 's');

    // ---- 7-11 上傳檔 ----
    await page.evaluate(() => { const c = document.querySelector('#noSplit'); c.checked = false; c.dispatchEvent(new Event('change', {bubbles: true})); });
    await page.waitForTimeout(600);   // 300 單以下預設「不分檔」（日常模式）；味全龍 451 單是專案模式、每檔 50
    const sev = await grab(page, '#dlSev');
    ok('7-11：ZIP 兩個檔（57 單、每檔 50）', sev.books.length === 2, sev.name);
    const sr = sev.books.map(b => rowsOf(b[1]));
    ok('7-11 第 1 列標題、A1:L1 合併', sr[0][0][0] === '一般交貨便-取貨不付款(以下欄位皆必填)' && (sev.books[0][1].Sheets['工作表1']['!merges'] || []).length === 1);
    ok('7-11 第 2 列表頭照範本（A 欄空白）', !sr[0][1][0] && sr[0][1][1] === '寄件人姓名' && sr[0][1][4] === '實際包裏價值' && sr[0][1][6] === '收件門市店號' && sr[0][1].length === 12, JSON.stringify(sr[0][1]));
    const data7 = sr.flatMap(r => r.slice(2));
    ok('7-11 共 57 列、沒有範例列', data7.length === 57 && !data7.some(r => r[0] === '範例'), String(data7.length));
    ok('7-11 每檔 ≤ 50', sr.every(r => r.length - 2 <= 50));
    const s1 = data7.find(r => r[7] === '七1');
    ok('7-11 欄位值', s1 && s1[1] === '吳測試' && s1[2] === '0966000000' && s1[3] === 'ezfun008service@gmail.com' && s1[4] === 1000 && s1[5] === '測1門市' && s1[6] === '100001'
      && s1[8] === '0955200001' && s1[9] === 's1@x.com' && s1[10] === '新工建門市' && s1[11] === '184841', JSON.stringify(s1));
    ok('7-11 +886 自動修正成 0910686097', data7.some(r => r[8] === '0910686097'));
    ok('7-11 壞電話、品牌不符的單不在檔案裡', !data7.some(r => ['七3', '七4', '七6'].includes(r[7])));
    ok('7-11 沒 Email 的單用寄件人信箱', data7.find(r => r[7] === '七10')[9] === 'ezfun008service@gmail.com');
    ok('7-11 兩個品項的單只有一列（一單一箱）', data7.filter(r => r[7] === '七7').length === 1);
    ok('下載後單序已鎖定', await page.evaluate(() => !!state.seqLock));

    // ---- 待修正清單 ----
    const fix = await grab(page, '#dlCvsFix');
    const xr = rowsOf(fix.books[0][1]);
    ok('待修正清單：3 筆 7-11＋2 筆全家＋2 筆重複提醒', xr.length - 1 === 7 && xr.filter(r => r[7] === '否').length === 5, JSON.stringify(xr.slice(1).map(r => [r[0], r[3], r[7]])));

    // ---- 設定錯誤 ----
    dialogs.length = 0;
    await page.fill('#cvsSender', '歐陽娜娜娜'); await page.click('#dlFam'); await page.waitForTimeout(300);
    ok('全家寄件人超過 4 個字：擋下', dialogs.some(d => /超過全家上限 4 個字/.test(d)));
    await page.fill('#cvsSender', '吳測試'); await page.fill('#cvsMail', ''); dialogs.length = 0;
    await page.click('#dlSev'); await page.waitForTimeout(300);
    ok('7-11 寄件人 Email 沒填：擋下', dialogs.some(d => /Email 沒填/.test(d)));
    // 設定會記住（重新整理後還在）
    await page.fill('#cvsMail', 'ezfun008service@gmail.com');
    await page.waitForTimeout(1000);
    await page.reload(); await page.waitForTimeout(1500);
    ok('寄件人設定重新整理後還在', (await page.inputValue('#cvsSender')) === '吳測試' && (await page.inputValue('#cvsPhone')) === '0966000000');
  }
  ok('頁面沒有錯誤', !errs.length, errs.join('\n'));
  await browser.close();
  console.log(`\n${pass} 通過，${fail} 失敗`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
