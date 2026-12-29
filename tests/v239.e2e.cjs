// v2.39 資料不齊：宅配託運單印黑框大字、發布播種帶 prob。全部假資料。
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
  ok('還沒下載上傳檔、也沒傳託運單：發布前要問（3 單）', await p.evaluate(() => seedAskList().length) === 3);
  ok('答「廠商已經給」：播種都不標', await p.evaluate(() => { seedOurs = false; const n = seedRounds().flatMap(r => r.orders).filter(o => o.prob).length + seedBatches().flatMap(b => JSON.parse(b.list)).filter(o => o.prob).length; seedOurs = true; return n; }) === 0);
  await p.evaluate(() => { activeTab = 'wb'; group(); });
  const save = async (gi, f) => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(`[data-wbdl="${gi}"]`)]); await d.saveAs(path.join(TMP, f)); return PDFDocument.load(fs.readFileSync(path.join(TMP, f))); };
  const marks = d => d.getPages().map(g => { const x = g.node.Resources().lookup(require(path.join(NM, 'pdf-lib')).PDFName.of('XObject')); return x ? x.keys().filter(k => /^\/Im/.test(k.asString())).length : 0; });
  const load = async files => { await p.setInputFiles('#wbFile', files); await p.waitForFunction(() => !wbState.busy && wbState.labels.length === 5); await p.waitForTimeout(300); };
  await load([await labels('h.pdf', [0, 1, 2, 3, 4].map(i => `${id(i)} HCT`), 10, 10, REAL)]);
  const gi = await p.evaluate(() => [...wbState.view.groups.keys()].indexOf('新竹'));
  let m = marks(await save(gi, 'vendor_out.pdf'));
  ok('廠商給的託運單（我們沒下載過上傳檔）：沒有黑框、播種不標、不用問', m.every(n => n < 2) && await p.evaluate(() => { const b = cvsBadMap(); return [...state.parsed.orders.values()].filter(o => phoneBad(o) && seedProb(o, b)).length; }) === 0, m.join());
  await p.evaluate(() => { upDoneAdd('hct', [...state.parsed.orders.values()].filter(o => !addrBad(o))); });
  m = marks(await save(gi, 'hct_out.pdf')); console.log(m.join());
  ok('平台遮住的電話：就算下載過上傳檔也不標', await p.evaluate(() => { const o = [...state.parsed.orders.values()].find(phoneBad), old = o.raw0; o.raw0 = '886963***699'; const x = wbMarkOf(o, {hay: ''}); o.raw0 = old; return !x && wbMarkOf(o, {hay: ''}); }));
  ok('備註印著【電話待更正】（文字被拆開也算）：要標', await p.evaluate(() => { const o = [...state.parsed.orders.values()].find(phoneBad), u = state.upDone; state.upDone = {}; const x = wbMarkOf(o, {hay: '單序2 [電話待 更正] '}), y = wbMarkOf(o, {hay: '蝦皮購物'}); state.upDone = u; return x && !y; }));
  ok('新竹 10×10：只有電話有問題的兩張有黑框（5 塊），缺地址的是整張貼紙', m.filter(n => n === 5).length === 2 && m.filter(n => n === 0).length === 3 && m.filter(n => n === 1).length === 1);
  ok('有提醒幾張資料不齊', p.notes.some(t => /有 2 張資料不齊/.test(t)), p.notes.join('|'));
  const dp = await p.evaluate(async gi => { let b = null; const old = wbPrintDialog; wbPrintDialog = async x => { b = x; }; await wbDownload(gi, document.querySelector(`[data-wbdp="${gi}"]`), null, true); wbPrintDialog = old; return [...b]; }, gi);
  ok('直接列印：一樣有黑框', marks(await PDFDocument.load(new Uint8Array(dp))).join() === m.join());
  // 其他尺寸：縮小讓出邊框
  await p.evaluate(() => { wbReset(); wbRefresh(); }); await load([await labels('o.pdf', [0, 1, 2, 3, 4].map(i => `${id(i)} HCT`), 10.5, 14.8)]);
  m = marks(await save(await p.evaluate(() => [...wbState.view.groups.keys()].indexOf('新竹')), 'other_out.pdf'));
  ok('其他尺寸：兩張有四邊黑框', m.filter(n => n === 4).length === 2, m.join());
  // 更正後就沒有
  await p.evaluate(() => { [...state.parsed.orders.values()].filter(phoneBad).forEach(o => phoneSet(o, '0922333444', '手動')); group(); });
  m = marks(await save(await p.evaluate(() => [...wbState.view.groups.keys()].indexOf('新竹')), 'fixed_out.pdf'));
  ok('電話更正後：沒有黑框，播種也不帶', m.every(n => n < 2) && await p.evaluate(() => seedRounds().flatMap(r => r.orders).filter(o => o.prob).length) === 1, m.join());
  ok('頁面沒有錯誤', !T.errs.length, T.errs.join('|')); await T.browser.close(); end();
})().catch(e => { console.log('✗ 中斷', e); process.exit(1); });
