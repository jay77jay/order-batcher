// v2.14「7-ELEVEN 店到店」要歸 7-11，不是蝦皮；舊專案（沒有 shipV）重開時單序不變。執行：cd tests && node v214.e2e.cjs（訂單是虛構的）
const {open, checker, book, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v214-'));
const H = ['單號', '訂單日期', '收件人', '收件人電話', '收件人地址', '付款方式', '物流方式', '商品編號', '商品名稱', '數量'];
// 7-11 夾在蝦皮中間：分段對不對會影響單序
const S = ['蝦皮_標準配送', '7-ELEVEN 店到店', '蝦皮__隔日到貨', '俬儲宅配', '7-ELEVEN 店到店', '全家店到店', '蝦皮__隔日到貨'];
const rows = S.map((s, i) => ['T' + (i + 1), '2026-12-21', '測試' + i, '091200000' + i, /宅配/.test(s) ? '台北市測試路1號' : '測試門市', '', s, 'SKU' + i, '品項' + i, 1]);
(async () => {
  const T = await open(), {ok, end} = checker(), page = await T.ob();
  const ev = (f, a) => page.evaluate(f, a);
  const names = () => ev(() => Object.fromEntries([...state.result.orders.values()].map(o => [o.id, o.shipName])));
  const seqs = () => ev(() => [...state.result.orders.values()].sort((a, b) => a.seq - b.seq).map(o => o.id).join());
  const want = {T1: '蝦皮店到店', T2: '7-11', T3: '蝦皮店到店', T4: '俬儲宅配', T5: '7-11', T6: '全家', T7: '蝦皮店到店'};
  const same = n => Object.keys(want).every(k => n[k] === want[k]);
  await page.setInputFiles('#file', book(path.join(TMP, 'v214.xlsx'), [['訂單', [H, ...rows]]]));
  await page.waitForFunction(() => state.result, null, {timeout: 60000}); await page.waitForTimeout(800);
  await ev(() => { $('#carrierSplit').checked = true; group(); });
  let n = await names(); ok('物流名稱正確', same(n), JSON.stringify(n));
  ok('7-11、全家上傳檔按鈕出現', await ev(() => !$('#dlSev').hidden && !$('#dlFam').hidden));
  const keys = await ev(() => state.carrierKeys.join()); ok('依物流分段：7-11、全家自成一段', keys === '蝦皮店到店,7-11,俬儲宅配,全家', keys);
  const s1 = await seqs();
  await ev(async () => { await saveProjectNow(); await openProject(await dbGet(state.projectId)); }); await page.waitForTimeout(500);
  ok('新專案存檔重開：單序不變', await seqs() === s1 && await ev(() => state.shipV) === 1);
  // 舊專案：拿掉 shipV。舊版會把 7-11、全家跟蝦皮排在同一段
  await ev(async () => { const r = await dbGet(state.projectId); delete r.shipV; clearTimeout(saveTimer); savePending = false;
    const d = await db(); await new Promise((res, rej) => { const tx = d.transaction(DB_STORE, 'readwrite'); tx.objectStore(DB_STORE).put(r); tx.oncomplete = res; tx.onerror = rej; });   // 要真的存進資料庫，不然 staleCheck 會載回有 shipV 的那份
    await openProject(r); }); await page.waitForTimeout(500);
  const k2 = await ev(() => state.carrierKeys.join()); ok('舊專案：分段照舊', k2 === '蝦皮店到店,俬儲宅配', k2);
  n = await names(); ok('舊專案：物流名稱有更正', same(n), JSON.stringify(n));
  const old = await seqs();
  // 用舊版的判斷重排一次，單序要一模一樣
  await ev(() => { const f = shipGroup; shipGroup = v => /店到店/.test(v) ? '蝦皮店到店' : f(v); group(); });
  ok('舊專案：單序跟舊版一樣', await seqs() === old, old);
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
