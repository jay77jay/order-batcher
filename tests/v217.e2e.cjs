// 記錄物流來電（v2.17）：查訂單 → 換補貨案件管理。資料全是虛構。執行：node v217.e2e.cjs
const {open, checker, book, path, fs} = require('./lib.cjs');
const TMP = process.env.SHOT || fs.mkdtempSync(path.join(require('os').tmpdir(), 'v217-'));
const H = ['訂單編號', '收件人', '收件人電話', '收件人地址', '商品編號', '商品名稱', '數量'];
const row = i => [`TEST2026${String(i).padStart(4, '0')}`, `測試${i}號`, `09120000${String(i).padStart(2, '0')}`, `台北市測試路${i}號`, 'SKU-A', '（1）上衣-M', 1];
(async () => {
  const T = await open(), {ok, end} = checker(), page = await T.ob(), wait = ms => page.waitForTimeout(ms), ev = (f, a) => page.evaluate(f, a);
  await page.setInputFiles('#file', book(path.join(TMP, '甲專案.xlsx'), [['訂單', [H, ...[...Array(12)].map((_, i) => row(i + 1))]]])); await wait(1500);
  await ev(() => { setMode('project', true); $('#sender').value = '測試廠商'; $('#threshold').value = 5; $('#maxKinds').value = ''; group(); });
  await page.fill('#ordQ', 'TEST20260001'); await wait(350); ok('還沒出貨的單沒有按鈕', !(await page.$('[data-ordcall]')));
  await ev(() => $('#lockNow').click()); await wait(400);
  await ev(async () => { state.wbGot = {TEST20260001: {t: '1234567890'}}; group(); await saveProjectNow(); });
  const lock0 = await ev(() => JSON.stringify([state.seqLock, state.sgOut, state.hctGot]));
  await page.fill('#ordQ', '1234567890'); await wait(350); await page.click('[data-ordcall]');
  const d = await ev(() => getTodayTW()), plus = n => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10), md = x => `${+x.slice(5, 7)}/${+x.slice(8)}`;
  ok('預設：今天、加 2 天、帶出託運單號', await page.inputValue('#callDate') === d && await page.inputValue('#callHold') === plus(2) && await page.inputValue('#callTrk') === '1234567890');
  await page.locator('#callDlg').screenshot({path: path.join(TMP, '1.png')});
  await page.fill('#callHold', plus(-1)); await page.click('#callSave'); ok('保留日比來電日早會擋', /還早/.test(await page.innerText('#callErr')));
  await page.fill('#callHold', plus(2)); await page.fill('#callNote', '站所小姐來電'); await page.click('#callSave'); await wait(400);
  ok('存完視窗關閉並提示', await ev(() => !$('#callDlg').open) && page.notes.concat(await ev(() => document.body.innerText)).some(t => /已記錄 TEST20260001 的物流來電/.test(t)));
  ok('單序、出庫、上傳紀錄都沒變', lock0 === await ev(() => JSON.stringify([state.seqLock, state.sgOut, state.hctGot])));
  const raw = await ev(async () => { const D = await asIdb(); return new Promise(r => { const q = D.transaction('kv').objectStore('kv').getAllKeys(); q.onsuccess = () => { D.close(); r(q.result); }; }); });
  ok('用 call: 存，舊版分頁不會刪掉', raw.some(k => /^call:/.test(k)) && !raw.some(k => /^inbox:/.test(k)));
  const as = await T.as(), A = (f, a) => as.evaluate(f, a), box = () => as.innerText('.callbox'), top = () => as.innerText('#callBox');
  await A(() => { window.__clip = ''; Object.defineProperty(navigator, 'clipboard', {value: {writeText: t => { window.__clip = t; return Promise.resolve(); }}, configurable: true}); });
  let c = await A(() => DB.cases); ok('建成 1 筆配送異常，責任消費者', c.length === 1 && c[0].type === '配送異常' && c[0].resp === '消費者' && c[0].calls[0].tracking === '1234567890');
  ok('運費自動＝向廠商收', await A(() => freightOf(DB.cases[0])) === '向廠商收');
  ok('總覽有待追蹤與期限，狀態待處理', (await top()).includes(md(plus(2))) && /還沒通知廠商/.test(await top()) && await A(() => caseStatus(DB.cases[0])) === '待處理', await top() + await A(() => caseStatus(DB.cases[0])));
  await as.goto('http://t.local/after-service/#call=' + c[0].calls[0].id); await as.waitForTimeout(500); ok('連結直接打開案件', await as.isVisible('.callbox'));
  await A(() => { Object.defineProperty(navigator, 'clipboard', {value: {writeText: t => { window.__clip = t; return Promise.resolve(); }}, configurable: true}); });
  await as.waitForTimeout(300); await as.screenshot({path: path.join(TMP, '2.png')});
  await as.click('text=複製給廠商的 LINE 文字'); await as.waitForTimeout(400); const line = await A(() => window.__clip);
  ok('LINE：編號、姓名、託運單號、期限前一天', /TEST20260001/.test(line) && /測試1號/.test(line) && /1234567890/.test(line) && line.includes(`於 ${md(plus(1))} 前回覆可聯絡的電話`));
  ok('LINE：沒有電話、地址、內部說明', !/0912|測試路|小姐/.test(line)); console.log(line);
  ok('複製後變成等廠商回覆', /等廠商回覆/.test(await box()) && await A(() => caseStatus(DB.cases[0])) === '處理中');
  // 期限顏色
  const at = async n => { await A(h => { DB.cases[0].calls.slice(-1)[0].hold = h; renderDrawer(); renderCases(); }, plus(n)); return [await box(), await top()]; };
  let r = await at(0); ok('今天到期', /今天到期/.test(r[0]) && /今天到期 1/.test(r[1])); await as.evaluate(() => closeDrawer()); await as.waitForTimeout(300); await as.screenshot({path: path.join(TMP, '3.png')}); await A(() => openCase(DB.cases[0].id));
  r = await at(-1); ok('過期：等包裹退回', /已過期 1/.test(r[1]) && /等包裹退回/.test(r[0])); await at(2);
  // 再配送
  await A(() => callAsk('再配送')); await as.fill('[data-k=phone]', '0922111222'); await as.fill('[data-k=when]', '下午'); await as.click('text=儲存，下一步通知物流'); await as.waitForTimeout(300);
  ok('再配送：要通知物流、內容帶到', /要通知物流再配送/.test(await box()) && /電話改 0922111222，收件時間 下午/.test(await box()));
  await as.click('text=✔ 已通知物流'); await as.waitForTimeout(400); ok('通知後離開待追蹤、已完成', !(await A(() => callStage(DB.cases[0]))) && await A(() => caseStatus(DB.cases[0])) === '已完成');
  // 第二次來電：加在同一筆（從其他專案查到）
  await page.setInputFiles('#file', book(path.join(TMP, '乙專案.xlsx'), [['訂單', [H, row(50)]]])); await wait(1500);
  await page.fill('#ordQ', 'TEST20260001'); await page.press('#ordQ', 'Enter'); await wait(1200); await page.click('[data-ordcall]');
  await page.selectOption('#callReason', '收件人拒收'); await page.click('#callSave'); await as.waitForTimeout(900);
  c = await A(() => DB.cases); ok('其他專案查到也能記，加在同一筆、沒有多開專案', c.length === 1 && c[0].calls.length === 2 && await A(() => DB.projects.length) === 1);
  ok('已完成的案件重新列入待追蹤', await A(() => caseStatus(DB.cases[0])) === '待處理' || await A(() => caseStatus(DB.cases[0])) === '處理中', await A(() => caseStatus(DB.cases[0])));
  // 不要了 → 退回 → 不自動重寄
  await A(() => { openCase(DB.cases[0].id); callReply(DB.cases[0].id, '不要了'); }); ok('不要了：等包裹退回', /等包裹退回/.test(await box()));
  await A(() => callUnreply(DB.cases[0].id)); ok('可以改選', /選一個/.test(await box()));
  await A(() => callBack(DB.cases[0].id)); ok('退回後不自動重寄（即使有新電話）', !(await A(() => DB.cases[0].tasks.some(t => t.kind === '寄出'))) && /等廠商決定重寄或歸倉/.test(await box()));
  ok('給客戶的狀態', await A(() => clientStatus(DB.cases[0])) === '包裹已退回，待客戶決定');
  await A(() => callReship(DB.cases[0].id)); ok('按重寄才建寄出任務、用新電話', await A(() => DB.cases[0].tasks.some(t => t.kind === '寄出' && t.phone === '0922111222')) && as.notes.some(t => /重寄運費：向廠商收/.test(t)));
  // 結案後再來電＝新案件；手動新增也能用
  await A(() => { updCase(DB.cases[0].id, 'closed', true); obApply({kind: 'call', orderNo: 'TEST20260001', obPid: DB.projects[0].obIds[0], obName: DB.projects[0].name, tracking: '1234567890', call: {id: 'zz1', date: today(), hold: addDays(today(), 2), reason: '地址有誤'}}); });
  ok('結案後再來電開新案件；同一代號不重複', await A(() => { const n = DB.cases.length; return n === 2 && obCall({kind: 'call', orderNo: 'TEST20260001', call: {id: 'zz1'}}) === 'same' && DB.cases.length === 2; }));
  await A(() => { closeDrawer(); gotoTab('add'); }); await as.fill('#manOrder', 'TEST20260001'); await as.selectOption('#manType', '配送異常'); await as.click('text=新增並開啟'); await as.waitForTimeout(300); await as.click('dialog.ask button[data-v="new"]'); await as.waitForTimeout(300);
  ok('手動新增配送異常：直接出現來電表單', await as.isVisible('text=儲存來電紀錄')); await as.click('text=儲存來電紀錄'); await as.waitForTimeout(400);
  await A(() => { const c = DB.cases.slice(-1)[0]; callAsk('客人自取'); }); await as.fill('[data-k=place]', '測試站所'); await A(() => callReply(DRAWER_ID, '客人自取')); ok('自取：等客人自取', /等客人自取（測試站所）/.test(await box()));
  await as.click('text=客人已領取，結案'); ok('領取後結案', await A(() => getCase(DRAWER_ID).closed));
  // 舊案件不受影響
  ok('沒有來電的舊案件狀態不變', await A(() => { const m = (type, tasks, x) => makeCase({pid: DB.projects[0].id, orderNo: 'X', type, tasks, ...x}); return caseStatus(m('配送異常', [])) === '待處理' && caseResolution(m('配送異常', [])).v === '待決定' && caseStatus(m('換貨', [{kind: '寄出', state: '已寄出'}])) === '已完成' && clientStatus(m('資料不齊', [])) === '待客戶回覆' && caseProgress(m('退貨', [])).length === 0; }));
  await as.waitForTimeout(500); await as.reload(); await as.waitForTimeout(800); ok('重新整理後都還在', await A(() => DB.cases.length === 3 && DB.cases[0].calls.length === 2));
  await as.setViewportSize({width: 390, height: 800}); await A(() => openCase(DB.cases[1].id)); await as.waitForTimeout(400); ok('手機寬度不會被撐開', await A(() => { const b = document.querySelector('.callbox'); return b.scrollWidth <= b.clientWidth + 1; })); await as.screenshot({path: path.join(TMP, '4.png')});
  ok('沒有程式錯誤', !T.errs.length, JSON.stringify(T.errs)); await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
