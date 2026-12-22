// v2.19 退貨派遣：原託運單號自動列出、收回單號送到換補貨「收回追蹤」。執行：cd tests && node v219.e2e.cjs（資料是虛構的）
const {open, checker, book, path, fs} = require('./lib.cjs');
const TMP = process.env.SHOT || fs.mkdtempSync(path.join(require('os').tmpdir(), 'v219-'));
const H = ['單號', '收件人', '收件人電話', '收件人地址', '物流方式', '訂單備註', '商品編號', '商品名稱', '數量'];
const r = (id, i, note = '') => [id, '測' + i, '09120001' + String(i).padStart(2, '0'), `台北市測試路${i}號`, '宅配', note, 'S1', '書', 1];
(async () => {
  const T = await open(), {ok, end} = checker(), page = await T.ob(), wait = ms => page.waitForTimeout(ms), ev = (f, a) => page.evaluate(f, a);
  const load = async (n, rows) => { await page.setInputFiles('#file', book(path.join(TMP, n), [['單', [H, ...rows]]])); await wait(2300); };
  const row = id => page.locator('#rtBox tr', {has: page.locator(`[data-rtdec][data-id="${id}"]`)}), txt = id => row(id).innerText(), sel = (id, v) => row(id).locator('[data-rtdec]').selectOption(v).then(() => wait(400));
  await load('原專案.xlsx', [1, 2, 3, 4, 5].map(i => r('RT00' + i, i)));
  await ev(async () => { autoLock('t'); state.wbGot = {RT001: {t: '3800000001'}, RT002: {t: '3800000002'}, RT005: {t: '3800000005', ban: 1}}; group(); await saveProjectNow(); });
  const today = await ev(() => getTodayTW());
  // 換補貨：匯入過新竹出貨表（RT001 同一張、RT003 只有這裡有），RT002 補寄過另一張
  let as = await T.as(); const A = (f, a) => as.evaluate(f, a);
  await A(async () => { const p = {id: 'px', name: '出貨主檔', kind: 'project', client: '', createdAt: nowIso(), orderCount: 2}; DB.projects.push(p); ORDERS.px = {RT001: {orderNo: 'RT001', seq: '7', name: '測1', phone: '0912000101', address: 'x', tracking: '3800000001', contents: '書×1', createdAt: '2026-12-07 11:31:11', station: {}, history: []}, RT003: {orderNo: 'RT003', seq: '9', name: '測3', phone: '0912000103', address: 'x', tracking: '3800000003', contents: '書×1', createdAt: '2026-12-08 09:00:00', station: {}, history: []}};
    const c = makeCase({pid: 'px', orderNo: 'RT002', type: '換貨', tasks: []}), t = newTask(c, '寄出'); Object.assign(t, {tracking: '3800000022', state: '已寄出', date: '2027-01-05'}); c.tasks.push(t); DB.cases.push(c); rebuildIndex(); await saveMain(true); if(typeof saveOrders === 'function') await saveOrders('px'); });
  await as.waitForTimeout(900); await as.close(); await page.bringToFront();
  await load('補寄.xlsx', [r('RT001', 1, '上門收回一組書籍'), r('RT002', 2, '收回'), r('RT003', 3, '收回'), r('RT004', 4, '收回'), r('RT005', 5, '收回'), r('NEW1', 9)]);
  let t = await txt('RT001'); ok('還沒選處理方式就列出原單號和發送日', /原託運單號 3800000001/.test(t) && /發送日 2026-12-07/.test(t) && !/寄過不只一次/.test(t), t);
  t = await txt('RT002'); ok('寄過兩次：兩張都列、提醒確認', /寄過不只一次/.test(t) && /原託運單號 3800000022/.test(t) && /另一張 3800000002/.test(t), t); ok('沒有發送日的寫「約」', new RegExp('發送日約 ' + today).test(t), t);
  ok('只在換補貨出貨表的也找得到', /3800000003/.test(await txt('RT003')) && /2026-12-08/.test(await txt('RT003'))); ok('沒有的寫查不到、作廢的不列', /查不到/.test(await txt('RT004')) && /查不到/.test(await txt('RT005')) && await page.locator('#rtFile').count() === 1);
  await sel('RT001', 'pick'); ok('選只收回：查貨號碼自動填好', await row('RT001').locator('[data-rttrk]').inputValue() === '3800000001');
  const ret = async (id, v) => { const x = row(id).locator('[data-rtret]'); await x.fill(v); await x.dispatchEvent('change'); await wait(500); };
  page.notes.length = 0; await ret('RT001', '3800000001'); ok('把原單號當收回單號填：擋下', page.notes.some(n => /不是收回單號/.test(n)) && await ev(() => !(state.mk.rtRet || {}).RT001));
  await row('RT001').locator('[data-rtdone]').check(); await wait(500); ok('已派遣但沒填單號會提醒', /還沒填收回單號/.test(await txt('RT001')));
  await ret('RT001', '3900 000 001'); ok('填收回單號', await ev(() => state.mk.rtRet.RT001) === '3900000001' && /收回追蹤/.test(await txt('RT001')));
  await sel('RT004', 'pick'); await ret('RT004', '3900000004'); ok('直接填單號＝自動算已派遣', await row('RT004').locator('[data-rtdone]').isChecked());
  await page.locator('#rtBox').screenshot({path: path.join(TMP, 'ob.png')});
  as = await T.as(); await as.waitForTimeout(900);
  let c = await A(() => DB.cases.filter(c => c.type === '收回').map(c => ({no: c.orderNo, pid: c.pid, n: c.tasks.length, t: c.tasks[0]})));
  const c1 = c.find(x => x.no === 'RT001'), c4 = c.find(x => x.no === 'RT004'); ok('換補貨建了 2 筆收回，單號、原單號、派遣日都對', c.length === 2 && c1.t.tracking === '3900000001' && c1.t.origTracking === '3800000001' && c1.t.origDate === '2026-12-07' && c1.t.state === '已叫件' && c1.t.callDate === today && c4.t.tracking === '3900000004', JSON.stringify(c)); ok('歸到原本那個專案', c1.pid === 'px');
  await as.goto('http://t.local/after-service/#pickup'); await as.waitForTimeout(900); let p = await as.innerText('#rtTbl'); ok('連結打開收回追蹤，列出兩筆', await as.isVisible('#rtTbl') && /RT001/.test(p) && /3800000001/.test(p) && /RT004/.test(p), p);
  await as.fill('#rtQ', '3900000004'); await as.waitForTimeout(200); ok('用收回單號搜尋', /RT004/.test(await as.innerText('#rtTbl')) && !/RT001/.test(await as.innerText('#rtTbl'))); await as.fill('#rtQ', '');
  await A(d => { const t = DB.cases.find(c => c.orderNo === 'RT004' && c.type === '收回').tasks[0]; t.callDate = t.date = d; renderRtPanel(); }, '2026-01-01'); ok('派遣超過 3 天提醒', /請查進度/.test(await as.innerText('#rtTbl')));
  await as.locator('#s-ship').screenshot({path: path.join(TMP, 'as.png')}).catch(() => {});
  await as.locator('#rtTbl tr', {hasText: 'RT001'}).getByText('今天已回').click(); await as.waitForTimeout(900);
  ok('按今天已回：已收回、派遣日還在、從待收回消失', await A(d => { const t = DB.cases.find(c => c.orderNo === 'RT001' && c.type === '收回').tasks[0]; return t.state === '已收回' && t.date === d && t.callDate === d; }, today) && !/RT001/.test(await as.innerText('#rtTbl')));
  await page.bringToFront(); await ev(() => document.dispatchEvent(new Event('visibilitychange'))); await wait(900); ok('回批次整理看得到已收回', /✓ 已收回/.test(await txt('RT001')), await txt('RT001'));
  await ret('RT004', '3900000044'); await as.bringToFront(); await A(() => pullInbox()); await as.waitForTimeout(400); ok('更正單號：同一筆更新，不重複建', await A(() => { const L = DB.cases.filter(c => c.orderNo === 'RT004'); return L.length === 1 && L[0].tasks.length === 1 && L[0].tasks[0].tracking === '3900000044'; }));
  await page.bringToFront(); await sel('RT004', 'new'); await wait(400); await A(() => pullInbox()); await as.waitForTimeout(400); ok('改成照常寄出：換補貨那筆取消', await A(() => DB.cases.find(c => c.orderNo === 'RT004').cancelled === true) && await ev(() => !state.mk.rtDone.RT004 && !state.result.orders.get('RT004').rt));
  // 換補貨本來就有人建的收回任務：接在那一筆
  await A(async () => { const c = makeCase({pid: 'px', orderNo: 'RT003', type: '收回', tasks: []}); c.tasks.push(newTask(c, '收回')); DB.cases.push(c); await saveMain(true); }); await as.waitForTimeout(700);
  await sel('RT003', 'pick'); await ret('RT003', '3900000003'); await A(() => pullInbox()); await as.waitForTimeout(400); ok('接到既有的收回任務', await A(() => { const L = DB.cases.filter(c => c.orderNo === 'RT003'); return L.length === 1 && L[0].tasks.length === 1 && L[0].tasks[0].tracking === '3900000003' && L[0].tasks[0].state === '已叫件'; }));
  await ev(async () => { await saveProjectNow(); await openProject(await dbGet(state.projectId)); }); await wait(1800); ok('存檔重開：收回單號、原單號都在', await row('RT003').locator('[data-rtret]').inputValue() === '3900000003' && await row('RT003').locator('[data-rttrk]').inputValue() === '3800000003' && /已收回/.test(await txt('RT001')));
  ok('只收回的不在上傳檔', await ev(() => ![...buildTables().up.rows.values()].some(r => ['測1', '測3'].includes(r[1]))));
  // 從「以前出過貨」選成只收回，也會帶出原單號
  await load('又一份.xlsx', [r('RT002', 2), r('NEW2', 8)]); await page.locator('[data-dupdec][data-id="RT002"]').selectOption('pick'); await wait(900);
  ok('「以前出過貨」選只收回：也列出原單號', /3800000022/.test(await txt('RT002')) && /3800000002/.test(await txt('RT002')), await txt('RT002'));
  ok('沒有程式錯誤', !T.errs.length, T.errs.join('\n')); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
