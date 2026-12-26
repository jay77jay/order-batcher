// v2.29 送去分段列印：顯示百分比、阿空變成背景分頁也照樣整理。用「setTimeout 至少 5 秒」模擬 Chrome 對背景分頁降速。全部假資料、不送印。
// 執行：node v229.e2e.cjs（print-split.html 讀隔壁 shipment 資料夾；張數可用 N=600 指定）
const {open, checker, book, path, fs} = require('./lib.cjs');
const N = Number(process.env.N) || 300, PS = path.join(__dirname, '..', '..', 'shipment', 'print-split.html'), HTML = {contentType: 'text/html; charset=utf-8'};
(async () => {
  const T = await open(), {ok, end} = checker(); let prints = 0;
  await T.ctx.route('http://localhost:9999/**', r => r.fulfill({...HTML, body: fs.readFileSync(path.join(__dirname, '..', 'order-batcher.html'))}));
  await T.ctx.route('http://localhost:8080/**', r => { const u = r.request().url();
    if(u.includes('/print-split.html')) return r.fulfill({...HTML, body: fs.readFileSync(PS)});
    if(u.includes('/agent/ping')) return r.fulfill({json: {ok: true, version: 'test', sumatra: true}});
    if(u.includes('/agent/print')) prints++;
    return r.fulfill({status: 404, json: {error: '測試'}}); });
  const p = await T.ctx.newPage(); p.on('pageerror', e => T.errs.push(e.message)); p.on('dialog', d => { T.errs.push('dialog ' + d.message()); d.accept(); });
  await p.goto('http://localhost:9999/order-batcher.html');
  const f = path.join(fs.mkdtempSync(path.join(require('os').tmpdir(), 'v229-')), '單.xlsx');
  await p.setInputFiles('#file', book(f, [['單', [['訂單編號', '收件人', '收件人電話', '收件人地址', '商品編號', '商品名稱', '數量'], ...Array.from({length: 4}, (_, i) => ['PG' + (1000000 + i), '測試' + i, `0911${100000 + i}`, `台北市測試路${i + 1}號`, 'SKU-1', '上衣', 1])]]]));
  await p.waitForFunction(() => state.result && state.projectId); await p.waitForTimeout(800);
  await p.evaluate(async N => { const d = await PDFLib.PDFDocument.create();
    for(let i = 0; i < N; i++) d.addPage([283, 283]).drawText(`HCT d${1000000000 + i}d`, {x: 20, y: 40, size: 10});
    const o = [...state.result.orders.values()][0], items = Array.from({length: N}, (_, i) => i);
    wbState.files = [{name: '假.pdf', bytes: await d.save()}]; wbState.labels = items.map(i => ({fi: 0, page: i + 1, grid: false}));
    wbState.view = {groups: new Map([['新竹', items]]), res: items.map(i => ({o: {...o, id: 'X' + i, seq: i + 1, shipName: '新竹'}}))};
    window.__btn = document.createElement('button'); __btn.textContent = '送去分段列印'; document.body.append(__btn); window.__bt = [];
    new MutationObserver(() => __bt.push(__btn.textContent)).observe(__btn, {childList: true});
    __btn.onclick = () => { wbSendPrint(0, __btn); const st = setTimeout; window.setTimeout = (f, ms) => st(f, Math.max(5000, ms || 0));   // 新分頁跳出來＝這裡變背景
      Object.defineProperty(document, 'hidden', {configurable: true, get: () => true}); };
  }, N);
  await T.ctx.addInitScript(() => { if(!location.pathname.includes('print-split')) return; window.__seen = [];
    addEventListener('DOMContentLoaded', () => { __seen.push(document.getElementById('fileInfo').innerText); new MutationObserver(() => { const t = document.getElementById('fileInfo').innerText.replace(/\s+/g, ' '); if(t !== __seen.at(-1)) __seen.push(t); }).observe(document.getElementById('fileInfo'), {childList: true, subtree: true}); }); });
  const t0 = Date.now(), [q] = await Promise.all([p.waitForEvent('popup'), p.evaluate(() => __btn.click())]); q.on('pageerror', e => T.errs.push('PS ' + e.message));
  const done = await q.waitForFunction(n => typeof PDF !== 'undefined' && PDF && PDF.pages.length === n && BATCHES.length, N, {timeout: 40000}).then(() => true, () => false), sec = (Date.now() - t0) / 1000;
  ok(`背景降速下也送到分段列印（${N} 張，${sec.toFixed(1)} 秒）`, done);
  const seen = await q.evaluate(() => __seen), bt = await p.evaluate(() => __bt), pc = s => seen.map(t => t.match(new RegExp(s + '.*? (\\d+)%'))).filter(Boolean).map(m => +m[1]);
  ok('一開始說明在等阿空', seen.some(t => /等阿空/.test(t)), seen[0]);
  ok('按鈕顯示百分比且往前走', bt.filter(t => /^整理中 \d+%$/.test(t)).length > 5 && bt.includes('整理中 100%'), bt.join());
  if(N >= 1000) ok('步驟 1 阿空整理時，分段列印這邊有百分比', pc('步驟 1／3').length > 5, seen.slice(0, 5).join(' / '));
  ok('步驟 2 讀取有百分比', pc('步驟 2／3').length > 3, seen.slice(0, 5).join(' / ')); ok('步驟 3 核對有百分比', pc('步驟 3／3').length > 1);
  ok('百分比不會倒退', ['步驟 1／3', '步驟 2／3', '步驟 3／3'].every(s => pc(s).every((v, i, a) => !i || v >= a[i - 1])));
  ok('讀完：張數對上、每張識別碼不同、標題還原', done && await q.evaluate(n => new Set(PDF.pages.map(x => x.id)).size === n && /張數對上了/.test(document.getElementById('batchMsg').innerText) && document.title === TITLE0 && !document.getElementById('prog'), N));
  ok('沒有自己送印', prints === 0); ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n'));
  await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
