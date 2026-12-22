// v2.21 下載上傳檔（鎖定單序）後馬上關分頁，鎖定要在；兩個分頁不能互蓋；查訂單貼整段訊息。執行：cd tests && node v221.e2e.cjs（資料是虛構的）
const {open, checker, book, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v221-'));
const H = ['訂單編號', '收件人', '收件人電話', '收件人地址', '物流方式', '訂單備註', '商品編號', '商品名稱', '數量'];
let g = 0; const rows = () => { g++; return Array.from({length: 40}, (_, i) => [`T${g}X${20260001 + i}`, `測試${g}之${i}`, '09' + (10000000 + g * 1000 + i), `台北市中正區測試路${g}段${i}號`, '宅配', '', 'SKU-' + i % 3, '商品' + i % 3, 1]); };
(async () => {
  const T = await open(), {ok, end} = checker();
  const start = async R => { const p = await T.ob(); await p.setInputFiles('#file', book(path.join(TMP, `檔${++g}.xlsx`), [['單', [H, ...R]]])); await p.waitForFunction(() => state.result && state.projectId); await p.waitForTimeout(1500);
    await p.evaluate(() => { setMode('project', true); document.querySelector('input[name="outSys"][value="sg"]').click(); $('#sender').value = '測'; group(); scheduleSave(); }); await p.waitForTimeout(1200); return p; };
  const slow = async p => (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate', {rate: 6});
  const bye = async p => { await p.close({runBeforeUnload: true}).catch(() => {}); await new Promise(r => setTimeout(r, 500)); };
  const rec = async id => { const p = await T.ob(); await p.waitForTimeout(700); const r = await p.evaluate(async id => { const r = await dbGet(id); return {n: r && r.seqLock ? Object.keys(r.seqLock.map).length : 0, s: r.settings.sender}; }, id); await p.close(); return r; };
  // 1 鎖定後 0～650 毫秒關分頁（600 毫秒左右剛好是自動儲存做到一半）
  let lost = []; for(const D of [0, 0, 0, 0, 60, 300, 590, 600, 610, 620, 650]){ const p = await start(rows()), id = await p.evaluate(() => state.projectId); await slow(p);
    await p.evaluate(() => $('#dlHct').click()); await p.waitForFunction(() => !!state.seqLock); await p.waitForTimeout(D); await bye(p); if((await rec(id)).n !== 40) lost.push(D); }
  ok('下載後馬上關分頁：單序鎖定都在（11 次）', !lost.length, '遺失：' + lost.join('、') + ' 毫秒');
  // 2 另一個分頁已經改過：舊分頁改了就關掉，不能把新的蓋掉
  { const a = await start(rows()), id = await a.evaluate(() => state.projectId), b = await T.ob(); await b.waitForTimeout(1500);
    ok('第二個分頁開的是同一個專案', await b.evaluate(() => state.projectId) === id);
    await a.evaluate(() => $('#dlHct').click()); await a.waitForTimeout(1500);
    await b.evaluate(() => { $('#sender').value = '舊分頁'; scheduleSave(); }); await bye(b); const r = await rec(id);
    ok('舊分頁改完就關：不會蓋掉新分頁的鎖定', r.n === 40 && r.s === '測', JSON.stringify(r)); await a.close(); }
  // 3 查訂單
  const O = (id, n, ph) => [id, n, ph, '台北市測試路1號', '宅配', '', 'S1', '書', 1], p = await start([O('TEST20260001', '王小明', '0912345678'), O('TEST20260002', '陳大文', '0987654321'), O('AB-123', '李阿花', '0911222333'), O('1207', '林一二', '0933444555')]);
  const find = async q => { await p.fill('#ordQ', q); await p.waitForTimeout(350); return [...new Set((await p.innerText('#ordRes')).match(/TEST\d+|AB-123|^1207/gm) || [])].join(); };
  for(const [q, w] of [['您好 我電話 0912 345 678 還沒收到', 'TEST20260001'], ['我是王小明，請問我的包裹呢', 'TEST20260001'], ['訂單AB-123 何時出貨', 'AB-123'], ['電話0912-345-678 請問到了嗎', 'TEST20260001'], ['TEST20260001 跟 TEST20260002 都沒到', 'TEST20260001,TEST20260002'], ['12/07 訂的還沒到', ''], ['請問何時出貨', '']]){ const r = await find(q); ok(`查訂單：「${q}」→ ${w || '找不到'}`, r === w, r); }
  const sg = await p.evaluate(() => ['僅收件人本人簽收', '僅收件', '只收件不寄'].map(n => (rtSig({id: 'Q', note: n, shipVia: '宅配', sheet: ''}) || {}).kind || ''));
  ok('「僅收件人本人簽收」不是換貨／收回，「僅收件」還是要問', sg[0] === '' && sg[1] === 'pick' && sg[2] === 'pick', sg.join());
  const cod = await p.evaluate(() => ['上門收款', '貨到付款，上門收貨款', '上門收現金', '上門取款', '貨到付款', '上門收款並收回舊品', '上門收回', '上門收件', '上門取貨'].map(n => (rtSig({id: 'Q', note: n, shipVia: '宅配', sheet: ''}) || {}).kind || ''));
  ok('收錢的備註放行，要收東西的照樣問', cod.join() === ',,,,,pick,pick,pick,pick', cod.join());
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
