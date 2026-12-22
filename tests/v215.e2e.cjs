// v2.15 門市寫在物流方式欄的補單要認得出來、補寄商品不同要提醒、新竹備註太長自動縮短。執行：cd tests && node v215.e2e.cjs（訂單是虛構的）
const {open, checker, book, XLSX, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v215-'));
const H = ['單號', '訂單日期', '收件人', '收件人電話', '收件人地址', '超商名稱', '收件人Email', '物流方式', '訂單備註', '商品編號', '商品名稱', '數量'];
const H2 = H.filter(h => h !== '超商名稱');
const r = (id, n, ph, ship, store, item, q = 1, note = '') => [id, '2026-12-10', n, ph, '台北市測試路1號', store, id + '@x.com', ship, note, 'S-' + item, item, q];
const noStore = a => a.filter((_, i) => i !== 5);
(async () => {
  const T = await open(), {ok, end} = checker(), page = await T.ob(), ev = (f, a) => page.evaluate(f, a);
  const load = async (n, sheets) => { await page.setInputFiles('#file', book(path.join(TMP, n), sheets)); await page.waitForTimeout(2200); };
  const box = s => page.locator(s).innerText().catch(() => '');
  // 原專案：乙1、乙2 門市查不到
  await load('原專案.xlsx', [['全家', [H, r('AAT001', '乙1', '0955200001', '全家', '全家,測一店,020001', '書'), r('AAT001', '乙1', '0955200001', '全家', '全家,測一店,020001', '加購'), r('AAT002', '乙2', '0955200002', '全家', '全家,測二店,020002', '書'), r('AAT003', '乙3', '0955200003', '全家', '全家,測三店,020003', '書')]]]);
  await ev(() => { state.cvsMarks = {AAT001: '門市查不到', AAT002: '門市查不到'}; autoLock('t'); group(); scheduleSave(); }); await page.waitForTimeout(2000);
  // 補單：沒有「超商名稱」欄，門市寫在物流方式
  await load('補單.xlsx', [['宅配', [H2, noStore(r('N1', '丙1', '0912000001', '宅配', '', '書'))]], ['711', [H2, noStore(r('AAT001', '乙1', '0955200001', '711 測甲門市,123456', '', '書')), noStore(r('AAT002', '乙2', '0955200002', '711 測乙門市,123457', '', '書'))]]]);
  const o = await ev(() => ['AAT001', 'AAT002', 'N1'].map(i => { const o = state.result.orders.get(i); return [o.mk ? o.mk.seq : 0, o.shipVia, (o.ext && o.ext.store) || ''].join('|'); }));
  ok('門市從物流方式拆出來', /7-11\|7-11,測甲門市,123456$/.test(o[0]), o.join(' / ')); ok('兩張都自動列為補寄', !/^0/.test(o[0]) && !/^0/.test(o[1]) && /^0\|宅配\|$/.test(o[2]), o.join(' / '));
  const t = await box('#mkBox'); ok('畫面列出補寄 2 單', /補寄 2 單/.test(t), t); ok('商品少一樣：只提醒那一單', (t.match(/商品和原本包的不一樣/g) || []).length === 1 && /加購×1/.test(t), t);
  ok('7-11 不算資料不齊', await ev(() => cvsBadMap().size) === 0);
  // 只有「7-11」或只有店名、沒有店號：不亂拆
  await load('缺店號.xlsx', [['711', [H2, noStore(r('C1', '戊1', '0913000001', '711', '', '書')), noStore(r('C2', '戊2', '0913000002', '7-11 測丙門市', '', '書'))]]]);
  ok('沒有店號的照舊算資料不齊', await ev(() => cvsBadMap().size) === 2 && await ev(() => state.result.orders.get('C2').shipVia) === '7-11 測丙門市');
  // 新竹備註
  const L = '門市測試噴霧式商品長名稱-深棕 (2029/06)', many = [1, 2, 3, 4, 5, 6].map(i => r('L1', '丁1', '0912000011', '宅配', '', L + i, 10, '2026/12/25 前送達'));
  await load('長備註.xlsx', [['單', [H, ...many, r('L2', '丁2', '0912000012', '宅配', '', '小物', 1, '管理室代收'), r('L3', '丁3', '0912000013', '宅配', '', '小物', 1, '很長的備註'.repeat(30))]]]);
  await ev(() => { $('#sender').value = '測試'; $('#sender').dispatchEvent(new Event('input', {bubbles: true})); group(); }); page.notes.length = 0;
  const [d] = await Promise.all([page.waitForEvent('download'), ev(() => document.querySelector('#dlHct').click())]); const f = path.join(TMP, 'o.xlsx'); await d.saveAs(f); await page.waitForTimeout(500);
  const W = XLSX.read(fs.readFileSync(f)), A = XLSX.utils.sheet_to_json(W.Sheets[W.SheetNames[0]], {header: 1, defval: ''}), rm = Object.fromEntries(A.slice(1).map(x => [x[1], x[4]]));
  const by = s => [...s].reduce((n, c) => n + (c.charCodeAt(0) < 128 ? 1 : 2), 0);
  ok('每張備註都不超過 92 字、126 位元組', A.length === 4 && Object.values(rm).every(s => [...s].length <= 92 && by(s) <= 126), JSON.stringify(rm));
  ok('太長的：留訂單備註、寫共幾項', /2026\/12\/25 前送達/.test(rm['丁1']) && /深棕 \(2029\/06\)1×10/.test(rm['丁1']) && /…共6項，見明細$/.test(rm['丁1']), rm['丁1']);
  ok('短的一個字都沒變', rm['丁2'] === '[散] 管理室代收 小物×1', rm['丁2']); ok('訂單備註本身太長也不會超過', /…$/.test(rm['丁3']), rm['丁3']);
  ok('有告訴同仁縮短了哪幾單', page.notes.some(n => /2 單的品項太多|已自動縮短/.test(n)), page.notes.join('\n'));
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
