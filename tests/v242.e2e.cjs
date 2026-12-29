// v2.42 宅配資料不齊只在「電話檢查」處理：同一畫面填電話、地址 → 一次更正 → 一次下載；上傳檔不附待修正檔。全部假資料。
const {open, checker, book, path, fs, NM} = require('./lib.cjs');
const XLSX = require(path.join(NM, 'xlsx-js-style')), TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v242-'));
const HEAD = ['訂單編號', '收件人', '收件人電話', '收件人地址', '商品編號', '商品名稱', '數量'], id = i => 'PG' + (3000000 + i);
const bad = {1: '0912345', 4: '+81 90-1234-5678', 6: '09'}, noA = [2, 5, 6, 7], AD = i => `台北市信義區補好路${i}號`;
const rows = fill => [0, 1, 2, 3, 4, 5, 6, 7].map(i => [id(i), '測試' + i, bad[i] || `0911${100000 + i}`, noA.includes(i) && !(fill || []).includes(i) ? '' : AD(i), 'S' + i, '商品' + i, 1]);
(async () => {
  const T = await open(), {ok, end} = checker(), p = await T.ob(); p.setDefaultTimeout(12000); const w = t => p.waitForTimeout(t);
  await p.setInputFiles('#file', book(path.join(TMP, '單.xlsx'), [['單', [HEAD, ...rows()]]])); await p.waitForFunction(() => state.result && state.projectId);
  await p.evaluate(() => { $('#sender').value = '測試'; $('#sender').dispatchEvent(new Event('input', {bubbles: true})); $('#sender').dispatchEvent(new Event('change', {bubbles: true})); }); await w(500);
  const dl = async sel => { let g = null; const h = d => { g = d; }; p.on('download', h); p.notes.length = 0; await p.evaluate(s => document.querySelector(s).click(), sel); for(let i = 0; i < 30 && !g; i++) await w(100); await w(400); p.off('download', h);
    if(!g) return null; const f = path.join(TMP, Date.now() + g.suggestedFilename()); await g.saveAs(f); if(/\.pdf$/.test(f)) return {name: g.suggestedFilename(), f}; const k = XLSX.readFile(f, {cellStyles: true}), ws = k.Sheets[k.SheetNames[0]]; return {name: g.suggestedFilename(), f, ws, a: XLSX.utils.sheet_to_json(ws, {header: 1, raw: false, defval: ''})}; };
  const tab = () => p.evaluate(() => { activeTab = 'phone'; group(); }), panel = () => p.locator('#panel-phone').innerText(), names = r => r ? r.a.slice(1).map(x => x[1]).sort().join() : '無', put = (k, v) => p.locator(`[data-phin="${k}"]`).fill(v);
  let r = await dl('#dlHct'); ok('上傳檔只有一個檔、只放沒問題的 2 單', /\.xlsx$/.test(r.name) && names(r) === '測試0,測試3', r.name + names(r));
  ok('提示：6 單沒放進去、去電話檢查填', /6 單資料不齊/.test(p.notes.join()) && /給幾筆就到「電話檢查」填幾筆/.test(p.notes.join()), p.notes.join());
  await tab(); ok('電話、缺地址同一個畫面，共 6 單', /需確認 6/.test(await p.locator('.tab[data-tab="phone"]').innerText()) && await p.locator('[data-phin]').count() === 7, await panel());
  if(process.argv[2]) await p.locator('#panel-phone').screenshot({path: path.join(process.argv[2], 'fix.png')});
  // 廠商先給一部分：1 電話、2 地址、6 只給電話、5 地址不完整
  await put(id(1), '0922-000-001'); await put('a|' + id(2), AD(2)); await put(id(6), '0922000006'); await put('a|' + id(5), '信義路'); await p.click('#phSaveAll'); await w(500);
  let t = await panel(); ok('一次更正：3 單存好，地址不完整的沒存、寫原因、留在格子裡', /更正了 3 單，1 筆沒有存/.test(t) && /要有縣市/.test(t) && await p.locator(`[data-phin="a|${id(5)}"]`).inputValue() === '信義路', t.slice(0, 500));
  r = await dl('#phHct'); ok('一次下載：只有補齊的 2 單（6 還缺地址不放）', names(r) === '測試1,測試2' && r.a.some(x => x[2] === '0922000001') && r.a.some(x => x[3] === AD(2)) && /更正_/.test(r.name) && !/補印/.test(JSON.stringify(r.a)), r && r.name + JSON.stringify(r.a));
  ok('下載過就不再列', await p.locator('#phHct').count() === 0);
  // 給廠商的檔 → 填好傳回
  await tab(); r = await dl('#phVendor'); const h = r.a[0], cP = h.findIndex(x => /正確電話/.test(x)), cA = h.findIndex(x => /正確地址/.test(x)), bg = (i, c) => { const x = r.ws[XLSX.utils.encode_cell({r: i, c})]; return !!(x && x.s && x.s.fgColor && x.s.fgColor.rgb === 'FFF2CC'); }, at = i => r.a.findIndex(x => x[0] === id(i));
  ok('給廠商的檔：剩 4 單，只有要填的格子是黃色', r.a.length === 5 && /電話地址待更正_4單/.test(r.name) && bg(at(4), cP) && !bg(at(4), cA) && bg(at(5), cA) && !bg(at(5), cP), r.name + JSON.stringify(r.a));
  const a = r.a.map(x => [...x]); a[at(4)][cP] = '0922000004'; a[at(5)][cA] = AD(5); a[at(6)][cA] = AD(6); a[at(6)][1] = '別人';
  await p.setInputFiles('#phFile', book(path.join(TMP, '回.xlsx'), [['a', a]])); await w(700); t = await panel();
  ok('上傳：電話、地址都套用；收件人不同的不套用；沒填的寫還沒填', /更正了 2 單，1 單廠商還沒填，1 筆沒有套用/.test(t) && /別人/.test(t) && /還有 2 單要確認/.test(t), t.slice(0, 400));
  // 重新整理、復原
  await w(900); await p.reload(); await w(2200); await tab(); ok('重新整理後地址還在', await p.evaluate(i => state.parsed.orders.get(i).addr, id(5)) === AD(5) && await p.evaluate(() => phoneReady().length) === 2);
  await p.locator(`[data-adundo="${id(5)}"]`).click(); await w(400); ok('可以復原，復原後不會放進下載', await p.evaluate(() => phoneReady().length) === 1 && await p.locator(`[data-phin="a|${id(5)}"]`).count() === 1);
  // 訂單檔補了地址：以檔案為準，已下載過而且一樣的不用補印
  await p.setInputFiles('#replaceFile', book(path.join(TMP, '單2.xlsx'), [['單', [HEAD, ...rows([2, 7])]]])); await w(2200);
  ok('換訂單檔：檔案的地址為準、相同的不叫你補印', await p.evaluate(([a, b]) => { const P = state.parsed.orders, R = phoneReady().map(o => o.id); return !P.get(a).addrFixed && !!P.get(a).addr && !R.includes(a) && R.includes(b); }, [id(2), id(7)]));
  // 待貨檔、便利帶
  await p.locator('#panel-phone').count(); await p.evaluate(i => { addrSet(state.parsed.orders.get(i), '台北市信義區待貨路5號', '手動'); state.seqLock = null; shortSet = new Set(['商品5']); group(); }, id(5)); r = await dl('#dlHeld');
  ok('待貨檔帶補好的地址', !!r && JSON.stringify(r.a).includes('待貨路5號'), r && JSON.stringify(r.a));
  ok('便利帶也套用同一規則', await p.evaluate(i => { $('#carrier').value = 'blt'; group(); return !hctCan(state.parsed.orders.get(i)) && /下載.*待更正檔/.test(phonePanel()); }, id(6)));
  await p.setInputFiles('#file', book(path.join(TMP, '新.xlsx'), [['單', [HEAD, ...rows()]]])); await w(2200); ok('新專案不沿用補過的地址', await p.evaluate(() => Object.keys(state.addrFix).length === 0 && [...state.parsed.orders.values()].filter(addrBad).length === 4));
  ok('沒有頁面錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error('✗ 中斷', e.message); process.exit(1); });
