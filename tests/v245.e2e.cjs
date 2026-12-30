// v2.45 訂單資料傳到換補貨：專案齊了問一次、自動補單號、分輪各問、日常只有按鈕、換補貨併案與清理。全部假資料
const {open, checker, book, path, fs} = require('./lib.cjs');
const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v244-'));
const H = ['訂單編號', '收件人', '收件人電話', '收件人地址', '商品編號', '商品名稱', '數量'];
const mk = (pre, n) => Array.from({length: n}, (_, i) => [`${pre}${String(i + 1).padStart(4, '0')}`, `測試${'甲乙丙丁戊己庚辛壬癸'[i % 10]}${i}`, `09120000${String(i + 1).padStart(2, '0')}`, `台北市測試路${i + 1}號`, `SKU-${i % 2 ? 'A' : 'B'}`, i % 2 ? '（1）外套' : '（2）帽子', 1]);
const xl = (f, r) => book(path.join(TMP, f), [['訂單', [H, ...r]]]);
const map = (f, r) => book(path.join(TMP, f), [['對照', [['訂單編號', '託運單號'], ...r]]]);
(async () => {
  const T = await open(), {ok, end} = checker(), wait = (p, ms) => p.waitForTimeout(ms);
  const load = async (p, f, rows, mode) => { await p.setInputFiles('#file', xl(f, rows)); await p.waitForFunction(n => typeof state !== 'undefined' && !!state && !!state.parsed && state.parsed.orders.size === n && !!state.projectId, rows.length, {timeout: 20000}); await wait(p, 500);
    await p.evaluate(m => { setMode(m, true); document.querySelector('input[name="outSys"][value="sg"]').click(); $('#sender').value = '測試寄件人'; $('#cvsSender').value = '測試廠商'; group(); $('#lockNow').click(); activeTab = 'wb'; group(); }, mode); await wait(p, 500); };
  const up = async (p, f, r) => { await p.setInputFiles('#wbFile', map(f, r)); await wait(p, 900); };
  const ask = p => p.evaluate(() => $('#askDlg').open && /換補貨/.test($('#askTitle').textContent));
  // ---- 專案 ----
  const R = mk('PJ', 6), p = await T.ob(); await load(p, '大專案.xlsx', R, 'project');
  ok('鎖定 6 單', await p.evaluate(() => Object.keys(lockAll() || {}).length) === 6);
  await up(p, 'a.xlsx', R.slice(0, 4).map((r, i) => [r[0], `388744000${i + 1}`]));
  ok('還差 2 張：不問', !await ask(p)); ok('面板顯示還差幾張', /還有 2 張沒有單號/.test(await p.locator('#asoBox').innerText()), await p.locator('#asoBox').innerText());
  await up(p, 'b.xlsx', R.slice(4).map((r, i) => [r[0], `388744000${i + 5}`]));
  ok('都齊了：問一次', await ask(p)); await p.screenshot({path: path.join(TMP, 'ask.png')});
  await p.click('#askCancel'); await p.evaluate(() => wbRefresh()); await wait(p, 200); ok('晚點再說：這次不再跳', !await ask(p));
  await p.evaluate(() => { asoLater = ''; wbRefresh(); }); await wait(p, 200); await p.click('#askNo'); await wait(p, 600);
  const a = await T.as(), st = () => a.evaluate(() => ({cases: DB.cases.length, P: DB.projects.map(q => ({name: q.name, kind: q.kind, n: Object.keys(ORDERS[q.id] || {}).length})), hit: ['3887440001', '3887440006'].map(t => (findTrack(t) || {}).orderNo)}));
  let s = await st(); ok('換補貨收到 6 張、不建案件、單號查得到', s.cases === 0 && s.P.length === 1 && s.P[0].n === 6 && s.hit.join() === 'PJ0001,PJ0006', JSON.stringify(s));
  await a.reload(); await wait(a, 900); s = await st(); ok('重新整理後還在', s.P[0].n === 6 && s.hit[1] === 'PJ0006', JSON.stringify(s));
  // 改單號、改電話 → 自動更新
  await p.evaluate(() => { state.wbGot = {...state.wbGot, PJ0002: {t: '3887449999', hand: 1}}; state.parsed.orders.get('PJ0003').phone = '0922333444'; asSync(); }); await wait(a, 900);
  const u = await a.evaluate(() => { const O = ORDERS[DB.projects[0].id]; return [O.PJ0002.tracking, O.PJ0003.phone, O.PJ0003.history.length, DB.cases.length]; }); ok('單號和電話自動更新、留舊值', u[0] === '3887449999' && u[1].replace(/\D/g, '') === '0922333444' && u[2] === 1 && u[3] === 0, JSON.stringify(u));
  await wait(p, 900); await p.reload(); await p.waitForFunction(() => typeof state !== 'undefined' && !!state && !!state.asoAsk && !state.restoring && !!state.result, null, {timeout: 20000}); const sv = await p.evaluate(() => [state.asoAsk[0], Object.keys(state.asoSent).length]); ok('專案記得傳過', sv[0] === 'y' && sv[1] === 6, JSON.stringify(sv));
  // ---- 沒齊先傳、不用、日常 ----
  const p2 = await T.ob(), R2 = mk('QQ', 4); await load(p2, '第二專案.xlsx', R2, 'project'); await up(p2, 'c.xlsx', [[R2[0][0], '3887441001']]);
  await p2.click('#asoAll'); await wait(p2, 700); let q = await a.evaluate(() => { const x = DB.projects.find(x => /第二/.test(x.name)); return Object.values(ORDERS[x.id]).map(o => o.tracking); }); ok('沒齊先傳：4 張、1 張有單號', q.length === 4 && q.filter(Boolean).length === 1, JSON.stringify(q));
  await up(p2, 'd.xlsx', R2.slice(1).map((r, i) => [r[0], `388744110${i}`])); await wait(a, 600);
  q = await a.evaluate(() => { const x = DB.projects.find(x => /第二/.test(x.name)); return Object.values(ORDERS[x.id]).filter(o => o.tracking).length; }); ok('補單號自動更新、不再問', q === 4 && !await ask(p2), String(q));
  const p3 = await T.ob(), R3 = mk('NN', 3); await load(p3, '不傳專案.xlsx', R3, 'project'); await up(p3, 'e.xlsx', R3.map((r, i) => [r[0], `388744120${i}`]));
  await p3.click('#askYes'); await p3.evaluate(() => wbRefresh()); await wait(p3, 400); ok('不用：不傳也不再問，按鈕還在', !await ask(p3) && await a.evaluate(() => !DB.projects.some(x => /不傳/.test(x.name))) && await p3.locator('#asoAll').isVisible());
  const p4 = await T.ob(), R4 = mk('DD', 5); await load(p4, '日常.xlsx', R4, 'daily'); await up(p4, 'f.xlsx', R4.map((r, i) => [r[0], `388744130${i}`]));
  ok('日常不跳視窗', !await ask(p4) && await p4.locator('#asoAll').innerText() === '整批傳（5 張）'); await p4.click('#asoDet summary');
  await p4.check('[data-asoid="1"]'); await p4.check('[data-asoid="3"]'); await p4.locator('#asoBox').screenshot({path: path.join(TMP, 'daily.png')}); await p4.click('#asoSome'); await wait(a, 800);
  const d = await a.evaluate(() => { const x = DB.projects.find(x => x.kind === 'daily'); return x && [x.name, Object.keys(ORDERS[x.id]).join()]; }); ok('只傳勾選的 2 張到廠商日常分類', d && d[0] === '測試廠商-日常' && d[1].split(',').length === 2, JSON.stringify(d));
  // 日常：同編號不同人不覆蓋
  const dup = await a.evaluate(() => { const it = (n, ph, t) => ({kind: 'orders', mode: 'daily', client: '測試廠商', rows: [{orderNo: 'X1', name: n, phone: ph, address: 'z', tracking: t}]}); obApply(it('王一', '0911111111', '3887445001')); obApply(it('李二', '0922222222', '3887445002')); const O = ORDERS[DB.projects.find(x => x.kind === 'daily').id]; return [O.X1.name, (O['3887445002'] || {}).name, (O['3887445002'] || {}).origNo]; }); ok('日常同編號不同人：分開存', dup.join() === '王一,李二,X1', JSON.stringify(dup));
  // ---- 併案 ----
  const m = await a.evaluate(() => { const P = DB.projects[0], b = {obPid: P.obIds[0], obName: P.name, orderNo: 'PJ0001', name: '測試甲0', phone: '0912000001'}, n = () => DB.cases.length, out = [];
    const c = makeCase({pid: P.id, orderNo: 'PJ0001', type: '補寄', typeLabel: '補寄', receivedAt: today()}); DB.cases.push(c); rebuildIndex(); const n0 = n(), t0 = (c.tasks || []).length;
    const x = {...b, kind: 'change', type: '換貨', request: '要換 L', cid: 'cx1', at: nowIso()}; out.push(obApply(x), obApply(x), n() - n0, c.tasks.length - t0, /要換 L/.test(c.notes));
    out.push(obApply({...b, kind: 'call', call: {id: 'cl1', reason: '電話不通', date: today()}}), n() - n0, (c.calls || []).length);
    out.push(obApply({...b, orderNo: 'PJ0005', name: '測試戊4', phone: '0912000005', kind: 'change', type: '改地址', newAddress: 'q', cid: 'cx2', at: nowIso()}), n() - n0); c.closed = true;
    out.push(obApply({...b, kind: 'change', type: '改地址', newAddress: 'q', cid: 'cx3', at: nowIso()}), n() - n0); return out; });
  ok('改單併入未結案、重送不重複', m.slice(0, 5).join() === 'upd,same,0,1,true', JSON.stringify(m)); ok('來電也併入', m[6] === 0 && m[7] === 1, JSON.stringify(m)); ok('沒有案件或已結案：開新的', m.slice(8).join() === 'new,1,new,2', JSON.stringify(m));
  // ---- 退回登記先刷、之後阿空才傳 ----
  await a.evaluate(() => { gotoTab('ret'); }); await a.fill('#rsIn', '3887441201'); await a.press('#rsIn', 'Enter'); await wait(a, 400); const w0 = await a.locator('#rsWait').innerText();
  await p3.click('#asoAll'); await wait(a, 1200); const w1 = await a.locator('#s-ret').innerText(); ok('待查的包裹，阿空傳過來後自動找到', /3887441201/.test(w0) && /NN0002/.test(w1), w1.slice(0, 500));
  // ---- 清理 ----
  const old = await a.evaluate(async () => { const P = DB.projects.find(x => /第二/.test(x.name)), k = '2026-08-01 10:00'; const before = oldOrders().length; P.createdAt = P.ordAt = k; const c = makeCase({pid: P.id, orderNo: 'QQ0001', type: '補寄', typeLabel: '補寄', receivedAt: '2026-08-01'}); c.updatedAt = k; DB.cases.push(c); const open = oldOrders().length; c.closed = true; c.updatedAt = k; renderProjects(); return {before, open, after: oldOrders().map(x => [x.nos.length, x.keep]), html: $('oldBox').innerText}; });
  ok('清理：新的不提醒、有未結案不提醒、結案後可清 3 留 1', old.before === 0 && old.open === 0 && JSON.stringify(old.after) === '[[3,1]]', JSON.stringify(old));
  await a.evaluate(() => { const P = DB.projects.find(x => /第二/.test(x.name)); cleanOld(P.id); }); await a.click('dialog.ask button[data-v="ok"]'); await wait(a, 700); await a.reload(); await wait(a, 900);
  const cl = await a.evaluate(() => { const P = DB.projects.find(x => /第二/.test(x.name)); return Object.keys(ORDERS[P.id]).join(); }); ok('清理後只留有案件的，重新整理也一樣', cl === 'QQ0001', cl);
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n')); console.log(TMP); await T.browser.close(); end();
})().catch(e => { console.log('Error', e.stack.slice(0, 900)); process.exit(1); });
