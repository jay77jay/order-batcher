// v2.22 現場領取分箱：沒有地址的單不是「資料不齊」，不建換補貨案件、不進新竹上傳檔；有地址的單照舊。執行：node v222.e2e.cjs
const {open, checker, book, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v222-'));
const H = ['訂單編號', '會員帳號', '票種名稱', '票卷型態', '會員姓名', '郵寄收件人', '郵寄收件人電話', '郵寄地址'];
(async () => {
  const T = await open(), {ok, end} = checker(); let g = 0;
  // full＝前幾單有完整收件資料（宅配），其餘郵寄欄空白（現場領取）
  const start = async (box, full = 0) => { const k = ++g, rows = Array.from({length: 12}, (_, i) => [`26121${k}10${String(10000000 + i)}`, `09${k}2${String(100000 + i)}`, '（39）毛巾', '有效票', '測試客' + '甲乙丙丁戊己庚辛壬癸子丑'[i], ...(i < full ? ['收件' + '甲乙丙丁戊己庚辛壬'[i], `09${k}8${String(100000 + i)}`, `台北市測試路${i + 1}號`] : ['', '', ''])]);
    const p = await T.ob(); await p.setInputFiles('#file', book(path.join(TMP, `檔${k}.xlsx`), [['單', [H, ...rows]]])); await p.waitForFunction(() => state.result && state.projectId); await p.waitForTimeout(1300);
    await p.evaluate(box => { setMode('project', true); document.querySelector('input[name="outSys"][value="sg"]').click(); $('#sender').value = '測'; if(box){ $('#sceneBox').checked || $('#sceneBox').click(); const c = $('#boxOn'); c.checked = true; c.dispatchEvent(new Event('change', {bubbles: true})); } if(box === false){ const c = $('#boxOn'); c.checked = false; c.dispatchEvent(new Event('change', {bubbles: true})); } group(); }, box); await p.waitForTimeout(300); return p; };
  const cases = (p) => p.evaluate(() => Object.keys(state.asSent || {}).filter(k => k.startsWith('ob|')).length);
  const inbox = p => p.evaluate(() => new Promise(r => { const q = indexedDB.open('ezfun_aftersales'); q.onsuccess = () => { const d = q.result; if(!d.objectStoreNames.contains('kv')){ d.close(); return r(0); } const a = d.transaction('kv').objectStore('kv').getAllKeys(); a.onsuccess = () => { d.close(); r(a.result.filter(k => String(k).startsWith('inbox:')).length); }; }; }));
  const lock = async p => { await p.evaluate(() => $('#lockNow').click()); await p.waitForTimeout(1500); };
  const chk = p => p.evaluate(() => ($('#checklist') || {}).innerText || '');
  const map = (p, id, t) => p.evaluate(([id, t]) => { const s = document.getElementById(id); s.value = [...s.options].find(o => o.text.includes(t)).value; s.dispatchEvent(new Event('change', {bubbles: true})); }, [id, t]);

  let p = await start(true), t = await chk(p);
  ok('現場領取：沒有「資料不齊」「缺少地址」提醒', !/資料不齊|缺少[^：]*地址|待更正/.test(t), t);
  ok('姓名、電話空白：紅字說要改對應到哪一欄', /現場領取[\s\S]*沒有姓名[\s\S]*會員姓名[\s\S]*會員帳號/.test(t), t);
  await lock(p); ok('鎖定後不建換補貨案件', await cases(p) === 0 && await inbox(p) === 0, `${await cases(p)}／${await inbox(p)}`);
  p.notes.length = 0; await p.evaluate(() => $('#dlHct').click()); await p.waitForTimeout(400);
  ok('按新竹上傳檔：說明是現場領取、不是超商單', /現場領取/.test(p.notes.join()) && !/超商/.test(p.notes.join()) && /現場領取/.test(await p.evaluate(() => $('#hctNone').textContent)), p.notes.join());
  await map(p, 'map-name', '會員姓名'); await map(p, 'map-phone', '會員帳號'); await p.waitForTimeout(400); t = await chk(p);
  ok('改好對應：紅字消失、地址欄不用改', !/沒有姓名|沒有電話|資料不齊/.test(t) && await p.evaluate(() => state.map.addr >= 0 && [...state.result.orders.values()].every(o => o.name && o.phone)), t); await p.close();

  p = await start(true, 3); t = await chk(p); ok('混到宅配單：提醒有幾單沒地址、當成現場領取', /9 單沒有地址[\s\S]*現場領取/.test(t), t);
  await lock(p); ok('混單：宅配的 3 單照樣能放上傳檔、沒有建案件', await cases(p) === 0 && await p.evaluate(() => !noHomeUpload() && [...state.result.orders.values()].filter(homeUpload).length === 3)); await p.close();

  p = await start(null, 9); t = await chk(p); ok('寄送專案忘了關分箱（沿用上次）：缺地址的 3 單照舊算資料不齊', await p.evaluate(() => boxOn()) && /資料不齊[\s\S]*3 單/.test(t) && !/當成現場領取/.test(t), t);
  await p.evaluate(() => { state.wbBy = 'us'; }); await lock(p); ok('寄送專案忘了關分箱：照舊建 3 件', await cases(p) === 3, await cases(p)); await p.close();

  p = await start(false, 3); t = await chk(p); ok('沒開分箱：缺地址照舊算資料不齊', /資料不齊[\s\S]*9 單/.test(t), t);
  await p.evaluate(() => { state.wbBy = 'us'; }); await lock(p); ok('沒開分箱：照舊建案件', await cases(p) === 9 && await inbox(p) === 12, `${await cases(p)}／${await inbox(p)}`);
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
