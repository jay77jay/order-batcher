// v2.26 寄送、現場領取兩個視窗並排（沒有切換分頁事件）：幾乎同時鎖定，同一批貨不能配兩次。執行：node v226.e2e.cjs
const {open, checker, book, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v226-')), H = ['訂單編號', '收件人', '收件人電話', '收件人地址', '商品編號', '商品名稱', '數量'];
(async () => {
  const T = await open(), {ok, end} = checker(), w = (p, m) => p.waitForTimeout(m); let g = 0;
  const mk = async (n, t) => { const p = await T.ob(); await w(p, 300); await p.setInputFiles('#file', book(path.join(TMP, n + g + '.xlsx'), [['單', [H, ...Array.from({length: 20}, (_, i) => [`${t}${g}X${1000 + i}`, '測試' + i, `09${t === 'S' ? 1 : 2}${g}${100000 + i}`, `台北市測試路${i + 1}號`, 'SKU-A', '（1）上衣', 1])]]])); await p.waitForFunction(() => state.result && state.projectId); await w(p, 900);
    await p.evaluate(() => { setMode('project', true); document.querySelector('input[name="outSys"][value="sg"]').click(); $('#sender').value = '測'; $('#sceneMr').checked || $('#sceneMr').click(); }); await w(p, 1900); return p; };
  const pair = async (qty = 20) => { g++; const a = await mk('寄送', 'S'); await a.evaluate(() => { activeTab = 'arr'; group(); }); await a.fill('.mrin', String(qty)); await a.click('#mrSave'); await w(a, 900); const id = await a.evaluate(() => state.projectId);
    const b = await mk('受取', 'P'); await b.evaluate(id => mrLink(id), id); await w(b, 1000); await b.evaluate(() => { activeTab = 'arr'; group(); }); await b.click('#mrKeep'); await w(b, 900); await a.evaluate(() => mrRefresh()); await w(a, 800); a.notes.length = b.notes.length = 0; return [a, b]; };
  const lock = p => p.evaluate(() => $('#lockNow').click()), n = p => p.evaluate(() => Object.keys(lockAll() || {}).length), over = p => p.evaluate(() => mrOver().size), shut = async (...ps) => { for(const p of ps) await p.close(); };
  const settle = async (a, b) => { await w(a, 1500); await a.evaluate(() => mrRefresh()); await b.evaluate(() => mrRefresh()); await w(a, 300); };
  for(const gap of [0, 300, 620, 900]){ const [a, b] = await pair(); await lock(b); await w(b, gap); await lock(a); await settle(a, b);
    ok(`受取鎖定後 ${gap} 毫秒，寄送也按鎖定：不會多配`, await n(a) + await n(b) === 20 && !await over(a) && !await over(b), JSON.stringify([await n(a), await n(b), a.notes])); await shut(a, b); }
  // 幾毫秒內同時按：瀏覽器來不及互通，擋不到；但兩邊都要自己跳出多配紅字（不用切換分頁）
  { const [a, b] = await pair(); await Promise.all([lock(a), lock(b)]); await w(a, 2500); const t = await n(a) + await n(b); ok(`真的同一瞬間按（共鎖 ${t} 單）：沒多配，或兩邊都自動跳紅字`, t <= 20 || (await over(a) && await over(b) && await a.locator('#mrOver').count() && await b.locator('#mrOver').count())); await shut(a, b); }
  { const [a, b] = await pair(30); await lock(b); await w(b, 100); await lock(a); ok('對方正在鎖定：擋下並說明', await n(a) === 0 && /正在鎖定|剛剛鎖定/.test(a.notes.join()), a.notes.join());
    await w(a, 1500); ok('對方存好後，這邊自動更新可出數量（不用切換分頁）', await a.evaluate(() => state.result.orders.size - state.result.held.length) === 10); await lock(a); await w(a, 900); ok('再按一次就能鎖定剩下的 10 單', await n(a) === 10 && await n(b) === 20 && !await over(a)); await shut(a, b); }
  { const [a, b] = await pair(); const dl = b.waitForEvent('download'); await b.evaluate(() => $('#dlSg').click()); await w(b, 100); await lock(a); await dl; await settle(a, b); ok('下載出庫單（自動鎖定）時對方也按鎖定：不會多配', await n(a) + await n(b) === 20 && !await over(a), JSON.stringify([await n(a), await n(b), b.notes])); await shut(a, b); }
  { const [a, b] = await pair(); const dl = a.waitForEvent('download'); await a.evaluate(() => $('#dlHct').click()); await w(a, 100); await lock(b); await dl; await settle(a, b); ok('下載新竹上傳檔時對方也按鎖定：不會多配', await n(a) + await n(b) === 20 && !await over(a), JSON.stringify([await n(a), await n(b), a.notes])); await shut(a, b); }
  { const [a, b] = await pair(); await b.evaluate(() => { const c = window.confirm; window.confirm = () => false; $('#lockNow').click(); window.confirm = c; }); await w(b, 100); await lock(a); await w(a, 900); ok('對方按了又取消：這邊不會被擋', await n(a) === 20 && await n(b) === 0, a.notes.join()); await shut(a, b); }
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
