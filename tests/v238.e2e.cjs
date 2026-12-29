// v2.38 視窗開著時，右下角提示的按鈕要按得到。用真的滑鼠點，不用 el.click()（程式點不受視窗鎖定影響，測不出來）。執行：node v238.e2e.cjs
const {open, checker, path} = require('./lib.cjs');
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
  ok('沒有提示時不留空框', !await seen()); ok('沒有錯誤', !T.errs.length, T.errs.join('\n'));
  await T.browser.close(); end();
})().catch(e => { console.error(e); process.exit(1); });
