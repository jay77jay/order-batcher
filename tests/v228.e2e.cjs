// v2.28 切到別的分頁也繼續讀託運單。用「不發 requestAnimationFrame」模擬背景分頁（Playwright 的分頁永遠算前景）。全部是假資料。執行：node v228.e2e.cjs
const {open, checker, book, path, fs} = require('./lib.cjs');
const {PDFDocument} = require('pdf-lib');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v228-'));
(async () => {
  const T = await open(), {ok, end} = checker(), p = await T.ob(), w = m => p.waitForTimeout(m);
  const rows = [['訂單編號', '收件人', '收件人電話', '收件人地址', '商品編號', '商品名稱', '數量'], ...Array.from({length: 6}, (_, i) => [`BGTAB${1000000 + i}`, '測試' + i, `0911${100000 + i}`, `台北市測試路${i + 1}號`, 'SKU-1', '上衣', 1])];
  const d = await PDFDocument.create(); for(let i = 0; i < 6; i++) d.addPage([283, 425]).drawText(`BGTAB${1000000 + i}`, {x: 40, y: 200, size: 18});
  const f = path.join(TMP, '託運單.pdf'); fs.writeFileSync(f, await d.save());
  await p.setInputFiles('#file', book(path.join(TMP, '單.xlsx'), [['單', rows]])); await p.waitForFunction(() => state.result && state.projectId); await w(1200);
  await p.evaluate(() => { activeTab = 'wb'; group(); window.__t0 = document.title; window.__tt = [];
    new MutationObserver(() => __tt.push(document.title)).observe(document.querySelector('title'), {childList: true});
    window.__raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; window.__hid = true;
    Object.defineProperty(document, 'hidden', {configurable: true, get: () => __hid}); Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => __hid ? 'hidden' : 'visible'}); });
  await p.setInputFiles('#wbFile', f);
  ok('讀的時候說明可以切走、不要關掉', /可以先切到別的分頁/.test(await p.innerText('#panel-wb')) || !await p.evaluate(() => wbState.busy));
  const done = await p.waitForFunction(() => !wbState.busy && wbState.labels.length, null, {timeout: 15000, polling: 200}).then(() => true, () => false);
  ok('分頁在背景也讀完，6 張都對到訂單', done && await p.evaluate(() => wbResolve().res.filter(m => m.o).length) === 6, String(await p.evaluate(() => wbState.labels.length)));
  ok('標題顯示讀到第幾頁', (await p.evaluate(() => __tt)).some(t => /^讀託運單 \d\/6 頁・/.test(t)));
  ok('讀完在背景：標題顯示讀完', await p.evaluate(() => document.title === '✅ 託運單讀完・' + __t0), await p.title());
  await p.evaluate(() => { __hid = false; document.dispatchEvent(new Event('visibilitychange')); }); ok('切回來標題還原', await p.evaluate(() => document.title === __t0), await p.title());
  const leave = () => p.evaluate(() => { const e = new Event('beforeunload', {cancelable: true}); dispatchEvent(e); return e.defaultPrevented; });
  ok('沒在讀：離開不會多問', !await leave()); await p.evaluate(() => { wbState.busy = true; }); ok('正在讀：關分頁會先問', await leave()); await p.evaluate(() => { wbState.busy = false; window.requestAnimationFrame = __raf; });
  await p.evaluate(() => wbReset()); fs.writeFileSync(path.join(TMP, '壞檔.pdf'), 'not a pdf'); await p.evaluate(() => { __hid = true; }); await p.setInputFiles('#wbFile', path.join(TMP, '壞檔.pdf')); await p.waitForFunction(() => !wbState.busy && wbState.log.length, null, {polling: 200}); 
  ok('壞檔：標題寫沒讀完', /^⚠ 託運單沒讀完/.test(await p.title()), await p.title());
  const errs = T.errs.filter(e => !/InvalidPDF|Invalid PDF/i.test(e)); ok('沒有程式錯誤', !errs.length, errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
