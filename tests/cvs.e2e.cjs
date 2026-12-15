// 超商店到店上傳檔 E2E（v1.64；v1.67 資料不齊：待修正檔紅字、手動標記、排批次最後、貼紙）：仿味全龍嘖嘖匯出檔（宅配／711／全家 三個分頁）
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
    if(i === 3) phone = '091200003';
    if(i === 4) phone = '09';
    if(i === 5) phone = '+886912000097';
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
    for(const n of Object.keys(z.files).sort()){ const u8 = await z.files[n].async('uint8array'), b = [n, XLSX.read(u8, {type: 'array'})]; b.red = await redCells(u8); out.push(b); }
    return {name: dl.suggestedFilename(), books: out};
  }
  return {name: dl.suggestedFilename(), books: [[dl.suggestedFilename(), XLSX.readFile(f)]]};
}
// 第一個工作表裡用紅字（C00000）樣式的儲存格
async function redCells(u8){
  const z = await JSZip.loadAsync(u8), st = await z.file('xl/styles.xml').async('string');
  const fonts = [...(st.match(/<fonts[^>]*>([\s\S]*?)<\/fonts>/) || ['', ''])[1].matchAll(/<font>[\s\S]*?<\/font>|<font\/>/g)].map(m => /C00000/i.test(m[0]));
  const xfs = [...(st.match(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/) || ['', ''])[1].matchAll(/<xf [^>]*>/g)].map(m => fonts[+(m[0].match(/fontId="(\d+)"/) || [0, 0])[1]]);
  const sh = await z.file('xl/worksheets/sheet1.xml').async('string');
  return [...sh.matchAll(/<c r="([A-Z]+\d+)"[^>]*? s="(\d+)"/g)].filter(m => xfs[+m[2]]).map(m => m[1]);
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
  page.on('console', m => { const t = m.text(); if(t.startsWith('[notice] ')){ dialogs.push(t.slice(9)); page.evaluate(() => document.querySelectorAll('.notice').forEach(n => n.remove())).catch(() => {}); } });   // v1.87 只有「確定」的跳窗改成頁面提示條；收到就關掉，免得蓋住後面要按的按鈕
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
    ok('7-11 資料不齊 3 單（少一碼、只有 09、品牌不符）', /7-11 交貨便 資料不齊 3 單/.test(issues), issues);
    ok('全家 資料不齊 2 單（姓名 5 個字、電話空白）', /全家店到店 資料不齊 2 單/.test(issues) && /歐陽娜娜娜/.test(issues) && /全4/.test(issues));
    ok('重複提醒：七8 單序兩張', /同一個收件人、手機、門市出現多次/.test(issues) && /七8/.test(issues));
    ok('7-11 備註：57 單可上傳、3 單資料不齊（300 單以下預設不分檔＝1 個檔）', /57 單可上傳、3 單資料不齊.*1 個檔/.test(await page.locator('#sevNote').innerText()), await page.locator('#sevNote').innerText());

    // ---- 全家上傳檔 ----
    const fam = await grab(page, '#dlFam');
    ok('全家：上傳檔 1 個（28 單 < 50）＋待修正檔 1 個', fam.books.length === 2 && fam.books.filter(b => /待修正/.test(b[0])).length === 1, fam.books.map(b => b[0]).join(' / '));
    ok('全家檔名結尾保留官網範例檔名「A.店到店_批次匯入範例檔」（官網規定只能在前後加字）', fam.books.every(b => b[0].endsWith('_A.店到店_批次匯入範例檔.xlsx')), fam.books.map(b => b[0]).join(' / '));
    const fr = rowsOf(fam.books.find(b => !/待修正/.test(b[0]))[1]);
    // ---- v1.67 全家待修正檔：官方格式、紅字、問題說明 ----
    const famFix = fam.books.find(b => /待修正/.test(b[0]));
    const ffr = rowsOf(famFix[1]);
    ok('全家待修正檔：第一頁 sheet1 跟範本同表頭、2 單', famFix[1].SheetNames[0] === 'sheet1' && ffr[0].length === 19 && ffr[0][0] === '寄件類型' && ffr.length - 1 === 2, JSON.stringify(ffr.slice(1).map(r => r[7])));
    ok('全家待修正檔：第二頁「問題說明」寫原因', famFix[1].SheetNames[1] === '問題說明' && /超過 4 個字/.test(JSON.stringify(rowsOf({Sheets: {x: famFix[1].Sheets['問題說明']}, SheetNames: ['x']}))));
    ok('全家待修正檔：寄件人照填、退貨店預設空白（改好就能上傳）', ffr.slice(1).every(r => r[1] === '吳測試' && r[16] == null && r[17] == null));
    ok('全家待修正檔：紅字格子（姓名 H、手機 J）', famFix.red && famFix.red.includes('H2') !== famFix.red.includes('H3') && famFix.red.some(c => /^J\d/.test(c)), JSON.stringify(famFix.red));
    ok('全家表頭 19 欄、照官方範本', fr[0].length === 19 && fr[0][0] === '寄件類型' && fr[0][16] === '指定退貨店舖店號' && fr[0][18] === '備註', JSON.stringify(fr[0]));
    ok('全家工作表名 sheet1', fam.books[0][1].SheetNames[0] === 'sheet1');
    ok('全家 28 列資料、電話空白的單不在檔案裡', fr.length - 1 === 28 && !fr.some(r => r[7] === '全4'), String(fr.length - 1));
    const r1 = fr[1];
    ok('全家第一列欄位值', r1[0] === 'A' && r1[1] === '吳測試' && r1[2] === 886 && r1[3] === '0966000000' && r1[4] === 1 && r1[5] === '全家測1店' && r1[6] === '020001'
      && r1[7] === '全1' && r1[8] === 886 && r1[9] === '0966300001' && r1[10] === 0 && r1[16] == null && r1[17] == null, JSON.stringify(r1));
    ok('全家手機全部 09 開頭 10 碼', fr.slice(1).every(r => /^09\d{8}$/.test(r[9])));
    const r3 = fr.slice(1).find(r => r[7] === '全3');
    ok('全家店號 5 碼補 0 → 050487', r3 && r3[6] === '050487', JSON.stringify(r3));
    ok('全家備註＝單序_訂單編號', fr.slice(1).every(r => /^\d+_F\d+$/.test(r[18])));
    const seqs = fr.slice(1).map(r => +r[18].split('_')[0]);
    ok('全家照單序排', seqs.every((s, i) => !i || s > seqs[i - 1]));
    const famCells = fam.books[0][1].Sheets.sheet1;
    ok('全家手機、店號存文字格式', famCells.D2.t === 's' && famCells.G2.t === 's' && famCells.J2.t === 's' && !famCells.Q2 && !famCells.R2);   // v1.75 退貨店預設空白＝不輸出儲存格

    // ---- 7-11 上傳檔 ----
    await page.evaluate(() => { const c = document.querySelector('#noSplit'); c.checked = false; c.dispatchEvent(new Event('change', {bubbles: true})); });
    await page.waitForTimeout(600);   // 300 單以下預設「不分檔」（日常模式）；味全龍 451 單是專案模式、每檔 50
    const sev = await grab(page, '#dlSev');
    ok('7-11：ZIP 兩個上傳檔（57 單、每檔 50）＋待修正檔', sev.books.length === 3 && sev.books.filter(b => /待修正/.test(b[0])).length === 1, sev.name);
    const sevFix = sev.books.find(b => /待修正/.test(b[0])), sfr = rowsOf(sevFix[1]);
    ok('7-11 待修正檔：新範本表頭＋3 單、品牌不符的門市格（L/M）、手機格（J）紅字', /^服務類型範例/.test(sfr[0][0]) && sfr.length - 7 === 3 && sfr[1][0] === '(常溫)取貨付款' && sevFix.red.every(c => +c.replace(/[A-Z]/g, '') >= 8) && sevFix.red.some(c => /^[LM]\d/.test(c)) && sevFix.red.some(c => /^J\d/.test(c)), JSON.stringify(sevFix.red));
    sev.books = sev.books.filter(b => !/待修正/.test(b[0]));
    const sr = sev.books.map(b => rowsOf(b[1]));
    // v1.69 會員交貨便新範本：表頭要跟官網下載的範本一字不差
    const SEV_TPL = ['服務類型範例\n(此欄不填寫)','服務類型(請填寫代碼)\n1(常溫)取貨付款\n2(常溫)取貨不付款-一般材積\n3(常溫)取貨不付款-120cm\n4(常溫)取貨不付款-經濟交貨便\n5(冷凍)取貨付款\n6(冷凍)取貨不付款\n(必填)','實際包裏價值\n(必填)','寄件人姓名\n(必填，請填寫證件姓名)','寄件人電話\n(必填)','寄件人mail\n(必填)','退貨門市\n(非必填，退貨門市未填寫者，則依原寄件門市為退貨門市。此欄位有填寫者，退貨門市店號必填)','退貨門市店號\n(非必填，退貨門市未填寫者，則依原寄件門市為退貨門市。此欄位有填寫者，退貨門市店號必填)','取件人姓名\n(必填，請填寫證件姓名)','取件人電話\n(必填)','取件人mail\n(必填)','取件門市\n(必填)','取件門市店號\n(必填)'];
    ok('7-11 會員交貨便新範本：工作表1、第 1 列表頭 13 欄一字不差、沒有合併', sev.books[0][1].SheetNames[0] === '工作表1' && JSON.stringify(sr[0][0]) === JSON.stringify(SEV_TPL) && !(sev.books[0][1].Sheets['工作表1']['!merges'] || []).length, JSON.stringify(sr[0][0]));
    const data7 = sr.flatMap(r => r.slice(7));
    ok('7-11 共 57 單、從第 8 列開始（第 2～7 列是範本的 6 列範例，官網會略過）', data7.length === 57 && !data7.some(r => r[0]) && sr.every(r => r.slice(1, 7).map(x => x[1]).join() === '1,2,3,4,5,6' && r[1][3] === '王小明'), String(data7.length));
    ok('7-11 每檔 ≤ 50', sr.every(r => r.length - 7 <= 50));
    const s1 = data7.find(r => r[8] === '七1');
    ok('7-11 欄位值（A 空白、B 服務類型 2）', s1 && !s1[0] && s1[1] === 2 && s1[2] === 1000 && s1[3] === '吳測試' && s1[4] === '0966000000' && s1[5] === 'ezfun008service@gmail.com' && s1[6] === '新工建門市' && s1[7] === '184841'
      && s1[9] === '0955200001' && s1[10] === 's1@x.com' && s1[11] === '測1門市' && s1[12] === '100001', JSON.stringify(s1));
    const c7 = sev.books[0][1].Sheets['工作表1'];
    ok('7-11 電話、店號存文字格式', c7.E8.t === 's' && c7.H8.t === 's' && c7.J8.t === 's' && c7.M8.t === 's');
    ok('7-11 +886 自動修正成 0912000097', data7.some(r => r[9] === '0912000097'));
    ok('7-11 壞電話、品牌不符的單不在檔案裡', !data7.some(r => ['七3', '七4', '七6'].includes(r[8])));
    ok('7-11 沒 Email 的單用寄件人信箱', data7.find(r => r[8] === '七10')[10] === 'ezfun008service@gmail.com');
    ok('7-11 兩個品項的單只有一列（一單一箱）', data7.filter(r => r[8] === '七7').length === 1);
    // v1.68 7-11 官網單次上限 100 筆：勾不分檔也要切
    const cap = await page.evaluate(() => { const c = document.querySelector('#noSplit'), was = c.checked; c.checked = true;
      const rows = Array.from({length: 316}, (_, i) => ({o: {seq: 474 + i}})), f7 = cvsFiles(CVS_KINDS[1], rows).map(f => f[1].length), ff = cvsFiles(CVS_KINDS[0], rows).map(f => f[1].length); c.checked = was; return {f7, ff}; });
    ok('316 單、勾不分檔：7-11 第 8 列起每檔 100 單 100/100/100/16；全家也每檔 100 單', JSON.stringify(cap.f7) === '[100,100,100,16]' && JSON.stringify(cap.ff) === '[100,100,100,16]', JSON.stringify(cap));
    ok('下載後單序已鎖定', await page.evaluate(() => !!state.seqLock));

    // ---- v1.85 左欄只留摘要，清單在右邊「超商資料不齊」分頁 ----
    ok('左欄摘要：7-11 資料不齊 3 單', /7-11 交貨便 資料不齊 3 單/.test(await page.locator('#cvsSummary').innerText()));
    await page.click('#cvsSummary [data-go]'); await page.waitForTimeout(400);
    ok('按「查看與處理」打開超商資料不齊分頁', await page.evaluate(() => activeTab === 'cvs' && !!document.querySelector('#panel-cvs #cvsIssues') && !document.getElementById('panel-cvs').hidden));
    // ---- 待修正清單 ----
    const fix = await grab(page, '#dlCvsFix');
    const xr = rowsOf(fix.books[0][1]);
    ok('待修正總表：3 筆 7-11＋2 筆全家＋2 筆重複提醒', xr.length - 1 === 7 && xr.filter(r => r[7] === '否').length === 5, JSON.stringify(xr.slice(1).map(r => [r[0], r[3], r[7]])));

    // ---- v1.67 手動標記 ----
    const s1seq = await page.evaluate(() => [...state.result.orders.values()].find(o => o.name === '七1').seq);
    await page.fill('#cvsMarkSeq', String(s1seq) + ', 99999'); dialogs.length = 0;
    await page.click('#cvsMarkAdd'); await page.waitForTimeout(800);
    ok('手動標記：找不到的單序提醒', dialogs.some(d => /找不到這些單序：99999/.test(d)), dialogs.join(' / '));
    let iss2 = await page.locator('#cvsIssues').innerText();
    ok('手動標記後 7-11 資料不齊 4 單、列在手動標記清單', /7-11 交貨便 資料不齊 4 單/.test(iss2) && /手動標記：門市查不到/.test(iss2), iss2);
    ok('手動標記存進專案', await page.evaluate(() => Object.values(state.cvsMarks).includes('門市查不到')));
    // ---- 包裝作業表：資料不齊排到所屬批次最後、紅字 ----
    const pack = await grab(page, '#dlPack');
    const pb = pack.books[0][1];
    const order = await page.evaluate(() => { const bad = cvsBadMap(), seg = probSegs(); return [...state.result.orders.values()].filter(o => !o.held).map(o => ({id: o.id, seq: o.seq, seg: seg.get(o.id), bad: bad.has(o.id)})); });
    const byId = new Map(order.map(o => [o.id, o]));
    const listed = [];
    ['批次訂單明細', '散單明細'].forEach(n => XLSX.utils.sheet_to_json(pb.Sheets[n], {header: 1, defval: ''}).slice(1).forEach(r => { const id = String(r[n === '批次訂單明細' ? 2 : r.findIndex((v, i) => i > 0 && byId.has(String(v)))] || ''); if(byId.has(id)) listed.push([id, r.join('|')]); }));
    const badRows = listed.filter(([id]) => byId.get(id).bad);
    ok('包裝作業表：資料不齊 6 單都有【資料不齊：原因】', badRows.length === 6 && badRows.every(([, t]) => /【資料不齊：/.test(t)), String(badRows.length));
    let segOk = true;
    for(let i = 1; i < listed.length; i++){ const a = byId.get(listed[i - 1][0]), b = byId.get(listed[i][0]); if(a.seg === b.seg && a.bad && !b.bad) segOk = false; }
    ok('包裝作業表：同一段裡資料不齊排在最後', segOk);
    // ---- 資料不齊貼紙 PDF ----
    const [pdl] = await Promise.all([page.waitForEvent('download', {timeout: 30000}), page.click('#dlCvsProb')]);
    const pf = path.join(TMP, 'prob.pdf'); await pdl.saveAs(pf);
    const PDFLib = require(path.join(NM, 'pdf-lib'));
    const pd = await PDFLib.PDFDocument.load(fs.readFileSync(pf)), sz = pd.getPage(0).getSize();
    ok('貼紙 PDF：6 張、10×15 cm 直印', pd.getPageCount() === 6 && Math.abs(sz.width - 283.46) < 1 && Math.abs(sz.height - 425.2) < 1, `${pd.getPageCount()} ${sz.width}x${sz.height}`);
    // ---- 託運單 PDF：沒有託運單的資料不齊單夾貼紙 ----
    await page.evaluate(async () => {
      const oks = cvsCheck(CVS_KINDS[1]).ok.map(r => r.o), doc = await PDFLib.PDFDocument.create();
      oks.forEach(() => doc.addPage([288, 432]).drawRectangle({x: 10, y: 10, width: 50, height: 50}));
      wbState.files = [{name: 'sev.pdf', bytes: await doc.save()}];
      wbState.labels = oks.map((o, k) => ({fi: 0, page: k + 1, manual: o.id, tokens: [], codes: [], carrier: '7-11', box: {x0: 0, y0: 0, x1: 288, y1: 432}, thumb: ''}));
      wbRefresh();
    });
    const wbHint = await page.evaluate(() => wbPanel());
    ok('託運單分頁：說明資料不齊會夾貼紙、不列在「沒有託運單」', /超商資料不齊 6 單/.test(wbHint) && !/沒有託運單的訂單（/.test(wbHint));
    const [wdl] = await Promise.all([page.waitForEvent('download', {timeout: 30000}), page.evaluate(() => { const b = document.querySelector('[data-wbdl="0"]'); return wbDownload(0, b); })]);
    const wf = path.join(TMP, 'wb.pdf'); await wdl.saveAs(wf);
    const wd = await PDFLib.PDFDocument.load(fs.readFileSync(wf));
    ok('託運單 PDF：56 張託運單＋4 張資料不齊貼紙、檔名註明', wd.getPageCount() === 60 && /含資料不齊貼紙4張/.test(wdl.suggestedFilename()), `${wd.getPageCount()} ${wdl.suggestedFilename()}`);
    // 取消手動標記
    await page.click('[data-cvsunmark="0"]'); await page.waitForTimeout(800);
    ok('取消手動標記：回到 3 單', /7-11 交貨便 資料不齊 3 單/.test(await page.locator('#cvsIssues').innerText()));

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
