// v2.37 託運單「直接列印」：每家物流＋全部（照單序）。全部假資料、不送印（列印視窗用假的接住）。
// 執行：node v237.e2e.cjs [截圖路徑]
const {open, checker, book, path, fs, NM} = require('./lib.cjs');
const {PDFDocument} = require(path.join(NM, 'pdf-lib')), pdfjs = require(path.join(NM, 'pdfjs-dist/legacy/build/pdf.js'));
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v237-')), CM = 72 / 2.54;
const HEAD = ['訂單編號', '收件人', '收件人電話', '收件人地址', '商品編號', '商品名稱', '數量'], id = i => 'PG' + (3000000 + i);
async function labels(f, list, w, h){ const d = await PDFDocument.create(); for(const t of list) d.addPage([w * CM, h * CM]).drawText(t, {x: 10, y: 100, size: 10}); fs.writeFileSync(path.join(TMP, f), await d.save()); return path.join(TMP, f); }
(async () => {
  const T = await open(), {ok, end} = checker();
  // 接住列印：記下交給列印視窗的 PDF
  await T.ctx.addInitScript(() => { window.__pr = []; window.__bad = false; const g = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow').get;
    Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', {get(){ if(this.id !== 'wbDpFrame') return g.call(this); return {focus(){}, print: () => { if(window.__bad) throw new Error('x'); window.__pr.push(this.src); }}; }});
    Object.defineProperty(navigator, 'pdfViewerEnabled', {get: () => !window.__noViewer}); });
  const setup = async (n, cvs) => { const p = await T.ob(); p.setDefaultTimeout(12000); const rows = [];
    for(let i = 0; i < n; i++) rows.push([id(i), '測試' + i, `0911${100000 + i}`, `台北市信義區測試路${i}號`, 'S' + i, '商品' + i, 1]);
    await p.setInputFiles('#file', book(path.join(TMP, `單${n}.xlsx`), [['單', [HEAD, ...rows]]])); await p.waitForFunction(() => state.result && state.projectId); await p.waitForTimeout(500);
    await p.evaluate(() => { const c = document.querySelector('#carrierSplit'); if(c.checked) c.click(); }); await p.evaluate(() => { activeTab = 'wb'; group(); });
    const all = [...Array(n).keys()], H = all.filter(i => !cvs.includes(i)).reverse();   // 故意倒著放，看有沒有照單序排
    const fs2 = [await labels(`h${n}.pdf`, H.map(i => `${id(i)} HCT`), 10, 10)]; if(cvs.length) fs2.push(await labels(`c${n}.pdf`, cvs.map(i => `${id(i)} 7-ELEVEN`), 10, 15));
    await p.setInputFiles('#wbFile', fs2); await p.waitForFunction(n => !wbState.busy && wbState.labels.length === n, n); await p.waitForTimeout(300); return p; };
  const got = async p => { const b = await p.evaluate(async () => [...new Uint8Array(await (await fetch(__pr[__pr.length - 1])).arrayBuffer())]);
    const d = await pdfjs.getDocument({data: new Uint8Array(b), useSystemFonts: true}).promise, out = [];
    for(let i = 1; i <= d.numPages; i++){ const g = await d.getPage(i), t = (await g.getTextContent()).items.map(x => x.str).join(' '), v = g.view; out.push([(t.match(/#(\d+)/) || [])[1], (t.match(/PG\d+/) || [])[0], Math.round((v[3] - v[1]) / CM)]); } return out; };
  const click = async (p, gi, n) => { await p.click(`[data-wbdp="${gi}"]`); await p.waitForFunction(n => __pr.length === n, n, {timeout: 20000}); await p.waitForTimeout(200); };

  let p = await setup(5, [1, 4]);
  ok('每家物流和「全部」都有「直接列印」，原本的按鈕都還在', await p.evaluate(() => [document.querySelectorAll('[data-wbdp]').length, document.querySelectorAll('[data-wbdl]').length, document.querySelectorAll('[data-wbps]').length].join()) === '3,3,2');
  let dl = 0; p.on('download', () => dl++);
  if(process.argv[2]) await p.locator('table.data:has([data-wbdp])').screenshot({path: process.argv[2]});
  const seq = await p.evaluate(() => Object.fromEntries([...state.result.orders.values()].map(o => [o.id, o.seq])));
  await click(p, -1, 1); let g = await got(p);
  ok('全部：5 張照單序 1～5 排，兩家混在一起', g.map(x => x[0]).join() === '1,2,3,4,5', JSON.stringify(g));
  ok('每張蓋的單序就是那張訂單的單序', g.every(x => seq[x[1]] === Number(x[0])), JSON.stringify([g, seq]));
  ok('紙張維持原尺寸，提示寫出兩種大小', g.filter(x => x[2] === 15).length === 2 && p.notes.some(t => /10×10 公分 3 張、10×15 公分 2 張/.test(t)), p.notes.join('|'));
  ok('沒有跳下載', dl === 0);
  const same = async gi => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(`[data-wbdl="${gi}"]`)]); return (await PDFDocument.load(fs.readFileSync(await d.path()))).getPageCount(); };
  ok('張數和「下載 PDF」一樣', await same(-1) === 5);
  const hg = await p.evaluate(() => [...wbState.view.groups.keys()].indexOf('新竹')); await click(p, hg, 2); g = await got(p);
  ok('只印新竹：3 張、10×10', g.length === 3 && g.every(x => x[2] === 10) && p.notes.some(t => /「新竹」共 3 張，紙張是 10×10 公分/.test(t)), p.notes.join('|'));
  ok('只留一個列印框，按鈕恢復原字', await p.evaluate(gi => document.querySelectorAll('#wbDpFrame').length === 1 && document.querySelector(`[data-wbdp="${gi}"]`).textContent === '直接列印' && !document.querySelector(`[data-wbdp="${gi}"]`).disabled, hg));
  ok('有記下印在哪裡（客人改單要用）', await p.evaluate(() => Object.keys(state.cx.prn).length) === 5);
  await p.evaluate(() => { window.__bad = true; }); await p.click('[data-wbdp="-1"]'); await p.waitForTimeout(1500);
  ok('列印視窗打不開會講怎麼辦，按鈕可以再按', p.notes.some(t => /請改按「下載 PDF」/.test(t)) && !await p.locator('[data-wbdp="-1"]').isDisabled(), p.notes.slice(-2).join('|'));
  await p.evaluate(() => { window.__bad = false; window.__noViewer = true; }); await p.click('[data-wbdp="-1"]'); await p.waitForTimeout(500);
  ok('瀏覽器設成 PDF 一律下載：說明改按下載', p.notes.some(t => /PDF 一律下載/.test(t)) && await p.evaluate(() => __pr.length) === 2); await p.close();

  p = await setup(45, [0, 7]); const h2 = await p.evaluate(() => [...wbState.view.groups.keys()].indexOf('新竹'));
  await p.click(`[data-wbdp="${h2}"]`); await p.waitForTimeout(500);
  ok('單一物流 43 張：不直接印，給「改用送去分段列印」', await p.evaluate(() => __pr.length) === 0 && p.notes.some(t => /43 張，超過 40 張/.test(t)) && await p.getByRole('button', {name: '改用送去分段列印'}).count() === 1, p.notes.join('|'));
  await p.click('[data-wbdp="-1"]'); await p.waitForSelector('#askDlg[open]'); await p.click('#askNo'); await p.waitForTimeout(500);
  ok('全部 45 張：先問，按取消不印', await p.evaluate(() => __pr.length) === 0);
  await p.click('[data-wbdp="-1"]'); await p.waitForSelector('#askDlg[open]'); await p.click('#askYes'); await p.waitForFunction(() => __pr.length === 1); g = await got(p);
  ok('按「一次印完」：45 張照單序', g.length === 45 && g.every((x, i) => Number(x[0]) === i + 1));
  ok('頁面沒有錯誤', T.errs.filter(t => !/列印視窗沒有打開/.test(t)).length === 0, T.errs.join('|'));
  await T.browser.close(); end();
})().catch(e => { console.log('✗ 中斷', e); process.exit(1); });
