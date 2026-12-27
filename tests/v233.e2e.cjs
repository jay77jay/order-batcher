// v2.33 欄位對應抓錯：寄件人／帳單、數量別名、沒用到的欄、拆單、少數幾張不對、地址分欄、合計列、不再提醒、舊專案不變。全部假資料。執行：node v233.e2e.cjs
const {open, checker, book, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v233-')), xl = (f, rows) => book(path.join(TMP, f), [['訂單', rows]]);
const CT = [['台北市', '大安區'], ['新北市', '板橋區'], ['桃園市', '中壢區']], IT = [['外套', 'M', 'S-M'], ['外套', 'L', 'S-L'], ['帽子', '單一', 'S-C']];
const L = []; for(let i = 0; i < 12; i++) for(let j = 0; j < 2; j++){ const c = CT[i % 3], t = IT[(i + j) % 3], n = String(i + 1).padStart(2, '0');
  L.push({i, j, ord: `T2612${n}`, sub: `T2612${n}-${j + 1}`, name: `測試${'甲乙丙丁戊己庚辛壬癸子丑'[i]}`, ph: `09120003${n}`, bph: `09880003${n}`, city: c[0], dist: c[1], road: `中山路${i + 1}號`, addr: `${c[0]}${c[1]}中山路${i + 1}號`, item: t[0], opt: t[1], sku: t[2], qty: j + 1, note: i === 3 ? '勿放發票' : ''}); }
const std = {'訂單編號': 'ord', '商品名稱': 'item', '規格': 'opt', '商品編號': 'sku', '數量': 'qty', '收件人': 'name', '收件人電話': 'ph', '收件人地址': 'addr', '備註': 'note'};
// 組一個檔：pre 放最前面的欄、ren 改欄名或內容（null＝拿掉）、add 放後面
const mk = ({pre = {}, ren = {}, add = {}} = {}) => { const cols = [...Object.entries(pre), ...Object.entries(std).flatMap(([h, v]) => h in ren ? (ren[h] ? [ren[h]] : []) : [[h, v]]), ...Object.entries(add)];
  return [cols.map(c => c[0]), ...L.map(r => cols.map(c => typeof c[1] === 'function' ? c[1](r) : r[c[1]]))]; };
const sender = async (p, v) => { await p.evaluate(() => { for(let d = $('#sender').closest('details'); d; d = d.parentElement.closest('details')) d.open = true; }); await p.fill('#sender', v); await p.waitForTimeout(500); };
(async () => {
  const {ok, end} = checker(), errs = [];
  const run = async (rows, f, fn) => { const T = await open(), p = await T.ob(); await p.waitForTimeout(500); const put = async (f, r) => { await p.setInputFiles('#file', xl(f, r)); await p.waitForFunction(n => state.fileName === n && state.headers.length, f, {timeout: 15000}); await p.waitForTimeout(1500); await p.evaluate(() => { document.querySelector('input[name="outSys"][value="sg"]').click(); $('#mapPanel').open = true; }); await p.waitForTimeout(300); };
    await put(f, rows); const s = () => p.evaluate(() => ({m: Object.fromEntries(Object.entries(state.map).filter(x => x[1] >= 0).map(([k, c]) => [k, state.headers[c]])), w: mapWarns().map(x => x[0] + ':' + x[1]), n: state.parsed ? state.parsed.orders.size : 0, pcs: mapPcs(), a: state.parsed ? [...state.parsed.orders.values()][0].addr : ''}));
    await fn(p, s, put); errs.push(...T.errs); await T.browser.close(); };
  const one = (name, o, check) => run(mk(o), 'a.xlsx', async (p, s) => { const r = await s(); ok(name, check(r), JSON.stringify(r)); });
  const none = r => !r.w.length, W = (r, k, re) => r.w.some(x => x.startsWith(k + ':') && re.test(x));
  await one('標準格式：沒有提醒', {}, r => none(r) && r.n === 12 && r.pcs === 36);
  await one('寄件人地址不會當成收件地址', {pre: {'寄件人地址': () => '新北市汐止區測試路1號'}, ren: {'收件人地址': ['收件人詳細地址', 'addr']}}, r => r.m.addr === '收件人詳細地址' && none(r));
  await one('帳單地址不會當成收件地址', {pre: {'帳單地址': 'road'}, ren: {'收件人地址': ['寄送地址', 'addr']}}, r => r.m.addr === '寄送地址');
  await one('寄件電話、聯絡手機排在收件人聯絡電話後面', {pre: {'寄件電話': () => '0226470000', '聯絡手機': 'bph'}, ren: {'收件人電話': ['收件人聯絡電話', 'ph']}}, r => r.m.phone === '收件人聯絡電話');
  await one('物流單號不會當成訂單編號', {pre: {'物流單號': r => 'W' + r.i + r.j}, ren: {'訂單編號': ['平台單號', 'ord']}}, r => r.m.order === '平台單號' && r.n === 12);
  await one('只有寄件地址：不自動用、問是不是', {ren: {'收件人地址': ['寄件地址', 'addr']}}, r => !r.m.addr && W(r, 'addr', /寄件地址/));
  await one('訂購數量認得', {ren: {'數量': ['訂購數量', 'qty']}}, r => r.pcs === 36 && none(r));
  await one('盒數沒用到：標黃', {ren: {'數量': ['盒數', 'qty']}}, r => W(r, 'qty', /盒數.*每列都算 1 件/));
  await one('客戶需求沒用到：標黃', {ren: {'備註': ['客戶需求', 'note']}}, r => W(r, 'note', /客戶需求/));
  await one('尺寸沒用到又沒有 SKU：標黃', {ren: {'規格': ['尺寸', 'opt'], '商品編號': null}}, r => W(r, 'opt', /尺寸/));
  await one('子單號拆單：指出主單編號', {pre: {'主單編號': 'ord'}, ren: {'訂單編號': ['訂單編號', 'sub']}}, r => r.n === 24 && W(r, 'order', /主單編號/));
  await one('地址每張都一樣：標黃', {ren: {'收件人地址': ['收件人地址', () => '新北市汐止區測試路1號']}}, r => W(r, 'addr', /可能是寄件人/));
  await one('全部寄同一家公司：不提醒', {ren: {'收件人': ['收件人', () => '測試公司'], '收件人電話': ['收件人電話', () => '0226470000'], '收件人地址': ['收件人地址', () => '新北市汐止區測試路1號']}}, none);
  await one('遮住的電話、香港地址：不提醒', {ren: {'收件人電話': ['收件人電話', r => `09${10 + r.i}***678`], '收件人地址': ['收件人地址', r => `香港九龍彌敦道${r.i + 1}`]}}, none);
  await one('數量選到電話：標黃', {ren: {'數量': ['數量', 'ph']}}, r => W(r, 'qty', /100 件以上/));
  await one('訂單編號是日期：標黃', {ren: {'訂單編號': ['訂單編號', r => `2026-12-${10 + r.i}`]}}, r => W(r, 'order', /日期/));
  await run(mk({ren: {'收件人地址': ['收件人地址', r => r.i === 5 || r.i === 8 ? '0912345711' : r.i === 9 ? r.road : r.addr]}}), 'few.xlsx', async (p, s) => { const r = await s(), who = () => p.locator('#mapWho').innerText();
    ok('少數幾張地址不對：寫出單號（電話含 711 也抓得到）', W(r, 'addr', /2 張.*T261206、T261209/) && W(r, 'addr', /1 張的地址沒寫縣市.*T261210/), r.w.join());
    const a = await who(); await p.click('#mapNext'); const b = await who(); await p.click('#mapNext'); const c = await who(); ok('換一張訂單：先看有問題的', /T261206/.test(a) && /T261209/.test(b) && /T261210/.test(c), a + b + c); ok('寫出全部幾張單、幾件', /12 張單、36 件/.test(a), a); });
  // 地址分欄＋合計列；舊專案不變
  const sp = [...mk({pre: {'縣市': 'city', '鄉鎮區': 'dist'}, ren: {'收件人地址': ['地址', 'road']}}), ['', '', '總計', '共 24 列', '', '', 36, '', '', '', '']];
  await run(sp, 'sp.xlsx', async (p, s) => { let r = await s(); ok('縣市、鄉鎮區接到地址前面；合計列不算訂單', r.a === '台北市大安區中山路1號' && r.n === 12 && none(r), JSON.stringify(r)); ok('畫面顯示接好的地址、縣市不算沒用到', /[市]..區中山路/.test(await p.locator('#mapv-addr').innerText()) && await p.locator('#mapUnT').isHidden());
    await p.waitForTimeout(1200); await p.reload(); await p.waitForTimeout(1800); r = await s(); ok('重新整理後一樣', r.a === '台北市大安區中山路1號' && r.n === 12, JSON.stringify(r));
    await p.evaluate(() => { state.mapV = 0; parse(); }); r = await s(); ok('舊專案（沒有 mapV）照原本的讀法', r.a === '中山路1號' && r.n === 13, JSON.stringify(r)); });
  await run(mk({add: {'倉庫備註': r => r.i === 2 ? '易碎' : ''}}), 'ok1.xlsx', async (p, s, put) => { ok('倉庫備註：標黃、有按鈕', W(await s(), 'note', /倉庫備註/) && await p.locator('[data-mapok="note"]').isVisible());
    await sender(p, '測試公司'); await p.click('[data-mapok="note"]'); await p.waitForTimeout(1300); ok('按沒問題後消失', none(await s()) && !/倉庫備註/.test(await p.evaluate(() => ($('#checklist') || {}).innerText || '')));
    await p.reload(); await p.waitForTimeout(1800); ok('重新整理後不再出現', none(await s()));
    await put('ok2.xlsx', mk({add: {'倉庫備註': r => r.i === 4 ? '易碎' : ''}, ren: {'收件人地址': ['收件人地址', () => '新北市汐止區測試路1號']}})); const r = await s(); ok('下一個同表頭的檔：倉庫備註不再問，地址不對照樣提醒', !W(r, 'note', /./) && W(r, 'addr', /可能是寄件人/), r.w.join()); });
  // 審查後補的：門市欄、改選別欄、已有縣市、遮住的地址、換廠商
  await one('取件門市地址、門市電話不搶收件人的', {pre: {'取件門市地址': r => r.i ? '' : '新北市汐止區測試路1號', '取件門市電話': r => r.i ? '' : '0226470000'}, ren: {'收件人地址': ['配送地址', 'addr'], '收件人電話': ['聯絡電話', 'ph']}}, r => r.m.addr === '配送地址' && r.m.phone === '聯絡電話');
  const AD = ['(110)台北市大安區中山路1號', '台灣台北市大安區中山路2號', '台北大安區中山路3號', '中山路4號', '大安區中山路5號', '臺北市大安區中山路6號', '****', 'No.5, Zhongshan Rd'], WANT = [AD[0], AD[1], AD[2], '台北市大安區中山路4號', '台北市大安區中山路5號', AD[5], AD[6], AD[7]];
  await run(mk({pre: {'縣市': () => '台北市', '鄉鎮區': () => '大安區'}, ren: {'收件人地址': ['地址', r => AD[r.i % 8]]}}), 'ad.xlsx', async p => { const a = await p.evaluate(() => [...state.parsed.orders.values()].slice(0, 8).map(o => o.addr)); ok('已經有縣市、遮住、英文的地址不重複接', a.join('|') === WANT.join('|'), a.join('|')); });
  await run(mk({pre: {'縣市': () => '台北市'}, ren: {'收件人地址': ['地址', () => '****']}}), 'mask.xlsx', async (p, s) => { const r = await s(); ok('整欄被遮住的地址仍然會提醒', W(r, 'addr', /不像地址/), r.w.join()); });
  await run(mk({ren: {'收件人地址': ['收件人地址', r => `第${r.i}櫃`]}, add: {'電話二': 'bph'}}), 'sw.xlsx', async (p, s) => { await p.click('[data-mapok="addr"]'); await p.waitForTimeout(200); ok('按沒問題後消失（地址）', none(await s())); await p.selectOption('#map-addr', {label: '電話二'}); await p.waitForTimeout(300); ok('改選別欄要重新提醒', W(await s(), 'addr', /電話二/)); });
  await run(mk({add: {'倉庫備註': r => r.i === 2 ? '易碎' : ''}}), 'va.xlsx', async (p, s, put) => { await sender(p, '甲公司'); await p.click('[data-mapok="note"]'); await p.waitForTimeout(1300);
    await put('vb.xlsx', mk({add: {'倉庫備註': r => r.i === 4 ? '易碎' : ''}})); await sender(p, '乙公司'); await p.waitForTimeout(600); ok('寄件人改成別家：沿用的「不再提醒」收回', W(await s(), 'note', /倉庫備註/)); });
  await run([['訂單編號', '品名規格', '訂購量', '收件人大名'], ...Array.from({length: 12}, (_, i) => ['A' + i, '帽', 1, '測' + i]), ['訂單編號', '品名', '數量', '收件人'], ['B1', '鞋', 2, '測B']], 'hd.xlsx', async p => ok('舊專案的表頭位置不變', await p.evaluate(() => { const a = state.headerIdx; state.mapV = 0; loadSheet(state.sheetKey || state.sheetName, mapNamesNow()); return a === 13 && state.headerIdx === 0; })));
  ok('沒有程式錯誤', !errs.length, errs.join('\n')); end();
})().catch(e => { console.error(e); process.exit(1); });
