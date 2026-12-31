// v2.50 分箱對齊：批次只排整箱、尾數併散單、散單一面一箱、發布帶裝箱設定；舊專案單序不變。全部假資料。
const {open, checker, book, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v250-'));
const HEAD = ['訂單編號', '收件人', '收件人電話', '收件人地址', '商品編號', '商品名稱', '數量'];
let n = 0; const rows = [];
const add = (cnt, kinds, pre) => { for(let i = 0; i < cnt; i++){ n++; for(let k = 0; k < kinds; k++) rows.push(['TK' + (5000000 + n), '測試' + n, '09' + (11000000 + n), '', pre + k, '商品' + pre + k, 1]); } };
add(26, 1, 'A'); add(27, 2, 'B'); add(77, 1, 'C'); add(24, 1, 'D'); add(30, 5, 'E'); for(let i = 0; i < 9; i++) add(1, 1, 'Z' + i);   // C 開 75、A 與 B 各開 25；D 不滿一箱、E 種數太多
(async () => {
  const T = await open(), {ok, end} = checker(), p = await T.ob(); p.setDefaultTimeout(12000); const w = t => p.waitForTimeout(t), ev = (f, a) => p.evaluate(f, a);
  const imp = async name => { const was = await ev(() => state.projectId || ''); await p.setInputFiles('#file', book(path.join(TMP, name), [['單', [HEAD, ...rows]]])); await p.waitForFunction(x => state.result && state.projectId && state.projectId !== x, was); await w(1800); };
  const box = async (on, N = 25) => { await ev(([on, N]) => { $('#boxSize').value = N; const c = $('#boxOn'); c.checked = on; c.dispatchEvent(new Event('change', {bubbles: true})); group(); }, [on, N]); await w(200); };
  const st = () => ev(() => { const R = state.result, os = [...R.orders.values()].filter(o => !o.held); return {b: R.groupList.flatMap(g => g.subList.map(s => s.orders.length + '@' + s.seqFrom)).join(), loose: R.loose.length, n: os.length, uniq: new Set(os.map(o => o.seq)).size, max: Math.max(...os.map(o => o.seq)), boxes: R.boxes.length, mix: R.boxes.filter(b => new Set(b.orders.map(o => o.batch || '')).size > 1).length, base: R.boxBase, on: ($('#thrTable tr.on') || {}).textContent, txt: document.body.innerText}; });
  await imp('甲.xlsx'); await box(false); let s = await st(); ok('沒開分箱：照舊（77、27、26、24 都開批次）', s.b.split(',').map(x => x.split('@')[0]).sort().join() === '24,26,27,77', s.b); const off = s.b;
  await box(true); s = await st();
  ok('批次只有整箱：75、25、25，D 不滿一箱不開', s.b.split(',').map(x => x.split('@')[0]).join() === '75,25,25', s.b); ok('一單不少、單序連號不跳', s.n === 193 && s.uniq === 193 && s.max === 193 && s.loose === 68, JSON.stringify([s.n, s.uniq, s.max, s.loose]));
  ok('每批從箱子的第 1 單開始，沒有混箱', s.b.split(',').every(x => (+x.split('@')[1] - 1) % 25 === 0) && s.mix === 0 && s.boxes === 8); ok('門檻表算整箱', /^103125（/.test(s.on), s.on); 
  ok('寫出尾數併入散單', await ev(() => /湊不滿一箱的 29 單已排到散單/.test(document.body.textContent)));
  let rs = await ev(() => seedRounds()); const chk = (rs, N, b = 1) => rs.every(r => { const f = [0, 1].map(k => r.orders.filter(o => (o.slot > 25) == k)); return f.every((x, k) => new Set(x.map(o => Math.floor((o.seq - b) / N))).size <= 1 && x.every(o => o.slot === k * 25 + (o.seq - b) % N + 1)); });
  ok('散單 2 波，一面一箱', rs.length === 2 && chk(rs, 25) && rs[0].seqFrom === 126 && rs.flatMap(r => r.orders).length === 68, rs.map(r => r.orders.length).join());
  await box(true, 20); s = await st(); rs = await ev(() => seedRounds()); ok('每箱 20 單：批次 60、20、20、20，一面放 20 籃', s.b.split(',').map(x => x.split('@')[0]).join() === '60,20,20,20' && chk(rs, 20) && s.mix === 0 && rs.flatMap(r => r.orders).length === 73, s.b + ' ' + rs.map(r => r.orders.length));
  await box(true, 25); await ev(() => { $('#seqStart').value = 101; group(); }); s = await st(); rs = await ev(() => seedRounds()); ok('起始單序 101 也對齊', s.base === 101 && s.mix === 0 && chk(rs, 25, 101)); await ev(() => { $('#seqStart').value = 1; group(); });
  // 發布
  await ev(() => { window.__w = []; fbInit = () => {}; const ref = id => ({id: id || 'T1', collection: () => ({doc: i => ref(i)})}); fb = {auth: {currentUser: {email: 'a@test', displayName: '甲'}}, db: {batch: () => ({set: (r, d) => __w.push([r.id, JSON.parse(JSON.stringify(d))]), commit: async () => {}}), collection: () => ({doc: ref, add: async () => {}})}}; });
  await ev(() => { $('#sdName').value = '測試'; const o = document.createElement('option'); o.value = '汐止倉'; $('#sdWh').append(o); $('#sdWh').value = '汐止倉'; cxGate = async () => true; wbNeed = () => []; $('#sdGo').disabled = false; $('#sdGo').click(); }).catch(e => console.log('發布模擬', e.message)); await w(1200);
  const t = await ev(() => (__w.find(x => x[0] === 'T1') || [])[1]); ok('發布帶每箱 25、起始 1', !!t && !!t.boxing && t.boxing.size === 25 && t.boxing.base === 1 && t.boxing.byName === '甲' && t.batches === 3 && t.orders === 68, JSON.stringify(t && t.boxing) + await ev(() => $('#sdMsg').textContent) + p.notes.slice(-2));
  // 鎖定後取消一單：後面的籃號不跟著跑
  await ev(() => { if(!state.seqLock) createLock('測試'); group(); }); const lk = await st(); ok('鎖定後批次、單序不變', lk.b === '75@1,25@76,25@101' && lk.n === 193, lk.b);
  // 舊專案
  await w(1500); const id = await ev(async () => { await saveProjectNow(); return state.projectId; }); ok('重開後仍對齊', await ev(async id => { await openProject(await dbGet(id)); return state.boxV === 1 && state.result.groupList.length === 3; }, id));
  await ev(async id => { const r = await dbGet(id); delete r.boxV; r.seqLock = null; r.published = []; await openProject(r); }, id); await w(500); s = await st(); ok('以前建立的專案：開著分箱也照原本分批，單序不變', s.b === off && await ev(() => boxOn() && !state.boxV), s.b);
  ok('沒有頁面錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error('✗ 中斷', e.message); process.exit(1); });
