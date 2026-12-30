// v2.44 現場領取 ①～④ 導引。執行：node v244.e2e.cjs
const {open, checker, book, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v244-'));
const H = ['訂單編號', '收件人', '收件人電話', '收件人地址', '商品編號', '商品名稱', '數量'];
const os = (n, k = 0) => Array.from({length: n}, (_, i) => [(k ? 'NORM' : 'PICK') + String(i + 1).padStart(6, '0'), `${k ? '一般' : '測試'}${i + 1}`, `09${k ? 33 : 12}${String(i + 1).padStart(6, '0')}`, `台北市${k ? '一般' : '測試'}路${i + 1}號`, k ? 'SKU-Z' : 'SKU-A', k ? '（9）帽子' : '（1）上衣-M', 1]);
const po = (f, q) => book(path.join(TMP, f), [['W', [['採購單編號', '庫存SKU', '已收貨'], ['PO-1', '', ''], ['', 'SKU-A', String(q)]]]]);
(async () => {
  const T = await open(), {ok, end} = checker(), p = await T.ob(), w = ms => p.waitForTimeout(ms), ev = f => p.evaluate(f);
  const start = async (name, rounds) => { await p.setInputFiles('#file', book(path.join(TMP, name), [['訂單', [H, ...os(10, rounds ? 0 : 1)]]])); await w(1500);
    await ev(() => { const v = document.querySelector('#vendorYes'); if(v) v.click(); }); await ev(() => setMode('project', true));
    await p.evaluate(r => { if(r) mrOpen(); $('#eventName').value = ''; $('#boxSize').value = 4; const c = $('#boxOn'); c.checked = true; c.dispatchEvent(new Event('change', {bubbles: true})); group(); }, rounds); await w(300); };
  const imp = async f => { await ev(() => { activeTab = 'arr'; group(); }); await p.setInputFiles('#mrPoFile', f); await p.waitForSelector('#mrDraft'); await p.click('#mrDraftOk'); await w(350); };
  const dl = async sel => { const got = [], h = d => got.push(d.suggestedFilename()); p.on('download', h); p.notes.length = 0; await p.click(sel); for(let i = 0; i < 30 && !got.length; i++) await w(100); await w(250); p.off('download', h); return got; };
  const now = () => ev(() => (document.querySelector('.bxs.now') || {}).id || ''), st = i => p.locator(`#bxs${i} .bxst`).innerText(), next = () => p.locator('#bxNext').innerText();
  // ---- 分輪 ----
  await start('分輪.xlsx', true); await imp(po('p1.xlsx', 6));
  ok('順序是 標籤→麥頭→清單', await ev(() => [...document.querySelectorAll('#boxArea .btn[id]')].map(b => b.id).join() === 'dlBoxLabel,dlBoxMark,dlBox'));
  ok('活動名稱沒填：先做①', await now() === 'bxs1' && /還沒填/.test(await p.locator('#bxInfo').innerText()));
  await p.click('#bxs1 .btn'); ok('「修改」帶到活動名稱', await ev(() => document.activeElement.id === 'eventName'));
  await p.keyboard.type('測試活動'); await w(100); ok('填好換②', await now() === 'bxs2');
  let f = await dl('#dlBoxMark'); ok('還有待貨：麥頭擋下並說明幾單', !f.length && /4 單待貨/.test(p.notes.join()) && await ev(() => !state.seqLock), p.notes.join());
  f = await dl('#dlBoxLabel'); ok('第 1 輪標籤 6 張、鎖定、②打勾', /6張/.test(f[0]) && await ev(() => !!state.seqLock) && /✓ 已下載/.test(await st(2)), await st(2));
  ok('還有待貨：告訴他等下一輪', /開下一輪/.test(await next()) && await now() === '');
  await imp(po('p2.xlsx', 10)); await p.click('#mrNext'); await w(300);
  ok('第 2 輪：②又變成要做', await now() === 'bxs2' && !/✓/.test(await st(2)));
  f = await dl('#dlBoxMark'); ok('排完但沒鎖定：請先按②', !f.length && /先按②/.test(p.notes.join()), p.notes.join());
  f = await dl('#dlBoxLabel'); ok('第 2 輪標籤 4 張', /4張/.test(f[0])); ok('換③', await now() === 'bxs3');
  f = await dl('#dlBoxMark'); ok('麥頭自動切到「全部」、3 箱', /麥頭_3箱/.test(f[0]) && await ev(() => mrAll()), f.join() + p.notes.join());
  ok('全部：兩輪標籤都打勾、換④', /✓/.test(await st(2)) && /✓/.test(await st(3)) && await now() === 'bxs4');
  f = await dl('#dlBox'); ok('清單下載、全部完成', /現場領取清單/.test(f[0]) && /都完成/.test(await next()));
  await p.click('[data-mrv="0"]'); await w(200); ok('回第 1 輪看也是都完成', /都完成/.test(await next()), await next());
  await w(900); await p.reload(); await w(1800); ok('重新整理後打勾還在', /都完成/.test(await next()), await next());
  await p.fill('#eventName', '改過的活動'); await w(100); ok('改活動名稱：標籤麥頭要重下、清單不用', /重新下載/.test(await st(2)) && /重新下載/.test(await st(3)) && /✓/.test(await st(4)));
  // ---- 沒分輪 ----
  await ev(() => $('#projNew') && 0); await start('一般.xlsx', false);
  if(await ev(() => mrOn())) ok('一般專案沒有開分輪', false);
  ok('新專案不會帶到上一個的打勾', !/✓/.test(await st(2) + await st(3) + await st(4)));
  await p.fill('#eventName', '活動'); await w(100);
  // 沒回答「是不是同一批貨」前會擋，先回答不是
  await ev(() => { const b = [...document.querySelectorAll('#mrAsk button')].find(b => /不是/.test(b.textContent)); if(b) b.click(); }); await w(300);
  await ev(() => document.querySelectorAll('#boxArea')[0].scrollIntoView());
  await p.locator('#boxArea').screenshot({path: path.join(TMP, 'a.png')}); console.log('SHOT', path.join(TMP, 'a.png'));
  f = await dl('#dlBoxLabel'); ok('一般專案：標籤 10 張', /10張/.test(f[0] || ''), p.notes.join()); f = await dl('#dlBoxMark'); ok('麥頭', /3箱/.test(f[0] || '')); await p.locator('#boxArea').screenshot({path: path.join(TMP, 'b.png')}); f = await dl('#dlBox'); ok('清單、都完成', !!f[0] && /都完成/.test(await next()));
  await ev(() => { const c = $('#boxOn'); c.checked = false; group(); }); ok('沒開分箱：整塊不顯示', await p.locator('#boxArea').isHidden());
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
