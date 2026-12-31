// v2.49 開批次的預設條件：同組合 10 單以上，而且每單 SKU 4 種以下（含）；可以改；舊專案單序不變。全部假資料。
const {open, checker, book, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v249-'));
const HEAD = ['訂單編號', '收件人', '收件人電話', '收件人地址', '商品編號', '商品名稱', '數量'];
let n = 0; const rows = [];
// 各組：[幾單, 幾種, 商品字首]
const add = (cnt, kinds, pre) => { for(let i = 0; i < cnt; i++){ n++; for(let k = 0; k < kinds; k++) rows.push(['TK' + (5000000 + n), '測試' + n, '09' + (11000000 + n), `台北市信義區測試路${n}號`, pre + k, '商品' + pre + k, 1]); } };
add(10, 4, 'A'); add(9, 2, 'B'); add(20, 1, 'C'); add(12, 5, 'D'); add(6, 6, 'E');   // A、C 兩個條件都符合
(async () => {
  const T = await open(), {ok, end} = checker(), p = await T.ob(); p.setDefaultTimeout(12000); const w = t => p.waitForTimeout(t);
  const st = () => p.evaluate(() => ({t: $('#threshold').value, k: $('#maxKinds').value, b: state.result.groupList.flatMap(g => g.subList.map(s => s.orders.length)).sort((a, b) => a - b).join(), loose: state.result.loose.length, note: $('#kindsNote').hidden ? '' : $('#kindsNote').textContent, sum: $('#fsum-thr').textContent, on: ($('#thrTable tr.on') || {}).textContent}));
  const seqs = () => p.evaluate(() => [...state.result.orders.values()].map(o => o.id + o.seq + o.batch).join());
  const set = async (k, v) => { await p.evaluate(([k, v]) => { $(k).value = v; $(k).dispatchEvent(new Event('input', {bubbles: true})); }, [k, v]); await w(500); };
  const imp = async name => { const was = await p.evaluate(() => state.projectId || ''); await p.setInputFiles('#file', book(path.join(TMP, name), [['單', [HEAD, ...rows]]])); await p.waitForFunction(x => state.result && state.projectId && state.projectId !== x, was); await w(2000); };
  // 這台電腦以前存的是 5
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem(LS_KEY) || '{}'); delete s.maxKinds; s.threshold = '5'; localStorage.setItem(LS_KEY, JSON.stringify(s)); }); await p.reload(); await w(1000);
  await imp('甲.xlsx'); let s = await st();
  ok('以前存過 5 的電腦，新專案也是 10 單、4 種', s.t === '10' && s.k === '4', JSON.stringify(s));
  ok('只有兩個條件都符合的開批次', s.b === '10,20' && s.loose === 27, JSON.stringify(s));
  ok('寫出單數夠但種數太多的有幾單', /1 種組合/.test(s.note) && /12 單/.test(s.note), s.note);
  ok('摘要、試算表都照兩個條件', /門檻 10 單・4 種以下/.test(s.sum) && /^10230（/.test(s.on), s.sum + s.on);
  await p.evaluate(() => { $('#threshold').closest('details').open = true; }); if(process.argv[2]) await p.locator('details[data-fold="thr"]').screenshot({path: path.join(process.argv[2], 'thr.png')});
  await set('#maxKinds', 5); s = await st(); ok('種數改 5：5 種的也開批次', s.b === '10,12,20', JSON.stringify(s)); await set('#maxKinds', ''); s = await st(); ok('種數清空＝不限制', s.b === '10,12,20' && !s.note, JSON.stringify(s));
  await set('#threshold', 5); s = await st(); ok('單數也可以改', s.b === '6,9,10,12,20', JSON.stringify(s)); const old = await seqs();
  await w(1500); const id1 = await p.evaluate(() => state.projectId);
  await imp('乙.xlsx'); s = await st(); ok('下一個新專案回到 10 單、4 種', s.t === '10' && s.k === '4' && s.b === '10,20', JSON.stringify(s));
  await p.evaluate(async id => { await saveProjectNow(); await openProject(await dbGet(id)); }, id1); await w(800); s = await st(); ok('重開第一個專案：保留自己改的 5 單、不限', s.t === '5' && s.k === '' && await seqs() === old, JSON.stringify(s));
  // 舊版建立的專案：紀錄裡沒有 maxKinds
  await p.evaluate(async id => { const r = await dbGet(id); delete r.settings.maxKinds; $('#maxKinds').value = 4; await openProject(r); }, id1); await w(800);
  s = await st(); ok('舊版建立的專案：種數不限、批次與單序照舊', s.k === '' && await seqs() === old, JSON.stringify(s));
  // 鎖定後改條件，單序不動
  await p.evaluate(() => { createLock('測試'); group(); }); await set('#maxKinds', 4); ok('鎖定後改種數，單序不變，並提示設定不同', await seqs() === old && await p.evaluate(() => lockDiff().includes('SKU 種數 不限→4')));
  ok('沒有頁面錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error('✗ 中斷', e.message); process.exit(1); });
