// v2.38 視窗開著時、待處理清單縮小、分輪不重複整理鎖定清單。視窗開著時，右下角提示的按鈕要按得到。用真的滑鼠點，不用 el.click()（程式點不受視窗鎖定影響，測不出來）。執行：node v238.e2e.cjs
const {open, checker, book, path, fs} = require('./lib.cjs');
(async () => {
  const T = await open(), {ok, end} = checker(), p = await T.ob(), ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms);
  const hit = async sel => { const b = await p.locator(sel).first().boundingBox().catch(() => null); if(!b) return false; await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await wait(150); return true; };
  const seen = () => ev(() => { const b = $('#noticeBox'); return b.matches(':popover-open') && b.getBoundingClientRect().height > 0; });
  const note = t => ev(t => { window.__hit = 0; notify(t, 'bad', ['登入並修改', () => { __hit++; }]); }, t);
  await note('沒有視窗'); await hit('#noticeBox .nb'); ok('沒開視窗：按得到', await ev(() => __hit) === 1);
  for(const d of ['cxDlg', 'seedDlg', 'askDlg', 'cleanDlg']){
    await ev(d => document.getElementById(d).showModal(), d); await note(d); await wait(100); if(d === 'cxDlg') await p.screenshot({path: path.join(require('os').tmpdir(), 'v238.png')});
    await hit('#noticeBox .nb'); ok(`${d} 開著：按鈕按得到`, await ev(() => __hit) === 1);
    await note(d + ' 關閉鈕'); await hit('#noticeBox .nx'); ok(`${d} 開著：✕ 按得到`, await ev(() => !document.querySelector('#noticeBox .notice')));
    await ev(d => document.getElementById(d).close(), d); await wait(50);
  }
  await note('先跳提示才開視窗'); await ev(() => $('#cxDlg').showModal()); await wait(80); ok('先跳提示、後開視窗：還看得到', await seen()); await hit('#noticeBox .nb'); ok('先跳提示、後開視窗：按得到', await ev(() => __hit) === 1);
  await note('兩層視窗'); await ev(() => $('#askDlg').showModal()); await wait(80); await hit('#noticeBox .nb'); ok('兩層視窗：按得到', await ev(() => __hit) === 1);
  await note('關掉上層'); await ev(() => $('#askDlg').close()); await wait(80); ok('關掉上層：提示還在', await seen()); await hit('#noticeBox .nb'); ok('關掉上層：下層開著也按得到', await ev(() => __hit) === 1);
  await note('全部關掉'); await ev(() => $('#cxDlg').close()); await wait(80); ok('視窗關掉：提示還在', await seen()); await hit('#noticeBox .nb'); ok('視窗關掉：按得到', await ev(() => __hit) === 1);
  await note('按 Esc 關'); await ev(() => $('#cxDlg').showModal()); await p.keyboard.press('Escape'); await wait(80); ok('Esc 關視窗：提示還在', await seen() && !await ev(() => $('#cxDlg').open)); await hit('#noticeBox .nb'); ok('Esc 關視窗後：按得到', await ev(() => __hit) === 1);
  ok('沒有提示時不留空框', !await seen());
  // ---- 待處理清單縮小；分輪出貨不重複整理鎖定清單 ----
  const TMP = fs.mkdtempSync(path.join(require('os').tmpdir(), 'v238-')), id = i => `26120000${String(i).padStart(4, '0')}`, R = [];
  for(let i = 1; i <= 60; i++) R.push([id(i), `測試${i}`, `09120000${String(i).padStart(2, '0')}`, `台北市測試路${i}號`, i % 2 ? 'SKU-M' : 'SKU-L', i % 2 ? '外套-M' : '外套-L', 1]);
  await p.setInputFiles('#file', book(path.join(TMP, 'a.xlsx'), [['訂單', [['訂單編號', '收件人', '收件人電話', '收件人地址', '商品編號', '商品名稱', '數量'], ...R]]])); await wait(1500);
  await ev(() => { setMode('project', true); document.querySelector('input[name="outSys"][value="sg"]').click(); $('#sender').value = '測試'; const c = $('#multiRound'); c.checked = true; c.dispatchEvent(new Event('change', {bubbles: true})); state.rounds.arr = {'SKU-M': {q: 90}, 'SKU-L': {q: 90}}; group(); $('#lockNow').click(); });
  await wait(400); await ev(() => { CX().ship[1] = 1; cxRender(); }); ok('60 單都鎖定', await ev(() => Object.keys(lockAll() || {}).length) === 60);
  await p.click('#cxGo'); await p.fill('#cxText', [1, 3].map(i => `訂單編號：${id(i)}\n需求：外套-M換L`).join('\n\n')); await p.click('#cxRead'); await wait(150);
  await p.selectOption('[data-cxpay="0"]', {index: 1}); await p.selectOption('[data-cxpay="1"]', {index: 1});
  ok('登記一次換貨，整理鎖定清單不隨單數增加', await ev(() => { let n = 0; const f = lockAll; lockAll = function(){ n++; return f(); }; $('[data-cxdo="0"]').click(); lockAll = f; window.__n = n; return n < 60; }), String(await ev(() => __n)));
  await p.click('[data-cxdo="1"]'); await wait(300); await p.click('#cxClose');
  const card = '#cxTodo .cxfold', opens = () => ev(() => [...document.querySelectorAll('#cxTodo .cxfold')].map(d => d.open));
  ok('兩筆待處理，預設展開', (await opens()).join() === 'true,true'); const h0 = (await p.locator(card).first().boundingBox()).height;
  await p.locator(card + ' summary').first().click(); await wait(100);
  ok('點標題縮成一行，看得到在等什麼', (await opens()).join() === 'false,true' && (await p.locator(card).first().boundingBox()).height < h0 / 2 && /還沒做：跟廠商確認運費已收/.test(await p.locator(card + ' summary').first().innerText()), await p.locator(card).first().innerText());
  await p.locator('[data-cxstep="1"]:not([disabled])').first().check(); await wait(150); ok('勾別筆、重畫後還是縮著', (await opens()).join() === 'false,true');
  await wait(900); await p.reload(); await wait(1500); ok('重新整理後還記得', (await opens()).join() === 'false,true', JSON.stringify(await opens()));
  await p.click('[data-cxfold]'); ok('全部縮小', (await opens()).join() === 'false,false' && await p.locator('[data-cxfold]').innerText() === '全部展開'); await p.locator('#cxTodo').screenshot({path: path.join(require('os').tmpdir(), 'v238b.png')});
  ok('縮小的照樣提醒', await ev(() => cxOpen().length) === 2); await p.click('[data-cxfold]'); ok('全部展開', (await opens()).join() === 'true,true');
  ok('沒有錯誤', !T.errs.length, T.errs.join('\n'));
  await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
