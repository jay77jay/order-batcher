// v2.45 分輪：每輪各問一次；電話待更正的不算在「齊了沒」，更正拿到單號後自動傳。全部假資料
const {open, checker, book, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v244mr-'));
const H = ['訂單編號', '收件人', '收件人電話', '收件人地址', '商品編號', '商品名稱', '數量'];
const id = i => `MR${String(i).padStart(4, '0')}`, rows = Array.from({length: 10}, (_, i) => [id(i + 1), `測試${i + 1}`, i === 1 ? '091234' : `09120000${String(i + 1).padStart(2, '0')}`, `台北市測試路${i + 1}號`, 'SKU-M', '（1）外套-M', 1]);
(async () => {
  const T = await open(), {ok, end} = checker(), p = await T.ob(), ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms), a = await T.as();
  await p.setInputFiles('#file', book(path.join(TMP, '分輪.xlsx'), [['訂單', [H, ...rows]]])); await wait(1500);
  await ev(() => { setMode('project', true); document.querySelector('input[name="outSys"][value="sg"]').click(); $('#sender').value = 'x'; const c = $('#multiRound'); c.checked = true; c.dispatchEvent(new Event('change', {bubbles: true})); }); await p.waitForFunction(() => !!state.rounds, null, {timeout: 20000}); await wait(300);
  await ev(() => { state.rounds.arr = {'SKU-M': {q: 6}}; group(); $('#lockNow').click(); }); await wait(500);
  const L1 = await ev(() => Object.keys(lockAll())); ok('第 1 輪 6 單', L1.length === 6, L1.join());
  const up = async (f, ids, base) => { await ev(() => { activeTab = 'wb'; group(); }); await p.setInputFiles('#wbFile', book(path.join(TMP, f), [['對照', [['訂單編號', '託運單號'], ...ids.map((x, i) => [x, String(base + i)])]]])); await wait(900); await p.waitForFunction(() => !wbState.busy); };
  const asked = () => p.waitForFunction(() => $('#askDlg').open, null, {timeout: 8000}).catch(() => {});
  const badIn = L1.includes(id(2)); await up('r1.xlsx', L1.filter(x => x !== id(2)), 3887450001);
  await asked(); ok('電話待更正的那張不擋，問第 1 輪', badIn && await ev(() => $('#askDlg').open && /第 1 輪/.test($('#askMsg').textContent)), await ev(() => $('#askMsg').textContent + ' ' + asoScope(1).length)); await p.click('#askNo'); await wait(1200);
  const n = () => a.evaluate(() => Object.values(ORDERS[(DB.projects.find(x => (x.obIds || []).length) || {}).id] || {}).map(o => o.orderNo + ':' + o.tracking)); ok('傳 5 張', (await n()).length === 5, String(await n()));
  await up('r1b.xlsx', [id(2)], 3887450090); await wait(900); ok('後來拿到單號的那張自動傳', (await n()).includes(id(2) + ':3887450090'), String(await n()));
  // 第 2 輪
  await ev(() => { state.rounds.arr['SKU-M'].q = 10; group(); }); await wait(500); await p.click('#mrNext'); await wait(800); if(await ev(() => $('#askDlg').open)) await p.click('#askYes'); await wait(500);
  await ev(() => { group(); if(!state.seqLock) $('#lockNow').click(); }); await wait(500);
  const L2 = await ev(() => Object.keys(lockAll()).filter(i => ordRound(state.rounds.list, i) === 2)); ok('第 2 輪 4 單', L2.length === 4, L2.join());
  ok('第 2 輪還沒單號：不會自動傳', (await n()).length === 6); await up('r2.xlsx', L2, 3887460001);
  await asked(); ok('第 2 輪另外問', await ev(() => $('#askDlg').open && /第 2 輪/.test($('#askMsg').textContent)), await ev(() => $('#askMsg').textContent)); await p.click('#askYes'); await wait(700);
  ok('這輪不用：沒傳', (await n()).length === 6 && await ev(() => state.asoAsk[1] === 'y' && state.asoAsk[2] === 'n')); ok('不建案件、沒有錯誤', await a.evaluate(() => DB.cases.length) === 0 && !T.errs.length, T.errs.join());
  await T.browser.close(); end();
})().catch(e => { console.log('Error', e.stack.slice(0, 900)); process.exit(1); });
