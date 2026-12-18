// 換補貨案件管理：同時開兩個分頁，案件、主檔、修改都不能互相蓋掉。執行：node asmulti.e2e.cjs
const {open, checker} = require('./lib.cjs');
(async () => {
  const T = await open(), {ok, end} = checker();
  const prob = n => ({kind: 'problem', key: 'ob|p1|' + n, obPid: 'p1', obName: '測試專案', seq: 1, orderNo: n, name: '客' + n, phone: '0912000001', reason: '門市查不到', at: '2026-12-18 10:00:00'});
  const inbox = (p, n) => p.evaluate(([k, it]) => kvSet(k, it), ['inbox:' + n, prob(n)]);
  const tbl = async p => { await p.waitForTimeout(700); return (await p.locator('#caseTbl').innerText()); };
  const A = await T.as(), B = await T.as();
  await inbox(B, 'X1'); await B.evaluate(() => pullInbox()); await B.waitForTimeout(300);
  await inbox(A, 'X2'); await A.evaluate(() => pullInbox());
  ok('舊分頁再收件：兩筆案件都在', /X1/.test(await tbl(A)) && /X2/.test(await tbl(A)), await tbl(A));
  ok('另一個分頁自動更新', /X2/.test(await tbl(B)), await tbl(B));
  // 兩個分頁各改一筆（同時，互相還沒收到通知）
  const note = (p, no, v) => p.evaluate(([no, v]) => { const c = DB.cases.find(c => c.orderNo === no); c.notes = v; addLog(c, v); saveMain(); }, [no, v]);
  await Promise.all([note(A, 'X1', '甲改的'), note(B, 'X2', '乙改的')]); await A.waitForTimeout(900);
  const C = await T.as(), see = p => p.evaluate(async () => Object.fromEntries((await kvGet('main')).cases.map(c => [c.orderNo, c.notes])));
  let r = await see(C); const t0 = Date.now(); while(!(r.X1 && r.X2) && Date.now() - t0 < 8000){ await C.waitForTimeout(200); r = await see(C); }
  if(!(r.X1 && r.X2)) console.log('A 記憶體', JSON.stringify(await see(A)), JSON.stringify(await A.evaluate(() => DB.cases.map(c => [c.orderNo, c.notes, c.updatedAt])))); else console.log('等', Date.now() - t0);
  ok('兩個分頁同時各改一筆：兩個修改都留下', r.X1 === '甲改的' && r.X2 === '乙改的', JSON.stringify(r));
  // 同一筆收件匣兩個分頁同時收
  await inbox(A, 'X3'); await Promise.all([A, B, C].map(p => p.evaluate(() => pullInbox()))); await A.waitForTimeout(600);
  const n3 = await (await T.as()).evaluate(() => DB.cases.filter(c => c.orderNo === 'X3').length);
  ok('三個分頁同時收件：只建一筆', n3 === 1, String(n3));
  // 刪除不會被別的分頁帶回來
  await B.evaluate(() => deleteCase(DB.cases.find(c => c.orderNo === 'X3').id)); await B.waitForTimeout(700);
  await note(A, 'X1', '再改'); await A.waitForTimeout(700);
  const D = await T.as(), d = await D.evaluate(() => DB.cases.map(c => c.orderNo).sort().join());
  ok('刪掉的案件不會被別的分頁帶回來', d === 'X1,X2', d);
  // 正在打字時，別的分頁存檔不能把畫面重畫掉
  await A.bringToFront(); await A.evaluate(() => openCase(DB.cases.find(c => c.orderNo === 'X1').id)); await A.waitForTimeout(200);
  const box = A.locator('#dBody textarea').first(); await box.fill('打到一半'); await note(B, 'X2', '乙又改'); await A.waitForTimeout(800);
  ok('打字打到一半不會被洗掉', await box.inputValue() === '打到一半', await box.inputValue());
  ok('沒有頁面錯誤', !T.errs.length, T.errs.join('\n'));
  await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
