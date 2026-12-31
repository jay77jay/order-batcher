// 整單系統 E2E（Playwright）：匯入出庫單、結果分頁、發布播種任務（假 Firebase）→ 播種頁串接
// 執行：cd tests && npm i && node e2e.cjs（播種頁串接需要旁邊有 seeding repo，或設定 SEEDING_DIR）
const {chromium} = require('playwright');
// 瀏覽器：playwright 對應版本的 chromium 有裝就用；沒有就用這台已經裝的 ms-playwright chromium（例如真實檔案測試用的 chromium-1217），
// 不用另外跑 npx playwright install。也可用 PW_CHROME 指定 chrome.exe
function chromePath(){
  if(process.env.PW_CHROME) return process.env.PW_CHROME;
  const fs0 = require('fs'), p0 = require('path');
  try{ if(fs0.existsSync(chromium.executablePath())) return undefined; }catch(e){}
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH || p0.join(process.env.LOCALAPPDATA || p0.join(require('os').homedir(), '.cache'), 'ms-playwright');
  const dirs = fs0.existsSync(root) ? fs0.readdirSync(root).filter(d => /^chromium-\d+$/.test(d)).sort((x, y) => +y.split('-')[1] - +x.split('-')[1]) : [];
  for(const d of dirs) for(const exe of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe', 'chrome-linux/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium']){
    const f = p0.join(root, d, exe); if(fs0.existsSync(f)) return f; }
  throw new Error('找不到 chromium：請在 tests 執行 npx playwright install chromium，或設定 PW_CHROME');
}
const fs = require('fs'), path = require('path');
const NM = process.env.LIBS || path.join(__dirname, 'node_modules');
const OB = path.join(__dirname, '..'), SEED = process.env.SEEDING_DIR || path.join(OB, '..', 'seeding');
const TMP = require('os').tmpdir();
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
let pass = 0, fail = 0; const errs = [];
const ok = (name, cond, extra = '') => { if(cond){ pass++; console.log('✓', name); } else { fail++; console.log('✗', name, extra); } };

/* v2.47 資料不齊的單會先問託運單誰給 */
const wbUs = async page => { await page.waitForTimeout(400); if(await page.locator('#spDlg[open]').count()){ await page.check('[name=spBy][value=us]'); await page.click('#spGo'); } };
function makeOrders(nBatchA, nBatchB, nLoose, file, ships = ['7-11', '宅配']){
  const items = ['海報 A', 'T恤 黑 M', 'T恤 白 L', '毛巾', '貼紙組', '帽子', '鑰匙圈', '水壺袋', '徽章', '馬克杯', '托特包', '明信片'];
  let seed = 3; const R = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const rows = [['訂單編號', '收件人', '收件人電話', '收件人地址', '商品名稱', '數量', '物流方式', '訂單備註']];
  let n = 0; const add = (its, ship) => { n++; const id = 'OB' + String(n).padStart(5, '0');
    its.forEach(([nm, q]) => rows.push([id, '王' + n, '09' + String(12000000 + n).padStart(8, '0'), '新北市汐止區新台五路一段' + n + '號', nm, q, ship, n % 9 === 0 ? '不要發票' : ''])); };
  for(let i = 0; i < nBatchA; i++) add([['海報 A', 1]], '宅配');
  for(let i = 0; i < nBatchB; i++) add([['毛巾', 1], ['貼紙組', 1]], '宅配');
  for(let i = 0; i < nLoose; i++){ const k = 3 + Math.floor(R() * 3), s = new Set(); while(s.size < k) s.add(items[Math.floor(R() * items.length)]);
    add([...s].map(x => [x, 1 + Math.floor(R() * 2)]), R() < .5 ? ships[0] : ships[1]); }
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), '出貨單'); XLSX.writeFile(wb, file);
  return n;
}

async function newPage(browser, url){
  const ctx = await browser.newContext({viewport: {width: 1400, height: 900}, acceptDownloads: true});
  const page = await ctx.newPage();
  await page.route(/^https:\/\/(cdnjs|cdn\.jsdelivr|www\.gstatic)/, r => {
    const u = r.request().url(), k = Object.keys(MAP).find(k => u.endsWith(k));
    if(!k) return r.fulfill({status: 404, body: ''});
    r.fulfill({contentType: 'application/javascript', body: fs.readFileSync(path.join(NM, MAP[k]))});
  });
  await page.route('http://t.local/**', r => { const p = new URL(r.request().url()).pathname, [, dir, f] = p.split('/');
    r.fulfill({contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(dir === 'seeding' ? SEED : OB, f))}); });
  page.on('pageerror', e => errs.push(`[${url}] pageerror: ${e.message}`));
  page.on('console', m => { if(m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(`[${url}] console: ${m.text()}`); });
  page.on('dialog', d => d.accept());
  await page.goto(url);
  return page;
}

// 假 Firebase：記下發布時寫入的文件
const MOCK = `(() => {
  window.__writes = [];
  const users = {'boss@test.com': {name: '主管', warehouses: ['汐止倉', '東門倉']}, 'a@test.com': {name: '阿華', warehouses: ['東門倉']}, 'b@test.com': {name: '小美', warehouses: ['汐止倉']}};
  fb = {auth: {currentUser: {email: 'Boss@Test.com', displayName: 'Boss'}},
    db: {collection: name => ({add: async data => { (window.__push = window.__push || []).push([name, JSON.parse(JSON.stringify(data))]); return {id: 'P1'}; }, doc: id => name === 'hub_settings' ? {get: async () => ({exists: true, data: () => users})}
      : {id: 'TASK1', path: 'seeding_tasks/TASK1', collection: sub => ({doc: d => ({path: 'seeding_tasks/TASK1/' + sub + '/' + d})})}}),
      batch: () => ({set: (ref, data) => window.__writes.push([ref.path, JSON.parse(JSON.stringify(data))]), commit: async () => { window.__committed = true; }})}};
})()`;

async function publish(page){
  await page.evaluate(MOCK);
  await page.click('#pubSeed');
  await page.locator('#sdForm').waitFor({state: 'visible'});
  await page.waitForFunction(() => !document.querySelector('#sdGo').disabled);
}

(async () => {
  const browser = await chromium.launch({executablePath: chromePath()});
  // ===== A. 一般專案（散單 3 波，不是大型） =====
  const f1 = path.join(TMP, 'ob_orders_small.xlsx'); const n1 = makeOrders(40, 30, 120, f1);
  let page = await newPage(browser, 'http://t.local/order-batcher/order-batcher.html');
  ok('標題「神逝虛空」', (await page.locator('h1').first().textContent()).includes('神逝虛空'));
  await page.setInputFiles('#file', f1);
  await page.locator('.stats').waitFor({timeout: 15000});
  const stats = await page.locator('.stats').innerText();
  console.log('   統計：', stats.replace(/\n/g, ' '));
  ok(`訂單數 = ${n1}`, stats.includes(String(n1)));
  const grpLabels = await page.locator('.tgroup').allInnerTexts();
  console.log('   分頁組：', grpLabels.join(' | '));
  ok('分頁分組：出貨結果／上傳檔／資料與設定', ['出貨結果', '上傳檔', '資料與設定'].every(g => grpLabels.some(x => x.includes(g))));
  ok('商品沒有 SKU → 出現「需要確認」組並有紅色數字', grpLabels.some(x => x.includes('需要確認')));
  for(const g of await page.locator('.tgroup').all()){
    await g.click();
    const vis = await page.locator('.tab:not([hidden])').allInnerTexts();
    const panelVisible = await page.locator('.tabpanel:not([hidden])').count();
    console.log(`   [${(await g.innerText()).replace(/\n/g, '')}] →`, vis.map(x => x.replace(/\n/g, '')).join('、'));
    ok(`組別切換後只顯示 1 個分頁內容`, panelVisible === 1);
  }
  ok('「發布播種任務」可按', await page.locator('#pubSeed').isEnabled());
  await publish(page);
  const whOpts = await page.locator('#sdWh option').allInnerTexts();
  ok('倉庫選項來自 Hub 使用者、汐止排第一、沒有「不指定」', whOpts.join() === '汐止倉,東門倉', whOpts.join());
  ok('預設選自己的汐止倉', (await page.locator('#sdWh').inputValue()) === '汐止倉');
  ok('3 波以下不預設勾大型專案', !(await page.locator('#sdBig').isChecked()));
  ok('v2.20 不用選人，發布鈕直接可按', await page.locator('#seedDlg input[type="checkbox"][value*="@"]').count() === 0 && !/指派/.test(await page.locator('#seedDlg').innerText()) && await page.locator('#sdGo').isEnabled());
  const sumA = await page.locator('#sdSum').textContent(); console.log('   摘要：', sumA);
  await page.click('#sdGo'); await wbUs(page);
  await page.waitForFunction(() => window.__committed, null, {timeout: 5000}).catch(() => {});
  const W = await page.evaluate(() => window.__writes);
  const task = W.find(w => w[0] === 'seeding_tasks/TASK1')[1], rounds = W.filter(w => w[0].includes('/rounds/') && w[1].kind !== 'batch').map(w => w[1]);
  const bDocs = W.filter(w => w[0].includes('/rounds/') && w[1].kind === 'batch'), batches = bDocs.map(w => ({...w[1], id: w[0].split('/').pop()}));
  ok('v2.20 任務有倉庫、發布人，沒有指派名單', task.wh === '汐止倉' && task.createdBy === 'boss@test.com' && task.assignees.length === 0 && task.members.length === 0, JSON.stringify([task.wh, task.createdBy, task.assignees]));
  // v1.52 批次一起發布：rounds 子集合 kind:'batch'，文件 b001…
  ok('批次一起發布（40 單海報＋30 單毛巾貼紙＝2 批以上）', batches.length >= 2 && task.batches === batches.length, `batches=${batches.length} task.batches=${task.batches}`);
  ok('批次文件 id b001 起', batches[0].id === 'b001' && batches.every((b, i) => b.id === 'b' + String(i + 1).padStart(3, '0')));
  ok('task.batchOrders＝批次單數加總＝70', task.batchOrders === 70 && batches.reduce((a, b) => a + b.n, 0) === 70, String(task.batchOrders));
  const bl = batches.map(b => JSON.parse(b.list));
  ok('批次單序清單：單數一致、單序連續', bl.every((L, i) => L.length === batches[i].n && L.every((o, k) => o.seq === batches[i].seqFrom + k) && L.at(-1).seq === batches[i].seqTo));
  ok('揀貨量＝每單數量×單數', batches.every(b => b.items.every(it => b.pick.find(p => p.name === it.name).qty === it.qty * b.n)));
  ok('批次有收件人、末三碼、訂單備註', bl.flat().every(o => o.name && /^\d{3}$/.test(o.p3)) && bl.flat().some(o => o.note === '不要發票'));
  ok('批次不上傳地址與完整電話', !JSON.stringify(batches).includes('新台五路') && !JSON.stringify(batches).match(/09\d{8}/));
  ok('批次空白的開始／完成／問題欄位', batches.every(b => JSON.stringify([b.placed, b.checked, b.issues]) === '[{},{},{}]'));
  ok('散單單序接在批次後面', rounds[0].seqFrom === Math.max(...batches.map(b => b.seqTo)) + 1, `${rounds[0].seqFrom} vs ${batches.map(b => b.seqTo)}`);
  ok('寫入任務 wh=汐止倉', task.wh === '汐止倉');
  ok('寫入 big=false', task.big === false);
  ok('任務 orders 數 = 各波籃數加總', task.orders === rounds.reduce((a, r) => a + r.orders.length, 0));
  ok('每波 ≤ 50 籃、籃號 1 起連續', rounds.every(r => r.orders.length <= 50 && r.orders.every((o, i) => o.slot === i + 1)));
  // 沒勾「依物流分段」：一波混 7-11 與宅配，每籃要記自己的物流（v1.39）
  const src = XLSX.utils.sheet_to_json(XLSX.readFile(f1).Sheets['出貨單']), shipOfId = {}; src.forEach(x => shipOfId[x['訂單編號']] = x['物流方式']);
  ok('每籃記錄物流，且跟訂單檔一致（含只寫「7-11」的）', rounds.every(r => r.orders.every(o => o.ship === shipOfId[o.id])), JSON.stringify(rounds[0].orders.slice(0, 3).map(o => [o.id, o.ship])));
  // v1.46 起 SG 散單檔依配送方式分檔，波次跟著檔案切，所以每一波只有一家物流（舊的「混物流的波」情境已不會發生）
  ok('每波只有一家物流且 ship 有填（SG 散單檔依配送方式分檔）', rounds.every(r => r.ship && r.ships.length === 1));
  ok('任務 ships = 7-11、宅配', [...task.ships].sort().join() === '7-11,宅配', String(task.ships));
  ok('不上傳地址與完整電話', !JSON.stringify(rounds).includes('新台五路') && !JSON.stringify(rounds).match(/09\d{8}/));
  ok('單序連續（波與波之間）', rounds.every((r, i) => i === 0 || r.seqFrom === rounds[i - 1].seqTo + 1), rounds.map(r => `${r.seqFrom}-${r.seqTo}`).join(' '));
  console.log(`   任務：${task.rounds} 波、${task.orders} 單、ships=${task.ships}；各波：`, rounds.map(r => `${r.no}:${r.ship}:${r.orders.length}`).join(' '));
  ok('發布摘要列出各物流波數', /物流：宅配 \d+ 波、7-11 \d+ 波|物流：7-11 \d+ 波、宅配 \d+ 波/.test(sumA), sumA);
  ok('發布摘要說明批次分頁', /批次 \d+ 批 70 單/.test(sumA), sumA);
  ok('發布成功訊息', (await page.locator('#sdMsg').textContent()).includes('已發布'));
  // v1.56 推播：寫一筆 push_outbox，主題是倉庫、發送者是自己（小寫）
  const push = await page.evaluate(() => window.__push || []);
  const px = (push[0] || [])[1] || {};
  ok('發布時寫推播通知', push.length === 1 && push[0][0] === 'push_outbox' && px.topic === 'seeding:' + task.wh && px.by === 'boss@test.com' && /新播種任務/.test(px.title) && / 單/.test(px.body), JSON.stringify(push));
  ok('推播欄位符合規則（只有允許的欄位、長度）', Object.keys(px).every(k => ['topic', 'title', 'body', 'url', 'tag', 'by', 'byName', 'app', 'at'].includes(k)) && px.title.length <= 80 && px.body.length <= 200, JSON.stringify(px));
  ok('發布後鎖定單序', await page.evaluate(() => !!state.seqLock));
  await page.close();

  // ===== A2. 勾「依物流分段」：物流欄只寫「7-11」也要分得開（v1.39 修正）=====
  page = await newPage(browser, 'http://t.local/order-batcher/order-batcher.html');
  await page.setInputFiles('#file', f1);
  await page.locator('.stats').waitFor({timeout: 15000});
  await page.evaluate(() => { const c = document.querySelector('#carrierSplit'); c.checked = true; c.dispatchEvent(new Event('change', {bubbles: true})); });
  await page.waitForTimeout(800);
  ok('依物流分段：認得 7-11 與宅配兩家', (await page.evaluate(() => JSON.stringify(state.carrierKeys.filter(Boolean).sort()))) === '["7-11","宅配"]');
  await publish(page);
  await page.click('#sdGo'); await wbUs(page);
  await page.waitForFunction(() => window.__committed, null, {timeout: 5000}).catch(() => {});
  const Ws = (await page.evaluate(() => window.__writes)).filter(w => w[0].includes('/rounds/') && w[1].kind !== 'batch').map(w => w[1]);
  console.log('   分段後各波：', Ws.map(r => `${r.no}:${r.ship}:${r.orders.length}`).join(' '));
  ok('分段後每波只有一家物流且 ship 有填', Ws.every(r => r.ship && r.orders.every(o => o.ship === r.ship)));
  ok('分段後有 7-11 的波', Ws.some(r => r.ship === '7-11'));
  await page.close();

  // ===== B. 大型專案（散單 600 單 → 12 波以上，預設勾大型） =====
  const f2 = path.join(TMP, 'ob_orders_big.xlsx'); makeOrders(0, 0, 620, f2);
  page = await newPage(browser, 'http://t.local/order-batcher/order-batcher.html');
  await page.setInputFiles('#file', f2);
  await page.locator('.stats').waitFor({timeout: 20000});
  await publish(page);
  console.log('   摘要：', await page.locator('#sdSum').textContent());
  ok('超過 10 波預設勾「大型專案」', await page.locator('#sdBig').isChecked());
  await page.click('#sdGo'); await wbUs(page);
  await page.waitForFunction(() => window.__committed, null, {timeout: 5000}).catch(() => {});
  const W2 = await page.evaluate(() => window.__writes);
  const task2 = W2.find(w => w[0] === 'seeding_tasks/TASK1')[1];
  ok('寫入 big=true', task2.big === true, `rounds=${task2.rounds}`);
  ok('批次寫入數 ≤ 500（Firestore 單批上限）', W2.length <= 500, String(W2.length));
  // 取消勾選再發布不會被預設蓋回
  await page.close();

  // ===== B2. 只有批次（沒有散單）也能發布（v1.52）=====
  const f3 = path.join(TMP, 'ob_orders_bonly.xlsx'); makeOrders(30, 20, 0, f3);
  page = await newPage(browser, 'http://t.local/order-batcher/order-batcher.html');
  await page.setInputFiles('#file', f3);
  await page.locator('.stats').waitFor({timeout: 15000});
  ok('只有批次：「發布播種任務」可按', await page.locator('#pubSeed').isEnabled());
  await publish(page);
  console.log('   摘要：', await page.locator('#sdSum').textContent());
  await page.click('#sdGo'); await wbUs(page);
  await page.waitForFunction(() => window.__committed, null, {timeout: 5000}).catch(() => {});
  const W3 = await page.evaluate(() => window.__writes), task3 = W3.find(w => w[0] === 'seeding_tasks/TASK1')[1];
  ok('只有批次：rounds=0、batches=2、batchOrders=50', task3.rounds === 0 && task3.batches === 2 && task3.batchOrders === 50, JSON.stringify([task3.rounds, task3.batches, task3.batchOrders]));
  ok('只有批次：發布成功訊息', /批次 2 批/.test(await page.locator('#sdMsg').textContent()));
  await page.close();

  // ===== C. 把發布結果餵進播種頁 =====
  if(!fs.existsSync(path.join(SEED, 'seeding.html'))){ console.log('（略過播種頁串接：找不到 seeding repo）'); await browser.close(); console.log(`\n${pass} 通過，${fail} 失敗`); process.exit(fail ? 1 : 0); }
  page = await newPage(browser, 'http://t.local/seeding/seeding.html?demo=1');
  await page.locator('[data-wh="汐止倉"]').click();
  await page.evaluate(({task, rounds, batches}) => { const d = window.__demo; Object.keys(d.task).forEach(k => k !== 'id' && delete d.task[k]); Object.assign(d.task, task, {id: 'demo'}); d.rounds.splice(0, d.rounds.length, ...rounds.map(r => ({...r, id: String(r.no).padStart(3, '0')})), ...batches); d.emit(); }, {task, rounds, batches});
  await page.getByText(task.name).click();
  ok('播種頁顯示整單系統發布的波數', (await page.locator('[data-r]').count()) === rounds.length);
  await page.locator('[data-r="001"]').click();
  ok('撿貨清單有商品', (await page.locator('[data-pi]').count()) > 0);
  await page.locator('[data-m="check"]').click();
  await page.locator('.cell[data-slot="1"]').click();
  ok('檢查頁顯示整單系統的收件人與訂單編號', (await page.locator('.who').innerText()).includes(rounds[0].orders[0].id));
  const shipEl = page.locator('.who .shipbig');   // 整波同一家物流時不另外標
  ok('檢查頁的物流標示正確（整波同物流可不標）', (await shipEl.count()) === 0 || (await shipEl.textContent()) === rounds[0].orders[0].ship);
  // 批次分頁（v2026-12-03-2）
  await page.locator('#backBtn').click(); await page.locator('#backBtn').click();
  await page.locator('[data-tt="batch"]').click();
  ok('播種頁批次分頁：批數一致', (await page.locator('[data-b]').count()) === batches.length);
  await page.locator('[data-b="b001"]').click();
  ok('批次明細：單序清單筆數＝單數', (await page.locator('#blist [data-bs]').count()) === batches[0].n);
  // 播種頁 v2026-12-28-1 起：先撿貨、按「撿好」之後才能包裝
  ok('還沒撿好：不能開始包', await page.locator('#packWait').isVisible() && (await page.locator('#bStart').count()) === 0);
  await page.locator('#pStart').click(); await page.locator('#pDone').click(); await page.locator('#plSave').click(); await page.waitForTimeout(200);
  ok('撿貨記錄開始和撿好的人', await page.evaluate(() => { const k = window.__demo.rounds.find(r => r.id === 'b001').picked || {}; return !!k.start && !!k.done; }));
  await page.locator('#bStart').click(); await page.waitForTimeout(200);
  ok('按「開始」記錄開始的人', await page.evaluate(() => !!(window.__demo.rounds.find(r => r.id === 'b001').placed || {}).start));
  await page.locator('#bDone').click(); await page.waitForTimeout(200);
  ok('按「完成」記錄完成的人', await page.evaluate(() => !!(window.__demo.rounds.find(r => r.id === 'b001').checked || {}).done));
  await page.close();

  await browser.close();
  console.log('\n頁面錯誤：', errs.length ? '\n' + errs.join('\n') : '無');
  console.log(`\n${pass} 通過，${fail} 失敗`);
  process.exit(fail || errs.length ? 1 : 0);
})().catch(e => { console.error('腳本中斷：', e.message); console.log(`\n${pass} 通過，${fail} 失敗`); console.log(errs.join('\n')); process.exit(2); });
