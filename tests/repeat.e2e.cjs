// v1.96：同一張單又出現（重複匯入）預設不出貨、專案補單自動用專案模式、提示條合併、手機不爆版、按鈕寫還缺什麼。執行：node repeat.e2e.cjs
// 只看畫面上的字與下載的檔案；期望值寫死。
const {open, checker, book, XLSX, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'rep-'));
const H = ['單號','訂單日期','收件人','收件人電話','收件人地址','超商名稱','收件人Email','付款方式','物流方式','訂單備註','訂單金額','發票抬頭','統一編號','商品編號','商品名稱','數量','小計','單位','明細備註'];
const row = (id, n, ph, ship, st = '') => [id, '2026-12-10', n, ph, `台北市測試路${id}號`, st, `${id}@x.com`, '', ship, '', '', '', '', 'UE54', '測試組合', 1, '', '', ''];
const SEV = i => `7-11,測${i}門市,${100000 + i}`;
const file = (n, rows) => book(path.join(TMP, n), [['工作表1', [H, ...rows]]]);
(async () => {
  const T = await open(), {ok, end} = checker(), page = await T.ob();
  const load = async f => { await page.bringToFront(); await page.setInputFiles('#file', f); await page.waitForTimeout(2200); await page.evaluate(() => document.querySelector('#vendorYes') && document.querySelector('#vendorYes').click()); };
  const set = (k, v) => page.evaluate(([k, v]) => { $(k).value = v; $(k).dispatchEvent(new Event('input', {bubbles: true})); $(k).dispatchEvent(new Event('change', {bubbles: true})); }, [k, v]);
  const yc = () => page.evaluate(() => document.querySelector('input[name="outSys"][value="yc"]').click());
  const dl = async sel => { const got = [], h = d => got.push(d); page.on('download', h); page.notes.length = 0; await page.evaluate(s => document.querySelector(s).click(), sel); for(let i = 0; i < 25 && !got.length; i++) await page.waitForTimeout(100); await page.waitForTimeout(700); page.off('download', h);
    const out = []; for(const d of got){ const f = path.join(TMP, Date.now() + '_' + d.suggestedFilename()); await d.saveAs(f); const add = b => { const w = XLSX.read(b, {type: 'buffer'}); out.push(...XLSX.utils.sheet_to_json(w.Sheets[w.SheetNames[0]], {header: 1, raw: false, defval: ''}).slice(1).map(r => r.join('|'))); };
      if(/\.zip$/.test(f)){ const z = await require('jszip').loadAsync(fs.readFileSync(f)); for(const e of Object.values(z.files)) add(await e.async('nodebuffer')); } else add(fs.readFileSync(f)); }
    return out.join('\n').match(/(甲|乙|丙|丁|戊)\d/g)?.filter((x, i, a) => a.indexOf(x) === i).sort().join() || ''; };
  const box = s => page.locator(s).innerText().catch(() => '');
  const mode = () => page.evaluate(() => document.querySelector('input[name="shipMode"]:checked').value);

  // ---- 大專案：宅配 2、7-11 3，其中乙2、乙3 標資料不齊 ----
  await load(file('專案A.xlsx', [row('A1', '甲1', '0912100001', '宅配'), row('A2', '甲2', '0912100002', '宅配'), ...[1, 2, 3].map(i => row('AAT00' + i, '乙' + i, '095520000' + i, '7-11', SEV(i)))]));
  await page.evaluate(() => setMode('project', true)); await yc(); await page.evaluate(() => group());
  let t = await box('#dlSev'); ok('超商設定沒填：按鈕寫還缺什麼，不寫可上傳', /還缺/.test(t) && !/可上傳/.test(t), t);
  await page.evaluate(() => { document.querySelector('[data-fold="cvs"]').open = false; document.querySelector('#dlSev').click(); }); await page.waitForTimeout(300);
  ok('按了就帶到要填的欄位', await page.evaluate(() => document.activeElement && document.activeElement.id) === 'cvsSender');
  for(const [k, v] of [['#cvsSender', '測試'], ['#cvsPhone', '0966000000'], ['#cvsMail', 'a@b.com'], ['#cvsValue', '1000'], ['#sender', '測試']]) await set(k, v);
  t = await box('#dlSev'); ok('填好後顯示幾單可上傳', /3 單可上傳/.test(t) && !/還缺/.test(t), t);
  const lab = path.join(TMP, 'a.html'); fs.writeFileSync(lab, '<html><body><div><div class="div_frame">統一超商 交貨便 交貨便服務代碼：F12345670001 寄貨訂單編號：AAT001 取件人：乙1</div></div></body></html>');
  await page.evaluate(() => { activeTab = 'wb'; group(); }); await page.setInputFiles('#wbFile', lab); await page.waitForTimeout(900);
  t = await box('#panel-wb'); ok('有 2 單的表格下面不寫「沒有資料」', /沒有託運單的訂單（2/.test(t) && !/沒有資料。/.test(t.split('全部託運單')[0]), t.slice(0, 500));
  await dl('#dlHct'); await page.click('#wbMissAll'); await page.waitForTimeout(1200); await dl('#dlSg');

  // ---- 補單：只有 4 單，也要自動用專案模式 ----
  const B = file('補單B.xlsx', [row('AAT002', '乙2', '0955200002', '7-11', SEV(2)), row('N1', '丙1', '0912000001', '宅配'), row('N2', '丙2', '0912000002', '宅配')]);
  await load(B); ok('專案的補單自動用專案出貨', await mode() === 'project', await mode()); ok('畫面說明為什麼', /專案出貨/.test(await box('#mkBox')), await box('#mkBox'));
  await yc(); await set('#sender', '測試');
  ok('超商補寄還沒有託運單：先不進出庫單', await dl('#dlSg') === '丙1,丙2');
  await page.evaluate(() => document.querySelectorAll('.notice .nx').forEach(b => b.click()));
  await dl('#dlHct'); await page.waitForTimeout(500);
  const sel = page.locator('[data-mkdec]').first(); await sel.selectOption('new'); await page.waitForTimeout(900); await sel.selectOption('reship'); await page.waitForTimeout(900);
  const nt = await page.locator('.notice', {hasText: '換補貨案件管理'}).allInnerTexts();
  ok('換補貨的提示合併成一條，寫出是誰', nt.length === 1 && /乙2/.test(nt[0]), JSON.stringify(nt));
  await page.waitForTimeout(8500); ok('過幾秒自動收起', await page.locator('.notice', {hasText: '換補貨案件管理'}).count() === 0);

  // ---- 只下載過出庫單、還沒鎖單序的也算出過 ----
  await load(file('小批C.xlsx', [row('C1', '丁1', '0913000001', '宅配'), row('C2', '丁2', '0913000002', '宅配')])); await yc(); ok('小批先出一次', await dl('#dlSg') === '丁1,丁2');
  ok('不相干的新單維持日常出貨', await mode() === 'daily');
  await load(file('小批D.xlsx', [row('C1', '丁1', '0913000001', '宅配'), row('C3', '丁3', '0913000003', '宅配'), row('C2', '戊9', '0987654321', '宅配')])); await yc();
  t = await box('#dupBox'); ok('同編號同一個人：要選才出', /C1/.test(t) && /小批C/.test(t) && !/C3/.test(t), t);
  ok('編號一樣但不同人：只提醒，不擋', !/戊9/.test(t) && /戊9/.test(await box('#fuPeople')), await box('#fuPeople'));
  ok('還沒選：檢查清單列必須處理', /必須處理/.test(await box('.ck-must')));
  let f = await dl('#dlSg'); ok('硬按下載：不會放進去，而且有說', f === '丁3,戊9' && /出過/.test(page.notes.join()), f + page.notes.join());
  await page.locator('#dupBox [data-dupdec]').first().selectOption('new'); await page.waitForTimeout(500);
  ok('選「另外買的」後照出', await dl('#dlSg') === '丁1');
  await page.reload(); await page.waitForTimeout(2500); ok('重新整理後決定還在', await page.evaluate(() => !state.result.orders.get('C1').held));

  // ---- 整份檔重複匯入 ----
  await load(B); await yc(); t = await box('#dupBox');
  ok('整份出過：直接說匯入過了，可以打開原本的專案', /補單B/.test(t) && /已經匯入/.test(t) && await page.locator('#dupBox [data-dupopen]').count() === 1, t);
  f = await dl('#dlSg'); ok('整份出過：下載不到任何單', f === '', f);
  await page.screenshot({path: path.join(TMP, 'dup.png')});
  await page.locator('#dupBox [data-dupall="skip"]').click(); await page.waitForTimeout(500); t = await box('#dupBox'); ok('可以一次全部不寄', !/— 請選 —/.test(await page.evaluate(() => [...document.querySelectorAll('#dupBox [data-dupdec]')].map(s => s.selectedOptions[0].text).join())), t);

  // ---- 舊版已建好的專案不受影響 ----
  const old = await page.evaluate(async () => { const r = await dbGet(state.projectId); delete r.dupV; r.mk.past = {}; r.mk.dup = {}; r.mk.hit = {}; await dbPut(r); await openProject(await dbGet(r.id)); await new Promise(s => setTimeout(s, 1500)); return {held: ['N1', 'N2'].some(i => state.result.orders.get(i).held), box: !!document.querySelector('#dupBox')}; });
  ok('改版前建好的專案照舊，不會突然被擋', !old.held && !old.box, JSON.stringify(old));

  // ---- 手機 ----
  await page.setViewportSize({width: 375, height: 800}); await load(B); await page.waitForTimeout(300);
  ok('手機不用左右滑', await page.evaluate(() => document.documentElement.scrollWidth) <= 375, String(await page.evaluate(() => document.documentElement.scrollWidth)));
  ok('手機看得到整個處理選單', await page.evaluate(() => [...document.querySelectorAll('#dupBox select, #mkBox select')].every(s => { const r = s.getBoundingClientRect(); return r.left >= 0 && r.right <= 375; })));
  await page.locator('#dupBox').scrollIntoViewIfNeeded(); await page.screenshot({path: path.join(TMP, 'm.png')}); console.log('圖', TMP);
  ok('沒有頁面錯誤', !T.errs.length, T.errs.join('\n'));
  await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
