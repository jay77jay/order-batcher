// v1.89 追加批 E2E：原專案（資料不齊標記＋鎖定）→ 換補貨自動建案 → 補單檔（舊件＋重複＋編號相近＋新單）設為追加批
// 執行：cd tests && node followup.e2e.cjs
const {chromium} = require('playwright');
const fs = require('fs'), path = require('path');
const NM = process.env.LIBS || path.join(__dirname, 'node_modules');
const OB = path.join(__dirname, '..'), AS = path.join(__dirname, '..', '..', 'after-service'), TMP = require('os').tmpdir();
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
let pass = 0, fail = 0; const errs = [];
const ok = (name, cond, extra = '') => { if(cond){ pass++; console.log('✓', name); } else { fail++; console.log('✗', name, extra); } };

const H7 = ['單號','訂單日期','收件人','收件人電話','收件人地址','超商名稱','收件人Email','付款方式','物流方式','訂單備註','訂單金額','發票抬頭','統一編號','商品編號','商品名稱','數量','小計','單位','明細備註'];
const HH = H7.filter(h => h !== '超商名稱');
const homeRow = (id, n, ph, sku = 'UE54', item = '一組(書+戰術版)') => [id, '2026-12-10', n, ph, '新北市汐止區測試路1號', 'x@x.com', '', '宅配', '', '', '', '', sku, item, 1, '', '', ''];
const sevRow = (id, n, ph, store) => [id, '2026-12-10', n, ph, '台北市某路1號', store, 'x@x.com', '', '7-11', '', '', '', '', 'UE54', '一組(書+戰術版)', 1, '', '', ''];
function book(file, sheets){ const wb = XLSX.utils.book_new(); sheets.forEach(([n, a]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(a), n)); XLSX.writeFile(wb, file); }
// 原專案：宅配 10、7-11 10（S3 電話少一碼＝自動預檢；S5 之後手動標記門市查不到）
function parentFile(f){
  const home = [HH], sev = [H7];
  for(let i = 1; i <= 10; i++) home.push(homeRow('H' + i, '宅' + i, '0912' + String(100000 + i)));
  for(let i = 1; i <= 10; i++) sev.push(sevRow('S' + i, '七' + i, i === 3 ? '091200003' : '0955' + String(200000 + i), `7-11,測${i}門市,${String(100000 + i)}`));
  book(f, [['宅配', home], ['711', sev]]);
}
// 補單：S3 改好電話（舊件）、S5 改門市（舊件）、H2 原專案已出過（重複）、H4-1 編號相近、N1 N2 新單
function childFile(f){
  book(f, [['宅配', [HH, homeRow('H2', '宅2', '0912100002'), homeRow('H4-1', '別人', '0912999999'), homeRow('N1', '新一', '0912888881'), homeRow('N2', '新二', '0912888882', 'UE53', '鳳聲一組')]],
           ['711', [H7, sevRow('S3', '七3', '0912000033', '7-11,測3門市,100003'), sevRow('S5', '七5', '0955200005', '7-11,新門市,200005')]]]);
}

(async () => {
  const pf = path.join(TMP, 'fu_parent.xlsx'), cf = path.join(TMP, 'fu_child.xlsx'); parentFile(pf); childFile(cf);
  const browser = await chromium.launch({executablePath: chromePath()});
  const ctx = await browser.newContext({viewport: {width: 1400, height: 900}, acceptDownloads: true});
  const page = await ctx.newPage();
  await ctx.route(/^https:\/\/(cdnjs|cdn\.jsdelivr|www\.gstatic)/, r => { const u = r.request().url(), k = Object.keys(MAP).find(k => u.endsWith(k));
    if(!k) return r.fulfill({status: 404, body: ''}); r.fulfill({contentType: 'application/javascript', body: fs.readFileSync(path.join(NM, MAP[k]))}); });
  await ctx.route('http://t.local/**', r => { const u = new URL(r.request().url()).pathname;
    const file = u.startsWith('/after-service/') ? path.join(AS, 'index.html') : path.join(OB, path.basename(u));
    r.fulfill({contentType: 'text/html; charset=utf-8', body: fs.readFileSync(file)}); });
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if(m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('console: ' + m.text()); });
  const notes = []; page.on('dialog', d => { notes.push(d.message()); d.accept(); });
  page.on('console', m => { const t = m.text(); if(t.startsWith('[notice] ')) notes.push(t.slice(9)); });
  await page.goto('http://t.local/order-batcher/order-batcher.html');

  // ---- 原專案 ----
  await page.setInputFiles('#file', pf);
  await page.locator('.stats').waitFor({timeout: 20000});
  await page.evaluate(() => { setMode('project', true); [['#cvsSender', '吳測試'], ['#cvsPhone', '0966000000']].forEach(([k, v]) => { $(k).value = v; $(k).dispatchEvent(new Event('input', {bubbles: true})); }); });
  const s5 = await page.evaluate(() => state.result.orders.get('S5').seq);
  await page.evaluate(seq => { $('#cvsMarkSeq').value = String(seq); cvsMarkAdd(); }, s5); await page.waitForTimeout(300);
  await page.evaluate(() => { createLock('測試鎖定'); scheduleSave(); group(); });
  await page.waitForTimeout(1500);
  const parent = await page.evaluate(() => ({id: state.projectId, s3: state.result.orders.get('S3').seq, h2: state.result.orders.get('H2').seq, h4: state.result.orders.get('H4').seq,
    max: Math.max(...[...state.result.orders.values()].map(o => o.seq)), sent: Object.keys(state.asSent || {}).length}));
  ok('原專案鎖定後送出 2 筆資料不齊到換補貨（S3 自動預檢、S5 手動）', parent.sent === 2, JSON.stringify(parent));

  // ---- 換補貨收件 ----
  const as = await ctx.newPage();
  as.on('pageerror', e => errs.push('AS pageerror: ' + e.message));
  await as.goto('http://t.local/after-service/');
  await as.waitForTimeout(1500);
  const cases = await as.evaluate(() => DB.cases.map(c => ({o: c.orderNo, t: c.type, st: clientStatus(c), key: c.sourceKey, pid: c.pid})));
  ok('換補貨：建了 2 筆「資料不齊」案件，狀態待客戶回覆', cases.length === 2 && cases.every(c => c.t === '資料不齊' && c.st === '待客戶回覆'), JSON.stringify(cases));
  ok('換補貨：自動建立專案並記住 order-batcher 專案', await as.evaluate(pid => DB.projects.length === 1 && DB.projects[0].obIds.includes(pid), parent.id));
  ok('換補貨：收件匣清空', await as.evaluate(async () => (await kvKeys()).filter(k => String(k).startsWith('inbox:')).length === 0));

  // ---- 補單 ----
  await page.bringToFront();
  await page.evaluate(() => { localStorage.setItem('x', '1'); });
  await page.setInputFiles('#file', cf);
  await page.locator('.stats').waitFor({timeout: 20000});
  await page.waitForTimeout(1500);
  const alertTxt = await page.locator('.alerts').innerText();
  ok('補單：提示有原專案的舊訂單', /這份檔有舊訂單/.test(alertTxt) && /設為「/.test(alertTxt), alertTxt.slice(0, 300));
  await page.click('[data-fuset="c0"]'); await page.waitForTimeout(1200);
  const r = await page.evaluate(() => Object.fromEntries([...state.result.orders.values()].map(o => [o.id, {seq: o.seq, held: o.held, type: o.fuType, re: o.fuReship}])));
  ok('舊件 S3 沿用原單序、標補寄', r.S3.seq === parent.s3 && r.S3.re && !r.S3.held, JSON.stringify(r.S3));
  ok('舊件 S5（手動標記）沿用原單序', r.S5.re && r.S5.seq === s5, JSON.stringify(r.S5));
  ok('H2 原專案已出過 → 紅、確認前不出貨', r.H2.type === 'dup' && r.H2.held, JSON.stringify(r.H2));
  ok('H4-1 編號相近 → 黃、確認前不出貨', r['H4-1'].type === 'confirm' && r['H4-1'].held, JSON.stringify(r['H4-1']));
  ok('要確認的單還沒有單序（不和新單撞號）', r.H2.seq == null && r['H4-1'].seq == null, JSON.stringify([r.H2, r['H4-1']]));
  ok('舊件的下拉選單預設顯示「補寄」', await page.evaluate(() => { const i = state.fuRows.findIndex(o => o.id === 'S3'); return document.querySelector(`[data-fudec="${i}"]`).value === 'reship'; }));
  const fuTxt = await page.locator('.fu-tbl').innerText();
  ok('比對表直接寫舊件要做什麼', /到暫存區拿第 \d+ 單/.test(fuTxt) && /請在右邊選處理方式/.test(fuTxt), fuTxt.slice(0, 300));
  ok('新單從原專案最大單序＋1 起', [r.N1.seq, r.N2.seq].sort().join() === [parent.max + 1, parent.max + 2].join(), JSON.stringify([r.N1, r.N2, parent.max]));
  // 黃的選「補寄」、紅的選「不寄」
  const rows = await page.evaluate(() => state.fuRows.map(o => o.id));
  await page.selectOption(`[data-fudec="${rows.indexOf('H4-1')}"]`, 'reship'); await page.waitForTimeout(500);
  const rows2 = await page.evaluate(() => state.fuRows.map(o => o.id));
  await page.selectOption(`[data-fudec="${rows2.indexOf('H2')}"]`, 'skip'); await page.waitForTimeout(500);
  const r2 = await page.evaluate(() => Object.fromEntries([...state.result.orders.values()].map(o => [o.id, {seq: o.seq, held: o.held, re: o.fuReship}])));
  ok('H4-1 選補寄 → 沿用 H4 單序', r2['H4-1'].re && r2['H4-1'].seq === parent.h4, JSON.stringify(r2['H4-1']));
  ok('H2 選不寄 → 不出貨', r2.H2.held, JSON.stringify(r2.H2));
  const sg = await page.evaluate(() => sgOrders().map(o => o.id).sort().join());
  ok('出庫單只有新單（舊件第一次已扣庫存）', sg === 'N1,N2', sg);
  const pick = await page.evaluate(() => { const t = buildTables(); return JSON.stringify(t.pickT); });
  ok('揀貨總量不含舊件（一組只算 N1 的 1）', /一組\(書\+戰術版\)",0,1|一組\(書\+戰術版\)".*1/.test(pick), pick);
  const seed = await page.evaluate(() => seedRounds().flatMap(r => r.orders.map(o => o.id)).sort().join());
  ok('播種籃只有新單', seed === 'N1,N2', seed);
  const note = await page.evaluate(() => packNote(state.result.orders.get('S3')));
  ok('包裝作業表備註：暫存區取件、貼上蓋過', /暫存區取件/.test(note) && /蓋過/.test(note), note);

  // 鎖定 → 通知換補貨補寄
  await page.evaluate(() => { createLock('測試鎖定'); scheduleSave(); group(); });
  await page.waitForTimeout(1500);
  await as.bringToFront(); await as.evaluate(() => pullInbox()); await as.waitForTimeout(800);
  const c2 = await as.evaluate(() => DB.cases.map(c => ({o: c.orderNo, st: clientStatus(c), ph: c.newPhone, addr: c.newAddress})));
  ok('換補貨：S3、S5 變成「補寄出貨中」', c2.filter(c => c.st === '補寄出貨中').map(c => c.o).sort().join() === 'S3,S5', JSON.stringify(c2));
  const lbl = await as.evaluate(() => { renderCases(); return document.querySelector('#s-cases').innerText; });
  ok('換補貨案件總覽：資料不齊用給客戶的說法', /補寄出貨中/.test(lbl) && !/\t待處理\s*$/m.test(lbl), lbl.slice(0, 300));
  ok('換補貨：S3 新電話記下來', (c2.find(c => c.o === 'S3') || {}).ph === '0912000033', JSON.stringify(c2));

  // 重開補單專案：追加批記住
  await page.bringToFront(); await page.reload(); await page.locator('.stats').waitFor({timeout: 20000}); await page.waitForTimeout(1500);
  const r3 = await page.evaluate(() => ({fu: !!state.fu, s3: state.result.orders.get('S3').seq, re: state.result.orders.get('S3').fuReship}));
  ok('重新整理後追加批與單序都還在', r3.fu && r3.s3 === parent.s3 && r3.re, JSON.stringify(r3));

  // 鎖定後才把 H2 改成補寄：沿用原單序，不排新號
  const iH2 = await page.evaluate(() => state.fuRows.findIndex(o => o.id === 'H2'));
  await page.selectOption(`[data-fudec="${iH2}"]`, 'reship'); await page.waitForTimeout(600);
  const h2 = await page.evaluate(() => { const o = state.result.orders.get('H2'); return {seq: o.seq, held: o.held}; });
  ok('鎖定後才確認補寄：沿用原單序', h2.seq === parent.h2 && !h2.held, JSON.stringify(h2));
  // v1.92 同一個人、不同編號：P1＝S7 的人（原單已寄）、P2＝S9 的人改宅配換編號（S9 標成資料不齊還沒寄）
  const addCase = await ctx.newPage(); await addCase.goto('http://t.local/after-service/'); await addCase.waitForTimeout(800);
  await addCase.evaluate(async pid => { const p = DB.projects.find(x => (x.obIds || []).includes(pid)); DB.cases.push(makeCase({pid:p.id, orderNo:'S9', type:'資料不齊', typeLabel:'測試', sourceKey:`ob|${pid}|S9`})); await kvSet('main', DB); }, parent.id);
  await page.bringToFront();
  const s9 = await page.evaluate(async pid => (await dbGet(pid)).seqLock.map.S9.seq, parent.id);
  const gf = path.join(TMP, 'fu_people.xlsx');
  book(gf, [['宅配', [HH, homeRow('P1', '七7', '0955200007'), homeRow('P2', '七9', '0955200009'), homeRow('P3', '七8', '0955200008', 'UE53', '完全不同的商品'), homeRow('P4', '路人', '0933111222')]]]);
  await page.setInputFiles('#file', gf); await page.waitForTimeout(2500);
  const pt = await page.locator('#fuPeople').innerText();
  ok('換編號：已寄過與還沒寄的同一個人都列出來', /P1/.test(pt) && /已經排過出貨/.test(pt) && /P2/.test(pt) && /還沒寄/.test(pt), pt);
  ok('不同商品、不相干的人不提醒', !/P3|P4/.test(pt), pt);
  ok('編號全新也能一鍵設為追加批', await page.locator('[data-fuset="c0"]').count() === 1);
  await page.click('[data-fuset="c0"]'); await page.waitForTimeout(1200);
  const g1 = await page.evaluate(() => Object.fromEntries([...state.result.orders.values()].map(o => [o.id, {t: o.fuType, held: o.held, seq: o.seq, re: o.fuReship}])));
  ok('還沒寄的同一個人 → 確認前不出貨', g1.P2.t === 'person' && g1.P2.held && g1.P2.seq == null && !g1.P1.held, JSON.stringify(g1));
  const iP2 = await page.evaluate(() => state.fuRows.findIndex(o => o.id === 'P2'));
  await page.selectOption(`[data-fudec="${iP2}"]`, 'reship'); await page.waitForTimeout(500);
  const g2 = await page.evaluate(() => { const o = state.result.orders.get('P2'); return {seq: o.seq, re: o.fuReship, sg: sgOrders().map(x => x.id).includes('P2')}; });
  ok('選補寄 → 沿用舊單序、不進出庫單', g2.re && g2.seq === s9 && !g2.sg, JSON.stringify([g2, s9]));
  await page.click('[data-fupplok]'); await page.waitForTimeout(900);
  ok('按「我確認過了」後收起來', await page.locator('#fuPeople').count() === 0);
  await page.evaluate(() => { createLock('測試鎖定'); scheduleSave(); group(); }); await page.waitForTimeout(1500);
  await addCase.evaluate(async () => { await pullInbox(); DB.cases.filter(c => c.orderNo === 'S9').forEach(c => c.tasks.forEach(t => { t.tracking = '1234567890'; t.state = '已寄出'; })); await kvSet('main', DB); });
  const rk = await addCase.evaluate(() => DB.cases.find(c => c.orderNo === 'S9').tasks.map(t => t.remark).join());
  ok('換補貨：S9 案件記下新訂單編號', /P2/.test(rk), rk);
  await page.reload(); await page.locator('.stats').waitFor({timeout: 20000}); await page.waitForTimeout(2000);
  const g3 = await page.evaluate(() => { const o = state.result.orders.get('P2'); return {seq: o.seq, re: o.fuReship, w: o.fuWait, box: !!document.querySelector('#fuPeople')}; });
  ok('案件寄出後重開：舊件判斷不變、提醒不再跳', g3.re && g3.seq === s9 && !g3.w && !g3.box, JSON.stringify(g3));
  // v1.94 一份檔混兩個專案：按一次就建好兩個追加批
  const kf = path.join(TMP, 'fu_parent2.xlsx'), xf = path.join(TMP, 'fu_mix.xlsx');
  book(kf, [['宅配', [HH, ...[1, 2, 3].map(i => homeRow('K' + i, '乙' + i, '0977' + String(100000 + i), 'UE77', '乙專案商品'))]]]);
  await page.setInputFiles('#file', kf); await page.waitForTimeout(1800);
  await page.evaluate(() => { setMode('project', true); createLock('測試鎖定'); scheduleSave(); group(); }); await page.waitForTimeout(1200);
  book(xf, [['宅配', [HH, homeRow('H1', '宅1', '0912100001'), homeRow('K1', '乙1', '0977100001', 'UE77', '乙專案商品'), homeRow('K9', '乙新', '0977999999', 'UE77', '乙專案商品')]], ['711', [H7, sevRow('S3', '七3', '0912000033', '7-11,測3門市,100003')]]]);
  await page.setInputFiles('#file', xf); await page.waitForTimeout(2000);
  const nP = await page.evaluate(async () => (await dbAll()).length), mixId = await page.evaluate(() => state.projectId);
  await page.click('[data-fusplit]'); await page.waitForFunction(() => !fuSplitting && state.fuSplit && state.fuSplit.items, null, {timeout: 20000}); await page.waitForTimeout(800);
  const look = () => page.evaluate(() => ({fu: state.fu && state.fu.parentId, o: [...state.parsed.orders.keys()].sort().join(), seq: Object.fromEntries([...state.parsed.orders.values()].map(o => [o.id, o.seq])), ph: [...state.parsed.orders.values()].map(o => o.phone).join()}));
  const m1 = await look(); await page.click('[data-fuopen]'); await page.waitForTimeout(1500); const m2 = await look();
  const both = [m1, m2].sort((a, b) => a.o < b.o ? -1 : 1);
  ok('按一次就分成兩個追加批、各自綁好原專案', both[0].o === 'H1,S3' && both[0].fu === parent.id && both[1].o === 'K1,K9' && both[1].fu && both[1].fu !== parent.id, JSON.stringify(both));
  ok('單序各自接續、電話沒有掉 0', both[1].seq.K9 === 4 && /0977999999/.test(both[1].ph) && /0912000033/.test(both[0].ph), JSON.stringify(both));
  await page.evaluate(async id => openProject(await dbGet(id)), mixId); await page.waitForTimeout(1500);
  const nav = await page.locator('#fuSplitNav').innerText();
  ok('合在一起的原檔：提醒不要用這份出貨', /請不要用這一份出貨/.test(nav), nav);
  // 舊版拆過、已手動匯入的：再按一次打開原本那兩份，不重複建立
  await page.evaluate(() => { state.fuSplit = {at: 1, files: ['a.xlsx']}; group(); }); await page.click('[data-fusplit]');
  await page.waitForFunction(() => !fuSplitting && state.fuSplit && state.fuSplit.items, null, {timeout: 20000});
  ok('再按一次不會重複建立專案', await page.evaluate(async () => (await dbAll()).length) === nP + 2);
  ok('沒有頁面錯誤', !errs.length, errs.join('\n'));
  await browser.close();
  console.log(`\n${pass} 通過、${fail} 失敗`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
