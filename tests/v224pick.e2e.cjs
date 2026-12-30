// v2.24 客人自取／面交：先問、按了才放行、只影響那一張。執行：node v224pick.e2e.cjs（REAL=實際檔案路徑，可不給；實際檔案有個資，不進 repo）
const {open, checker, book, path, fs, XLSX, NM} = require('./lib.cjs');
const JSZip = require(path.join(NM, 'jszip'));
// 下載的是單一 Excel 或一包 ZIP（依批次分檔）：全部的列接起來
const rowsOf = async (d, f) => { await d.saveAs(f); const b = fs.readFileSync(f), one = x => { const w = XLSX.read(x, {type: 'buffer'}); return XLSX.utils.sheet_to_json(w.Sheets[w.SheetNames[0]]); };
  if(!/\.zip$/i.test(d.suggestedFilename())) return one(b); const z = await JSZip.loadAsync(b), out = []; for(const n of Object.keys(z.files)) out.push(...one(await z.files[n].async('nodebuffer'))); return out; };
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v224p-'));
const H = ['單號', '收件人', '收件人電話', '收件人地址', '物流方式', '商品編號', '商品名稱', '數量', '寄件人', '訂單備註'];
const home = (id, n, note = '') => [id, '測試' + n, '09' + String(12340000 + n), '新北市汐止區大同路' + n + '號', '新竹物流', 'S1', '杯', 1, '測試廠商', note];
(async () => {
  const T = await open(), {ok, end} = checker(); let g = 0;
  const imp = async (rows, p) => { const nm = '檔' + (++g); p = p || await T.ob(); await p.setInputFiles('#file', book(path.join(TMP, nm + '.xlsx'), [['單', [H, ...rows]]]));
    await p.waitForFunction(nm => state.projectName === nm && state.result && !importing && !busyN, nm); await p.waitForTimeout(900); await p.evaluate(() => document.querySelector('input[name="outSys"][value="sg"]').click()); p.notes.length = 0; return p; };
  const sg = p => p.evaluate(() => sgOrders().map(o => o.id).join()), txt = p => p.evaluate(() => ($('#pickBox') || {}).innerText || ''), ck = p => p.evaluate(() => ($('#checklist') || {}).innerText || '');
  const hct = p => p.evaluate(() => [...state.result.orders.values()].filter(o => homeUpload(o) && !addrBad(o)).map(o => o.id).join());
  const cases = p => p.evaluate(() => Object.keys(state.asSent || {}).filter(k => k.startsWith('ob|')).length);
  const ans = async (p, id, v) => { await p.click(`[data-pickid="${id}"][data-pick="${v}"]`); await p.waitForTimeout(150); };
  const dl = async (p, id) => { const w = p.waitForEvent('download', {timeout: 5000}).catch(() => null); await p.evaluate(id => $(id).click(), id); return w; };

  // 混單：Z1 自取寫在寄件人欄（家物市的寫法）、Z2 物流方式寫面交、Z3 宅配、Z4 缺地址沒寫自取
  let p = await imp([['Z1', '王自來', '', '', '', 'S1', '杯', 2, '自取', '剩3'], ['Z2', '林面交', '', '', '面交', 'S1', '杯', 1, '', ''], home('Z3', 3), ['Z4', '陳缺址', '0912345678', '', '新竹物流', 'S1', '杯', 1, '測試廠商', '']]);
  let t = await txt(p); ok('最上面問 2 單，寫出是哪一欄寫的', /有 2 單看起來/.test(t) && /「寄件人」欄寫「自取」/.test(t) && /「物流方式」欄寫「面交」/.test(t), t);
  ok('還沒選：先不放進 SG', await sg(p) === 'Z3', await sg(p)); ok('檢查清單 🔴 有列', /2 單看起來是客人自取/.test(await ck(p)));
  ok('寄件人不會變成「自取」', await p.evaluate(() => $('#sender').value === '測試廠商' && [...state.result.orders.values()].every(o => o.sender !== '自取')));
  let d = await dl(p, '#dlSg'); ok('沒選就下載出庫單：擋下並說明', !d && /先在最上面選/.test(p.notes.join()), p.notes.join()); d = await dl(p, '#dlHct'); ok('沒選就下載新竹檔：擋下', !d);
  await ans(p, 'Z1', 'y'); await ans(p, 'Z2', 'n');
  ok('選「是」只放行那一張；選「不是」照舊擋', await sg(p) === 'Z1,Z3', await sg(p)); ok('自取不進新竹上傳檔、宅配地址還在', await hct(p) === 'Z3' && await p.evaluate(() => /大同路3號/.test(state.result.orders.get('Z3').addr)), await hct(p));
  ok('自取不算資料不齊、不用確認電話', await p.evaluate(() => !cvsBadMap().has('Z1') && !phoneBad(state.result.orders.get('Z1')) && cvsBadMap().has('Z2') && cvsBadMap().has('Z4')));
  ok('配送方式統計、作業表寫客人自取', await p.evaluate(() => { const b = buildTables(); return b.shipT.some(r => r[0] === '客人自取' && r[1] === 1) && JSON.stringify([b.looseT, b.detail]).includes('客人自取，不用貼託運單'); }));
  await p.evaluate(() => { document.querySelector('#pickBox details[data-nm]').open = true; }); ok('沒寫自取的缺地址單也能標', await p.locator('[data-pickid="Z4"][data-pick="y"]').isVisible()); await ans(p, 'Z4', 'y'); ok('標了就放行', await sg(p) === 'Z1,Z3,Z4', await sg(p));
  await p.evaluate(() => { document.querySelectorAll('#pickBox details').forEach(x => x.open = true); }); await ans(p, 'Z4', ''); ok('可以取消', await sg(p) === 'Z1,Z3', await sg(p));
  if(process.env.SHOT){ await p.evaluate(() => scrollTo(0, 0)); await p.screenshot({path: process.env.SHOT}); }
  p.notes.length = 0; d = await dl(p, '#dlSg'); ok('下載 SG 出庫單成功', !!d, p.notes.join()); if(d){ const a = await rowsOf(d, path.join(TMP, 'sg.bin'));
    ok('出庫單內容：王自來 2 個、測試3 1 個，沒有缺地址的', a.length === 2 && JSON.stringify(a).includes('王自來') && !JSON.stringify(a).includes('陳缺址') && +a.find(r => JSON.stringify(r).includes('王自來'))['商品數量'] === 2, JSON.stringify(a)); }
  await p.evaluate(() => { state.wbBy = 'us'; $('#lockNow').click(); }); await p.waitForTimeout(1500); ok('換補貨：只有 Z2、Z4 建案件，自取不建', await cases(p) === 2, await cases(p));
  await p.evaluate(() => saveProjectNow()); await p.reload(); await p.waitForFunction(() => state.result && !busyN); ok('重新整理後還記得', /客人自取 1 單/.test(await txt(p)) && await p.evaluate(() => isSelf(state.result.orders.get('Z1'))));
  // 下一個檔：同樣單號、不同人，不沿用
  p = await imp([['Z1', '別人', '', '', '', 'S1', '杯', 1, '自取', ''], home('Z3', 9)], p); ok('下一個檔重新問、地址欄對應沒變', /有 1 單看起來/.test(await txt(p)) && await hct(p) === 'Z3' && await p.evaluate(() => state.map.addr >= 0)); 
  await ans(p, 'Z1', 'y'); ok('客人後來補了地址：之前的確認作廢', await p.evaluate(() => { const o = state.result.orders.get('Z1'), a = o.addr; o.addr = '台北市中正區1號'; const r = !isSelf(o) && homeUpload(o); o.addr = a; return r && isSelf(o); })); await p.close();
  // 不誤問
  p = await imp([home('Q1', 1, '請放管理室'), home('Q2', 2, '客人不自取，要寄送'), ['Q3', '超商', '0912345678', '', '全家超商自取', 'S1', '杯', 1, '', '']]); ok('不自取、超商自取：不問', !/看起來是客人自取/.test(await txt(p)), await txt(p)); await p.close();
  p = await imp([home('R1', 1, '改自取'), home('R2', 2, '面交')]); ok('有地址但備註寫自取：會問、並提醒有地址', /這張有填地址/.test(await txt(p))); await p.click('[data-pickall="n"]'); await p.waitForTimeout(200); ok('全部都要寄送：照舊進新竹檔', await hct(p) === 'R1,R2' && await sg(p) === 'R1,R2' && !/看起來/.test(await txt(p))); await p.close();
  p = await imp([['Y1', '甲', '', '', '自取', 'S1', '杯', 1, '', ''], ['Y2', '乙', '', '', '自取', 'S2', '碗', 1, '', '']]); await p.click('[data-pickall="y"]'); await p.waitForTimeout(200); ok('整份都是自取：全部放行，新竹按鈕說明不用上傳', await sg(p) === 'Y1,Y2' && /客人自取不用寄送/.test(await p.evaluate(() => $('#hctNone').textContent)));
  await p.close();
  if(process.env.REAL){ p = await T.ob(); await p.setInputFiles('#file', process.env.REAL); await p.waitForFunction(() => state.result && !importing && !busyN); await p.waitForTimeout(900); await p.evaluate(() => document.querySelector('input[name="outSys"][value="sg"]').click());
    const n = await p.evaluate(() => state.parsed.orders.size), asks = await p.evaluate(() => pickAsks().length), before = (await sg(p)).split(',').filter(Boolean).length; console.log(`   實際檔案：${n} 單、問 ${asks} 單、選之前可進 SG ${before} 單，寄件人「${await p.evaluate(() => $('#sender').value)}」`);
    if(process.env.SHOT2) await p.screenshot({path: process.env.SHOT2});
    await p.evaluate(() => pickSet(pickAsks().map(o => o.id), 'y')); p.notes.length = 0; d = await dl(p, '#dlSg'); const a = d ? await rowsOf(d, path.join(TMP, 'real.bin')) : [];
    const src = XLSX.utils.sheet_to_json(XLSX.readFile(process.env.REAL).Sheets['工作表1']).filter(r => r['商品編號']); const sum = (x, k) => x.reduce((t, r) => t + (+r[k] || 0), 0);
    console.log(`   出庫單 ${a.length} 列、${sum(a, '商品數量')} 件；原檔 ${src.length} 列、${sum(src, '數量')} 件；配送方式「${[...new Set(a.map(r => r['配送方式']))]}」`); ok('實際檔案：按「是」就能下載，品項與件數一致', asks === n && !before && a.length === src.length && sum(a, '商品數量') === sum(src, '數量'), p.notes.join()); }
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
