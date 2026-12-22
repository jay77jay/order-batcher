// v2.21 貨到付款只寫在訂單備註：先攔下來問，選了才出貨。執行：cd tests && node v221cod.e2e.cjs（資料是虛構的）
const {open, checker, book, XLSX, path, fs} = require('./lib.cjs');
const TMP = process.env.SHOT || fs.mkdtempSync(path.join(require('os').tmpdir(), 'v221c-'));
const H = ['訂單編號', '收件人', '收件人電話', '收件人地址', '物流方式', '付款方式', '訂單金額', '訂單備註', '商品編號', '商品名稱', '數量'];
const r = (i, note = '', pay = '', total = '', ship = '宅配') => ['COD2026000' + i, '測試' + i, '091200010' + i, `台北市中正區測試路${i}號`, ship, pay, total, note, 'S1', '書', 1];
(async () => {
  const T = await open(), {ok, end} = checker(), p = await T.ob(), w = ms => p.waitForTimeout(ms), ev = (f, a) => p.evaluate(f, a);
  const id = i => 'COD2026000' + i, st = () => ev(() => Object.fromEntries([...state.parsed.orders.values()].map(o => [o.id.slice(-1), {held: !!o.held, amt: codAmt(o), cod: !!o.cod, ask: !!o.codAsk, seq: o.seq}])));
  await p.setInputFiles('#file', book(path.join(TMP, '付款.xlsx'), [['單', [H, r(1, '', '貨到付款', 900), r(2, '貨到付款'), r(3, '上門收款 1,280 元'), r(4, '貨到付款', '', 650), r(5, '已付款，不用代收款'), r(6, '請管理室代收'), r(7), r(8, '代收500元', '', '', '7-11')]]])); await w(2300);
  let s = await st(); ok('只寫在備註的 4 單攔下來、不會出貨', [2, 3, 4, 8].every(i => s[i].ask && s[i].held), JSON.stringify(s)); ok('欄位有寫的、不用代收的、管理室代收、一般單照常', [1, 5, 6, 7].every(i => !s[i].ask && !s[i].held) && s[1].amt === 900);
  ok('匯入後跳提醒、紅框在結果最上面、檢查清單列為必須處理', p.notes.some(n => /4 單的備註像貨到付款/.test(n)) && await ev(() => /有 4 單備註像貨到付款/.test($('#codBox').innerText)) && /4 單備註像貨到付款/.test(await p.innerText('#result')));
  await p.locator('#codBox').scrollIntoViewIfNeeded(); await p.screenshot({path: path.join(TMP, 'cod.png')});
  const amt = i => p.locator(`[data-codamt="${id(i)}"]`);
  ok('金額先帶入：備註 1280、訂單金額 650、沒寫的空白', await amt(3).inputValue() === '1280' && await amt(4).inputValue() === '650' && await amt(2).inputValue() === '');
  p.notes.length = 0; await p.click(`[data-codyes="${id(2)}"]`); await w(300); ok('沒填金額不能選「是」', p.notes.some(n => /請先填代收金額/.test(n)) && (await st())[2].ask);
  await amt(2).fill('abc'); await p.click(`[data-codyes="${id(2)}"]`); await w(200); ok('金額打錯字也擋', (await st())[2].ask);
  await amt(2).fill('500'); await p.click(`[data-codyes="${id(3)}"]`); await w(400); ok('選別張時，打到一半的金額還在', await amt(2).inputValue() === '500');
  await amt(2).press('Enter'); await w(400); await p.click(`[data-codno="${id(4)}"]`); await w(400);
  s = await st(); ok('選「是」：出貨並帶金額；選「不是」：一般出貨', !s[2].held && s[2].amt === 500 && !s[3].held && s[3].amt === 1280 && !s[4].held && !s[4].cod && s[8].held, JSON.stringify(s));
  await p.click(`[data-codyes="${id(8)}"]`); await w(400); ok('超商單提醒上傳檔不會帶代收金額', /不會帶代收金額/.test(await p.innerText('#codBox')));
  await p.click(`[data-codre="${id(4)}"]`); await w(300); ok('可以改選', (await st())[4].ask); await p.click(`[data-codno="${id(4)}"]`); await w(900);
  await p.reload(); await w(2000); s = await st(); ok('重新整理後選過的都在', s[2].amt === 500 && s[3].amt === 1280 && !s[4].ask && !s[4].cod && s[8].amt === 500, JSON.stringify(s));
  await ev(() => { document.querySelector('input[name="outSys"][value="sg"]').click(); $('#sender').value = '測'; group(); }); const [d] = await Promise.all([p.waitForEvent('download'), ev(() => $('#dlHct').click())]); const f = path.join(TMP, 'up' + path.extname(d.suggestedFilename())); await d.saveAs(f);
  let all = []; const add = b => { const wb = XLSX.read(b, {type: 'buffer'}); all.push(...XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {header: 1, raw: false, defval: ''})); };
  if(/zip$/.test(f)){ const z = await require('jszip').loadAsync(fs.readFileSync(f)); for(const e of Object.values(z.files)) add(await e.async('nodebuffer')); } else add(fs.readFileSync(f));
  const got = i => (all.find(x => x.includes(id(i))) || []).slice(-1)[0]; ok('新竹上傳檔代收貨款：900、500、1280，其他空白', got(1) === '900' && got(2) === '500' && got(3) === '1280' && [4, 5, 6, 7].every(i => got(i) === ''), JSON.stringify(all));
  await w(800); ok('鎖定後不能改、也沒有「改」按鈕', await p.locator('[data-codre]').count() === 0);
  // 備註判斷
  const N = {ask: ['貨到付款', '上門收款', '到府收款', '代收貨款 300', '取貨付款', '運費到付', 'COD', '不在家，貨到付款請先電話', '收現金上門收現金'], no: ['請管理室代收', '不用貨到付款', '非貨到付款', '已收到付款', '放到付近超商', '取貨不付款', '代收包裹請按電鈴', 'CODE123', '無須代收款', '']};
  const j = await ev(N => Object.fromEntries(Object.entries(N).map(([k, v]) => [k, v.filter(n => !!codSig({note: n}) !== (k === 'ask'))])), N); ok('備註判斷：該問的問、不該問的不問', !j.ask.length && !j.no.length, JSON.stringify(j));
  const A = await ev(() => ['貨到付款 12/25前送達', '貨到付款 0912345678', '貨到付款500', '代收$1,200元', '貨到付款 3樓', '貨到付款 500元，運費60元', '貨到付款2件'].map(n => codSig({note: n}).amt)); ok('金額判斷：日期、電話、樓層、件數不當成金額，兩個金額不猜', A.join() === ',,500,1200,,,', A.join());
  // 分輪出貨：攔下的不出，選好才出
  const q = await T.ob(), e2 = (f, a) => q.evaluate(f, a); await q.setInputFiles('#file', book(path.join(TMP, '分輪.xlsx'), [['單', [H, ...[1, 2, 3].map(i => { const x = r(i, i === 1 ? '貨到付款 700' : ''); x[0] = 'MR2026000' + i; x[1] = '輪' + i; x[2] = '092200010' + i; x[3] += '之輪'; return x; })]]])); await q.waitForTimeout(2300);
  await e2(() => { setMode('project', true); $('#sender').value = '測'; group(); const c = $('#multiRound'); c.checked = true; c.dispatchEvent(new Event('change', {bubbles: true})); state.rounds.arr['S1'] = {q: 10}; group(); }); await q.waitForTimeout(400);
  ok('分輪：攔下的單不出', await e2(() => [...state.result.orders.values()].filter(o => !o.held).length) === 2); await q.click('[data-codyes="MR20260001"]'); await q.waitForTimeout(400); ok('分輪：選好後排進這一輪', await e2(() => [...state.result.orders.values()].filter(o => !o.held).length === 3 && codAmt(state.result.orders.get('MR20260001')) === 700));
  // 注入、手機
  await e2(() => { const o = state.parsed.orders.get('MR20260002'); o.note = '貨到付款 <img src=x onerror=window.__x=1>'; group(); }); await q.waitForTimeout(300); ok('備註有程式碼不會執行', await e2(() => !window.__x && !document.querySelector('#codBox img')));
  await q.setViewportSize({width: 390, height: 800}); await q.waitForTimeout(400); ok('手機不會左右超出', await e2(() => document.documentElement.scrollWidth <= innerWidth)); await q.locator('#codBox').screenshot({path: path.join(TMP, 'cod-m.png')});
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
