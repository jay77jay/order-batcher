// v1.97～1.98：電話待更正檔給廠商、逐筆更正、上傳更正檔；電話有問題的照樣先印單、貼資料不齊貼紙，更正後單獨補印。執行：node phone.e2e.cjs
// 只看畫面上的字與下載的檔案；期望值寫死，全部假資料。
const {open, checker, book, XLSX, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'ph-'));
const H = ['單號','訂單日期','收件人','收件人電話','收件人地址','超商名稱','物流方式','訂單備註','商品編號','商品名稱','數量'];
const row = (id, n, ph) => [id, '2026-12-10', n, ph, `台北市中正區測試路${id.slice(-2)}號`, '', '宅配', '', 'UE54', '測試組合', 1];
const ID = i => '29120912364160' + String(i).padStart(2, '0');   // 16 碼
const file = (n, rows, head = H) => book(path.join(TMP, n), [['工作表1', [head, ...rows]]]);
const SRC = [row(ID(1), '甲1', '0912100001'), row(ID(2), '甲2', '甲2'), row(ID(3), '甲3', '13100000000'), row(ID(4), '甲4', '09100000300'), row(ID(5), '甲5', '0072200000'), row(ID(6), '甲6', '912100006'), row(ID(7), '甲7', '')];
(async () => {
  const T = await open(), {ok, end} = checker(), page = await T.ob();
  const load = async f => { await page.setInputFiles('#file', f); await page.waitForTimeout(1800); };
  const set = (k, v) => page.evaluate(([k, v]) => { $(k).value = v; $(k).dispatchEvent(new Event('input', {bubbles: true})); $(k).dispatchEvent(new Event('change', {bubbles: true})); }, [k, v]);
  const dl = async sel => { let g = null; const h = d => { g = d; }; page.on('download', h); page.notes.length = 0; await page.evaluate(s => document.querySelector(s).click(), sel); for(let i = 0; i < 25 && !g; i++) await page.waitForTimeout(100); await page.waitForTimeout(500); page.off('download', h);
    if(!g) return null; const f = path.join(TMP, Date.now() + '_' + g.suggestedFilename()); await g.saveAs(f); const w = XLSX.readFile(f, {cellStyles: true, cellNF: true}), ws = w.Sheets[w.SheetNames[0]]; return {name: g.suggestedFilename(), f, ws, a: XLSX.utils.sheet_to_json(ws, {header: 1, raw: false, defval: ''})}; };
  const panel = () => page.locator('#panel-phone').innerText();
  const tab = () => page.evaluate(() => { activeTab = 'phone'; group(); });
  const up = async f => { await page.setInputFiles('#phFile', f); await page.waitForTimeout(900); };
  const ph = i => page.evaluate(id => state.result.orders.get(id).phone, ID(i));
  const hct = r => r ? r.a.slice(1).map(x => `${x[0]}:${x[1]}:${x[2]}`).join() : '';

  await load(file('測試單.xlsx', SRC)); await set('#sender', '測試'); await page.waitForTimeout(400); await tab();
  ok('一開始 5 單要確認', /需確認 5/.test(await page.locator('.tab[data-tab="phone"]').innerText()));
  let v = await dl('#phVendor');
  ok('廠商檔：只有要確認的 5 單，檔名看得出來', v.a.length === 6 && /電話待更正_5單/.test(v.name), v.name);
  ok('廠商檔：有訂單編號、收件人、原本電話、問題、正確電話空格', v.a[0].join().includes('訂單編號') && /正確電話/.test(v.a[0].join()) && v.a.some(r => r.includes(ID(4)) && r.includes('09100000300') && /位數/.test(r.join())), JSON.stringify(v.a.slice(0, 3)));
  const cc = v.a[0].findIndex(h => /正確電話/.test(h)), at = (r, c) => v.ws[XLSX.utils.encode_cell({r, c})];
  ok('正確電話欄是文字格式（0 不會不見）', at(1, cc) && at(1, cc).z === '@', JSON.stringify(at(1, cc)));

  // 逐筆：打錯會擋、別列打到一半的不會不見
  const inp = i => page.locator(`[data-phin="${ID(i)}"]`), sv = i => page.locator(`[data-phsave="${ID(i)}"]`);
  await inp(3).fill('0912'); await sv(3).click(); await page.waitForTimeout(300);
  ok('逐筆：位數不對不會存，說明原因', await ph(3) === '13100000000' && /位數/.test(await panel()));
  await inp(5).fill('09221'); await inp(2).fill('0922-000-002'); await inp(2).press('Enter'); await page.waitForTimeout(500);
  ok('逐筆：更正後去符號', await ph(2) === '0922000002'); ok('別列打到一半的還在', await inp(5).inputValue() === '09221');
  ok('剩 4 單', /需確認 4/.test(await page.locator('.tab[data-tab="phone"]').innerText()));

  // 還沒更正的照樣放進新竹檔，備註標出來
  const rm = r => r.a.slice(1).map(x => `${x[0]}:${/^【電話待更正】/.test(x[4]) ? '待' : /^【補印】/.test(x[4]) ? '補' : '-'}`).join();
  ok('還沒下載過主檔：不用單獨補印', await page.locator('#phHct').count() === 0);
  let r = await dl('#dlHct'); ok('新竹檔：7 單全部都在，先印單', r.a.length === 8, hct(r)); ok('電話有問題的 4 單備註開頭標【電話待更正】', rm(r) === '1:-,2:-,3:待,4:待,5:待,6:-,7:待', rm(r));
  ok('有說是哪幾單、要貼貼紙', /單序 3、4、5、7/.test(page.notes.join()) && /貼紙/.test(page.notes.join()), page.notes.join());
  await tab(); { let g = null; const h = d => { g = d; }; page.on('download', h); await page.click('#phStick'); for(let i = 0; i < 60 && !g; i++) await page.waitForTimeout(100); page.off('download', h);
    const f = path.join(TMP, 's.pdf'); await g.saveAs(f); const d = await require('pdf-lib').PDFDocument.load(fs.readFileSync(f)); ok('資料不齊貼紙 4 張', d.getPageCount() === 4 && /資料不齊貼紙_4張/.test(g.suggestedFilename()), g.suggestedFilename()); }

  // 廠商回傳：少量、部分填、填錯、找不到、收件人不同
  await tab(); const back = XLSX.readFile(v.f), bw = back.Sheets[back.SheetNames[0]], a = XLSX.utils.sheet_to_json(bw, {header: 1, raw: false, defval: ''});
  a.slice(1).forEach(x => { if(x.includes(ID(3))) x[cc] = '0933000003'; if(x.includes(ID(4))) x[cc] = '12345'; });
  a.push(a[1].map((_, c) => c === a[0].indexOf('訂單編號') ? 'ZZ404' : c === cc ? '0912999999' : '')); const idc = a[0].indexOf('訂單編號'), nc = a[0].indexOf('收件人');
  await up(file('回傳1.xlsx', a.slice(1), a[0])); let t = await panel();
  ok('上傳：填好的更正', await ph(3) === '0933000003'); ok('上傳：號碼不對的不套用，列出來', await ph(4) === '09100000300' && /12345/.test(t), t.slice(0, 600));
  ok('上傳：找不到的列出來', /ZZ404/.test(t)); ok('上傳：還沒填的不動', await ph(5) === '0072200000');

  r = await dl('#phHct'); ok('更正好的單獨補印，單序不變、備註標【補印】', hct(r) === '3:甲3:0933000003' && rm(r) === '3:補', hct(r) + rm(r)); ok('下載前提醒先刪掉舊的', /刪掉/.test(page.notes.join()), page.notes.join()); ok('列出要找哪個包裹換貼', /第 3 單 甲3/.test(await panel()));
  ok('下載過就不再放第二次', await page.locator('#phHct').count() === 0);

  // 編號存成數字、尾數可能變成別人的：沒有收件人可核對就不套用
  await up(file('數字編號.xlsx', [[Number(ID(5)), '0922000005']], ['訂單編號', '手機'])); ok('編號被存成數字又沒有收件人：不套用，說明原因', await ph(5) === '0072200000' && /存成數字/.test(await panel()));
  await up(file('數字編號2.xlsx', [[Number(ID(4)), '甲5', '0072200000', '0922000009']], ['訂單編號', '收件人', '原本電話', '正確電話'])); ok('尾數變成別人的編號：用收件人＋原本電話找回來', await ph(5) === '0922000009' && await ph(4) === '09100000300'); await page.locator(`[data-phundo="${ID(5)}"]`).click(); await page.waitForTimeout(400);
  // 廠商自己的格式：只有訂單編號＋電話，電話少 0
  await up(file('廠商自己的.xlsx', [[ID(5), 922000005]], ['訂單編號', '手機'])); ok('廠商自己的格式也讀得到', await ph(5) === '0922000005', await ph(5));
  await up(file('名字不同.xlsx', [[ID(4), '別人', '0922000004']], ['訂單編號', '收件人', '正確電話'])); ok('收件人不同不套用', await ph(4) === '09100000300' && /別人/.test(await panel()));
  await up(file('重複.xlsx', [[ID(4), '0922000004'], [ID(4), '0922000044']], ['訂單編號', '正確電話'])); ok('同一單兩個號碼不套用', await ph(4) === '09100000300');
  await up(file('亂檔.xlsx', [['x', 'y']], ['A', 'B'])); ok('讀不懂的檔說明原因', /找不到/.test(await panel()));
  await up(file('正常單改.xlsx', [[ID(1), '0955000001']], ['訂單編號', '手機'])); ok('沒問題的單不會被一般電話欄蓋掉', await ph(1) === '0912100001');

  // 照用、空白不能照用、重新整理、復原
  ok('空白電話沒有照用', await page.locator(`[data-phkeep="${ID(7)}"]`).count() === 0);
  await page.locator(`[data-phkeep="${ID(4)}"]`).click(); await page.waitForTimeout(400); ok('照原號碼用：不再要確認', /需確認 1/.test(await page.locator('.tab[data-tab="phone"]').innerText()));
  await page.waitForTimeout(900); await page.reload(); await page.waitForTimeout(2500); ok('重新整理後更正還在', await ph(3) === '0933000003' && await ph(5) === '0922000005'); await tab();
  r = await dl('#phHct'); ok('照原號碼用的不用補印，只補 5', hct(r) === '5:甲5:0922000005', hct(r));
  await page.locator(`[data-phundo="${ID(5)}"]`).click(); await page.waitForTimeout(400); ok('可以復原', await ph(5) === '0072200000');
  await page.screenshot({path: path.join(TMP, 'p.png'), fullPage: true});

  // 待貨檔（原格式）帶更正後的電話；新專案不會沿用
  const held = await page.evaluate(id => { state.seqLock = null; availMap = {}; shortSet = new Set(['測試組合']); group(); return state.result.held.length; }, 0); r = await dl('#dlHeld');
  ok('待貨檔帶更正後的電話', held === 7 && r.a.some(x => x.includes('0933000003')) && !r.a.some(x => x.includes('13100000000')), JSON.stringify(r && r.a.slice(0, 4)));
  await load(file('另一份.xlsx', SRC)); ok('新專案不沿用更正', await ph(3) === '13100000000');
  const ID2 = i => ID(i).replace('2912', '2812'); await load(file('第三份.xlsx', SRC.map(r => [r[0].replace('2912', '2812'), ...r.slice(1)])));
  // 改版前已鎖單序的專案：更正後也能單獨下載，並提醒可能已上傳過
  await set('#sender', '測試'); await dl('#dlHct'); await page.waitForTimeout(1000); await page.evaluate(async () => { const r = await dbGet(state.projectId); delete r.phoneFix; delete r.hctSkip; await dbPut(r); await openProject(await dbGet(r.id)); }); await page.waitForTimeout(1500); await tab();
  await page.locator(`[data-phin="${ID2(3)}"]`).fill('0933000003'); await page.locator(`[data-phsave="${ID2(3)}"]`).click(); await page.waitForTimeout(400); r = await dl('#phHct'); ok('舊專案也能用，會提醒可能上傳過', hct(r) === '3:甲3:0933000003' && /放進新竹上傳檔過/.test(page.notes.join()), hct(r) + page.notes.join());
  // 今天用 v1.97 下載過（有問題的沒放進去）：還沒更正也能補下載先印單
  await page.evaluate(id => { state.hctSkip = {[id]: 1}; group(); }, ID2(4)); r = await dl('#phHct'); ok('v1.97 漏放的單可以補下載', hct(r) === '4:甲4:09100000300' && rm(r) === '4:待', hct(r) + rm(r));
  ok('沒有頁面錯誤', !T.errs.length, T.errs.join('\n')); console.log('圖', TMP);
  await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
