// v2.15 換貨（來回件）、僅收件（退貨派遣）的判別。執行：cd tests && node v215rt.e2e.cjs（訂單是虛構的）
const {open, checker, book, XLSX, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v215rt-'));
const H = ['單號', '訂單日期', '收件人', '收件人電話', '收件人地址', '物流方式', '訂單備註', '商品編號', '商品名稱', '數量'];
const r = (id, n, note = '', ship = '宅配') => [id, '2026-12-10', n, '09' + String(10000000 + [...id].reduce((a, c) => a * 7 + c.charCodeAt(0), 0) % 89999999), '台北市測試路' + n + '號', ship, note, 'S1', '書', 1];
(async () => {
  const T = await open(), {ok, end} = checker(), page = await T.ob(), ev = (f, a) => page.evaluate(f, a);
  const load = async (n, sheets) => { await page.setInputFiles('#file', book(path.join(TMP, n), sheets.map(([s, rows]) => [s, [H, ...rows]]))); await page.waitForTimeout(2300); await ev(() => { $('#sender').value = '測試'; $('#sender').dispatchEvent(new Event('input', {bubbles: true})); group(); }); };
  const box = s => page.locator(s).innerText().catch(() => '');
  const st = () => ev(() => Object.fromEntries([...state.result.orders.values()].map(o => [o.id, (o.rt || '-') + (o.held ? '/擋' : '/出')])));
  const pick = async (sel, id, v) => { await page.locator(`${sel}[data-id="${id}"]`).selectOption(v); await page.waitForTimeout(500); };
  const hct = async () => { page.notes.length = 0; const [d] = await Promise.all([page.waitForEvent('download'), ev(() => document.querySelector('#dlHct').click())]); const f = path.join(TMP, Date.now() + '.xlsx'); await d.saveAs(f); await page.waitForTimeout(600);
    const W = XLSX.read(fs.readFileSync(f)); return Object.fromEntries(XLSX.utils.sheet_to_json(W.Sheets[W.SheetNames[0]], {header: 1, defval: ''}).slice(1).map(x => [x[1], x[4]])); };
  await load('原專案.xlsx', [['宅配', [r('P001', '甲一'), r('P002', '甲二'), r('P003', '甲三'), r('P004', '甲四')]]]); await hct();
  await load('補寄.xlsx', [['宅配_未寄', [r('N1', '乙一'), r('P003', '甲三'), r('P004', '甲四'), r('N2', '乙二', '商品瑕疵要換貨'), r('N3', '乙三', '本商品不可換貨'), r('N4', '乙四', '來回件'), r('N5來', '乙五'), r('N6', '乙六', '請換貨', '7-11'), r('N7', '乙七', '更換地址')]], ['上門換件_未寄', [r('P001', '甲一', '請小心包')]], ['上門僅收件_未寄', [r('P002', '甲二')]]]);
  let s = await st(); const W = {N1: '-/出', N3: '-/出', N7: '-/出', P001: 'swap/出', N4: 'swap/出', 'N5來': 'swap/出', P002: 'pick/擋', N2: '-/擋', N6: '-/擋', P003: '-/擋', P004: '-/擋'};
  ok('各種線索判別正確', Object.keys(W).every(k => s[k] === W[k]), JSON.stringify(s));
  let t = await box('#rtBox'); ok('列出件數和判別依據', /來回件 3 單・只收回 1 單/.test(t) && /2 單要選/.test(t) && /分頁「上門換件_未寄」/.test(t), t);
  ok('不寄的換件、收件單不在「以前出過貨」重複列', !/P001|P002/.test(await box('#dupBox')) && /P003/.test(await box('#dupBox')));
  ok('超商單不給選來回件', await page.locator('[data-rtdec][data-id="N6"] option[value="swap"]').count() === 0);
  await pick('[data-rtdec]', 'N2', 'swap'); await pick('[data-rtdec]', 'N6', 'new'); await pick('[data-dupdec]', 'P003', 'swap'); await pick('[data-dupdec]', 'P004', 'pick');
  s = await st(); ok('人工選完：照選的處理', s.N2 === 'swap/出' && s.N6 === '-/出' && s.P003 === 'swap/出' && s.P004 === 'pick/擋', JSON.stringify(s));
  // 從新竹查詢單號檔找貨號：同一張單兩筆取最新
  const q = path.join(TMP, 'q.xlsx'); book(q, [['工作表1', [['建單時間', '發送人名稱', '訂單號碼', '', '收貨人', '十碼貨號'], ['2026-12-07 11:31:11', '測', 2, 'P002', '甲二', '3800000011'], [46365.48, '測', 2, 'P002', '甲二', 3800000022], ['2026-12-07 11:31:11', '測', 9, 'ZZZ', '別人', '1111111111']]]]);
  await page.setInputFiles('#rtFile', q); await page.waitForTimeout(700);
  ok('自動帶入查貨號碼和發送日', await page.locator('[data-rttrk][data-id="P002"]').inputValue() === '3800000022' && /2026-12-09/.test(await box('#rtBox')) && page.notes.some(n => /找到 1 單/.test(n) && /P004/.test(n)), page.notes.join());
  await page.locator('[data-rtdone][data-id="P002"]').check(); await page.waitForTimeout(400);
  const m = await hct();
  ok('來回件在備註最前面', ['甲一', '甲三', '乙二', '乙四', '乙五'].every(n => /^來回件 /.test(m[n] || '')), JSON.stringify(m)); ok('一般單沒有來回件', ['乙一', '乙三', '乙七'].every(n => m[n] && !/^來回件/.test(m[n])));
  ok('備註只寫來回件的不重複', (m['乙四'].match(/來回件/g) || []).length === 1, m['乙四']); ok('只收件的不在上傳檔', !m['甲二'] && !m['甲四']);
  ok('出庫單也沒有只收件的', await ev(() => !sgScoped().some(o => o.rt === 'pick')));
  await pick('[data-rtdec]', 'P001', 'new'); ok('下載後改不動，會說明原因', (await st()).P001 === 'swap/出' && page.notes.some(n => /已經鎖定/.test(n)), page.notes.join());
  await ev(async () => { await saveProjectNow(); await openProject(await dbGet(state.projectId)); }); await page.waitForTimeout(1500); s = await st();
  ok('存檔重開：判別、貨號、已派遣都在', s.P003 === 'swap/出' && s.P002 === 'pick/擋' && await page.locator('[data-rtdone][data-id="P002"]').isChecked() && await page.locator('[data-rttrk][data-id="P002"]').inputValue() === '3800000022', JSON.stringify(s));
  // 隔天又給同一張換件單：不可以自動再寄一次
  await load('隔天.xlsx', [['上門換件', [r('P001', '甲一')]], ['宅配', [r('M1', '丙一')]]]); s = await st(); t = await box('#rtBox');
  ok('同一張換件單又給一次：要人選，並寫出以前那份', s.P001 === '-/擋' && /補寄.*已經處理過/.test(t), JSON.stringify(s) + t);
  await load('單頁換貨.xlsx', [['換貨', [r('K1', '丁一')]]]); ok('只有一個分頁也認得分頁名稱', (await st()).K1 === 'swap/出');
  await load('一般.xlsx', [['宅配', [r('G1', '戊一'), r('G2', '戊二')]]]); ok('沒有換貨的檔案：不出現這一塊', await page.locator('#rtBox').count() === 0);
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
