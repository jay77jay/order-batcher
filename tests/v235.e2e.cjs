// v2.35 重測小問題：運費不算商品重疊、有到貨但沒得出的說明、退回清單寫目前數量。全部假資料。執行：node v235.e2e.cjs [段落代號…]
const {open, checker, book, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v235-')), xl = (f, rows) => book(path.join(TMP, f), [['訂單', rows]]);
const std = {'訂單編號': 'ord', '商品名稱': 'item', '規格': 'opt', '商品編號': 'sku', '數量': 'qty', '收件人': 'name', '收件人電話': 'ph', '收件人地址': 'addr', '備註': 'note'};
const mk = ({ren = {}, add = {}, p = 'T', n = 12} = {}) => { const cols = [...Object.entries(std).flatMap(([h, v]) => h in ren ? (ren[h] ? [ren[h]] : []) : [[h, v]]), ...Object.entries(add)];
  return [cols.map(c => c[0]), ...Array.from({length: n}, (_, i) => { const t = String(i + 1).padStart(2, '0'), r = {i, ord: p + t, item: ['外套', '帽子'][i % 2], opt: '單一', sku: 'S' + i % 2, qty: 2, name: `測試${p}${t}`, ph: `09120003${t}`, addr: `台北市大安區中山路${i + 1}號`, note: ''}; return cols.map(c => typeof c[1] === 'function' ? c[1](r) : r[c[1]]); })]; };
const only = process.argv.slice(2);
(async () => {
  const {ok, end} = checker(), errs = [];
  const sec = async (id, fn, o = {}) => { if(only.length && !only.includes(id)) return; const T = await open(), p = await T.ob(); if(o.w) await p.setViewportSize({width: o.w, height: 844}); const w = ms => p.waitForTimeout(ms), ev = (f, a) => p.evaluate(f, a); await w(400);
    let D = []; p.on('download', d => D.push(d.suggestedFilename()));
    const X = {p, w, ev, put: async (f, rows, sys = true) => { await p.setInputFiles('#file', xl(f, rows)); await p.waitForFunction(n => state.fileName === n && state.headers.length, f, {timeout: 15000}); await w(1400); await ev(s => { if(s) document.querySelector('input[name="outSys"][value="sg"]').click(); $('#mapPanel').open = true; }, sys); await w(250); },
      sender: async v => { await ev(v => { const e = $('#sender'); e.value = v; e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); }, v); await w(450); },
      dl: async sel => { D = []; await ev(s => document.querySelector(s).click(), sel); await w(1300); return D; }, dlg: () => ev(() => $('#askDlg').open ? $('#askTitle').textContent + '\n' + $('#askMsg').textContent + '\n' + $('#askNo').textContent + '|' + $('#askYes').textContent + '|' + (document.activeElement.id || '') : ''),
      ans: async y => { D = []; await ev(y => (y ? $('#askYes') : $('#askNo')).click(), y); await w(1300); return D; }, warns: () => ev(() => mapWarns().map(x => x[0] + ':' + x[1]).join('｜')), txt: s => ev(s => { const e = document.querySelector(s); return e && !e.hidden ? e.innerText : ''; }, s), map: k => ev(k => state.map[k] >= 0 ? state.headers[state.map[k]] : '', k), save: () => ev(() => saveProjectNow())};
    try{ await fn(X); }catch(e){ ok(`${id} 執行中斷`, false, String(e).slice(0, 300)); } errs.push(...T.errs.map(e => id + ' ' + e)); await T.browser.close(); };
  const other = x => ({ren: {'商品名稱': ['商品名稱', r => x + r.i % 2], '商品編號': ['商品編號', r => x + 'S' + r.i % 2]}});
  const BOX = {ren: {'數量': ['盒數', 'qty']}, add: {'客戶需求': r => r.i === 2 ? '勿放發票' : ''}};

  const R0 = {ren: {'商品名稱': ['商品名稱', () => '外套'], '商品編號': ['商品編號', () => 'S1'], '數量': ['數量', () => 1]}, add: {'盒數': () => 2, '新備註': () => '勿折'}};
  const arr = (ev, q) => ev(q => mrCommit('測試', [['S1', mrCum('S1'), q, 1]]), q), used = ev => ev(() => ({u: mrUsed().get('S1') || 0, go: state.result.orders.size - state.result.held.length, left: mrRows()[0].left}));
  const R1 = async (X, q2 = 9) => { await X.put('A家.xlsx', mk(R0)); await X.sender('A公司'); await X.ev(() => { const c = $('#multiRound'); c.checked = true; c.dispatchEvent(new Event('change', {bubbles: true})); }); await X.w(500); await arr(X.ev, 6); await X.dl('#dlHct'); await X.dl('#dlSg'); if(q2){ await arr(X.ev, q2); await X.ev(() => mrNext()); await X.w(400); } };
  const pick = (X, k, v) => X.p.selectOption('#map-' + k, {label: v}).then(() => X.w(500));

  // 三種商品輪流；最後一種是運費
  const three = (x, fee) => ({n: 12, p: x[0], ren: {'商品名稱': ['商品名稱', r => [x + '一', x + '二', fee][r.i % 3]], '商品編號': ['商品編號', r => ['A', 'B', 'F'][r.i % 3] + (r.i % 3 === 2 ? '' : x)]}});
  for(const [id, f1, f2, fee] of [['a1', '揀貨表1.xlsx', '揀貨表2.xlsx', '運費'], ['a2', '撿貨單1.xlsx', '撿貨單2.xlsx', '購物袋'], ['a3', '甲檔1.xlsx', '甲檔2.xlsx', '低溫運費（宅配）'], ['a7', '甲檔1.xlsx', '甲檔2.xlsx', '運費 100元'], ['a4', '甲檔1.xlsx', '甲檔2.xlsx', '【贈品】貼紙']])
    await sec(id, async ({put, sender, txt, save, dl}) => { await put(f1, mk(three('貓', fee))); await sender('A公司'); await save(); await put(f2, mk({...three('狗', fee), p: 'Z'})); ok(id + ' 只有「' + fee + '」一樣：要問', !!await txt('#vendorAsk')); ok(id + ' 沒回答不能下載', !(await dl('#dlHct')).length); });
  await sec('a5', async ({put, sender, txt, save}) => { await put('揀貨表1.xlsx', mk(three('貓', '運費'))); await sender('A公司'); await save(); await put('揀貨表2.xlsx', mk({...three('貓', '運費'), p: 'Z'})); ok('a5 商品真的一樣：不問', !await txt('#vendorAsk')); });
  await sec('a6', async ({put, sender, txt, save}) => { const O = x => ({ren: {'商品名稱': ['商品名稱', r => ['外套（免運費）', x][r.i % 2]], '商品編號': ['商品編號', r => 'K' + r.i % 2]}}); await put('甲檔1.xlsx', mk(O('帽'))); await sender('A公司'); await save(); await put('乙檔2.xlsx', mk({...O('鞋'), p: 'Z'})); ok('a6 商品名稱裡提到免運費：還是算商品', !await txt('#vendorAsk')); });

  await sec('b1', async X => { const {ev, w, p, txt, dl} = X; await R1(X, 12); await pick(X, 'qty', '盒數'); await w(400);
    const s = await txt('#hctNoArr'); ok('b1 按鈕寫保留給第 1 輪補寄', /保留給第 1 輪補寄/.test(s) && !/還沒有到貨/.test(s), s); ok('b1 上方說明也一樣', /保留給第 1 輪補寄/.test(await txt('#mrNoArrBox')), await txt('#mrNoArrBox')); ok('b1 出庫單說明也一樣', /保留給第 1 輪補寄/.test(await txt('#dlSgNote')), await txt('#dlSgNote'));
    ok('b1 有去補印的按鈕', /補印/.test(await txt('#mrNoArrPh')), await txt('#mrNoArrPh')); ok('b1 按下載：不產出、說明原因', !(await dl('#dlHct')).length && /保留給第 1 輪補寄/.test(await txt('#noticeBox')), await txt('#noticeBox'));
    await ev(() => $('#mrNoArrPh').click()); await w(300); ok('b1 按了到電話檢查', await ev(() => activeTab) === 'phone'); ok('b1 可以補印 6 單', (await dl('#phHct')).length === 1); ok('b1 補印完按鈕收起', !await txt('#mrNoArrPh')); });
  await sec('b2', async X => { const {txt, ev, w} = X; await X.put('A家1201.xlsx', mk()); await X.sender('A公司'); await ev(() => { const c = $('#multiRound'); c.checked = true; c.dispatchEvent(new Event('change', {bubbles: true})); }); await w(500); ok('b2 真的沒到貨：照舊寫還沒有到貨', /還沒有到貨/.test(await txt('#hctNoArr')), await txt('#hctNoArr')); });
  await sec('b3', async X => { const {txt, ev, w} = X; await R1(X, 7); await arr(ev, 6); await w(300); const s = await txt('#hctNoArr'); ok('b3 到的貨第 1 輪用完、沒有補寄：寫已經配完，不寫還沒有到貨', /配完/.test(s) && !/還沒有到貨|補寄/.test(s), s); ok('b3 沒有要補印：沒有補印按鈕', !await txt('#mrNoArrPh')); });

  const pull = (ev, w) => ev(() => { const id = Object.keys(lockAll())[0]; mrExtra = new Set([id]); activeTab = 'arr'; group(); document.querySelector('.mrpull').open = true; }).then(() => w(200)).then(() => ev(() => document.querySelector('[data-mrpick]').closest('tr').innerText));
  await sec('c1', async X => { const {ev, w, dl, p, save} = X; await R1(X, 12); ok('c1 沒改過：照舊寫 ×1', /×1/.test(await pull(ev, w)) && !/補寄/.test(await pull(ev, w))); await pick(X, 'qty', '盒數'); let s = await pull(ev, w); ok('c1 改成 2 件：寫 ×2（原 1 件＋補寄 1 件）', /×2（原 1 件＋補寄 1 件）/.test(s), s);
    await ev(() => { activeTab = 'phone'; group(); }); await dl('#phHct'); s = await pull(ev, w); ok('c1 補印後一樣', /×2（原 1 件＋補寄 1 件）/.test(s), s); await save(); await p.reload(); await p.waitForFunction(() => state.result && state.projectId && !state.restoring, null, {timeout: 20000}); await w(500); s = await pull(ev, w); ok('c1 重新整理後一樣', /×2（原 1 件＋補寄 1 件）/.test(s), s); });

  ok('沒有程式錯誤', !errs.length, errs.join('\n')); end();
})().catch(e => { console.error(e); process.exit(1); });
