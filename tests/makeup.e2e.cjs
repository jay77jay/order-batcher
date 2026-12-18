// 補單（v1.95）：客戶補單直接在當天處理，自動比對換補貨裡「資料不齊」還沒補的單。執行：node makeup.e2e.cjs
// 驗證點只看使用者看得到的：匯入後的畫面、下載的檔案內容、換補貨的案件。期望值都是題目寫死的，不從程式算。
const {open, checker, book, XLSX, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'mk-'));
const H = ['單號','訂單日期','收件人','收件人電話','收件人地址','超商名稱','收件人Email','付款方式','物流方式','訂單備註','訂單金額','發票抬頭','統一編號','商品編號','商品名稱','數量','小計','單位','明細備註'];
const row = (id, name, ph, ship, {addr = `台北市測試路${id}號`, store = '', mail = `${id}@x.com`, sku = 'UE54', item = '一組(書+戰術版)'} = {}) => [id, '2026-12-10', name, ph, addr, store, mail, '', ship, '', '', '', '', sku, item, 1, '', '', ''];
const SEV = i => `7-11,測${i}門市,${100000 + i}`;
const file = (n, rows) => book(path.join(TMP, n), [['工作表1', [H, ...rows]]]);
(async () => {
  const T = await open(), {ok, end} = checker(), only = process.argv[2] || '';
  const page = await T.ob();
  const load = async f => { await page.bringToFront(); await page.setInputFiles('#file', f); await page.waitForTimeout(2200); };
  const cfg = mode => page.evaluate(m => { setMode(m, true); document.querySelector('input[name="outSys"][value="yc"]').click(); [['#cvsSender', '吳測試'], ['#cvsPhone', '0966000000'], ['#sender', '測試寄件']].forEach(([k, v]) => { $(k).value = v; $(k).dispatchEvent(new Event('input', {bubbles: true})); $(k).dispatchEvent(new Event('change', {bubbles: true})); }); group(); }, mode);
  // 按下載鈕 → 打開真的下載下來的檔案，回傳 [{檔名, 列}]
  const dl = async sel => { const got = []; const h = d => got.push(d); page.on('download', h); await page.evaluate(s => document.querySelector(s).click(), sel); for(let i = 0; i < 80 && !got.length; i++) await page.waitForTimeout(100); await page.waitForTimeout(700); page.off('download', h);
    const out = []; for(const d of got){ const f = path.join(TMP, Date.now() + '_' + d.suggestedFilename()); await d.saveAs(f);
      const push = (name, buf) => { const wb = XLSX.read(buf, {type: 'buffer'}); out.push({name, rows: XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {header: 1, raw: false, defval: ''})}); };
      if(/\.zip$/.test(f)){ const z = await require('jszip').loadAsync(fs.readFileSync(f)); for(const e of Object.values(z.files)) push(e.name, await e.async('nodebuffer')); } else push(d.suggestedFilename(), fs.readFileSync(f)); } return out; };
  const text = fs => fs.map(f => f.name + '\n' + f.rows.map(r => r.join('|')).join('\n')).join('\n');
  const orders = () => page.evaluate(() => Object.fromEntries([...state.result.orders.values()].map(o => [o.id, {seq: o.seq, held: o.held}])));
  const mk = () => page.locator('#mkBox').innerText().catch(() => '');
  const cases = async () => { const a = await T.as(); await a.waitForTimeout(500); const r = await a.evaluate(() => Object.fromEntries(DB.cases.map(c => [c.orderNo, {st: stLabel(c), trk: (c.tasks || []).map(t => t.tracking).filter(Boolean).join()}]))); await a.close(); return r; };
  const count = (c, st) => Object.values(c).filter(x => x.st === st).length;

  // ---- 12/10 原專案：宅配 6、7-11 8 單；S2 電話少一碼（自動看得出來）；S4、S6、S8 之後才標記 ----
  const par = []; for(let i = 1; i <= 6; i++) par.push(row('H' + i, '宅' + i, '091210000' + i, '宅配'));
  for(let i = 1; i <= 8; i++) par.push(row('S' + i, '七' + i, i === 2 ? '095520000' : '095520000' + i, '7-11', {store: SEV(i)}));
  await load(file('原專案.xlsx', par)); await cfg('project');
  const p0 = await orders(), mark = (no, why = '門市查不到') => page.evaluate(([s, w]) => { $('#cvsMarkSeq').value = String(s); $('#cvsMarkWhy').value = w; cvsMarkAdd(); }, [p0[no].seq, why]);
  await mark('S4'); await mark('S6'); await mark('S8'); await page.waitForTimeout(300);
  await dl('#dlSev'); await page.waitForTimeout(800);
  const c0 = await cases(); ok('4 筆資料不齊建到換補貨', count(c0, '待客戶回覆') === 4, JSON.stringify(c0));
  const pid = await page.evaluate(() => state.projectId);

  // ---- 12/17 補單：S2 同編號改好電話；S4-1 換編號換人換物流（只有 Email 相同）；N1、N2 新單；Z9 什麼都對不上（其實是 S6） ----
  await load(file('補單1.xlsx', [row('N1', '新一', '0912888881', '宅配'), row('S2', '七2', '0955200002', '7-11', {store: SEV(2)}), row('S4-1', '換人', '0933333333', '宅配', {mail: 'S4@x.com'}), row('N2', '新二', '0912888882', '宅配'), row('Z9', '改名', '0977777777', '宅配')]));
  let b = await mk();
  ok('同編號：自動認出是補寄，寫出原專案第幾單', /S2/.test(b) && new RegExp(`原專案 第 ${p0.S2.seq} 單`).test(b) && /到暫存區/.test(b), b);
  let o = await orders();
  ok('換編號、換人、換物流：要確認才出', o['S4-1'].held && /S4-1/.test(b) && /Email 相同/.test(b), b);
  ok('還沒確認時，出貨前檢查列成必須處理', /必須處理/.test(await page.locator('.ck-must').innerText().catch(() => '')));
  ok('不相關的新單不誤認', !o.N1.held && !o.N2.held && !/N1|N2/.test(b.split('還沒補齊')[0]), b);
  ok('單序從當天 1 開始', Object.values(o).filter(x => !x.held).map(x => x.seq).sort().join() === '1,2,3,4', JSON.stringify(o));
  await page.locator('[data-mkdec][data-id="S4-1"]').selectOption({index: 1}); await page.waitForTimeout(400);
  o = await orders(); ok('選補寄後照當天單序出', !o['S4-1'].held && o['S4-1'].seq >= 1 && o['S4-1'].seq <= 5, JSON.stringify(o));
  await page.evaluate(() => { document.querySelector('#mkOpen').open = true; }); await page.waitForTimeout(400);
  ok('找不到時：列出還沒補齊的 2 筆', /還有 2 筆/.test(await mk()) && /七6/.test(await mk()) && /七8/.test(await mk()), await mk());
  await page.fill('#mkQ', '七6'); await page.waitForTimeout(200);
  ok('可以搜尋', await page.locator('#mkOpen tbody tr:visible').count() === 1);
  await page.locator('#mkOpen tbody tr:visible select').selectOption({label: 'Z9 改名'}); await page.waitForTimeout(400);
  ok('手動指定：Z9 變成補 S6', new RegExp(`補 原專案 第 ${p0.S6.seq} 單`).test(await mk()), await mk());
  await page.locator('[data-mkun][data-id="Z9"]').click(); await page.waitForTimeout(1200);
  ok('指定錯可以取消', !new RegExp(`補 原專案 第 ${p0.S6.seq} 單`).test(await mk()) && /還有 2 筆/.test(await mk()), await mk());
  await page.reload(); await page.waitForTimeout(2500); o = await orders();
  ok('重新整理後決定都還在', !o['S4-1'].held && /S4-1/.test(await mk()) && /還有 2 筆/.test(await mk()), await mk());
  // 原專案刪掉仍找得到
  await page.evaluate(async id => { const r = await dbGet(id); window._bak = r; await dbDo('readwrite', st => st.delete(id)); }, pid);
  await load(file('補單x.xlsx', [row('S8', '七8', '0955200008', '7-11', {store: SEV(8)}), row('Q1', '路人', '0911111111', '宅配', {addr: '高雄市完全不同路 1 號'})]));
  b = await mk(); ok('原專案刪掉仍找得到', new RegExp(`原專案 第 ${p0.S8.seq} 單`).test(b) && !/Q1/.test(b.split('還沒補齊')[0]), b);
  // 舊版（v1.94 以前）做的專案：案件還沒建、也沒記錄進過出庫單
  const a = await T.as(); await a.evaluate(async () => { DB.cases = []; await saveMainNow(); }); await a.close(); await page.bringToFront();
  await page.evaluate(async () => { const r = {..._bak, asSent: {}, cvsMarks: {S4: '門市查不到'}}; delete r.sgOut; delete r.wbGot; delete r.mk; await dbPut(r); });
  await load(file('補單3.xlsx', [row('S4', '七4', '0955200004', '宅配'), row('S2', '七2', '0955200002', '宅配')])); await cfg('project');
  b = await mk(); ok('舊專案還沒建案件：標記過的照樣認得，並提醒先打開一次', /補 原專案/.test(b) && /請先在左邊/.test(b), b);
  await page.evaluate(async id => openProject(await dbGet(id)), pid); await page.waitForTimeout(2000);
  const c9 = await cases(); ok('打開舊專案一次就補建全部案件', c9.S4 && c9.S2, JSON.stringify(c9));
  await load(file('補單4.xlsx', [row('S4', '七4', '0955200004', '宅配'), row('S2', '七2', '0955200002', '宅配'), row('N5', '新五', '0912888885', '宅配')])); await cfg('project');
  const sgf = text(await dl('#dlSg')); ok('舊專案的補寄當成已經扣過：出庫單只有新單', /新五/.test(sgf) && !/七4|七2/.test(sgf), sgf.slice(0, 300));
  await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({path: path.join(TMP, 'mk.png')}); console.log('圖', TMP);
  ok('沒有頁面錯誤', !T.errs.length, T.errs.join('\n'));
  await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
