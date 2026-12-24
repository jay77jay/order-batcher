// v2.25 編號、信箱剛好含 711 不誤報超商單；真的超商欄照樣提醒。執行：node v225.e2e.cjs
const {open, checker, book, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v225-'));
(async () => {
  const T = await open(), {ok, end} = checker(); let g = 0;
  const run = async (col, vals) => { const k = ++g, H = ['訂單編號', '收件人', '收件人電話', '收件人地址', '商品名稱', '數量', col];
    const p = await T.ob(); await p.setInputFiles('#file', book(path.join(TMP, `檔${k}.xlsx`), [['單', [H, ...vals.map((v, i) => [`T${k}${1000 + i}`, '測試客' + '甲乙丙'[i], `09${k % 10}2${100000 + i}`, `台北市測試路${i + 1}號`, '毛巾', 1, v])]]]));
    await p.waitForFunction(() => state.result && state.projectId); await p.waitForTimeout(400); const r = await p.evaluate(() => [state.map.ship, $('#checklist').innerText]); await p.close(); return {ship: r[0], hit: /看起來有超商單/.test(r[1])}; };
  for(const [c, v] of [['票卷號碼', ['9900000711T00001', '9900000712T00001', '9900000713T00001']], ['會員信箱', ['0711abc@example.com', '711@example.com', 'a7-11@example.com']], ['證號', ['X000000711', 'X000711000', 'X000000000']], ['入場序號', ['710', '711', '712']], ['到貨日', ['2026-7-11', '2026/7-11', '2026-07-11']], ['轉帳帳號', ['000071100**0000*', '1', '2']]]){
    const r = await run(c, v); ok(`${c}：不誤報`, !r.hit, JSON.stringify(r)); }
  for(const v of ['7-11', '711', '7-11中山門市', '711門市', '統一7-11', '宅配/7-11', '全家', '7-ELEVEN', '7-11 123456']){
    const r = await run('附加說明', ['宅配', v, '宅配']); ok(`真的超商「${v}」：照樣提醒`, r.hit || r.ship >= 0, JSON.stringify(r)); }
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
