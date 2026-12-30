// v2.47 託運單誰給：整份問一次（宅配、7-11、全家都問）；廠商給的不標、不擋、不建換補貨。全部假資料。執行：node v247.e2e.cjs [截圖資料夾]
const {open, checker, book, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v247-')), SHOT = process.argv[2];
const HEAD = ['訂單編號', '收件人', '收件人電話', '收件人地址', '物流方式', '取件門市', '商品編號', '商品名稱', '數量'], id = i => 'VB' + (BASE + i); let BASE = 3000000;
// 0 宅配正常、1 宅配電話錯、2 全家電話錯、3～5 7-11 沒有門市／電話錯、6 7-11 正常
const L = [['新竹', '0911100000', '台北市信義區測試路0號', ''], ['新竹', '0912', '台北市信義區測試路1號', ''], ['全家', '02', '', '全家測試店,012345'], ['7-11', '0911100003', '', ''], ['7-11', '0911100004', '', ''], ['7-11', '09', '', '測試門市,123456'], ['7-11', '0911100006', '', '測試門市,123456']];
const rows = (n = 7) => L.slice(0, n).map((x, i) => [id(i), '測試' + i, x[1], x[2], x[0], x[3], 'S' + i, '商品' + i, 1]);
(async () => {
  const T = await open(), {ok, end} = checker(), p = await T.ob(); p.setDefaultTimeout(12000); const w = t => p.waitForTimeout(t);
  const load = async (n, f = '#file') => { await p.setInputFiles(f, book(path.join(TMP, `單${Date.now()}.xlsx`), [['單', [HEAD, ...rows(n)]]])); await p.waitForFunction(() => state.result && state.projectId); await w(1500); };
  const probs = () => p.evaluate(() => [...seedRounds().flatMap(r => r.orders), ...seedBatches().flatMap(b => JSON.parse(b.list))].filter(o => o.prob).map(o => Number(o.id.slice(-1))).sort().join());
  const inbox = () => p.evaluate(async () => { try{ return (await asInboxProblems('ob|')).length; }catch(e){ return -1; } }), shot = async n => SHOT && p.screenshot({path: path.join(SHOT, n + '.png')});
  const pick = async v => { await p.evaluate(() => { wbAsk(); }); await p.waitForSelector('#spDlg[open]'); await p.check(`[name=spBy][value=${v}]`); };
  await load();
  ok('都沒選：超商也標（跟以前一樣）', await probs() === '1,2,3,4,5', await probs());
  ok('宅配＋全家＋7-11 共 5 單要問', await p.evaluate(() => wbNeed().length) === 5);
  ok('出貨前檢查 🔴 有「託運單誰給」', /5 單收件資料不齊。這份的託運單誰給？/.test(await p.locator('.ck-must').innerText())); await shot('must');
  // 沒選之前鎖定單序：不自動建換補貨
  await p.evaluate(() => { createLock('測試'); scheduleSave(); group(); }); await w(900); ok('沒選之前不建換補貨案件', await inbox() === 0, String(await inbox()));
  await p.locator('[data-go="wbby"]').first().click(); await p.waitForSelector('#spDlg[open]'); ok('打開時沒有預選、不能按確定', await p.locator('#spGo').isDisabled() && !await p.locator('[name=spBy]:checked').count()); await shot('ask');
  await p.click('#spNo'); ok('先不選：什麼都沒變', await p.evaluate(() => !state.wbBy && wbNeed().length === 5));
  const seq0 = await p.evaluate(() => JSON.stringify([...state.parsed.orders.values()].map(o => [o.id, o.seq])));
  await pick('vendor'); await p.click('#spGo'); await w(900);
  ok('廠商全部給了：播種一單都不標', await probs() === '', await probs()); ok('單序不變', seq0 === await p.evaluate(() => JSON.stringify([...state.parsed.orders.values()].map(o => [o.id, o.seq]))));
  ok('不印貼紙、不建換補貨、不用再問', await p.evaluate(() => probMap().size === 0 && probList().length === 0 && wbNeed().length === 0) && await inbox() === 0);
  ok('出庫單全部照放', await p.evaluate(() => sgOrders().length) === 7, String(await p.evaluate(() => sgOrders().length)));
  ok('沒有要上傳的單，也不叫人填超商設定', await p.evaluate(() => noHomeUpload() && $('#dlSev').disabled && $('#dlFam').disabled && !/上傳設定沒填好|電話需要人工確認|資料不齊/.test($('#checklist') ? $('#checklist').innerText : '')), await p.evaluate(() => $('#checklist').innerText));
  ok('上方寫目前選了什麼、可以改', /廠商全部給了/.test(await p.locator('#wbByBox').innerText()) && await p.locator('#wbByBox [data-go="wbby"]').count() === 1); await shot('vendor');
  await p.evaluate(() => { cvsMarkSet('VB3000006', '門市查不到'); }); ok('手動標記資料不齊的照樣標', await probs() === '6', await probs()); await p.evaluate(() => { delete state.cvsMarks.VB3000006; });
  await w(900); await p.reload(); await w(2200); ok('重新整理後還記得', await p.evaluate(() => state.wbBy) === 'vendor' && await probs() === '');
  // 有的給、有的沒給
  await pick('mix'); ok('有的給：沒勾任何一張不能確定', await p.locator('#spGo').isDisabled() && await p.locator('[data-spv]').count() === 5);
  const tick = async i => p.locator('#spList label', {hasText: id(i)}).locator('input').check(); await tick(1); await tick(3); await shot('mix'); await p.click('#spGo'); await w(900);
  ok('只標沒勾的', await probs() === '2,4,5', await probs()); ok('換補貨只建沒勾的 3 單', await inbox() === 3, String(await inbox()));
  // 之後改成廠商全部給：提醒去結案
  p.notes.length = 0; await pick('vendor'); await p.click('#spGo'); await w(600); ok('改選後提醒 3 單換補貨要結案', /3 單之前已經自動建到「換補貨案件管理」/.test(p.notes.join()), p.notes.join('|'));
  await pick('us'); await p.click('#spGo'); await w(600); ok('改回我們自己開：全部照標', await probs() === '1,2,3,4,5');
  p.notes.length = 0; await p.evaluate(() => { state.hctGot = {VB3000000: ['x']}; state.published = [{at: 1, name: 'x', n: 1, from: 1, to: 7}]; }); await pick('vendor'); await p.click('#spGo'); await w(500);
  ok('已下載上傳檔、已發布：都會提醒', /記得去取消/.test(p.notes.join()) && /全部解除/.test(p.notes.join()), p.notes.join('|'));
  // 發布時一定要選（攔在寫入雲端之前）
  await p.evaluate(() => { state.wbBy = ''; state.published = []; state.hctGot = {}; group(); fbInit(); Object.defineProperty(fb.auth, 'currentUser', {value: {email: 'a@test'}, configurable: true}); $('#sdName').value = '測試'; $('#sdWh').innerHTML = '<option value="x" selected>x</option>'; window.__fix = 0; const f = applySeedFixes; applySeedFixes = () => { window.__fix++; throw new Error('stop'); }; });
  await p.evaluate(() => { $('#sdGo').disabled = false; $('#sdGo').click(); }); await w(500); await p.waitForSelector('#spDlg[open]'); ok('按發布先跳出來問', true); await p.click('#spNo'); await w(300); ok('沒選就不發布', await p.evaluate(() => __fix) === 0);
  // 新專案不沿用
  await p.reload(); await w(2000); BASE = 5000000; const old = await p.evaluate(() => state.projectId); await load(2); await p.waitForFunction(o => state.projectId !== o, old); await w(500); ok('新專案不沿用上一份的選擇', await p.evaluate(() => state.wbBy) === '' && await p.evaluate(() => wbNeed().length) === 1);
  await pick('mix'); await tick(1); await p.click('#spGo'); await w(500); await load(4, '#replaceFile'); ok('有的給：換檔多出沒看過的單，再問', await p.evaluate(() => wbNeed().map(o => o.id.slice(-1)).sort().join()) === '2,3', await p.evaluate(() => wbNeed().map(o => o.id).join()));
  const errs = T.errs.filter(e => !/stop|測試到此為止/.test(e)); ok('頁面沒有錯誤', !errs.length, errs.join('|')); await T.browser.close(); end();
})().catch(e => { console.log('✗ 中斷', e); process.exit(1); });
