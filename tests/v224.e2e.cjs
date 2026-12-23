// v2.24 載入中提示：匯入、開頁、切換專案時要看得到，做完要消失，問問題之前要先關。執行：node v224.e2e.cjs
const {open, checker, book, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v224-'));
const H = ['訂單編號', '收件人', '收件人電話', '收件人地址', '商品名稱', '商品編號', '數量'];
const mk = (name, n, pre) => book(path.join(TMP, name), [['單', [H, ...Array.from({length: n}, (_, i) => [pre + String(i).padStart(5, '0'), pre + '測' + i, '09' + String(10000000 + i + pre.charCodeAt(0) * 100000), '新北市汐止區測試路' + i + '號', '商品' + i % 30, 'S' + i % 30, 1])]]]);
(async () => {
  const T = await open(), {ok, end} = checker();
  // 記錄每次提示出現時、畫面真的畫出來的內容
  await T.ctx.addInitScript(() => { window.SEEN = []; const f = () => { const b = document.getElementById('busyBox'); if(b && !b.hidden) SEEN.push(document.getElementById('busyTitle').textContent + '|' + document.getElementById('busyStep').textContent); requestAnimationFrame(f); }; requestAnimationFrame(f);
    const c = window.confirm; window.ASKED = []; window.confirm = m => { const b = document.getElementById('busyBox'); ASKED.push(b.hidden); return c(m); }; });
  const seen = p => p.evaluate(() => [...new Set(SEEN.splice(0))].join('\n')), gone = p => p.waitForFunction(() => busyN === 0 && $('#busyBox').hidden && state.result, null, {timeout: 60000});
  let p = await T.ob(); await p.waitForTimeout(400);
  ok('第一次用、沒有專案：不顯示', await seen(p) === '');
  await p.setInputFiles('#file', mk('大單.xlsx', 3000, 'A'));
  await p.waitForFunction(() => !$('#busyBox').hidden && $('#busyStep').textContent.includes('整理'), null, {polling: 20, timeout: 20000}).catch(() => {});
  if(process.env.SHOT) await p.screenshot({path: process.env.SHOT});
  await gone(p); let s = await seen(p); ok('匯入：看得到檔名和步驟', /正在載入「大單\.xlsx」\|讀取檔案/.test(s) && /整理訂單/.test(s) && /儲存專案/.test(s), s);
  ok('匯入結果正確、已存檔', await p.evaluate(() => state.parsed.orders.size) === 3000 && await p.evaluate(() => dbAll().then(a => a.length)) === 1);
  await p.waitForTimeout(800); await p.setInputFiles('#file', mk('小單.xlsx', 5, 'B')); await p.waitForFunction(() => state.projectName === '小單'); await gone(p); await p.waitForTimeout(800); await seen(p);
  await p.evaluate(() => { const s = $('#projSel'); s.value = [...s.options].find(o => o.text.includes('大單')).value; s.dispatchEvent(new Event('change', {bubbles: true})); });
  await p.waitForFunction(() => state.projectName === '大單'); await gone(p); s = await seen(p); ok('切換專案：看得到、內容正確', /正在開啟「大單」/.test(s) && await p.evaluate(() => state.parsed.orders.size) === 3000, s);
  await p.waitForTimeout(800); await p.reload(); await gone(p); s = await seen(p); ok('重新打開頁面：看得到', /正在開啟/.test(s) && await p.evaluate(() => state.projectName) === '大單', s);
  fs.writeFileSync(path.join(TMP, '壞.xlsx'), 'not excel'); await p.setInputFiles('#file', path.join(TMP, '壞.xlsx')); await p.waitForTimeout(900);
  ok('壞檔：提示有收掉、原本專案還在', await p.evaluate(() => $('#busyBox').hidden && busyN === 0 && state.projectName === '大單'));
  p.notes.length = 0; await p.evaluate(() => { ASKED.length = 0; }); await p.setInputFiles('#file', path.join(TMP, '大單.xlsx')); await p.waitForTimeout(500); await gone(p); await p.waitForTimeout(1500);
  ok('要問問題時載入提示已經關掉', await p.evaluate(() => ASKED.every(Boolean) && $('#busyBox').hidden));
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
