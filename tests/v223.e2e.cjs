// v2.23 功能只勾一次（上面＝開關、下面＝設定）；分輪專案主動問是不是共用到貨。執行：node v223.e2e.cjs
const {open, checker, book, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v223-'));
const H = ['訂單編號', '收件人', '收件人電話', '收件人地址', '商品編號', '商品名稱', '數量'];
const rows = (t, skus) => Array.from({length: 12}, (_, i) => [`${t}${1000000 + i}`, '測試客' + '甲乙丙丁戊己庚辛壬癸子丑'[i], `09${t.charCodeAt(0)}${String(100000 + i)}`, `台北市測試路${i + 1}號`, skus[i % skus.length], '品' + skus[i % skus.length], 1]);
(async () => {
  const T = await open(), {ok, end} = checker(), w = (p, m) => p.waitForTimeout(m);
  const start = async (name, r) => { const p = await T.ob(); await w(p, 500); await p.setInputFiles('#file', book(path.join(TMP, name + '.xlsx'), [['單', [H, ...r]]])); await p.waitForFunction(() => state.result && state.projectId); await w(p, 1400);
    await p.evaluate(() => { setMode('project', true); document.querySelector('input[name="outSys"][value="sg"]').click(); $('#sender').value = '測'; group(); }); return p; };
  const vis = (p, s) => p.evaluate(s => { const e = document.querySelector(s); return !!e && e.offsetParent !== null; }, s);
  const arrive = async p => { await p.evaluate(() => { activeTab = 'arr'; group(); }); for(const i of await p.$$('.mrin')) await i.fill('50'); await p.click('#mrSave'); await w(p, 500); };
  const a = await start('寄送', rows('SHIP', ['CARD', 'TEE']));
  for(const [s, f, k] of [['#sceneBag', '#bagOn', 'bag'], ['#sceneBox', '#boxOn', 'box'], ['#sceneRegion', '#regionOn', 'region'], ['#sceneGift', '#giftOn', 'gift']]){
    await a.click(s); const on = await a.evaluate(([f, k]) => [$(f).checked, !document.querySelector(`details[data-fold="${k}"]`).hidden, document.querySelector(`details[data-fold="${k}"] h2`).textContent], [f, k]);
    const lower = await vis(a, f); await a.click(s); const off = await a.evaluate(([f, k]) => !$(f).checked && document.querySelector(`details[data-fold="${k}"]`).hidden, [f, k]);
    ok(`${k}：上面勾一次就啟用、下面是設定、沒有第二個勾；取消就停用`, on[0] && on[1] && /的設定$/.test(on[2]) && !lower && off, JSON.stringify([on, lower, off])); }
  await a.click('#sceneBox'); await w(a, 500); ok('分箱：勾了就有箱子', await a.evaluate(() => state.result.boxes.length === 1)); await a.evaluate(() => { const c = $('#boxOn'); c.checked = false; c.dispatchEvent(new Event('change', {bubbles: true})); }); ok('程式關掉，上面跟著取消', !await a.isChecked('#sceneBox'));
  // 以前只勾上面、沒啟用的
  await a.evaluate(() => { $('#sceneBox').checked = true; $('#boxOn').checked = false; syncScenesFromFeatures(); }); ok('以前只勾上面的：照實顯示沒勾', !await a.isChecked('#sceneBox'));
  await a.click('#sceneMr'); await w(a, 2200); ok('分輪：上面勾就開，下面沒有第二個勾', await a.evaluate(() => mrOn()) && !await vis(a, '#multiRound'));
  ok('只有一個分輪專案：不問', !await vis(a, '#mrAsk')); await arrive(a); await a.evaluate(() => $('#lockNow').click()); await w(a, 1300);
  // 第二個專案，商品有重疊
  const b = await start('現場領取', rows('PICK', ['CARD', 'TOWEL'])); ok('沒開分輪、商品重疊：也會問（v2.27）', await vis(b, '#mrAsk')); await b.click('#sceneMr'); await w(b, 2200);
  ok('開了分輪：最上面問是不是同一批貨', await vis(b, '#mrAsk') && /寄送/.test(await b.innerText('#mrAsk'))); await arrive(b);
  b.notes.length = 0; await b.evaluate(() => $('#lockNow').click()); await w(b, 300); ok('還沒回答不能鎖定', !await b.evaluate(() => lockAll()) && /同一批貨/.test(b.notes.join()));
  await b.evaluate(() => $('#vendorYes') && $('#vendorYes').click());   // v2.34 先確認寄件人
  b.notes.length = 0; await b.evaluate(() => $('#dlSg').click()); await w(b, 300); ok('還沒回答不能下載出庫單', !await b.evaluate(() => lockAll()) && /同一批貨/.test(b.notes.join()));
  await b.check('input[name="mrq-kind"][value="pick"]'); await b.check('input[name="mrq-who"][value="other"]'); await b.click('#mrAsk [data-mrask="go"]'); await w(b, 1200); ok('按「是」就接好、寄送優先、不再問', await b.evaluate(() => !!state.rounds.share && state.rounds.share.keep && mrRows().find(r => r.k === 'CARD').pu === 6) && !await vis(b, '#mrAsk'));
  await a.evaluate(() => mrRefresh()); await w(a, 900); ok('寄送那邊不會反過來問', !await vis(a, '#mrAsk'));
  await arrive(b); await b.evaluate(() => $('#lockNow').click()); await w(b, 900); ok('回答後可以鎖定', !!await b.evaluate(() => lockAll()));
  // 第三個：商品不重疊不問；重疊按「不是」就記住
  const c = await start('別家', rows('OTHR', ['ZZZ'])); await c.click('#sceneMr'); await w(c, 2200); ok('商品沒有重疊：不問', !await vis(c, '#mrAsk')); await c.close();
  const d = await start('再一個', rows('MORE', ['CARD'])); await d.click('#sceneMr'); await w(d, 2200); await d.click('#mrAsk [data-mrask=""]'); await w(d, 1200); await d.reload(); await w(d, 1800);
  ok('按「不是」：重新整理後也不再問', await d.evaluate(() => mrOn() && state.projectName.includes('再一個')) && !await vis(d, '#mrAsk'));
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
