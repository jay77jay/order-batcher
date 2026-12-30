// v2.39～2.41 資料不齊：有託運單照印、沒有的自動夾 10×10 貼紙；電話待更正不放進上傳檔；發布播種帶 prob。全部假資料。
// 執行：node v239.e2e.cjs [輸出 PDF 的資料夾] [真實版面的新竹單 PDF，選填]
const {open, checker, book, path, fs, NM} = require('./lib.cjs');
const {PDFDocument} = require(path.join(NM, 'pdf-lib'));
const TMP = process.argv[2] || fs.mkdtempSync(path.join(require('os').tmpdir(), 'v239-')), CM = 72 / 2.54, REAL = process.argv[3];
const HEAD = ['訂單編號', '收件人', '收件人電話', '收件人地址', '商品編號', '商品名稱', '數量'], id = i => 'PG' + (3000000 + i);
async function labels(f, list, w, h, real){ const d = await PDFDocument.create(), bg = real ? (await d.embedPdf(fs.readFileSync(real)))[0] : null;
  for(const t of list){ const p = d.addPage([w * CM, h * CM]); if(bg) p.drawPage(bg); p.drawText(t, {x: 40, y: 100, size: 8}); } fs.writeFileSync(path.join(TMP, f), await d.save()); return path.join(TMP, f); }
(async () => {
  const T = await open(), {ok, end} = checker(), p = await T.ob(); p.setDefaultTimeout(12000);
  // 0～2 內容相同（成一批），3～5 散單；1、4 電話有問題，5 沒有地址
  const bad = {1: '0912345', 4: '+81 90-1234-5678'};
  const rows = [0, 1, 2, 3, 4, 5].map(i => [id(i), '測試' + i, bad[i] || `0911${100000 + i}`, i === 5 ? '' : `台北市信義區測試路${i}號`, i < 3 ? 'S' : 'S' + i, i < 3 ? '毛巾' : '商品' + i, 1]);
  await p.setInputFiles('#file', book(path.join(TMP, '單.xlsx'), [['單', [HEAD, ...rows]]])); await p.waitForFunction(() => state.result && state.projectId); await p.waitForTimeout(500);
  const pub = await p.evaluate(() => ({l: seedRounds().flatMap(r => r.orders), b: seedBatches().flatMap(b => JSON.parse(b.list))})), all = [...pub.l, ...pub.b], P = i => (all.find(o => o.id === id(i)) || {}).prob;
  console.log(JSON.stringify(all.map(o => [o.id, o.prob, o.note])));
  ok('六單都有發布', all.length === 6);
  ok('電話有問題的兩單帶「電話待更正」', /電話待更正/.test(P(1)) && /電話待更正/.test(P(4)));
  ok('沒有地址的帶「缺收件地址」', /缺收件地址/.test(P(5)));
  ok('正常的單不帶', ![0, 2, 3].some(P));
  ok('不帶出電話號碼', !/\d{5,}|1234/.test(all.map(o => o.prob || '').join()));
  ok('批次備註不重複寫電話待更正', !pub.b.some(o => /電話待更正/.test(o.note || '')));
  ok('託運單還沒上傳：發布前列出 3 單讓人勾', await p.evaluate(() => wbNeed().length) === 3);
  // 逐張勾「廠商已給」：只有沒勾的標
  await p.evaluate(() => { window.__v = wbAsk(); }); await p.waitForSelector('#spDlg[open]'); if(process.argv[2]) await p.locator('#spDlg').screenshot({path: path.join(TMP, 'ask.png')});
  await p.check('[name=spBy][value=mix]'); await p.locator('[data-spv]').nth(0).check(); await p.click('#spGo');
  ok('勾了一張廠商已給：剩 2 單標', await p.evaluate(async () => { await __v; const n = seedRounds().flatMap(r => r.orders).filter(o => o.prob).length + seedBatches().flatMap(b => JSON.parse(b.list)).filter(o => o.prob).length; const k = Object.keys(state.wbVend).length; state.wbBy = ''; state.wbVend = {}; state.wbSeen = {}; group(); return k * 10 + n; }) === 12);
  ok('上傳檔只放 3 單沒問題的', await p.evaluate(() => [...state.parsed.orders.values()].filter(hctCan).length) === 3);
  await p.evaluate(() => { activeTab = 'wb'; group(); });
  const save = async (gi, f) => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(`[data-wbdl="${gi}"]`)]); await d.saveAs(path.join(TMP, f)); return PDFDocument.load(fs.readFileSync(path.join(TMP, f))); };
  const marks = d => d.getPages().map(g => { const x = g.node.Resources().lookup(require(path.join(NM, 'pdf-lib')).PDFName.of('XObject')); return x ? x.keys().filter(k => /^\/Im/.test(k.asString())).length : 0; });
  const load = async (files, n) => { await p.evaluate(() => { wbReset(); wbRefresh(); }); await p.setInputFiles('#wbFile', files); await p.waitForFunction(n => !wbState.busy && wbState.labels.length === n, n); await p.waitForTimeout(300); };
  const gi = () => p.evaluate(() => [...wbState.view.groups.keys()].indexOf('新竹')), size = d => d.getPages().map(g => Math.round(g.getHeight() / CM)).join();
  // 混合：1 廠商有給（電話照樣不完整），4、5 沒有託運單
  await load([await labels('mix.pdf', [0, 1, 2, 3].map(i => `${id(i)} HCT`), 10, 10, REAL)], 4);
  let d = await save(await gi(), 'mix_out.pdf'), m = marks(d);
  ok('混合：4 張託運單都照原樣，另外 2 張貼紙在最後', m.join() === '0,0,0,0,1,1', m.join()); ok('貼紙跟託運單一樣 10×10', size(d) === '10,10,10,10,10,10', size(d));
  ok('有說夾了哪幾單', p.notes.some(t => /有 2 單資料不齊、沒有託運單/.test(t)), p.notes.join('|'));
  ok('播種只標沒有託運單的那 2 單，不用再問', await p.evaluate(() => { const b = probMap(); return [wbNeed().length, [...state.parsed.orders.values()].filter(o => seedProb(o, b)).length].join(); }) === '0,2');
  const dp = await p.evaluate(async gi => { let b = null; const old = wbPrintDialog; wbPrintDialog = async x => { b = x; }; await wbDownload(gi, document.querySelector(`[data-wbdp="${gi}"]`), null, true); wbPrintDialog = old; return [...b]; }, await gi());
  ok('直接列印：一樣夾貼紙', marks(await PDFDocument.load(new Uint8Array(dp))).join() === m.join());
  // 以前上傳新竹、備註印著【電話待更正】的：照舊黑框
  ok('舊託運單（備註有電話待更正）要標；廠商的不標', await p.evaluate(() => { const o = [...state.parsed.orders.values()].find(phoneBad); return wbMarkOf(o, {hay: '單序2 [電話待 更正] '}) && !wbMarkOf(o, {hay: '蝦皮購物 HCT'}); }));
  ok('電話被平台遮住（還沒傳託運單）：不算資料不齊', await p.evaluate(() => { const o = [...state.parsed.orders.values()].filter(phoneBad)[1], old = o.raw0; o.raw0 = '886963***699'; const x = probMap().has(o.id); o.raw0 = old; return !x && probMap().has(o.id); }));
  // 更正後就沒有
  await p.evaluate(() => { [...state.parsed.orders.values()].filter(phoneBad).forEach(o => phoneSet(o, '0922333444', '手動')); group(); });
  m = marks(await save(await gi(), 'fixed_out.pdf'));
  ok('電話更正後：只剩缺地址的貼紙，播種也不帶', m.join() === '0,0,0,0,1' && await p.evaluate(() => seedRounds().flatMap(r => r.orders).filter(o => o.prob).length) === 1, m.join());
  ok('頁面沒有錯誤', !T.errs.length, T.errs.join('|')); await T.browser.close(); end();
})().catch(e => { console.log('✗ 中斷', e); process.exit(1); });
